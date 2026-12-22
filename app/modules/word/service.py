# -*- coding: utf-8 -*-
"""单词模块业务逻辑层：规则都在这里，router 只收参数返回结果。"""
from __future__ import annotations

import json
import random
import re
from datetime import datetime

from app.common.utils import clamp, day_shift, json_loads, today_local
from app.core.database import connect_ecdict
from app.infra import audio
from textproc import lemma_candidates

from . import repository
from .models import BookSettings, ModuleSettings

# 词性显示（前端 POS_CN 的标签）
POS_DISPLAY = {
    "noun": "n.", "verb": "v.", "adj": "adj.", "adv": "adv.",
    "num": "num.", "art": "art.", "prep": "prep.", "conj": "conj.",
    "pron": "pron.", "interj": "interj.", "aux": "aux.",
    "phrase": "phr.", "abbr": "abbr.",
}
POS_WORDS = set(POS_DISPLAY)
# ECDICT pos 字段的代码含义：n 名词 v 动词 a/j 形容词 r 副词 p 代词
# c 连词 i 介词 u 感叹词 m 数词 t 冠词 d 冠词/限定词
POS_CODES = {
    "n": "noun", "v": "verb", "a": "adj", "j": "adj", "r": "adv",
    "p": "pron", "c": "conj", "i": "prep", "u": "interj", "m": "num",
    "t": "art", "d": "art",
}
_MEAN_LABEL_RE = re.compile(r"^\s*([A-Za-z]{1,6}\.)\s*(.+)$")
_ABBR_RE = re.compile(
    r"^(?:[A-Z]{2,8}|(?:[A-Za-z]\.){2,}[A-Za-z]?\.?|[A-Za-z]{1,6}\.)$"
)


# ---------------------------------------------------------------------------
# 词条组装辅助
# ---------------------------------------------------------------------------

def _wrap_phonetic(p) -> str:
    text = str(p or "").strip()
    if not text:
        return ""
    if text.startswith("/"):
        return text
    return f"/{text}/"


def _pos_label(pos: str) -> str:
    """词性标签；未知词性不冒充名词，退回中性说明。"""
    return POS_DISPLAY.get(pos, "释义")


def _dominant_pos(pos_text, word="") -> str:
    """把 ECDICT 的 `n:4/v:96` 或英文键归一成前端用词。

    ECDICT 对词组、缩写、专名和许多屈折形式不标词性（pos 为空）。
    空词性先按词头形状区分 phrase/abbr，其余保留为空，不再一律回退 noun。
    """
    text = str(pos_text or "").strip().lower()
    if not text:
        head = str(word or "").strip()
        if any(ch.isspace() for ch in head):
            return "phrase"
        if _ABBR_RE.match(head):
            return "abbr"
        return ""
    if text in POS_WORDS:
        return text
    best, best_weight = "", -1.0
    for part in text.replace(" ", "").split("/"):
        if not part:
            continue
        code, _, weight = part.partition(":")
        try:
            w = float(weight) if weight else 1.0
        except ValueError:
            w = 1.0
        key = POS_CODES.get(code[:1], None) or POS_CODES.get(code, None)
        if key is None:
            code_map = {"aux": "aux", "adj": "adj", "adv": "adv"}
            key = code_map.get(code)
            if key is None:
                continue
        if w > best_weight:
            best, best_weight = key, w
    return best


def _clean_means(translation, pos="noun"):
    """把 ECDICT 的 translation 文本转成前端要的 [[标签, 释义], ...]。"""
    text = str(translation or "").strip()
    if not text:
        return []
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("["):
            continue
        line = re.sub(r"\[[^\]]*\]", "", line).strip()
        if not line:
            continue
        m = _MEAN_LABEL_RE.match(line)
        if m:
            label, body = m.group(1), m.group(2)
        else:
            label, body = _pos_label(pos), line
        body = body.replace(",", "；").replace("，", "；")
        body = re.sub(r"[；;]\s*", "；", body).strip("；; ")
        if body:
            out.append([label, body])
        if len(out) >= 6:
            break
    return out


def _json_list(value):
    val = json_loads(value, [])
    return val if isinstance(val, list) else []


def _book_words(con, book_id):
    """返回 (words[[w,uk,m,pos,lv],...], extras{word:{uk,us,means,ex,ph,syn}})。"""
    rows = repository.list_book_word_rows(con, book_id)
    words, extras = [], {}
    for r in rows:
        word = r["word"]
        uk = _wrap_phonetic(r["phonetic_uk"] or r["phonetic"])
        us = _wrap_phonetic(r["phonetic_us"] or r["phonetic"])
        pos = _dominant_pos(r["pos"], r["word"])
        means = _json_list(r["means_json"])
        if not means:
            means = _clean_means(r["translation"], pos)
        norm_means = []
        for item in means[:6]:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                norm_means.append([str(item[0]), str(item[1])])
        if not norm_means:
            norm_means = [[_pos_label(pos), str(r["translation"] or "")]]
        first_mean = norm_means[0][1]
        words.append([word, uk, first_mean, pos, str(r["level"] or "")])
        extras[word] = {
            "uk": uk,
            "us": us,
            "means": norm_means,
            "ex": _json_list(r["sentences_json"]),
            "ph": _json_list(r["phrases_json"]),
            "syn": _json_list(r["synos_json"]),
        }
    return words, extras


def _book_to_dict(row) -> dict:
    return {
        "id": row["id"], "name": row["name"], "cat": row["category"] or "",
        "desc": row["description"] or "", "total": int(row["length"] or 0),
    }


