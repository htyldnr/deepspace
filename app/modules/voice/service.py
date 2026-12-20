# -*- coding: utf-8 -*-
"""语音模块业务层：统一封装 Edge-TTS 合成与 Vosk 本机识别。"""
from __future__ import annotations

from typing import Any

from app.infra import stt, tts, tts_local, tts_neural

DEFAULTS = {
    "narrator": "en-US-AriaNeural",
    "a": "en-US-GuyNeural",
    "b": "en-US-JennyNeural",
    "c": "en-GB-OliverNeural",
    "d": "en-GB-HollieNeural",
}


def voices() -> dict[str, Any]:
    return {"voices": tts.voice_list(), "defaults": dict(DEFAULTS)}


def synthesize(text: str, voice: str = "", speed: float = 1.0, pitch: float = 0.0) -> dict[str, Any]:
    return tts.synthesize(text, voice=voice or DEFAULTS["narrator"], speed=speed, pitch=pitch)


def cache_path(key: str):
    return tts.cache_path(key)


def synthesize_local(text: str, lang: str = "en-US", speed: float = 1.0) -> dict[str, Any]:
    """非 AI 页面使用的本机离线语音（Windows SAPI，生成 wav 缓存）。"""
    return tts_local.synthesize(text, lang=lang, speed=speed)


def local_cache_path(key: str):
    return tts_local.cache_path(key)


def synthesize_neural(text: str, lang: str = "en-US", speed: float = 1.0, speaker: int = 0) -> dict[str, Any]:
    """离线神经语音（Supertonic，CPU）：短句/弱网/在线失败时的快速音质档。"""
    return tts_neural.synthesize(text, lang=lang, speed=speed, speaker=speaker)


def neural_cache_path(key: str):
    return tts_neural.cache_path(key)


def devices() -> dict[str, Any]:
    return stt.list_devices()


def default_output_status() -> dict[str, Any]:
    return stt.default_output_status()


def listen_start(device: str = "", auto_stop: bool = True, lang: str = "en", record: bool = False) -> dict[str, Any]:
    return stt.start_listen(device=device, auto_stop=auto_stop, lang=lang, record=record)


def listen_stop() -> dict[str, Any]:
    return stt.stop_listen()


def listen_status() -> dict[str, Any]:
    return stt.listen_status()


def recording_path(rid: str):
    return stt.recording_path(rid)
