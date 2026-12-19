# -*- coding: utf-8 -*-
"""语法 · 音标模块内部数据结构（不是数据库表、不是请求响应模型）。"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class BookSettings:
    """每本书的学习设置；缺省时使用默认值。"""

    per_day: int = 3
    review_total: int = 10


@dataclass
class TopicState:
    """一个知识点在某一本书里的用户状态。"""

    viewed: int = 0
    learned: int = 0
    learned_by: str | None = None
    learned_at: str | None = None
    wrong_times: int = 0
    wrong_at: str | None = None
    fsrs: dict = field(default_factory=dict)
