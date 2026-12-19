# -*- coding: utf-8 -*-
"""在线神经语音合成（Edge-TTS），把朗读文本生成 mp3 并缓存。

业务层通过 app.modules.voice.service 调用；不直接在路由里写 edge-tts。
"""
from __future__ import annotations

import asyncio
import hashlib
import threading
from pathlib import Path
from typing import Any

import edge_tts

from app.core.config import TTS_CACHE_DIR

CACHE_DIR = TTS_CACHE_DIR

# 精选多语种神经音色（Edge-TTS 官方短名），中文标签用于选择界面。
VOICES: list[dict[str, str]] = [
    {"id": "en-US-AriaNeural", "name": "Aria", "locale": "en-US", "gender": "Female", "desc": "美式 · 自然女声"},
    {"id": "en-US-JennyNeural", "name": "Jenny", "locale": "en-US", "gender": "Female", "desc": "美式 · 亲切女声"},
    {"id": "en-US-AvaNeural", "name": "Ava", "locale": "en-US", "gender": "Female", "desc": "美式 · 清晰女声"},
    {"id": "en-US-EmmaNeural", "name": "Emma", "locale": "en-US", "gender": "Female", "desc": "美式 · 温柔女声"},
    {"id": "en-US-GuyNeural", "name": "Guy", "locale": "en-US", "gender": "Male", "desc": "美式 · 浑厚男声"},
    {"id": "en-US-AndrewNeural", "name": "Andrew", "locale": "en-US", "gender": "Male", "desc": "美式 · 沉稳男声"},
    {"id": "en-US-BrianNeural", "name": "Brian", "locale": "en-US", "gender": "Male", "desc": "美式 · 轻松男声"},
    {"id": "en-US-SteffanNeural", "name": "Steffan", "locale": "en-US", "gender": "Male", "desc": "美式 · 广播男声"},
    {"id": "en-US-MichelleNeural", "name": "Michelle", "locale": "en-US", "gender": "Female", "desc": "美式 · 叙事女声"},
    {"id": "en-GB-HollieNeural", "name": "Hollie", "locale": "en-GB", "gender": "Female", "desc": "英式 · 优雅女声"},
    {"id": "en-GB-OliverNeural", "name": "Oliver", "locale": "en-GB", "gender": "Male", "desc": "英式 · 绅士男声"},
    {"id": "en-GB-SoniaNeural", "name": "Sonia", "locale": "en-GB", "gender": "Female", "desc": "英式 · 知性女声"},
    {"id": "en-GB-RyanNeural", "name": "Ryan", "locale": "en-GB", "gender": "Male", "desc": "英式 · 青年男声"},
    {"id": "en-AU-NatashaNeural", "name": "Natasha", "locale": "en-AU", "gender": "Female", "desc": "澳式 · 明快女声"},
    {"id": "en-AU-WilliamMultilingualNeural", "name": "William", "locale": "en-AU", "gender": "Male", "desc": "澳式 · 多语男声"},
    {"id": "en-IN-NeerjaNeural", "name": "Neerja", "locale": "en-IN", "gender": "Female", "desc": "印度英语 · 女声"},
    {"id": "en-IN-PrabhatNeural", "name": "Prabhat", "locale": "en-IN", "gender": "Male", "desc": "印度英语 · 男声"},
    {"id": "zh-CN-XiaoxiaoNeural", "name": "晓晓", "locale": "zh-CN", "gender": "Female", "desc": "普通话 · 自然女声"},
    {"id": "zh-CN-XiaoyiNeural", "name": "晓伊", "locale": "zh-CN", "gender": "Female", "desc": "普通话 · 活泼女声"},
    {"id": "zh-CN-YunxiNeural", "name": "云希", "locale": "zh-CN", "gender": "Male", "desc": "普通话 · 青年男声"},
    {"id": "zh-CN-YunjianNeural", "name": "云健", "locale": "zh-CN", "gender": "Male", "desc": "普通话 · 沉稳男声"},
    {"id": "zh-CN-XiaochenNeural", "name": "晓辰", "locale": "zh-CN", "gender": "Female", "desc": "普通话 · 温柔女声"},
    {"id": "zh-TW-HsiaoChenNeural", "name": "曉臻", "locale": "zh-TW", "gender": "Female", "desc": "台湾国语 · 女声"},
    {"id": "ja-JP-NanamiNeural", "name": "Nanami", "locale": "ja-JP", "gender": "Female", "desc": "日语 · 自然女声"},
    {"id": "ja-JP-KeitaNeural", "name": "Keita", "locale": "ja-JP", "gender": "Male", "desc": "日语 · 男声"},
    {"id": "ko-KR-SunHiNeural", "name": "SunHi", "locale": "ko-KR", "gender": "Female", "desc": "韩语 · 女声"},
    {"id": "ko-KR-InJoonNeural", "name": "InJoon", "locale": "ko-KR", "gender": "Male", "desc": "韩语 · 男声"},
    {"id": "fr-FR-DeniseNeural", "name": "Denise", "locale": "fr-FR", "gender": "Female", "desc": "法语 · 女声"},
    {"id": "fr-FR-HenriNeural", "name": "Henri", "locale": "fr-FR", "gender": "Male", "desc": "法语 · 男声"},
    {"id": "de-DE-KatjaNeural", "name": "Katja", "locale": "de-DE", "gender": "Female", "desc": "德语 · 女声"},
    {"id": "de-DE-ConradNeural", "name": "Conrad", "locale": "de-DE", "gender": "Male", "desc": "德语 · 男声"},
    {"id": "es-ES-ElviraNeural", "name": "Elvira", "locale": "es-ES", "gender": "Female", "desc": "西班牙语 · 女声"},
    {"id": "es-ES-AlvaroNeural", "name": "Alvaro", "locale": "es-ES", "gender": "Male", "desc": "西班牙语 · 男声"},
    {"id": "ru-RU-SvetlanaNeural", "name": "Svetlana", "locale": "ru-RU", "gender": "Female", "desc": "俄语 · 女声"},
    {"id": "ru-RU-DmitryNeural", "name": "Dmitry", "locale": "ru-RU", "gender": "Male", "desc": "俄语 · 男声"},
    {"id": "pt-BR-FranciscaNeural", "name": "Francisca", "locale": "pt-BR", "gender": "Female", "desc": "葡萄牙语 · 女声"},
    {"id": "pt-BR-AntonioNeural", "name": "Antonio", "locale": "pt-BR", "gender": "Male", "desc": "葡萄牙语 · 男声"},
    {"id": "it-IT-ElsaNeural", "name": "Elsa", "locale": "it-IT", "gender": "Female", "desc": "意大利语 · 女声"},
    {"id": "it-IT-DiegoNeural", "name": "Diego", "locale": "it-IT", "gender": "Male", "desc": "意大利语 · 男声"},
    {"id": "ar-SA-ZariyahNeural", "name": "Zariyah", "locale": "ar-SA", "gender": "Female", "desc": "阿拉伯语 · 女声"},
    {"id": "ar-SA-HamedNeural", "name": "Hamed", "locale": "ar-SA", "gender": "Male", "desc": "阿拉伯语 · 男声"},
    {"id": "hi-IN-SwaraNeural", "name": "Swara", "locale": "hi-IN", "gender": "Female", "desc": "印地语 · 女声"},
    {"id": "hi-IN-MadhurNeural", "name": "Madhur", "locale": "hi-IN", "gender": "Male", "desc": "印地语 · 男声"},
]

