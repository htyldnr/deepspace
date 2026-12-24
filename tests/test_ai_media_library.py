# -*- coding: utf-8 -*-
"""v5 后端回归：统一图片库 / 30 天清理 / 识图缓存与本机 OCR / PDF·Word 附件解析 / 书重命名 / 对话式封面与改名。

运行：.venv/Scripts/python.exe -m unittest tests.test_ai_media_library -v
独立临时数据目录（.tmp/test_media_lib），绝不触碰真实 data。
"""
from __future__ import annotations

import io
import json
import os
import shutil
import sys
import unittest
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TMP = ROOT.parent / ".tmp" / "test_media_lib"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core.config import DEFAULT_USER  # noqa: E402
from app.core.database import connect, migrate  # noqa: E402
from app.modules.ai import image_gen, media_store  # noqa: E402
from app.modules.ai import repository as old_repo  # noqa: E402
from app.modules.ai import workbench_repo as repo  # noqa: E402
from app.modules.ai import workbench_service as wb  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


def _docx_bytes(text: str = "Once upon a time there was a little farm.") -> bytes:
    from docx import Document

    doc = Document()
    doc.add_heading("Chapter 1: The Farm", level=1)
    doc.add_paragraph(text)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


class MediaBase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        con = connect()
        migrate(con)
        con.close()

    def setUp(self):
        self.con = connect()
        for table in (
            "ai_workbench_sessions", "ai_workbench_artifacts", "ai_workbench_messages",
            "ai_workbench_book_drafts", "library_books", "ai_articles", "folders", "ai_media_images",
        ):
            self.con.execute("DELETE FROM " + table)
        self.con.commit()
        for sub in ("media", "images", "workbench_files"):
            shutil.rmtree(TMP / sub, ignore_errors=True)
        for name in ("vision.json", "aichat.json", "image.json"):
            try:
                (TMP / name).unlink()
            except OSError:
                pass
        self.sid = wb.create_session(self.con, lang="en")["id"]

    def tearDown(self):
        self.con.close()

    # ---------- 小工具 ----------
    def _payload(self, message="", attachments=None, want_image=False):
        return SimpleNamespace(
            message=message, lang="en", course_id="", artifact_id="",
            want_image=want_image, attachments=attachments or [],
        )

    def _send(self, message, attachments=None, want_image=False):
        with mock.patch.object(wb, "_plan", side_effect=AssertionError("对话式指令不应调用 planner")):
            return wb.send_message(self.con, self.sid, self._payload(message, attachments, want_image))

    def _make_book(self, title="The Old Farm", n_chapters=2):
        book_id = "bk_" + uuid.uuid4().hex[:10]
        last_id = 0
        for i in range(1, n_chapters + 1):
            meta = {"kind": "book", "book_id": book_id, "book_title": title,
                    "chapter_no": i, "total_chapters": n_chapters}
            row_id = old_repo.insert_article(
                self.con, user_id=DEFAULT_USER, lang="en", title=f"{title} · Chapter {i}",
                topic="ebook", level="", genre="book",
                paragraphs_json=json.dumps([[{"text": f"Chapter {i} sentence."}]], ensure_ascii=False),
                summary_zh="", target_words_json="[]", created_at=wb._now(),
                meta_json=json.dumps(meta, ensure_ascii=False),
            )
            last_id = int(row_id)
        repo.upsert_book(self.con, book_id=book_id, user_id=DEFAULT_USER, lang="en", title=title,
                         last_article_id=last_id)
        return book_id

    def _make_folder(self, name="英语学习"):
        cur = self.con.execute(
            "INSERT INTO folders (user_id,name,cover_type,cover_value,sort,created_at) VALUES (?,?,?,?,?,?)",
            (DEFAULT_USER, name, "programmatic", "", 0, wb._now()),
        )
        self.con.commit()
        return int(cur.lastrowid)

    def _media_row(self, image_id):
        return self.con.execute("SELECT * FROM ai_media_images WHERE id=?", (image_id,)).fetchone()

    def _configure_vision(self):
        media_store.save_vision_config("https://api.example.com/v1", "sk-test-key", "vl-demo", clear_key=False, use_main=False)


