# -*- coding: utf-8 -*-
"""系统默认输出设备分类：用于前后端按扬声器 / 耳机分别选择安全音量。"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.infra import stt  # noqa: E402


def device(name, *, outputs=0, inputs=0):
    return {
        "name": name,
        "max_output_channels": outputs,
        "max_input_channels": inputs,
        "hostapi": 0,
        "default_samplerate": 48000.0,
    }


DEVICES = [
    device("Microphone Array (Realtek(R) Audio)", inputs=2),
    device("Headphones (EDIFIER W820NB Stereo)", outputs=2),
    device("Speakers (Realtek(R) Audio)", outputs=2),
    device("Headset (WH-1000XM5 Hands-Free AG Audio)", outputs=1, inputs=1),
    device("USB Audio Device", outputs=2),
    device("Digital Output (NVIDIA High Definition Audio)", outputs=2),
]


def fake_sd(default_in, default_out):
    return SimpleNamespace(
        default=SimpleNamespace(device=(default_in, default_out)),
        query_devices=lambda: DEVICES,
    )


class OutputClassificationTests(unittest.TestCase):
    def test_speaker_and_headphone_are_distinct(self):
        self.assertTrue(stt._is_speaker_output("Speakers (Realtek(R) Audio)"))
        self.assertTrue(stt._is_speaker_output("扬声器 (Realtek(R) Audio)"))
        self.assertTrue(stt._is_speaker_output("Digital Output (NVIDIA High Definition Audio)"))
        self.assertFalse(stt._is_personal_output("Speakers (Realtek(R) Audio)"))
        self.assertTrue(stt._is_personal_output("耳机 (EDIFIER)"))
        self.assertTrue(stt._is_personal_output("Headset (WH-1000XM5 Hands-Free AG Audio)"))
        self.assertFalse(stt._is_headphone("Headset (WH-1000XM5 Hands-Free AG Audio)"))
        self.assertTrue(stt._is_handsfree("Headset (WH-1000XM5 Hands-Free AG Audio)"))
        # 未知设备不能归为外放，前端会因此沿用 150% 扬声器增益。
        self.assertFalse(stt._is_personal_output("USB Audio Device"))
        self.assertFalse(stt._is_speaker_output("USB Audio Device"))


class DefaultOutputStatusTests(unittest.TestCase):
    def query(self, sd):
        with patch.object(stt, "_sd_installed", return_value=True), patch.object(stt, "_get_sd", return_value=sd):
            return stt.default_output_status()

    def test_default_tuple_is_input_then_output(self):
        # sd.default.device == (输入索引, 输出索引)；索引 2 是 Speakers，索引 1 是 Headphones。
        result = self.query(fake_sd(0, 2))
        self.assertTrue(result["available"])
        self.assertTrue(result["confirmed"])
        self.assertEqual(result["mode"], "speaker", "索引 2 是默认输出（扬声器），不能被误当成输入索引")
        self.assertEqual(result["name"], "Speakers (Realtek(R) Audio)")
        self.assertFalse(result["headphone"])
        self.assertEqual(result["input_name"], "Microphone Array (Realtek(R) Audio)")

    def test_headphone_default_does_not_inherit_speaker_gain(self):
        result = self.query(fake_sd(0, 1))
        self.assertTrue(result["available"])
        self.assertEqual(result["mode"], "headphone")
        self.assertEqual(result["name"], "Headphones (EDIFIER W820NB Stereo)")
        self.assertTrue(result["headphone"])

    def test_bluetooth_handsfree_and_unknown_output_are_conservative_headphones(self):
        for index, name in ((3, "Headset (WH-1000XM5 Hands-Free AG Audio)"), (4, "USB Audio Device")):
            with self.subTest(name=name):
                result = self.query(fake_sd(0, index))
                self.assertTrue(result["available"])
                self.assertEqual(result["mode"], "headphone")
                self.assertEqual(result["name"], name)
                self.assertTrue(result["headphone"])

    def test_hdmi_digital_output_is_external_speaker(self):
        result = self.query(fake_sd(0, 5))
        self.assertTrue(result["available"])
        self.assertEqual(result["mode"], "speaker")
        self.assertEqual(result["name"], "Digital Output (NVIDIA High Definition Audio)")

    def test_unavailable_or_invalid_default_is_reported_as_fallback(self):
        with patch.object(stt, "_sd_installed", return_value=False):
            missing = stt.default_output_status()
        self.assertFalse(missing["available"])
        self.assertEqual(missing["mode"], "headphone")
        self.assertIn("error", missing)

        for pair in ((-1, -1), (0, 99)):
            with self.subTest(pair=pair):
                invalid = self.query(fake_sd(*pair))
                self.assertFalse(invalid["available"])
                self.assertFalse(invalid["confirmed"])
                self.assertEqual(invalid["mode"], "headphone")
                self.assertIn("error", invalid)

        with patch.object(stt, "_sd_installed", return_value=True), patch.object(stt, "_get_sd", side_effect=RuntimeError("PortAudio 不可用")):
            broken = stt.default_output_status()
        self.assertFalse(broken["available"])
        self.assertEqual(broken["mode"], "headphone")
        self.assertIn("PortAudio", broken["error"])


class DeviceListTests(unittest.TestCase):
    def test_default_marks_follow_output_device_and_keep_recommendations(self):
        sd = fake_sd(0, 2)
        with patch.object(stt, "_sd_installed", return_value=True), patch.object(stt, "_get_sd", return_value=sd):
            result = stt.list_devices()
        self.assertTrue(result["available"])
        by_name = {item["name"]: item for item in result["outputs"]}
        self.assertFalse(by_name["Headphones (EDIFIER W820NB Stereo)"]["default"])
        self.assertTrue(by_name["Speakers (Realtek(R) Audio)"]["default"], "默认输出是索引 2 的扬声器，而不是索引 1")
        self.assertTrue(result["headphones_detected"])
        # 自动录音/朗读的设备推荐策略保持不变：输出优先耳机，输入优先内置麦克风。
        self.assertEqual(result["auto_output"], "Headphones (EDIFIER W820NB Stereo)")
        self.assertEqual(result["auto_input"], "Microphone Array (Realtek(R) Audio)")
        inputs = {item["name"]: item for item in result["inputs"]}
        self.assertTrue(inputs["Microphone Array (Realtek(R) Audio)"]["default"])
        self.assertFalse(inputs["Headset (WH-1000XM5 Hands-Free AG Audio)"]["default"])
        self.assertTrue(inputs["Headset (WH-1000XM5 Hands-Free AG Audio)"]["handsfree"])


if __name__ == "__main__":
    unittest.main()
