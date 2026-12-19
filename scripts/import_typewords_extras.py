"""把 TypeWords 词条 JSON（CET4_T.json）的释义 / 例句 / 短语 / 近义词 / 音标导入 word_extras。

用法：
    .venv\\Scripts\\python.exe scripts\\import_typewords_extras.py --src ..\\.tmp\\TypeWords\\TypeWords-master\\public\\dicts\\en\\word\\CET4_T.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from db import connect  # noqa: E402


def wrap_phonetic(p: str | None) -> str:
    t = (p or "").strip()
    if not t:
        return ""
    return t if t.startswith("/") else "/" + t + "/"


def _items(raw) -> list:
    return raw if isinstance(raw, list) else []


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="TypeWords 词条 JSON 文件路径")
    args = ap.parse_args()

    src = Path(args.src)
    if not src.exists():
        print(f"找不到数据文件：{src}")
        return 1
    data = json.loads(src.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        print("数据格式不是列表")
        return 1

    con = connect()
    try:
        word_ids = {
            str(w).strip().lower(): wid
            for wid, w in con.execute("SELECT id, word FROM words")
        }
        matched = filled = 0
        for entry in data:
            if not isinstance(entry, dict):
                continue
            key = str(entry.get("word") or "").strip().lower()
            wid = word_ids.get(key)
            if not wid:
                continue
            matched += 1
            means = [
                [(t.get("pos") or "").strip(), (t.get("cn") or "").strip()]
                for t in _items(entry.get("trans"))
                if (t.get("cn") or "").strip()
            ]
            sentences = [
                [str(s.get("c") or "").strip(), str(s.get("cn") or "").strip()]
                for s in _items(entry.get("sentences"))
                if (s.get("c") or "").strip()
            ]
            phrases = [
                [str(s.get("c") or "").strip(), str(s.get("cn") or "").strip()]
                for s in _items(entry.get("phrases"))
                if (s.get("c") or "").strip()
            ]
            synos = [
                [
                    (s.get("pos") or "").strip(),
                    (s.get("cn") or "").strip(),
                    " / ".join(str(x) for x in _items(s.get("ws")) if str(x).strip()),
                ]
                for s in _items(entry.get("synos"))
                if (s.get("cn") or "").strip() or _items(s.get("ws"))
            ]
            uk = wrap_phonetic(entry.get("phonetic0"))
            us = wrap_phonetic(entry.get("phonetic1"))

            row = con.execute(
                "SELECT phonetic_uk, phonetic_us, means_json, sentences_json, "
                "phrases_json, synos_json FROM word_extras WHERE word_id = ?",
                (wid,),
            ).fetchone()
            old = list(row) if row else [None] * 6
            new_means = json.dumps(means, ensure_ascii=False) if means else old[2]
            new_sentences = json.dumps(sentences, ensure_ascii=False) if sentences else old[3]
            new_phrases = json.dumps(phrases, ensure_ascii=False) if phrases else old[4]
            new_synos = json.dumps(synos, ensure_ascii=False) if synos else old[5]
            new_uk = uk or old[0]
            new_us = us or old[1]
            if means or sentences or phrases or synos:
                filled += 1

            if row:
                con.execute(
                    """UPDATE word_extras SET phonetic_uk = ?, phonetic_us = ?,
                           means_json = ?, sentences_json = ?, phrases_json = ?, synos_json = ?
                       WHERE word_id = ?""",
                    (new_uk, new_us, new_means, new_sentences, new_phrases, new_synos, wid),
                )
            else:
                con.execute(
                    """INSERT INTO word_extras(word_id, phonetic_uk, phonetic_us,
                           means_json, sentences_json, phrases_json, synos_json)
                       VALUES(?,?,?,?,?,?,?)""",
                    (wid, new_uk, new_us, new_means, new_sentences, new_phrases, new_synos),
                )
        con.commit()
        print(f"TypeWords 词条：{len(data)}，命中本地词库：{matched}，写入丰富内容：{filled}")
    finally:
        con.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