class ImageLibraryTest(MediaBase):
    def test_upload_registers_unused_with_30_days(self):
        res = media_store.save_media_upload(self.con, "cat.png", PNG, source="upload")
        item = res["image"] if "image" in res else res
        self.assertTrue(item["id"].startswith("im"))
        self.assertEqual(item["source"], "upload")
        self.assertEqual(item["status"], "unused")
        self.assertEqual(item["purpose"], "")
        self.assertEqual(item["ttl_days"], 30)
        self.assertEqual(item["days_left"], 30)
        self.assertTrue(item["url"].startswith("/api/ai/workbench/media/"))
        name = item["url"].rsplit("/", 1)[-1]
        path = media_store.resolve_media_path(name)
        self.assertIsNotNone(path)
        self.assertEqual(path.read_bytes(), PNG)
        listed = media_store.list_images(self.con, DEFAULT_USER, "all")
        self.assertEqual(listed["total"], 1)
        self.assertEqual(listed["unused"], 1)
        self.assertEqual(listed["used"], 0)

    def test_upload_rejects_non_image_and_too_large(self):
        with self.assertRaises(ValueError):
            media_store.save_media_upload(self.con, "a.txt", b"hello world")
        with self.assertRaises(ValueError):
            media_store.save_media_upload(self.con, "big.png", PNG + b"\x00" * (media_store.MAX_IMAGE_UPLOAD + 1))

    def test_mark_use_and_release_then_cleanup_only_unused(self):
        a = media_store.save_media_upload(self.con, "a.png", PNG, source="upload")
        b = media_store.save_media_upload(self.con, "b.jpg", JPG, source="paste")
        media_store.mark_by_url(self.con, DEFAULT_USER, a["url"], "book_cover", "bk_x")
        media_store.mark_by_url(self.con, DEFAULT_USER, b["url"], "chat", "msg-1")
        self.assertEqual(self._media_row(a["id"])["status"], "used")
        self.assertEqual(self._media_row(b["id"])["status"], "used")
        # 封面被换掉后释放：回到未使用，重新计 30 天
        media_store.release_by_ref(self.con, DEFAULT_USER, "book_cover", "bk_x")
        row_a = self._media_row(a["id"])
        self.assertEqual(row_a["status"], "unused")
        self.assertTrue(row_a["expires_at"])
        later = datetime.now() + timedelta(days=31)
        res = media_store.cleanup_unused(self.con, now=later)
        self.assertEqual(res["removed"], 1)
        self.assertIsNone(self._media_row(a["id"]))
        self.assertIsNotNone(self._media_row(b["id"]))  # 发进对话并保留着的图片不清理
        self.assertEqual(len(list((TMP / "media").glob("im*"))), 1)

    def test_chat_image_cannot_be_deleted_from_library(self):
        a = media_store.save_media_upload(self.con, "a.png", PNG, source="chat")
        media_store.touch_use(self.con, a["id"], DEFAULT_USER, "chat", "msg-1")
        with self.assertRaises(ValueError):
            media_store.delete_image(self.con, a["id"], DEFAULT_USER)
        self.assertIsNotNone(self._media_row(a["id"]))

    def test_delete_cover_image_resets_book_cover_to_default(self):
        book_id = self._make_book()
        a = media_store.save_media_upload(self.con, "c.png", PNG, source="upload")
        wb.set_book_cover(self.con, book_id, SimpleNamespace(cover_type="custom_image", cover_value=a["url"]))
        self.assertEqual(self._media_row(a["id"])["status"], "used")
        self.assertEqual(self._media_row(a["id"])["purpose"], "book_cover")
        res = media_store.delete_image(self.con, a["id"], DEFAULT_USER)
        self.assertEqual(res["reset_cover"], "book")
        book = repo.get_book_row(self.con, book_id, DEFAULT_USER)
        self.assertEqual(book["cover_type"], "programmatic")
        self.assertEqual(book["cover_value"], "")
        self.assertIsNone(self._media_row(a["id"]))


