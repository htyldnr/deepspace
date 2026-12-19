# -*- coding: utf-8 -*-
"""Local, offline pronunciation *reference* from acoustic models + G2P.

Boundary of the evidence (important):
  * We run a phoneme/kana/jamo recognizer on the learner's recording and align
    what it heard with the expected reading of the dialogue transcript.
  * Scores are machine listening-match reference values, not calibrated grades
    from a human examiner. Transcript errors, microphone noise, accents and
    model domain mismatch can all change the result. Reports say so visibly.
  * en/fr/de/es share a multilingual eSpeak-phone Wav2Vec2 model; Japanese uses
    WavLM dual CTC (kana + phones); Korean uses a Wav2Vec2 jamo model plus a
    rule-based standard-reading G2P. No model is presented as judging a
    language it was not trained on.
"""
from __future__ import annotations

import importlib
import json
import math
import os
import re
import sys
import threading
import unicodedata
import wave
from pathlib import Path
from typing import Any

from app.core.config import RESOURCES_DIR

MODEL_DIR = RESOURCES_DIR / "pronunciation" / "models"
VENDOR_DIR = RESOURCES_DIR / "pronunciation" / "vendor"
SUPPORTED_LANGS = ("en", "ja", "ko", "fr", "de", "es")
PHONE_LANGS = {"en": "en-us", "fr": "fr-fr", "de": "de", "es": "es"}
KIND_BY_LANG = {"en": "phones", "fr": "phones", "de": "phones", "es": "phones", "ja": "ja", "ko": "ko"}
LANG_NAMES = {"en": "英语", "ja": "日语", "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语"}
ENGINE_LABEL = "本地多语种听辨引擎：en/fr/de/es 共用多语种 Wav2Vec2 音素识别，ja 为 WavLM 假名模型，ko 为 Wav2Vec2 字母音素识别"

_lock = threading.RLock()
_runtimes: dict[str, Any] = {}
_meta: dict[str, dict[str, Any]] = {}
_vendor_done = False


class PronunciationUnavailable(RuntimeError):
    """The local engine or a language model is not installed."""


def normalize_lang(value: Any) -> str:
    raw = str(value or "").strip().lower().replace("_", "-")
    base = raw.split("-")[0]
    return base if base in SUPPORTED_LANGS else ""


def model_ready(lang: Any) -> bool:
    kind = KIND_BY_LANG.get(normalize_lang(lang))
    if not kind:
        return False
    d = MODEL_DIR / kind
    need = ["model.onnx", "vocab.json"]
    if kind == "ja":
        need = ["model.onnx", "kana_vocab.json", "phoneme_vocab.json"]
    return all((d / n).is_file() for n in need)


def _load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _add_vendor_paths() -> None:
    """Packaged releases carry the native CPU runtimes next to the models."""
    global _vendor_done
    if _vendor_done:
        return
    _vendor_done = True
    if VENDOR_DIR.is_dir():
        p = str(VENDOR_DIR)
        if p not in sys.path:
            sys.path.insert(0, p)
        for dll_dir in (
            VENDOR_DIR / "onnxruntime" / "capi",
            VENDOR_DIR / "espeakng_loader",
            VENDOR_DIR / "pyopenjtalk",
        ):
            if dll_dir.is_dir() and hasattr(os, "add_dll_directory"):
                try:
                    os.add_dll_directory(str(dll_dir))
                except OSError:
                    pass


def _load_session(kind: str):
    _add_vendor_paths()
    d = MODEL_DIR / kind
    path = d / "model.onnx"
    if not path.is_file():
        raise PronunciationUnavailable(f"缺少 {kind} 发音模型文件")
    try:
        ort = importlib.import_module("onnxruntime")
    except Exception as exc:  # noqa: BLE001
        raise PronunciationUnavailable("本地发音识别运行时 onnxruntime 未安装") from exc
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = max(1, min(4, os.cpu_count() or 2))
    opts.inter_op_num_threads = 1
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    try:
        sess = ort.InferenceSession(str(path), sess_options=opts, providers=["CPUExecutionProvider"])
    except Exception as exc:  # noqa: BLE001
        raise PronunciationUnavailable(f"{kind} 发音模型加载失败：{exc}") from exc
    return sess


