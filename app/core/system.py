# -*- coding: utf-8 -*-
"""系统路由：健康检查与页面入口（不属于业务模块）。"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel

from app.core.config import APP_VERSION, DATA_DIR, WEB_DIR

router = APIRouter(tags=["system"])


class HealthResponse(BaseModel):
    status: str
    version: str
    data_dir: str = ""
    port: int = 0


def _no_cache_response(path: Path) -> FileResponse:
    return FileResponse(path, headers={"Cache-Control": "no-store"})


@router.get("/api/health", response_model=HealthResponse)
def health():
    import os

    port = 0
    env_port = os.environ.get("DEEPSPACE_PORT", "")
    if env_port.isdigit():
        port = int(env_port)
    return {"status": "ok", "version": APP_VERSION, "data_dir": str(DATA_DIR), "port": port}


def _page(name: str) -> FileResponse:
    return _no_cache_response(WEB_DIR / name)


_WORD_PAGE_BY_LANGUAGE = {
    "en": "word-module.html",
    "ja": "ja-word.html",
    "de": "de-word.html",
    "fr": "fr-word.html",
    "es": "es-word.html",
    "ko": "ko-word.html",
}


def _entry_page_for_profile() -> str:
    """Pick the word-learning entry from the persisted learning profile.

    An absent/unreadable profile or an unknown language falls back to the
    original English page; a known language must never silently open English.
    """
    language = ""
    try:
        from app.modules.learning.service import get_profile

        language = str(get_profile().get("learning_language") or "").strip().lower()
    except Exception:
        language = ""
    name = _WORD_PAGE_BY_LANGUAGE.get(language, "word-module.html")
    return name if (WEB_DIR / name).is_file() else "word-module.html"


@router.get("/")
def index():
    response = RedirectResponse(url=f"/static/{_entry_page_for_profile()}", status_code=302)
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/index.html")
def legacy_index():
    return _page("index.html")


@router.get("/word-module.html")
def word_module():
    return _page("word-module.html")


@router.get("/ja-word.html")
def ja_word_module():
    return _page("ja-word.html")


@router.get("/grammar-module.html")
def grammar_module():
    return _page("grammar-module.html")


@router.get("/ja-grammar.html")
def ja_grammar_module():
    return _page("ja-grammar.html")


@router.get("/ai-module.html")
def ai_module():
    return _page("ai-module.html")


@router.get("/ja-reading.html")
def ja_reading_module():
    return _page("ja-reading.html")


@router.get("/ai-chat.html")
def ai_chat():
    return _page("ai-chat.html")


@router.get("/study-calendar.html")
def study_calendar():
    return _page("study-calendar.html")
