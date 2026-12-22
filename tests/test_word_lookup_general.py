# -*- coding: utf-8 -*-
"""查词服务对词组/缩写/普通词的通用词条适配测试。"""
import sqlite3
import unittest
from unittest import mock

from app.modules.word import repository, service


class DominantPosTests(unittest.TestCase):
    def test_empty_pos_infers_phrase_and_abbr(self):
        self.assertEqual(service._dominant_pos("", "take off"), "phrase")
        self.assertEqual(service._dominant_pos("", "in front of"), "phrase")
        self.assertEqual(service._dominant_pos("", "USA"), "abbr")
        self.assertEqual(service._dominant_pos("", "a.m."), "abbr")
        self.assertEqual(service._dominant_pos("", "T-shirt"), "")
        self.assertEqual(service._dominant_pos("", "curtsied"), "")

    def test_explicit_pos_still_wins(self):
        self.assertEqual(service._dominant_pos("n:90/v:10", "ice cream"), "noun")
        self.assertEqual(service._dominant_pos("phrase", "take off"), "phrase")
        self.assertEqual(service._dominant_pos("abbr", "USA"), "abbr")

    def test_unknown_code_does_not_fall_back_to_noun(self):
        self.assertEqual(service._dominant_pos("z:100", "word"), "")
        self.assertEqual(service._dominant_pos("j:10/n:90", "large"), "noun")


class TokenAndCandidateTests(unittest.TestCase):
    def test_token_keeps_abbreviation_period_and_cleans_sentence_punctuation(self):
        self.assertEqual(service._lookup_token("a.m."), "a.m.")
        self.assertEqual(service._lookup_token("etc.,"), "etc.")
        self.assertEqual(service._lookup_token("  take   off! "), "take off")
        self.assertEqual(service._lookup_token("curtsied."), "curtsied.")
        self.assertEqual(service._lookup_token("don’t"), "don't")
        for bad in ("", "!!!", "...", "a" * 65, "中文"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                service._lookup_token(bad)

    def test_candidates_include_dotted_and_plain_forms(self):
        cleaned = service._lookup_token("  take   off! ")
        self.assertIn("take off", service._lookup_candidates(cleaned))
        dotted = service._lookup_candidates("a.m.")
        self.assertEqual(dotted[0], "a.m.")
        self.assertIn("a.m", dotted)
        self.assertIn("a.m.", dotted)
        monday = service._lookup_candidates("Monday.")
        self.assertIn("Monday.", monday)
        self.assertIn("monday", monday)


class LookupPayloadTests(unittest.TestCase):
    def test_local_phrase_row(self):
        row = {
            "word": "give up", "phonetic": "", "pos": "", "translation": "放弃, 停止",
            "level": "", "phonetic_uk": "", "phonetic_us": "", "means_json": None,
            "sentences_json": None, "phrases_json": None, "synos_json": None,
        }
        with mock.patch.object(repository, "lookup_word_row", return_value=row):
            hit = service._lookup_local_row(None, "give up")
        self.assertEqual(hit["pos"], "phrase")
        self.assertEqual(hit["means"], [["phr.", "放弃；停止"]])
        self.assertEqual(hit["forms"], {})

    def test_ecdict_phrase_and_abbr_payload(self):
        ec = sqlite3.connect(":memory:")
        ec.row_factory = sqlite3.Row
        ec.execute("CREATE TABLE stardict (word TEXT, phonetic TEXT, pos TEXT, translation TEXT, exchange TEXT)")
        ec.executemany(
            "INSERT INTO stardict VALUES (?, ?, ?, ?, ?)",
            [
                ("take off", "", "", "拿掉, 取消", "s:takes off"),
                ("USA", "", "", "美国", "s:USAs"),
                ("curtsy", "ˈkɜːtsi", "n:60/v:40", "n. 屈膝礼\nvi. 行屈膝礼", "p:curtsied"),
            ],
        )
        phrase = service._lookup_ecdict_row(ec, "take off")
        abbr = service._lookup_ecdict_row(ec, "USA")
        plain = service._lookup_ecdict_row(ec, "curtsy")
        ec.close()
        self.assertEqual(phrase["pos"], "phrase")
        self.assertEqual(phrase["means"], [["phr.", "拿掉；取消"]])
        self.assertEqual(phrase["forms"], {})
        self.assertEqual(abbr["pos"], "abbr")
        self.assertEqual(abbr["means"], [["abbr.", "美国"]])
        self.assertEqual(abbr["forms"], {})
        self.assertEqual(plain["pos"], "noun")
        self.assertEqual(plain["forms"]["past"], "curtsied")

    def test_unlabelled_means_never_pretend_to_be_noun(self):
        self.assertEqual(service._clean_means("没有词性标注", "phrase"), [["phr.", "没有词性标注"]])
        self.assertEqual(service._clean_means("没有词性标注", ""), [["释义", "没有词性标注"]])
        self.assertEqual(service._clean_means("vt. 使高兴, 喜欢", ""), [["vt.", "使高兴；喜欢"]])


if __name__ == "__main__":
    unittest.main()
