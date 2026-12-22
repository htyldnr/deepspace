#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""英语服务端词书：每本都有可查的词组，种子同步只增映射且幂等。

只使用内存 SQLite 与真实随包的 scripts/phrase_seed/en.json，不读取或写入正式数据库。
运行：python -m unittest tests.test_word_phrases_every_book -v
"""
from __future__ import annotations

import json
import sqlite3
import unittest
from collections import Counter
from pathlib import Path

from scripts import seed_phrases

ROOT = Path(__file__).resolve().parents[1]
SEED_FILE = ROOT / "scripts" / "phrase_seed" / "en.json"

# 业务要求：所有英语词书（含小学/新概念及其他并行会话补入的教材）都覆盖常用词组。
EXPECTED_TARGETS = {
    "cet4": 2486, "cet6": 2753, "gaokao": 2113, "gre": 2753, "ielts": 2753,
    "kaoyan": 2753, "nce1": 973, "nce2": 973, "primary": 973, "toefl": 2753, "zhongkao": 973,
}


def _schema(con: sqlite3.Connection) -> None:
    con.executescript(
        """
        CREATE TABLE wordbooks(
            id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, description TEXT,
            length INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE words(
            id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT NOT NULL, phonetic TEXT,
            pos TEXT, translation TEXT, level TEXT, level_source TEXT, status TEXT,
            source TEXT, collins INTEGER, bnc INTEGER, frq INTEGER
        );
        CREATE TABLE wordbook_entries(
            book_id TEXT NOT NULL, word_id INTEGER NOT NULL, seq INTEGER NOT NULL,
            PRIMARY KEY(book_id, word_id), UNIQUE(book_id, seq)
        );
        CREATE TABLE word_state(book_id TEXT, word_id INTEGER, state TEXT);
        """
    )


class EnglishPhrasesEveryBookTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seed = json.loads(SEED_FILE.read_text(encoding="utf-8"))
        cls.entries = cls.seed["entries"]

    def test_seed_targets_every_english_book_with_readable_phrases(self):
        targets = Counter()
        for item in self.entries:
            self.assertTrue(item.get("w", "").strip(), f"缺少词形: {item}")
            self.assertTrue(item.get("m", "").strip(), f"{item.get('w')}: 缺少释义")
            self.assertIn(item.get("origin"), {"2ndLA/ECDICT", "DeepSpace editorial"})
            for book_id in item["books"]:
                targets[book_id] += 1
        self.assertEqual(dict(targets), EXPECTED_TARGETS)
        self.assertTrue(all(count > 0 for count in targets.values()))
        # 专供小学/新概念的整句补充必须实际分发到这些书，而不是只写说明。
        for book_id in ("primary", "nce1", "nce2", "cet4", "gre"):
            self.assertTrue(any(
                item["origin"] == "DeepSpace editorial" and book_id in item["books"] and item["w"].endswith("?")
                for item in self.entries
            ), f"{book_id}: 缺少日常整句")

    def test_seed_does_not_invent_cefr_for_dictionary_phrases(self):
        """ECDICT 释义没有 CEFR 证据：不得把未标级短语写成 C2 等其他等级。"""
        editorial_levels = {"A1", "A2", "B1", "B2", "C1", "C2"}
        for item in self.entries:
            if item["origin"] == "2ndLA/ECDICT":
                self.assertIsNone(item["lv"], f"{item['w']}: 词典释义短语不应虚标等级")
            else:
                self.assertIn(item["lv"], editorial_levels, f"{item['w']}: 编辑部整句缺少明确等级")

    def test_new_seed_rows_use_auditable_level_sources_only(self):
        con = sqlite3.connect(":memory:")
        con.row_factory = sqlite3.Row
        _schema(con)
        for book_id in EXPECTED_TARGETS:
            con.execute(
                "INSERT INTO wordbooks(id,name,category,description,length,sort) VALUES(?,?,?,?,0,?)",
                (book_id, book_id, "", "", 10),
            )
        seed_phrases.apply_seed(con, self.seed)
        stats = con.execute(
            """SELECT count(*) total,
                      sum(CASE WHEN level IS NOT NULL THEN 1 ELSE 0 END) with_level,
                      sum(CASE WHEN level_source NOT IN ('2ndLA/ECDICT','editorial') THEN 1 ELSE 0 END) untrusted
               FROM words WHERE pos='phrase'"""
        ).fetchone()
        self.assertEqual(stats["total"], len(self.entries))
        self.assertEqual(stats["untrusted"], 0, "不得写回已废弃的 default/phrasebook/seed 来源")
        self.assertEqual(stats["with_level"], sum(1 for item in self.entries if item["lv"] is not None))
        # 词典释义缺少音标时保持空值由界面如实显示「未收录」，不用中文释义冒充音标。
        self.assertEqual(
            con.execute("SELECT count(*) FROM words WHERE pos='phrase' AND phonetic GLOB '*[一-龥]*'").fetchone()[0],
            0,
        )
        con.close()

    def test_apply_seed_appends_to_every_book_and_is_idempotent(self):
        con = sqlite3.connect(":memory:")
        con.row_factory = sqlite3.Row
        _schema(con)
        # 既有一本普通词 + 独立旧「常用词组」书；模拟已有用户进度与历史词组词条。
        con.execute("INSERT INTO wordbooks(id,name,category,description,length,sort) VALUES('hello','已有词书','','',1,0)")
        con.execute("INSERT INTO wordbooks(id,name,category,description,length,sort) VALUES('phrases','常用词组','','',1,100)")
        con.execute(
            "INSERT INTO words(id,word,phonetic,pos,translation,level,level_source,status,source,collins,bnc,frq) "
            "VALUES(1,'hello','/həˈləʊ/','interj','你好','A1','seed','known','ecdict',5,0,0)"
        )
        con.execute(
            "INSERT INTO words(id,word,phonetic,pos,translation,level,level_source,status,source,collins,bnc,frq) "
            "VALUES(2,'a bit','','phrase','一点儿','A1','editorial','known','DeepSpace editorial',0,0,0)"
        )
        for book_id in EXPECTED_TARGETS:
            con.execute(
                "INSERT INTO wordbooks(id,name,category,description,length,sort) VALUES(?,?,?,?,1,?)",
                (book_id, book_id, "", "", 10),
            )
            con.execute("INSERT INTO wordbook_entries(book_id,word_id,seq) VALUES(?,1,1)", (book_id,))
            con.execute("INSERT INTO word_state(book_id,word_id,state) VALUES(?,1,'known')", (book_id,))
        con.execute("INSERT INTO wordbook_entries(book_id,word_id,seq) VALUES('phrases',2,1)")
        con.execute("INSERT INTO word_state(book_id,word_id,state) VALUES('phrases',2,'known')")
        con.commit()

        stats = seed_phrases.apply_seed(con, self.seed)
        con.commit()
        self.assertEqual(stats["new_entries"], sum(EXPECTED_TARGETS.values()))
        self.assertTrue(stats["legacy_phrase_book_retired"])
        self.assertNotIn("phrases", {row["id"] for row in con.execute("SELECT id FROM wordbooks")})
        self.assertEqual(con.execute("SELECT count(*) FROM wordbook_entries WHERE book_id='phrases'").fetchone()[0], 0)
        # 旧书映射停用，但历史 words / word_state 不清空。
        self.assertEqual(con.execute("SELECT count(*) FROM words WHERE id=2").fetchone()[0], 1)
        self.assertEqual(con.execute("SELECT count(*) FROM word_state").fetchone()[0], len(EXPECTED_TARGETS) + 1)
        self.assertEqual(con.execute("SELECT count(*) FROM word_state WHERE book_id='phrases'").fetchone()[0], 1)

        for book_id, phrase_target in EXPECTED_TARGETS.items():
            first = con.execute(
                "SELECT word_id,seq FROM wordbook_entries WHERE book_id=? ORDER BY seq LIMIT 1", (book_id,)
            ).fetchone()
            self.assertEqual((first["word_id"], first["seq"]), (1, 1), f"{book_id}: 原有首条 seq 被改动")
            counts = con.execute(
                """SELECT count(*) total, sum(CASE WHEN w.pos='phrase' THEN 1 ELSE 0 END) phrases
                   FROM wordbook_entries e JOIN words w ON w.id=e.word_id WHERE e.book_id=?""",
                (book_id,),
            ).fetchone()
            self.assertEqual(counts["total"], phrase_target + 1, f"{book_id}: 总数不符")
            self.assertGreater(counts["phrases"], 0, f"{book_id}: 没有任何词组")

        # 同一事务口径再次同步不得重复插入或搬动已有映射。
        snapshot = list(map(tuple, con.execute("SELECT book_id,word_id,seq FROM wordbook_entries ORDER BY book_id,seq")))
        words_before = con.execute("SELECT count(*) FROM words").fetchone()[0]
        again = seed_phrases.apply_seed(con, self.seed)
        self.assertEqual((again["new_words"], again["new_entries"]), (0, 0))
        self.assertEqual(con.execute("SELECT count(*) FROM words").fetchone()[0], words_before)
        self.assertEqual(
            list(map(tuple, con.execute("SELECT book_id,word_id,seq FROM wordbook_entries ORDER BY book_id,seq"))),
            snapshot,
        )
        con.close()


if __name__ == "__main__":
    unittest.main()
