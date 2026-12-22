# -*- coding: utf-8 -*-
"""把 ECDICT 的考试词库灌入项目库（wordbooks / wordbook_entries / word_extras）。

用法：
    python scripts/seed_wordbooks.py

幂等增量补缺：不删除已有词书、词书映射、单词行或 word_extras；只补缺书、缺词、
缺映射、缺扩展，不改已有条目的 seq 与内容；不触碰学习进度等用户表。
核心逻辑在 sync_books()，接收数据库连接与 ECDICT 行，便于用内存库做隔离测试。
常用短语与日常整句由 scripts/seed_phrases.py 从 scripts/phrase_seed/en.json
增量合入各英语书，不再建立独立的「常用词组」书。
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import db  # noqa: E402

# (id, name, category, description, ECDICT tag)
# 前 8 本是考纲词书；最后一本是由通用离线词条组成的补充词组书（不冒充考纲词汇）。
EXAM_BOOKS = [
    ("cet4", "CET-4", "中国考试", "大学英语四级词库", "cet4"),
    ("cet6", "CET-6", "中国考试", "大学英语六级词库", "cet6"),
    ("kaoyan", "考研", "中国考试", "考研英语（一/二）大纲词", "ky"),
    ("gaokao", "高考 3500", "中国考试", "高考英语大纲词汇", "gk"),
    ("ielts", "IELTS", "国际考试", "雅思核心词汇", "ielts"),
    ("toefl", "TOEFL", "国际考试", "托福核心词汇", "toefl"),
    ("gre", "GRE", "国际考试", "GRE 核心词汇", "gre"),
    ("zhongkao", "中考核心", "中学考试", "中考英语核心词汇", "zk"),
]
PHRASE_BOOK_ID = "phrases"
PHRASE_BOOK = ("phrases", "常用词组", "实用补充", "离线词典常用搭配，含动词短语、介词短语与固定句型", None)
# 独立词组书已停止展示；PHRASE_BOOK 与下方 build_phrase_items 仅保留给
# 旧数据说明与历史单测读取，不参与新库或运行时词书同步。
BOOKS = EXAM_BOOKS
PHRASE_CORE_FILE = Path(__file__).with_name("phrasebook_core.txt")

POS_CODE = {
    "n": "noun",
    "v": "verb",
    "j": "adj",
    "r": "adv",
    "m": "num",
    "a": "art",
    "p": "prep",
    "c": "conj",
    "u": "pron",
    "i": "interj",
}
POS_LABEL = {
    "n.": "n.",
    "v.": "v.",
    "vt.": "v.",
    "vi.": "v.",
    "adj.": "adj.",
    "adv.": "adv.",
    "prep.": "prep.",
    "conj.": "conj.",
    "pron.": "pron.",
    "num.": "num.",
    "art.": "art.",
    "int.": "interj.",
    "interj.": "interj.",
    "aux.": "aux.",
}

LINE_RE = re.compile(r"^([a-z]+\.)\s*(.+)$")

# 已整理好的扩展（与前端示例保持一致）
CURATED = {
    "warrant": {
        "uk": "/ˈwɒrənt/",
        "us": "/ˈwɔːrənt/",
        "means": [
            ["n.", "（法院授予警方采取行动的）令状，授权令；（思考、决定或做某事的）正当理由，依据；（接受款项、服务等的）凭单，许可证"],
            ["v.", "使有必要，使正当；需要，值得；允诺，保证"],
        ],
        "ex": [
            ["There is no warrant for such criticism.", "这种批评毫无根据。"],
            ["They issued a warrant for her arrest.", "当局发出了逮捕她的令状。"],
            ["The President signed the death warrant.", "总统签署了死刑执行令。"],
        ],
        "ph": [["arrest warrant", "逮捕证"], ["search warrant", "[法] 搜查证"]],
        "syn": [
            ["n.", "根据；证明；正当理由；委任状", "authentication / certification / demonstration / foundation / proof"],
            ["vt.", "保证；担保；批准；辩解", "assure / undertake / confirm"],
        ],
    },
    "abandon": {
        "ex": [
            ["They had to abandon the plan because of the storm.", "由于暴风雨，他们不得不放弃计划。"],
            ["The crew abandoned the sinking ship.", "船员们弃船逃生。"],
        ],
        "ph": [["abandon hope", "放弃希望"]],
        "syn": [["v.", "放弃；抛弃", "desert / forsake / give up"]],
    },
    "habit": {
        "ex": [["Reading before bed is a good habit.", "睡前阅读是个好习惯。"]],
        "ph": [["break a habit", "改掉习惯"]],
        "syn": [["n.", "习惯；习性", "custom / practice / routine"]],
    },
    "economy": {
        "ex": [["The local economy depends on tourism.", "当地经济依赖旅游业。"]],
        "ph": [["market economy", "市场经济"]],
        "syn": [["n.", "经济；节约", "finance / thrift"]],
    },
}


def clean_translation(text: str) -> list[list[str]]:
    """把 ECDICT 的 translation 拆成 [词性, 中文] 行，去掉 [医] 等标签行。"""
    out: list[list[str]] = []
    for raw in (text or "").splitlines():
        line = raw.strip()
        if not line or line.startswith("["):
            continue
        m = LINE_RE.match(line)
        if m:
            label = POS_LABEL.get(m.group(1), m.group(1))
            body = m.group(2).strip()
        else:
            label, body = "", line
        body = body.replace(", ", "；").replace(",", "；")
        if body:
            out.append([label, body])
    return out


def pos_of(pos_text: str) -> str:
    """'v:96/n:4' -> 'verb'（取权值最大的词性，并列优先 n）。"""
    parts = []
    for part in (pos_text or "").split("/"):
        if ":" not in part:
            continue
        code, _, score = part.partition(":")
        try:
            value = float(score)
        except ValueError:
            value = 0.0
        key = code[:1].lower()
        parts.append((value, 0 if key == "n" else 1, key))
    if not parts:
        return "noun"
    parts.sort(key=lambda x: (-x[0], x[1]))
    return POS_CODE.get(parts[0][2], "noun")


def pos_of_entry(word: str, pos_text: str | None) -> str:
    """词组/缩写没有 pos 时按词头形态保存，其余沿用 ECDICT 的主导词性。"""
    if any(ch.isspace() for ch in word):
        return "phrase"
    if (pos_text or "").strip():
        return pos_of(pos_text)
    if word.endswith(".") or (word.isalpha() and word.isupper()):
        return "abbr"
    return "noun"


def derive_level(collins, oxford, frq) -> str | None:
    c = collins or 0
    if c >= 4:
        return "A2"
    if c == 3:
        return "B1"
    if c == 2:
        return "B2"
    if c == 1:
        return "C1"
    if oxford:
        return "B1"
    try:
        f = int(frq or 0)
    except (TypeError, ValueError):
        f = 0
    if f:
        if f <= 1500:
            return "A2"
        if f <= 4000:
            return "B1"
        if f <= 8000:
            return "B2"
        return "C1"
    return None


def wrap_phonetic(p: str | None) -> str:
    t = (p or "").strip()
    if not t:
        return ""
    if not t.startswith("/"):
        t = "/" + t + "/"
    return t


def select_ecdict_rows(ec) -> list:
    """只读 ECDICT：取带考试标签的词，按词频排序（无词频的排后）。"""
    sql = """
        SELECT word, phonetic, pos, translation, tag, collins, oxford, bnc, frq
        FROM stardict
        WHERE tag IS NOT NULL AND tag != ''
        ORDER BY CASE WHEN frq IS NULL OR frq = 0 THEN 1 ELSE 0 END, frq, word
    """
    return ec.execute(sql).fetchall()


def collect_picks(rows) -> dict[str, list[dict]]:
    """把 ECDICT 行按考纲标签分配到各词书（纯函数，不访问数据库）。

    纯字母词仍转小写；带考纲标签的真实词组/连字符词/常见缩写保留原词形和原始词性。
    通用词组由 scripts/seed_phrases.py 在保留考纲词的基础上按考试增量并入。
    """
    tag_to_book = {tag: bid for bid, _n, _c, _d, tag in EXAM_BOOKS}
    picks: dict[str, list[dict]] = {bid: [] for bid, *_ in BOOKS}
    seen: dict[str, set[str]] = {bid: set() for bid in picks}
    for row in rows:
        word = (row["word"] or "").strip()
        if len(word) < 2 or not word.isascii():
            continue
        if word.isalpha():
            canonical = word.lower()
        elif not any(ch.isalnum() for ch in word):
            continue
        else:
            canonical = word
        key = canonical.casefold()
        tags = set((row["tag"] or "").split())
        for tag, bid in tag_to_book.items():
            if tag in tags and key not in seen[bid]:
                seen[bid].add(key)
                picks[bid].append(
                    {
                        "word": canonical,
                        "phonetic": wrap_phonetic(row["phonetic"]),
                        "pos": pos_of_entry(canonical, row["pos"]),
                        "translation": row["translation"] or "",
                        "collins": row["collins"],
                        "oxford": row["oxford"],
                        "bnc": row["bnc"],
                        "frq": row["frq"],
                    }
                )
    return picks


def load_core_phrases(path: Path | str = PHRASE_CORE_FILE) -> list[str]:
    """读取人工挑出的常用词组选目；只做格式归一，不生成或翻译任何释义。"""
    out: list[str] = []
    seen: set[str] = set()
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        for raw in line.split("|"):
            phrase = " ".join(raw.strip().split())
            if not phrase:
                continue
            key = phrase.casefold()
            if key not in seen:
                seen.add(key)
                out.append(phrase)
    return out


def select_core_phrase_rows(ec, phrases: list[str]) -> list:
    """只从 ECDICT 取已收录的真实英语词组，缺条不补写。"""
    rows = []
    for phrase in phrases:
        row = ec.execute(
            """SELECT word, phonetic, pos, translation, tag, collins, oxford, bnc, frq
               FROM stardict WHERE word = ? COLLATE NOCASE""",
            (phrase,),
        ).fetchone()
        if row is None:
            continue
        word = (row["word"] or "").strip()
        if not word.isascii() or not 2 <= len(word.split()) <= 4:
            continue
        rows.append(row)
    return rows


def build_phrase_items(plan_records, core_rows) -> list[dict]:
    """汇总通用导入器保留的词组与核心选目，生成「常用词组」增量条目。

    plan_records 是 import_dict.build_plan 的最终记录；释义/音标保持词典原文。
    """
    items: list[dict] = []
    seen: set[str] = set()
    for rec in plan_records:
        word = str(rec[0] or "").strip()
        if len(word.split()) < 2 or not word.isascii():
            continue
        key = word.casefold()
        if key in seen:
            continue
        seen.add(key)
        items.append({
            "word": word,
            "phonetic": wrap_phonetic(rec[1]),
            "pos": "phrase",
            "translation": rec[3] or "",
            "level": rec[4],
            "level_source": rec[5],
            "collins": rec[6] or 0,
            "oxford": 0,
            "bnc": rec[7] or 0,
            "frq": rec[8] or 0,
        })
    for row in core_rows:
        word = (row["word"] or "").strip()
        if len(word.split()) < 2 or not word.isascii():
            continue
        key = word.casefold()
        if key in seen:
            continue
        seen.add(key)
        items.append({
            "word": word,
            "phonetic": wrap_phonetic(row["phonetic"]),
            "pos": "phrase",
            "translation": row["translation"] or "",
            "level": None,
            "level_source": "phrasebook",
            "collins": row["collins"] or 0,
            "oxford": row["oxford"] or 0,
            "bnc": row["bnc"] or 0,
            "frq": row["frq"] or 0,
        })
    return items


def upsert_book(cur, bid: str, name: str, cat: str, desc: str, sort: int) -> bool:
    """只补缺失的词书元数据行；已存在的词书原样保留（不覆盖、不删除）。"""
    cur.execute(
        """INSERT INTO wordbooks(id, name, category, description, length, sort)
           VALUES(?,?,?,?,0,?)
           ON CONFLICT(id) DO NOTHING""",
        (bid, name, cat, desc, sort),
    )
    return cur.rowcount > 0


def ensure_word(cur, existing: dict[str, int], item: dict) -> tuple[int, bool]:
    """按大小写不敏感匹配复用已有词行；缺词才插入，绝不修改已有 words 行。

    返回 (word_id, inserted)。existing 的键是 word.casefold()，值是对应 id，
    插入新词后会就地更新该映射。
    """
    key = item["word"].casefold()
    wid = existing.get(key)
    if wid is not None:
        return wid, False
    if "level" in item:
        level = item.get("level")
        level_source = item.get("level_source") or "seed"
    else:
        level = derive_level(item["collins"], item["oxford"], item["frq"])
        level_source = "seed"
    cur.execute(
        """INSERT INTO words(word, phonetic, pos, translation, level, level_source,
                              status, source, collins, bnc, frq)
           VALUES(?,?,?,?,?,?, 'new', 'ecdict', ?,?,?)""",
        (
            item["word"],
            item["phonetic"],
            item["pos"],
            item["translation"],
            level,
            level_source,
            item["collins"],
            item["bnc"],
            item["frq"],
        ),
    )
    wid = cur.lastrowid
    existing[key] = wid
    return wid, True


def sync_books(con, picks: dict[str, list[dict]], existing: dict[str, int], out=print) -> dict:
    """增量补缺核心：只插入缺的书、词、映射、扩展；不删除、不覆盖已有数据。

    - 不删除任何 wordbooks 行（已下线词书保留）或 wordbook_entries 行；
      独立「常用词组」书的停用只在 seed_phrases.apply_seed() 中处理；
    - 已存在的 (book_id, word_id) 映射保留原 seq，不更新、不重排；
    - 新映射按 ECDICT 顺序追加到该书当前最大 seq 之后；
    - words 命中大小写不敏感已有行则复用；wordbooks.length 回填为实际条目数；
    - word_extras 仅 ON CONFLICT(word_id) DO NOTHING 补缺。
    不提交事务（由调用方 commit）。返回各计数，供 main 打印与测试断言。
    """
    cur = con.cursor()
    stats: dict = {
        "new_books": 0, "new_words": 0, "new_entries": 0, "kept_entries": 0,
        "new_extras": 0, "books": {},
    }

    for i, (bid, name, cat, desc, _tag) in enumerate(BOOKS):
        book_sort = 100 if bid == PHRASE_BOOK_ID else i
        if upsert_book(cur, bid, name, cat, desc, book_sort):
            stats["new_books"] += 1
        items = picks.get(bid, [])
        row_map: dict[int, int] = {
            r["word_id"]: r["seq"]
            for r in cur.execute(
                "SELECT word_id, seq FROM wordbook_entries WHERE book_id=?", (bid,)
            )
        }
        next_seq = max(row_map.values(), default=0) + 1
        added_here = 0
        kept_here = 0
        for item in items:
            wid, inserted = ensure_word(cur, existing, item)
            if inserted:
                stats["new_words"] += 1
            if wid in row_map:
                kept_here += 1
                continue
            cur.execute(
                "INSERT INTO wordbook_entries(book_id, word_id, seq) VALUES(?,?,?)",
                (bid, wid, next_seq),
            )
            row_map[wid] = next_seq
            next_seq += 1
            added_here += 1
        stats["kept_entries"] += kept_here
        stats["new_entries"] += added_here
        stats["books"][bid] = {"total": len(row_map), "added": added_here, "kept": kept_here}
        cur.execute("UPDATE wordbooks SET length=? WHERE id=?", (len(row_map), bid))
        if out:
            out(f"[seed] {bid}: {len(row_map)} words (+{added_here} new entries, {kept_here} kept)")

    # 扩展：整理的 4 个词 + 所有多义项词（means 只有一行时前端用 m 即可）
    book_words = {
        r["word"]: (r["id"], r["translation"], r["phonetic"])
        for r in cur.execute(
            """SELECT DISTINCT w.id AS id, w.word AS word, w.translation AS translation, w.phonetic AS phonetic
               FROM wordbook_entries e JOIN words w ON w.id = e.word_id"""
        )
    }
    for word, (wid, translation, phonetic) in book_words.items():
        cur_data = CURATED.get(word)
        means = clean_translation(translation)
        if not cur_data and len(means) <= 1:
            continue
        if cur_data and "means" in cur_data:
            use_means = cur_data["means"]
        else:
            use_means = means
        uk = (cur_data or {}).get("uk") or wrap_phonetic(phonetic)
        us = (cur_data or {}).get("us")
        # 只在缺行时补基础扩展；已有的丰富内容（TypeWords / 有道）一律保留
        cur.execute(
            """INSERT INTO word_extras(word_id, phonetic_uk, phonetic_us, means_json,
                                       sentences_json, phrases_json, synos_json)
               VALUES(?,?,?,?,?,?,?)
               ON CONFLICT(word_id) DO NOTHING""",
            (
                wid,
                uk,
                us,
                json.dumps(use_means, ensure_ascii=False),
                json.dumps(cur_data.get("ex", []) if cur_data else [], ensure_ascii=False),
                json.dumps(cur_data.get("ph", []) if cur_data else [], ensure_ascii=False),
                json.dumps(cur_data.get("syn", []) if cur_data else [], ensure_ascii=False),
            ),
        )
        if cur.rowcount > 0:
            stats["new_extras"] += 1
    return stats


def main() -> None:
    con = db.connect()
    db.migrate(con)
    ec = db.connect_ecdict()
    try:
        rows = select_ecdict_rows(ec)
    finally:
        ec.close()
    picks = collect_picks(rows)
    existing = {r["word"].casefold(): r["id"] for r in con.execute("SELECT id, word FROM words")}
    stats = sync_books(con, picks, existing)
    con.commit()
    print(
        f"[seed] new books: {stats['new_books']}, new words inserted: {stats['new_words']}, "
        f"new entries: {stats['new_entries']}, kept entries: {stats['kept_entries']}, "
        f"extras rows: {stats['new_extras']}"
    )
    con.close()
    # 各词书的短语/整句增量同步；与上面的考纲词同步相互独立，不重排 seq。
    from scripts import seed_phrases

    phrase_info = seed_phrases.ensure_seed()
    if phrase_info.get("seeded"):
        print(f"[seed] phrases merged into books: +{phrase_info['new_entries']} entries")
    elif phrase_info.get("reason"):
        print(f"[seed] WARNING: phrase seed not applied: {phrase_info['reason']}")


if __name__ == "__main__":
    main()
