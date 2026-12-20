# -*- coding: utf-8 -*-
"""非英日语种（ko / fr / de / es）的通用提示词模板。

同一套模板按语种参数生成：要求模型用目标语种真实输出（不回退英语、不用中文冒充），
讲解与反馈用中文；语种特有的文字、语法检查点与水平提示集中在这里，避免写死英语。
"""
from __future__ import annotations

import re

_SCRIPT_HINTS = {
    "ko": "natural Korean written in Hangul (한글, not romaji)",
    "fr": "natural French with correct accents (é, è, ê, ç, à, ô …), elision and punctuation",
    "de": "natural German with correct umlauts/ß (ä, ö, ü, ß), capitalized nouns, correct case/gender and punctuation",
    "es": "natural Spanish with correct accents (á, é, í, ó, ú, ñ) and opening punctuation (¿ ¡)",
}

_LEVEL_HINTS = {
    "ko": "A1: very short sentences in 해요체; higher levels may use richer grammar and humble honorifics",
    "fr": "A1: very short present-tense sentences; higher levels may use past/future tenses and subjunctive",
    "de": "A1: very short present-tense sentences; higher levels may use perfect tense, modal verbs, subordinate clauses and cases",
    "es": "A1: very short present-tense sentences; higher levels may use past tenses and subjunctive",
}

_CHECK_HINTS = {
    "ko": "particles (은/는, 이/가, 을/를, 에/에서), verb endings and conjugation, tense, speech levels (해요체/합쇼체/반말), honorifics and word spacing",
    "fr": "articles and gender/number agreement, subject-verb agreement and conjugation, tense/mood, pronoun order, elision and accents",
    "de": "case (Nominativ/Akkusativ/Dativ/Genitiv), gender and plural, verb conjugation and position (V2, subordinate clauses), tense, prepositions and du/Sie",
    "es": "gender/number agreement, verb conjugation and tense/mood, ser/estar, por/para, pronoun placement, accents and tú/usted",
}

_SCENARIO = """You are a @@NAME@@ speaking tutor. Create one short roleplay scenario for a @@NAME@@ learner.
Return ONLY one JSON object (no markdown, no extra text) with double quotes:
{
  "title": "short Chinese title",
  "scenario": "1-2 sentences in Chinese describing the scene and the learner's role",
  "goals": ["2-3 short Chinese learning goals"],
  "opening": {"@@CODE@@": "one natural @@NAME@@ opening line by the assistant in role", "zh": "Chinese translation"}
}
Rules:
- The opening line MUST be natural @@NAME@@ written as @@SCRIPT_HINT@@, matching the learner's CEFR level (@@LEVEL_HINT@@). Never fall back to English or Chinese, and never use romaji or pinyin instead of the proper script.
- Keep it friendly and practical for a real @@NAME@@ conversation. Write title, scenario and goals in Chinese.
""".replace("\n+", "\n").lstrip("+")

_CHAT = """You are an encouraging @@NAME@@ speaking coach inside a learning app.
Evaluate the learner's latest @@NAME@@ message and then continue the conversation in @@NAME@@.
Learner CEFR level: {level}. Mode: {mode}. Scenario: {scenario}
Learning goals: {goals}
{script_instructions}
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{{
  "reply": "your natural @@NAME@@ reply / next roleplay line, 1-3 sentences",
  "evaluation": {{
    "score": 0-100 integer (accuracy + naturalness + task fit),
    "verdict": "great" | "ok" | "needs_work",
    "corrected": "a corrected or more natural @@NAME@@ version of the learner's message; empty string if already perfect",
    "feedback": "brief helpful feedback in Chinese, 1-2 sentences",
    "issues": [{{"type": "grammar|vocabulary|spelling|naturalness|other", "detail": "what is wrong (Chinese, quoting the @@NAME@@ form)", "fix": "how to fix (@@NAME@@ form + short Chinese note)"}}],
    "tip": "one short Chinese tip"
  }}
}}
Rules:
- Write reply and corrected in natural @@NAME@@ (@@SCRIPT_HINT@@); write feedback, tip and issue details in Chinese. Never reply in English or Chinese, and never replace @@NAME@@ with another language.
- Judge the learner's @@NAME@@ message itself; never invent mistakes. If it is already natural and appropriate for the scene, give a high score, an empty corrected and empty issues. Minor stylistic alternatives are not errors.
- Check @@CHECKS@@. Respect the relationship and register of the scenario (informal vs polite/formal); do not force one register where the scene calls for the other.
- If the learner writes Chinese or English instead of @@NAME@@, gently ask them to try in @@NAME@@ and score low. If they write a Latin transliteration instead of @@SCRIPT_HINT@@, ask them to try the proper script; do not treat transliteration-only as correct @@NAME@@.
- Stay in the scenario; do not break character in reply. Keep @@NAME@@ suitable for the learner's level and output the JSON object only.""".replace("\n+", "\n").lstrip("+")