def _get_runtime(lang: str) -> tuple[Any, dict[str, Any]]:
    kind = KIND_BY_LANG[lang]
    with _lock:
        if kind not in _runtimes:
            sess = _load_session(kind)
            d = MODEL_DIR / kind
            if kind == "ja":
                meta = {
                    "session": sess,
                    "kana": {int(v): k for k, v in _load_json(d / "kana_vocab.json").items()},
                    "phonemes": {int(v): k for k, v in _load_json(d / "phoneme_vocab.json").items()},
                }
            elif kind == "ko":
                meta = {"session": sess, "vocab": {int(v): k for k, v in _load_json(d / "vocab.json").items()}}
            else:
                meta = {"session": sess, "vocab": {int(v): k for k, v in _load_json(d / "vocab.json").items()}}
            _runtimes[kind] = meta
            _meta[kind] = meta
        return _runtimes[kind], _meta[kind]


def _read_wav(path: Path) -> tuple[list[float], int]:
    """Read PCM WAV to mono float32 in [-1, 1] without ffmpeg."""
    import numpy as np

    with wave.open(str(path), "rb") as w:
        channels = w.getnchannels()
        width = w.getsampwidth()
        sr = w.getframerate()
        frames = w.readframes(w.getnframes())
    if channels < 1 or width not in (1, 2, 3, 4) or sr < 8000 or sr > 192000:
        raise ValueError("不支持的录音 WAV 格式")
    if width == 2:
        a = np.frombuffer(frames, dtype="<i2").astype("float32") / 32768.0
    elif width == 1:
        a = (np.frombuffer(frames, dtype=np.uint8).astype("float32") - 128.0) / 128.0
    elif width == 3:
        raw = np.frombuffer(frames, dtype=np.uint8).reshape(-1, 3).astype("int32")
        x = raw[:, 0] | (raw[:, 1] << 8) | (raw[:, 2] << 16)
        x = np.where(x & 0x800000, x - 0x1000000, x)
        a = x.astype("float32") / 8388608.0
    else:
        a = np.frombuffer(frames, dtype="<i4").astype("float32") / 2147483648.0
    if channels > 1:
        a = a.reshape(-1, channels).mean(axis=1)
    if sr != 16000 and len(a):
        # Band-limited resampling for 44.1/48 kHz uploads; already-16k mic
        # recordings pass through untouched.
        if sr % 16000 == 0 or 16000 % sr == 0:
            from math import gcd
            g = gcd(int(sr), 16000)
            up, down = 16000 // g, int(sr) // g
            try:
                from scipy.signal import resample_poly
                a = resample_poly(a, up, down).astype("float32")
            except Exception:  # noqa: BLE001
                pass
        if len(a) != int(round(len(a) * 16000 / sr)):
            n_out = max(1, int(round(len(a) * 16000 / sr)))
            xp = np.arange(n_out) * (sr / 16000.0)
            a = np.interp(xp, np.arange(len(a)), a).astype("float32")
    return a.astype("float32").ravel(), 16000


def _tokens_from_logits(logits, inv: dict[int, str], blank: int | set[int]) -> list[str]:
    """CTC greedy collapse; blanks, sentence markers and unknown are dropped."""
    import numpy as np
    ids = np.argmax(logits[0], axis=-1).tolist()
    out: list[str] = []
    prev = None
    blanks = blank if isinstance(blank, set) else {blank}
    for idx in ids:
        if idx != prev and idx not in blanks:
            tok = inv.get(int(idx), "")
            if tok and not re.fullmatch(r"<[^>]+>|\[[^\]]+\]", str(tok)):
                out.append(str(tok))
        prev = idx
    return out


