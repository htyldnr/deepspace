# -*- coding: utf-8 -*-
"""Multilingual pronunciation-reference unit tests.

These are deterministic tests of alignment, six-language text-to-phoneme
preparation, evidence gating and report aggregation. They do not claim a
calibrated accuracy level for any model and do not require acoustic hardware.
"""
from __future__ import annotations

import array
import math
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.infra import pronunciation as pron  # noqa: E402

SAMPLES = {
    "en": "I would like a large coffee with milk, please.",
    "ja": "こんにちは、今日はいい天気ですね。",
    "ko": "안녕하세요, 오늘 날씨가 좋아요.",
    "fr": "Pouvez-vous me dire où se trouve la gare ?",
    "de": "Guten Morgen, ich hätte gern einen Kaffee mit Milch.",
    "es": "¿Podría decirme dónde está la estación de tren?",
}


def write_tone(path: Path, seconds: float = 0.8, sr: int = 16000) -> None:
    frames = array.array("h", (int(5000 * math.sin(2 * math.pi * 220 * i / sr)) for i in range(int(seconds * sr))))
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes(frames.tobytes())


class PronunciationReferenceTest(unittest.TestCase):
    def test_01_alignment_scores_and_retry_units(self):
        identical = pron._align(["a", "b", "c"], ["a", "b", "c"])
        self.assertEqual(identical["score"], 100)
        self.assertEqual(identical["distance"], 0)
        changed = pron._align(["a", "b", "c"], ["a", "x"])
        self.assertLess(changed["score"], 60)
        self.assertEqual(changed["distance"], 2)
        self.assertEqual(sum(1 for p in changed["pairs"] if p["op"] == "match"), 1)
        self.assertEqual(pron._display_word("«Bonjour,»"), "Bonjour")
        self.assertEqual(pron._display_word("s’il"), "s’il")
        self.assertEqual(pron._display_word("안녕하세요,"), "안녕하세요")
        self.assertEqual(pron._display_word("?"), "")

    def test_02_six_language_g2p_produces_real_words_and_units(self):
        for lang, text in SAMPLES.items():
            with self.subTest(lang=lang):
                words = pron._expected_units(lang, text)
                self.assertGreaterEqual(len(words), 3, f"{lang} should yield word-level evidence")
                for w in words:
                    self.assertTrue(w["tokens"], f"{lang} word needs at least one acoustic unit")
                    self.assertEqual(w["word"], w["word"].strip())
                    self.assertNotIn("|", w["word"])
                    if lang in {"en", "fr", "de", "es"}:
                        # A learner-facing retry target is a word, not an eSpeak
                        # fragment ("m ə") or a sentence punctuation token.
                        self.assertNotIn(" ", w["word"])
                        self.assertRegex(w["word"], r"[A-Za-zÀ-ÖØ-öø-ÿß]")
                if lang == "ko":
                    self.assertNotIn(",", words[0]["word"])
                    self.assertTrue(words[0]["reading"])
                if lang == "ja":
                    self.assertTrue(all(not any(c in w["word"] for c in "、。？!") for w in words))
                    self.assertTrue(all(not (set(w["reading"]) - set("あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゃゅょっぁぃぅぇぉー")) for w in words))
                if lang == "fr":
                    # "Pouvez-vous" and "?" triggered a mismatch in whole-text
                    # eSpeak grouping; fallback must keep both real word parts.
                    self.assertTrue(any(w["word"] == "Pouvez-vous" for w in words))
                    self.assertFalse(any(w["word"] == "m ə" for w in words))

    def test_03_bad_evidence_never_gets_a_score(self):
        self.assertEqual(pron.evaluate_wav("missing.wav", "hello", "xx")["status"], "unsupported")
        no_score = pron.evaluate_wav("missing.wav", "hello", "en")
        self.assertIn(no_score["status"], {"model_missing", "bad_audio"})
        self.assertFalse(no_score["available"])
        self.assertIsNone(no_score["score"])
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "tone.wav"
            write_tone(wav)
            with patch.object(pron, "model_ready", return_value=True):
                silent = pron.evaluate_wav(wav, "... ?!", "en")
                self.assertFalse(silent["available"])
                self.assertIsNone(silent["score"])

    def test_04_matching_and_mismatch_on_multilingual_audio_fixture(self):
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "tone.wav"
            write_tone(wav)
            for lang, text in SAMPLES.items():
                with self.subTest(lang=lang):
                    expected = [token for w in pron._expected_units(lang, text) for token in w["tokens"]]
                    with patch.object(pron, "model_ready", return_value=True), patch.object(
                        pron, "_infer", return_value={"tokens": list(expected), "phones": []}
                    ) as infer:
                        hit = pron.evaluate_wav(wav, text, lang)
                        self.assertTrue(infer.called)
                    self.assertTrue(hit["available"])
                    self.assertEqual(hit["score"], 100)
                    self.assertTrue(all(w["status"] == "good" for w in hit["words"]))
                    self.assertEqual(hit["focus"], [])
                    self.assertIn("参考", hit["message"])
            # Real acoustic mismatch attribution: changing a phone must be
            # reflected on the right word segment without failing the others.
            text = "coffee please"
            expected = [token for w in pron._expected_units("en", text) for token in w["tokens"]]
            mixed = list(expected)
            mixed[0] = "__mismatch__"
            with patch.object(pron, "model_ready", return_value=True), patch.object(
                pron, "_infer", return_value={"tokens": mixed, "phones": []}
            ):
                miss = pron.evaluate_wav(wav, text, "en")
            self.assertTrue(miss["available"])
            self.assertLess(miss["score"], 100)
            self.assertEqual(miss["words"][0]["status"], "check")
            self.assertEqual(miss["words"][0]["word"], "coffee")
            self.assertTrue(any(x["word"] == "coffee" for x in miss["focus"]))
            self.assertFalse(any(x["word"] == "please" for x in miss["focus"]))

    def test_05_summary_weights_turns_keeps_skips_visible_and_gates_availability(self):
        empty = pron.summarize_turn_results([])
        self.assertFalse(empty["available"])
        self.assertIsNone(empty["score"])
        self.assertEqual(empty["label"], "发音评估：未执行")
        skipped = {"status": "silence", "available": False, "score": None, "message": "录音接近静音"}
        none_ok = pron.summarize_turn_results([skipped])
        self.assertFalse(none_ok["available"])
        self.assertIsNone(none_ok["score"])
        self.assertIn("静音", none_ok["message"])

        first = {
            "available": True, "score": 70, "expected_count": 10, "duration": 2.0, "turn": 1,
            "audio_url": "/api/voice/recordings/a.wav",
            "words": [{"word": "coffee", "score": 60, "status": "check", "differences": [{"expected": "ɔ", "heard": "ɑ"}]}],
            "focus": [{"word": "coffee", "reading": "k ɔ f i", "score": 60, "differences": [{"expected": "ɔ", "heard": "ɑ"}]}],
        }
        second = {"available": True, "score": 100, "expected_count": 30, "duration": 3.0, "turn": 2, "words": [], "focus": []}
        summary = pron.summarize_turn_results([first, skipped, second])
        self.assertTrue(summary["available"])
        self.assertEqual(summary["score"], 93)  # weighted by expected phones: (70*10 + 100*30) / 40
        self.assertEqual(summary["evaluated_turns"], 2)
        self.assertEqual(summary["skipped_turns"], 1)
        self.assertIn("静音", summary["message"])
        self.assertIn("不是人工发音等级", summary["message"])
        self.assertEqual(summary["focus"][0]["word"], "coffee")
        self.assertEqual(summary["focus"][0]["turn"], 1)
        self.assertEqual(summary["focus"][0]["audio_url"], "/api/voice/recordings/a.wav")
        self.assertEqual(summary["focus"][0]["differences"][0]["heard"], "ɑ")

    def test_06_all_six_local_models_present(self):
        # Model weights are shipped under resources/pronunciation/models.
        missing = [lang for lang in SAMPLES if not pron.model_ready(lang)]
        self.assertEqual(missing, [], f"missing local models: {missing}")


if __name__ == "__main__":
    unittest.main()
