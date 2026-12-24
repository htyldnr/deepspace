# -*- coding: utf-8 -*-
"""阅读稿篇幅修复回归（2026-12-23）：
- 去掉 80 句 / 30 段硬上限，长文可通过校验；
- 模型一次放不下时按 done=false 自动续写，done=true 或缺少 done 即停止；
- 重复内容不会重复累加。
Run: python -m unittest tests.test_ai_reading_length -v
"""
import os
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
os.environ.setdefault("DEEPSPACE_DATA_DIR", str(ROOT.parent / ".tmp" / "test_reading_length_data"))

from app.modules.ai import workbench_service as wb
from app.modules.learning import course_catalog


def _sentence(i):
    return {
        "text": f"Sentence number {i} talks about the morning walk today.",
        "zh": f"第 {i} 句在讲今天早晨的散步。",
        "vocab": [],
        "grammar": "一般现在时。",
    }


def _chunk(title, sents, done="__omit__"):
    data = {
        "title": title,
        "title_zh": "长故事",
        "summary_zh": "一句导语。",
        "level": "A2",
        "paragraphs": [],
        "suggested_questions": ["你还记得主人公去了哪里吗？"],
    }
    if done != "__omit__":
        data["done"] = done
    for i in range(0, len(sents), 3):
        data["paragraphs"].append({"sentences": [_sentence(n) for n in sents[i:i + 3]]})
    return data


def _sent_texts(data):
    return [s["text"] for p in data["paragraphs"] for s in p["sentences"]]


class ReadingLengthTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.course = course_catalog.find_course("en", "en-cefr-a2") or course_catalog.default_course("en")
        assert cls.course, "课程目录缺少英语 A2 课程"

    def _run(self, responder, request="写一篇有趣的短故事"):
        calls = []

        def fake(lang, system, user, fields, **kw):
            calls.append({"lang": lang, "system": system, "user": user, "kw": kw})
            return responder(len(calls), calls)

        with mock.patch.object(wb.lang_guard, "complete_json_checked", side_effect=fake):
            data = wb._generate_reading(
                lang="en", course=self.course, request=request, existing=None
            )
        return data, calls

    def test_prompt_follows_user_length_and_has_done(self):
        system, user = wb._reading_prompt("en", self.course, "写两千英文单词的故事", None, "")
        self.assertNotIn("总句数不超过 80", system)
        self.assertNotIn("超过上限", system)
        self.assertIn("绝不能自行压缩", system)
        self.assertIn('"done"', system)
        self.assertIn("写两千英文单词的故事", user)
        self.assertNotIn("总句数不超过 80", wb.PLANNER_SYSTEM)
        self.assertIn("两千个英文单词", wb.PLANNER_SYSTEM)

    def test_normalize_accepts_over_old_caps(self):
        data = _chunk("Long Story", list(range(1, 96)), done=True)
        res = wb._normalize_reading(data, "en", self.course)
        self.assertEqual(len(res["paragraphs"]), 32)
        self.assertEqual(sum(len(p["sentences"]) for p in res["paragraphs"]), 95)

    def test_continues_until_done(self):
        def responder(n, calls):
            if n == 1:
                return _chunk("A Long Journey", list(range(1, 7)), done=False)
            return _chunk("A Long Journey", list(range(7, 10)), done=True)

        data, calls = self._run(responder)
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0]["kw"]["max_tokens"], wb.READING_ROUND_MAX_TOKENS)
        self.assertEqual(calls[0]["kw"]["timeout"], wb.READING_ROUND_TIMEOUT)
        self.assertEqual(calls[0]["kw"]["attempts"], 1)
        self.assertEqual(calls[0]["kw"]["max_tokens"], 8000)
        self.assertEqual(data["title"], "A Long Journey")
        self.assertEqual(len(_sent_texts(data)), 9)
        self.assertEqual(len(data["paragraphs"]), 3)
        self.assertIn("Sentence number 6", calls[1]["user"])
        self.assertIn("已经写了", calls[1]["user"])
        self.assertIn("done", calls[1]["system"])

    def test_missing_done_stops(self):
        data, calls = self._run(lambda n, calls: _chunk("Short Story", list(range(1, 4))))
        self.assertEqual(len(calls), 1)
        self.assertEqual(len(_sent_texts(data)), 3)

    def test_target_words_parsing(self):
        self.assertEqual(wb._reading_target_words("写一篇两千个英文单词的故事", "en"), 2000)
        self.assertEqual(wb._reading_target_words("2000 words about a girl", "en"), 2000)
        self.assertEqual(wb._reading_target_words("about 2,000 English words", "en"), 2000)
        self.assertEqual(wb._reading_target_words("写 1,500 字的文章", "zh"), 1500)
        self.assertEqual(wb._reading_target_words("写一篇 200 字的短文", "zh"), 200)
        self.assertIsNone(wb._reading_target_words("写一个有趣的故事", "en"))
        self.assertIsNone(wb._reading_target_words("写一篇小短文", "zh"))

    def test_target_length_forces_continuation(self):
        # 即使模型第一轮自己说 done=true，只要离用户明确要求的 2000 个英文单词还差很远，后端也会继续催它补写
        def responder(n, calls):
            if n == 1:
                return _chunk("Long Tale", list(range(1, 151)), done=True)
            return _chunk("Long Tale", list(range(151, 211)), done=True)

        data, calls = self._run(responder, request="写一篇两千个英文单词的故事")
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(_sent_texts(data)), 210)
        self.assertIn("篇幅目标", calls[1]["user"])
        self.assertIn("2000", calls[1]["user"])

    def test_duplicate_chunk_stops(self):
        def responder(n, calls):
            return _chunk("X", [1, 2], done=False)

        data, calls = self._run(responder)
        self.assertEqual(len(calls), 2)
        self.assertEqual(_sent_texts(data), [_sentence(1)["text"], _sentence(2)["text"]])
        self.assertEqual(len(data["paragraphs"]), 1)

    def test_partial_overlap_keeps_only_new_sentences(self):
        def responder(n, calls):
            if n == 1:
                return _chunk("X", [1, 2], done=False)
            return _chunk("X", [1, 2, 3], done=True)

        data, calls = self._run(responder)
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(_sent_texts(data)), 3)
        self.assertEqual(_sent_texts(data)[-1], _sentence(3)["text"])

    def test_bad_request_falls_back_to_4096_tokens(self):
        def responder(n, calls):
            if n == 1:
                raise wb.llm.LLMError("bad request", code="bad_request", status_code=400)
            return _chunk("Small Story", [1, 2, 3], done=True)

        data, calls = self._run(responder)
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0]["kw"]["max_tokens"], 8000)
        self.assertEqual(calls[1]["kw"]["max_tokens"], 4096)
        self.assertEqual(len(_sent_texts(data)), 3)


if __name__ == "__main__":
    unittest.main()
