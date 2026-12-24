# -*- coding: utf-8 -*-
"""本机语音识别（sounddevice 录音 + Vosk 离线多语种模型）。

由后端直接采集麦克风，避免 WebView2 的浏览器麦克风权限限制；
一次 listen 会话在独立线程里录音、做简单静音检测并识别成文本。
"""
from __future__ import annotations

import array
import importlib.util
import json
import math
import re
import threading
import time
import uuid
import wave
from pathlib import Path
from typing import Any

from app.core.config import MODELS_DIR, SPEAKING_AUDIO_DIR

MODEL_DIR = MODELS_DIR / "vosk-model-small-en-us-0.15"
VOSK_MODELS = {
    "en": "vosk-model-small-en-us-0.15",
    "ja": "vosk-model-small-ja-0.22",
    "ko": "vosk-model-small-ko-0.22",
    "fr": "vosk-model-small-fr-0.22",
    "de": "vosk-model-small-de-0.15",
    "es": "vosk-model-small-es-0.42",
}

try:
    from vosk import KaldiRecognizer, Model, SetLogLevel  # type: ignore
    SetLogLevel(-1)
except Exception:  # noqa: BLE001
    KaldiRecognizer = None  # type: ignore
    Model = None  # type: ignore

SAMPLE_RATE = 16000
BLOCK_SIZE = 4000  # 0.25 s @16k
SPEECH_RMS = 0.012  # 归一化 RMS 阈值
SILENCE_SEC = 1.0  # 说完后静音多久自动结束
MAX_SECONDS = 20.0

HEADPHONE_HINTS = (
    "headphone", "headset", "earphone", "earbuds", "airpods", "buds",
    "耳机", "耳麦", "edifier", "w820", "wh-", "wf-", "bluetooth", "蓝牙",
)
HANDSFREE_HINTS = (
    "hands-free", "handsfree", "hands free", "免提", "hf-audio", "ag audio",
)
SPEAKER_HINTS = (
    "speaker", "扬声器", "内置扬声", "display audio", "digital output", "digital audio",
    "hdmi", "s/pdif", "realtek", "nvidia high definition", "amd high definition",
)


def _sd_installed() -> bool:
    """只检查模块是否可导入，不初始化 PortAudio（避免启动时触碰蓝牙耳机）。"""
    try:
        return importlib.util.find_spec("sounddevice") is not None
    except Exception:  # noqa: BLE001
        return False


def _get_sd():
    """按需导入 sounddevice；只有真正要录音/查询设备时才加载 PortAudio。"""
    if not _sd_installed():
        raise RuntimeError("sounddevice 未安装")
    try:
        import sounddevice as sd  # type: ignore
        return sd
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"音频设备初始化失败：{exc}") from exc


def _is_handsfree(name: str) -> bool:
    low = str(name or "").lower()
    return any(h in low for h in HANDSFREE_HINTS)


def _is_headphone(name: str) -> bool:
    if _is_handsfree(name):
        return False
    low = str(name or "").lower()
    return any(h in low for h in HEADPHONE_HINTS)


def _is_personal_output(name: str) -> bool:
    """耳机/耳麦/蓝牙免提输出都按个人收听设备保守处理。"""
    return _is_headphone(name) or _is_handsfree(name)


def _is_speaker_output(name: str) -> bool:
    """明确像外放/显示器的名称才按扬声器；识别不了时宁可先按耳机小音量。"""
    low = str(name or "").lower()
    return any(h in low for h in SPEAKER_HINTS)


def default_output_status() -> dict[str, Any]:
    """返回 Windows 当前默认输出设备与类别，供前端选择对应音量。"""
    fallback: dict[str, Any] = {
        "available": False, "mode": "headphone", "name": "", "confirmed": False,
        "headphone": True,
    }
    if not _sd_installed():
        return {**fallback, "error": "sounddevice 未安装"}
    try:
        sd = _get_sd()
        devices = list(sd.query_devices())
        # sounddevice.default.device 的顺序是 (输入, 输出)，不是 (输出, 输入)。
        pair = sd.default.device
        default_in, default_out = int(pair[0]), int(pair[1])
    except Exception as exc:  # noqa: BLE001
        return {**fallback, "error": str(exc)}

    def device_name(index: int) -> str:
        if 0 <= index < len(devices):
            return str(devices[index].get("name") or "").strip()
        return ""

    name = device_name(default_out)
    if not name:
        return {**fallback, "error": "无法读取系统默认输出设备"}
    personal = _is_personal_output(name)
    # 既不像耳机也不像常见外放的设备按耳机保守处理，避免未知设备沿用外放的大增益。
    speaker = (not personal) and _is_speaker_output(name)
    return {
        "available": True,
        "mode": "speaker" if speaker else "headphone",
        "name": name,
        "confirmed": True,
        "headphone": not speaker,
        "input_name": device_name(default_in),
    }


