# -*- coding: utf-8 -*-
"""单词模块领域数据结构（只放数据形状，不放业务逻辑）。"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class WordBook:
    id: str
    name: str
    category: str
    description: str
    length: int

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "cat": self.category,
            "desc": self.description,
            "total": self.length,
        }


@dataclass(frozen=True)
class BookSettings:
    book_id: str
    per_day: int = 10
    review_total: int = 30
    start_index: int = 0

    def to_dict(self) -> dict:
        return {
            "book_id": self.book_id,
            "per_day": self.per_day,
            "review_total": self.review_total,
            "start_index": self.start_index,
        }


@dataclass(frozen=True)
class ModuleSettings:
    """全局 UI/发音偏好（word_module_settings）。"""
    per_day: int = 10
    review_total: int = 30
    phonetic_pref: str = "both"
    spell_phonetic: int = 1
    theme: str = "light"
    audio_output: str = ""
