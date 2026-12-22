# -*- coding: utf-8 -*-
"""构建随应用分发的英语短语种子（scripts/phrase_seed/en.json）。

用法（在项目根目录，需要 data/ecdict/stardict.db）：
    .venv\\Scripts\\python.exe scripts\\build_phrase_seed.py

中文释义/音标只取本地 ECDICT 精确匹配的真实条目，不编造。2ndLA 原始清单、
许可与改动说明在 scripts/phrases/2ndLA/；DeepSpace 编辑部原创整句单独存放在
scripts/phrases/editorial/。本脚本只生成文件，不修改 data/deepspace.db；
数据库由 scripts/seed_phrases.py 在启动时增量同步。
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import db  # noqa: E402

PHRASES_DIR = Path(__file__).with_name("phrases")
SOURCE_DIR = PHRASES_DIR / "2ndLA" / "lists"
EDITORIAL_FILE = PHRASES_DIR / "editorial" / "en_daily_sentences.json"
OUTPUT_FILE = Path(__file__).with_name("phrase_seed") / "en.json"

# 只收录上游 README 标记为已完成的四份清单。
SOURCE_LISTS = ("junior", "senior", "cet4", "cet6")
SOURCE_BOOKS = ("zhongkao", "gaokao", "cet4", "cet6")
ADVANCED_BOOKS = ("kaoyan", "ielts", "toefl", "gre")
# 项目后来由其他种子补入的英语教材书：面向初学阶段，和中考书共用补充池。
# 旧库没有这些书时，运行时同步会跳过不存在的书。
BEGINNER_EXTRA_BOOKS = ("primary", "nce1", "nce2")

# 语法句型占位符、缺词、词形选项不是可以直接背诵的成品短语。
_PLACEHOLDER_RE = re.compile(
    r"(?:…|\.\.\.|\bsb\b|\bsth\b|\bsomebody\b|\bsomething\b|\bsomeone\b|"
    r"\boneself\b|\bone's\b|\bsb's\b|\bsth's\b|[/()])",
    re.IGNORECASE,
)
_PLAIN_PHRASE_RE = re.compile(r"[A-Za-z][A-Za-z' -]*")
_MAX_CORE_WORDS = 8


def normalize_phrase(raw: str) -> str:
    return " ".join(str(raw or "").lstrip("\ufeff").split())


def is_learnable_phrase(phrase: str) -> bool:
    """排除占位句型、非英语条目、过长句子，保留可独立学习的英文短语。"""
    if not phrase or _PLACEHOLDER_RE.search(phrase):
        return False
    if not _PLAIN_PHRASE_RE.fullmatch(phrase):
        return False
    return 2 <= len(phrase.split()) <= _MAX_CORE_WORDS


def readable_translation(text: str) -> str:
    """剔除纯方括号标签行（如 [网络]/[机]），避免把机翻标签当成正常释义。"""
    return "\n".join(
        line.strip()
        for line in str(text or "").splitlines()
        if line.strip() and not line.lstrip().startswith("[")
    )


def wrap_phonetic(value: str | None) -> str:
    text = (value or "").strip()
    if not text:
        return ""
    return text if text.startswith("/") else f"/{text}/"


def read_source_lists(source_dir: Path = SOURCE_DIR) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for name in SOURCE_LISTS:
        path = Path(source_dir) / f"{name}.txt"
        seen: set[str] = set()
        phrases: list[str] = []
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            phrase = normalize_phrase(line)
            key = phrase.casefold()
            if not is_learnable_phrase(phrase) or key in seen:
                continue
            seen.add(key)
            phrases.append(phrase)
        out[name] = phrases
    return out


def dictionary_rows(ec, phrases_by_list: dict[str, list[str]]) -> dict[str, dict]:
    """按短语精确查 ECDICT；仅返回有非标签释义的条目，保留原始大小写/释义。"""
    found: dict[str, dict] = {}
    for phrases in phrases_by_list.values():
        for phrase in phrases:
            key = phrase.casefold()
            if key in found:
                continue
            row = ec.execute(
                """SELECT word, phonetic, translation
                   FROM stardict WHERE word = ? COLLATE NOCASE""",
                (phrase,),
            ).fetchone()
            if row is None:
                continue
            word = normalize_phrase(row["word"])
            meaning = readable_translation(row["translation"])
            # 词典里的实际词形也必须仍符合成品短语标准；缺正常释义不补写。
            if not is_learnable_phrase(word) or not meaning:
                continue
            found[key] = {
                "w": word,
                "uk": wrap_phonetic(row["phonetic"]),
                "m": meaning,
                "lv": None,
                "origin": "2ndLA/ECDICT",
            }
    return found


def build_entries(ec, source_dir: Path = SOURCE_DIR, editorial_file: Path = EDITORIAL_FILE) -> list[dict]:
    source_lists = read_source_lists(source_dir)
    rows = dictionary_rows(ec, source_lists)
    # 四份已完成清单都可精确匹配且释义正常的短语，才进入共同核心。
    accepted_sets = [
        {p.casefold() for p in phrases if p.casefold() in rows}
        for phrases in source_lists.values()
    ]
    core = set.intersection(*accepted_sets)
    assignments: dict[str, set[str]] = {bid: set(core) for bid in SOURCE_BOOKS}
    for source_name, book_id in zip(SOURCE_LISTS, SOURCE_BOOKS):
        assignments[book_id].update(
            p.casefold() for p in source_lists[source_name] if p.casefold() in rows
        )
    beginner = assignments["zhongkao"]
    for bid in BEGINNER_EXTRA_BOOKS:
        assignments[bid] = set(beginner)
    # 没有经验证的雅思/托福/GRE/考研专用已完成清单；只用六级清单做进阶阅读补充。
    advanced = assignments["cet6"]
    for bid in ADVANCED_BOOKS:
        assignments[bid] = set(advanced)

    entries = []
    for key, row in rows.items():
        books = [bid for bid in sorted(assignments) if key in assignments[bid]]
        if books:
            entries.append({**row, "books": books})

    editorial = json.loads(Path(editorial_file).read_text(encoding="utf-8"))
    all_books = sorted(assignments)
    for sentence in editorial.get("sentences", []):
        word = normalize_phrase(sentence.get("w", ""))
        meaning = str(sentence.get("m") or "").strip()
        if not word or not meaning:
            continue
        entries.append({
            "w": word,
            "uk": "",
            "m": meaning,
            "lv": sentence.get("lv") or "A1",
            "origin": "DeepSpace editorial",
            "books": all_books,
        })
    entries.sort(key=lambda item: (item["w"].casefold(), item["origin"]))
    return entries


def build_seed(ec) -> dict:
    return {
        "schema": 1,
        "description": "DeepSpace 英语短语与日常整句（并入各词书，仅增不删）",
        "attribution": "短语选目：2ndLA/english-phrases（CC BY-SA 4.0），中文释义及音标：ECDICT；改动说明与许可见 scripts/phrases/2ndLA/。日常整句：DeepSpace 编辑部原创。",
        "entries": build_entries(ec),
    }


def main() -> None:
    ec = db.connect_ecdict()
    try:
        seed = build_seed(ec)
    finally:
        ec.close()
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(
        json.dumps(seed, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    counts: dict[str, int] = {}
    for item in seed["entries"]:
        for bid in item["books"]:
            counts[bid] = counts.get(bid, 0) + 1
    print(f"write {OUTPUT_FILE}: {len(seed['entries'])} unique entries")
    for bid in sorted(counts):
        print(f"  {bid}: {counts[bid]}")


if __name__ == "__main__":
    main()