def normalize_lang(lang: Any = "en") -> str:
    raw = str(lang or "en").strip().lower().replace("_", "-")
    base = raw.split("-")[0]
    return base if base in VOSK_MODELS else "en"


def model_dir(lang: Any = "en") -> Path:
    return MODELS_DIR / VOSK_MODELS[normalize_lang(lang)]


def model_ready(lang: Any = "en") -> bool:
    d = model_dir(lang)
    return (d / "am" / "final.mdl").is_file() or (d / "conf" / "model.conf").is_file()


_models: dict[str, Any] = {}


def _load_model(lang: Any = "en"):
    if Model is None:
        raise RuntimeError("语音识别依赖 vosk 未安装，请重新安装依赖")
    base = normalize_lang(lang)
    d = model_dir(base)
    if not model_ready(base):
        raise RuntimeError(f"{base} 语音识别模型尚未安装完成，请稍后再试")
    with _model_lock:
        m = _models.get(base)
        if m is None:
            m = Model(str(d))
            _models[base] = m
        return m


_model_lock = threading.Lock()


def _enumerate_devices(
    devices: list[dict[str, Any]],
    default_out_name: str,
    default_in_name: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """按名称去重收集输出/输出设备，标记默认项。"""
    outputs: list[dict[str, Any]] = []
    inputs: list[dict[str, Any]] = []
    seen_out: set[str] = set()
    seen_in: set[str] = set()
    for idx, d in enumerate(devices):
        name = str(d.get("name") or "").strip()
        api = str(d.get("hostapi") or "")
        if not name:
            continue
        if int(d.get("max_output_channels") or 0) > 0:
            key = name.lower()
            if key not in seen_out:
                seen_out.add(key)
                outputs.append(
                    {
                        "index": idx,
                        "name": name,
                        "channels": int(d.get("max_output_channels") or 0),
                        "samplerate": float(d.get("default_samplerate") or 0),
                        "headphone": _is_headphone(name),
                        "handsfree": _is_handsfree(name),
                        "default": key == default_out_name,
                        "hostapi": api,
                    }
                )
        if int(d.get("max_input_channels") or 0) > 0:
            key = name.lower()
            if key not in seen_in:
                seen_in.add(key)
                inputs.append(
                    {
                        "index": idx,
                        "name": name,
                        "channels": int(d.get("max_input_channels") or 0),
                        "samplerate": float(d.get("default_samplerate") or 0),
                        "headphone": _is_headphone(name),
                        "handsfree": _is_handsfree(name),
                        "default": key == default_in_name,
                        "hostapi": api,
                    }
                )

    return outputs, inputs


def _pick_output(items: list[dict[str, Any]], default_idx: int) -> str:
    for it in items:
        if it["headphone"]:
            return it["name"]
    for it in items:
        if it["default"] and not it["handsfree"]:
            return it["name"]
    for it in items:
        if not it["handsfree"]:
            return it["name"]
    return items[0]["name"] if items else ""

def _pick_input(items: list[dict[str, Any]], default_idx: int) -> str:
    # 输入优先内置麦克风：耳机/耳麦输入在蓝牙下常把耳切到通话模式，导致断连重连
    for it in items:
        if ("麦克风" in it["name"] or "microphone" in it["name"].lower() or "mic" in it["name"].lower()) \
                and not it["headphone"] and not it["handsfree"]:
            return it["name"]
    for it in items:
        if it["default"] and not it["headphone"] and not it["handsfree"]:
            return it["name"]
    for it in items:
        if not it["headphone"] and not it["handsfree"]:
            return it["name"]
    return ""



def list_devices() -> dict[str, Any]:
    """返回输入/输出设备列表：输出优先耳机，输入优先内置麦克风。"""
    if not _sd_installed():
        return {
            "available": False,
            "outputs": [],
            "inputs": [],
            "auto_output": "",
            "auto_input": "",
            "headphones_detected": False,
            "error": "sounddevice 未安装",
        }
    outputs: list[dict[str, Any]] = []
    inputs: list[dict[str, Any]] = []
    try:
        sd = _get_sd()
        devices = list(sd.query_devices())
        pair = sd.default.device
        default_in, default_out = int(pair[0]), int(pair[1])
    except Exception as exc:  # noqa: BLE001
        return {
            "available": False,
            "outputs": [],
            "inputs": [],
            "auto_output": "",
            "auto_input": "",
            "headphones_detected": False,
            "error": str(exc),
        }

    def default_name(index: int) -> str:
        if 0 <= index < len(devices):
            return str(devices[index].get("name") or "").strip().lower()
        return ""

    default_out_name = default_name(default_out)
    default_in_name = default_name(default_in)
    outputs, inputs = _enumerate_devices(devices, default_out_name, default_in_name)

    return {
        "available": True,
        "outputs": outputs,
        "inputs": inputs,
        "auto_output": _pick_output(outputs, default_out),
        "auto_input": _pick_input(inputs, default_in),
        "headphones_detected": any(x["headphone"] for x in outputs) or any(x["headphone"] for x in inputs),
    }




def resolve_input_device(preferred: Any = "") -> int | None:
    """把设备名称（或 auto/空）解析成 sounddevice 设备索引；auto 选内置麦克风。"""
    sd = _get_sd()
    pref = str(preferred or "").strip()
    try:
        devices = list(sd.query_devices())
        default_in = sd.default.device[1]
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"无法读取音频设备：{exc}") from exc
    if pref and pref not in ("auto", "default"):
        for idx, d in enumerate(devices):
            if int(d.get("max_input_channels") or 0) > 0 and str(d.get("name") or "") == pref:
                return idx
        # 宽松匹配：包含即可
        low = pref.lower()
        for idx, d in enumerate(devices):
            if int(d.get("max_input_channels") or 0) > 0 and (low in str(d.get("name") or "").lower()):
                return idx
    if not pref or pref in ("auto", "default"):
        info = list_devices()
        auto_name = str(info.get("auto_input") or "").strip()
        if auto_name:
            for idx, d in enumerate(devices):
                if int(d.get("max_input_channels") or 0) > 0 and str(d.get("name") or "") == auto_name:
                    return idx
        for idx, d in enumerate(devices):
            name = str(d.get("name") or "")
            if int(d.get("max_input_channels") or 0) > 0 and not _is_headphone(name) and not _is_handsfree(name):
                return idx
    return int(default_in) if default_in is not None and default_in >= 0 else None