class VisionTest(MediaBase):
    def _upload(self):
        item = media_store.save_media_upload(self.con, "pic.png", PNG, source="upload")
        return item

    def test_public_config_never_leaks_full_key(self):
        self._configure_vision()
        pub = media_store.public_vision_config()
        self.assertTrue(pub["configured"])
        self.assertTrue(pub["has_key"])
        self.assertNotIn("api_key", pub)
        self.assertNotIn("sk-test-key", json.dumps(pub, ensure_ascii=False))
        self.assertEqual(pub["effective_model"], "vl-demo")
        self.assertEqual(pub["effective_base_url"], "https://api.example.com/v1")
        with self.assertRaises(ValueError):
            media_store.save_vision_config("not-a-url", "k", "m")

    def test_no_vision_config_falls_back_to_ocr(self):
        item = self._upload()
        with mock.patch.object(media_store, "_ocr_image_text", return_value="你好世界") as ocr:
            res = media_store.vision_for_image(self.con, item["id"])
        self.assertTrue(res["ok"])
        self.assertEqual(res["image"]["vision_status"], "ocr")
        self.assertIn("你好世界", res["image"]["vision_text"])
        self.assertEqual(res["image"]["vision_model"], "windows-ocr")
        self.assertTrue(ocr.called)

    def test_vision_success_is_cached_and_second_call_does_not_hit_network(self):
        item = self._upload()
        self._configure_vision()
        body = json.dumps({"choices": [{"message": {"content": "一只橘猫趴在窗台上。"}}]}, ensure_ascii=False)
        with mock.patch.object(image_gen, "_http_post_json", return_value=(200, body)) as http, \
                mock.patch.object(media_store, "_ocr_image_text", return_value=""):
            res = media_store.vision_for_image(self.con, item["id"])
        self.assertTrue(res["ok"])
        self.assertFalse(res["cached"])
        self.assertEqual(res["image"]["vision_status"], "ok")
        self.assertIn("橘猫", res["image"]["vision_text"])
        self.assertEqual(res["image"]["vision_model"], "vl-demo")
        self.assertEqual(http.call_count, 1)
        args = http.call_args[0]
        self.assertEqual(args[0], "https://api.example.com/v1/chat/completions")
        self.assertEqual(args[2]["model"], "vl-demo")
        self.assertIn("data:image/png;base64,", args[2]["messages"][0]["content"][1]["image_url"]["url"])
        # 第二次：走缓存，不应再发网络请求
        with mock.patch.object(image_gen, "_http_post_json", side_effect=AssertionError("不应重复识图")):
            res2 = media_store.vision_for_image(self.con, item["id"])
        self.assertTrue(res2["ok"])
        self.assertTrue(res2["cached"])
        self.assertEqual(res2["image"]["vision_text"], "一只橘猫趴在窗台上。")

    def test_vision_failure_is_cached_and_ocr_empty_marks_failed(self):
        item = self._upload()
        # 未配置任何识图模型 → 直接走本机 OCR；OCR 也没字 → 记录失败
        with mock.patch.object(image_gen, "_http_post_json", side_effect=AssertionError("没配置模型不应发请求")), \
                mock.patch.object(media_store, "_ocr_image_text", return_value=""):
            res = media_store.vision_for_image(self.con, item["id"])
        self.assertFalse(res["ok"])
        self.assertEqual(res["image"]["vision_status"], "failed")
        self.assertTrue(res["image"]["vision_error"])
        # 失败结果缓存：再次调用不重复耗时
        with mock.patch.object(image_gen, "_http_post_json", side_effect=AssertionError("失败结果也应缓存")), \
                mock.patch.object(media_store, "_ocr_image_text", side_effect=AssertionError("失败时不应重跑 OCR")):
            res2 = media_store.vision_for_image(self.con, item["id"])
        self.assertFalse(res2["ok"])
        self.assertEqual(res2["image"]["vision_status"], "failed")
        # 主人后来配置了专用识图模型 → 失败缓存自动重试一次并成功
        self._configure_vision()
        body = json.dumps({"choices": [{"message": {"content": "重试后认出：一只白猫。"}}]}, ensure_ascii=False)
        with mock.patch.object(image_gen, "_http_post_json", return_value=(200, body)), \
                mock.patch.object(media_store, "_ocr_image_text", return_value=""):
            res3 = media_store.vision_for_image(self.con, item["id"])
        self.assertTrue(res3["ok"])
        self.assertEqual(res3["image"]["vision_status"], "ok")
        self.assertIn("白猫", res3["image"]["vision_text"])