def _infer(lang: str, wav) -> dict[str, Any]:
    import numpy as np
    kind = KIND_BY_LANG[lang]
    meta, _ = _get_runtime(lang)
    sess = meta["session"]
    a = np.asarray(wav, dtype="float32")
    # Standard Wav2Vec2 feature normalisation: makes microphone gain neutral.
    if a.size:
        a = (a - float(a.mean())) / (float(a.std()) + 1e-7)
    x = a.astype("float32")[None, :]
    feeds = {sess.get_inputs()[0].name: x}
    names = [o.name for o in sess.get_outputs()]
    outs = sess.run(None, feeds)
    if kind == "ja":
        by = dict(zip(names, outs))
        kana_logits = by.get("kana_logits", outs[0])
        phone_logits = by.get("phoneme_logits", outs[1] if len(outs) > 1 else None)
        kana_inv = meta["kana"]
        blank_k = int(next((i for i, s in kana_inv.items() if s == "<blank>"), 0))
        kana = _tokens_from_logits(kana_logits, kana_inv, blank_k)
        phones = []
        if phone_logits is not None:
            pinv = meta["phonemes"]
            bp = int(next((i for i, s in pinv.items() if s == "<blank>"), 0))
            phones = _tokens_from_logits(phone_logits, pinv, bp)
        return {"tokens": kana, "phones": phones, "kind": "kana"}
    inv = meta["vocab"]
    blank = 53 if kind == "ko" else 0
    if kind == "ko":
        # 51 is a word delimiter, 52 [UNK], 53 [PAD]/blank in this checkpoint.
        tokens = _tokens_from_logits(outs[0], inv, {51, 52, 53})
        return {"tokens": [t for t in tokens if t.strip()], "kind": "jamo"}
    return {"tokens": _tokens_from_logits(outs[0], inv, {0, 1, 2, 3}), "kind": "phones"}


def _phoneme_groups(text: str, lang: str) -> list[str]:
    """Return eSpeak phone groups; each group is one spoken word/phrase."""
    _add_vendor_paths()
    try:
        import espeakng_loader
        from phonemizer import phonemize
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        from phonemizer.separator import Separator
    except Exception as exc:  # noqa: BLE001
        raise PronunciationUnavailable("eSpeak 音素转换组件缺失") from exc
    try:
        EspeakWrapper.set_library(str(espeakng_loader.get_library_path()))
        dp = espeakng_loader.get_data_path()
        EspeakWrapper.set_data_path(str(dp))
        raw = phonemize(
            unicodedata.normalize("NFC", text), language=PHONE_LANGS[lang], backend="espeak",
            strip=True, preserve_punctuation=False, with_stress=False,
            separator=Separator(phone=" ", word=" | "),
        )
    except Exception as exc:  # noqa: BLE001
        raise PronunciationUnavailable(f"eSpeak 音素转换失败：{exc}") from exc
    return [g.strip() for g in str(raw or "").split("|") if g.strip()]


def _kata_to_hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if 0x30A1 <= ord(c) <= 0x30F6 else c for c in s)


def _canon(tok: str) -> str:
    t = unicodedata.normalize("NFC", str(tok))
    t = t.replace("g", "ɡ").replace(":", "ː").replace("'", "ˈ")
    return t.strip()


def _display_word(token: str) -> str:
    """Strip sentence punctuation from a display/retry token, keeping inner marks."""
    return re.sub(r"^[^\w\u3040-\u30ff\uac00-\ud7af]+|[^\w\u3040-\u30ff\uac00-\ud7af]+$", "", str(token or "")).strip()


