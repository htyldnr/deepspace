#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""词组词条详情：来源解析、如实保留空翻译、只补空缺且重复入库不改动。

只使用内存 SQLite，不访问网络，也不读取或写入正式数据库。
运行：python -m unittest tests.test_word_phrase_details -v
"""
from __future__ import annotations

import json
import sqlite3
import unittest
from pathlib import Path

from scripts import enrich_phrase_details as details

ROOT = Path(__file__).resolve().parents[1]
CACHE_FILE = ROOT / "scripts" / "phrase_details" / "en.json"


def _schema(con: sqlite3.Connection) -> None:
    con.executescript(
        """
        CREATE TABLE words(
            id INTEGER PRIMARY KEY, word TEXT NOT NULL, phonetic TEXT, pos TEXT
        );
        CREATE TABLE word_extras(
            word_id INTEGER PRIMARY KEY, sentences_json TEXT, phrases_json TEXT,
            synos_json TEXT
        );
        """
    )


PAYLOAD = [
    {
        "word": "break down",
        "meanings": [
            {
                "partOfSpeech": "verb",
                "synonyms": ["fail", "collapse"],
                "definitions": [
                    {
                        "definition": "To fail, to cease to function.",
                        "example": "My old computer will break down soon.",
                        "synonyms": ["stop working"],
                    },
                    {
                        "definition": "To decompose.",
                        "example": "Leaves break down into compost.",
                    },
                ],
            }
        ],
    }
]


class PhraseDetailsTests(unittest.TestCase):
    def test_real_cache_keeps_attribution_and_honest_english_definitions(self):
        cache = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        self.assertEqual(cache["_attribution"]["license"], "CC BY-SA 3.0")
        self.assertIn("Wiktionary", cache["_attribution"]["source"])
        item = cache["entries"]["break down"]
        self.assertTrue(item["ex"])
        self.assertTrue(item["syn"])
        for example, translation, definition in item["ex"]:
            self.assertTrue(example.strip())
            self.assertEqual(translation, "", "英文例句不得伪造中文翻译")
            self.assertTrue(definition.strip())
        for pos, definition, synonyms in item["syn"]:
            self.assertTrue(pos.strip())
            self.assertTrue(definition.strip())
            self.assertIsInstance(synonyms, str)

    def test_parse_entry_requires_same_phrase_and_deduplicates(self):
        parsed = details.parse_entry("  Break   Down ", PAYLOAD)
        self.assertEqual(parsed["word"], "break down")
        self.assertEqual(len(parsed["ex"]), 2)
        self.assertEqual(len(parsed["syn"]), 2)
        self.assertEqual(parsed["ex"][0][1], "")
        self.assertEqual(parsed["ex"][0][2], "To fail, to cease to function.")
        self.assertEqual(parsed["syn"][0][2], "stop working / fail / collapse")
        self.assertIsNone(details.parse_entry("take off", PAYLOAD))
        self.assertIsNone(details.parse_entry("break down", {"error": "not found"}))

    def test_apply_cache_only_fills_empty_phrase_extras_and_is_idempotent(self):
        con = sqlite3.connect(":memory:")
        _schema(con)
        con.executemany(
            "INSERT INTO words(id,word,phonetic,pos) VALUES(?,?,?,?)",
            [(1, "break down", "", "phrase"), (2, "give up", "", "phrase"),
             (3, "look after", "", "phrase"), (4, "break", "", "v.")],
        )
        own_ex = [["Do not guess.", "不要猜。"]]
        own_syn = [["phr.", "已有定义", "已有近义"]]
        con.executemany(
            "INSERT INTO word_extras(word_id,sentences_json,phrases_json,synos_json) VALUES(?,?,?,?)",
            [
                (1, "[]", "[]", "[]"),
                (3, json.dumps(own_ex), "[]", json.dumps(own_syn)),
                (4, "[]", "[]", "[]"),
            ],
        )
        cache = {"entries": {
            "break down": details.parse_entry("break down", PAYLOAD),
            "give up": {"word": "give up", "ex": [["Never give up.", "", "Stop trying."]],
                        "syn": [["v.", "Stop trying.", "quit"]]},
            "look after": {"word": "look after", "ex": [["New example.", "", "New."]],
                           "syn": [["v.", "New.", "new"]]},
            "break": {"word": "break", "ex": [["Do not fill.", "", "Irrelevant."]],
                      "syn": [["v.", "Irrelevant.", "x"]]},
        }}
        first = details.apply_cache(con, cache)
        self.assertEqual(first, {"matched": 3, "inserted": 1, "updated": 1,
                                 "examples": 3, "definitions": 3})
        saved = {row[0]: row[1:] for row in con.execute(
            "SELECT word_id,sentences_json,phrases_json,synos_json FROM word_extras")}
        self.assertEqual(len(json.loads(saved[1][0])), 2)
        self.assertEqual(len(json.loads(saved[1][2])), 2)
        self.assertEqual(json.loads(saved[2][0]), [["Never give up.", "", "Stop trying."]])
        self.assertEqual(json.loads(saved[3][0]), own_ex)
        self.assertEqual(json.loads(saved[3][2]), own_syn)
        self.assertEqual(saved[4], ("[]", "[]", "[]"), "单词扩展不在词组补充范围")
        second = details.apply_cache(con, cache)
        self.assertEqual(second, {"matched": 3, "inserted": 0, "updated": 0,
                                  "examples": 0, "definitions": 0})
        self.assertEqual({row[0]: row[1:] for row in con.execute(
            "SELECT word_id,sentences_json,phrases_json,synos_json FROM word_extras")}, saved)
        con.close()


if __name__ == "__main__":
    unittest.main()