def _rms(data: bytes) -> float:
    samples = array.array("h")
    samples.frombytes(data)
    if not samples:
        return 0.0
    total = 0.0
    for x in samples:
        total += float(x) * float(x)
    return math.sqrt(total / len(samples)) / 32768.0


class _Session:
    def __init__(self, device: int | None, auto_stop: bool, lang: str = "en", record: bool = False) -> None:
        self.id = f"{int(time.time() * 1000)}"
        self.device = device
        self.auto_stop = auto_stop
        self.active = True
        self.done = False
        self.text = ""
        self.partial = ""
        self.error = ""
        self.started_at = time.time()
        self.duration = 0.0
        self.lang = lang
        self.record = record
        self.recording_id = ""
        self.words: list[dict[str, Any]] = []
        self.audio_url = ""
        self.stop_evt = threading.Event()
        self.thread: threading.Thread | None = None


_lock = threading.Lock()
_session: _Session | None = None
_state_lock = threading.Lock()


def _snapshot(sess: _Session | None) -> dict[str, Any]:
    if sess is None:
        return {
            "active": False,
            "done": False,
            "text": "",
            "partial": "",
            "error": "",
            "duration": 0.0,
            "lang": normalize_lang(_session.lang if _session else "en"),
            "model_ready": model_ready(_session.lang if _session else "en"),
            "available": _sd_installed(),
            "recording_id": "",
            "audio_url": "",
            "words": [],
        }
    return {
        "id": sess.id,
        "active": sess.active,
        "done": sess.done,
        "text": sess.text,
        "partial": sess.partial,
        "error": sess.error,
        "duration": round(sess.duration, 2),
        "lang": sess.lang,
        "model_ready": model_ready(sess.lang),
        "available": _sd_installed(),
        "recording_id": sess.recording_id,
        "audio_url": sess.audio_url,
        "words": [dict(w) for w in sess.words],
    }


