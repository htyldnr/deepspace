# -*- coding: utf-8 -*-
"""给核心常用词组补充开源词典里的英文释义、例句和近义词。

数据来自 https://api.dictionaryapi.dev/ （English Wiktionary，CC BY-SA 3.0）。
只补 word_extras 中仍为空的短语，不覆盖单词、已有扩展或学习进度。
缓存与数据库写入分离：--only-fetch 只更新缓存，之后可离线应用到新数据库。

运行：
    python scripts/enrich_phrase_details.py --fetch
    python scripts/enrich_phrase_details.py --db data/deepspace.db
"""
from __future__ import annotations

import argparse
import json
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / "phrase_details" / "en.json"
CORE = ROOT / "scripts" / "phrasebook_core.txt"
ATTRIBUTION = {
    "source": "English Wiktionary via https://api.dictionaryapi.dev/",
    "license": "CC BY-SA 3.0",
    "license_url": "https://creativecommons.org/licenses/by-sa/3.0/",
    "changes": "仅摘取词组词条的定义、例句、近义词，并结构化保存。",
}
POS = {
    "verb": "v.", "noun": "n.", "adjective": "adj.", "adverb": "adv.",
    "preposition": "prep.", "conjunction": "conj.", "pronoun": "pron.",
    "interjection": "interj.", "determiner": "det.", "number": "num.",
    "numeral": "num.", "particle": "part.", "auxiliary verb": "aux.",
    "proper noun": "proper n.", "phrase": "phr.",
}


def core_words() -> list[str]:
    words: list[str] = []
    for raw in CORE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        for item in line.split("|"):
            word = item.strip()
            if word and word not in words:
                words.append(word)
    priority = ["break down", "give up", "look after", "take off", "put off",
                "get up", "come on", "go on", "turn on", "make up", "keep on",
                "run out of", "bring up", "call on", "carry out", "depend on"]
    return [w for w in priority if w in words] + [w for w in words if w not in priority]


def parse_entry(word: str, payload) -> dict | None:
    """将目标词条的 API 数据压成页面可直接展示的结构；无关词形不接受。"""
    if not isinstance(payload, list) or not payload:
        return None
    wanted = " ".join(word.lower().split())
    entry = next((x for x in payload if isinstance(x, dict)
                  and " ".join(str(x.get("word") or "").lower().split()) == wanted), None)
    if entry is None:
        return None
    sentences, notes, seen_ex, seen_note = [], [], set(), set()
    for meaning in entry.get("meanings", [])[:6]:
        pos = POS.get(str(meaning.get("partOfSpeech") or "").lower(), "")
        shared = [str(x).strip() for x in meaning.get("synonyms", []) if str(x).strip()]
        for item in meaning.get("definitions", [])[:8]:
            definition = str(item.get("definition") or "").strip()
            if not definition:
                continue
            synonyms = [str(x).strip() for x in item.get("synonyms", []) if str(x).strip()]
            for x in shared:
                if x not in synonyms:
                    synonyms.append(x)
            key = (pos, definition)
            if key not in seen_note:
                seen_note.add(key)
                notes.append([pos, definition, " / ".join(synonyms[:6])])
            example = str(item.get("example") or "").strip()
            if example and example not in seen_ex:
                seen_ex.add(example)
                # 第 3 项是英文释义，前端不能把它冒充成中文翻译。
                sentences.append([example, "", definition])
    if not notes and not sentences:
        return None
    return {"word": wanted, "ex": sentences[:6], "syn": notes[:8]}


def fetch_cache(words: list[str], cache: dict, delay: float) -> None:
    cache.setdefault("entries", {})
    cache["_attribution"] = ATTRIBUTION
    for word in words:
        key = word.casefold()
        old = cache["entries"].get(key)
        if old and (old.get("ex") or old.get("syn") or old.get("missing")):
            continue
        url = "https://api.dictionaryapi.dev/api/v2/entries/en/" + urllib.parse.quote(word)
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers={
                    "User-Agent": "DeepSpace-phrase-dictionary/1.0 (educational lookup)",
                    "Accept": "application/json",
                })
                with urllib.request.urlopen(req, timeout=12) as resp:
                    payload = json.load(resp)
                parsed = parse_entry(word, payload)
                cache["entries"][key] = parsed or {"missing": "no-matching-entry"}
                break
            except urllib.error.HTTPError as exc:
                if exc.code == 404:
                    cache["entries"][key] = {"missing": "not-found"}
                    break
                if exc.code == 429 and attempt < 2:
                    time.sleep(15 * (attempt + 1))
                    continue
                cache["entries"][key] = {"missing": f"http-{exc.code}"}
                break
            except Exception:
                if attempt < 2:
                    time.sleep(2 + attempt * 3)
                    continue
                cache["entries"][key] = {"missing": "timeout"}
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(word, "ok" if cache["entries"].get(key, {}).get("syn") else cache["entries"].get(key, {}).get("missing", "empty"), flush=True)
        time.sleep(delay)


def _empty_list(value) -> bool:
    try:
        return not json.loads(value or "[]")
    except Exception:
        return True


def apply_cache(con: sqlite3.Connection, cache: dict) -> dict:
    con.row_factory = sqlite3.Row
    rows = {r["word"].casefold(): r for r in con.execute(
        "SELECT id,word,phonetic FROM words WHERE pos='phrase'"
    )}
    stats = {"matched": 0, "inserted": 0, "updated": 0, "examples": 0, "definitions": 0}
    for key, item in cache.get("entries", {}).items():
        row = rows.get(key)
        if not row or not isinstance(item, dict) or not item.get("syn"):
            continue
        stats["matched"] += 1
        old = con.execute(
            "SELECT sentences_json,phrases_json,synos_json FROM word_extras WHERE word_id=?",
            (row["id"],),
        ).fetchone()
        if old is None:
            con.execute(
                "INSERT INTO word_extras(word_id,sentences_json,phrases_json,synos_json) VALUES(?,?,?,?)",
                (row["id"], json.dumps(item.get("ex") or [], ensure_ascii=False),
                 "[]", json.dumps(item["syn"], ensure_ascii=False)),
            )
            stats["inserted"] += 1
        else:
            ex = json.dumps(item.get("ex") or [], ensure_ascii=False) if _empty_list(old["sentences_json"]) else old["sentences_json"]
            syn = json.dumps(item["syn"], ensure_ascii=False) if _empty_list(old["synos_json"]) else old["synos_json"]
            if ex == old["sentences_json"] and syn == old["synos_json"]:
                continue
            con.execute("UPDATE word_extras SET sentences_json=?,synos_json=? WHERE word_id=?",
                        (ex, syn, row["id"]))
            stats["updated"] += 1
        stats["examples"] += len(item.get("ex") or [])
        stats["definitions"] += len(item.get("syn") or [])
    return stats


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(ROOT / "data" / "deepspace.db"))
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--only-fetch", action="store_true")
    ap.add_argument("--delay", type=float, default=1.0)
    args = ap.parse_args()
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.is_file() else {}
    if args.fetch or args.only_fetch:
        fetch_cache(core_words(), cache, args.delay)
    if args.only_fetch:
        return
    con = sqlite3.connect(args.db)
    con.row_factory = sqlite3.Row
    try:
        stats = apply_cache(con, cache)
        con.commit()
    finally:
        con.close()
    print("phrase details:", stats)


if __name__ == "__main__":
    main()