def _states_map(con, user_id, book_id) -> dict:
    """当前用户在该书的词状态（前端用来拼 prog 的 learned/wrong/fsrs）。"""
    out = {}
    for r in repository.list_word_states_for_book(con, user_id, book_id):
        fs = _fsrs(r["fsrs_json"])
        out[r["word"]] = {
            "learned": bool(r["learned"]),
            "learnedAt": r["learned_at"] or None,
            "learnedBy": r["learned_by"] or None,
            "wrong": int(r["wrong_times"] or 0),
            "wrongAt": r["wrong_at"] or None,
            "viewed": bool(r["viewed"]),
            "transOk": bool(r["trans_ok"]),
            "spellOk": bool(r["spell_ok"]),
            "fsrs": fs or None,
        }
    return out


def list_books(con) -> list[dict]:
    return [_book_to_dict(r) for r in repository.list_books(con)]


def bootstrap_data(con, user_id) -> dict:
    books = list_books(con)
    if not books:
        raise LookupError("no wordbooks")
    snap = repository.get_state_snapshot(con, user_id)
    state = json_loads(snap["state_json"], None) if snap else None
    book = books[0]["id"]
    if isinstance(state, dict) and state.get("book") in {b["id"] for b in books}:
        book = state["book"]
    words, extras = _book_words(con, book)
    g = repository.get_settings_row(con, user_id)
    settings = dict(g) if g else None
    return {
        "books": books,
        "book": book,
        "words": {book: words},
        "extras": extras,
        "states": _states_map(con, user_id, book),
        "state": state,
        "settings": settings,
    }


def get_book_words(con, user_id, book_id) -> dict:
    row = repository.get_book_row(con, book_id)
    if row is None:
        raise LookupError("wordbook not found")
    words, extras = _book_words(con, book_id)
    return {
        "book": _book_to_dict(row),
        "words": words,
        "extras": extras,
        "states": _states_map(con, user_id, book_id),
    }


# ---------------------------------------------------------------------------
# 任意单词速查（例句 / 短语里点词）
# ---------------------------------------------------------------------------

def _lookup_token(raw) -> str:
    text = re.sub(r"\s+", " ", str(raw or "").replace("’", "'").strip())
    # 去掉句首/句末标点，但保留 a.m. / etc. 这类缩写末尾的点。
    text = re.sub(r"^[^A-Za-z]+", "", text)
    text = re.sub(r"[^A-Za-z.]+$", "", text)
    if not text or len(text) > 64 or not re.search(r"[A-Za-z]", text):
        raise ValueError("invalid word")
    return text


def _lookup_candidates(word: str) -> list[str]:
    base = re.sub(r"\s+", " ", word.replace("’", "'").strip())
    cands: list[str] = []
    for c in lemma_candidates(base):
        if c and c not in cands:
            cands.append(c)
    for c in (base, base.lower()):
        if c and c not in cands:
            cands.append(c)
    if base.endswith("."):
        bare = base.rstrip(".")
        for c in (bare, bare.lower()):
            if c and c not in cands:
                cands.append(c)
    for c in list(cands):
        if c.lower().endswith("'s") and len(c) > 2:
            bare = c[:-2]
            if bare not in cands:
                cands.append(bare)
    return cands


_FORM_CODES = (
    ("p", "past"),
    ("d", "pastParticiple"),
    ("i", "presentParticiple"),
    ("3", "thirdPerson"),
    ("s", "plural"),
    ("r", "comparative"),
    ("t", "superlative"),
)


def _parse_forms(word: str, exchange) -> dict:
    """解析 ECDICT exchange 字段为词形变化表，例如 go -> p:went/d:gone。"""
    raw = str(exchange or "").strip()
    if not raw:
        return {}
    parts = {}
    for seg in raw.split("/"):
        code, sep, val = seg.partition(":")
        if not sep:
            continue
        code, val = code.strip(), val.strip()
        if code and val:
            parts[code] = val
    out = {}
    base = parts.get("0") or word
    if base:
        out["base"] = base
    for code, key in _FORM_CODES:
        if parts.get(code):
            out[key] = parts[code]
    if len(out) <= 1:
        return {}
    return out


def _fetch_ecdict_forms(word: str) -> dict:
    ec = None
    try:
        ec = connect_ecdict()
        row = ec.execute(
            "SELECT word, exchange FROM stardict "
            "WHERE word = ? COLLATE NOCASE LIMIT 1",
            (word,),
        ).fetchone()
    except Exception:
        row = None
    finally:
        if ec is not None:
            ec.close()
    if row is None:
        return {}
    return _parse_forms(row["word"], row["exchange"])


def _lookup_payload(word, uk, us, pos, lv, means, ex, ph, syn, forms=None) -> dict:
    norm_means = []
    for item in (means or [])[:6]:
        if isinstance(item, (list, tuple)) and len(item) >= 2:
            norm_means.append([str(item[0]), str(item[1])])
    return {
        "word": word,
        "uk": uk or "",
        "us": us or "",
        "pos": pos or "",
        "lv": lv or "",
        "means": norm_means,
        "ex": ex if isinstance(ex, list) else [],
        "ph": ph if isinstance(ph, list) else [],
        "syn": syn if isinstance(syn, list) else [],
        "forms": forms if isinstance(forms, dict) else {},
    }


def _lookup_local_row(con, word: str) -> dict | None:
    row = repository.lookup_word_row(con, word)
    if row is None:
        return None
    pos = _dominant_pos(row["pos"], row["word"])
    means = _json_list(row["means_json"])
    if not means:
        means = _clean_means(row["translation"], pos)
    if not means:
        means = [[_pos_label(pos), str(row["translation"] or "")]]
    uk = _wrap_phonetic(row["phonetic_uk"] or row["phonetic"])
    us = _wrap_phonetic(row["phonetic_us"] or row["phonetic"])
    return _lookup_payload(
        row["word"], uk, us, pos, str(row["level"] or ""), means,
        _json_list(row["sentences_json"]),
        _json_list(row["phrases_json"]),
        _json_list(row["synos_json"]),
    )


