# -*- coding: utf-8 -*-
"""统一 AI 工作台请求模型。"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class WbSessionCreateIn(BaseModel):
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)


class WbSessionRenameIn(BaseModel):
    title: str = Field(default="", max_length=60)


class WbMessageIn(BaseModel):
    message: str = Field(default="", max_length=4000)
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)
    artifact_id: str = Field(default="", max_length=40)
    want_image: bool = False
    attachments: list[dict[str, Any]] = Field(default_factory=list, max_length=8)


class WbImageConfigIn(BaseModel):
    base_url: str = Field(default="", max_length=400)
    api_key: str = Field(default="", max_length=400)
    model: str = Field(default="", max_length=120)
    clear_key: bool = False


class WbCourseIn(BaseModel):
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)


class WbProfileIn(BaseModel):
    lang: str = "en"
    facts: list[str] = Field(default_factory=list, max_length=8)


class WbFolderIn(BaseModel):
    name: str = Field(min_length=1, max_length=24)
    cover_type: str = Field(default="programmatic", max_length=20)
    cover_value: str = Field(default="", max_length=400)
    sort: int = 0


class WbFolderUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=24)
    cover_type: str | None = Field(default=None, max_length=20)
    cover_value: str | None = Field(default=None, max_length=400)
    sort: int | None = None


class WbMoveIn(BaseModel):
    folder_id: int = 0


class WbBookCoverIn(BaseModel):
    cover_type: str = Field(max_length=20)
    cover_value: str = Field(default="", max_length=400)


class WbBookProgressIn(BaseModel):
    chapter: int = Field(default=1, ge=1)
    section: int = Field(default=0, ge=0)
    pct: int = Field(default=0, ge=0, le=100)
    last_article_id: int = 0


class WbReaderProgressIn(BaseModel):
    artifact_id: str = Field(min_length=1, max_length=80)
    lang: str = Field(default="", max_length=20)
    version: int = Field(default=1, ge=0, le=100000)
    page_index: int = Field(default=0, ge=0, le=100000)
    block_index: int = Field(default=0, ge=0, le=100000)
    scroll_top: int = Field(default=0, ge=0, le=100000000)


class WbReaderPrefsIn(BaseModel):
    font: int = Field(default=1, ge=0, le=3)
    line: int = Field(default=1, ge=0, le=2)
    density: int = Field(default=2, ge=0, le=4)


class WbBookRenameIn(BaseModel):
    title: str = Field(min_length=1, max_length=60)


class WbVisionConfigIn(BaseModel):
    base_url: str = Field(default="", max_length=400)
    api_key: str = Field(default="", max_length=400)
    model: str = Field(default="", max_length=120)
    clear_key: bool = False
    use_main: bool = True


class WbMediaGenerateIn(BaseModel):
    """封面候选 / 图片库「AI 生成」：按描述生成一张图并登记进图片库（不会自动应用为封面）。"""
    prompt: str = Field(..., min_length=1, max_length=600)