class AttachmentContentTest(MediaBase):
    def test_txt_attachment_injected(self):
        att = wb.save_attachment("notes.txt", "Hello deepspace attachment".encode("utf-8"))
        note = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("Hello deepspace attachment", note)
        self.assertIn("notes.txt", note)

    def test_docx_attachment_is_parsed_locally(self):
        raw = _docx_bytes("Once upon a time there was a little farm.")
        att = wb.save_attachment("story.docx", raw)
        note = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("Once upon a time there was a little farm.", note)
        self.assertIn("Chapter 1: The Farm", note)

    def test_image_attachment_uses_vision_cache(self):
        item = media_store.save_media_upload(self.con, "cat.png", PNG, source="chat")
        media_store.touch_use(self.con, item["id"], DEFAULT_USER, "chat", "msg-1")
        self._configure_vision()
        body = json.dumps({"choices": [{"message": {"content": "图片里有一只橘猫。"}}]}, ensure_ascii=False)
        att = {"id": "x.png", "name": "cat.png", "kind": "image", "url": item["url"], "size": len(PNG)}
        with mock.patch.object(image_gen, "_http_post_json", return_value=(200, body)) as http, \
                mock.patch.object(media_store, "_ocr_image_text", return_value=""):
            note1 = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("图片里有一只橘猫。", note1)
        self.assertEqual(http.call_count, 1)
        with mock.patch.object(image_gen, "_http_post_json", side_effect=AssertionError("缓存后不应再识图")):
            note2 = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("图片里有一只橘猫。", note2)

    def test_image_without_vision_result_honestly_says_cannot_see(self):
        item = media_store.save_media_upload(self.con, "cat.png", PNG, source="chat")
        media_store.touch_use(self.con, item["id"], DEFAULT_USER, "chat", "msg-1")
        att = {"id": "x.png", "name": "cat.png", "kind": "image", "url": item["url"], "size": len(PNG)}
        with mock.patch.object(media_store, "_ocr_image_text", return_value=""):
            note = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("看不到", note)
        self.assertIn("cat.png", note)

    def test_unsupported_binary_attachment_is_stated(self):
        att = wb.save_attachment("report.xlsx", b"PK\x03\x04" + b"\x00" * 32)
        note = media_store.attachment_note(self.con, [att], DEFAULT_USER)
        self.assertIn("report.xlsx", note)
        self.assertIn("只能保存", note)