def _lookup_ecdict_row(ec, word: str) -> dict | None:
    try:
        row = ec.execute(
            "SELECT word, phonetic, pos, translation, exchange FROM stardict "
            "WHERE word = ? COLLATE NOCASE LIMIT 1",
            (word,),
        ).fetchone()
    except Exception:
        return None
    if row is None:
        return None
    pos = _dominant_pos(row["pos"], row["word"])
    means = _clean_means(row["translation"], pos)
    if not means and row["translation"]:
        means = [[_pos_label(pos), str(row["translation"])]]
    phonetic = _wrap_phonetic(row["phonetic"])
    forms = {} if pos in {"phrase", "abbr"} else _parse_forms(row["word"], row["exchange"])
    return _lookup_payload(row["word"], phonetic, phonetic, pos, "", means, [], [], [], forms)


def lookup_word(con, word: str) -> dict:
    """查任意英文单词：先查项目词库（含扩展），再回退 ECDICT 全量词典。"""
    token = _lookup_token(word)
    cands = _lookup_candidates(token)
    for cand in cands:
        hit = _lookup_local_row(con, cand)
        if hit:
            if hit["pos"] not in {"phrase", "abbr"}:
                hit["forms"] = _fetch_ecdict_forms(hit["word"])
            return hit
    ec = None
    try:
        ec = connect_ecdict()
    except Exception:
        ec = None
    if ec is not None:
        try:
            for cand in cands:
                hit = _lookup_ecdict_row(ec, cand)
                if hit:
                    return hit
        finally:
            ec.close()
    raise LookupError("word not found")


# ---------------------------------------------------------------------------
# 设置
# ---------------------------------------------------------------------------

