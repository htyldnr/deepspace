# -*- coding: utf-8 -*-
"""Local neural TTS (Supertonic via sherpa-onnx) with a durable WAV cache.

The model lives in resources/tts/model and the CPU runtime is vendored in
resources/tts/vendor, so a clean install needs no pip install or network.
It is a *fast/local* tier: callers can prefer Edge neural voices and fall
back here, or select this engine explicitly for offline/low-latency reading.
"""
from __future__ import annotations

import hashlib
import importlib
import os
import re
import sys
import threading
import time
import unicodedata
import wave
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import RESOURCES_DIR, TTS_NEURAL_CACHE_DIR

CACHE_DIR = TTS_NEURAL_CACHE_DIR
MODEL_DIR = RESOURCES_DIR / "tts" / "model"
VENDOR_DIR = RESOURCES_DIR / "tts" / "vendor"
KEY_RE = re.compile(r"^[a-f0-9]{40}$")
MAX_FILES = 500
MAX_BYTES = 220 * 1024 * 1024
SUPPORTED_LANGS = {
    "en": "en-US", "ja": "ja-JP", "ko": "ko-KR",
    "fr": "fr-FR", "de": "de-DE", "es": "es-ES",
}

_engine = None
_engine_lock = threading.Lock()
_synth_lock = threading.Lock()
_last_used: dict[str, float] = {}
_meta_lock = threading.Lock()

# Pronunciation respelling / pinyin / kana-friendly brackets and standalone IPA.
_BRACKETS = re.compile(r"(?:/[^/\n]{1,80}/|\[[^\]\n]{1,80}\]|（[^）\n]{0,30}(?:音标|读音|发音|读作|拼音)[^）\n]{0,30}）|\([^)\n]{0,30}(?:IPA|phonetic|pronunciation)[^)\n]{0,30}\))", re.I)
_IPA_CHARS = re.compile(r"[\u0250-\u02af\u02b0-\u02ff\u1d00-\u1d7f\u1d80-\u1dbf\uA700-\uA71F]")
_SYMBOLS = re.compile(r"[^\w\s\u3000-\u303f\uff00-\uffef!?.,;:'\"()\-–—¡¿。、，！？；：…·'’‘“”«»]", re.UNICODE)


def normalize_lang(lang: Any) -> str:
    raw = str(lang or "en-US").strip().lower().replace("_", "-")
    base = raw.split("-")[0]
    return base if base in SUPPORTED_LANGS else ""


def clean_text(text: Any, lang: Any = "en") -> str:
    """Keep speakable prose; drop IPA/pronunciation hints, emoji and control chars."""
    value = unicodedata.normalize("NFC", str(text or ""))
    value = _BRACKETS.sub(" ", value)
    value = _IPA_CHARS.sub(" ", value)
    value = _SYMBOLS.sub(" ", value)
    value = re.sub(r"\s+", " ", value).strip()
    if not value:
        return ""
    has_word = bool(re.search(r"[A-Za-z\u00c0-\u024f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7a3]", value))
    return value if has_word else ""


def _load_engine():
    global _engine
    with _engine_lock:
        if _engine is not None:
            return _engine
        if not MODEL_DIR.is_dir():
            raise RuntimeError("本地神经语音模型尚未安装")
        vendor = str(VENDOR_DIR)
        if vendor not in sys.path:
            sys.path.insert(0, vendor)
        try:
            so = importlib.import_module("sherpa_onnx")
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(f"本地神经语音运行时不可用：{exc}") from exc

        def f(name: str) -> str:
            p = MODEL_DIR / name
            if not p.is_file():
                raise RuntimeError(f"本地神经语音模型文件缺失：{name}")
            return str(p)

        try:
            mc = so.OfflineTtsModelConfig(
                supertonic=so.OfflineTtsSupertonicModelConfig(
                    duration_predictor=f("duration_predictor.int8.onnx"),
                    text_encoder=f("text_encoder.int8.onnx"),
                    vector_estimator=f("vector_estimator.int8.onnx"),
                    vocoder=f("vocoder.int8.onnx"),
                    tts_json=f("tts.json"),
                    unicode_indexer=f("unicode_indexer.bin"),
                    voice_style=f("voice.bin"),
                ),
                num_threads=max(1, min(4, os.cpu_count() or 2)),
                provider="cpu",
                debug=False,
            )
            _engine = so.OfflineTts(so.OfflineTtsConfig(model=mc, max_num_sentences=1))
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(f"本地神经语音模型加载失败：{exc}") from exc
        return _engine


