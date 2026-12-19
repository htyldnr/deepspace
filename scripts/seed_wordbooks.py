# -*- coding: utf-8 -*-
"""把 ECDICT 的考试词库灌入项目库（wordbooks / wordbook_entries / word_extras）。

用法：
    python scripts/seed_wordbooks.py

幂等：重建词书清单与 entries；words 表只补缺失词，不动已有行；
word_extras 只在缺行时补基础内容，已有的 TypeWords / 有道丰富内容不会覆盖。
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
BOOKS = [
    ("cet4", "CET-4", "中国考试", "大学英语四级词库", "cet4"),
    ("cet6", "CET-6", "中国考试", "大学英语六级词库", "cet6"),
    ("kaoyan", "考研", "中国考试", "考研英语（一/二）大纲词", "ky"),
    ("gaokao", "高考 3500", "中国考试", "高考英语大纲词汇", "gk"),
    ("ielts", "IELTS", "国际考试", "雅思核心词汇", "ielts"),
    ("toefl", "TOEFL", "国际考试", "托福核心词汇", "toefl"),
    ("gre", "GRE", "国际考试", "GRE 核心词汇", "gre"),
    ("zhongkao", "中考核心", "中学考试", "中考英语核心词汇", "zk"),
]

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


def main() -> None:
    con = db.connect()
    db.migrate(con)
    ec = db.connect_ecdict()
    cur = con.cursor()

    # 词书元数据
    for i, (bid, name, cat, desc, _tag) in enumerate(BOOKS):
        cur.execute(
            """INSERT INTO wordbooks(id, name, category, description, length, sort)
               VALUES(?,?,?,?,0,?)
               ON CONFLICT(id) DO UPDATE SET
                 name=excluded.name, category=excluded.category,
                 description=excluded.description, sort=excluded.sort""",
            (bid, name, cat, desc, i),
        )
    # 清掉已下线的词书（例如旧版本里误标的 pep7；级联删除 entries）
    valid_ids = [b[0] for b in BOOKS]
    cur.execute(
        f"DELETE FROM wordbooks WHERE id NOT IN ({','.join('?' * len(valid_ids))})",
        valid_ids,
    )

    tag_to_book = {tag: bid for bid, _n, _c, _d, tag in BOOKS}
    picks: dict[str, list[dict]] = {bid: [] for bid, *_ in BOOKS}

    sql = """
        SELECT word, phonetic, pos, translation, tag, collins, oxford, bnc, frq
        FROM stardict
        WHERE tag IS NOT NULL AND tag != ''
        ORDER BY CASE WHEN frq IS NULL OR frq = 0 THEN 1 ELSE 0 END, frq, word
    """
    seen: dict[str, set[str]] = {bid: set() for bid in picks}
    for row in ec.execute(sql):
        word = (row["word"] or "").strip()
        if len(word) < 2 or not word.isascii() or not word.isalpha():
            continue
        lw = word.lower()
        tags = set((row["tag"] or "").split())
        for tag, bid in tag_to_book.items():
            if tag in tags and lw not in seen[bid]:
                seen[bid].add(lw)
                picks[bid].append(
                    {
                        "word": lw,
                        "phonetic": wrap_phonetic(row["phonetic"]),
                        "pos": pos_of(row["pos"]),
                        "translation": row["translation"] or "",
                        "collins": row["collins"],
                        "oxford": row["oxford"],
                        "bnc": row["bnc"],
                        "frq": row["frq"],
                    }
                )
    ec.close()

    existing = {r["word"].lower(): r["id"] for r in con.execute("SELECT id, word FROM words")}

    total_new = 0
    for bid, _name, _cat, _desc, _tag in BOOKS:
        items = picks[bid]
        entries: list[tuple[int, int]] = []
        for seq, it in enumerate(items, start=1):
            w = it["word"]
            wid = existing.get(w)
            if wid is None:
                means = clean_translation(it["translation"])
                level = derive_level(it["collins"], it["oxford"], it["frq"])
                cur.execute(
                    """INSERT INTO words(word, phonetic, pos, translation, level, level_source,
                                          status, source, collins, bnc, frq)
                       VALUES(?,?,?,?,?,?, 'new', 'ecdict', ?,?,?)""",
                    (
                        w,
                        it["phonetic"],
                        it["pos"],
                        it["translation"],
                        level,
                        "seed",
                        it["collins"],
                        it["bnc"],
                        it["frq"],
                    ),
                )
                wid = cur.lastrowid
                existing[w] = wid
                total_new += 1
            entries.append((wid, seq))

        cur.execute("DELETE FROM wordbook_entries WHERE book_id=?", (bid,))
        cur.executemany(
            "INSERT INTO wordbook_entries(book_id, word_id, seq) VALUES(?,?,?)",
            [(bid, wid, seq) for wid, seq in entries],
        )
        cur.execute("UPDATE wordbooks SET length=? WHERE id=?", (len(entries), bid))
        print(f"[seed] {bid}: {len(entries)} words")

    # 扩展：整理的 4 个词 + 所有多义项词（means 只有一行时前端用 m 即可）
    extras_count = 0
    # 只为已进入词书的词写扩展，避免无谓膨胀
    book_words = {
        r["word"]: (r["id"], r["translation"], r["phonetic"])
        for r in con.execute(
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
            extras_count += 1

    con.commit()
    print(f"[seed] new words inserted: {total_new}, extras rows: {extras_count}")
    con.close()


if __name__ == "__main__":
    main()
