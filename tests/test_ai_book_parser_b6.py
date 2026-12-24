# -*- coding: utf-8 -*-
"""电子书解析 B6 回归：旧版 .doc 降级链 + 图片占位（独立临时数据目录）。

运行：.venv/Scripts/python.exe -B -m unittest tests.test_ai_book_parser_b6 -v
"""
from __future__ import annotations

import base64
import io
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

TMP = ROOT.parent / ".tmp" / "test_book_parser_b6_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("DEEPSPACE_DATA_DIR", str(TMP))

from app.modules.ai import book_parser as bp  # noqa: E402

# 1x1 透明 PNG（python-docx add_picture 可识别）
PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _docx_bytes(chapters, title="Test Book", with_image_after=None):
    """chapters: [(heading, [paragraph, ...]), ...]；with_image_after=(章索引, 段索引) 处插 1x1 图。"""
    import docx

    doc = docx.Document()
    doc.core_properties.title = title
    for ci, (ch_title, paras) in enumerate(chapters):
        doc.add_heading(ch_title, level=1)
        for pi, p in enumerate(paras):
            doc.add_paragraph(p)
            if with_image_after is not None and with_image_after == (ci, pi):
                doc.add_picture(io.BytesIO(PNG_1X1))
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


OLE_BLOB = bp._OLE_MAGIC + (b"\x00\x01\x02\x03\x04\x05\x06\x07" * 40) + (b"\xff\xfe\x81\x82" * 20)


class DocFallbackChainTest(unittest.TestCase):
    def test_renamed_docx_is_sniffed(self):
        blob = _docx_bytes([("Chapter 1: Start", ["Hello there."]), ("Chapter 2: Next", ["Good bye."])], title="")
        out = bp.parse_book("legacy.doc", blob)
        self.assertEqual([c["title"] for c in out["chapters"]], ["Chapter 1: Start", "Chapter 2: Next"])
        self.assertEqual(out["chapters"][0]["paragraphs"][0][0]["text"], "Hello there.")
        self.assertEqual(out["image_placeholders"], 0)

    def test_rtf_disguised_as_doc(self):
        rtf = (
            b"{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}\\f0 Chapter 1: Hello\\par This is a test.\\par "
            b"Chapter 2: Bye\\par Good night.}"
        )
        out = bp.parse_book("old.doc", rtf)
        self.assertEqual([c["title"] for c in out["chapters"]], ["Chapter 1: Hello", "Chapter 2: Bye"])
        self.assertEqual(out["chapters"][0]["paragraphs"][0][0]["text"], "This is a test.")
        self.assertEqual(out["chapters"][1]["paragraphs"][0][-1]["text"], "Good night.")

    def test_plain_text_disguised_as_doc(self):
        blob = "第一章 起点\n今天天气很好。\n第二章 出发\n我们动身了。".encode("utf-8")
        out = bp.parse_book("old.doc", blob)
        self.assertEqual([c["title"] for c in out["chapters"]], ["第一章 起点", "第二章 出发"])
        self.assertIn("今天天气很好。", out["chapters"][0]["paragraphs"][0][0]["text"])

    def test_real_doc_without_converters_raises_with_guidance(self):
        with mock.patch.object(bp, "_find_soffice", return_value=None), \
             mock.patch.object(bp, "_convert_doc_with_word_com", return_value=None):
            with self.assertRaises(bp.BookParseError) as cm:
                bp.parse_book("legacy.doc", OLE_BLOB)
        self.assertIn("另存为 .docx", str(cm.exception))
        self.assertIn("LibreOffice", str(cm.exception))

    def test_soffice_fallback_converts_to_docx(self):
        docx_blob = _docx_bytes([("Chapter 1: From LibreOffice", ["Converted body."])], title="")
        captured = {}

        def fake_run(cmd, **kwargs):
            captured["cmd"] = list(cmd)
            outdir = cmd[cmd.index("--outdir") + 1]
            with open(os.path.join(outdir, "input.docx"), "wb") as f:
                f.write(docx_blob)
            return SimpleNamespace(returncode=0, stdout=b"", stderr=b"")

        with mock.patch.object(bp, "_find_soffice", return_value="soffice"), \
             mock.patch.object(bp.subprocess, "run", side_effect=fake_run) as run_mock, \
             mock.patch.object(bp, "_convert_doc_with_word_com", side_effect=AssertionError("不应走到 Word COM")):
            out = bp.parse_book("legacy.doc", OLE_BLOB)
        self.assertTrue(run_mock.called)
        cmd = captured["cmd"]
        self.assertEqual(cmd[0], "soffice")
        self.assertIn("--headless", cmd)
        self.assertEqual(cmd[cmd.index("--convert-to") + 1], "docx")
        self.assertEqual(out["chapters"][0]["title"], "Chapter 1: From LibreOffice")
        self.assertEqual(out["chapters"][0]["paragraphs"][0][0]["text"], "Converted body.")

    def test_word_com_fallback_used_when_no_soffice(self):
        docx_blob = _docx_bytes([("Chapter 1: From Word", ["Word body."])], title="")
        with mock.patch.object(bp, "_find_soffice", return_value=None), \
             mock.patch.object(bp, "_convert_doc_with_word_com", return_value=docx_blob) as com_mock:
            out = bp.parse_book("legacy.doc", OLE_BLOB)
        com_mock.assert_called_once()
        self.assertEqual(out["chapters"][0]["title"], "Chapter 1: From Word")

    def test_soffice_failure_falls_through_to_word_com(self):
        docx_blob = _docx_bytes([("Chapter 1: From Word", ["Word body."])], title="")
        with mock.patch.object(bp, "_find_soffice", return_value="soffice"), \
             mock.patch.object(bp, "_convert_doc_with_soffice", return_value=None), \
             mock.patch.object(bp, "_convert_doc_with_word_com", return_value=docx_blob) as com_mock:
            out = bp.parse_book("legacy.doc", OLE_BLOB)
        com_mock.assert_called_once()
        self.assertEqual(out["chapters"][0]["title"], "Chapter 1: From Word")


