# -*- coding: utf-8 -*-
"""全局语速：前端 0.5×–1.6× 必须被本地神经语音接受，且不同语速不复用同一缓存。"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.infra import tts_neural  # noqa: E402


class VoiceSpeedTests(unittest.TestCase):
    def test_global_speed_bounds(self):
        self.assertEqual(tts_neural._clamp_speed(0.5), 0.5)
        self.assertEqual(tts_neural._clamp_speed(0.7), 0.7)
        self.assertEqual(tts_neural._clamp_speed(1.6), 1.6)

    def test_out_of_range_and_invalid_values(self):
        self.assertEqual(tts_neural._clamp_speed(0.1), 0.5)
        self.assertEqual(tts_neural._clamp_speed(5), 1.6)
        self.assertEqual(tts_neural._clamp_speed("not-a-number"), 1.0)
        self.assertEqual(tts_neural._clamp_speed(None), 1.0)

    def test_cache_key_separates_speed(self):
        normal = tts_neural._cache_key("hello", "en", 1.0, 0)
        slow = tts_neural._cache_key("hello", "en", 0.7, 0)
        self.assertNotEqual(normal, slow)


if __name__ == "__main__":
    unittest.main()