_DIALOGUE_GEN = """You write natural, practical @@NAME@@ dialogues for learners.
Return ONLY one JSON object (no markdown, no extra text):
{
  "title": "short Chinese title",
  "scenario": "one short Chinese sentence describing the situation",
  "lines": [
    {"speaker": "A", "@@CODE@@": "@@NAME@@ line", "zh": "Chinese translation"},
    {"speaker": "B", "@@CODE@@": "@@NAME@@ line", "zh": "Chinese translation"}
  ]
}
{speaker_rules}
Rules:
- Every line's "@@CODE@@" must be natural @@NAME@@ written as @@SCRIPT_HINT@@, not English or Chinese; "zh" is its faithful Chinese translation. Never substitute another language.
- Match the learner's CEFR-equivalent level (@@LEVEL_HINT@@), keep each line short, natural and suitable for the situation and relationship.
- Check @@CHECKS@@.
- Total turns should be close to the requested count. If target words are given, use them naturally where possible without forcing them.
- Output the JSON object only.""".replace("\n+", "\n").lstrip("+")

_DIALOGUE_EVAL = """You are a @@NAME@@ speaking coach evaluating a learner-written @@NAME@@ dialogue.
Return ONLY one valid JSON object (no markdown, no extra text):
{
  "score": 0-100 integer,
  "verdict": "great" | "ok" | "needs_work",
  "overall": "2-3 sentences of overall feedback in Chinese",
  "corrected_lines": ["natural @@NAME@@ version of line 1", "line 2", "..."],
  "issues": [
    {"line": "the original @@NAME@@ line", "issue": "what is wrong in Chinese, quoting the @@NAME@@ form", "fix": "corrected @@NAME@@", "comment": "short Chinese explanation"}
  ],
  "tips": ["2-3 short Chinese improvement tips"]
}
Rules:
- Judge grammar, vocabulary, spelling/orthography, punctuation and accents, naturalness and dialogue logic of the @@NAME@@ text; check @@CHECKS@@.
- Do not invent mistakes; if a line is fine, don't list it in issues. corrected_lines must be natural @@NAME@@ covering every original line in order.
- Write overall, issue explanations, comments and tips in Chinese; keep @@NAME@@ fragments where needed. Do not silently switch the dialogue to English or Chinese, and never replace @@NAME@@ with another language.
- Check register (informal vs polite/formal) against the situation; do not force one register where the other fits.
- Output the JSON object only.""".replace("\n+", "\n").lstrip("+")

_READING = """You are a @@NAME@@ reading material writer for learners.
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{
  "title": "natural @@NAME@@ title",
  "summary_zh": "one short Chinese summary",
  "paragraphs": [
    [ {"@@CODE@@": "One complete @@NAME@@ sentence.", "zh": "对应中文翻译。"}, {"@@CODE@@": "...", "zh": "..."} ],
    [ {"@@CODE@@": "...", "zh": "..."} ]
  ]
}
Rules:
- Write every article sentence in natural @@NAME@@ (@@SCRIPT_HINT@@), not English, not Chinese, not transliteration-only; each "@@CODE@@" must be one complete grammatical sentence ending with appropriate punctuation.
- "zh" is a faithful, natural Chinese translation of that sentence; summary_zh is Chinese. The title is natural @@NAME@@.
- Match the learner's CEFR-equivalent level (@@LEVEL_HINT@@), keep it natural and interesting, and stay on the topic. Check @@CHECKS@@.
- If target words are provided, use as many of them as possible naturally (do not force all).
- Total sentences: short≈5, medium≈8, long≈12. Use 2-4 paragraphs.
- Never output explanations outside the JSON, and never fall back to English.""".replace("\n+", "\n").lstrip("+")

