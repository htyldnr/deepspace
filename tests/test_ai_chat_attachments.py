# -*- coding: utf-8 -*-
"""对话附件回归（2026-12-24 主人反馈：对话页要能像 DSH 一样发图片/文件，可删、可图文混发）。

覆盖：
- 附件保存到独立数据目录（不碰真实 data/），类型/大小/空文件校验，id 不可路径穿越；
- 只发图片（无文字）也能发送，消息 meta 存附件清单，模型收到"看不到图片"的如实说明；
- 文本文件内容注入到当前用户消息，模型能看到内容；其它二进制文件如实说明无法读取；
- 非法/失效附件在写消息前就被拒绝，不产生半截用户消息。
"""
from __future__ import annotations

import os
import re
import shutil
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_attachments_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import workbench_service as wb  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


class AttachmentTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        con = connect()
        migrate(con)
        con.close()

    def setUp(self):
        self.con = connect()
        self.con.execute("DELETE FROM ai_workbench_sessions")
        self.con.execute("DELETE FROM ai_workbench_artifacts")
        self.con.execute("DELETE FROM ai_workbench_messages")
        self.con.commit()
        self.sid = wb.create_session(self.con, lang="en")["id"]

    def tearDown(self):
        self.con.close()

    # ---- 小工具 ----
    def _upload(self, name, blob):
        return wb.save_chat_attachment(self.con, self.sid, name, blob)

    def _payload(self, message="", attachments=None, want_image=False):
        return SimpleNamespace(message=message, lang="en", course_id="", artifact_id="",
                               want_image=want_image, attachments=attachments or [])

    def _roles(self):
        rows = self.con.execute(
            "SELECT role, content, meta_json FROM ai_workbench_messages WHERE session_id=? ORDER BY id", (self.sid,)
        ).fetchall()
        return [(r["role"], r["content"]) for r in rows]

    # ---- 存储与校验 ----
    def test_save_image_returns_meta_and_file(self):
        att = self._upload("cat.png", PNG)
        self.assertRegex(att["id"], r"^[a-f0-9]{32}\.png$")
        self.assertEqual(att["kind"], "image")
        self.assertEqual(att["name"], "cat.png")
        self.assertEqual(att["size"], len(PNG))
        self.assertEqual(att["url"], "/api/ai/workbench/files/" + att["id"])
        self.assertTrue(att["mime"].startswith("image/png"))
        path = wb.attachment_path(att["id"])
        self.assertIsNotNone(path)
        self.assertEqual(path.read_bytes(), PNG)

    def test_reject_bad_type_empty_and_too_large(self):
        for name, blob, frag in [
            ("virus.exe", b"MZ", "暂不支持"),
            ("empty.png", b"", "空"),
            ("huge.png", b"\x89PNG" + b"0" * (10 * 1024 * 1024), "太大"),
            ("huge.png", b"0" * (10 * 1024 * 1024 + 1), "太大"),
        ]:
            with self.subTest(name=name):
                with self.assertRaises(ValueError) as cm:
                    self._upload(name, blob)
                self.assertIn(frag, str(cm.exception))

    def test_attachment_path_blocks_traversal(self):
        for bad in ("../x.png", "..\\x.png", "a/b.png", "x" * 32 + ".png", "", None, "x" * 32 + ".exe"):
            self.assertIsNone(wb.attachment_path(bad))
        self.assertRegex(wb.save_attachment("../../evil.PNG", PNG)["name"], r"^evil\.PNG$")

    def test_upload_requires_existing_session(self):
        with self.assertRaises(LookupError):
            wb.save_chat_attachment(self.con, "wb-not-exist", "a.png", PNG)

    # ---- 发送消息 ----
    def test_image_only_message_persists_meta_and_model_note(self):
        att = self._upload("cat.png", PNG)
        captured = {}

        def fake_call(msgs, **kw):
            captured["msgs"] = msgs
            captured["system"] = kw.get("system", "")
            return "图片我收到了，但我现在看不到图片里的内容。"

        with mock.patch.object(wb, "_plan", return_value="chat") as plan, \
             mock.patch.object(wb.llm, "call_messages", side_effect=fake_call):
            res = wb.send_message(self.con, self.sid, self._payload("", [{"id": att["id"], "name": "cat.png"}]))
        self.assertEqual(res["action"], "chat")
        um = res["user_message"]
        self.assertEqual(um["content"], "")
        self.assertEqual([a["id"] for a in um["meta"]["attachments"]], [att["id"]])
        self.assertEqual(um["meta"]["attachments"][0]["kind"], "image")
        self.assertEqual(um["meta"]["attachments"][0]["name"], "cat.png")
        self.assertEqual(res["session"]["title"], "📎 cat.png")
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant"])
        # 规划器收到非空的附件提示
        self.assertIn("用户发送了附件", plan.call_args.kwargs.get("message", ""))
        # 模型看到的是"看不到图片、不要编造"的如实说明
        last = captured["msgs"][-1]
        self.assertEqual(last["role"], "user")
        self.assertIn("图片", last["content"])
        # v5：附件说明改由统一图片库/识图模块生成（识图模型 + 本机 OCR 兜底 + 缓存），仍必须如实说明并提示可配置识图模型。
        self.assertIn("看不到图片里的内容", last["content"])
        self.assertIn("识图模型", last["content"])
        self.assertIn("不要假装", last["content"])

    def test_text_file_content_injected_into_last_user_message(self):
        att = self._upload("notes.txt", "Hello from attachment file.\n第二行：重点内容".encode("utf-8"))
        captured = {}

        def fake_call(msgs, **kw):
            captured["msgs"] = msgs
            return "总结好了。"

        with mock.patch.object(wb, "_plan", return_value="chat") as plan, \
             mock.patch.object(wb.llm, "call_messages", side_effect=fake_call):
            res = wb.send_message(self.con, self.sid, self._payload("帮我总结一下", [{"id": att["id"], "name": "notes.txt"}]))
        self.assertEqual(res["action"], "chat")
        self.assertEqual(res["user_message"]["meta"]["attachments"][0]["kind"], "file")
        self.assertEqual(plan.call_args.kwargs.get("message"), "帮我总结一下")
        last = captured["msgs"][-1]
        self.assertIn("帮我总结一下", last["content"])
        self.assertIn("Hello from attachment file.", last["content"])
        self.assertIn("第二行：重点内容", last["content"])
        # v5：附件正文节选统一由 media_store.attachment_note 生成（PDF/Word/txt 等本机解析）。
        self.assertIn("正文节选", last["content"])
        self.assertIn("《notes.txt》", last["content"])
        self.assertEqual(res["session"]["title"], "帮我总结一下")
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant"])

    def test_other_binary_file_is_described_not_parsed(self):
        att = self._upload("report.xlsx", b"PK\x03\x04not-really-xlsx")
        captured = {}

        def fake_call(msgs, **kw):
            captured["msgs"] = msgs
            return "我收到了表格文件，但读不了里面的内容。"

        with mock.patch.object(wb, "_plan", return_value="chat"), \
             mock.patch.object(wb.llm, "call_messages", side_effect=fake_call):
            wb.send_message(self.con, self.sid, self._payload("看看这个", [{"id": att["id"], "name": "report.xlsx"}]))
        last = captured["msgs"][-1]["content"]
        self.assertIn("report.xlsx", last)
        self.assertIn("还不能读取这种格式的内容", last)
        self.assertIn("不要编造", last)

    def test_invalid_attachments_rejected_before_any_message(self):
        for atts in ([{"id": "../../etc/passwd"}], [{"id": "a" * 32 + ".png", "name": "ghost.png"}],
                     [{"id": ""}], [{"id": "x" * 32 + ".txt", "name": "t.txt"}] * 9):
            with self.subTest(atts=atts[:1]):
                with self.assertRaises(ValueError):
                    wb.send_message(self.con, self.sid, self._payload("hi", atts))
        self.assertEqual(self._roles(), [])

    def test_empty_message_without_attachments_rejected(self):
        with self.assertRaises(ValueError):
            wb.send_message(self.con, self.sid, self._payload("   ", []))

    def test_send_message_with_want_image_and_attachment(self):
        att = self._upload("cat.png", PNG)
        with mock.patch.object(wb, "_handle_image_message", return_value=("画好了", {"action": "image.unavailable", "tool": "image"})) as himg:
            res = wb.send_message(self.con, self.sid, self._payload("", [{"id": att["id"], "name": "cat.png"}], want_image=True))
        self.assertEqual(res["action"], "image.unavailable")
        self.assertIn("用户发送了附件", himg.call_args.kwargs.get("message", ""))


if __name__ == "__main__":
    unittest.main()
