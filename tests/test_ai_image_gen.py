# -*- coding: utf-8 -*-
"""生图模块 + 工作台「自然语言生图」分支回归测试。

运行：.venv/Scripts/python.exe -m unittest tests.test_ai_image_gen -v

全部使用独立临时数据目录（.tmp/test_image_gen_data），不会碰真实 data/ 与真实 API Key。
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import sys
import unittest
import urllib.error
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_image_gen_data"
TMP.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("DEEPSPACE_DATA_DIR", str(TMP))

from app.core import config as cfg  # noqa: E402
from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import image_gen as ig  # noqa: E402
from app.modules.ai import workbench_service as wb  # noqa: E402

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 48
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 48
WEBP_BYTES = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 24
GIF_BYTES = b"GIF89a" + b"\x00" * 24
FAKE_URL = "/api/ai/workbench/images/gen-" + "a" * 20 + ".png"


class _TmpDataMixin:
    def _use_tmp_data(self):
        patcher = mock.patch.object(cfg, "DATA_DIR", str(TMP))
        patcher.start()
        self.addCleanup(patcher.stop)
        cfg_file = TMP / "image.json"
        if cfg_file.exists():
            cfg_file.unlink()
        shutil.rmtree(TMP / "images", ignore_errors=True)


class ImageGenConfigTest(_TmpDataMixin, unittest.TestCase):
    def setUp(self):
        self._use_tmp_data()

    def test_public_config_masks_key_and_key_survives_edit(self):
        self.assertFalse(ig.public_config()["configured"])
        pub = ig.save_config("https://api.example.com/v1/", "sk-test-secret-1234", "gpt-image-1")
        self.assertTrue(pub["configured"])
        self.assertEqual(pub["base_url"], "https://api.example.com/v1")
        self.assertEqual(pub["model"], "gpt-image-1")
        self.assertTrue(pub["has_key"])
        self.assertEqual(pub["key_hint"], "••••1234")
        self.assertNotIn("sk-test-secret-1234", str(pub))
        # 生图配置独立存放：image.json，不是 aichat.json
        raw = (TMP / "image.json").read_text(encoding="utf-8")
        self.assertIn("sk-test-secret-1234", raw)
        self.assertFalse((TMP / "aichat.json").exists())
        # 留空 Key 保持原 Key；改模型不影响 Key
        pub2 = ig.save_config("https://api.example.com", "", "gpt-image-2")
        self.assertTrue(pub2["has_key"])
        self.assertEqual(pub2["key_hint"], "••••1234")
        self.assertEqual(pub2["model"], "gpt-image-2")
        self.assertEqual(ig.get_config()["api_key"], "sk-test-secret-1234")
        # 清除 Key
        pub3 = ig.save_config("https://api.example.com", "", "gpt-image-2", clear_key=True)
        self.assertFalse(pub3["has_key"])
        self.assertFalse(pub3["configured"])

    def test_invalid_base_url_rejected(self):
        with self.assertRaises(ValueError):
            ig.save_config("ftp://bad.example.com", "sk-x", "m")
        with self.assertRaises(ValueError):
            ig.save_config("javascript:alert(1)", "sk-x", "m")

    def test_endpoint_rules(self):
        cases = {
            "https://api.example.com/v1": "https://api.example.com/v1/images/generations",
            "https://api.example.com/v1/": "https://api.example.com/v1/images/generations",
            "https://api.example.com/v1/images/generations": "https://api.example.com/v1/images/generations",
            "https://api.example.com/openai/v1": "https://api.example.com/openai/v1/images/generations",
            "https://api.example.com": "https://api.example.com/v1/images/generations",
        }
        for base, want in cases.items():
            with self.subTest(base=base):
                self.assertEqual(ig._image_endpoint(base), want)
        with self.assertRaises(ig.ImageGenError):
            ig._image_endpoint("")

    def test_resolve_image_path_rejects_traversal(self):
        self.assertIsNone(ig.resolve_image_path("../image.json"))
        self.assertIsNone(ig.resolve_image_path("gen-nothex.png"))
        self.assertIsNone(ig.resolve_image_path("gen-" + "a" * 20 + ".png"))  # 文件不存在
        images = TMP / "images"
        images.mkdir(parents=True, exist_ok=True)
        name = "gen-" + "b" * 20 + ".png"
        (images / name).write_bytes(PNG_BYTES)
        got = ig.resolve_image_path(name)
        self.assertIsNotNone(got)
        self.assertEqual(got.name, name)
        self.assertIsNone(ig.resolve_image_path("..%2Fimage.json"))
        self.assertIsNone(ig.resolve_image_path(""))

    def test_magic_bytes(self):
        self.assertEqual(ig._ext_from_bytes(PNG_BYTES), "png")
        self.assertEqual(ig._ext_from_bytes(JPEG_BYTES), "jpg")
        self.assertEqual(ig._ext_from_bytes(WEBP_BYTES), "webp")
        self.assertEqual(ig._ext_from_bytes(GIF_BYTES), "gif")
        self.assertEqual(ig._ext_from_bytes(b"not an image"), "")


class ImageGenerateTest(_TmpDataMixin, unittest.TestCase):
    def setUp(self):
        self._use_tmp_data()

    def _configured(self):
        ig.save_config("https://api.example.com/v1", "sk-secret-9999", "gpt-image-1")

    def test_b64_png_is_saved_and_returned(self):
        self._configured()
        body = json.dumps({"data": [{"b64_json": base64.b64encode(PNG_BYTES).decode()}]})
        with mock.patch.object(ig, "_http_post_json", return_value=(200, body)) as m_post:
            res = ig.generate_image("a calm study desk by a window")
        self.assertTrue(res["url"].startswith("/api/ai/workbench/images/gen-"))
        self.assertTrue(res["url"].endswith(".png"))
        self.assertEqual(res["bytes"], len(PNG_BYTES))
        self.assertEqual(res["model"], "gpt-image-1")
        self.assertEqual(res["prompt"], "a calm study desk by a window")
        saved = TMP / "images" / res["file"]
        self.assertTrue(saved.is_file())
        self.assertEqual(saved.read_bytes(), PNG_BYTES)
        self.assertEqual(ig.resolve_image_path(res["file"]), saved.resolve())
        m_post.assert_called_once()
        url, headers, payload, timeout = m_post.call_args.args
        self.assertEqual(url, "https://api.example.com/v1/images/generations")
        self.assertEqual(headers["Authorization"], "Bearer sk-secret-9999")
        self.assertEqual(payload, {"model": "gpt-image-1", "prompt": "a calm study desk by a window", "n": 1})
        self.assertEqual(timeout, ig.DEFAULT_TIMEOUT)

    def test_url_jpeg_is_downloaded(self):
        self._configured()
        body = json.dumps({"data": [{"url": "https://cdn.example.com/out.jpg"}]})
        with mock.patch.object(ig, "_http_post_json", return_value=(200, body)), \
                mock.patch.object(ig, "_http_get_bytes", return_value=(200, JPEG_BYTES)) as m_get:
            res = ig.generate_image("a cat")
        self.assertTrue(res["url"].endswith(".jpg"))
        self.assertEqual((TMP / "images" / res["file"]).read_bytes(), JPEG_BYTES)
        m_get.assert_called_once_with("https://cdn.example.com/out.jpg", timeout=60.0)

    def test_errors_are_mapped_and_key_never_leaks(self):
        with self.subTest("未配置"):
            with self.assertRaises(ig.ImageGenError) as ctx:
                ig.generate_image("a cat")
            self.assertEqual(ctx.exception.code, "no_image_config")
        self._configured()
        cases = [
            ("401", {"status": 401, "text": "Incorrect API key provided: sk-secret-9999"}, "invalid_image_key", 400),
            ("403", {"status": 403, "text": "forbidden"}, "invalid_image_key", 400),
            ("429", {"status": 429, "text": "rate limit sk-secret-9999"}, "image_rate_limit", 400),
            ("404", {"status": 404, "text": "not found"}, "image_not_found", 400),
            ("500", {"status": 500, "text": "upstream error"}, "image_http", 502),
            ("bad_json", {"status": 200, "text": "<html>not json</html>"}, "bad_response", 502),
            ("no_data", {"status": 200, "payload": {"data": []}}, "bad_response", 502),
            ("not_image", {"status": 200, "payload": {"data": [{"b64_json": base64.b64encode(b"hello world").decode()}]}}, "bad_response", 502),
            ("timeout", {"raises": TimeoutError("slow")}, "timeout", 504),
            ("timeout_urlerror", {"raises": urllib.error.URLError(TimeoutError("timed out"))}, "timeout", 504),
            ("network", {"raises": urllib.error.URLError("refused")}, "network", 502),
        ]
        for name, spec, code, status in cases:
            with self.subTest(name):
                if "raises" in spec:
                    ctxm = mock.patch.object(ig, "_http_post_json", side_effect=spec["raises"])
                else:
                    text = spec.get("text") or json.dumps(spec.get("payload"))
                    ctxm = mock.patch.object(ig, "_http_post_json", return_value=(spec["status"], text))
                with ctxm, self.assertRaises(ig.ImageGenError) as ctx:
                    ig.generate_image("a cat")
                self.assertEqual(ctx.exception.code, code)
                self.assertEqual(ctx.exception.status_code, status)
                self.assertNotIn("sk-secret-9999", str(ctx.exception))

    def test_download_failures_are_mapped(self):
        self._configured()
        body = json.dumps({"data": [{"url": "https://cdn.example.com/out.png"}]})
        with self.subTest("下载超时"):
            with mock.patch.object(ig, "_http_post_json", return_value=(200, body)), \
                    mock.patch.object(ig, "_http_get_bytes", side_effect=urllib.error.URLError(TimeoutError("timed out"))):
                with self.assertRaises(ig.ImageGenError) as ctx:
                    ig.generate_image("a cat")
            self.assertEqual(ctx.exception.code, "timeout")
        with self.subTest("下载 404"):
            with mock.patch.object(ig, "_http_post_json", return_value=(200, body)), \
                    mock.patch.object(ig, "_http_get_bytes", return_value=(404, b"")):
                with self.assertRaises(ig.ImageGenError) as ctx:
                    ig.generate_image("a cat")
            self.assertEqual(ctx.exception.code, "image_download")
        with self.subTest("太大"):
            with mock.patch.object(ig, "_http_post_json", return_value=(200, body)), \
                    mock.patch.object(ig, "_http_get_bytes", return_value=(200, b"\x89PNG\r\n\x1a\n" + b"\x00" * (ig.MAX_IMAGE_BYTES + 1))):
                with self.assertRaises(ig.ImageGenError) as ctx:
                    ig.generate_image("a cat")
            self.assertEqual(ctx.exception.code, "bad_response")


class WorkbenchImageBranchTest(_TmpDataMixin, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._patcher = mock.patch.object(cfg, "DATA_DIR", str(TMP))
        cls._patcher.start()
        con = connect()
        migrate(con)
        con.close()

    @classmethod
    def tearDownClass(cls):
        cls._patcher.stop()
        shutil.rmtree(TMP, ignore_errors=True)

    def setUp(self):
        cfg_file = TMP / "image.json"
        if cfg_file.exists():
            cfg_file.unlink()
        self.con = connect()
        for table in (
            "ai_workbench_messages", "ai_workbench_artifacts", "ai_workbench_sessions",
            "ai_workbench_book_drafts", "library_books", "ai_articles",
        ):
            self.con.execute("DELETE FROM " + table)
        self.con.commit()
        self.session = wb.create_session(self.con, lang="en")
        self.sid = self.session["id"]

    def tearDown(self):
        self.con.close()

    def _send(self, text: str):
        payload = SimpleNamespace(message=text, course_id="", artifact_id="", want_image=True)
        return wb.send_message(self.con, self.sid, payload)

    def _gen_patch(self, prompt_echo: str | None = None):
        def fake_generate(prompt):
            return {
                "url": FAKE_URL,
                "file": os.path.basename(FAKE_URL),
                "bytes": len(PNG_BYTES),
                "model": "gpt-image-1",
                "prompt": prompt if prompt_echo is None else prompt_echo,
            }

        return mock.patch.object(ig, "generate_image", side_effect=fake_generate)

    def test_without_config_returns_guidance_and_never_calls_planner(self):
        payload = SimpleNamespace(message="画一只猫", course_id="", artifact_id="", want_image=True)
        with mock.patch.object(wb, "_plan", side_effect=AssertionError("plan 不应被调用")), \
                mock.patch.object(wb.llm, "call_messages", side_effect=AssertionError("不应调用对话模型")):
            res = wb.send_message(self.con, self.sid, payload)
        self.assertEqual(res["action"], "image.unavailable")
        msg = res["assistant_message"]
        self.assertIsNotNone(msg)
        self.assertEqual(msg["meta"]["tool"], "image")
        self.assertEqual(msg["meta"]["action"], "image.unavailable")
        self.assertIn("生图模型", msg["content"])
        self.assertEqual([m["role"] for m in res["session"]["messages"]], ["user", "assistant"])
        self.assertEqual(self.con.execute("SELECT COUNT(*) AS n FROM library_books").fetchone()["n"], 0)

    def test_want_image_uses_llm_prompt_and_saves_image_meta(self):
        ig.save_config("https://api.example.com/v1", "sk-secret-9999", "gpt-image-1")
        with mock.patch.object(wb, "_plan", side_effect=AssertionError("plan 不应被调用")), \
                mock.patch.object(wb.llm, "call_messages", return_value='"A cozy reading nook, warm lamp, open book"') as m_llm, \
                self._gen_patch() as m_gen:
            res = self._send("画一个温馨的阅读角落")
        self.assertEqual(res["action"], "image.create")
        msg = res["assistant_message"]
        meta = msg["meta"]
        self.assertEqual(meta["tool"], "image")
        self.assertEqual(meta["image_url"], FAKE_URL)
        self.assertEqual(meta["image_prompt"], "A cozy reading nook, warm lamp, open book")
        self.assertEqual(meta["prompt_source"], "llm")
        self.assertNotIn("cover_book_id", meta)
        self.assertIn("画好了", msg["content"])
        self.assertIn("图像提示词", m_llm.call_args.kwargs["system"])
        m_gen.assert_called_once_with("A cozy reading nook, warm lamp, open book")
        row = self.con.execute(
            "SELECT meta_json FROM ai_workbench_messages WHERE session_id=? AND role='assistant' ORDER BY id DESC LIMIT 1",
            (self.sid,),
        ).fetchone()
        self.assertIn(FAKE_URL, row["meta_json"])
        self.assertNotIn("sk-secret-9999", row["meta_json"])
        self.assertEqual([m["role"] for m in res["session"]["messages"]], ["user", "assistant"])

    def test_llm_failure_falls_back_to_original_prompt(self):
        ig.save_config("https://api.example.com/v1", "sk-secret-9999", "gpt-image-1")
        with mock.patch.object(wb, "_plan", side_effect=AssertionError("plan 不应被调用")), \
                mock.patch.object(wb.llm, "call_messages", side_effect=RuntimeError("llm down")), \
                self._gen_patch() as m_gen:
            res = self._send("画一只在窗边晒太阳的橘猫")
        meta = res["assistant_message"]["meta"]
        self.assertEqual(res["action"], "image.create")
        self.assertEqual(meta["prompt_source"], "fallback")
        self.assertEqual(meta["image_prompt"], "画一只在窗边晒太阳的橘猫")
        m_gen.assert_called_once_with("画一只在窗边晒太阳的橘猫")

    def test_cover_prompt_links_to_named_book_only(self):
        ig.save_config("https://api.example.com/v1", "sk-secret-9999", "gpt-image-1")
        books = [{"book_id": "b1", "title": "The Book of Small Days"}]
        with mock.patch.object(wb, "_plan", side_effect=AssertionError("plan 不应被调用")), \
                mock.patch.object(wb.repo, "list_book_rows", return_value=books), \
                mock.patch.object(wb.llm, "call_messages", return_value="A book cover with a small sun"), \
                self._gen_patch():
            res = self._send("给 The Book of Small Days 画一张封面")
            meta = res["assistant_message"]["meta"]
            self.assertEqual(meta["cover_book_id"], "b1")
            self.assertEqual(meta["cover_book_title"], "The Book of Small Days")
            self.assertIn("设为《The Book of Small Days》的封面", res["assistant_message"]["content"])
            # 没有点名书、也没提封面：不关联书卡
            with mock.patch.object(wb.llm, "call_messages", return_value="A cat on a windowsill"):
                res2 = self._send("画一只猫")
            self.assertNotIn("cover_book_id", res2["assistant_message"]["meta"])
            self.assertNotIn("设为", res2["assistant_message"]["content"])
        # 生图不自动改书封面 / 不动任何学习数据
        self.assertEqual(self.con.execute("SELECT COUNT(*) AS n FROM library_books").fetchone()["n"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
