# -*- coding: utf-8 -*-
"""统一 AI 工作台请求模型。"""
from __future__ import annotations

from pydantic import BaseModel, Field


class WbSessionCreateIn(BaseModel):
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)


class WbMessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)
    artifact_id: str = Field(default="", max_length=40)


class WbCourseIn(BaseModel):
    lang: str = "en"
    course_id: str = Field(default="", max_length=80)


class WbProfileIn(BaseModel):
    lang: str = "en"
    facts: list[str] = Field(default_factory=list, max_length=8)
