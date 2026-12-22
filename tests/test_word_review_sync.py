# -*- coding: utf-8 -*-
"""已学词组/单词必须实时进入复习；旧计划缓存不能让新学内容消失。"""
import json
import sqlite3
import unittest
from unittest.mock import patch

from app.core import database as db
from app.modules.word import repository, service


class ReviewSyncTests(unittest.TestCase):
    def setUp(self):
        self.con = sqlite3.connect(":memory:")
        self.con.row_factory = sqlite3.Row
        self.con.execute("PRAGMA foreign_keys = ON")
        db.migrate(self.con)
        self.con.execute(
            "INSERT INTO wordbooks(id,name,category,description,length,sort) "
            "VALUES('test','测试词书','', '', 0, 0)"
        )
        self.words = ["give up", "look after", "take off", "in front of", "break down"]
        for seq, word in enumerate(self.words, 1):
            cur = self.con.execute(
                "INSERT INTO words(word,pos,translation,source) VALUES(?, 'phr.', '测试释义','ecdict')",
                (word,),
            )
            self.con.execute(
                "INSERT INTO wordbook_entries(book_id,word_id,seq) VALUES('test',?,?)",
                (cur.lastrowid, seq),
            )
        self.con.commit()
        self.user = "review-test"
        self.book = "test"

    def tearDown(self):
        self.con.close()

    def _state(self, word, **kw):
        values = dict(
            learned=1, learned_by="manual", learned_at=service.today_local(),
            wrong_times=0, wrong_at="", viewed=1, trans_ok=0, spell_ok=0,
            fsrs_json="",
        )
        values.update(kw)
        repository.upsert_word_state_full(
            self.con, self.user, self.book, word=word, **values
        )
        self.con.commit()

    def test_manual_learning_phrase_appears_without_waiting_for_a_new_day(self):
        repository.upsert_book_settings(
            self.con, self.user, self.book, per_day=5, review_total=10, start_index=0
        )
        self.con.commit()
        self.assertEqual(service.review_plan(self.con, self.user, self.book)["words"], [])
        # 模拟当天较早的响应已经把空列表写入缓存。
        for word in ("give up", "look after", "take off"):
            service.mark_word(self.con, self.user, self.book, word, True)
        plan = service.review_plan(self.con, self.user, self.book)
        self.assertEqual(plan["words"], ["give up", "look after", "take off"])
        self.assertEqual(plan["stats"]["pool"], 3)
        self.assertEqual(plan["stats"]["planned"], 3)
        self.assertEqual(plan["mix"]["today_learned"], 3)
        row = repository.get_daily_row(
            self.con, self.user, self.book, service.today_local()
        )
        self.assertEqual(json.loads(row["review_words_json"]), plan["words"])

        service.mark_word(self.con, self.user, self.book, "look after", False)
        self.assertEqual(
            service.review_plan(self.con, self.user, self.book)["words"],
            ["give up", "take off"],
        )

    def test_review_plan_repairs_stale_empty_or_removed_word_cache(self):
        self._state("give up")
        self._state("look after")
        service.get_or_create_today(self.con, self.user, self.book)
        repository.upsert_daily_state(
            self.con, self.user, self.book, date=service.today_local(),
            phase="new", torn=0, words_json="[]", viewed_json="{}",
            trans_ok_json="{}", spell_ok_json="{}",
            review_words_json="[]",
        )
        self.con.commit()
        self.assertEqual(
            service.review_plan(self.con, self.user, self.book)["words"],
            ["give up", "look after"],
        )
        repository.upsert_daily_state(
            self.con, self.user, self.book, date=service.today_local(),
            phase="new", torn=0, words_json="[]", viewed_json="{}",
            trans_ok_json="{}", spell_ok_json="{}",
            review_words_json='["deleted phrase", "look after"]',
        )
        self.con.commit()
        self.assertEqual(
            service.review_plan(self.con, self.user, self.book)["words"],
            ["give up", "look after"],
        )

    def test_random_plan_drops_dead_cache_and_shows_only_due_words(self):
        today = service.today_local()
        self._state("give up", fsrs_json=json.dumps({"due": today, "stability": 1}))
        self._state("look after", fsrs_json=json.dumps({"due": "2099-01-01", "stability": 5}))
        self._state("take off", fsrs_json=json.dumps({"due": today, "stability": 1}))
        service.get_or_create_today(self.con, self.user, self.book)
        repository.upsert_daily_state(
            self.con, self.user, self.book, date=today,
            phase="new", torn=0, words_json="[]", viewed_json="{}",
            trans_ok_json="{}", spell_ok_json="{}",
            review_words_json="[]", random_words_json='["deleted phrase", "look after"]',
        )
        self.con.commit()
        plan = service.random_plan(self.con, self.user, self.book)
        self.assertEqual(plan["mode"], "due")
        self.assertEqual(plan["words"], ["give up", "take off"])
        self.assertEqual(plan["due_count"], 2)
        self.assertNotIn("look after", plan["words"])

    def test_answer_or_mark_invalidates_random_cache(self):
        today = service.today_local()
        future = json.dumps({"due": "2099-01-01", "stability": 5})
        for word in self.words[:3]:
            self._state(word, fsrs_json=future)
        service.get_or_create_today(self.con, self.user, self.book)
        with patch.object(service.random, "shuffle", side_effect=lambda xs: xs.reverse()) as shuffle:
            first = service.random_plan(self.con, self.user, self.book)
            self.assertEqual(first["mode"], "random")
            self.assertEqual(first["words"], list(reversed(self.words[:3])))
            self.assertEqual(shuffle.call_count, 1)
            # 同一天再次进入，池未变时可以复用已抽到的名单。
            self.assertEqual(service.random_plan(self.con, self.user, self.book)["words"], first["words"])
            self.assertEqual(shuffle.call_count, 1)
            service.apply_answer_effects(
                self.con, self.user, self.book, kind="random", mode="study",
                word="take off", correct=True,
            )
            self.con.commit()
            again = service.random_plan(self.con, self.user, self.book)
            self.assertEqual(again["mode"], "random")
            self.assertEqual(again["words"], list(reversed(self.words[:3])))
            self.assertEqual(shuffle.call_count, 2)
            service.mark_word(self.con, self.user, self.book, "look after", False)
            self.assertEqual(
                service.random_plan(self.con, self.user, self.book)["words"],
                ["take off", "give up"],
            )
            self.assertEqual(shuffle.call_count, 3)


if __name__ == "__main__":
    unittest.main()