def load_settings(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    g = repository.get_settings_row(con, user_id)
    b = repository.get_book_settings(con, user_id, book_id)
    return {
        "book_id": book_id,
        "per_day": int(b["per_day"]) if b else (int(g["per_day"]) if g else 10),
        "review_total": int(b["review_total"]) if b else (int(g["review_total"]) if g else 30),
        "start_index": int(b["start_index"]) if b else 0,
        "phonetic_pref": (g["phonetic_pref"] if g else None) or "both",
        "spell_phonetic": int(g["spell_phonetic"]) if g else 1,
        "theme": (g["theme"] if g else None) or "light",
        "audio_output": (g["audio_output"] if g else None) or "",
    }


def save_settings(con, user_id, book_id, data: dict) -> dict:
    cur = load_settings(con, user_id, book_id)
    new = {**cur}
    for k in ("per_day", "review_total", "start_index", "phonetic_pref",
              "theme", "audio_output"):
        if data.get(k) is not None:
            new[k] = data[k]
    if data.get("spell_phonetic") is not None:
        new["spell_phonetic"] = 1 if data["spell_phonetic"] else 0
    if not (1 <= int(new["per_day"]) <= 50):
        raise ValueError("per_day 需在 1..50")
    if not (5 <= int(new["review_total"]) <= 100):
        raise ValueError("review_total 需在 5..100")
    total_words = repository.count_book_words(con, book_id)
    if not (0 <= int(new["start_index"]) < max(1, total_words)):
        raise ValueError("start_index 超出词书范围")
    repository.upsert_settings(
        con, user_id,
        per_day=int(new["per_day"]), review_total=int(new["review_total"]),
        phonetic_pref=new["phonetic_pref"], spell_phonetic=int(new["spell_phonetic"]),
        theme=new["theme"], audio_output=new["audio_output"] or "",
    )
    repository.upsert_book_settings(
        con, user_id, book_id,
        per_day=int(new["per_day"]), review_total=int(new["review_total"]),
        start_index=int(new["start_index"]),
    )
    row = repository.get_daily_row(con, user_id, book_id, today_local())
    if row:
        d = _daily_to_dict(row)
        learned = _learned_map(con, user_id, book_id, d["words"])
        phase = compute_phase(d["words"], d["viewed"], learned)
        plan_changed = (int(new["per_day"]) != int(cur["per_day"])
                        or int(new["start_index"]) != int(cur["start_index"]))
        if plan_changed and phase != "done":
            new_words = repository.pick_new_word_names(
                con, user_id, book_id, int(new["start_index"]), int(new["per_day"]))
            keep = set(d["words"]) & set(new_words)
            d["words"] = new_words
            for key in ("viewed", "trans_ok", "spell_ok"):
                d[key] = {w: v for w, v in d[key].items() if w in keep}
            d["phase"] = compute_phase(
                new_words, d["viewed"], _learned_map(con, user_id, book_id, new_words))
        if plan_changed or int(new["review_total"]) != int(cur["review_total"]):
            d["review_words"] = []
            d["random_words"] = []
        _save_daily(con, user_id, book_id, d)
    con.commit()
    return load_settings(con, user_id, book_id)


# ---------------------------------------------------------------------------
# 今日计划与状态
# ---------------------------------------------------------------------------

def _learned_map(con, user_id, book_id, words) -> dict:
    rows = repository.get_word_states_for_words(con, user_id, book_id, words)
    return {w: bool(rows[w]["learned"]) if w in rows else False for w in words}


def _daily_to_dict(row) -> dict:
    return {
        "date": row["date"],
        "phase": row["phase"] or "new",
        "torn": 1 if row["torn"] else 0,
        "words": json_loads(row["words_json"], []),
        "viewed": json_loads(row["viewed_json"], {}),
        "trans_ok": json_loads(row["trans_ok_json"], {}),
        "spell_ok": json_loads(row["spell_ok_json"], {}),
        "review_words": json_loads(row["review_words_json"], []),
        "random_words": json_loads(row["random_words_json"], []),
    }


def _save_daily(con, user_id, book_id, d):
    repository.upsert_daily_state(
        con, user_id, book_id,
        date=d["date"], phase=d["phase"], torn=d["torn"],
        words_json=json.dumps(d["words"], ensure_ascii=False),
        viewed_json=json.dumps(d["viewed"], ensure_ascii=False),
        trans_ok_json=json.dumps(d["trans_ok"], ensure_ascii=False),
        spell_ok_json=json.dumps(d["spell_ok"], ensure_ascii=False),
        review_words_json=json.dumps(d.get("review_words", []), ensure_ascii=False),
        random_words_json=json.dumps(d.get("random_words", []), ensure_ascii=False),
    )


def compute_phase(words, viewed, learned_map) -> str:
    if not words:
        return "done"
    if all(learned_map.get(w) is True for w in words):
        return "done"
    if all(viewed.get(w) is True for w in words):
        return "learned"
    return "new"


def get_or_create_today(con, user_id, book_id):
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    today = today_local()
    row = repository.get_daily_row(con, user_id, book_id, today)
    if row:
        return _daily_to_dict(row)
    s = load_settings(con, user_id, book_id)
    words = repository.pick_new_word_names(
        con, user_id, book_id, s["start_index"], s["per_day"])
    d = {
        "date": today,
        "phase": "done" if not words else "new",
        "torn": 0, "words": words,
        "viewed": {}, "trans_ok": {}, "spell_ok": {},
        "review_words": [], "random_words": [],
    }
    _save_daily(con, user_id, book_id, d)
    con.commit()
    return d


def today_payload(con, user_id, book_id, d) -> dict:
    learned = _learned_map(con, user_id, book_id, d["words"])
    d["phase"] = compute_phase(d["words"], d["viewed"], learned)
    words = d["words"]
    viewed = {w: d["viewed"].get(w) is True for w in words}
    trans = {w: d["trans_ok"].get(w) is True for w in words}
    spell = {w: d["spell_ok"].get(w) is True for w in words}
    s = load_settings(con, user_id, book_id)
    return {
        "book_id": book_id,
        "date": d["date"],
        "phase": d["phase"],
        "torn": bool(d["torn"]),
        "words": words,
        "viewed": viewed,
        "trans_ok": trans,
        "spell_ok": spell,
        "learned": learned,
        "counts": {
            "total": len(words),
            "viewed": sum(viewed.values()),
            "trans_ok": sum(trans.values()),
            "spell_ok": sum(spell.values()),
            "learned": sum(learned.values()),
        },
        "can_spell": bool(words) and all(trans[w] for w in words),
        "settings": {k: s[k] for k in ("per_day", "review_total", "start_index")},
    }


def get_today(con, user_id, book_id) -> dict:
    d = get_or_create_today(con, user_id, book_id)
    return today_payload(con, user_id, book_id, d)


# ---------------------------------------------------------------------------
# 词状态操作
# ---------------------------------------------------------------------------

def _state_dict(row) -> dict:
    if row is None:
        return {
            "learned": 0, "learned_by": None, "learned_at": None,
            "wrong_times": 0, "wrong_at": "",
            "viewed": 0, "trans_ok": 0, "spell_ok": 0, "fsrs_json": None,
        }
    return {k: row[k] for k in (
        "learned", "learned_by", "learned_at", "wrong_times", "wrong_at",
        "viewed", "trans_ok", "spell_ok", "fsrs_json")}


def _save_state(con, user_id, book_id, word, st):
    repository.upsert_word_state_full(
        con, user_id, book_id, word=word,
        learned=int(st["learned"] or 0), learned_by=st["learned_by"],
        learned_at=st["learned_at"], wrong_times=int(st["wrong_times"] or 0),
        wrong_at=st["wrong_at"] or "", viewed=int(st["viewed"] or 0),
        trans_ok=int(st["trans_ok"] or 0), spell_ok=int(st["spell_ok"] or 0),
        fsrs_json=st["fsrs_json"],
    )


def _fsrs(raw) -> dict:
    val = json_loads(raw, {})
    return val if isinstance(val, dict) else {}


def _mark_learned_state(st, today, by):
    st["learned"] = 1
    st["learned_by"] = by
    st["learned_at"] = today
    if not _fsrs(st["fsrs_json"]):
        st["fsrs_json"] = json.dumps(
            {"due": day_shift(1), "stability": 1}, ensure_ascii=False)


def _mark_wrong_state(st, today):
    st["wrong_times"] = int(st.get("wrong_times") or 0) + 1
    st["wrong_at"] = today


def tear_today(con, user_id, book_id) -> dict:
    d = get_or_create_today(con, user_id, book_id)
    if not d["torn"]:
        d["torn"] = 1
        _save_daily(con, user_id, book_id, d)
        con.commit()
    return today_payload(con, user_id, book_id, d)


def view_today_word(con, user_id, book_id, word) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    d = get_or_create_today(con, user_id, book_id)
    if word not in d["words"]:
        raise ValueError("word not in today's plan")
    if not d["viewed"].get(word):
        d["viewed"][word] = True
        st = _state_dict(repository.get_word_state(con, user_id, book_id, word))
        st["viewed"] = 1
        _save_state(con, user_id, book_id, word, st)
    learned = _learned_map(con, user_id, book_id, d["words"])
    d["phase"] = compute_phase(d["words"], d["viewed"], learned)
    _save_daily(con, user_id, book_id, d)
    con.commit()
    return today_payload(con, user_id, book_id, d)


def finish_study_today(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    d = get_or_create_today(con, user_id, book_id)
    missing = [w for w in d["words"] if not d["viewed"].get(w)]
    if missing:
        raise ValueError(f"还有 {len(missing)} 个词没看")
    learned = _learned_map(con, user_id, book_id, d["words"])
    d["phase"] = compute_phase(d["words"], d["viewed"], learned)
    _save_daily(con, user_id, book_id, d)
    con.commit()
    return today_payload(con, user_id, book_id, d)


def mark_word(con, user_id, book_id, word, learned) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    if not repository.word_in_book(con, book_id, word):
        raise LookupError("word not in book")
    today = today_local()
    st = _state_dict(repository.get_word_state(con, user_id, book_id, word))
    if learned:
        _mark_learned_state(st, today, "manual")
    else:
        st["learned"] = 0
        st["learned_by"] = None
        st["learned_at"] = None
    _save_state(con, user_id, book_id, word, st)

    phase_out = None
    drow = repository.get_daily_row(con, user_id, book_id, today)
    if drow:
        d = _daily_to_dict(drow)
        learned_map = _learned_map(con, user_id, book_id, d["words"])
        d["phase"] = compute_phase(d["words"], d["viewed"], learned_map)
        # 学会/取消学会会改变复习池；随机复习的旧名单不能继续复用。
        d["random_words"] = []
        _save_daily(con, user_id, book_id, d)
        phase_out = d["phase"]
    con.commit()
    return {
        "word": word, "learned": bool(st["learned"]),
        "learned_by": st["learned_by"], "learned_at": st["learned_at"],
        "phase": phase_out,
    }


def apply_answer_effects(con, user_id, book_id, *, kind, mode, word,
                         correct, skipped=False):
    """只改学习状态（daily / word_state），不写 review_logs、不 commit。"""
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    if not repository.word_in_book(con, book_id, word):
        raise LookupError("word not in book")
    if skipped:
        correct = False
    today = today_local()
    st = _state_dict(repository.get_word_state(con, user_id, book_id, word))
    d = None
    if kind == "today":
        d = get_or_create_today(con, user_id, book_id)
        if word not in d["words"]:
            raise ValueError("word not in today's plan")
    auto_learned = False

    if mode == "study":
        if kind != "free":
            if correct:
                _mark_learned_state(st, today, "manual")
            else:
                _mark_wrong_state(st, today)
        elif not correct:
            _mark_wrong_state(st, today)
    elif kind == "today":
        flag = "trans_ok" if mode == "translate" else "spell_ok"
        d[flag][word] = bool(correct)
        st[flag] = 1 if correct else 0
        if correct:
            if (d["trans_ok"].get(word) is True and d["spell_ok"].get(word) is True
                    and not st["learned"]):
                _mark_learned_state(st, today, "auto")
                auto_learned = True
        else:
            _mark_wrong_state(st, today)
    elif kind in ("review", "recent", "random"):
        if correct:
            old = _fsrs(st["fsrs_json"])
            new_st = (int(old.get("stability") or 1) + 1) if old else 2
            days = [1, 3, 7, 15, 30, 60][min(new_st - 1, 5)]
            st["fsrs_json"] = json.dumps(
                {"due": day_shift(days), "stability": new_st}, ensure_ascii=False)
        else:
            _mark_wrong_state(st, today)
            st["fsrs_json"] = json.dumps(
                {"due": day_shift(1), "stability": 1}, ensure_ascii=False)
    else:  # free：只有答错记错
        if not correct:
            _mark_wrong_state(st, today)

    _save_state(con, user_id, book_id, word, st)
    if kind == "today":
        learned = _learned_map(con, user_id, book_id, d["words"])
        d["phase"] = compute_phase(d["words"], d["viewed"], learned)
        _save_daily(con, user_id, book_id, d)
    elif kind in ("review", "recent", "random"):
        # 到期时间/错题计数已经变化，下次进入随机复习必须按最新状态重排。
        drow = repository.get_daily_row(con, user_id, book_id, today)
        if drow:
            daily = _daily_to_dict(drow)
            daily["random_words"] = []
            _save_daily(con, user_id, book_id, daily)
    return st, d, auto_learned


def submit_answer(con, user_id, book_id, payload) -> dict:
    st, d, auto_learned = apply_answer_effects(
        con, user_id, book_id, kind=payload.kind, mode=payload.mode,
        word=payload.word, correct=payload.correct, skipped=payload.skipped)
    today = today_local()
    result = "skipped" if payload.skipped else ("correct" if payload.correct else "wrong")
    repository.insert_review_log(
        con, user_id, book_id, date=today, word=payload.word,
        kind=payload.kind, mode=payload.mode, result=result,
        wrong_times=int(st["wrong_times"] or 0))
    con.commit()
    daily_out = (today_payload(con, user_id, book_id, d)
                 if payload.kind == "today" else None)
    fsrs_out = _fsrs(st["fsrs_json"]) or None
    return {
        "word": payload.word,
        "learned": bool(st["learned"]),
        "learned_by": st["learned_by"], "learned_at": st["learned_at"],
        "wrong_times": int(st["wrong_times"] or 0),
        "fsrs": fsrs_out, "auto_learned": auto_learned, "daily": daily_out,
    }


# ---------------------------------------------------------------------------
# 复习域
# ---------------------------------------------------------------------------

def _round_half_up(x: float) -> int:
    return int(x + 0.5)


def composer_mix(pool_rows, words, today) -> dict:
    by_word = {r["word"]: r for r in pool_rows}
    mix = {"today_learned": 0, "wrong": 0, "v1": 0}
    for w in words:
        r = by_word.get(w)
        if not r:
            continue
        if (r["learned_at"] or "") == today:
            mix["today_learned"] += 1
        elif int(r["wrong_times"] or 0) > 0:
            mix["wrong"] += 1
        else:
            mix["v1"] += 1
    return mix


def select_review_words(pool_rows, total, today, yesterday) -> list[str]:
    pool_rows = sorted(pool_rows, key=lambda r: int(r["seq"]))
    total = clamp(total, 5, 100)
    n1 = _round_half_up(total * 0.2)
    n2 = _round_half_up(total * 0.2)
    q1 = [r for r in pool_rows if (r["learned_at"] or "") == today][:n1]
    chosen = {r["word"] for r in q1}

    q2_pool = [r for r in pool_rows
               if int(r["wrong_times"] or 0) > 0 and r["word"] not in chosen]
    q2_pool.sort(key=lambda r: (-int(r["wrong_times"] or 0), int(r["seq"])))
    q2 = q2_pool[:n2]
    chosen |= {r["word"] for r in q2}

    v1_pool = [r for r in pool_rows if r["word"] not in chosen]
    v1_pool.sort(key=lambda r: (
        0 if (r["wrong_at"] or "") == yesterday else 1,
        r["learned_at"] or "",
        int(r["seq"]),
    ))
    remain = max(0, total - len(q1) - len(q2))
    v1 = v1_pool[:remain]
    return [r["word"] for r in (q1 + q2 + v1)]


def review_plan(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    today = today_local()
    yesterday = day_shift(-1)
    d = get_or_create_today(con, user_id, book_id)
    pool = repository.learned_pool_rows(con, user_id, book_id)
    pool_words = {r["word"] for r in pool}
    s = load_settings(con, user_id, book_id)
    total = clamp(s["review_total"], 5, 100)

    # 复习池会随今日学习、手动改状态、错题次数和其他端同步实时变化。
    # 每次都按当前池重新选词；旧缓存仅在结果完全一致时才无需写库。
    words = select_review_words(pool, total, today, yesterday)
    if words != d["review_words"]:
        d["review_words"] = words
        _save_daily(con, user_id, book_id, d)
        con.commit()

    from_7 = day_shift(-6)
    return {
        "book_id": book_id, "date": today, "total": total,
        "mix": composer_mix(pool, words, today),
        "words": words,
        "stats": {
            "pool": len(pool),
            "today_learned": sum(1 for r in pool if (r["learned_at"] or "") == today),
            "wrong_learned": sum(1 for r in pool if int(r["wrong_times"] or 0) > 0),
            "learned_7d": sum(1 for r in pool if (r["learned_at"] or "") >= from_7),
            "planned": len(words),
        },
    }


def set_review_total(con, user_id, book_id, review_total) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    review_total = clamp(review_total, 5, 100)
    s = load_settings(con, user_id, book_id)
    repository.upsert_book_settings(
        con, user_id, book_id, per_day=s["per_day"],
        review_total=review_total, start_index=s["start_index"])
    row = repository.get_daily_row(con, user_id, book_id, today_local())
    if row:
        d = _daily_to_dict(row)
        d["review_words"] = []
        d["random_words"] = []
        _save_daily(con, user_id, book_id, d)
    con.commit()
    return load_settings(con, user_id, book_id)


def recent_words(con, user_id, book_id, days=7) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    today = today_local()
    start = day_shift(-(days - 1))
    rows = repository.recent_learned_rows(con, user_id, book_id, start, today)
    return {
        "book_id": book_id, "today": today, "from": start, "days": days,
        "words": [r["word"] for r in rows], "count": len(rows),
    }


def _fsrs_due(raw) -> str:
    return str(_fsrs(raw).get("due") or "")


def random_plan(con, user_id, book_id, force_shuffle=False) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    today = today_local()
    d = get_or_create_today(con, user_id, book_id)
    s = load_settings(con, user_id, book_id)
    limit = clamp(s["review_total"], 5, 100)
    pool = repository.learned_pool_rows(con, user_id, book_id)
    due = [r for r in pool if _fsrs_due(r["fsrs_json"]) == "" or _fsrs_due(r["fsrs_json"]) <= today]
    due.sort(key=lambda r: (_fsrs_due(r["fsrs_json"]), int(r["seq"])))
    due_count = len(due)

    if force_shuffle:
        d["random_words"] = []
    pool_words = {r["word"] for r in pool}
    cached = [w for w in d["random_words"] if w in pool_words][:limit]
    due_words = [r["word"] for r in due]
    due_set = set(due_words)
    if due:
        # 到期模式只复用仍到期的部分，并把新到期的词补进剩余名额。
        words = [w for w in cached if w in due_set]
        if len(words) < limit:
            seen = set(words)
            words.extend(w for w in due_words if w not in seen and len(words) < limit)
        mode = "due"
    else:
        # 没有到期词才随机抽；抽过的缓存一旦被 mark/作答清空会重新洗牌。
        words = cached
        if not words:
            all_words = [r["word"] for r in pool]
            random.shuffle(all_words)
            words = all_words[:limit]
        mode = "random"
    if words != d["random_words"]:
        d["random_words"] = words
        _save_daily(con, user_id, book_id, d)
        con.commit()
    return {
        "book_id": book_id, "date": today, "words": words, "count": len(words),
        "pool": len(pool), "due_count": due_count, "mode": mode,
    }


def free_groups(con, book_id, group_size=20) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    names = repository.list_book_word_names(con, book_id)
    size = clamp(group_size, 5, 100)
    groups = []
    for i in range(0, len(names), size):
        start, end = i + 1, min(i + size, len(names))
        groups.append({
            "index": i // size, "from": start, "to": end,
            "count": end - start + 1, "label": f"第 {i // size + 1} 组 · {start}–{end}",
        })
    return {"book_id": book_id, "total": len(names),
            "group_size": size, "groups": groups}


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

def _session_to_dict(row) -> dict:
    return {
        "id": str(row["id"]),
        "book_id": row["book_id"],
        "kind": row["kind"],
        "mode": row["mode"],
        "label": row["label"],
        "back": row["back"],
        "words": json_loads(row["words_json"], []),
        "answers": json_loads(row["answers_json"], {}),
        "done": bool(row["done"]),
        "index_no": int(row["index_no"] or 0),
        "total": int(row["total"] or 0),
        "first_try_ok": int(row["first_try_ok"] or 0),
        "wrong_count": int(row["wrong"] or 0),
        "started_at": row["started_at"],
        "finished_at": row["finished_at"],
        "duration_ms": int(row["duration_ms"] or 0),
    }


def _resolve_session_words(con, user_id, payload) -> list[str]:
    book_id = payload.book_id
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    kind = payload.kind
    if kind == "today":
        words = get_or_create_today(con, user_id, book_id)["words"]
    elif kind == "review":
        words = review_plan(con, user_id, book_id)["words"]
    elif kind == "recent":
        words = recent_words(con, user_id, book_id, payload.days)["words"]
    elif kind == "random":
        words = random_plan(con, user_id, book_id)["words"]
    else:  # free
        if not payload.groups:
            raise ValueError("自由练习需要选择至少一个分组")
        names = repository.list_book_word_names(con, book_id)
        size = clamp(payload.group_size, 5, 100)
        picked = []
        for g in sorted(set(payload.groups)):
            start = g * size
            if start < 0 or start >= len(names):
                raise ValueError("group index out of range")
            picked.extend(names[start:start + size])
        words = list(dict.fromkeys(picked))
    if payload.limit is not None:
        words = words[:payload.limit]
    if not words:
        raise ValueError("没有可练习的词")
    return words


def _default_label(kind, mode) -> str:
    k = {"today": "今日学习", "review": "复习", "recent": "近期复习",
         "random": "随机复习", "free": "自由练习"}.get(kind, "练习")
    m = {"study": "学习", "translate": "翻译", "spell": "拼写"}.get(mode, "")
    return f"{k} · {m}" if m else k


def create_session(con, user_id, payload) -> dict:
    words = _resolve_session_words(con, user_id, payload)
    started_at = datetime.now().isoformat(timespec="seconds")
    label = payload.label or _default_label(payload.kind, payload.mode)
    sid = repository.create_session(
        con, user_id, payload.book_id, payload.kind, payload.mode,
        label, payload.back, words, started_at)
    con.commit()
    return _session_to_dict(repository.get_session(con, user_id, sid))


def get_session(con, user_id, session_id) -> dict:
    row = repository.get_session(con, user_id, session_id)
    if row is None:
        raise LookupError("session not found")
    return _session_to_dict(row)


def get_active_session(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    row = repository.latest_active_session(con, user_id, book_id)
    return {"session": _session_to_dict(row) if row else None}


def _session_answer_payload(con, user_id, row, word, result, st, auto_learned) -> dict:
    daily_out = None
    if row["kind"] == "today":
        drow = repository.get_daily_row(con, user_id, row["book_id"], today_local())
        if drow is not None:
            daily_out = today_payload(con, user_id, row["book_id"], _daily_to_dict(drow))
    return {
        "session": _session_to_dict(row),
        "word": word,
        "result": result,
        "learned": bool(st["learned"]),
        "learned_by": st["learned_by"],
        "learned_at": st["learned_at"],
        "wrong_times": int(st["wrong_times"] or 0),
        "fsrs": _fsrs(st["fsrs_json"]) or None,
        "auto_learned": auto_learned,
        "daily": daily_out,
    }


def session_submit_answer(con, user_id, session_id, payload) -> dict:
    row = repository.get_session(con, user_id, session_id)
    if row is None:
        raise LookupError("session not found")
    if row["done"]:
        raise ValueError("session already finished")
    words = json_loads(row["words_json"], [])
    if payload.word not in words:
        raise ValueError("word not in session")
    answers = json_loads(row["answers_json"], {})

    if payload.word in answers:
        st = _state_dict(repository.get_word_state(
            con, user_id, row["book_id"], payload.word))
        return _session_answer_payload(
            con, user_id, row, payload.word, answers[payload.word], st, False)

    st, d, auto_learned = apply_answer_effects(
        con, user_id, row["book_id"], kind=row["kind"], mode=row["mode"],
        word=payload.word, correct=payload.correct, skipped=payload.skipped)
    result = "skipped" if payload.skipped else ("correct" if payload.correct else "wrong")
    answers[payload.word] = result
    first_try_ok = int(row["first_try_ok"] or 0) + (1 if result == "correct" else 0)
    wrong_count = int(row["wrong"] or 0) + (0 if result == "correct" else 1)
    index_no = min(len(words), max(int(row["index_no"] or 0),
                                   words.index(payload.word) + 1))
    repository.insert_review_log(
        con, user_id, row["book_id"], date=today_local(),
        word=payload.word, kind=row["kind"], mode=row["mode"], result=result,
        wrong_times=int(st["wrong_times"] or 0))
    repository.update_session(
        con, user_id, session_id,
        answers_json=json.dumps(answers, ensure_ascii=False),
        index_no=index_no, first_try_ok=first_try_ok, wrong_count=wrong_count,
        done=False, finished_at=None, duration_ms=0)
    con.commit()
    row2 = repository.get_session(con, user_id, session_id)
    return _session_answer_payload(
        con, user_id, row2, payload.word, result, st, auto_learned)


def finish_session(con, user_id, session_id) -> dict:
    row = repository.get_session(con, user_id, session_id)
    if row is None:
        raise LookupError("session not found")
    if not row["done"]:
        now = datetime.now()
        finished_at = now.isoformat(timespec="seconds")
        try:
            started = datetime.fromisoformat(row["started_at"])
            duration_ms = max(0, int((now - started).total_seconds() * 1000))
        except (TypeError, ValueError):
            duration_ms = 0
        repository.update_session(
            con, user_id, session_id,
            answers_json=row["answers_json"], index_no=int(row["index_no"] or 0),
            first_try_ok=int(row["first_try_ok"] or 0),
            wrong_count=int(row["wrong"] or 0),
            done=True, finished_at=finished_at, duration_ms=duration_ms)
        con.commit()
        row = repository.get_session(con, user_id, session_id)
    s = _session_to_dict(row)
    total = s["total"] or 0
    summary = {
        "total": total,
        "answered": len(s["answers"]),
        "first_try_ok": s["first_try_ok"],
        "wrong_count": s["wrong_count"],
        "accuracy": round(100 * s["first_try_ok"] / total) if total else 0,
        "duration_ms": s["duration_ms"],
    }
    return {"session": s, "summary": summary}


# ---------------------------------------------------------------------------
# 统计 / 学会池
# ---------------------------------------------------------------------------

def stats(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    today = today_local()
    start_7 = day_shift(-6)
    total = repository.count_book_words(con, book_id)
    rows = repository.list_word_states_for_book(con, user_id, book_id)

    learned_rows = [r for r in rows if r["learned"]]
    learned = len(learned_rows)
    learning = sum(1 for r in rows if not r["learned"]
                   and (r["viewed"] or int(r["wrong_times"] or 0) > 0))
    today_new_learned = sum(1 for r in learned_rows if (r["learned_at"] or "") == today)
    learned_7d = sum(1 for r in learned_rows
                     if (r["learned_at"] or "") and (r["learned_at"] or "") >= start_7)
    wrong_learned = sum(1 for r in learned_rows if int(r["wrong_times"] or 0) > 0)
    due_today = 0
    for r in learned_rows:
        due = _fsrs_due(r["fsrs_json"])
        if due == "" or due <= today:
            due_today += 1

    drow = repository.get_daily_row(con, user_id, book_id, today)
    today_done = bool(drow and (drow["phase"] or "") == "done")

    learned_per_day = {}
    for r in rows:
        if r["learned"] and r["learned_at"]:
            learned_per_day[r["learned_at"]] = learned_per_day.get(r["learned_at"], 0) + 1
    logs = {r["date"]: r for r in repository.review_log_aggregates(
        con, user_id, book_id, start_7, today)}

    week, recent = [], []
    for i in range(-6, 1):
        day = day_shift(i)
        lcount = learned_per_day.get(day, 0)
        week.append({"date": day, "learned": lcount})
        log = logs.get(day)
        recent.append({
            "date": day,
            "answered": int(log["answered"]) if log else 0,
            "wrong": int(log["wrong"] or 0) if log else 0,
            "learned": lcount,
        })

    return {
        "book_id": book_id,
        "total": total,
        "learned": learned,
        "learning": learning,
        "new": max(0, total - learned - learning),
        "pool": learned,
        "today_new_learned": today_new_learned,
        "learned_7d": learned_7d,
        "wrong_learned": wrong_learned,
        "due_today": due_today,
        "today_done": today_done,
        "week": week,
        "recent": recent,
    }


def pool(con, user_id, book_id, filter_name="all", limit=50, offset=0) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    allowed = ("all", "learned", "learning", "wrong", "new")
    if filter_name not in allowed:
        raise ValueError("filter 需是 all/learned/learning/wrong/new")
    limit = clamp(limit, 1, 100)
    offset = max(0, int(offset))
    total = repository.count_pool(con, user_id, book_id, filter_name)
    rows = repository.list_pool_page(con, user_id, book_id, filter_name, limit, offset)
    items = []
    for r in rows:
        fs = _fsrs(r["fsrs_json"])
        items.append({
            "word": r["word"],
            "learned": bool(r["learned"]),
            "learned_at": r["learned_at"] or None,
            "learned_by": r["learned_by"] or None,
            "wrong_times": int(r["wrong_times"] or 0),
            "due": fs.get("due") if fs else None,
        })
    return {
        "book_id": book_id, "filter": filter_name,
        "total": total, "limit": limit, "offset": offset, "items": items,
    }


# ---------------------------------------------------------------------------
# 重置 / 快照 / 音频
# ---------------------------------------------------------------------------

def reset_book(con, user_id, book_id) -> dict:
    if not repository.book_exists(con, book_id):
        raise LookupError("wordbook not found")
    repository.delete_book_progress(con, user_id, book_id)
    con.commit()
    return {"ok": True, "book_id": book_id}


def load_state(con, user_id) -> dict:
    snap = repository.get_state_snapshot(con, user_id)
    return {"state": json_loads(snap["state_json"], None) if snap else None}


def save_state(con, user_id, state) -> dict:
    if not isinstance(state, dict):
        raise ValueError("state must be an object")
    repository.upsert_state_snapshot(
        con, user_id, json.dumps(state, ensure_ascii=False))
    con.commit()
    return {"ok": True}


def get_audio_devices() -> dict:
    names = audio.list_audio_devices()
    return {
        "devices": [{"id": i, "name": name} for i, name in enumerate(names)],
        "supported": audio.is_supported(),
    }


def speak_text(payload) -> dict:
    result = audio.speak(payload.text, payload.lang, payload.device)
    return {"ok": bool(result.get("ok")), "error": result.get("error")}
