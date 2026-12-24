"""电子书解析（阶段4 ADR #67；阶段7 增补 .doc 降级链与图片占位）。

设计约束：
- **零迁移**：章节以 ai_articles 行承载（title=「书名 · 第N章」，meta_json 带
  kind="book"/book_id/book_title/chapter_no/total_chapters），经 workbench 的
  legacy 通道自动进书架，读删端点现成。
- **快速返回**：一次上传同步解析全书并写库，响应即完整目录骨架。
- **句子格式兼容**：paragraphs_json 沿用旧稿的 list[list[dict]]（段落 → 句子
  数组，句子 {"text": ...}），reader 端 `readingSentences` 天然可开。
- **旧版 .doc 降级链**：先做内容嗅探（改名的 .docx / RTF / 纯文本）→ LibreOffice
  soffice 无头转换 → 本机 Word COM 转换 → 都不可用时诚实报错并提示另存为 .docx。
- **图片占位**：Word 里的图片/图形、PDF 里含图的页面不静默丢弃，在原位置放
  可读的图片占位句（不识别其中文字）；扫描页全是图片时以占位页承载而不是报
  「未提取到正文」。
"""

from __future__ import annotations

import io
import os
import re
import shutil
import subprocess
import tempfile
from typing import Any

MAX_BOOK_BYTES = 50 * 1024 * 1024   # 50MB 上限，防 OOM
MAX_BOOK_PAGES = 5000               # 页数上限

# 图片占位句（不识别图中文字，只告诉读者原书此处有图）
IMAGE_PLACEHOLDER = "［图片：原书此处有插图或图片，未能识别其中的文字］"
SCAN_PAGE_PLACEHOLDER = "［图片页：这一页是图片或扫描件，未能识别其中的文字］"

# 章节标题：中英常见书式（第N章/回/部/节、Chapter N、纯编号+大写标题）
_CHAPTER_RE = re.compile(
    r"^\s*(?:"
    r"第\s*[0-9一二三四五六七八九十百千]+\s*[章回部节篇卷]"
    r"|[Cc]hapter\s+\d{1,4}"
    r"|[Pp]art\s+\d{1,4}"
    r"|\d{1,3}\s+[A-Z][A-Za-z]"
    r")"
)
_SENT_SPLIT_RE = re.compile(r"(?<=[.!?。！？…])\s*")
_SENT_MAX = 400  # 单句超长截断，防单句撑爆卡片

_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_PK_MAGIC = b"PK\x03\x04"

# RTF 里需要整组丢弃的声明/资源类 destination
_RTF_SKIP_GROUP_RE = re.compile(
    r"\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer|listtable|"
    r"listoverridetable|rsidtbl|generator|themedata|colorschememapping|datastore|"
    r"latentstyles|xmlnstbl|mmathPr)\b[^{}]*\}",
    re.S,
)

# LibreOffice 常见 Windows 安装位置（PATH 里没有 soffice 时再探测）
_SOFFICE_WINDOWS_CANDIDATES = (
    r"C:\Program Files\LibreOffice\program\soffice.exe",
    r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
)


class BookParseError(ValueError):
    """解析失败：文件损坏、格式不支持、超出上限。"""


def _sentences(text: str) -> list[dict[str, str]]:
    """段落文本 → 句子数组（沿用旧稿句子结构，zh 留空由 reader 兜底）。"""
    out: list[dict[str, str]] = []
    for part in _SENT_SPLIT_RE.split(text):
        s = part.strip()
        if not s:
            continue
        if len(s) > _SENT_MAX:
            # 超长句按标点/空格再切一次，仍超长才硬截
            for chunk in re.split(r"(?<=[,;:，；：])\s*", s):
                chunk = chunk.strip()
                if not chunk:
                    continue
                out.append({"text": chunk[:_SENT_MAX]})
            continue
        out.append({"text": s})
    return out


def _title_from_filename(filename: str) -> str:
    name = str(filename or "").strip()
    base = re.sub(r"\.(pdf|docx?|epub|txt)$", "", name, flags=re.IGNORECASE)
    base = re.sub(r"[_\-]+", " ", base).strip()
    return base or "未命名电子书"