def _expected_units(lang: str, text: str) -> list[dict[str, Any]]:
    """Expected acoustic units grouped into display words. Never invents content."""
    text = unicodedata.normalize("NFC", str(text or "")).strip()
    if not text:
        return []
    if lang in PHONE_LANGS:
        groups = _phoneme_groups(text, lang)
        originals = [x for x in re.split(r"\s+", text) if x]
        use_orig = len(originals) == len(groups)
        words = []
        pairs: list[tuple[str, str]] = []
        if use_orig:
            pairs = [(originals[i], g) for i, g in enumerate(groups)]
        else:
            # eSpeak may split hyphenated words ("Pouvez-vous") or keep a
            # token for punctuation. Re-run per token in that uncommon case
            # so every retry target is a real learner-facing word, never a
            # phoneme fragment such as "m ə".
            for original in originals:
                display = _display_word(original)
                if not re.search(r"[A-Za-zÀ-ÖØ-öø-ÿß]", display):
                    continue
                try:
                    parts = _phoneme_groups(original, lang)
                except PronunciationUnavailable:
                    parts = []
                if parts:
                    pairs.append((display, " | ".join(parts)))
            # If even the fallback produced nothing, retain the full-sentence
            # phone groups for diagnosis but never fabricate a target word.
            if not pairs:
                pairs = [(_display_word(g), g) for g in groups]
        for original, g in pairs:
            display = _display_word(original) or original
            toks = [_canon(t) for t in g.split() if _canon(t)]
            if not toks:
                continue
            words.append({"word": display, "reading": g, "tokens": toks})
        return words
    if lang == "ja":
        try:
            _add_vendor_paths()
            import pyopenjtalk
            pairs = pyopenjtalk.g2p_mapping(text)
        except Exception as exc:  # noqa: BLE001
            raise PronunciationUnavailable(f"日语读音转换失败：{exc}") from exc
        words = []
        for item in pairs or []:
            if not isinstance(item, dict):
                continue
            surface = _display_word(str(item.get("surface") or item.get("orig") or ""))
            pron = unicodedata.normalize("NFKC", str(item.get("pron") or ""))
            if not surface or not pron or re.fullmatch(r"[\s、。，．！？!?.,・…「」『』（）()【】\[\]ー〜~]+", surface):
                continue
            hira = _kata_to_hira(pron)
            toks = [c for c in hira if c in "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゃゅょっぁぃぅぇぉー"]
            if toks:
                words.append({"word": surface, "reading": "".join(toks), "tokens": toks})
        return words
    if lang == "ko":
        from app.infra import korean_g2p
        words = []
        for original in str(text).split():
            # Evaluate only the Hangul portions; foreign names/brand spellings are not
            # silently converted into guessed Korean readings.
            original = _display_word(original)
            read = korean_g2p.pronounce(original)
            if not read:
                continue
            toks = korean_g2p.jamo_sequence(read)
            if toks:
                words.append({"word": original, "reading": read, "tokens": toks})
        return words
    return []