class ImagePlaceholderTest(unittest.TestCase):
    def test_docx_picture_becomes_placeholder(self):
        blob = _docx_bytes(
            [
                ("Chapter 1: The Garden", ["Look at the picture below."]),
                ("Chapter 2: The End", ["The end."]),
            ],
            title="Picture Book",
            with_image_after=(0, 0),
        )
        out = bp.parse_book("pic.docx", blob)
        self.assertEqual([c["title"] for c in out["chapters"]], ["Chapter 1: The Garden", "Chapter 2: The End"])
        texts = [s["text"] for p in out["chapters"][0]["paragraphs"] for s in p]
        self.assertIn("Look at the picture below.", texts)
        self.assertIn(bp.IMAGE_PLACEHOLDER, texts)
        self.assertEqual(out["image_placeholders"], 1)

    def test_docx_only_picture_document_does_not_raise(self):
        import docx

        doc = docx.Document()
        doc.add_picture(io.BytesIO(PNG_1X1))
        buf = io.BytesIO()
        doc.save(buf)
        out = bp.parse_book("only-pic.docx", buf.getvalue())
        self.assertEqual(len(out["chapters"]), 1)
        self.assertEqual(out["image_placeholders"], 1)
        texts = [s["text"] for p in out["chapters"][0]["paragraphs"] for s in p]
        self.assertIn(bp.IMAGE_PLACEHOLDER, texts)

    def _fake_reader(self, pages, title="Illustrated"):
        class FakePage:
            def __init__(self, text, images):
                self._text = text
                self.images = images

            def extract_text(self):
                return self._text

        class FakeReader:
            is_encrypted = False

            def __init__(self):
                self.pages = pages
                self.metadata = SimpleNamespace(title=title)

        return FakeReader()

    def test_pdf_scanned_image_page_uses_placeholder(self):
        reader = self._fake_reader(
            [
                type("P", (), {"extract_text": lambda self: "", "images": [object()]})(),
                type(
                    "P",
                    (),
                    {"extract_text": lambda self: "Chapter 1: Text Page\nSome words here.", "images": []},
                )(),
            ],
            title="Scanned Stories",
        )
        with mock.patch("pypdf.PdfReader", return_value=reader):
            out = bp.parse_book("scan.pdf", b"%PDF-1.4 fake")
        self.assertEqual(out["image_placeholders"], 1)
        titles = [c["title"] for c in out["chapters"]]
        self.assertIn("Chapter 1: Text Page", titles)
        first_texts = [s["text"] for p in out["chapters"][0]["paragraphs"] for s in p]
        self.assertIn(bp.SCAN_PAGE_PLACEHOLDER, first_texts)

    def test_pdf_text_page_with_image_appends_placeholder(self):
        reader = self._fake_reader(
            [type("P", (), {"extract_text": lambda self: "Chapter 1: Start\nWords are here.", "images": [object()]})()],
            title="Illustrated",
        )
        with mock.patch("pypdf.PdfReader", return_value=reader):
            out = bp.parse_book("illus.pdf", b"%PDF-1.4 fake")
        self.assertEqual(out["image_placeholders"], 1)
        self.assertEqual(out["chapters"][0]["title"], "Chapter 1: Start")
        texts = [s["text"] for p in out["chapters"][0]["paragraphs"] for s in p]
        self.assertIn("Words are here.", texts)
        self.assertIn(bp.IMAGE_PLACEHOLDER, texts)

    def test_only_image_pages_do_not_raise(self):
        fake_pages = [type("P", (), {"extract_text": lambda self: "", "images": [object()]})(), type("P", (), {"extract_text": lambda self: "", "images": [object()]})()]
        reader = self._fake_reader(fake_pages, title="")
        reader.metadata = None
        with mock.patch("pypdf.PdfReader", return_value=reader):
            out = bp.parse_book("scan.pdf", b"%PDF-1.4 fake")
        self.assertEqual(len(out["chapters"]), 1)
        self.assertEqual(out["image_placeholders"], 2)
        self.assertEqual(out["title"], "scan")


if __name__ == "__main__":
    unittest.main(verbosity=2)