def available() -> bool:
    return all((MODEL_DIR / n).is_file() for n in (
        "duration_predictor.int8.onnx", "text_encoder.int8.onnx", "vector_estimator.int8.onnx",
        "vocoder.int8.onnx", "tts.json", "unicode_indexer.bin", "voice.bin",
    ))


def _clamp_speed(speed: Any) -> float:
    try:
        v = float(speed)
    except (TypeError, ValueError):
        v = 1.0
    # 与全局语速滑块对齐：支持 0.5×（更慢）到 1.6×。
    return max(0.5, min(1.6, round(v, 2)))


def _cache_key(text: str, lang: str, speed: float, speaker: int) -> str:
    return hashlib.sha1(f"supertonic-v1|{lang}|{speed}|{speaker}|{text}".encode("utf-8")).hexdigest()


def cache_path(key: str) -> Path | None:
    if not key or not KEY_RE.match(key):
        return None
    path = CACHE_DIR / f"{key}.wav"
    if not path.is_file():
        return None
    with _meta_lock:
        _last_used[key] = time.time()
    return path


def prune_cache() -> None:
    """Bound disk use; least-recently-used files are evicted first."""
    try:
        files = [(p, p.stat().st_size, p.stat().st_mtime) for p in CACHE_DIR.glob("*.wav")]
    except OSError:
        return
    total = sum(s for _, s, _ in files)
    if len(files) <= MAX_FILES and total <= MAX_BYTES:
        return
    files.sort(key=lambda x: _last_used.get(x[0].stem, x[2]))
    while files and (len(files) > MAX_FILES or total > MAX_BYTES):
        p, s, _ = files.pop(0)
        try:
            p.unlink()
            total -= s
        except OSError:
            pass


def _write_wav(path: Path, samples: np.ndarray, sample_rate: int) -> None:
    pcm = (np.clip(np.asarray(samples, dtype=np.float32), -1.0, 1.0) * 32767.0).astype("<i2")
    tmp = path.with_suffix(".tmp.wav")
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sample_rate))
        w.writeframes(pcm.tobytes())
    os.replace(tmp, path)


def synthesize(text: str, lang: str = "en-US", speed: float = 1.0, speaker: Any = 0) -> dict[str, Any]:
    base = normalize_lang(lang)
    if not base:
        raise ValueError("本地神经语音暂不支持该语种")
    clean = clean_text(text, base)
    if not clean:
        raise ValueError("没有可朗读的文本（音标、符号不朗读）")
    if len(clean) > 1200:
        clean = clean[:1200]
    spd = _clamp_speed(speed)
    try:
        sid = max(0, min(9, int(speaker or 0)))
    except (TypeError, ValueError):
        sid = 0
    # Map language-neutral style IDs to consistent, distinct local styles.
    style = {"en": 0, "ja": 1, "ko": 2, "fr": 3, "de": 4, "es": 5}.get(base, 0)
    sid = (style + sid) % 10
    key = _cache_key(clean, base, spd, sid)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{key}.wav"
    cached = path.is_file() and path.stat().st_size > 44
    if cached:
        with _meta_lock:
            _last_used[key] = time.time()
    else:
        with _synth_lock:
            if not (path.is_file() and path.stat().st_size > 44):
                engine = _load_engine()
                try:
                    audio = engine.generate(clean, sid=sid, speed=spd)
                except Exception as exc:  # noqa: BLE001
                    raise RuntimeError(f"本地神经语音合成失败：{exc}") from exc
                samples = np.asarray(audio.samples, dtype=np.float32)
                if samples.size < 64 or float(np.max(np.abs(samples))) < 1e-3:
                    raise RuntimeError("本地神经语音未生成有效音频")
                _write_wav(path, samples, int(audio.sample_rate))
                prune_cache()
    return {
        "ok": True, "key": key, "url": f"/api/voice/tts-neural/{key}.wav",
        "lang": SUPPORTED_LANGS[base], "cached": bool(cached), "chars": len(clean),
        "engine": "supertonic", "voice": f"local-style-{sid}", "sample_rate": 44100,
    }


def warmup() -> bool:
    """Load the model ahead of the first learner utterance."""
    try:
        if available():
            _load_engine()
            return True
    except Exception:  # noqa: BLE001
        pass
    return False