def _align(expected: list[str], observed: list[str]) -> dict[str, Any]:
    """Levenshtein alignment; returns per-expected attribution and edit counts."""
    n, m = len(expected), len(observed)
    if n == 0:
        return {"score": 0, "distance": 0, "matches": 0, "pairs": [], "extra": list(observed)}
    # Keep memory bounded even for unusually long noise bursts.
    if m > 1200:
        observed = observed[:1200]
        m = len(observed)
    dp = list(range(m + 1))
    back: list[bytearray] = [bytearray(m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        prev = dp
        dp = [i] + [0] * m
        exp = expected[i - 1]
        for j in range(1, m + 1):
            sub = prev[j - 1] + (0 if exp == observed[j - 1] else 1)
            dele = prev[j] + 1
            ins = dp[j - 1] + 1
            best = sub
            op = 0
            if ins < best:
                best, op = ins, 1
            if dele < best:
                best, op = dele, 2
            dp[j] = best
            back[i][j] = op
    dist = dp[m]
    pairs = [None] * n
    extra: list[str] = []
    i, j = n, m
    while i > 0 or j > 0:
        if i == 0:
            extra.append(observed[j - 1])
            j -= 1
            continue
        if j == 0:
            pairs[i - 1] = {"expected": expected[i - 1], "heard": "", "op": "missing"}
            i -= 1
            continue
        op = back[i][j]
        if op == 0:
            same = expected[i - 1] == observed[j - 1]
            pairs[i - 1] = {
                "expected": expected[i - 1], "heard": observed[j - 1],
                "op": "match" if same else "different",
            }
            i -= 1
            j -= 1
        elif op == 1:
            extra.append(observed[j - 1])
            j -= 1
        else:
            pairs[i - 1] = {"expected": expected[i - 1], "heard": "", "op": "missing"}
            i -= 1
    extra.reverse()
    matches = sum(1 for p in pairs if p and p["op"] == "match")
    score = int(round(100 * max(0.0, 1.0 - dist / max(n, m, 1))))
    return {"score": score, "distance": dist, "matches": matches, "pairs": pairs, "extra": extra}


def evaluate_wav(path: Path | str, text: str, lang: str) -> dict[str, Any]:
    """Evaluate one learner WAV against the expected reading of `text`.

    Returns a plain JSON-compatible dict with a status; never raises for bad
    recordings and never returns a made-up score when evidence is missing.
    """
    lang = normalize_lang(lang)
    if not lang:
        return {"status": "unsupported", "available": False, "score": None, "message": "该语种暂未接入发音听辨参考"}
    if not model_ready(lang):
        return {"status": "model_missing", "available": False, "score": None, "message": f"{LANG_NAMES[lang]}发音模型尚未安装，本轮不评分"}
    try:
        words = _expected_units(lang, text)
    except PronunciationUnavailable as exc:
        return {"status": "g2p_unavailable", "available": False, "score": None, "message": str(exc)}
    if not words:
        return {"status": "no_target", "available": False, "score": None, "message": "本轮没有可评测的目标语读音（如仅汉字、符号或混合非目标语）"}
    p = Path(path)
    try:
        wav, sr = _read_wav(p)
    except Exception:  # noqa: BLE001
        return {"status": "bad_audio", "available": False, "score": None, "message": "录音文件无法读取，本轮不评分"}
    import numpy as np
    duration = round(len(wav) / sr, 2)
    rms = float(np.sqrt(np.mean(np.square(wav)))) if len(wav) else 0.0
    if duration < 0.25:
        return {"status": "too_short", "available": False, "score": None, "duration": duration, "message": "录音太短，无法可靠听辨"}
    if rms < 0.004:
        return {"status": "silence", "available": False, "score": None, "duration": duration, "message": "录音接近静音，没有可评测的语音"}
    if duration > 45:
        wav = wav[: sr * 45]
    try:
        heard = _infer(lang, wav)
    except PronunciationUnavailable as exc:
        return {"status": "engine_unavailable", "available": False, "score": None, "duration": duration, "message": str(exc)}
    except Exception as exc:  # noqa: BLE001
        return {"status": "inference_error", "available": False, "score": None, "duration": duration, "message": f"发音听辨未完成：{exc}"}
    expected: list[str] = []
    spans: list[tuple[int, int, dict[str, Any]]] = []
    for w in words:
        start = len(expected)
        expected.extend(w["tokens"])
        spans.append((start, len(expected), w))
    observed = heard.get("tokens") or []
    if not observed:
        return {"status": "no_speech", "available": False, "score": None, "duration": duration, "message": "模型没有从录音中识别出语音"}
    al = _align(expected, observed)
    pairs = al["pairs"]
    out_words: list[dict[str, Any]] = []
    focus: list[dict[str, Any]] = []
    for start, end, w in spans:
        n = end - start
        matched = sum(1 for idx in range(start, end) if pairs[idx] and pairs[idx]["op"] == "match")
        ws = int(round(100 * matched / max(1, n)))
        bad = []
        for idx in range(start, end):
            pair = pairs[idx]
            if pair and pair["op"] != "match":
                bad.append({"expected": pair["expected"], "heard": pair["heard"], "issue": "missing" if not pair["heard"] else "changed"})
        item = {
            "turn": 0, "word": w["word"], "reading": w["reading"], "score": ws,
            "status": "good" if ws >= 80 else "check",
            "expected_units": n, "matched_units": matched,
            "differences": bad[:12],
        }
        out_words.append(item)
        if ws < 80:
            focus.append(item)
    focus.sort(key=lambda x: (x["score"], -x["expected_units"]))
    # Phones are optional supplementary detail; Japanese kana is the scoring head.
    phones = heard.get("phones") or []
    return {
        "status": "ok", "available": True, "score": al["score"], "duration": duration,
        "expected_count": len(expected), "heard_count": len(observed),
        "words": out_words, "focus": focus[:4],
        "expected_preview": " ".join(expected[:80]), "heard_preview": " ".join(observed[:80]),
        "phones_preview": " ".join(phones[:80]) if phones else "",
        "message": "本地模型听辨匹配度（参考），不等同人工发音鉴定",
    }


def summarize_turn_results(results: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate evaluated turns into the report's pronunciation section."""
    turns = [r for r in results if isinstance(r, dict)]
    ok = [r for r in turns if r.get("available") and isinstance(r.get("score"), (int, float))]
    base = {
        "engine": ENGINE_LABEL,
        "label": "发音评估：未执行",
        "score": None,
        "scores": {},
        "turns": turns,
        "focus": [],
    }
    if not ok:
        msgs: list[str] = []
        for r in turns:
            m = str(r.get("message") or "")
            if m and m not in msgs:
                msgs.append(m)
        if not turns:
            msgs = ["本次没有可用于发音听辨的录音。文字发言只进入表达复盘，不评价发音。"]
        base.update({
            "available": False, "status": next((r.get("status") for r in turns if r.get("status")), "no_recording"),
            "message": "；".join(msgs[:2]) + ("（参考分只基于录音中的声学证据；不把识别置信度当作发音分。）" if msgs else ""),
        })
        return base
    total_w = sum(int(r.get("expected_count") or 0) for r in ok)
    weighted = sum(float(r["score"]) * int(r.get("expected_count") or 0) for r in ok) / max(1, total_w)
    # Conventional half-up rounding: 92.5 reference points -> 93, not banker's 92.
    score = max(0, min(100, int(weighted + 0.5)))
    good = sum(1 for r in ok for w in r.get("words") or [] if w.get("status") == "good")
    all_words = sum(len(r.get("words") or []) for r in ok)
    band = "听辨清晰" if score >= 85 else "基本可辨" if score >= 70 else "部分音需要再练" if score >= 50 else "与转写的预期读音差异较大"
    score_map = {"pronunciation_reference": score}
    focus: list[dict[str, Any]] = []
    for r in ok:
        for w in r.get("focus") or []:
            focus.append({
                "turn": r.get("turn", 0), "word": w.get("word"), "reading": w.get("reading"),
                "score": w.get("score"), "differences": w.get("differences") or [],
                "audio_url": r.get("audio_url") or "",
            })
    focus.sort(key=lambda x: (int(x.get("score") or 0), -len(str(x.get("word") or ""))))
    skipped = [r for r in turns if not r.get("available")]
    msg = (
        f"本地听辨引擎在 {len(ok)} 轮录音上给出参考分 {score}/100（{band}）。"
        f"约 {good}/{all_words} 个词段的音素/假名/字母音素与转写预期吻合。"
        "这是“机器听到的音”与文本读音的匹配度，不是人工发音等级；转写误差、口音、麦克风和模型训练范围都会影响结果，请结合原音回放判断。"
    )
    if skipped:
        msg += f" 另有 {len(skipped)} 段录音未出分：{skipped[0].get('message') or '证据不足'}。"
    base.update({
        "available": True, "status": "ok", "score": score, "scores": score_map,
        "label": f"发音清晰度（参考）：{score} · {band}",
        "band": band, "message": msg, "focus": focus[:6], "evaluated_turns": len(ok),
        "skipped_turns": len(skipped),
    })
    return base
