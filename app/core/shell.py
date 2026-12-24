# -*- coding: utf-8 -*-
"""Persistent application shell.

The product used to make every language/course switch a full document
navigation (English page -> PUT profile -> location.href -> new page).  All
page requests now boot one persistent shell; module documents are loaded as
same-origin frames and kept alive.  Switching is only a visibility change.

Internal frame requests carry ``__ds_frame=1`` and are served the original
document unchanged.  A request without that marker gets the shell, so opening
an old bookmark directly never flashes another language either.
"""
from __future__ import annotations

import json
from collections.abc import Callable
from urllib.parse import parse_qs

from fastapi.responses import HTMLResponse

from app.core.config import WEB_DIR

FRAME_FLAG = "__ds_frame"
LANGUAGES = ("en", "ja", "de", "fr", "es", "ko")
MODULES = ("word", "grammar", "reading", "ai", "chat", "calendar")

PAGE_MODULES: dict[str, tuple[str, str]] = {
    "word-module.html": ("en", "word"),
    "grammar-module.html": ("en", "grammar"),
    "ai-module.html": ("en", "ai"),
    "ai-chat.html": ("en", "chat"),
    "study-calendar.html": ("en", "calendar"),
}
for _code in LANGUAGES:
    PAGE_MODULES[f"{_code}-word.html"] = (_code, "word")
    PAGE_MODULES[f"{_code}-grammar.html"] = (_code, "grammar")
    PAGE_MODULES[f"{_code}-reading.html"] = (_code, "reading")
    PAGE_MODULES[f"{_code}-ai.html"] = (_code, "ai")


# ── 依赖倒置注入点 ─────────────────────────────────────────────────────
# core 只声明"需要读学习档案"，具体实现由组合根 main.py 在启动期装配
# modules/learning 的函数。原先这里是延迟 import app.modules.learning，
# 属于基础设施层反向依赖业务模块层；注入后 app/core 不再 import 任何
# app.modules，而注入的仍是同一个 get_profile / needs_welcome，
# 读取语义与原先完全一致。
_profile_reader: Callable[[], dict] | None = None
_welcome_reader: Callable[[dict], bool] | None = None


def configure_profile_sources(
    profile_reader: Callable[[], dict] | None = None,
    welcome_reader: Callable[[dict], bool] | None = None,
) -> None:
    """装配学习档案读取实现（由 main.py 组合根在启动期调用）。"""
    global _profile_reader, _welcome_reader
    if profile_reader is not None:
        _profile_reader = profile_reader
    if welcome_reader is not None:
        _welcome_reader = welcome_reader


def profile_snapshot() -> dict:
    """The saved learning profile is the source of truth at process start."""
    if _profile_reader is None:
        return {}
    try:
        data = _profile_reader()
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def profile_language(profile: dict | None = None) -> str:
    data = profile if isinstance(profile, dict) else profile_snapshot()
    value = str(data.get("learning_language") or "").strip().lower()
    return value if value in LANGUAGES else "en"


def profile_course(lang: str, profile: dict | None = None) -> str:
    """Return the saved course for this language (per-language memory first)."""
    data = profile if isinstance(profile, dict) else profile_snapshot()
    code = str(lang or "").strip().lower()
    course_map = data.get("course_by_lang") if isinstance(data.get("course_by_lang"), dict) else {}
    saved = str(course_map.get(code) or "").strip()
    if saved:
        return saved[:80]
    active = str(data.get("learning_language") or "").strip().lower()
    if active and active != code:
        return ""
    return str(data.get("course_id") or "").strip()[:80]


def page_target(path: str, query_string: str = "") -> tuple[str, str, str, str] | None:
    """Classify a request for a page document.

    Returns ``(kind, lang, module, book)`` where kind is ``raw`` for a frame
    sub-request or ``shell`` for a browser document request.
    """
    clean = (path or "").split("?", 1)[0].rstrip("/") or "/"
    name = clean.rsplit("/", 1)[-1].lower()
    q = parse_qs(query_string or "", keep_blank_values=True)
    frame = (q.get(FRAME_FLAG) or [""])[0] == "1"
    if clean == "/app" or clean.startswith("/app/") or clean == "/":
        if frame:
            return None
        parts = [p for p in clean.split("/") if p]
        lang = parts[1] if len(parts) > 1 and parts[0] == "app" else profile_language()
        module = parts[2] if len(parts) > 2 else "word"
        if lang not in LANGUAGES:
            lang = "en"
        if module not in MODULES:
            module = "word"
        return ("shell", lang, module, (q.get("book") or [""])[0])
    if name == "app-shell.html":
        return None if frame else ("shell", "", "word", "")
    if name not in PAGE_MODULES:
        return None
    lang, module = PAGE_MODULES[name]
    if name == "ai-module.html" and (q.get("view") or [""])[0] == "read":
        module = "reading"
    if module == "calendar":
        requested = ((q.get("lang") or [""])[0] or "").strip().lower()
        lang = requested if requested in LANGUAGES else (profile_language() if not frame else "en")
    if frame:
        return ("raw", lang, module, (q.get("book") or [""])[0])
    # Any old page URL is accepted as a deep link and booted by the shell.
    return ("shell", lang, module, (q.get("book") or [""])[0])


def serve_page_or_shell(path: str, query_string: str = "") -> HTMLResponse | None:
    """Return the shell for a browser page request, None to continue normally."""
    target = page_target(path, query_string)
    if not target:
        return None
    kind, lang, module, book = target
    if kind == "raw":
        return None
    profile = profile_snapshot()
    if not lang:
        lang = profile_language(profile)
    boot = {"lang": lang, "module": module, "book": book}
    saved_course = profile_course(lang, profile)
    if saved_course:
        boot["course"] = saved_course
    course_map = profile.get("course_by_lang") if isinstance(profile.get("course_by_lang"), dict) else {}
    boot["coursesByLang"] = {str(k): str(v)[:80] for k, v in course_map.items() if str(v or "").strip()}
    if _welcome_reader is not None:
        try:
            boot["needs_welcome"] = bool(_welcome_reader(profile))
        except Exception:
            boot["needs_welcome"] = False
    return render_shell(boot)


def render_shell(initial: dict | None = None) -> HTMLResponse:
    boot = dict(initial or {})
    boot.setdefault("lang", "en")
    boot.setdefault("module", "word")
    boot.setdefault("book", "")
    boot.setdefault("course", "")
    boot.setdefault("needs_welcome", False)
    if boot["lang"] not in LANGUAGES:
        boot["lang"] = "en"
    if boot["module"] not in MODULES:
        boot["module"] = "word"
    boot["book"] = str(boot.get("book") or "")[:80]
    boot["course"] = str(boot.get("course") or "")[:80]
    courses = boot.get("coursesByLang")
    boot["coursesByLang"] = {str(k): str(v)[:80] for k, v in courses.items() if str(v or "").strip()} if isinstance(courses, dict) else {}
    boot["needs_welcome"] = bool(boot.get("needs_welcome"))
    source = (WEB_DIR / "app-shell.html").read_text(encoding="utf-8")
    payload = json.dumps(boot, ensure_ascii=False).replace("<", "\\u003c")
    html = source.replace("/*__DS_BOOT__*/null", payload)
    return HTMLResponse(html, headers={"Cache-Control": "no-store"})
