# -*- coding: utf-8 -*-
"""AI 输出目标语种校验（R5）：防止模型在韩语/法语/德语/西语/日语/英语任务中串语。

策略：校验目标语言字段的文字系统与明显错语，不合格自动重试一次（带纠正指令），
仍不合格抛出 LLMError(code="wrong_language")，绝不把错语种内容落库或返回给用户。
"""
from __future__ import annotations

import re
from typing import Any, Callable, Iterable

KANA = re.compile(r"[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9f]")
HANGUL = re.compile(r"[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]")
CJK = re.compile(r"[\u4e00-\u9fff]")
LATIN = re.compile(r"[A-Za-z\u00c0-\u024f]")
WORD = re.compile(r"[A-Za-z\u00c0-\u024f']+")

NAMES = {"en": "英语", "ja": "日语", "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语"}

_STOP = {
    "en": {"the", "is", "are", "am", "you", "i", "to", "of", "and", "in", "it", "this", "that", "what", "do", "does", "have", "has", "was", "were", "my", "your", "with", "for", "on", "at", "be", "not", "can", "will", "would", "should", "there", "they", "we", "he", "she"},
    "fr": {"le", "la", "les", "un", "une", "des", "est", "sont", "je", "tu", "il", "elle", "nous", "vous", "ils", "elles", "de", "du", "et", "à", "au", "aux", "ce", "cette", "ces", "que", "qui", "dans", "pour", "pas", "avec", "sur", "mais", "mon", "ma", "mes", "suis", "êtes", "bonjour", "merci", "oui", "très", "beaucoup", "j'ai", "c'est"},
    "de": {"der", "die", "das", "ein", "eine", "einen", "einem", "ist", "sind", "ich", "du", "er", "sie", "es", "wir", "ihr", "nicht", "und", "mit", "für", "auf", "von", "zu", "den", "dem", "des", "im", "am", "guten", "tag", "danke", "bitte", "ja", "nein", "habe", "hast", "hat", "bin", "bist", "mein", "meine", "sehr", "ich bin", "möchte", "gern", "auch", "aber"},
    "es": {"el", "la", "los", "las", "un", "una", "unos", "unas", "es", "son", "yo", "tú", "él", "ella", "nosotros", "vosotros", "ellos", "de", "del", "y", "en", "que", "por", "para", "con", "no", "sí", "hola", "gracias", "por favor", "muy", "pero", "como", "estoy", "estás", "está", "tengo", "tienes", "tiene", "mi", "mis", "tu", "tus", "me", "gusta", "quiero", "puedo"},
}


def _counts(text: str) -> tuple[int, int, int, int]:
    return (len(KANA.findall(text)), len(HANGUL.findall(text)), len(CJK.findall(text)), len(LATIN.findall(text)))


def wrong_reason(lang: str, text: Any) -> str:
    """若 text 明显不是 lang 目标语言，返回中文原因；否则返回空字符串。"""
    t = str(text or "")
    if not t.strip():
        return ""  # 空值由各业务字段的必填校验处理
    kana = len(KANA.findall(t))
    hangul = len(HANGUL.findall(t))
    cjk = len(CJK.findall(t))
    latin = len(LATIN.findall(t))
    name = NAMES.get(lang, lang)
    if lang == "ko":
        if kana:
            return "混入了日语假名"
        if hangul == 0:
            if latin and not cjk:
                return "是拉丁字母文本（疑似英语）而非韩语"
            if cjk:
                return "是中文（汉字）而非韩语"
            return "缺少韩文（谚文）"
        return ""
    if lang == "ja":
        if hangul:
            return "混入了韩文"
        if kana:
            return ""
        if latin and not cjk:
            return "是拉丁字母文本（疑似英语）而非日语"
        if cjk >= 10:
            return "通篇只有汉字、没有日语假名，疑似中文"
        if cjk == 0 and latin == 0:
            return "缺少日语内容"
        return ""
    # en / fr / de / es
    if kana or hangul:
        return "混入了日语或韩文文字"
    if cjk and (latin == 0 or cjk > latin):
        return "是中文而非%s" % name
    if lang in ("fr", "de", "es") and latin:
        tokens = [w.lower() for w in WORD.findall(t)]
        if len(tokens) >= 4:
            target = sum(1 for w in tokens if w in _STOP[lang])
            english = sum(1 for w in tokens if w in _STOP["en"])
            if target == 0 and english >= 2:
                return "看起来是英语而非%s" % name
    if lang == "en" and latin:
        tokens = [w.lower() for w in WORD.findall(t)]
        if len(tokens) >= 4:
            en_score = sum(1 for w in tokens if w in _STOP["en"])
            other = max(sum(1 for w in tokens if w in _STOP[k]) for k in ("fr", "de", "es"))
            if en_score == 0 and other >= 2:
                return "看起来不是英语"
    return ""


def first_problem(lang: str, fields: Iterable[tuple[str, Any]]) -> str:
    for label, value in fields:
        reason = wrong_reason(lang, value)
        if reason:
            return "「%s」%s" % (label, reason)
    return ""


def check_fields(lang: str, fields: Iterable[tuple[str, Any]]) -> None:
    """单次校验：不合格抛出带中文提示的 LLMError(code=wrong_language)。"""
    from app.infra import llm

    problem = first_problem(lang, fields)
    if problem:
        raise llm.LLMError(
            "模型返回的不是%s：%s。已拦截本次结果（未保存），请点重试或在「AI 接入设置」中更换模型。" % (NAMES.get(lang, lang), problem),
            code="wrong_language",
            status_code=502,
        )


def complete_json_checked(
    lang: str,
    system: str,
    user: str,
    fields: Callable[[Any], list[tuple[str, Any]]],
    **kwargs: Any,
) -> Any:
    """调用模型并校验目标语种输出；不合格带纠正指令重试一次，仍不合格抛 wrong_language。"""
    from app.infra import llm

    name = NAMES.get(lang, lang)
    rule = (
        "\n\n【输出语言强制要求】所有面向学习者的目标语言内容（正文、改写、标题、句子、对白、reply、correction、corrected_lines 等）"
        "必须使用%s（语言代码 %s）书写，不得用其他语言（尤其不得用英语、日语或中文）替代；中文只能用于面向中文母语者的解释字段。"
        % (name, lang)
    )
    last = ""
    for attempt in range(2):
        extra = "" if attempt == 0 else (
            "\n\n【上一次输出不合格】%s。请重新生成，所有目标语言字段必须严格使用%s（%s），不得混入其他语言文字。"
            % (last, name, lang)
        )
        data = llm.complete_json(system + rule + extra, user, **kwargs)
        try:
            extracted = fields(data) if isinstance(data, dict) else []
        except Exception:  # noqa: BLE001
            extracted = []
        problem = first_problem(lang, extracted)
        if not problem:
            return data
        last = problem
    raise llm.LLMError(
        "模型连续两次没有按要求使用%s输出（%s）。已拦截本次结果（未保存），请重试或在「AI 接入设置」中更换模型。"
        % (name, last),
        code="wrong_language",
        status_code=502,
    )
