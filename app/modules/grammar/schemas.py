# -*- coding: utf-8 -*-
"""语法 · 音标模块 请求 / 响应模型（Pydantic）。"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# 通用
# ---------------------------------------------------------------------------

class BookOut(BaseModel):
    id: str
    name: str
    kind: str
    level: str = ""
    description: str = ""
    sort: int = 0
    total: int = 0
    learned: int = 0
    viewed: int = 0
    wrong: int = 0
    per_day: int = 3
    review_total: int = 10


class TopicItem(BaseModel):
    id: int
    slug: str
    title: str
    kind: str
    category: str = ""
    level: str = ""
    summary: str = ""
    symbol: str = ""
    seq: int = 0
    section: str = ""
    viewed: int = 0
    learned: int = 0
    learned_by: str | None = None
    learned_at: str | None = None
    wrong_times: int = 0
    wrong_at: str | None = None
    fsrs: dict[str, Any] | None = None


class SectionOut(BaseModel):
    section: str
    topics: list[TopicItem]


class BootstrapOut(BaseModel):
    books: list[BookOut]
    book: str = ""


class BookTopicsOut(BaseModel):
    book: BookOut
    total: int
    sections: list[SectionOut]
    topics: list[TopicItem]


class ExerciseOut(BaseModel):
    id: int
    topic_id: int
    type: str
    prompt: str
    options: list[str] = []
    audio_text: str = ""


class ContentBlock(BaseModel):
    model_config = {"extra": "allow"}
    type: str


class TopicDetailOut(BaseModel):
    book_id: str
    topic: TopicItem
    content: dict[str, Any]
    exercises: list[ExerciseOut]


# ---------------------------------------------------------------------------
# 今日学习 / 复习 / 设置 / 错题 / 统计
# ---------------------------------------------------------------------------

class TodayOut(BaseModel):
    date: str
    book_id: str
    per_day: int
    review_total: int
    learned_today_count: int
    learned_today: list[TopicItem]
    new_topics: list[TopicItem]
    review_topics: list[TopicItem]
    done: bool


class TodayViewIn(BaseModel):
    topic_id: int


class TopicMarkIn(BaseModel):
    learned: bool = True


class TopicStateOut(BaseModel):
    topic_id: int
    viewed: int = 0
    learned: int = 0
    learned_by: str | None = None
    learned_at: str | None = None
    wrong_times: int = 0
    wrong_at: str | None = None
    fsrs: dict[str, Any] | None = None


class SettingsOut(BaseModel):
    book_id: str
    per_day: int
    review_total: int


class SettingsUpdate(BaseModel):
    per_day: int = Field(..., ge=1, le=50)
    review_total: int = Field(..., ge=1, le=100)


class ReviewPlanOut(BaseModel):
    date: str
    book_id: str
    review_total: int
    due_topics: list[TopicItem]
    stats: dict[str, Any]


class WrongOut(BaseModel):
    book_id: str
    topics: list[TopicItem]


class StatsOut(BaseModel):
    book_id: str
    date: str
    total: int
    viewed: int
    learned: int
    wrong: int
    today_learned: int
    today_reviewed: int
    today_correct: int
    today_wrong: int
    per_day: int
    review_total: int


class OkOut(BaseModel):
    ok: bool = True


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

class QuestionOut(BaseModel):
    exercise_id: int
    topic_id: int
    topic_title: str
    topic_symbol: str = ""
    type: str
    prompt: str
    options: list[str] = []
    audio_text: str = ""


class SessionCreate(BaseModel):
    kind: str = "learn"
    topic_ids: list[int] = []
    mode: str | None = None


class SessionOut(BaseModel):
    session_id: str
    book_id: str
    kind: str
    mode: str | None = None
    total: int
    done: int
    index_no: int
    correct_cnt: int
    question: QuestionOut | None = None
    started_at: str | None = None
    finished: bool = False


class SessionAnswerIn(BaseModel):
    exercise_id: int
    answer: Any = None
    duration_ms: int | None = None


class SessionSummaryOut(BaseModel):
    session_id: str
    book_id: str
    kind: str
    total: int
    answered: int
    correct: int
    wrong: int
    correct_rate: int
    learned_topics: list[dict[str, Any]] = []
    wrong_topics: list[dict[str, Any]] = []
    finished: bool = True


class SessionAnswerOut(BaseModel):
    correct: bool
    correct_answer: str
    analysis: str
    done: int
    total: int
    correct_cnt: int
    finished: bool = False
    next: QuestionOut | None = None
    summary: SessionSummaryOut | None = None


# ---------------------------------------------------------------------------
# 发音
# ---------------------------------------------------------------------------

class AudioDevicesOut(BaseModel):
    devices: list[str]


class SpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    lang: str = "en-US"
    device: str = ""


class SpeakResponse(BaseModel):
    ok: bool = True
    error: str = ""
