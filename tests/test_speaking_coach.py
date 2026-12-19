# -*- coding: utf-8 -*-
"""口语教练后端回归：自然对话记忆、无逐轮评分、录音证据、结束复盘。

运行：.venv/Scripts/python.exe -m unittest tests.test_speaking_coach -v
使用隔离数据目录与假的模型返回值，不消耗 API Key、不访问网络。
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
TMP = ROOT / ".tmp" / "speaking_qa_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)

from app.core import config, database  # noqa: E402
from app.modules.ai import lang_guard, schemas, service, speaking  # noqa: E402

LANGS = ["en", "ja", "ko", "fr", "de", "es"]
LANG_NAMES = {"en": "English", "ja": "Japanese", "ko": "Korean", "fr": "French", "de": "German", "es": "Spanish"}


class SpeakingCoachTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.con = database.connect()
        database.migrate(cls.con)
        cls.audio_dir = Path(config.SPEAKING_AUDIO_DIR)
        cls.audio_dir.mkdir(parents=True, exist_ok=True)
        cls.calls = []

        def fake_llm(lang, system, user, fields, **kwargs):
            cls.calls.append({"lang": lang, "system": system, "user": user})
            if "helping a learner who is temporarily stuck" in system:
                return {"suggestion": "HINT_" + lang, "zh": "接话建议中文_" + lang, "tip": "语气提示_" + lang}
            if "POST-DIALOGUE" in system:
                # 故意把 evidence/improved 写错，验证报告以真实发言为准。
                return {
                    "summary": "示例复盘：本次你主动表达了偏好。",
                    "overall": 82,
                    "scores": {"task": 85, "grammar": 78, "vocabulary": 80, "interaction": 84},
                    "strengths": [{"title": "主动表达", "turn": 999, "evidence": "MODEL_INVENTED_QUOTE", "detail": "你清楚说出了自己的选择。"}],
                    "priorities": [{"title": "更自然地提问", "turn": 3, "why": "可以补全疑问结构。", "improved": "MODEL_IMPROVED_" + lang, "practice": "跟读示范句。"}],
                    "turn_feedback": [{"turn": 1, "improved": "MODEL_IMPROVED_ONE_" + lang, "comment": "表达完整。"}],
                    "drills": [{"instruction": "跟读示范句", "target": "MODEL_DRILL_" + lang}],
                    "next_goal": "下次尝试多问一个问题。",
                    "phoneme_scores": {"wrong": -1},
                }
            return {"reply": "OK_" + lang, "memory_note": "喜欢示例饮品", "evaluation": {"score": 1}}

        cls.patcher = patch.object(lang_guard, "complete_json_checked", side_effect=fake_llm)
        cls.patcher.start()

    @classmethod
    def tearDownClass(cls):
        cls.patcher.stop()
        cls.con.close()

    def test_01_full_flow_all_six_languages(self):
        for li, lang in enumerate(LANGS):
            with self.subTest(lang=lang):
                self.speaking_flow(lang, li)

    def speaking_flow(self, lang, li):
        con = self.con
        conv = service.create_conversation(
            con, config.DEFAULT_USER,
            schemas.ConversationCreateIn(lang=lang, mode="free", topic="咖啡馆点单测试", coach_mode="natural"),
        )
        cid = conv["id"]
        self.assertEqual(conv["scenario"]["coach_mode"], "natural")
        self.assertEqual(len(conv["messages"]), 1)
        self.assertTrue(speaking.get_report(con, cid, config.DEFAULT_USER)["report"] == {})

        r1 = service.chat(con, cid, "FIRST_REAL_TURN_" + lang, config.DEFAULT_USER, course_id="")
        self.assertEqual(r1["evaluation"], {})
        self.assertEqual(r1["userMessage"]["evaluation"], {})
        self.assertEqual(r1["assistantMessage"]["evaluation"], {})
        self.assertEqual(r1["assistantMessage"]["content"], "OK_" + lang)
        syscall = self.calls[-1]["system"]
        self.assertIn("NOT an examiner", syscall)
        self.assertIn("Target language: " + LANG_NAMES[lang], syscall)
        self.assertIn("Do not score, grade, correct", syscall)

        # 第一轮无录音（文字输入），第二轮带有效录音证据。
        before = len(self.calls)
        r2 = service.chat(con, cid, "SECOND_REAL_TURN_" + lang, config.DEFAULT_USER, evidence={
            "recording_id": "bad", "duration": 99, "words": [],
        })
        self.assertEqual(r2["evaluation"], {})
        self.assertIn("喜欢示例饮品", self.calls[-1]["system"], "第二轮应带上一轮存入的长期记忆")
        self.assertIn("FIRST_REAL_TURN_" + lang, self.calls[-1]["user"])
        rid = f"{li:02d}" * 10
        (self.audio_dir / f"{rid}.wav").write_bytes(b"RIFFfake-wave-evidence")
        before = len(self.calls)
        r3 = service.chat(con, cid, "THIRD_REAL_TURN_" + lang, config.DEFAULT_USER, evidence={
            "recording_id": rid, "duration": 2.4,
            "words": [{"word": "REAL", "start": 0.1, "end": 0.6, "conf": 0.8}, {"word": "fake", "start": 0, "end": 99, "conf": 9}],
        })
        self.assertGreaterEqual(len(self.calls), before + 1)
        self.assertEqual(r3["evaluation"], {})
        self.assertEqual(len(self.calls), before + 1, "自然模式不得额外调用评分模型")
        row = con.execute("SELECT scenario_json FROM ai_conversations WHERE id=?", (cid,)).fetchone()
        self.assertIn("喜欢示例饮品", json.loads(row["scenario_json"])["memory"])
        ev = con.execute("SELECT * FROM speaking_evidence WHERE conversation_id=?", (cid,)).fetchall()
        self.assertEqual(len(ev), 1)
        self.assertEqual(ev[0]["recording_id"], rid)
        self.assertEqual(len(json.loads(ev[0]["words_json"])), 2)
        stored_user = con.execute("SELECT evaluation_json FROM ai_messages WHERE conversation_id=? AND role='user' ORDER BY id", (cid,)).fetchall()
        self.assertEqual([x["evaluation_json"] for x in stored_user], ["{}", "{}", "{}"])

        rep = service.finish_speaking(con, cid, config.DEFAULT_USER)
        self.assertEqual(rep["lang"], lang)
        self.assertEqual(len(rep["priorities"]), 1)
        self.assertEqual(rep["priorities"][0]["turn"], 3)
        self.assertEqual(rep["priorities"][0]["original"], "THIRD_REAL_TURN_" + lang)
        self.assertNotIn("MODEL_INVENTED_QUOTE", json.dumps(rep, ensure_ascii=False))
        self.assertEqual(rep["strengths"][0]["evidence"], "FIRST_REAL_TURN_" + lang)
        self.assertEqual(rep["strengths"][0]["audio_url"], "")
        self.assertEqual(len(rep["turn_feedback"]), 3)
        self.assertEqual(rep["turn_feedback"][2]["original"], "THIRD_REAL_TURN_" + lang)
        self.assertFalse(rep["pronunciation"]["available"])
        self.assertIsNone(rep["pronunciation"]["score"])
        self.assertEqual(rep["pronunciation"]["label"], "发音评估：未执行")
        self.assertEqual(rep["basis"], "transcript_text_only")
        self.assertEqual(rep["evidence"]["learner_turns"], 3)
        self.assertEqual(rep["evidence"]["recorded_turns"], 1)
        self.assertEqual(rep["evidence"]["total_recorded_seconds"], 2.4)
        self.assertNotIn("phoneme_scores", rep)
        self.assertEqual(rep["priorities"][0]["audio_url"], f"/api/voice/recordings/{rid}.wav")
        saved = service.speaking_report(con, cid, config.DEFAULT_USER)
        self.assertEqual(saved["status"], "finished")
        self.assertEqual(saved["report"]["summary"], rep["summary"])
        self.assertIn("POST-DIALOGUE", self.calls[-1]["system"])
        self.assertIn("THIRD_REAL_TURN_" + lang, self.calls[-1]["user"])

    def test_02_empty_dialogue_and_default_assessment_compat(self):
        legacy = service.create_conversation(
            self.con, config.DEFAULT_USER,
            schemas.ConversationCreateIn(lang="en", mode="free", topic="旧版阈值评定"),
        )
        self.assertEqual(legacy["scenario"]["coach_mode"], "assessment")
        conv = service.create_conversation(
            self.con, config.DEFAULT_USER,
            schemas.ConversationCreateIn(lang="en", mode="free", topic="空对话", coach_mode="natural"),
        )
        self.assertEqual(conv["scenario"]["coach_mode"], "natural")
        with self.assertRaises(ValueError):
            speaking.build_report(self.con, conv["id"], config.DEFAULT_USER)
        # 另一个用户不能读取/结束/删除不属于自己的会话。
        with self.assertRaises(LookupError):
            speaking.build_report(self.con, conv["id"], "somebody-else")
        self.assertEqual(speaking.get_report(self.con, conv["id"], "somebody-else")["report"], {})

    def test_03_final_report_uses_acoustic_reference_only_for_recorded_turns(self):
        con = self.con
        conv = service.create_conversation(
            con, config.DEFAULT_USER,
            schemas.ConversationCreateIn(lang="en", mode="free", topic="发音听辨参考集成", coach_mode="natural"),
        )
        cid = conv["id"]
        service.chat(con, cid, "I would like a coffee.", config.DEFAULT_USER)
        rid = "ab" * 10
        (self.audio_dir / f"{rid}.wav").write_bytes(b"RIFFfake-wave-for-mocked-acoustic-test")
        service.chat(con, cid, "I would like a coffee.", config.DEFAULT_USER, evidence={"recording_id": rid, "duration": 2.1, "words": []})
        fake_reference = {
            "status": "ok", "available": True, "score": 81, "duration": 2.1,
            "expected_count": 10, "heard_count": 10,
            "words": [{"word": "coffee", "reading": "k ɔ f i", "score": 60, "status": "check", "expected_units": 4, "matched_units": 2,
                       "differences": [{"expected": "ɔ", "heard": "ɑ", "issue": "changed"}]}],
            "focus": [{"word": "coffee", "reading": "k ɔ f i", "score": 60, "status": "check", "expected_units": 4, "matched_units": 2,
                       "differences": [{"expected": "ɔ", "heard": "ɑ", "issue": "changed"}]}],
            "expected_preview": "aɪ w ʊ d", "heard_preview": "aɪ w ɑ d", "phones_preview": "",
            "message": "本地发音标记",
        }
        with patch.object(speaking.pron_engine, "evaluate_wav", return_value=dict(fake_reference)) as evaluate:
            rep = service.finish_speaking(con, cid, config.DEFAULT_USER)
        evaluate.assert_called_once()
        self.assertEqual(evaluate.call_args.args[1], "I would like a coffee.", "发音只对照真实转写文本评估")
        self.assertEqual(evaluate.call_args.args[2], "en")
        pron = rep["pronunciation"]
        self.assertTrue(pron["available"])
        self.assertEqual(pron["score"], 81)
        self.assertEqual(pron["evaluated_turns"], 1)
        self.assertEqual(len(pron["turns"]), 1)
        self.assertEqual(pron["turns"][0]["turn"], 2, "只给带录音的那一轮附加发音参考，不给文字轮打分")
        self.assertEqual(pron["turns"][0]["audio_url"], f"/api/voice/recordings/{rid}.wav")
        self.assertTrue(rep["basis"].startswith("transcript_and_pronunciation_reference"))
        self.assertIn("参考", rep["basis_label"])
        # 文字轮仍保留，只是不获得声学分数；结束复盘模型也拿不到声学分。
        self.assertEqual(len(rep["turn_feedback"]), 2, "文字轮和录音轮都进入表达复盘")
        self.assertNotIn("pronunciation", rep["turn_feedback"][0])
        self.assertNotIn("本地发音标记", self.calls[-1]["user"])
        self.assertNotIn("本地发音标记", self.calls[-1]["system"])
        # 证据驱动的跟读练习：原音、目标词、模型听辨差异；不会覆盖模型自己的练习。
        retry = [d for d in rep["drills"] if d.get("source") == "pronunciation_reference"]
        self.assertEqual(len(retry), 1)
        self.assertEqual(retry[0]["target"], "coffee")
        self.assertIn("第 2 轮", retry[0]["instruction"])
        self.assertIn("/ɔ/→/ɑ/", retry[0]["instruction"])
        self.assertTrue(any(d.get("target") == "MODEL_DRILL_en" for d in rep["drills"]))

    def test_04_multilingual_hints_follow_target_language_and_never_pollute_dialogue(self):
        self.assertEqual(len(speaking._LANG_FOCUS), 6)
        self.assertEqual(len(set(speaking._LANG_FOCUS.values())), 6, "六语种应有各自的语言重点")
        con = self.con
        for lang in LANGS:
            with self.subTest(lang=lang):
                conv = service.create_conversation(
                    con, config.DEFAULT_USER,
                    schemas.ConversationCreateIn(lang=lang, mode="free", topic="周末计划", coach_mode="natural"),
                )
                cid = conv["id"]
                service.chat(con, cid, "REAL_TURN_" + lang, config.DEFAULT_USER)
                before_msgs = con.execute("SELECT COUNT(*) n FROM ai_messages WHERE conversation_id=?", (cid,)).fetchone()["n"]
                before_ev = con.execute("SELECT COUNT(*) n FROM speaking_evidence WHERE conversation_id=?", (cid,)).fetchone()["n"]
                before_calls = len(self.calls)
                hint = service.speaking_hint(con, cid, config.DEFAULT_USER, context="页面上下文 HINT_CONTEXT")
                self.assertEqual(hint["suggestion"], "HINT_" + lang)
                self.assertEqual(hint["zh"], "接话建议中文_" + lang)
                self.assertEqual(hint["tip"], "语气提示_" + lang)
                self.assertEqual(len(self.calls), before_calls + 1, "接话提示只调用一次模型")
                call = self.calls[-1]
                self.assertEqual(call["lang"], lang)
                self.assertIn("Target language: " + LANG_NAMES[lang], call["system"])
                self.assertIn(speaking._LANG_FOCUS[lang], call["system"])
                self.assertIn("Known facts about the learner", call["system"])
                self.assertIn("喜欢示例饮品", call["system"])
                self.assertIn("HINT_CONTEXT", call["system"])
                self.assertIn("REAL_TURN_" + lang, call["user"])
                self.assertIn("one short", call["system"].lower())
                after_msgs = con.execute("SELECT COUNT(*) n FROM ai_messages WHERE conversation_id=?", (cid,)).fetchone()["n"]
                after_ev = con.execute("SELECT COUNT(*) n FROM speaking_evidence WHERE conversation_id=?", (cid,)).fetchone()["n"]
                self.assertEqual(after_msgs, before_msgs, "提示不能写入对话或伪装成学习者发言")
                self.assertEqual(after_ev, before_ev, "提示不能新增录音/评分证据")
                rep = service.finish_speaking(con, cid, config.DEFAULT_USER)
                self.assertEqual(rep["memory"], ["喜欢示例饮品"])
                self.assertIn(speaking._LANG_FOCUS[lang], self.calls[-1]["system"], "复盘提示也应带该语种专属重点")
                with self.assertRaises(LookupError):
                    speaking.build_hint(con, cid, "somebody-else")

    def test_05_hint_rejects_empty_or_invalid_model_output(self):
        con = self.con
        conv = service.create_conversation(
            con, config.DEFAULT_USER,
            schemas.ConversationCreateIn(lang="fr", mode="free", topic="提示异常回退", coach_mode="natural"),
        )
        cid = conv["id"]
        service.chat(con, cid, "Bonjour, je voudrais un café.", config.DEFAULT_USER)
        original = lang_guard.complete_json_checked
        with patch.object(lang_guard, "complete_json_checked", side_effect=lambda *a, **k: {"suggestion": "   "}):
            with self.assertRaises(Exception):
                service.speaking_hint(con, cid, config.DEFAULT_USER)
        with patch.object(lang_guard, "complete_json_checked", side_effect=RuntimeError("upstream down")):
            with self.assertRaises(RuntimeError):
                service.speaking_hint(con, cid, config.DEFAULT_USER)
        self.assertIs(original, lang_guard.complete_json_checked)


if __name__ == "__main__":
    unittest.main()
