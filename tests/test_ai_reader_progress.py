# -*- coding: utf-8 -*-
"""阅读器 v3 后端：阅读进度/偏好写库（迁移 016 + 接口 + 跨语种）。"""
import os
import shutil
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT.parent / ".tmp" / "test_reader_progress_data"
if TMP.exists():
    shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.database import migrate  # noqa: E402
from app.infra.llm import LLMError  # noqa: E402
from app.modules.ai import workbench_router as router  # noqa: E402
from app.modules.ai.workbench_repo import now_str  # noqa: E402
from app.modules.ai.workbench_schemas import WbReaderPrefsIn, WbReaderProgressIn  # noqa: E402
from pydantic import ValidationError  # noqa: E402


class ReaderProgressApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.con = sqlite3.connect(str(TMP / "deepspace.db"))
        cls.con.row_factory = sqlite3.Row
        migrate(cls.con)

    @classmethod
    def tearDownClass(cls):
        cls.con.close()

    def setUp(self):
        self.con.execute("DELETE FROM ai_reading_progress")
        self.con.execute("DELETE FROM ai_reader_prefs")
        self.con.commit()

    def _put_progress(self, aid, lang="en", version=1, page=3, block=8, top=0):
        return router.reader_progress_save(
            WbReaderProgressIn(
                artifact_id=aid, lang=lang, version=version,
                page_index=page, block_index=block, scroll_top=top,
            ),
            con=self.con,
        )

    def test_empty_state_has_no_progress_or_prefs(self):
        r = router.reader_state(artifact_id="a1", con=self.con)
        self.assertEqual(r, {"progress": None, "prefs": None})

    def test_progress_roundtrip_and_overwrite(self):
        r = self._put_progress("a10", page=4, block=12)
        self.assertTrue(r["ok"])
        self.assertEqual(r["progress"]["page_index"], 4)
        self.assertEqual(r["progress"]["block_index"], 12)
        self._put_progress("a10", page=9, block=30, version=2)
        st = router.reader_state(artifact_id="a10", con=self.con)
        p = st["progress"]
        self.assertEqual((p["page_index"], p["block_index"], p["version"]), (9, 30, 2))
        self.assertEqual(p["lang"], "en")
        self.assertNotIn("a10", str(st["prefs"]))

    def test_progress_is_per_artifact_and_per_language(self):
        self._put_progress("a-en-1", lang="en", page=1, block=2)
        self._put_progress("a-ja-1", lang="ja", page=6, block=20)
        self._put_progress("legacy-8", lang="de", page=0, block=0, top=120)
        en = router.reader_state(artifact_id="a-en-1", con=self.con)["progress"]
        ja = router.reader_state(artifact_id="a-ja-1", con=self.con)["progress"]
        de = router.reader_state(artifact_id="legacy-8", con=self.con)["progress"]
        self.assertEqual(en["page_index"], 1)
        self.assertEqual(ja["page_index"], 6)
        self.assertEqual(ja["lang"], "ja")
        self.assertEqual(de["scroll_top"], 120)
        self.assertIsNone(router.reader_state(artifact_id="nope", con=self.con)["progress"])

    def test_legacy_scroll_artifact_id_accepted(self):
        r = self._put_progress("legacy-12", page=0, block=0, top=340)
        self.assertEqual(r["progress"]["scroll_top"], 340)
        self.assertEqual(r["progress"]["artifact_id"], "legacy-12")

    def test_prefs_roundtrip_and_defaults(self):
        r = router.reader_prefs_save(WbReaderPrefsIn(font=2, line=0, density=3), con=self.con)
        self.assertEqual((r["prefs"]["font"], r["prefs"]["line"], r["prefs"]["density"]), (2, 0, 3))
        router.reader_prefs_save(WbReaderPrefsIn(font=3, line=2, density=4), con=self.con)
        st = router.reader_state(artifact_id="", con=self.con)
        self.assertIsNone(st["progress"])
        self.assertEqual((st["prefs"]["font"], st["prefs"]["line"], st["prefs"]["density"]), (3, 2, 4))

    def test_prefs_are_global_for_all_languages(self):
        router.reader_prefs_save(WbReaderPrefsIn(font=0, line=1, density=2), con=self.con)
        self._put_progress("a10", lang="en", page=0, block=0)
        self._put_progress("legacy-3", lang="ja", page=2, block=4)
        for aid in ("a10", "legacy-3"):
            st = router.reader_state(artifact_id=aid, con=self.con)
            self.assertEqual(st["prefs"]["font"], 0)
            self.assertEqual(st["prefs"]["density"], 2)

    def test_invalid_payload_rejected(self):
        with self.assertRaises(ValidationError):
            WbReaderProgressIn(artifact_id="")
        with self.assertRaises(ValidationError):
            WbReaderPrefsIn(font=9)
        with self.assertRaises(ValidationError):
            WbReaderPrefsIn(density=9)
        self.assertIsNone(router.reader_state(artifact_id="x", con=self.con)["prefs"])

    def test_tables_created_by_migration_016(self):
        names = {r[0] for r in self.con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertIn("ai_reading_progress", names)
        self.assertIn("ai_reader_prefs", names)
        # 原有成果表仍在（迁移只新增）
        self.assertIn("ai_workbench_artifacts", names)
        self.assertIn("ai_articles", names)
        self.assertIn("library_books", names)


if __name__ == "__main__":
    unittest.main()
