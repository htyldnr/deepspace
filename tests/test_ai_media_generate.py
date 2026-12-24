# -*- coding: utf-8 -*-
"""v5 后端回归：封面候选生成端点 POST /media/generate（只生成并登记进图片库，不自动应用）。"""
from __future__ import annotations

import os
import shutil
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_media_gen"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import image_gen, media_store  # noqa: E402
from app.modules.ai import workbench_router as wr  # noqa: E402
from app.modules.ai.workbench_schemas import WbMediaGenerateIn  # noqa: E402


class MediaGenerateEndpointTest(unittest.TestCase):
    def setUp(self):
        self.con = connect()
        migrate(self.con)

    def tearDown(self):
        self.con.close()

    def test_generate_registers_media_and_does_not_apply_cover(self):
        res_mock = {"url": "/api/ai/workbench/images/gen-0123456789abcdef0123.png", "file": "gen-0123456789abcdef0123.png", "prompt": "x"}
        with mock.patch.object(image_gen, "generate_image", return_value=res_mock) as gen:
            r = wr.media_generate(WbMediaGenerateIn(prompt="暖黄傍晚的农场，水彩插画风"), con=self.con)
        self.assertTrue(r["ok"])
        img = r["image"]
        self.assertEqual(img["url"], "/api/ai/workbench/images/gen-0123456789abcdef0123.png")
        self.assertIn("农场", img["prompt"])
        self.assertTrue(img["source"] in ("generate", "gen"))
        self.assertEqual(gen.call_count, 1)
        arg = gen.call_args[0][0]
        self.assertIn("without any text", arg)
        self.assertIn("农场", arg)
        # 登记进图片库，未使用 → 30 天到期
        lib = media_store.list_images(self.con, filter_key="unused")
        self.assertEqual(lib["unused"], 1)
        self.assertEqual(lib["items"][0]["url"], res_mock["url"])
        self.assertEqual(lib["items"][0]["purpose"], "")
        self.assertEqual(lib["items"][0]["days_left"], 30)

    def test_empty_prompt_rejected(self):
        with self.assertRaises(Exception):
            wr.media_generate(WbMediaGenerateIn(prompt="   "), con=self.con)

    def test_generate_failure_gives_clear_error(self):
        with mock.patch.object(image_gen, "generate_image", side_effect=ValueError("还没配置生图模型")):
            with self.assertRaises(Exception) as ctx:
                wr.media_generate(WbMediaGenerateIn(prompt="一只猫"), con=self.con)
        self.assertIn("生图模型", str(getattr(ctx.exception, "detail", ctx.exception)))


if __name__ == "__main__":
    unittest.main()