def _split_pdf_pages(pages: list[str]) -> list[tuple[str, list[str]]]:
    """按页文本流切章节：命中标题行即开新章；无标题则整本一章。"""
    chapters: list[tuple[str, list[str]]] = []
    current_title: str | None = None
    current_body: list[str] = []
    for page in pages:
        for raw in (page or "").splitlines():
            line = raw.strip()
            if not line:
                continue
            if _CHAPTER_RE.match(line) and len(line) <= 60:
                if current_title is not None or current_body:
                    chapters.append((current_title or "开篇", current_body))
                current_title = line
                current_body = []
                continue
            current_body.append(line)
    if current_title is not None or current_body:
        chapters.append((current_title or "开篇", current_body))
    return chapters


def _parse_pdf(blob: bytes) -> tuple[str, list[tuple[str, list[str]]]]:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(blob))
    except Exception as exc:  # pypdf 抛的都是解析类异常
        raise BookParseError("PDF 解析失败：文件可能已损坏或加密") from exc
    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:
            raise BookParseError("PDF 已加密，无法导入") from exc
    if len(reader.pages) > MAX_BOOK_PAGES:
        raise BookParseError(f"PDF 超过 {MAX_BOOK_PAGES} 页，暂不支持")
    pages: list[str] = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        has_images = False
        try:
            images = getattr(page, "images", None)
            has_images = bool(images) and len(images) > 0
        except Exception:
            has_images = False
        if has_images:
            if text.strip():
                # 文字页里夹着插图：保留文字，在页尾加一条图片占位
                pages.append(text.rstrip() + "\n" + IMAGE_PLACEHOLDER)
            else:
                # 整页没有可提取文字、但有图片：按扫描图片页占位
                pages.append(SCAN_PAGE_PLACEHOLDER)
        else:
            pages.append(text)
    title = ""
    try:
        title = str(reader.metadata.title or "").strip()
    except Exception:
        title = ""
    return title, _split_pdf_pages(pages)


def _docx_has_image(para) -> bool:
    """段落里是否嵌有图片/图形（DrawingML 的 w:drawing、VML 的 w:pict 或嵌入对象 w:object）。"""
    try:
        from docx.oxml.ns import qn

        el = para._p
        for tag in ("w:drawing", "w:pict", "w:object"):
            try:
                for _ in el.iter(qn(tag)):
                    return True
            except Exception:
                continue
        return False
    except Exception:
        return False


def _parse_docx(blob: bytes) -> tuple[str, list[tuple[str, list[str]]]]:
    import docx

    try:
        doc = docx.Document(io.BytesIO(blob))
    except Exception as exc:
        raise BookParseError("Word 解析失败：文件可能已损坏") from exc
    title = ""
    try:
        title = str(doc.core_properties.title or "").strip()
    except Exception:
        title = ""

    # 优先按 Heading 样式切；无 heading 再回退标题行正则
    styled: list[tuple[str, list[str]]] = []
    current_title: str | None = None
    current_body: list[str] = []
    has_heading = False
    for para in doc.paragraphs:
        text = (para.text or "").strip()
        style = (para.style.name if para.style is not None else "") or ""
        is_heading = style.lower().startswith("heading")
        has_img = _docx_has_image(para)
        if is_heading and text:
            has_heading = True
            if current_title is not None or current_body:
                styled.append((current_title or "开篇", current_body))
            current_title = text[:60]
            current_body = []
            if has_img:
                current_body.append(IMAGE_PLACEHOLDER)
            continue
        if text:
            current_body.append(text)
        if has_img:
            # 图片所在位置放一条占位句；段落本身没字时也不会整段消失
            current_body.append(IMAGE_PLACEHOLDER)
    if current_title is not None or current_body:
        styled.append((current_title or "开篇", current_body))

    if has_heading and styled:
        return title, styled

    # 回退：把整篇段落按标题行正则切（与 PDF 同规则）
    flat: list[str] = []
    for para in doc.paragraphs:
        t = (para.text or "").strip()
        if t:
            flat.append(t)
        if _docx_has_image(para):
            flat.append(IMAGE_PLACEHOLDER)
    return title, _split_pdf_pages(flat)


def _mostly_text(text: str) -> bool:
    """粗判一段解码结果是否像正常文本（控制字符/替换符占比很低）。"""
    sample = text[:4000]
    if not sample.strip():
        return False
    bad = 0
    for ch in sample:
        o = ord(ch)
        if ch == "\ufffd" or (o < 32 and ch not in "\n\r\t"):
            bad += 1
    return bad <= max(2, int(len(sample) * 0.02))