def _run_session(sess: _Session, device: int | None, auto_stop: bool) -> None:
    try:
        model = _load_model(sess.lang)
        sd = _get_sd()
        rec = KaldiRecognizer(model, SAMPLE_RATE)
        try:
            rec.SetWords(True)
        except Exception:  # noqa: BLE001
            pass
        chunks: list[str] = []
        words: list[dict[str, Any]] = []
        raw_audio = bytearray()
        speech_seen = False
        speech_frames = 0
        silent_frames = 0
        max_frames = int(MAX_SECONDS / (BLOCK_SIZE / SAMPLE_RATE))
        no_speech_limit = int(8.0 / (BLOCK_SIZE / SAMPLE_RATE))
        silence_limit = int(SILENCE_SEC / (BLOCK_SIZE / SAMPLE_RATE))
        kwargs: dict[str, Any] = {
            "samplerate": SAMPLE_RATE,
            "blocksize": BLOCK_SIZE,
            "dtype": "int16",
            "channels": 1,
        }
        if device is not None:
            kwargs["device"] = device
        with sd.RawInputStream(**kwargs) as stream:
            frames = 0
            while not sess.stop_evt.is_set() and frames < max_frames:
                data, _overflowed = stream.read(BLOCK_SIZE)
                raw = bytes(data)
                raw_audio.extend(raw)
                frames += 1
                sess.duration = frames * (BLOCK_SIZE / SAMPLE_RATE)
                level = _rms(raw)
                if level >= SPEECH_RMS:
                    speech_seen = True
                    speech_frames += 1
                    silent_frames = 0
                else:
                    if speech_seen:
                        silent_frames += 1
                if rec.AcceptWaveform(raw):
                    try:
                        partial_result = json.loads(rec.Result())
                    except Exception:  # noqa: BLE001
                        partial_result = {}
                    chunk = partial_result.get("text", "")
                    if chunk:
                        chunks.append(chunk)
                        sess.text = " ".join(chunks).strip()
                    for w in (partial_result.get("result") or []):
                        words.append(_norm_word(w))
                else:
                    try:
                        sess.partial = json.loads(rec.PartialResult()).get("partial", "")
                    except Exception:  # noqa: BLE001
                        sess.partial = ""
                if auto_stop and speech_seen and speech_frames >= 2 and silent_frames >= silence_limit:
                    break
                if auto_stop and not speech_seen and frames >= no_speech_limit:
                    break
            try:
                final = json.loads(rec.FinalResult())
                tail = final.get("text", "")
                for w in (final.get("result") or []):
                    words.append(_norm_word(w))
            except Exception:  # noqa: BLE001
                tail = ""
            if tail:
                chunks.append(tail)
        sess.text = " ".join(chunks).strip()
        sess.partial = ""
        sess.words = [w for w in words if w.get("word")]
        if sess.record and raw_audio:
            rid = uuid.uuid4().hex[:20]
            SPEAKING_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
            wav_path = SPEAKING_AUDIO_DIR / f"{rid}.wav"
            with wave.open(str(wav_path), "wb") as wav:
                wav.setnchannels(1)
                wav.setsampwidth(2)
                wav.setframerate(SAMPLE_RATE)
                wav.writeframes(bytes(raw_audio))
            sess.recording_id = rid
            sess.audio_url = f"/api/voice/recordings/{rid}.wav"
    except Exception as exc:  # noqa: BLE001
        sess.error = str(exc) or exc.__class__.__name__
    finally:
        sess.active = False
        sess.done = True


def _norm_word(w: Any) -> dict[str, Any]:
    if not isinstance(w, dict):
        return {}
    try:
        conf = round(float(w.get("conf", 0.0)), 3)
        start = round(float(w.get("start", 0.0)), 3)
        end = round(float(w.get("end", 0.0)), 3)
    except (TypeError, ValueError):
        conf, start, end = 0.0, 0.0, 0.0
    return {"word": str(w.get("word") or "").strip(), "conf": max(0.0, min(1.0, conf)), "start": start, "end": max(start, end)}


_REC_RE = re.compile(r"^[a-f0-9]{20}$")


def recording_path(rid: str) -> Path | None:
    if not rid or not _REC_RE.match(rid):
        return None
    p = SPEAKING_AUDIO_DIR / f"{rid}.wav"
    return p if p.is_file() else None


def start_listen(device: Any = "", auto_stop: bool = True, lang: Any = "en", record: bool = False) -> dict[str, Any]:
    global _session
    if not _sd_installed():
        raise RuntimeError("语音输入依赖 sounddevice 未安装")
    base = normalize_lang(lang)
    if not model_ready(base):
        raise RuntimeError(f"{base} 语音识别模型尚未安装完成，请稍后再试")
    idx = resolve_input_device(device)
    if idx is None:
        raise RuntimeError("没有可用的麦克风设备")
    # 结束上一段
    with _lock:
        old = _session
        if old is not None and old.active:
            old.stop_evt.set()
            if old.thread is not None:
                old.thread.join(timeout=1.2)
        sess = _Session(idx, auto_stop, base, record)
        _session = sess
        t = threading.Thread(target=_run_session, args=(sess, idx, auto_stop), name="ds-voice-listen", daemon=True)
        sess.thread = t
        t.start()
    time.sleep(0.15)
    return _snapshot(sess)


def stop_listen(wait_sec: float = 2.0) -> dict[str, Any]:
    with _lock:
        sess = _session
        if sess is None:
            return _snapshot(None)
        if sess.active:
            sess.stop_evt.set()
            t = sess.thread
        else:
            t = None
    if t is not None:
        t.join(timeout=wait_sec)
    with _lock:
        return _snapshot(_session)


def listen_status() -> dict[str, Any]:
    with _lock:
        return _snapshot(_session)
