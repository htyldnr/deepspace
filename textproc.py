# -*- coding: utf-8 -*-
"""文本处理：分词与词形还原。

词库（words 表）只收录原形，文章里出现屈折形式（went / children / studies）
时先还原成原形再查等级，避免查不到被误标成生词。
"""
from __future__ import annotations

import re

from lemminflect import getAllLemmas

_TOKEN_RE = re.compile(r"[A-Za-z][A-Za-z']*")

_APOSTROPHE_S = ("'s", "\u2019s")


def tokenize(text: str) -> list[str]:
    """把正文切成单词 token（保留撇号，如 children's）。"""
    return _TOKEN_RE.findall(text or "")


def normalize(word: str) -> str:
    """小写、去掉所有格与首尾撇号。"""
    w = word.lower().strip()
    for suffix in _APOSTROPHE_S:
        if w.endswith(suffix):
            w = w[: -len(suffix)]
            break
    return w.strip("'").strip("\u2019")


def lemma_candidates(word: str) -> list[str]:
    """返回按优先级排好的、可查词库的形式。

    还原形式在前、原词垫底，例如 went -> ['go', 'went']、
    children -> ['child', 'children']。这样 are/was 这类在词库里
    恰好有独立词条（are 是面积单位）的变形词，会优先落到 be 上。
    """
    w = normalize(word)
    if not w:
        return []
    out: list[str] = []
    if w.isalpha():
        try:
            lemmas = getAllLemmas(w)
        except Exception:  # noqa: BLE001 - 还原失败不阻塞阅读
            lemmas = {}
        for forms in lemmas.values():
            for form in forms:
                if form not in out:
                    out.append(form)
    if w not in out:
        out.append(w)
    return out


def lemmatize(word: str) -> str:
    """返回最可能的原形，用于入库或展示；还原不了时返回原词。"""
    candidates = lemma_candidates(word)
    return candidates[0] if candidates else normalize(word)
