# -*- coding: utf-8 -*-
"""AI 模块语言适配：界面无关的语言参数、提示词与输出字段约定。

支持六种学习语种：英语 en、日语 ja、韩语 ko、法语 fr、德语 de、西班牙语 es。
英语/日语保留原有提示词；其余语种由同一套通用模板按语种参数生成，要求模型用该语种
真实输出（不回退英语、不用中文冒充），讲解与反馈用中文。新增语种只需在此登记，
服务层只读取本适配层，不散落 ``if lang == 'ja'`` 业务分支。
"""
from __future__ import annotations

from typing import Any


_PROFILES: dict[str, dict[str, Any]] = {
    "en": {
        "code": "en",
        "name": "English",
        "zh_name": "英语",
        "text_key": "en",
        "speech_lang": "en-US",
        "study_words": True,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用英语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用英语表达", "尽量用完整句子"],
        "free_opening": {
            "en": "Hi! I'm your English partner. What would you like to talk about today?",
            "zh": "嗨！我是你的英语搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "en": "Hello! Let's start our conversation. What would you like to say first?",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "I see. Could you tell me a bit more?",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "en": "Let's practice this dialogue! You are {role}. Please say your first line when you're ready.",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常英语对话",
        "reading_default_topic": "日常英语",
        "roleplay_topic_default": "日常交流",
        "casual_chat_fallback": "casual English chat",
        "natural_use_fallback": "use English naturally",
    },
    "ja": {
        "code": "ja",
        "name": "Japanese",
        "zh_name": "日语",
        "text_key": "ja",
        "speech_lang": "ja-JP",
        "study_words": False,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用日语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用日语表达", "尽量用完整句子"],
        "free_opening": {
            "ja": "こんにちは！日本語の練習パートナーです。今日はどんなことを話したいですか？",
            "zh": "你好！我是你的日语练习搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "ja": "こんにちは！会話を始めましょう。まず何と言いたいですか？",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "なるほど。もう少し詳しく話してもらえますか？",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "ja": "この会話を練習しましょう。あなたは {role} です。準備ができたら最初のセリフを言ってください。",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常日语对话",
        "reading_default_topic": "日常生活",
        "roleplay_topic_default": "日常交流",
        "casual_chat_fallback": "casual Japanese chat",
        "natural_use_fallback": "use Japanese naturally",
    },
    "ko": {
        "code": "ko",
        "name": "Korean",
        "zh_name": "韩语",
        "text_key": "ko",
        "speech_lang": "ko-KR",
        "study_words": False,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用韩语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用韩语表达", "尽量用完整句子"],
        "free_opening": {
            "ko": "안녕하세요! 저는 한국어 연습 파트너입니다. 오늘은 어떤 이야기를 나누고 싶으세요?",
            "zh": "你好！我是你的韩语练习搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "ko": "안녕하세요! 대화를 시작해 봅시다. 먼저 무슨 말을 하고 싶으세요?",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "그렇군요. 조금 더 자세히 이야기해 주시겠어요?",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "ko": "이 대화를 연습해 봅시다! 당신은 {role} 역할입니다. 준비가 되면 첫 대사를 말해 주세요.",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常韩语对话",
        "reading_default_topic": "일상생활",
        "roleplay_topic_default": "일상 대화",
        "casual_chat_fallback": "casual Korean chat",
        "natural_use_fallback": "use Korean naturally",
    },
    "fr": {
        "code": "fr",
        "name": "French",
        "zh_name": "法语",
        "text_key": "fr",
        "speech_lang": "fr-FR",
        "study_words": False,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用法语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用法语表达", "尽量用完整句子"],
        "free_opening": {
            "fr": "Bonjour ! Je suis votre partenaire de français. De quoi voulez-vous parler aujourd'hui ?",
            "zh": "你好！我是你的法语练习搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "fr": "Bonjour ! Commençons la conversation. Que voulez-vous dire en premier ?",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "Je vois. Pouvez-vous m'en dire un peu plus ?",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "fr": "Préparons ce dialogue ! Vous jouez {role}. Quand vous êtes prêt, dites votre première réplique.",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常法语对话",
        "reading_default_topic": "Vie quotidienne",
        "roleplay_topic_default": "Conversation quotidienne",
        "casual_chat_fallback": "casual French chat",
        "natural_use_fallback": "use French naturally",
    },
    "de": {
        "code": "de",
        "name": "German",
        "zh_name": "德语",
        "text_key": "de",
        "speech_lang": "de-DE",
        "study_words": False,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用德语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用德语表达", "尽量用完整句子"],
        "free_opening": {
            "de": "Hallo! Ich bin dein Deutschpartner. Worüber möchtest du heute sprechen?",
            "zh": "你好！我是你的德语练习搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "de": "Hallo! Beginnen wir das Gespräch. Was möchtest du zuerst sagen?",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "Ich verstehe. Kannst du mir ein bisschen mehr erzählen?",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "de": "Üben wir diesen Dialog! Du spielst {role}. Sag deinen ersten Satz, wenn du bereit bist.",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常德语对话",
        "reading_default_topic": "Alltag",
        "roleplay_topic_default": "Alltagsgespräch",
        "casual_chat_fallback": "casual German chat",
        "natural_use_fallback": "use German naturally",
    },
    "es": {
        "code": "es",
        "name": "Spanish",
        "zh_name": "西班牙语",
        "text_key": "es",
        "speech_lang": "es-ES",
        "study_words": False,
        "free_title": "自由对话",
        "free_scenario": "自由聊天：用西班牙语聊任何你想聊的话题，每句都会被点评。",
        "free_goals": ["自然地用西班牙语表达", "尽量用完整句子"],
        "free_opening": {
            "es": "¡Hola! Soy tu compañero de español. ¿De qué te gustaría hablar hoy?",
            "zh": "你好！我是你的西班牙语练习搭档。今天想聊点什么？",
        },
        "opening_fallback": {
            "es": "¡Hola! Empecemos la conversación. ¿Qué te gustaría decir primero?",
            "zh": "你好！我们开始对话吧，你想先说什么？",
        },
        "reply_fallback": "Ya veo. ¿Puedes contarme un poco más?",
        "scenario_title_fallback": "情景对话",
        "script_user_turn": {
            "es": "¡Practiquemos este diálogo! Tú eres {role}. Cuando estés listo, di tu primera frase.",
            "zh": "我们来练习这段对话。你扮演 {role}，准备好后请说你的第一句。",
        },
        "dialogue_default_topic": "日常西班牙语对话",
        "reading_default_topic": "La vida cotidiana",
        "roleplay_topic_default": "Conversación cotidiana",
        "casual_chat_fallback": "casual Spanish chat",
        "natural_use_fallback": "use Spanish naturally",
    },
}

SUPPORTED = ("en", "ja", "ko", "fr", "de", "es")


def normalize(value: Any) -> str:
    raw = str(value or "").strip().lower()
    if not raw:
        raise ValueError("无法确定当前学习语种（学习档案未设置 learning_language），已停止本次 AI 调用，不会回退到英语或日语。")
    for code in SUPPORTED:
        if raw == code or raw.startswith(code + "-") or raw.startswith(code + "_"):
            return code
    raise ValueError("AI 目前仅支持英语、日语、韩语、法语、德语、西班牙语；该语种暂不支持，不会回退到英语。")


def profile(lang: Any) -> dict[str, Any]:
    return _PROFILES[normalize(lang)]


def text_of(item: Any, key: str) -> str:
    """从 dict / 对象中读取当前语言的正文字段，不跨语言回退。"""
    if isinstance(item, dict):
        value = item.get(key)
    else:
        value = getattr(item, key, "")
    return str(value or "").strip()


_SCENARIO_EN = """You are an English speaking tutor. Create one short roleplay scenario for an English learner.
Return ONLY one JSON object (no markdown, no extra text) with double quotes:
{
  "title": "short Chinese title",
  "scenario": "1-2 sentences in Chinese describing the scene and the learner's role",
  "goals": ["2-3 short Chinese learning goals"],
  "opening": {"en": "one natural English opening line by the assistant in role", "zh": "Chinese translation"}
}
Keep the English opening appropriate for the learner's CEFR level. Stay friendly and practical."""

_SCENARIO_JA = """You are a Japanese speaking tutor. Create one short roleplay scenario for a Japanese learner.
Return ONLY one JSON object (no markdown, no extra text) with double quotes:
{
  "title": "short Chinese title",
  "scenario": "1-2 sentences in Chinese describing the scene and the learner's role",
  "goals": ["2-3 short Chinese learning goals"],
  "opening": {"ja": "one natural Japanese opening line by the assistant in role", "zh": "Chinese translation"}
}
Rules:
- The opening line MUST be natural Japanese written in kanji/kana (not English, not Chinese, not romaji-only), matching the learner's CEFR-equivalent level.
- Keep it friendly and practical for a real Japanese conversation. Write title, scenario and goals in Chinese."""

_CHAT_EN = """You are an encouraging English speaking coach inside a learning app.
Evaluate the learner's latest English message and then continue the conversation.
Learner CEFR level: {level}. Mode: {mode}. Scenario: {scenario}
Learning goals: {goals}
{script_instructions}
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{{
  "reply": "your natural English reply / next roleplay line, 1-3 sentences",
  "evaluation": {{
    "score": 0-100 integer (accuracy + naturalness + task fit),
    "verdict": "great" | "ok" | "needs_work",
    "corrected": "a corrected or more natural English version of the learner's message; empty string if already perfect",
    "feedback": "brief helpful feedback in Chinese, 1-2 sentences",
    "issues": [{{"type": "grammar|vocabulary|spelling|naturalness", "detail": "what is wrong", "fix": "how to fix"}}],
    "tip": "one short Chinese tip"
  }}
}}
Rules:
- Judge the learner's message itself; never invent mistakes. If perfect, give high score, empty corrected, empty issues.
- If the learner writes Chinese instead of English, gently ask them to try in English and score low.
- Stay in the scenario; do not break character in reply. Keep English suitable for the learner's level.
- Always output the JSON object only."""

_CHAT_JA = """You are an encouraging Japanese speaking coach inside a learning app.
Evaluate the learner's latest Japanese message and then continue the conversation in Japanese.
Learner CEFR-equivalent level: {level}. Mode: {mode}. Scenario: {scenario}
Learning goals: {goals}
{script_instructions}
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{{
  "reply": "your natural Japanese reply / next roleplay line, 1-3 sentences",
  "evaluation": {{
    "score": 0-100 integer (accuracy + naturalness + task fit),
    "verdict": "great" | "ok" | "needs_work",
    "corrected": "a corrected or more natural Japanese version of the learner's message; empty string if already perfect",
    "feedback": "brief helpful feedback in Chinese, 1-2 sentences",
    "issues": [{{"type": "grammar|particle|conjugation|vocabulary|kanji|politeness|naturalness", "detail": "what is wrong (Chinese, with the Japanese form)", "fix": "how to fix (Japanese form + short Chinese note)"}}],
    "tip": "one short Chinese tip"
  }}
}}
Rules:
- Write reply and corrected in natural Japanese using kanji/kana appropriate for the learner; write feedback, tip and issue details in Chinese. Never reply in English or Chinese.
- Judge the learner's Japanese message itself; never invent mistakes. If it is already natural and appropriate for the scene, give a high score, an empty corrected and empty issues. Minor stylistic alternatives are not errors.
- Check particles, verb/adjective conjugation, tense, politeness level, transitivity and word choice. Respect the relationship and register of the scenario (casual vs polite). Do not force です/ます in casual scenes.
- If the learner writes only Chinese or English instead of Japanese, gently ask them to try in Japanese and score low. If they write only romaji, ask them to try kana/kanji; do not treat romaji-only as correct Japanese.
- Stay in the scenario; do not break character in reply. Keep Japanese suitable for the learner's level and output the JSON object only."""

_DIALOGUE_GEN_EN = """You write natural, practical English dialogues for learners.
Return ONLY one JSON object (no markdown, no extra text):
{
  "title": "short Chinese title",
  "scenario": "one short Chinese sentence describing the situation",
  "lines": [
    {"speaker": "A", "en": "English line", "zh": "Chinese translation"},
    {"speaker": "B", "en": "English line", "zh": "Chinese translation"}
  ]
}
{speaker_rules}
Keep each English line short and natural, match the learner's CEFR level, and total turns close to the requested count."""

_DIALOGUE_GEN_JA = """You write natural, practical Japanese dialogues for learners.
Return ONLY one JSON object (no markdown, no extra text):
{
  "title": "short Chinese title",
  "scenario": "one short Chinese sentence describing the situation",
  "lines": [
    {"speaker": "A", "ja": "日本語のセリフ", "zh": "中文翻译"},
    {"speaker": "B", "ja": "日本語のセリフ", "zh": "中文翻译"}
  ]
}
{speaker_rules}
Rules:
- Every line's "ja" must be natural Japanese in kanji/kana, not English or Chinese; "zh" is its faithful Chinese translation.
- Match the learner's CEFR-equivalent level, keep each line short, natural and suitable for the situation and relationship (appropriate plain/polite style).
- Total turns should be close to the requested count. If target words are given, use them naturally where possible without forcing them.
- Output the JSON object only."""

_DIALOGUE_EVAL_EN = """You are an English speaking coach evaluating a learner-written dialogue.
Return ONLY one valid JSON object (no markdown, no extra text):
{
  "score": 0-100 integer,
  "verdict": "great" | "ok" | "needs_work",
  "overall": "2-3 sentences of overall feedback in Chinese",
  "corrected_lines": ["corrected/natural version of line 1", "line 2", "..."],
  "issues": [
    {"line": "the original English line", "issue": "what is wrong in Chinese", "fix": "corrected English", "comment": "short Chinese explanation"}
  ],
  "tips": ["2-3 short Chinese improvement tips"]
}
Rules: judge grammar, vocabulary, spelling, naturalness and dialogue logic; do not invent mistakes; if a line is fine, don't list it in issues; corrected_lines should cover every original line in order; keep feedback encouraging and specific."""

_DIALOGUE_EVAL_JA = """You are a Japanese speaking coach evaluating a learner-written Japanese dialogue.
Return ONLY one valid JSON object (no markdown, no extra text):
{
  "score": 0-100 integer,
  "verdict": "great" | "ok" | "needs_work",
  "overall": "2-3 sentences of overall feedback in Chinese",
  "corrected_lines": ["natural Japanese version of line 1", "line 2", "..."],
  "issues": [
    {"line": "the original Japanese line", "issue": "what is wrong in Chinese, with the Japanese form", "fix": "corrected Japanese", "comment": "short Chinese explanation"}
  ],
  "tips": ["2-3 short Chinese improvement tips"]
}
Rules:
- Judge grammar, particles, conjugation, vocabulary, kanji/kana usage, politeness/register, naturalness and dialogue logic of the Japanese text.
- Do not invent mistakes; if a line is fine, don't list it in issues. corrected_lines must be natural Japanese covering every original line in order.
- Write overall, issue explanations, comments and tips in Chinese; keep Japanese fragments where needed. Do not silently switch the dialogue to English or Chinese.
- Output the JSON object only."""

_READING_EN = """You are an English reading material writer for learners.
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{
  "title": "English title",
  "summary_zh": "one short Chinese summary",
  "paragraphs": [
    [ {"en": "One English sentence.", "zh": "对应中文翻译。"}, {"en": "...", "zh": "..."} ],
    [ {"en": "...", "zh": "..."} ]
  ]
}
Rules:
- Each paragraph is an array of sentence objects; each English sentence must be a complete, grammatical sentence.
- Match the learner's CEFR level, keep language natural and interesting, and stay on the topic.
- If target words are provided, use as many of them as possible naturally (do not force all).
- Total sentences: short≈5, medium≈8, long≈12. Use 2-4 paragraphs.
- Never output explanations outside the JSON."""

_READING_JA = """You are a Japanese reading material writer for learners.
Return ONLY one valid JSON object (no markdown fences, no extra text) with double quotes:
{
  "title": "natural Japanese title",
  "summary_zh": "one short Chinese summary",
  "paragraphs": [
    [ {"ja": "一つの完全な日本語の文。", "zh": "对应中文翻译。"}, {"ja": "...", "zh": "..."} ],
    [ {"ja": "...", "zh": "..."} ]
  ]
}
Rules:
- Write every article sentence in natural Japanese using kanji/kana (not English, not Chinese, not romaji-only); each "ja" must be one complete grammatical sentence ending with appropriate punctuation.
- "zh" is a faithful, natural Chinese translation of that sentence; summary_zh and any meta wording are Chinese. The title is natural Japanese.
- Match the learner's CEFR-equivalent level (A1: very short simple sentences with basic particles and polite forms; higher levels may use richer patterns), keep it natural and interesting, and stay on the topic.
- If target words are provided, use as many of them as possible naturally (do not force all).
- Total sentences: short≈5, medium≈8, long≈12. Use 2-4 paragraphs.
- Never output explanations outside the JSON."""

_EXPLAIN_EN = """You are an English grammar and usage tutor for Chinese learners.
Explain briefly WHY the given English sentence is written the way it is. This is a compact sentence-note card, not a long essay.
Return ONLY one valid JSON object (no markdown fences, no extra text):
{
  "translation": "natural Chinese translation of the English sentence",
  "structure": "紧凑的主干/修饰成分，用中文+英文片段表示，如：时间状语 On Saturday morning + 主语 my family and I + 谓语 went + 地点 to a small park",
  "summary": "一句话说清本句最关键的用词/语序理由",
  "points": [
    {
      "id": "p1",
      "title": "简短中文知识点名，如：一般过去时 went / 并列主语 my family and I / 固定搭配 go to",
      "kind": "grammar|word_form|pattern|vocab|sentence",
      "detail": "1-2句精炼中文：本句哪个词/结构为什么这样用。词形变化要写清 原形 → 本句形式 及触发原因；不写与这句无关的泛泛规则。",
      "quotes": ["exact substring copied verbatim from the English sentence to highlight"],
      "zh_quotes": ["从给定中文译文逐字复制的对应词组；没有对应就返回 []"],
      "example": "可选：仅确有助于对比时给1个很短的例句，否则空字符串"
    }
  ]
}
Rules:
- Give 3-5 points MAXIMUM, most useful first. Pick the forms/patterns needed to really understand THIS sentence: inflection/tense/agreement, why that word form is used, chunk/collocation/pattern, and only non-obvious vocabulary. Do not enumerate easy words or repeat one rule as several points.
- Each detail must be 1-2 short sentences (about 50-110 Chinese characters). Give the reason/choice for this sentence, not generic textbook paragraphs. Keep summary one short sentence and structure compact.
- "quotes" MUST be exact contiguous substrings copied verbatim from the English sentence, preserving case and punctuation. Never translate or describe them.
- One point may need several quotes when the grammar links separated words: for example, for 就近原则 in "Neither he nor I am going.", quotes should be ["Neither he nor I", "am"] (highlight the correlative phrase AND the verb it controls).
- For a word-form point, highlight the inflected word (e.g. "went") and explain the base form (go → went).
- Keep each quote short (<= 80 characters). Do not use the whole sentence as a quote unless the point is the overall sentence pattern.
- "zh_quotes" MUST be exact contiguous substrings copied verbatim from the Chinese translation supplied by the user. Highlight the SAME word/phrase or grammar carrier as "quotes", not the whole translation. For split grammar highlight each counterpart. When a Chinese translation is supplied, EVERY point MUST include at least one non-empty zh_quotes: if there is no literal word-for-word equivalent (e.g. tense, agreement, articles), choose the shortest contiguous Chinese phrase that carries the same grammatical role in the translation. Return [] only when no reference translation was supplied.
- Write title, detail, summary, structure, translation and example in Chinese (English fragments are fine inside structure and examples). Keep it concise and useful; never invent grammar absent from the sentence.
- Return the JSON object only."""

_EXPLAIN_JA = """You are a Japanese grammar and usage tutor for Chinese learners.
Explain briefly WHY the given Japanese sentence is written the way it is. This is a compact sentence-note card, not a long essay.
Return ONLY one valid JSON object (no markdown fences, no extra text):
{
  "translation": "natural Chinese translation of the Japanese sentence",
  "structure": "紧凑的主干/修饰成分，用中文+日语片段表示，如：主语 わたし + 时间状语 毎朝 + 宾语 パン + 助词 を + 谓语 食べます",
  "summary": "一句话说清本句最关键的助词、活用或用词理由",
  "points": [
    {
      "id": "p1",
      "title": "简短中文知识点名，如：助词 を / ます形的敬体现时 / 動詞て形",
      "kind": "grammar|word_form|pattern|vocab|sentence",
      "detail": "1-2句精炼中文：本句哪个词/助词/活用为什么这样用。写清 原形/辞书形 → 本句活用 及触发原因；不写与这句无关的泛泛规则。",
      "quotes": ["exact substring copied verbatim from the Japanese sentence to highlight"],
      "zh_quotes": ["从给定中文译文逐字复制的对应词组；没有对应就返回 []"],
      "example": "可选：仅确有助于对比时给1个很短的例句，否则空字符串"
    }
  ]
}
Rules:
- Give 3-5 points MAXIMUM, most useful first. Choose the particles/conjugations/patterns that actually explain THIS sentence: why this particle or ending, dictionary form → conjugated form used here and why, key chunk/pattern, and only non-obvious vocabulary. Do not enumerate every particle or simple word; do not split one rule into redundant points.
- Each detail must be 1-2 short sentences (about 50-110 Chinese characters). Give the reason/choice for this sentence, not generic textbook paragraphs. Keep summary one short sentence and structure compact.
- "quotes" MUST be exact contiguous substrings copied verbatim from the Japanese sentence, preserving kanji/kana and punctuation. Never translate, convert script, or describe them. Keep each quote short (<= 80 characters). Do not use the whole sentence as a quote unless the point is the overall sentence pattern.
- One point may need several quotes when the grammar links separated parts: highlight each relevant particle, ending, or phrase separately.
- For a word-form point, highlight the inflected word and explain dictionary form → form used here and why (e.g. 食べる → 食べます; 行く → 行きました).
- "zh_quotes" MUST be exact contiguous substrings copied verbatim from the Chinese translation supplied by the user. Highlight the SAME word/phrase or grammar carrier as "quotes", not the whole translation. For split grammar highlight each counterpart separately. When a Chinese translation is supplied, EVERY point MUST include at least one non-empty zh_quotes: if there is no literal word-for-word equivalent (particles, conjugation, tense), choose the shortest contiguous Chinese phrase that carries the same grammatical role in the translation. Return [] only when no reference translation was supplied.
- Write title, detail, summary, structure, translation and example in Chinese; Japanese fragments are expected inside structure and examples. Keep it concise and useful; never invent grammar absent from the sentence.
- Return the JSON object only."""

from app.modules.ai import languages_more as _more  # noqa: E402

_SCENARIO = {"en": _SCENARIO_EN, "ja": _SCENARIO_JA}
_CHAT = {"en": _CHAT_EN, "ja": _CHAT_JA}
_DIALOGUE_GEN = {"en": _DIALOGUE_GEN_EN, "ja": _DIALOGUE_GEN_JA}
_DIALOGUE_EVAL = {"en": _DIALOGUE_EVAL_EN, "ja": _DIALOGUE_EVAL_JA}
_READING = {"en": _READING_EN, "ja": _READING_JA}
_EXPLAIN = {"en": _EXPLAIN_EN, "ja": _EXPLAIN_JA}
for _code in ("ko", "fr", "de", "es"):
    _built = _more.build(_code, _PROFILES[_code]["name"], _PROFILES[_code]["text_key"])
    _SCENARIO[_code] = _built["scenario"]
    _CHAT[_code] = _built["chat"]
    _DIALOGUE_GEN[_code] = _built["dialogue_gen"]
    _DIALOGUE_EVAL[_code] = _built["dialogue_eval"]
    _READING[_code] = _built["reading"]
    _EXPLAIN[_code] = _built["explain"]


def scenario_system(lang: Any) -> str:
    return _SCENARIO[normalize(lang)]


def chat_system(lang: Any, **values: Any) -> str:
    code = normalize(lang)
    return _CHAT[code].format(**values)


def dialogue_gen_system(lang: Any, speaker_rules: str) -> str:
    return _DIALOGUE_GEN[normalize(lang)].replace("{speaker_rules}", speaker_rules)


def dialogue_eval_system(lang: Any) -> str:
    return _DIALOGUE_EVAL[normalize(lang)]


def reading_system(lang: Any) -> str:
    return _READING[normalize(lang)]


def explain_system(lang: Any) -> str:
    return _EXPLAIN[normalize(lang)]


def chat_user_prompt(lang: Any, transcript: str, text: str) -> str:
    code = normalize(lang)
    if code == "ja":
        return (
            "これまでの会話:\n"
            f"{transcript}\n\n"
            "採点する学習者の最新の日本語メッセージ:\n"
            f"「{text}」\n\n"
            "JSONのみで返してください。"
        )
    if code == "en":
        return (
            "Conversation so far:\n"
            f"{transcript}\n\n"
            f"Latest learner message to evaluate:\n\"{text}\"\n\n"
            "Return the JSON object now."
        )
    name = _PROFILES[code]["name"]
    return (
        "Conversation so far:\n"
        f"{transcript}\n\n"
        f"Latest learner message to evaluate (written in {name}; evaluate it as {name}, never as English):\n\"{text}\"\n\n"
        f"Write reply and corrected in natural {name}. Return the JSON object now."
    )


def explain_user_prompt(lang: Any, level: str, sentence: str, context: str) -> str:
    code = normalize(lang)
    zh = str(context or "").strip()
    zh_block = (
        "\nReference Chinese translation (the learner is reading this text; "
        "copy zh_quotes verbatim from it for the matching word/phrases):\n" + zh
        if zh else "\nNo reference Chinese translation was supplied; return zh_quotes as []."
    )
    if code == "ja":
        return (
            f"Learner CEFR-equivalent level: {level}\n"
            f"Japanese sentence to explain:\n{sentence}{zh_block}\n\n"
            "この一文を理解するために本当に必要な助詞・活用・時制・敬語・語彙・文型だけを、中国語で簡潔に3〜5点説明してください。"
            "各 detail は1〜2文で、なぜこの形・語順・助詞なのかを説明してください。"
            "quotes は元の日本語の文から、zh_quotes は参考中国語訳から、それぞれ一字一句そのままコピーした対応部分だけを入れてください。"
            "JSONのみで返してください。"
        )
    if code == "en":
        return (
            f"Learner CEFR level: {level}\n"
            f"English sentence to explain:\n{sentence}{zh_block}\n\n"
            "Explain briefly the 3-5 things a Chinese learner really needs to understand THIS sentence: grammar, tense, inflections/word forms, why the form is used, collocations/patterns and only non-obvious words. "
            "Each detail is 1-2 sentences. quotes must be verbatim from the English sentence; zh_quotes must be verbatim corresponding phrases from the reference Chinese translation (or [] if none). "
            "Return the JSON object now."
        )
    name = _PROFILES[code]["name"]
    return (
        f"Learner CEFR-equivalent level: {level}\n"
        f"{name} sentence to explain:\n{sentence}{zh_block}\n\n"
        f"Briefly explain in Chinese the 3-5 most useful grammar forms, inflections/conjugations, patterns and non-obvious words in THIS {name} sentence, and why the author uses them. Each detail is 1-2 sentences. "
        f"\"quotes\" MUST be exact substrings copied verbatim from the {name} sentence; \"zh_quotes\" MUST be exact corresponding substrings from the reference Chinese translation (or [] if none). "
        "Return the JSON object now."
    )
