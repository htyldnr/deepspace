# -*- coding: utf-8 -*-
"""AI 工作台 send_message 回归测试（独立临时数据目录，不碰真实库）。

运行：.venv/Scripts/python.exe -m unittest tests.test_ai_workbench -v

覆盖 2026-12-23 修掉的「阅读/演绎消息发出去后成果入库、助手回复却消失」缺陷：
_handle_reading/_handle_dialogue 以前在写库之后引用未定义的 meta/tool_meta 崩溃。
"""
from __future__ import annotations

import contextlib
import json
import os
import shutil
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_workbench_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import workbench_service as wb  # noqa: E402

READING_DATA = {
    "title": "A Morning Walk",
    "title_zh": "晨间散步",
    "summary_zh": "测试摘要",
    "level": "A1",
    "estimated_minutes": 2,
    "paragraphs": [{
        "sentences": [{
            "text": "I walk to school every morning.",
            "zh": "我每天早上走路去学校。",
            "vocab": [],
            "grammar": "",
        }],
    }],
    "suggested_questions": [],
}

DIALOGUE_DATA = {
    "title": "At the Cafe",
    "title_zh": "咖啡馆",
    "summary_zh": "测试摘要",
    "level": "A1",
    "characters": [{"name": "Lily", "role": "顾客"}],
    "lines": [{"speaker": "Lily", "text": "A coffee, please.", "zh": "请来杯咖啡。"}],
    "suggested_questions": [],
}


class WorkbenchSendMessageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        con = connect()
        migrate(con)
        con.close()

    def setUp(self):
        con = connect()
        con.execute("DELETE FROM ai_workbench_sessions")
        con.execute("DELETE FROM ai_workbench_artifacts")
        con.execute("DELETE FROM ai_workbench_messages")
        con.execute("DELETE FROM ai_workbench_book_drafts")
        con.commit()
        con.close()
        self.con = connect()
        self.session = wb.create_session(self.con, lang="en")
        self.sid = self.session["id"]

    def tearDown(self):
        self.con.close()

    def _send(self, text: str, action: str, *, chat: str = "你好呀，我在听。"):
        payload = SimpleNamespace(message=text, course_id="", artifact_id="")

        def fake_generate(**kwargs):
            source = READING_DATA if kwargs.get("kind") == "reading" else DIALOGUE_DATA
            return dict(source)

        with mock.patch.object(wb, "_plan", return_value=action), \
                mock.patch.object(wb, "_generate_checked", side_effect=fake_generate), \
                mock.patch.object(wb.llm, "call_messages", return_value=chat):
            return wb.send_message(self.con, self.sid, payload)

    def _roles(self):
        rows = self.con.execute(
            "SELECT role, content FROM ai_workbench_messages WHERE session_id=? ORDER BY id",
            (self.sid,),
        ).fetchall()
        return [(str(r["role"]), str(r["content"])) for r in rows]

    def test_rename_session_title_and_limits(self):
        res = wb.rename_session(self.con, self.sid, "  早餐店的\n英文点单  ")
        self.assertEqual(res["title"], "早餐店的 英文点单")
        self.assertEqual(res["id"], self.sid)
        listed = wb.list_sessions(self.con, lang="en")["items"]
        self.assertEqual([x["title"] for x in listed], ["早餐店的 英文点单"])
        for bad in ("", "   ", "\n\t"):
            with self.assertRaises(ValueError):
                wb.rename_session(self.con, self.sid, bad)
        with self.assertRaises(ValueError):
            wb.rename_session(self.con, self.sid, "长" * 41)
        with self.assertRaises(LookupError):
            wb.rename_session(self.con, "no-such-session", "新名字")

    def test_delete_session_keeps_artifacts(self):
        art = wb.repo.insert_artifact(
            self.con, user_id=wb.DEFAULT_USER, session_id=self.sid, lang="en",
            course_id="", course_name="", kind="reading", title="保留的阅读稿",
            title_zh="保留的阅读稿", summary="",
            data={"title": "X", "paragraphs": [[{"text": "Hello."}]], "level": "A1"},
        )
        wb.repo.update_session(self.con, self.sid, wb.DEFAULT_USER, active_artifact_id=art)
        out = wb.delete_session(self.con, self.sid)
        self.assertTrue(out["ok"])
        self.assertEqual(
            self.con.execute("SELECT COUNT(*) AS n FROM ai_workbench_artifacts WHERE id=?", (art,)).fetchone()["n"], 1,
        )
        with self.assertRaises(LookupError):
            wb.get_session(self.con, self.sid)

    def test_reading_create_saves_assistant_message(self):
        res = self._send("写一篇短文", "reading.create")
        self.assertEqual(res["action"], "reading.create")
        self.assertIsNotNone(res["assistant_message"])
        self.assertEqual(res["assistant_message"]["role"], "assistant")
        self.assertIn("A Morning Walk", res["assistant_message"]["content"])
        self.assertEqual(res["assistant_message"]["meta"]["tool"], "reading")
        self.assertEqual(res["assistant_message"]["meta"]["action"], "create")
        self.assertEqual(res["assistant_message"]["meta"]["artifact_id"], res["artifact"]["id"])
        self.assertEqual(res["tool"], "reading")
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant"])
        self.assertEqual(res["session"]["active_artifact"]["id"], res["artifact"]["id"])

    def test_dialogue_create_saves_assistant_message(self):
        res = self._send("来一段咖啡馆对话", "dialogue.create")
        self.assertEqual(res["action"], "dialogue.create")
        self.assertIsNotNone(res["assistant_message"])
        self.assertIn("At the Cafe", res["assistant_message"]["content"])
        self.assertEqual(res["assistant_message"]["meta"]["tool"], "dialogue")
        self.assertEqual(res["assistant_message"]["meta"]["action"], "create")
        self.assertEqual(res["assistant_message"]["meta"]["artifact_id"], res["artifact"]["id"])
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant"])

    def test_chat_saves_assistant_message(self):
        res = self._send("你好", "chat", chat="你好呀，今天想学点什么？")
        self.assertIsNotNone(res["assistant_message"])
        self.assertEqual(res["assistant_message"]["content"], "你好呀，今天想学点什么？")
        self.assertEqual(res["assistant_message"]["meta"]["action"], "chat")
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant"])

    def test_reading_revise_saves_assistant_message(self):
        first = self._send("写一篇短文", "reading.create")
        second = self._send("把标题改一下", "reading.revise")
        self.assertEqual(second["action"], "reading.revise")
        self.assertIsNotNone(second["assistant_message"])
        self.assertEqual(second["assistant_message"]["meta"]["tool"], "reading")
        self.assertEqual(second["assistant_message"]["meta"]["action"], "revise")
        self.assertEqual(second["artifact"]["id"], first["artifact"]["id"])
        self.assertEqual(second["artifact"]["version"], 2)
        self.assertEqual([r for r, _ in self._roles()], ["user", "assistant", "user", "assistant"])


BOOK_CHAPTERS = [
    {"no": 1, "title": "Chapter 1: Morning", "paragraphs": [[{"text": "Tom wakes up early."}], [{"text": "He eats breakfast."}]]},
    {"no": 2, "title": "Chapter 2: School", "paragraphs": [[{"text": "Tom goes to school."}]]},
    {"no": 3, "title": "Chapter 3: Evening", "paragraphs": [[{"text": "He does homework."}]]},
    {"no": 4, "title": "Chapter 4: Night", "paragraphs": [[{"text": "He goes to bed."}]]},
]


def _docx_bytes(chapters, title="My Test Book"):
    import io

    import docx

    doc = docx.Document()
    doc.core_properties.title = title
    for ch in chapters:
        doc.add_heading(ch["title"], level=1)
        for para in ch["paragraphs"]:
            doc.add_paragraph(" ".join(s["text"] for s in para))
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


