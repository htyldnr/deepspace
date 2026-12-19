# -*- coding: utf-8 -*-
"""把各语种的扩展学习内容合并进 catalog 的语言条目。"""
from typing import Any

from . import content_de, content_en, content_es, content_fr, content_ja, content_ko

_MODULES = {
    "ja": content_ja,
    "ko": content_ko,
    "fr": content_fr,
    "de": content_de,
    "es": content_es,
    "en": content_en,
}


def _dicts(items: list[tuple], keys: tuple[str, ...]) -> list[dict[str, Any]]:
    return [dict(zip(keys, item)) for item in items]


def merge_into(languages: list[dict[str, Any]]) -> None:
    """就地扩展每个语言条目，保留原始数据，同时新增完整学习模块字段。"""
    for entry in languages:
        module = _MODULES.get(entry.get("code"))
        if not module:
            continue
        if module.ALPHABET_EXTRA:
            entry["alphabet"] = list(entry.get("alphabet", [])) + [
                {"char": c, "name": n, "hint": h} for c, n, h in module.ALPHABET_EXTRA
            ]
        entry["pronunciation"] = [
            {
                "title": title,
                "title_en": title_en,
                "rule": rule,
                "rule_en": rule_en,
                "examples": [
                    {"text": t, "roman": r, "zh": z} for t, r, z in examples
                ],
            }
            for title, title_en, rule, rule_en, examples in module.PRONUNCIATION
        ]
        entry["vocabulary"] = [
            {
                "group": group,
                "group_en": group_en,
                "words": [
                    {"text": t, "roman": r, "zh": z, "en": e}
                    for t, r, z, e in words
                ],
            }
            for group, group_en, words in module.VOCAB
        ]
        entry["phrases"] = list(entry.get("phrases", [])) + [
            {"text": t, "roman": r, "zh": z, "en": e, "tip": tip}
            for t, r, z, e, tip in module.PHRASES_EXTRA
        ]
        entry["grammar"] = list(entry.get("grammar", [])) + [
            {"title": t, "title_en": te, "desc": d, "desc_en": de}
            for t, te, d, de in module.GRAMMAR_EXTRA
        ]
        entry["culture"] = list(entry.get("culture", [])) + [
            {"title": t, "title_en": te, "desc": d, "desc_en": de}
            for t, te, d, de in module.CULTURE_EXTRA
        ]
        entry["method"] = list(entry.get("method", [])) + [
            {"title": t, "title_en": te, "desc": d, "desc_en": de}
            for t, te, d, de in module.METHOD_EXTRA
        ]
