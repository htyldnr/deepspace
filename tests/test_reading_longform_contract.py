# -*- coding: utf-8 -*-
"""长文阅读生产契约测试（不联网）：
1. 大纲节数不足时回退一次成文；不足目标下限必须自动续写扩写，并按连续段落切成多节。
2. 两次扩写仍不足必须明确失败(code=too_short)，不能静默交付“缩水长文”。
3. 扩写提示必须保留原文段落并给出真实缺额；章节元数据与段落索引一致。
运行：.venv/Scripts/python.exe -m unittest tests.test_reading_longform_contract -v
"""
from __future__ import annotations

import unittest
from unittest.mock import patch

from app.modules.ai import reading_engine
from app.infra import llm


def _para(sentence: str, lang: str = "en", zh: str = "译文。") -> list[dict[str, str]]:
    return [{lang: sentence, "zh": zh}]


class ReadingLongformContractTest(unittest.TestCase):
    def _run(self, replies):
        calls = []

        def fake(lang, system, user, fields, **kwargs):
            calls.append({"lang": lang, "system": system, "user": user, "fields": fields, "kwargs": kwargs})
            reply = replies(len(calls) - 1, system, user)
            return reply

        with patch.object(reading_engine.lang_guard, "complete_json_checked", side_effect=fake):
            result = reading_engine.generate_long(
                lang="en", level="A2", topic="A weekend in the city", genre="culture",
                length="short", words=["museum", "street"], context_block="教材：测试单元上下文",
            )
        return result, calls

    def test_short_outline_falls_back_then_expands_into_paged_article(self):
        def reply(i, system, user):
            if i == 0:
                # 模型只给了一节大纲：不得把 600 词目标拆成“一节超长文”，应回退一次成文链路。
                return {"title": "Draft", "title_zh": "草稿", "summary_zh": "摘要", "sections": [{"heading": "Only", "focus": "single"}]}
            if i == 1:
                return {"title": "A City Weekend", "title_zh": "城市周末", "summary_zh": "完整摘要", "paragraphs": _para("This is the short draft.")}
            # 扩写返回完整长文（标题/摘要可保留，正文至少 600 词下限）。
            body = []
            for p in range(5):
                body.append([{ "en": ("The museum opened its doors early and the quiet street slowly filled with visitors. " * 4).strip(), "zh": "译文%d。" % p } for _ in range(3)])
            return {"title": "A City Weekend", "title_zh": "城市周末", "summary_zh": "完整摘要", "paragraphs": body}

        result, calls = self._run(reply)
        self.assertEqual(len(calls), 3, "一次大纲 + 一次成文 + 一次扩写")
        self.assertEqual(result["meta"]["mode"], "single_pass_fallback")
        self.assertEqual(result["meta"]["length"], "short")
        self.assertEqual(result["meta"]["target_units"], 600)
        self.assertGreaterEqual(result["word_count"], 510)
        self.assertEqual(result["word_count"], result["meta"]["actual_units"])
        self.assertEqual(result["title"], "A City Weekend")
        self.assertEqual(result["summary_zh"], "完整摘要")
        sections = result["meta"]["sections"]
        self.assertEqual(len(sections), 3, "一次成文也应切成多节供分页阅读")
        cursor = 0
        total_units = 0
        total_paras = 0
        for index, sec in enumerate(sections):
            self.assertEqual(sec["start_paragraph"], cursor)
            cursor += sec["paragraph_count"]
            total_paras += sec["paragraph_count"]
            total_units += sec["actual_units"]
            self.assertGreater(sec["paragraph_count"], 0)
            self.assertGreater(sec["target_units"], 0)
        self.assertEqual(total_paras, len(result["paragraphs"]))
        self.assertEqual(cursor, len(result["paragraphs"]))
        self.assertEqual(total_units, result["word_count"])
        self.assertEqual(calls[0]["lang"], "en")
        self.assertIn("reading-material planner", calls[0]["system"])
        self.assertIn("Number of sections required: exactly 3.", calls[0]["system"], "600 词短文目标也至少规划三节")
        # 扩写请求：包含原稿、缺额说明、保持原段落、真实目标词与上下文。
        self.assertIn("This is the short draft.", calls[2]["user"])
        self.assertIn("Keep all existing paragraphs", calls[2]["user"])
        self.assertIn("too short", calls[2]["user"])
        self.assertIn("museum", calls[2]["user"])
        self.assertIn("测试单元上下文", calls[2]["user"])
        self.assertIn("en", calls[2]["system"])

    def test_insufficient_after_two_expansions_raises_too_short(self):
        def reply(i, system, user):
            if i == 0:
                return {"title": "Draft", "sections": []}
            if i == 1:
                return {"title": "Draft", "paragraphs": _para("A very short opening.")}
            # 两次扩写都只增加一点点，仍远低于 600*0.85=510。
            if i == 2:
                return {"title": "Draft", "paragraphs": _para("A very short opening. One more sentence.")}
            return {"title": "Draft", "paragraphs": _para("A very short opening. One more sentence. Still not enough.")}

        with self.assertRaises(llm.LLMError) as ctx:
            self._run(reply)
        self.assertEqual(getattr(ctx.exception, "code", None), "too_short")
        self.assertEqual(ctx.exception.code, "too_short", "错误必须带机器可识别的 too_short")
        # 确保确实尝试了两次扩写而不是一次就放弃。
        # self._run 内部 calls 不可见，用单独计数再验证调用数。
        calls = []

        def fake(lang, system, user, fields, **kwargs):
            calls.append(user)
            if len(calls) == 1:
                return {"title": "Draft", "sections": []}
            if len(calls) == 2:
                return {"title": "Draft", "paragraphs": _para("A very short opening.", lang="fr")}
            return {"title": "Draft", "paragraphs": _para("A very short opening. One more sentence.", lang="fr")}

        with patch.object(reading_engine.lang_guard, "complete_json_checked", side_effect=fake):
            with self.assertRaises(llm.LLMError):
                reading_engine.generate_long(
                    lang="fr", level="A2", topic="Un week-end en ville", genre="culture",
                    length="short", words=[], context_block="",
                )
        self.assertEqual(len(calls), 4, "一次大纲 + 一次成文 + 最多两次扩写")

    def test_expansion_that_gets_shorter_never_replaces_draft(self):
        def reply(i, system, user):
            if i == 0:
                return {"title": "Draft", "sections": []}
            if i == 1:
                return {"title": "Draft", "paragraphs": _para("This original draft has seven meaningful words here.")}
            return {"title": "Draft", "paragraphs": _para("Shorter.")}

        with self.assertRaises(llm.LLMError):
            self._run(reply)

    def test_all_six_target_guides_and_quota_prompts_are_not_hardcoded_english(self):
        names = {"en": "English", "ja": "Japanese", "ko": "Korean", "fr": "French", "de": "German", "es": "Spanish"}
        systems = {}
        for lang, name in names.items():
            calls = []

            def reply(lang, system, user, fields=None, **kwargs):
                calls.append({"system": system, "user": user})
                if len(calls) == 1:
                    return {"title": name + " title", "sections": []}
                if len(calls) == 2:
                    return {"title": name + " title", "paragraphs": [{lang: "Sample sentence.", "zh": "译文。"}]}
                return {}

            with patch.object(reading_engine.lang_guard, "complete_json_checked", side_effect=reply):
                with self.assertRaises(llm.LLMError):
                    reading_engine.generate_long(
                        lang=lang, level="A2", topic="topic", genre="culture",
                        length="short", words=[], context_block="",
                    )
            self.assertIn("Target language: " + name, calls[0]["system"])
            self.assertIn("Target language: " + name, calls[1]["system"])
            self.assertIn("Target language: " + name, calls[2]["system"])
            systems[lang] = calls[0]["system"]
        self.assertEqual(len(set(systems.values())), 6, "六个语种的阅读提示必须各自独立")

    def test_sectioned_reading_keeps_native_body_and_counts_per_language(self):
        """六语种分章成稿：原生语种槽保存、译文单列、篇幅按各语种口径统计。"""
        titles = {
            "en": "A City Museum Morning", "ja": "朝の図書館", "ko": "아침의 도서관",
            "fr": "Une matinée au musée", "de": "Ein Morgen im Museum", "es": "Una mañana en el museo",
        }
        headings = {
            "en": ["The Early Train", "Quiet Rooms", "The Walk Home"],
            "ja": ["朝の電車", "静かな部屋", "帰り道"],
            "ko": ["아침 기차", "조용한 방", "돌아오는 길"],
            "fr": ["Le train du matin", "Les salles calmes", "Le retour"],
            "de": ["Der frühe Zug", "Ruhige Räume", "Der Heimweg"],
            "es": ["El tren temprano", "Las salas tranquilas", "El regreso"],
        }
        units = {
            "en": "The quiet city museum opens its doors early every Sunday morning. ",
            "ja": "朝の図書館で静かに本を読みました。",
            "ko": "우리는 아침마다 도서관에서 함께 책을 읽습니다. ",
            "fr": "Le petit musée ouvre ses portes tôt le dimanche matin. ",
            "de": "Das kleine Museum öffnet jeden Sonntagmorgen früh seine Türen. ",
            "es": "El pequeño museo abre sus puertas temprano cada domingo por la mañana. ",
        }

        def body_for(lang, wanted):
            unit = units[lang]
            per = reading_engine.count_units(lang, unit)
            self.assertGreater(per, 0)
            return (unit * max(1, -(-wanted // per))).strip()

        for lang in ("en", "ja", "ko", "fr", "de", "es"):
            calls = []

            def reply(lang, system, user, fields=None, **kwargs):
                index = len(calls)
                calls.append({"system": system, "user": user})
                if index == 0:
                    return {
                        "title": titles[lang], "title_zh": "中文标题", "summary_zh": "中文摘要。",
                        "sections": [
                            {"heading": h, "focus": "推进情节并补充具体细节"}
                            for h in headings[lang]
                        ],
                    }
                body_a = body_for(lang, 100)
                body_b = body_for(lang, 100)
                self.assertEqual(reading_engine.lang_guard.wrong_reason(lang, body_a), "", lang)
                return {
                    "heading": headings[lang][index - 1],
                    "paragraphs": [
                        [{lang: body_a, "zh": "这是第一段的中文译文。"}],
                        [{lang: body_b, "zh": "这是第二段的中文译文。"}],
                    ],
                }

            with patch.object(reading_engine.lang_guard, "complete_json_checked", side_effect=reply):
                result = reading_engine.generate_long(
                    lang=lang, level="A2", topic=titles[lang], genre="culture",
                    length="short", words=[], context_block="",
                )

            self.assertEqual(len(calls), 4, lang + "：一次大纲 + 三节正文")
            self.assertEqual(result["meta"]["mode"], "sectioned", lang)
            self.assertEqual(result["meta"]["language"], dict(
                en="English", ja="Japanese", ko="Korean", fr="French", de="German", es="Spanish",
            )[lang])
            self.assertEqual(result["title"], titles[lang])
            sections = result["meta"]["sections"]
            self.assertEqual([s["heading"] for s in sections], headings[lang])
            self.assertEqual(len(sections), 3)
            cursor = 0
            counted = 0
            for sec in sections:
                self.assertEqual(sec["start_paragraph"], cursor, lang)
                self.assertGreater(sec["paragraph_count"], 0, lang)
                cursor += sec["paragraph_count"]
                self.assertEqual(sec["target_units"], 200, lang)
                self.assertGreaterEqual(sec["actual_units"], 170, lang + "：单节须达到目标下限的 85%")
                counted += sec["actual_units"]
            self.assertEqual(cursor, len(result["paragraphs"]), lang)
            self.assertEqual(counted, result["word_count"], lang)
            self.assertEqual(result["word_count"], result["meta"]["actual_units"])
            self.assertGreaterEqual(result["word_count"], 600, lang)
            for para in result["paragraphs"]:
                for sent in para:
                    self.assertEqual(set(sent.keys()), {lang, "zh"}, lang + "：正文存原生语种槽，译文单列")
                    self.assertTrue(sent[lang], lang)
                    self.assertTrue(sent["zh"], lang)
            # 中文译文不计入正文篇幅：目标语计数必须恰好等于原生正文的计量结果。
            native = sum(
                reading_engine.count_units(lang, sent[lang])
                for para in result["paragraphs"] for sent in para
            )
            self.assertEqual(result["word_count"], native, lang)


if __name__ == "__main__":
    unittest.main()
