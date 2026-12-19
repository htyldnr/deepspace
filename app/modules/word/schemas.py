# -*- coding: utf-8 -*-
"""单词模块 HTTP 请求 / 响应模型（Pydantic v2）。"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Kind = Literal["today", "review", "recent", "random", "free"]
Mode = Literal["study", "translate", "spell"]
Phase = Literal["new", "learned", "done"]


class WordBookOut(BaseModel):
    id: str
    name: str
    cat: str
    desc: str
    total: int


class BookWordsOut(BaseModel):
    book: WordBookOut
    words: list[list[str]]
    extras: dict[str, dict] = Field(default_factory=dict)
    states: dict[str, dict] = Field(default_factory=dict)


class WordLookupOut(BaseModel):
    word: str
    uk: str = ""
    us: str = ""
    pos: str = ""
    lv: str = ""
    means: list[list[str]] = Field(default_factory=list)
    ex: list[Any] = Field(default_factory=list)
    ph: list[Any] = Field(default_factory=list)
    syn: list[Any] = Field(default_factory=list)
    forms: dict[str, str] = Field(default_factory=dict)


class BootstrapOut(BaseModel):
    books: list[WordBookOut]
    book: str
    words: dict[str, list[list[str]]]
    extras: dict[str, dict] = Field(default_factory=dict)
    states: dict[str, dict] = Field(default_factory=dict)
    state: dict | None = None
    settings: dict | None = None


class SettingsOut(BaseModel):
    book_id: str
    per_day: int
    review_total: int
    start_index: int
    phonetic_pref: Literal["both", "en", "us"]
    spell_phonetic: int
    theme: Literal["light", "dark"]
    audio_output: str


class SettingsUpdate(BaseModel):
    book_id: str
    per_day: int | None = Field(default=None, ge=1, le=50)
    review_total: int | None = Field(default=None, ge=5, le=100)
    start_index: int | None = Field(default=None, ge=0)
    phonetic_pref: Literal["both", "en", "us"] | None = None
    spell_phonetic: bool | None = None
    theme: Literal["light", "dark"] | None = None
    audio_output: str | None = None


class TodayOut(BaseModel):
    book_id: str
    date: str
    phase: Phase
    torn: bool
    words: list[str]
    viewed: dict[str, bool]
    trans_ok: dict[str, bool]
    spell_ok: dict[str, bool]
    learned: dict[str, bool]
    counts: dict[str, int]
    can_spell: bool
    settings: dict[str, int]


class ViewIn(BaseModel):
    word: str


class MarkIn(BaseModel):
    learned: bool


class MarkOut(BaseModel):
    word: str
    learned: bool
    learned_by: str | None
    learned_at: str | None
    phase: Phase | None = None


class AnswerIn(BaseModel):
    word: str
    kind: Kind
    mode: Mode
    correct: bool = True
    skipped: bool = False
    session_id: str | None = None


class AnswerOut(BaseModel):
    ok: bool = True
    word: str
    learned: bool
    learned_by: str | None
    learned_at: str | None
    wrong_times: int
    fsrs: dict | None = None
    auto_learned: bool = False
    daily: TodayOut | None = None


class ReviewPlanOut(BaseModel):
    book_id: str
    date: str
    total: int
    mix: dict[str, int]
    words: list[str]
    stats: dict[str, int]


class ReviewTotalIn(BaseModel):
    review_total: int = Field(ge=5, le=100)


class RecentOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    book_id: str
    today: str
    from_: str = Field(alias="from")
    days: int
    words: list[str]
    count: int


class RandomPlanOut(BaseModel):
    book_id: str
    date: str
    words: list[str]
    count: int
    pool: int
    due_count: int
    mode: Literal["due", "random"]


class FreeGroupOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    index: int
    from_: int = Field(alias="from")
    to: int
    count: int
    label: str


class FreeGroupsOut(BaseModel):
    book_id: str
    total: int
    group_size: int
    groups: list[FreeGroupOut]


class SessionCreate(BaseModel):
    book_id: str
    kind: Kind
    mode: Mode
    label: str | None = None
    back: str | None = None
    groups: list[int] | None = None
    group_size: int = Field(default=20, ge=5, le=100)
    limit: int | None = Field(default=None, ge=1, le=200)
    days: int = Field(default=7, ge=1, le=30)


class SessionOut(BaseModel):
    id: str
    book_id: str
    kind: str
    mode: str
    label: str | None = None
    back: str | None = None
    words: list[str]
    answers: dict[str, str]
    done: bool
    index_no: int
    total: int
    first_try_ok: int
    wrong_count: int
    started_at: str | None
    finished_at: str | None
    duration_ms: int


class ActiveSessionOut(BaseModel):
    session: SessionOut | None


class SessionAnswerIn(BaseModel):
    word: str
    correct: bool = True
    skipped: bool = False


class SessionAnswerOut(BaseModel):
    session: SessionOut
    word: str
    result: Literal["correct", "wrong", "skipped"]
    learned: bool
    learned_by: str | None
    learned_at: str | None
    wrong_times: int
    fsrs: dict | None = None
    auto_learned: bool = False
    daily: TodayOut | None = None


class SessionFinishOut(BaseModel):
    session: SessionOut
    summary: dict[str, int]


class StatsOut(BaseModel):
    book_id: str
    total: int
    learned: int
    learning: int
    new: int
    pool: int
    today_new_learned: int
    learned_7d: int
    wrong_learned: int
    due_today: int
    today_done: bool
    week: list[dict]
    recent: list[dict]


class PoolItemOut(BaseModel):
    word: str
    learned: bool
    learned_at: str | None = None
    learned_by: str | None = None
    wrong_times: int = 0
    due: str | None = None


class PoolOut(BaseModel):
    book_id: str
    filter: str
    total: int
    limit: int
    offset: int
    items: list[PoolItemOut]


class AudioDeviceOut(BaseModel):
    id: int
    name: str


class AudioDevicesOut(BaseModel):
    devices: list[AudioDeviceOut]
    supported: bool


class SpeakRequest(BaseModel):
    text: str
    lang: str = "en-US"
    device: str = ""


class SpeakResponse(BaseModel):
    ok: bool
    error: str | None = None


class StateResponse(BaseModel):
    state: dict | None = None


class ResetOut(BaseModel):
    ok: bool = True
    book_id: str
