# -*- coding: utf-8 -*-
"""学习日历与学习进度接口模型。"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class CalendarDayOut(BaseModel):
    date: str
    weekday: int = 0
    words_learned: int = 0
    words_reviewed: int = 0
    words_wrong: int = 0
    grammar_learned: int = 0
    grammar_reviewed: int = 0
    grammar_wrong: int = 0
    sessions: int = 0
    study_minutes: int = 0
    has_note: bool = False
    note_preview: str = ""
    activity_count: int = 0
    active: bool = False


class CalendarMonthOut(BaseModel):
    year: int
    month: int
    days: list[CalendarDayOut] = Field(default_factory=list)
    active_days: int = 0
    learned_words: int = 0
    grammar_learned: int = 0
    reviewed: int = 0
    study_minutes: int = 0
    languages: list[str] = Field(default_factory=list)
    streak: int = 0
    longest_streak: int = 0
    today: str = ""


class NoteOut(BaseModel):
    date: str
    content: str = ""
    updated_at: str = ""


class DayDetailOut(BaseModel):
    date: str
    weekday: int = 0
    note: NoteOut
    word_learned: list[dict[str, Any]] = Field(default_factory=list)
    word_reviewed: list[dict[str, Any]] = Field(default_factory=list)
    word_sessions: list[dict[str, Any]] = Field(default_factory=list)
    grammar_learned: list[dict[str, Any]] = Field(default_factory=list)
    grammar_sessions: list[dict[str, Any]] = Field(default_factory=list)
    activities: list[dict[str, Any]] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    totals: dict[str, Any] = Field(default_factory=dict)


class ActivityIn(BaseModel):
    date: str = ""
    language: str = Field(default="ja", max_length=12)
    module: str = Field(default="word", max_length=24)
    kind: str = Field(max_length=32)
    ref: str = Field(default="", max_length=160)
    title: str = Field(default="", max_length=200)
    detail: str = Field(default="", max_length=200)
    amount: int = Field(default=1, ge=1, le=100)
    duration_ms: int = Field(default=0, ge=0, le=86_400_000)


class NoteIn(BaseModel):
    date: str
    content: str = Field(default="", max_length=2000)


class NoteSaveOut(BaseModel):
    ok: bool = True
    note: NoteOut


class LearningContextOut(BaseModel):
    date: str
    book: dict[str, Any] = Field(default_factory=dict)
    today_words: list[dict[str, Any]] = Field(default_factory=list)
    today_learned: list[dict[str, Any]] = Field(default_factory=list)
    learned_words: list[dict[str, Any]] = Field(default_factory=list)
    grammar: dict[str, Any] = Field(default_factory=dict)
    word_source: str = "learned"
    selected_words: list[str] = Field(default_factory=list)
    prompt_context: str = ""