class BookDraftUploadTest(unittest.TestCase):
    """对话式电子书上传：解析只产草稿 → 与用户商量 → 确认后才入库。"""

    @classmethod
    def setUpClass(cls):
        con = connect()
        migrate(con)
        con.close()

    def setUp(self):
        con = connect()
        for table in (
            "ai_workbench_sessions", "ai_workbench_artifacts",
            "ai_workbench_messages", "ai_workbench_book_drafts",
            "library_books", "ai_articles",
        ):
            con.execute(f"DELETE FROM {table}")
        con.commit()
        con.close()
        self.con = connect()
        self.session = wb.create_session(self.con, lang="en")
        self.sid = self.session["id"]

    def tearDown(self):
        self.con.close()

    def _upload(self, filename="book.docx", blob=None, lang="en"):
        if blob is None:
            blob = _docx_bytes(BOOK_CHAPTERS)
        return wb.upload_book_draft(self.con, self.sid, filename, blob, lang)

    def _send(self, text, decision=None):
        payload = SimpleNamespace(message=text, course_id="", artifact_id="")
        patches = []
        if decision is not None:
            patches.append(mock.patch.object(wb.llm, "complete_json", return_value=decision))
        with contextlib.ExitStack() as stack:
            for p in patches:
                stack.enter_context(p)
            return wb.send_message(self.con, self.sid, payload)

    def _count(self, table, where="", params=()):
        sql = f"SELECT COUNT(*) AS n FROM {table}"
        if where:
            sql += " WHERE " + where
        return int(self.con.execute(sql, params).fetchone()["n"])

    def _draft_row(self, draft_id):
        return self.con.execute(
            "SELECT * FROM ai_workbench_book_drafts WHERE id=?", (draft_id,)
        ).fetchone()

    def _roles(self):
        rows = self.con.execute(
            "SELECT role FROM ai_workbench_messages WHERE session_id=? ORDER BY id", (self.sid,)
        ).fetchall()
        return [str(r["role"]) for r in rows]

    def test_upload_only_creates_pending_draft(self):
        res = self._upload()
        self.assertTrue(res["accepted"])
        self.assertEqual(res["action"], "book.upload")
        self.assertIsNone(res["session"]["active_artifact"])
        self.assertEqual(self._roles(), ["user", "assistant"])
        draft = res["draft"]
        self.assertEqual(draft["status"], "pending")
        self.assertEqual(draft["chapter_count"], 4)
        self.assertEqual(draft["title"], "My Test Book")
        self.assertEqual(
            [c["title"] for c in draft["outline"]],
            ["Chapter 1: Morning", "Chapter 2: School", "Chapter 3: Evening", "Chapter 4: Night"],
        )
        self.assertGreaterEqual(draft["elapsed_ms"], 0)
        self.assertEqual(sum(c["char_count"] for c in draft["outline"]), draft["total_chars"])
        msg = res["assistant_message"]
        self.assertEqual(msg["meta"]["action"], "book.upload")
        self.assertEqual(msg["meta"]["draft_id"], draft["id"])
        self.assertEqual(msg["draft"]["id"], draft["id"])
        for phrase in ("还没有放进书架", "解析用时", "识别结果：4 章", "确认", "先别入库"):
            self.assertIn(phrase, msg["content"])
        # 助手消息落盘后，重新打开会话也能拿到草稿简报（刷新/重进不丢）。
        fresh = wb.get_session(self.con, self.sid)
        self.assertEqual(fresh["messages"][-1]["draft"]["status"], "pending")
        self.assertEqual(fresh["title"], "My Test Book")
        # 最关键：尚未确认 → 书架与旧文章表完全未被写入。
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(self._count("library_books"), 0)
        self.assertEqual(self._count("ai_workbench_artifacts"), 0)

    def test_confirm_commits_book_to_articles_and_library(self):
        res = self._upload()
        draft_id = res["draft"]["id"]
        done = self._send("确认，按这个方案整理入库吧", decision={"decision": "confirm", "reply": "好的，这就整理入库。"})
        self.assertEqual(done["action"], "book.import")
        self.assertEqual(done["assistant_message"]["meta"]["action"], "book.import")
        self.assertEqual(done["assistant_message"]["meta"]["chapter_count"], 4)
        book_id = done["assistant_message"]["meta"]["book_id"]
        self.assertEqual(len(book_id), 12)
        self.assertIn("放进书架了", done["assistant_message"]["content"])
        self.assertEqual(done["assistant_message"]["draft"]["status"], "imported")
        self.assertEqual(done["assistant_message"]["draft"]["book_id"], book_id)
        rows = self.con.execute(
            "SELECT * FROM ai_articles WHERE user_id=? ORDER BY id", (wb.DEFAULT_USER,)
        ).fetchall()
        self.assertEqual(len(rows), 4)
        total_chars = 0
        for idx, row in enumerate(rows, start=1):
            meta = json.loads(row["meta_json"])
            self.assertEqual(meta["kind"], "book")
            self.assertEqual(meta["book_id"], book_id)
            self.assertEqual(meta["book_title"], "My Test Book")
            self.assertEqual(meta["chapter_no"], idx)
            self.assertEqual(meta["total_chapters"], 4)
            self.assertEqual(row["topic"], "ebook")
            self.assertEqual(row["genre"], "book")
            paragraphs = json.loads(row["paragraphs_json"])
            total_chars += sum(len(s["text"]) for p in paragraphs for s in p)
        self.assertEqual(total_chars, res["draft"]["total_chars"])
        books = self.con.execute("SELECT * FROM library_books").fetchall()
        self.assertEqual(len(books), 1)
        self.assertEqual(books[0]["book_id"], book_id)
        self.assertEqual(books[0]["title"], "My Test Book")
        self.assertEqual(int(books[0]["last_article_id"]), int(rows[-1]["id"]))
        draft_row = self._draft_row(draft_id)
        self.assertEqual(draft_row["status"], "imported")
        self.assertEqual(json.loads(draft_row["article_ids_json"]), [int(r["id"]) for r in rows])
        self.assertEqual(self._roles(), ["user", "assistant", "user", "assistant"])
        # 确认后草稿不再 pending；继续说「你好」走普通对话，不会被草稿拦截。
        payload = SimpleNamespace(message="你好", course_id="", artifact_id="")
        with mock.patch.object(wb, "_plan", return_value="chat"), \
                mock.patch.object(wb.llm, "call_messages", return_value="你好呀，有书读了！"):
            nxt = wb.send_message(self.con, self.sid, payload)
        self.assertEqual(nxt["action"], "chat")
        self.assertEqual(nxt["assistant_message"]["content"], "你好呀，有书读了！")

    def test_discard_leaves_library_untouched(self):
        res = self._upload()
        out = self._send("算了，先不入库吧", decision={"decision": "discard", "reply": "好，这份草稿先放下。"})
        self.assertEqual(out["action"], "book.discard")
        self.assertEqual(self._draft_row(res["draft"]["id"])["status"], "discarded")
        self.assertEqual(out["assistant_message"]["draft"]["status"], "discarded")
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(self._count("library_books"), 0)
        # 放弃后不再有 pending 草稿：后续消息走常规流程。
        self.assertIsNone(wb.repo.get_pending_draft_row(self.con, self.sid, wb.DEFAULT_USER))

    def test_adjust_merges_chapters_then_confirm(self):
        res = self._upload()
        draft_id = res["draft"]["id"]
        adjusted = self._send("把第2、3章合并", decision={
            "decision": "adjust", "reply": "好，我把第 2、3 章合并成一章，你看看行不行？",
            "groups": [[1], [2, 3], [4]],
        })
        self.assertEqual(adjusted["action"], "book.adjust")
        self.assertIn("合并成一章", adjusted["assistant_message"]["content"])
        self.assertIn("识别结果：3 章", adjusted["assistant_message"]["content"])
        draft = adjusted["assistant_message"]["draft"]
        self.assertEqual(draft["status"], "pending")
        self.assertEqual(draft["chapter_count"], 3)
        self.assertEqual(draft["outline"][1]["title"], "Chapter 2: School（合并 2 章）")
        self.assertEqual(
            draft["outline"][1]["char_count"],
            res["draft"]["outline"][1]["char_count"] + res["draft"]["outline"][2]["char_count"],
        )
        self.assertEqual(draft["total_chars"], res["draft"]["total_chars"])
        # 调整后仍必须等用户确认，未确认前书架保持为空。
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(self._count("library_books"), 0)
        stored = json.loads(self._draft_row(draft_id)["chapters_json"])
        self.assertEqual(len(stored), 3)
        self.assertEqual(stored[1]["paragraphs"], BOOK_CHAPTERS[1]["paragraphs"] + BOOK_CHAPTERS[2]["paragraphs"])
        done = self._send("确认", decision={"decision": "confirm", "reply": "好的。"})
        self.assertEqual(done["action"], "book.import")
        self.assertEqual(self._count("ai_articles"), 3)
        self.assertEqual(self._count("library_books"), 1)

    def test_invalid_groups_and_question_never_commit(self):
        res = self._upload()
        draft_id = res["draft"]["id"]
        # 分组未覆盖全部章节 → 不修改草稿、不入库，转成追问。
        bad = self._send("帮我调整成两章", decision={"decision": "adjust", "reply": "我想想怎么分。", "groups": [[2, 3]]})
        self.assertEqual(bad["action"], "chat")
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(len(json.loads(self._draft_row(draft_id)["chapters_json"])), 4)
        # 带问号的话即使模型判成 confirm 也不能入库。
        question = self._send("这样分行吗？", decision={"decision": "confirm", "reply": "可以的"})
        self.assertEqual(question["action"], "chat")
        self.assertEqual(self._draft_row(draft_id)["status"], "pending")
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(self._count("library_books"), 0)

    def test_rule_fallback_works_without_llm(self):
        res = self._upload()
        draft_id = res["draft"]["id"]
        with mock.patch.object(wb.llm, "complete_json", side_effect=wb.llm.LLMError("模型不可用", code="no_key")):
            first = self._send("只先处理前2章")
            self.assertEqual(first["action"], "book.adjust")
            draft = first["assistant_message"]["draft"]
            self.assertEqual(draft["chapter_count"], 2)
            self.assertEqual([c["title"] for c in draft["outline"]], ["Chapter 1: Morning", "Chapter 2: School"])
            self.assertEqual(self._count("ai_articles"), 0)
            second = self._send("确认")
            self.assertEqual(second["action"], "book.import")
            self.assertEqual(self._count("ai_articles"), 2)
            self.assertEqual(self._draft_row(draft_id)["status"], "imported")

    def test_question_uses_draft_context_for_chat(self):
        self._upload()
        payload = SimpleNamespace(message="这本书讲什么？", course_id="", artifact_id="")
        with mock.patch.object(wb, "_plan", return_value="chat") as plan, \
                mock.patch.object(wb.llm, "complete_json", side_effect=wb.llm.LLMError("x", code="no_key")), \
                mock.patch.object(wb.llm, "call_messages", return_value="大意是 Tom 从早到晚的一天。") as call:
            out = wb.send_message(self.con, self.sid, payload)
        self.assertEqual(out["action"], "chat")
        self.assertEqual(out["assistant_message"]["content"], "大意是 Tom 从早到晚的一天。")
        plan.assert_called_once()
        self.assertEqual(call.call_count, 1)
        system = call.call_args.kwargs.get("system") or ""
        self.assertIn("尚未入库的电子书草稿", system)
        self.assertIn("My Test Book", system)
        self.assertIn("Tom wakes up early", system)
        self.assertIn("不能声称已经入库", system)

    def test_unsupported_file_returns_prompt_and_no_draft(self):
        # 真正的二进制旧版 .doc 在找不到 LibreOffice / Word 时走「无法解析 → 提示词卡」；
        # 能嗅探出来的（改名 docx/RTF/纯文本）属于 B6 降级链，由 test_doc_disguised_rtf_upload_creates_draft 覆盖。
        binary_old_doc = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00\xff\x01\xfe" * 30
        for filename, blob, needle in (
            ("notes.txt", b"hello", "不支持直接解析 .txt"),
            ("old.doc", binary_old_doc, ".doc"),
            ("cover.png", b"\x89PNG\r\n", "图片文件"),
            ("empty.pdf", b"", "空的"),
        ):
            with self.subTest(filename=filename):
                with mock.patch.object(wb.book_parser, "_find_soffice", return_value=None), \
                     mock.patch.object(wb.book_parser, "_convert_doc_with_word_com", return_value=None):
                    out = self._upload(filename=filename, blob=blob)
                self.assertFalse(out["accepted"])
                self.assertEqual(out["action"], "book.unsupported")
                self.assertIsNone(out["draft"])
                msg = out["assistant_message"]
                self.assertEqual(msg["meta"]["action"], "book.unsupported")
                self.assertIn("OCR", msg["meta"]["prompt"])
                self.assertIn("没办法直接读", msg["content"])
                self.assertIn(needle, msg["content"])
                self.assertIn(msg["meta"]["prompt"], msg["content"])
                self.assertEqual(self._count("ai_workbench_book_drafts"), 0)
                self.assertEqual(self._count("ai_articles"), 0)
                self.assertEqual(self._count("library_books"), 0)

    def test_single_chapter_book_is_flagged_in_report(self):
        long_text = "This is a long sentence about learning English every day. " * 60
        # 生成一个没有 Heading 样式的 docx：整段正文会落到「开篇」一章。
        import io

        import docx

        doc = docx.Document()
        doc.core_properties.title = "Plain Notes"
        doc.add_paragraph(long_text)
        buf = io.BytesIO()
        doc.save(buf)
        out = self._upload(filename="plain.docx", blob=buf.getvalue())
        self.assertTrue(out["accepted"])
        self.assertEqual(out["draft"]["chapter_count"], 1)
        codes = [w["code"] for w in out["draft"]["warnings"]]
        self.assertIn("single_chapter", codes)
        self.assertIn("拿不准的地方", out["assistant_message"]["content"])

    def test_doc_disguised_rtf_upload_creates_draft(self):
        rtf = (
            b"{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}\\f0 Chapter 1: Hello\\par This is a test.\\par "
            b"Chapter 2: Bye\\par Good night.}"
        )
        out = self._upload(filename="old-book.doc", blob=rtf)
        self.assertTrue(out["accepted"])
        self.assertEqual(out["action"], "book.upload")
        self.assertEqual(out["draft"]["file_format"], "doc")
        self.assertEqual(out["draft"]["chapter_count"], 2)
        # 旧版 .doc 也只产草稿：不自动入库
        self.assertEqual(self._count("ai_articles"), 0)
        self.assertEqual(self._count("library_books"), 0)
        self.assertEqual(self._count("ai_workbench_book_drafts", "status='pending'"), 1)

    def test_image_placeholder_warning_shows_in_report(self):
        import base64
        import io

        import docx

        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        )
        doc = docx.Document()
        doc.core_properties.title = "Picture Book"
        doc.add_heading("Chapter 1: Garden", level=1)
        doc.add_paragraph("Look below.")
        doc.add_picture(io.BytesIO(png))
        doc.add_heading("Chapter 2: Night", level=1)
        doc.add_paragraph("Good night.")
        buf = io.BytesIO()
        doc.save(buf)
        out = self._upload(filename="pic.docx", blob=buf.getvalue())
        self.assertTrue(out["accepted"])
        warn = next(w for w in out["draft"]["warnings"] if w["code"] == "images_skipped")
        self.assertIn("图片", warn["text"])
        self.assertIn("图片", out["assistant_message"]["content"])
        # 带图片的草稿同样不自动入库，且待确认
        self.assertEqual(self._count("ai_articles"), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
