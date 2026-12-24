# -*- coding: utf-8 -*-
"""AI 模块接口请求/响应模型。"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class AIStatusOut(BaseModel):
    ready: bool
    model: str
    provider: str
    base_url: str = ""
    error: str = ""
    channel: str = "none"
    release: bool = False
    test_channel_available: bool = False
    code: str = ""


class ScriptLineIn(BaseModel):
    speaker: str = "A"
    en: str = ""
    ja: str = ""
    ko: str = ""
    fr: str = ""
    de: str = ""
    es: str = ""
    zh: str = ""


class ConversationCreateIn(BaseModel):
    lang: str = ""
    course_id: str = Field(default="", max_length=80)
    mode: Literal["free", "roleplay", "script"] = "free"
    topic: str = ""
    level: str = "B1"
    scene: str = ""
    cast: int = Field(default=2, ge=1, le=4)
    script: list[ScriptLineIn] = Field(default_factory=list)
    ai_role: str = "A"
    user_role: str = "B"
    title: str = ""
    word_source: Literal["learned", "today", "none"] = "learned"
    context: str = Field(default="", max_length=6000)
    coach_mode: Literal["assessment", "natural"] = "assessment"


class ScenarioOut(BaseModel):
    title: str = ""
    scenario: str = ""
    goals: list[str] = Field(default_factory=list)
    opening: dict[str, str] = Field(default_factory=dict)
    script: list[dict[str, str]] = Field(default_factory=list)
    ai_role: str = ""
    user_role: str = ""
    ai_roles: list[str] = Field(default_factory=list)
    cast: int = 2
    coach_mode: str = "assessment"
    memory: list[str] = Field(default_factory=list)


class MessageOut(BaseModel):
    id: int
    role: str
    content: str
    evaluation: dict[str, Any] = Field(default_factory=dict)
    created_at: str = ""


class ConversationOut(BaseModel):
    id: str
    lang: str = "en"
    mode: str
    title: str
    topic: str
    level: str
    scenario: ScenarioOut
    messages: list[MessageOut] = Field(default_factory=list)
    created_at: str = ""
    updated_at: str = ""


class ConversationBriefOut(BaseModel):
    id: str
    lang: str = "en"
    mode: str
    title: str
    topic: str
    level: str
    updated_at: str = ""
    message_count: int = 0


class ConversationListOut(BaseModel):
    items: list[ConversationBriefOut] = Field(default_factory=list)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    course_id: str = Field(default="", max_length=80)
    context: str = Field(default="", max_length=6000)
    evidence: dict[str, Any] | None = None


class SpeakingFinishIn(BaseModel):
    course_id: str = Field(default="", max_length=80)
    context: str = Field(default="", max_length=6000)


class SpeakingHintIn(BaseModel):
    course_id: str = Field(default="", max_length=80)
    context: str = Field(default="", max_length=6000)


class SpeakingHintOut(BaseModel):
    suggestion: str
    zh: str = ""
    tip: str = ""


class ChatOut(BaseModel):
    conversation: ConversationOut
    userMessage: MessageOut
    assistantMessage: MessageOut
    evaluation: dict[str, Any]


class DialogueGenerateIn(BaseModel):
    lang: str = ""
    course_id: str = Field(default="", max_length=80)
    topic: str = ""
    level: str = "B1"
    turns: int = Field(default=8, ge=4, le=16)
    speakers: int = Field(default=2, ge=2, le=4)
    word_source: Literal["learned", "today", "none"] = "learned"
    context: str = Field(default="", max_length=6000)


class DialogueGenerateOut(BaseModel):
    lang: str = "en"
    title: str
    scenario: str = ""
    lines: list[dict[str, str]] = Field(default_factory=list)
    text: str = ""
    speakers: int = 2


class DialogueEvaluateIn(BaseModel):
    lang: str = ""
    course_id: str = Field(default="", max_length=80)
    text: str = Field(min_length=1, max_length=6000)
    level: str = "B1"
    context: str = Field(default="", max_length=6000)


class DialogueEvaluateOut(BaseModel):
    evaluation: dict[str, Any]


class ReadingGenerateIn(BaseModel):
    lang: str = ""
    course_id: str = Field(default="", max_length=80)
    topic: str = ""
    level: str = "B1"
    genre: str = "culture"
    length: str = "long"
    words: list[str] = Field(default_factory=list)
    word_source: Literal["learned", "today", "none"] = "none"
    web_search: bool = False
    context: str = Field(default="", max_length=6000)


class SentenceOut(BaseModel):
    en: str = ""
    ja: str = ""
    ko: str = ""
    fr: str = ""
    de: str = ""
    es: str = ""
    zh: str = ""


class ReadingOut(BaseModel):
    id: int
    lang: str = "en"
    title: str
    title_zh: str = ""
    topic: str
    level: str
    genre: str
    paragraphs: list[list[SentenceOut]]
    summary_zh: str = ""
    target_words: list[str] = Field(default_factory=list)
    word_count: int = 0
    target_units: int = 0
    unit_label: str = "词"
    meta: dict[str, Any] = Field(default_factory=dict)
    created_at: str = ""


class ReadingListOut(BaseModel):
    items: list[ReadingOut] = Field(default_factory=list)


class ReadingExplainIn(BaseModel):
    lang: str = ""
    course_id: str = Field(default="", max_length=80)
    sentence: str = Field(min_length=1, max_length=800)
    level: str = "B1"
    zh: str = ""
    context: str = Field(default="", max_length=6000)


class ExplainSpanOut(BaseModel):
    start: int
    end: int
    text: str = ""


class ExplainPointOut(BaseModel):
    id: str = ""
    title: str = ""
    kind: str = "grammar"
    detail: str = ""
    quotes: list[str] = Field(default_factory=list)
    spans: list[ExplainSpanOut] = Field(default_factory=list)
    # The matching words/phrases in the supplied Chinese translation.  The UI
    # uses them to keep the original sentence and its translation in sync when
    # a grammar / word-form note is hovered or focused.
    zh_quotes: list[str] = Field(default_factory=list)
    zh_spans: list[ExplainSpanOut] = Field(default_factory=list)
    example: str = ""


class ReadingExplainOut(BaseModel):
    lang: str = "en"
    translation: str = ""
    structure: str = ""
    summary: str = ""
    points: list[ExplainPointOut] = Field(default_factory=list)


class AudioDevicesOut(BaseModel):
    available: bool
    devices: list[str] = Field(default_factory=list)


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=6000)
    lang: str = "en-US"
    device: str = ""


class SpeakOut(BaseModel):
    ok: bool
    error: str = ""
    device: str = ""
    chars: int = 0


class AssistantTaskOut(BaseModel):
    id: str
    title: str
    desc: str


class AssistantStatusOut(BaseModel):
    available: bool
    reason: str = ""
    channel: str = "none"
    release: bool = False
    max_edition: int = 3
    tasks: list[AssistantTaskOut] = Field(default_factory=list)


class AssistantGenerateIn(BaseModel):
    task: str
    lang: str = ""
    text: str = ""
    context: str = ""
    draft: str = ""
    answer: str = ""
    question: str = ""
    errors: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    level: str = ""
    edition: int = 0
    source: str = ""


class AssistantCacheOut(BaseModel):
    id: int
    task: str
    lang: str
    edition: int = 0
    status: str = "draft"
    user_confirmed: bool = False
    ai_generated: bool = True
    content: dict[str, Any] = Field(default_factory=dict)
    state_card: dict[str, Any] = Field(default_factory=dict)
    has_raw_output: bool = False
    created_at: str = ""
    revisions_left: int = 3
    latency_ms: int | None = None


class AssistantConfirmIn(BaseModel):
    content: dict[str, Any] | str | None = None


class AssistantHistoryOut(BaseModel):
    items: list[AssistantCacheOut] = Field(default_factory=list)
    total: int = 0
