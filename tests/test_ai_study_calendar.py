# -*- coding: utf-8 -*-
"""学习日历回归：_calendar_filters 必须返回三元组，calendar_month 各语种不得抛异常。

运行：.venv/Scripts/python.exe -B -m unittest tests.test_ai_study_calendar -v
"""
from __future__ import annotations

import os
import shutil
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_study_calendar_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.config import DEFAULT_USER  # noqa: E402
from app.core.database import connect, migrate  # noqa: E402
from app.modules.study import service as study_service  # noqa: E402


class StudyCalendarTest(unittest.TestCase):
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

    def test_calendar_filters_returns_three_values(self):
        self.assertEqual(study_service._calendar_filters(None), (True, "", True))
        self.assertEqual(study_service._calendar_filters("en"), (True, " AND COALESCE(book_id,'') NOT LIKE 'ja-%'", True))
        self.assertEqual(study_service._calendar_filters("de"), (False, " AND COALESCE(book_id,'') NOT LIKE 'ja-%'", False))
        self.assertEqual(study_service._calendar_filters("ja"), (True, " AND book_id LIKE 'ja-%'", False))

    def test_calendar_month_never_unpacks_none(self):
        for lang in (None, "en", "ja", "de", "fr", "es", "ko"):
            with self.subTest(language=lang):
                res = study_service.calendar_month(self.con, DEFAULT_USER, 2026, 12, language=lang)
                self.assertIsInstance(res, dict)
                self.assertTrue(res, "calendar_month 至少应返回日历结构")


if __name__ == "__main__":
    unittest.main()
