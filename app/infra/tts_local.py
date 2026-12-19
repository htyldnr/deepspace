# -*- coding: utf-8 -*-
"""本机离线语音合成（Windows SAPI -> WAV），供非 AI 页面使用。

不依赖网络与 Edge-TTS，生成 wav 缓存后由前端 Audio 播放，
音量/设备仍统一走 DSShared。
"""
from __future__ import annotations

import hashlib
import os
import re
import subprocess
from pathlib import Path
from typing import Any

from app.core.config import TTS_LOCAL_CACHE_DIR
from app.infra import audio

CACHE_DIR = TTS_LOCAL_CACHE_DIR
KEY_RE = re.compile(r"^[a-f0-9]{40}$")

_PS_SYNTH = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$text = $env:DS_TTS_TEXT
$lang = $env:DS_TTS_LANG
$out = $env:DS_TTS_OUT
$rate = [int]$env:DS_TTS_RATE
$want = '409'
if ($lang -like 'zh*') { $want = '804' }
elseif ($lang -like 'en-GB*') { $want = '809' }
$v = New-Object -ComObject SAPI.SpVoice
$voices = $v.GetVoices()
$pick = $null
$fallback = $null
for ($i = 0; $i -lt $voices.Count; $i++) {
  $t = $voices.Item($i)
  $attr = [string]$t.GetAttribute('Language')
  $desc = [string]$t.GetDescription()
  if ($attr -eq $want) { $pick = $t }
  if ($lang -like 'en*' -and $desc -like '*English*') { $fallback = $t }
  if ($lang -like 'zh*' -and $desc -like '*Chinese*') { $fallback = $t }
}
if ($pick) { $v.Voice = $pick } elseif ($fallback) { $v.Voice = $fallback }
$v.Rate = [Math]::Max(-10, [Math]::Min(10, $rate))
$v.Volume = 100
$fs = New-Object -ComObject SAPI.SpFileStream
$fs.Open($out, 3, $false)
$v.AudioOutputStream = $fs
$v.Speak($text, 0) | Out-Null
$fs.Close()
Write-Output 'DS_TTS_OK'
"""


def _rate_from_speed(speed: Any) -> int:
    try:
        val = float(speed)
    except (TypeError, ValueError):
        val = 1.0
    val = max(0.5, min(2.0, val))
    return max(-10, min(10, int(round((val - 1.0) * 10))))


def _cache_key(text: str, lang: str, rate: int) -> str:
    raw = f"local|{lang}|{rate}|{text}".encode("utf-8")
    return hashlib.sha1(raw).hexdigest()


def cache_path(key: str) -> Path | None:
    if not key or not KEY_RE.match(key):
        return None
    path = CACHE_DIR / f"{key}.wav"
    return path if path.exists() else None


def synthesize(text: str, lang: str = "en-US", speed: float = 1.0) -> dict[str, Any]:
    """用本机语音合成文本为 wav；文本最长 2000 字。"""
    text = str(text or "").strip()
    if not text:
        raise ValueError("朗读文本为空")
    if len(text) > 2000:
        text = text[:2000]
    lang = str(lang or "en-US").strip() or "en-US"
    rate = _rate_from_speed(speed)
    key = _cache_key(text, lang, rate)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{key}.wav"
    cached = path.exists() and path.stat().st_size > 44
    if not cached:
        if not audio.is_supported():
            raise RuntimeError("本机语音仅支持 Windows")
        tmp = path.with_suffix(".tmp.wav")
        try:
            res = audio.run_ps(
                _PS_SYNTH,
                env={
                    "DS_TTS_TEXT": text,
                    "DS_TTS_LANG": lang,
                    "DS_TTS_OUT": str(tmp),
                    "DS_TTS_RATE": str(rate),
                },
                timeout=max(30, min(120, len(text) // 6 + 15)),
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError("本机语音合成超时") from exc
        out = (res.stdout or b"").decode("utf-8", "replace").strip()
        if "DS_TTS_OK" not in out or not tmp.exists() or tmp.stat().st_size <= 44:
            err = audio._clean_stderr(res.stderr or b"")
            try:
                if tmp.exists():
                    tmp.unlink()
            except OSError:
                pass
            raise RuntimeError(err or out or "本机语音合成失败")
        os.replace(tmp, path)
    return {
        "ok": True,
        "key": key,
        "url": f"/api/voice/tts-local/{key}.wav",
        "lang": lang,
        "cached": bool(cached),
        "chars": len(text),
    }