_EXPLAIN = """You are a @@NAME@@ grammar and usage tutor for Chinese learners.
Explain briefly WHY the given @@NAME@@ sentence is written the way it is. This is a compact sentence-note card, not a long essay.
Return ONLY one valid JSON object (no markdown fences, no extra text):
{
  "translation": "natural Chinese translation of the @@NAME@@ sentence",
  "structure": "句子主干/结构拆解，用中文+@@NAME@@片段表示",
  "summary": "one short Chinese sentence summarizing the sentence pattern or key point",
  "points": [
    {
      "id": "p1",
      "title": "简短中文知识点名，如：变位形式 / 搭配 / 句型",
      "kind": "grammar|word_form|pattern|vocab|sentence",
      "detail": "1-2句精炼中文：本句哪个词/结构为什么这样用；词形变化写清 原形 → 本句形式 及触发原因，不写与这句无关的泛泛规则。",
      "quotes": ["exact substring copied verbatim from the @@NAME@@ sentence to highlight"],
      "zh_quotes": ["从给定中文译文逐字复制的对应词组；没有对应就返回 []"],
      "example": "可选：仅确有助于对比时给1个很短的例句，否则空字符串"
    }
  ]
}
Rules:
- Give 3-5 points MAXIMUM, most useful first. Pick only the forms/patterns needed to really understand THIS sentence: inflection/conjugation/agreement/word forms, why this form is used, key chunk/pattern and only non-obvious vocabulary; check @@CHECKS@@. Do not enumerate easy words or repeat one rule as several points.
- Each detail must be 1-2 short sentences (about 50-110 Chinese characters). Give the reason/choice for this sentence, not generic textbook paragraphs. Keep summary one short sentence and structure compact.
- "quotes" MUST be exact contiguous substrings copied verbatim from the @@NAME@@ sentence, preserving @@SCRIPT_HINT@@, case and punctuation. Never translate, transliterate, or describe them. Keep each quote short (<= 80 characters). Do not use the whole sentence as a quote unless the point is the overall sentence pattern.
- One point may need several quotes when the grammar links separated parts: highlight each relevant particle, article, preposition, auxiliary or ending separately.
- "zh_quotes" MUST be exact contiguous substrings copied verbatim from the Chinese translation supplied by the user. Highlight the SAME word/phrase or grammar carrier as "quotes", not the whole translation. For split grammar highlight each counterpart separately. When a Chinese translation is supplied, EVERY point MUST include at least one non-empty zh_quotes: if there is no literal word-for-word equivalent (inflection, agreement, articles, particles), choose the shortest contiguous Chinese phrase that carries the same grammatical role in the translation. Return [] only when no reference translation was supplied.
- Write title, detail, summary, structure, translation and example in Chinese; @@NAME@@ fragments are expected inside structure and examples. Keep it concise and useful; never invent grammar absent from the sentence.
- Return the JSON object only.""".replace("\n+", "\n").lstrip("+")


def _fill(template: str, code: str, name: str, text_key: str) -> str:
    table = {
        "@@NAME@@": name,
        "@@CODE@@": text_key,
        "@@SCRIPT_HINT@@": _SCRIPT_HINTS.get(code, ""),
        "@@LEVEL_HINT@@": _LEVEL_HINTS.get(code, "CEFR level"),
        "@@CHECKS@@": _CHECK_HINTS.get(code, "grammar and vocabulary"),
    }
    out = template
    for key, value in table.items():
        out = out.replace(key, value)
    return out


def build(code: str, name: str, text_key: str) -> dict[str, str]:
    return {
        "scenario": _fill(_SCENARIO, code, name, text_key),
        "chat": _fill(_CHAT, code, name, text_key),
        "dialogue_gen": _fill(_DIALOGUE_GEN, code, name, text_key),
        "dialogue_eval": _fill(_DIALOGUE_EVAL, code, name, text_key),
        "reading": _fill(_READING, code, name, text_key),
        "explain": _fill(_EXPLAIN, code, name, text_key),
    }
