# -*- coding: utf-8 -*-
"""B3/B5 阅读器升级后端测试：章节懒翻译 + 电子书进度写库（独立临时数据目录）。

运行：.venv/Scripts/python.exe -B -m unittest tests.test_ai_reader_upgrade -v
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_reader_upgrade_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import repository as old_repo  # noqa: E402
from app.modules.ai import workbench_repo as repo  # noqa: E402
from app.modules.ai import workbench_service as wb  # noqa: E402
from app.infra import llm  # noqa: E402

TABLES = ("ai_articles", "library_books", "folders", "ai_workbench_artifacts", "ai_workbench_sessions", "ai_workbench_messages")


class ReaderUpgradeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.con = connect()
        migrate(cls.con)

    @classmethod
    def tearDownClass(cls):
        try:
            cls.con.close()
        except Exception:  # noqa: BLE001
            pass

    def setUp(self):
        for t in TABLES:
            self.con.execute(f"DELETE FROM {t}")
        self.con.commit()

    def _chapter(self, paragraphs, chapter_no=1, kind="book", lang="en"):
        meta = {"kind": kind, "book_id": "bk1", "book_title": "Test Book", "chapter_no": chapter_no, "total_chapters": 3}
        aid = old_repo.insert_article(
            self.con, user_id=wb.DEFAULT_USER, title=f"Test Book · Chapter {chapter_no}", topic="ebook",
            level="", genre="book", paragraphs_json=json.dumps(paragraphs, ensure_ascii=False), summary_zh="",
            target_words_json="[]", created_at="2026-12-23 22:00:00", lang=lang, meta_json=json.dumps(meta, ensure_ascii=False),
        )
        self.con.commit()
        return int(aid)

    def test_translate_only_missing_sentences_and_persist(self):
        aid = self._chapter([
            [{"text": "Hello world.", "zh": "你好世界。"}, {"text": "Good morning.", "zh": ""}],
            [{"text": "See you.", "zh": ""}],
        ])
        calls = []

        def fake(system, user, **kwargs):
            calls.append((system, json.loads(user), kwargs))
            return {"translations": ["早上好。", "再见。"]}

        with mock.patch.object(wb.llm, "complete_json", side_effect=fake):
            out = wb.translate_artifact(self.con, f"legacy-{aid}")
        self.assertEqual(out["translated"], 2)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][1]["texts"], ["Good morning.", "See you."])
        self.assertEqual(calls[0][1]["lang"], "en")
        row = old_repo.get_article_row(self.con, aid, wb.DEFAULT_USER)
        paras = json.loads(row["paragraphs_json"])
        self.assertEqual([s["zh"] for s in paras[0]], ["你好世界。", "早上好。"])
        self.assertEqual(paras[1][0]["zh"], "再见。")
        # 输出的 artifact 是新译文
        flat = [s for p in out["artifact"]["data"]["paragraphs"] for s in (p.get("sentences") or [])]
        self.assertEqual([s["zh"] for s in flat], ["你好世界。", "早上好。", "再见。"])
        # 第二次调用：不要重复调模型
        with mock.patch.object(wb.llm, "complete_json", side_effect=AssertionError("should not be called")):
            again = wb.translate_artifact(self.con, f"legacy-{aid}")
        self.assertEqual(again["translated"], 0)

    def test_translate_bad_result_does_not_save(self):
        aid = self._chapter([[{"text": "One.", "zh": ""}, {"text": "Two.", "zh": ""}]])
        before = old_repo.get_article_row(self.con, aid, wb.DEFAULT_USER)["paragraphs_json"]
        with mock.patch.object(wb.llm, "complete_json", return_value={"translations": ["只有一句"]}):
            with self.assertRaises(llm.LLMError):
                wb.translate_artifact(self.con, f"legacy-{aid}")
        after = old_repo.get_article_row(self.con, aid, wb.DEFAULT_USER)["paragraphs_json"]
        self.assertEqual(before, after)

    def test_translate_rejects_non_book_and_missing(self):
        aid = self._chapter([[{"text": "Hi.", "zh": ""}]], kind="reading")
        with self.assertRaises(ValueError):
            wb.translate_artifact(self.con, f"legacy-{aid}")
        with self.assertRaises(LookupError):
            wb.translate_artifact(self.con, "legacy-99999")
        with self.assertRaises(ValueError):
            wb.translate_artifact(self.con, "a1")

    def test_book_progress_written_and_clamped(self):
        repo.upsert_book(self.con, book_id="bk1", user_id=wb.DEFAULT_USER, lang="en", title="Test Book", last_article_id=3)
        out = wb.save_book_progress(self.con, "bk1", 2, 5, 120, last_article_id=7)
        prog = out.get("progress") or {}
        self.assertEqual((prog.get("chapter"), prog.get("section"), prog.get("pct")), (2, 5, 100))
        self.assertEqual(int(out.get("last_article_id") or 0), 7)
        row = repo.get_book_row(self.con, "bk1", wb.DEFAULT_USER)
        stored = json.loads(row["progress_json"])
        self.assertEqual(stored, {"chapter": 2, "section": 5, "pct": 100})
        out2 = wb.save_book_progress(self.con, "bk1", 0, -3, -9, last_article_id=0)
        prog2 = out2.get("progress") or {}
        self.assertEqual((prog2.get("chapter"), prog2.get("section"), prog2.get("pct")), (1, 0, 0))
        # 原有 last_article_id 不被清零
        self.assertEqual(int(out2.get("last_article_id") or 0), 7)
        with self.assertRaises(LookupError):
            wb.save_book_progress(self.con, "nope", 1, 0, 0)

    def test_legacy_article_out_book_id_and_chapter(self):
        aid = self._chapter([[{"text": "Hi.", "zh": ""}]], chapter_no=2)
        row = old_repo.get_article_row(self.con, aid, wb.DEFAULT_USER)
        out = wb._legacy_article_out(row)
        self.assertEqual(out["kind"], "book")
        self.assertEqual(out["book_id"], "bk1")
        self.assertEqual(out["chapter_no"], 2)
        self.assertEqual(out["source"], "legacy")
        self.assertEqual(out["id"], f"legacy-{aid}")


if __name__ == "__main__":
    unittest.main()