def _decode_plain_text(blob: bytes) -> str | None:
    """尝试把 blob 当纯文本解码（UTF-16 BOM / UTF-8 / GBK），乱码返回 None。"""
    if blob.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            text = blob.decode("utf-16")
            if _mostly_text(text):
                return text
        except Exception:
            pass
    for enc in ("utf-8-sig", "gbk"):
        try:
            text = blob.decode(enc)
        except Exception:
            continue
        if _mostly_text(text):
            return text
    return None


def _rtf_to_text(blob: bytes) -> str:
    """极简 RTF → 纯文本：够用于从伪装成 .doc 的 RTF 里取出正文与段落换行。"""
    raw = blob.decode("latin-1", errors="ignore")
    raw = re.sub(r"\{\\\*[^{}]*\}", "", raw)
    for _ in range(4):
        new = _RTF_SKIP_GROUP_RE.sub("", raw)
        if new == raw:
            break
        raw = new
    # \uN 先换成占位（容错地跳过可能出现的替代字符）
    raw = re.sub(r"\\u(-?\d+)\s?\??", lambda m: "\x01%d\x02" % (int(m.group(1)) % 65536), raw)
    # \'hh → latin-1 字符
    raw = re.sub(r"\\'([0-9a-fA-F]{2})", lambda m: chr(int(m.group(1), 16)), raw)
    # 段落/换行/制表符
    raw = re.sub(r"\\(?:par|line)\b ?", "\n", raw)
    raw = re.sub(r"\\tab\b ?", "\t", raw)
    # 保留转义的字面量 \{ \} \\
    raw = raw.replace("\\\\", "\x03").replace("\\{", "\x04").replace("\\}", "\x05")
    # 其余控制字（\f0 \fs24 \b 等）丢弃
    raw = re.sub(r"\\[a-zA-Z]+-?\d* ?", "", raw)
    raw = raw.replace("{", "").replace("}", "")
    try:
        decoded = raw.encode("latin-1", errors="ignore").decode("gbk", errors="strict")
    except Exception:
        decoded = raw
    decoded = decoded.replace("\x03", "\\").replace("\x04", "{").replace("\x05", "}")
    decoded = re.sub("\x01(\\d+)\x02", lambda m: chr(int(m.group(1))), decoded)
    return decoded


def _find_soffice() -> str | None:
    """按 PATH → Windows 常见安装目录查找 LibreOffice 的 soffice 可执行文件。"""
    for name in ("soffice", "libreoffice"):
        try:
            found = shutil.which(name)
        except Exception:
            found = None
        if found:
            return found
    for cand in _SOFFICE_WINDOWS_CANDIDATES:
        if os.path.isfile(cand):
            return cand
    return None


def _convert_doc_with_soffice(blob: bytes, exe: str) -> bytes | None:
    """降级链 ①：用本机 LibreOffice 无头转换 .doc → .docx（临时目录，用完即删）。"""
    try:
        with tempfile.TemporaryDirectory(prefix="ds-doc-") as tmp:
            src = os.path.join(tmp, "input.doc")
            with open(src, "wb") as f:
                f.write(blob)
            kwargs: dict[str, Any] = {}
            if os.name == "nt":
                kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            try:
                proc = subprocess.run(
                    [exe, "--headless", "--norestore", "--convert-to", "docx", "--outdir", tmp, src],
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90, **kwargs,
                )
            except Exception:
                return None
            if getattr(proc, "returncode", 1) != 0:
                return None
            out = os.path.join(tmp, "input.docx")
            if not os.path.isfile(out):
                return None
            with open(out, "rb") as f:
                data = f.read()
            return data or None
    except Exception:
        return None


