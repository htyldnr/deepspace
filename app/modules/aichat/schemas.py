# -*- coding: utf-8 -*-
"""通用 AI 对话接口模型。"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ProviderPresetOut(BaseModel):
    id: str
    name: str
    base_url: str = ""
    models: list[str] = Field(default_factory=list)


class ChatConfigIn(BaseModel):
    provider: str = "custom"
    base_url: str = ""
    model: str = ""
    api_key: str = ""
    clear_key: bool = False
    temperature: float = Field(default=0.7, ge=0, le=2)
    system_prompt: str = ""


class ChatConfigOut(BaseModel):
    provider: str = "custom"
    base_url: str = ""
    model: str = ""
    api_key_set: bool = False
    api_key_mask: str = ""
    temperature: float = 0.7
    system_prompt: str = ""
    presets: list[ProviderPresetOut] = Field(default_factory=list)
    channel: str = "none"
    release: bool = False
    ready: bool = False
    error: str = ""


class ChatConfigTestOut(BaseModel):
    ok: bool = False
    code: str = ""
    message: str = ""
    channel: str = "none"
    provider: str = "custom"
    model: str = ""
    base_url: str = ""
    api_key_mask: str = ""
    latency_ms: int = 0


class ConversationCreateIn(BaseModel):
    title: str = ""


class ConversationOut(BaseModel):
    id: str
    title: str
    messages: list[dict[str, Any]] = Field(default_factory=list)
    created_at: str = ""
    updated_at: str = ""


class ConversationBriefOut(BaseModel):
    id: str
    title: str
    updated_at: str = ""
    message_count: int = 0


class ConversationListOut(BaseModel):
    items: list[ConversationBriefOut] = Field(default_factory=list)


class MessageIn(BaseModel):
    content: str = Field(default="", max_length=12000)
    attachments: list[dict[str, Any]] = Field(default_factory=list)
    web_search: bool = False
    word_source: Literal["learned", "today", "none"] = "learned"
    lang: str = Field(default="", max_length=8)
    context: str = Field(default="", max_length=1500)
    course_id: str = Field(default="", max_length=80)


class MessageOut(BaseModel):
    conversation: ConversationOut
    reply: str = ""


class UploadIn(BaseModel):
    name: str = ""
    data_url: str = ""


class UploadOut(BaseModel):
    name: str
    kind: str = "text"
    size: int = 0
    text: str = ""
    data_url: str = ""
    error: str = ""
