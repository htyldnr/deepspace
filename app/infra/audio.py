# -*- coding: utf-8 -*-
"""外部能力适配：Windows SAPI 语音（枚举音频输出设备、按指定设备朗读）。

业务层通过 app.modules.word.service 调用这里的函数，不直接在路由里写 PowerShell。
"""
from __future__ import annotations

import base64
import html
import json
import os
import re
import subprocess
from typing import Any

PS_TIMEOUT = 30

_PS_LIST_DEVICES = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try {
  $v = New-Object -ComObject SAPI.SpVoice
  $outs = $v.GetAudioOutputs()
  $names = @()
  for ($i = 0; $i -lt $outs.Count; $i++) { $names += $outs.Item($i).GetDescription() }
  ConvertTo-Json -InputObject $names -Compress
} catch {
  Write-Output '[]'
}
"""

_PS_SPEAK = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
$text = $env:DS_TTS_TEXT
$lang = $env:DS_TTS_LANG
$device = $env:DS_TTS_DEVICE
$want = '409'
if ($lang -like 'zh*') { $want = '804' }
elseif ($lang -like 'en-GB*') { $want = '809' }
function New-Voice {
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
  return $v
}
try {
  $v = New-Voice
  $used = ''
  if ($device) {
    try {
      $outs = $v.GetAudioOutputs()
      for ($i = 0; $i -lt $outs.Count; $i++) {
        $o = $outs.Item($i)
        if ([string]$o.GetDescription() -eq $device) { $v.AudioOutput = $o; $used = $device; break }
      }
    } catch { $used = '' }
  }
  try {
    $v.Speak($text, 0) | Out-Null
  } catch {
    # 设置指定设备失败或设备被占用时，退回系统默认设备再读一次。
    $v = New-Voice
    $v.Speak($text, 0) | Out-Null
    $used = ''
  }
  if ($device -and -not $used) { Write-Output 'DS_TTS_OK:default' } else { Write-Output 'DS_TTS_OK' }
} catch {
  Write-Output ('DS_TTS_ERR:' + $_.Exception.Message)
  exit 1
}
"""


def ps_encoded(script: str) -> str:
    """PowerShell -EncodedCommand 需要 base64(UTF-16LE)，中文才不乱码。"""
    return base64.b64encode(script.encode("utf-16-le")).decode("ascii")


def run_ps(
    script: str,
    env: dict[str, str] | None = None,
    timeout: int = PS_TIMEOUT,
) -> subprocess.CompletedProcess:
    """在 PowerShell 里执行脚本（脚本以 EncodedCommand 传入，避免转义注入）。"""
    full_env = os.environ.copy()
    if env:
        full_env.update(env)
    return subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-EncodedCommand",
            ps_encoded(script),
        ],
        capture_output=True,
        timeout=timeout,
        env=full_env,
    )


def is_supported() -> bool:
    """SAPI + waveOut 方案只在 Windows 可用。"""
    return os.name == "nt"


def list_audio_devices() -> list[str]:
    """返回 SAPI 能识别的输出设备名称列表；失败返回 []，不抛异常。"""
    if not is_supported():
        return []
    try:
        res = run_ps(_PS_LIST_DEVICES, timeout=15)
    except Exception:
        return []
    if res.returncode != 0:
        return []
    raw = (res.stdout or b"").decode("utf-8", "replace").strip()
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except ValueError:
        return []
    if isinstance(data, str):
        data = [data]
    if not isinstance(data, list):
        return []
    return [str(x) for x in data if str(x).strip()]


def _clean_stderr(raw: bytes) -> str:
    """把 PowerShell 的 CLIXML 串（进度记录等）清洗成简短可读错误。"""
    text = (raw or b"").decode("utf-8", "replace").strip()
    if not text:
        return ""
    if "#< CLIXML" in text:
        errors = re.findall(r'<S[^>]*S="Error"[^>]*>(.*?)</S>', text, re.S)
        text = " ".join(html.unescape(x) for x in errors).strip()
        if not text:
            return ""
    text = re.sub(r"\s+", " ", text)
    text = text.replace("_x000D_", " ").replace("_x000A_", " ").strip()
    return text[:300]


def speak(text: str, lang: str = "en-US", device: str = "") -> dict[str, Any]:
    """按指定语言与设备朗读文本；返回前端约定的 {ok, error?}。"""
    text = str(text or "").strip()
    if not text:
        return {"ok": False, "error": "empty text"}
    # 阅读模块需要朗读整句 / 段落（最初 400 字符会在句子末尾截断，导致读音不完整）。
    if len(text) > 3000:
        text = text[:3000]
    if not is_supported():
        return {"ok": False, "error": "SAPI 仅支持 Windows"}
    lang = str(lang or "en-US")
    device = str(device or "").strip()
    try:
        res = run_ps(
            _PS_SPEAK,
            env={"DS_TTS_TEXT": text, "DS_TTS_LANG": lang, "DS_TTS_DEVICE": device},
            timeout=max(30, min(120, len(text) // 8 + 15)),
        )
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "朗读超时，请稍后再试"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
    out = (res.stdout or b"").decode("utf-8", "replace").strip()
    if "DS_TTS_ERR:" in out:
        msg = out.split("DS_TTS_ERR:", 1)[1].strip().splitlines()[0] if out.split("DS_TTS_ERR:", 1)[1].strip() else ""
        return {"ok": False, "error": _clean_stderr(msg.encode("utf-8")) or "语音播放失败"}
    if "DS_TTS_OK" in out:
        return {"ok": True}
    if res.returncode == 0:
        return {"ok": True}
    err = _clean_stderr(res.stderr or b"")
    return {"ok": False, "error": err or "语音播放失败（请检查输出设备）"}
