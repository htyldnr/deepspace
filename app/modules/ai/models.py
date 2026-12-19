# -*- coding: utf-8 -*-
"""AI 模块内部数据结构（dataclass）。"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class Conversation:
    id: str
    mode: str                    # free | roleplay
    title: str
    topic: str
    level: str
    scenario: dict[str, Any] = field(default_factory=dict)
    created_at: str = ""
    updated_at: str = ""


@dataclass
class Article:
    id: int
    title: str
    topic: str
    level: str
    genre: str
    paragraphs: list[list[dict[str, str]]]
    summary_zh: str
    target_words: list[str]
    created_at: str = ""