def _convert_doc_with_word_com(blob: bytes) -> bytes | None:
    """降级链 ②：本机装了 Microsoft Word 且 pywin32 可用时，用 Word COM 另存为 .docx。"""
    if os.name != "nt":
        return None
    try:
        import pythoncom  # type: ignore
        import win32com.client  # type: ignore
    except Exception:
        return None
    com_inited = False
    app = None
    doc = None
    try:
        with tempfile.TemporaryDirectory(prefix="ds-docw-") as tmp:
            src = os.path.join(tmp, "input.doc")
            dst = os.path.join(tmp, "input.docx")
            with open(src, "wb") as f:
                f.write(blob)
            pythoncom.CoInitialize()
            com_inited = True
            app = win32com.client.DispatchEx("Word.Application")
            try:
                app.Visible = False
                app.DisplayAlerts = 0
            except Exception:
                pass
            doc = app.Documents.Open(src, ReadOnly=True, AddToRecentFiles=False)
            # wdFormatXMLDocument = 12（.docx）；FileFormat 位置参数名随版本而异，用位置传
            doc.SaveAs(dst, 12)
            data = b""
            if os.path.isfile(dst):
                with open(dst, "rb") as f:
                    data = f.read()
            try:
                doc.Close(False)
            except Exception:
                pass
            doc = None
            return data or None
    except Exception:
        return None
    finally:
        if doc is not None:
            try:
                doc.Close(False)
            except Exception:
                pass
        if app is not None:
            try:
                app.Quit()
            except Exception:
                pass
        if com_inited:
            try:
                pythoncom.CoUninitialize()
            except Exception:
                pass


def _parse_doc(blob: bytes) -> tuple[str, list[tuple[str, list[str]]]]:
    """旧版 .doc：内容嗅探 → LibreOffice → Word COM → 诚实报错（提示另存为 .docx）。"""
    if blob.startswith(_PK_MAGIC):
        return _parse_docx(blob)
    if blob.lstrip()[:5].lower() == b"{\\rtf":
        return "", _split_pdf_pages(_rtf_to_text(blob).splitlines())
    if not blob.startswith(_OLE_MAGIC):
        plain = _decode_plain_text(blob)
        if plain is not None:
            return "", _split_pdf_pages(plain.splitlines())
    exe = _find_soffice()
    if exe:
        converted = _convert_doc_with_soffice(blob, exe)
        if converted:
            return _parse_docx(converted)
    converted = _convert_doc_with_word_com(blob)
    if converted:
        return _parse_docx(converted)
    raise BookParseError(
        "旧版 .doc 解析失败：本机没有可用的 LibreOffice 或 Microsoft Word 来转换它。"
        "请把文件另存为 .docx 或 PDF 后再上传，或者把对话里的提示词发给其他 AI 帮忙转换。"
    )


def parse_book(filename: str, blob: bytes) -> dict[str, Any]:
    """解析电子书 → {title, chapters:[{no,title,paragraphs}], image_placeholders}。

    paragraphs 为 list[list[{"text"}]]（段落 → 句子），与 ai_articles 旧稿同构。
    文本里的图片位置会被替换成占位句；`image_placeholders` 为占位数量。
    """
    if not blob:
        raise BookParseError("文件为空")
    if len(blob) > MAX_BOOK_BYTES:
        raise BookParseError("文件超过 50MB 上限")

    name = str(filename or "").strip().lower()
    if name.endswith(".pdf"):
        meta_title, chapters = _parse_pdf(blob)
    elif name.endswith(".docx"):
        meta_title, chapters = _parse_docx(blob)
    elif name.endswith(".doc"):
        meta_title, chapters = _parse_doc(blob)
    else:
        raise BookParseError("仅支持 PDF 与 Word（.docx/.doc）文件")

    book_title = meta_title or _title_from_filename(filename)
    out_chapters: list[dict[str, Any]] = []
    for idx, (ch_title, lines) in enumerate(chapters, start=1):
        paragraphs: list[list[dict[str, str]]] = []
        for line in lines:
            sents = _sentences(line)
            if sents:
                paragraphs.append(sents)
        # 空章节（只有标题没有正文）跳过，但保留序号连续性交给 total 重排
        if not paragraphs:
            continue
        out_chapters.append({
            "no": len(out_chapters) + 1,
            "title": ch_title or f"第 {len(out_chapters) + 1} 章",
            "paragraphs": paragraphs,
        })

    if not out_chapters:
        raise BookParseError("未能从文件中提取到正文，可能为扫描件或空文档")
    image_placeholders = sum(
        1
        for ch in out_chapters
        for para in ch["paragraphs"]
        for sent in para
        if str(sent.get("text") or "") in (IMAGE_PLACEHOLDER, SCAN_PAGE_PLACEHOLDER)
    )
    return {"title": book_title, "chapters": out_chapters, "image_placeholders": image_placeholders}