class RenameAndMediaCommandTest(MediaBase):
    def test_rename_book_updates_book_and_chapters(self):
        book_id = self._make_book("The Old Farm")
        res = wb.rename_book(self.con, book_id, "  农场的一天  ")
        self.assertTrue(res["ok"])
        self.assertEqual(res["new_title"], "农场的一天")
        self.assertEqual(res["old_title"], "The Old Farm")
        book = repo.get_book_row(self.con, book_id, DEFAULT_USER)
        self.assertEqual(book["title"], "农场的一天")
        rows = self.con.execute("SELECT title, meta_json FROM ai_articles ORDER BY id").fetchall()
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["title"], "农场的一天 · Chapter 1")
        self.assertEqual(json.loads(rows[0]["meta_json"])["book_title"], "农场的一天")
        with self.assertRaises(ValueError):
            wb.rename_book(self.con, book_id, "   ")

    def test_rename_book_rejects_duplicate_title(self):
        a = self._make_book("Book A")
        b = self._make_book("Book B")
        with self.assertRaises(ValueError):
            wb.rename_book(self.con, a, "Book B")
        self.assertEqual(repo.get_book_row(self.con, a, DEFAULT_USER)["title"], "Book A")
        self.assertEqual(repo.get_book_row(self.con, b, DEFAULT_USER)["title"], "Book B")

    def test_command_rename_book(self):
        book_id = self._make_book("The Old Farm")
        res = self._send("把《The Old Farm》改名为《农场的一天》")
        self.assertEqual(res["action"], "book.rename")
        self.assertTrue(res["assistant_message"]["meta"]["ok"])
        self.assertIn("农场的一天", res["assistant_message"]["content"])
        self.assertEqual(repo.get_book_row(self.con, book_id, DEFAULT_USER)["title"], "农场的一天")

    def test_command_rename_folder(self):
        fid = self._make_folder("英语学习")
        res = self._send("把文件夹「英语学习」改名为「英语角」")
        self.assertEqual(res["action"], "folder.rename")
        self.assertTrue(res["assistant_message"]["meta"]["ok"])
        self.assertEqual(repo.get_folder_row(self.con, fid, DEFAULT_USER)["name"], "英语角")

    def test_command_rename_missing_and_duplicate_are_honest(self):
        self._make_book("The Old Farm")
        res = self._send("把《没有这本书》改名为《新名字》")
        self.assertFalse(res["assistant_message"]["meta"]["ok"])
        self.assertIn("没有找到", res["assistant_message"]["content"])
        # 普通含“改名”的闲聊不应被抢走
        with mock.patch.object(wb, "_plan", side_effect=RuntimeError("planner-called")):
            with self.assertRaises(RuntimeError):
                wb.send_message(self.con, self.sid, self._payload("主角最后把名字改成了 Lily"))

    def test_command_set_book_cover_from_sent_image(self):
        book_id = self._make_book("The Old Farm")
        att = wb.save_chat_attachment(self.con, self.sid, "cover.png", PNG)
        res = self._send("给《The Old Farm》换封面", attachments=[att])
        self.assertEqual(res["action"], "cover.set")
        self.assertTrue(res["assistant_message"]["meta"]["ok"])
        self.assertEqual(res["assistant_message"]["meta"]["target"], "book")
        book = repo.get_book_row(self.con, book_id, DEFAULT_USER)
        self.assertEqual(book["cover_type"], "custom_image")
        self.assertEqual(book["cover_value"], att["url"])
        rows = media_store.list_image_rows(self.con, DEFAULT_USER)
        self.assertTrue(any(r["status"] == "used" and r["purpose"] == "book_cover" for r in rows))
        # 恢复默认封面 → 图片回到“未使用”
        wb.set_book_cover(self.con, book_id, SimpleNamespace(cover_type="programmatic", cover_value=""))
        rows = media_store.list_image_rows(self.con, DEFAULT_USER)
        self.assertTrue(any(r["status"] == "unused" for r in rows))

    def test_command_set_folder_cover_from_sent_image(self):
        fid = self._make_folder("英语学习")
        att = wb.save_chat_attachment(self.con, self.sid, "folder.png", PNG)
        res = self._send("给文件夹「英语学习」换封面", attachments=[att])
        self.assertEqual(res["action"], "cover.set")
        self.assertTrue(res["assistant_message"]["meta"]["ok"])
        self.assertEqual(res["assistant_message"]["meta"]["target"], "folder")
        folder = repo.get_folder_row(self.con, fid, DEFAULT_USER)
        self.assertEqual(folder["cover_type"], "custom_image")
        self.assertEqual(folder["cover_value"], att["url"])
        rows = media_store.list_image_rows(self.con, DEFAULT_USER)
        self.assertTrue(any(r["purpose"] == "folder_cover" and r["status"] == "used" for r in rows))

    def test_command_generate_cover_candidate_does_not_apply(self):
        image_gen.save_config("https://api.example.com/v1", "sk-img-key", "img-demo", clear_key=False)
        book_id = self._make_book("The Old Farm")
        gen_file = "gen-" + "a" * 20 + ".png"
        gen_dir = TMP / "images"
        gen_dir.mkdir(parents=True, exist_ok=True)
        (gen_dir / gen_file).write_bytes(PNG)
        fake = {"url": "/api/ai/workbench/images/" + gen_file, "file": gen_file, "bytes": len(PNG), "model": "img-demo", "prompt": "封面"}
        with mock.patch.object(image_gen, "generate_image", return_value=fake) as gen:
            res = self._send("给《The Old Farm》生成一张新封面")
        self.assertEqual(res["action"], "image.cover_candidate")
        self.assertTrue(gen.called)
        self.assertEqual(res["assistant_message"]["meta"]["cover_book_id"], book_id)
        self.assertEqual(res["assistant_message"]["meta"]["image_url"], fake["url"])
        self.assertIn("设为封面", res["assistant_message"]["content"])
        # 只是候选：书的封面没变
        book = repo.get_book_row(self.con, book_id, DEFAULT_USER)
        self.assertEqual(book["cover_type"], "programmatic")
        self.assertEqual(book["cover_value"], "")
        rows = media_store.list_image_rows(self.con, DEFAULT_USER)
        gen_rows = [r for r in rows if r["source"] == "generate"]
        self.assertEqual(len(gen_rows), 1)
        self.assertEqual(gen_rows[0]["url"], fake["url"])
        self.assertEqual(gen_rows[0]["status"], "unused")

    def test_command_cover_asks_clarification_when_book_missing(self):
        self._make_book("The Old Farm")
        res = self._send("给《没有这本书》换封面")
        self.assertEqual(res["action"], "cover.clarify")
        self.assertIn("The Old Farm", res["assistant_message"]["content"])
        # 没书名也没图：要求说清楚
        res2 = self._send("帮我换个封面")
        self.assertIn(res2["action"], ("cover.clarify", "image.unavailable"))

    def test_command_generate_without_image_model_is_honest(self):
        self._make_book("The Old Farm")
        res = self._send("给《The Old Farm》生成一张新封面")
        self.assertEqual(res["action"], "image.unavailable")
        self.assertIn("生图模型", res["assistant_message"]["content"])


if __name__ == "__main__":
    unittest.main()