VOICE_IDS = {v["id"] for v in VOICES}
DEFAULT_VOICE = "en-US-AriaNeural"

_locks_guard = threading.Lock()
_locks: dict[str, threading.Lock] = {}


def _format_rate(speed: Any) -> str:
    """把 0.5~2.0 的语速倍数转成 Edge-TTS 的 +/-N% 字符串。"""
    try:
        val = float(speed)
    except (TypeError, ValueError):
        val = 1.0
    val = max(0.5, min(2.0, val))
    pct = int(round((val - 1.0) * 100))
    if pct == 0:
        return "+0%"
    return f"{pct:+d}%"


def _rate_label(speed: Any) -> str:
    return _format_rate(speed)


def _format_pitch(pitch: Any) -> str:
    """把 -25~25 的音高偏移转成 Edge-TTS 的 Hz 字符串。"""
    try:
        val = float(pitch)
    except (TypeError, ValueError):
        val = 0.0
    val = max(-25.0, min(25.0, val))
    if abs(val) < 0.5:
        return "+0Hz"
    return f"{int(round(val)):+d}Hz"


def voice_list() -> list[dict[str, str]]:
    return [dict(v) for v in VOICES]


def normalize_voice(voice: Any, fallback: str = DEFAULT_VOICE) -> str:
    v = str(voice or "").strip()
    return v if v in VOICE_IDS else fallback


def _cache_key(text: str, voice: str, rate: str, pitch: str = "+0Hz") -> str:
    raw = f"{voice}|{rate}|{pitch}|{text}".encode("utf-8")
    return hashlib.sha1(raw).hexdigest()


def _get_lock(key: str) -> threading.Lock:
    with _locks_guard:
        lock = _locks.get(key)
        if lock is None:
            lock = threading.Lock()
            _locks[key] = lock
        return lock


async def _save_mp3(text: str, voice: str, rate: str, pitch: str, target: Path) -> None:
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    await comm.save(str(target))


def synthesize(text: str, voice: Any = None, speed: Any = 1.0, pitch: Any = 0) -> dict[str, Any]:
    """合成文本并返回可访问的 mp3 URL；同一文本+音色+语速+音高会命中缓存。"""
    clean = " ".join(str(text or "").split()).strip()
    if not clean:
        raise ValueError("朗读文本不能为空")
    if len(clean) > 2000:
        clean = clean[:2000]
    vid = normalize_voice(voice)
    rate = _rate_label(speed)
    pitch_label = _format_pitch(pitch)
    key = _cache_key(clean, vid, rate, pitch_label)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    target = CACHE_DIR / f"{key}.mp3"
    cached = target.is_file() and target.stat().st_size > 0
    if not cached:
        lock = _get_lock(key)
        with lock:
            if not (target.is_file() and target.stat().st_size > 0):
                tmp = target.with_suffix(f".{threading.get_ident()}.tmp.mp3")
                try:
                    asyncio.run(_save_mp3(clean, vid, rate, pitch_label, tmp))
                    if not tmp.is_file() or tmp.stat().st_size == 0:
                        raise RuntimeError("语音合成没有生成音频")
                    tmp.replace(target)
                except Exception as exc:  # noqa: BLE001
                    try:
                        tmp.unlink()
                    except OSError:
                        pass
                    msg = str(exc) or exc.__class__.__name__
                    raise RuntimeError(f"语音合成失败：{msg}") from exc
    return {
        "ok": True,
        "key": key,
        "url": f"/api/voice/tts/{key}.mp3",
        "voice": vid,
        "rate": rate,
        "pitch": pitch_label,
        "cached": cached,
        "chars": len(clean),
    }


def cache_path(key: str) -> Path | None:
    k = str(key or "").strip()
    if len(k) != 40 or any(c not in "0123456789abcdef" for c in k.lower()):
        return None
    p = CACHE_DIR / f"{k.lower()}.mp3"
    return p if p.is_file() and p.stat().st_size > 0 else None
