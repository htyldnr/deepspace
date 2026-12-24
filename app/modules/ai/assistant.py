# -*- coding: utf-8 -*-
"""M9 学习助手（V1 四个按钮）：换一篇更简单的 / 解释这句 / 用我的错词造句 / 为什么错。

统一流程：拼状态卡 → 调用当前用户配置的模型（20 秒超时、1 次重试、429/402 中文提示）
→ 结构化解析 → 规则校验 → 只写 `ai_cache` → 前端卡片草稿（可编辑、换一版最多 3 次、标「AI 生成」）。
红线：AI 输出只落 `ai_cache`；「确认采纳」只把该条 ai_cache 标记为 user_confirmed=1，
绝不写 words / review / daily_tasks / articles / settings 等真相源表（word_notes 表当前尚未建立）。
"""
from __future__ import annotations

import hashlib
import json
import re
import time
from datetime import datetime
from typing import Any

from app.core.config import DEFAULT_USER, PROFILE_PATH
from app.core.database import connect
from app.core.logsetup import get_logger
from app.infra import llm
from app.modules.ai import languages as ai_lang

log = get_logger(__name__)

TASKS: dict[str, dict[str, str]] = {
    "simplify": {"title": "换简单版", "desc": "把当前文章改写成更简单、更短的本语种版本"},
    "explain": {"title": "解释这句", "desc": "用中文解释选中句子的意思、语法和关键词"},
    "sentences": {"title": "用错词造句", "desc": "用最近错词 / 生词各造一个本语种例句并附中文翻译"},
    "why_wrong": {"title": "为什么错", "desc": "分析你的作答为什么错，给出正确答案和记忆点"},
}
LANG_NAME = {"en": "英语", "ja": "日语", "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语"}
MAX_EDITION = 3          # 初次生成后可再「换一版」最多 3 次
CACHE_KEEP = 200         # 每个任务只保留最近 200 条
STATE_CARD_MAX_CHARS = 3600  # 约 800~1200 token
MAX_TOKENS = 560         # M9 约定 400~600
TEMPERATURE = 0.4
TIMEOUT_SECONDS = 20
APP_NAME = "deepspace-ai-assistant"

OUTPUT_SCHEMAS: dict[str, dict[str, Any]] = {
    "simplify": {"title": "改写后的标题（目标语言）", "text": "改写后的全文（目标语言，更短更简单，分句清晰）", "notes": ["最多 5 条中文改写提示"]},
    "explain": {"meaning": "这句话的中文意思", "grammar": ["语法/结构要点（中文说明，最多 4 条）"], "keywords": [{"word": "目标语言关键词", "meaning": "中文释义"}], "tip": "一句记忆提示（中文）"},
    "sentences": {"sentences": [{"word": "用到的错词/生词（原形或题目给出的形式）", "sentence": "目标语言例句", "translation": "中文翻译"}], "tip": "一句记忆提示（中文）"},
    "why_wrong": {"verdict": "错误原因（中文，1~3 句，直接说人话）", "correction": "改正后的答案/句子（目标语言）", "explanation": "中文讲解", "tip": "一句记忆提示（中文）"},
}

RULES = [
    "只输出一个合法 JSON 对象，不要 markdown 代码块或多余文字；所有字段必须出现且类型正确。",
    "sentence/text/correction 必须使用任务指定的目标语言；meaning/grammar/verdict/explanation/tip/notes/translation 使用简体中文。",
    "只依据状态卡中的内容作答，不编造用户没有学过的教材或进度；不确定时给出稳妥、简短的说法。",
    "不要修改用户等级、学习计划、复习排期、词库或任何设置；你的输出只是草稿，等用户确认。",
    "不要输出真实密钥、隐私信息或与语言学习无关的内容。",
]


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _profile() -> dict[str, Any]:
    try:
        if PROFILE_PATH.is_file():
            data = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except Exception as exc:  # noqa: BLE001
        log.warning("[assistant] 读取画像文件失败，按空画像处理：%s", exc)
    return {}


def _clean_text(value: Any, limit: int = 4000) -> str:
    if value is None:
        return ""
    text = str(value).replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text).strip()
    return text[:limit]


def _clean_list(value: Any, limit: int = 8, item_limit: int = 240) -> list[str]:
    if isinstance(value, str):
        value = [x for x in re.split(r"[\n;；]+", value)]
    if not isinstance(value, (list, tuple)):
        return []
    out: list[str] = []
    for item in value:
        if isinstance(item, dict):
            item = item.get("text") or item.get("sentence") or item.get("word") or ""
        text = _clean_text(item, item_limit)
        if text:
            out.append(text)
        if len(out) >= limit:
            break
    return out


def _system_prompt(task: str, lang: str, level: str) -> str:
    name = LANG_NAME.get(lang, lang)
    title = TASKS[task]["title"]
    schema = json.dumps(OUTPUT_SCHEMAS[task], ensure_ascii=False)
    return (
        "你是一名严谨、耐心的%s学习助教，正在帮助一位以中文为母语、水平约 %s 的%s学习者。\n"
        "当前任务：%s（%s）。\n"
        "目标语言：%s（所有目标语言文本必须用规范自然的%s书写，不要用其他语言冒充；中文只用于讲解/翻译）。\n"
        "请严格按以下 JSON 结构输出：%s\n"
        "规则：\n- %s"
    ) % (name, level, name, title, TASKS[task]["desc"], name, name, schema, "\n- ".join(RULES))


def _trim_state_card(card: dict[str, Any]) -> dict[str, Any]:
    """按「原文 → 历史错误 → 兴趣 → 上下文 → 规则」顺序裁剪到约 800~1200 token。"""

    def size(obj: dict[str, Any]) -> int:
        return len(json.dumps(obj, ensure_ascii=False))

    def cut_str(s: str, keep: int, tail: bool = False) -> str:
        if len(s) <= keep:
            return s
        if keep <= 0:
            return ""
        return ("…" + s[-keep:]) if tail else (s[:keep] + "…")

    if size(card) <= STATE_CARD_MAX_CHARS:
        return card
    # 1) 裁剪原文
    for key in ("source_text", "text", "draft"):
        if key in card and isinstance(card[key], str):
            over = size(card) - STATE_CARD_MAX_CHARS
            card[key] = cut_str(card[key], max(180, len(card[key]) - over - 8))
            if size(card) <= STATE_CARD_MAX_CHARS:
                return card
    # 2) 裁剪历史错误（recent_errors ≤5 → 3 → 1 → 0）
    errs = card.get("recent_errors") or []
    if errs:
        for keep in (3, 1, 0):
            card["recent_errors"] = errs[:keep]
            if size(card) <= STATE_CARD_MAX_CHARS:
                return card
    # 3) 兴趣（≤2 → 1 → 0）
    interests = card.get("interests") or []
    if interests:
        for keep in (1, 0):
            card["interests"] = interests[:keep]
            if size(card) <= STATE_CARD_MAX_CHARS:
                return card
    # 4) 上下文（保留尾部，最多 600 → 200 → 0 字符）
    for keep in (600, 200, 0):
        card["context"] = cut_str(str(card.get("context") or ""), keep, tail=True)
        if size(card) <= STATE_CARD_MAX_CHARS:
            return card
    # 5) 规则（超出上限时按行截短；规则是最后一个被裁剪的区块）
    rules = card.get("rules") or []
    if isinstance(rules, list):
        while len(rules) > 1 and size(card) > STATE_CARD_MAX_CHARS:
            rules = rules[:-1]
            card["rules"] = rules
        while rules and size(card) > STATE_CARD_MAX_CHARS:
            longest = max(rules, key=len)
            idx = rules.index(longest)
            if len(longest) < 40:
                break
            rules[idx] = cut_str(longest, len(longest) - 60)
            card["rules"] = rules
    return card


def build_state_card(task: str, lang: str, payload: dict[str, Any]) -> dict[str, Any]:
    prof = _profile()
    level = _clean_text(payload.get("level") or prof.get("level") or "A1", 16).upper() or "A1"
    interests = _clean_list(payload.get("interests"), limit=2, item_limit=40)
    text = _clean_text(payload.get("text"), 3000)
    context = _clean_text(payload.get("context"), 1500)
    errors = _clean_list(payload.get("errors"), limit=5, item_limit=200)
    source = _clean_text(payload.get("source") or prof.get("learning_language") or lang, 24)
    card: dict[str, Any] = {
        "task": {"id": task, "title": TASKS[task]["title"], "desc": TASKS[task]["desc"]},
        "user": {"native_language": "zh-CN", "learning_language": lang, "learning_language_name": LANG_NAME.get(lang, lang), "level": level, "goal": _clean_text(prof.get("goal") or "", 40), "book_or_source": source},
        "interests": interests,
        "context": context or text,
        "recent_errors": errors,
        "output_schema": OUTPUT_SCHEMAS[task],
        "rules": list(RULES),
        "target_language": lang,
        "target_language_name": LANG_NAME.get(lang, lang),
    }
    # 任务相关的原始材料放在明确的顶层字段，便于裁剪与审计
    if task in ("explain", "why_wrong", "sentences"):
        card["text"] = text
    if task == "why_wrong":
        card["draft"] = _clean_text(payload.get("draft") or payload.get("answer") or "", 600)
        card["question"] = _clean_text(payload.get("question") or "", 600)
    if task == "sentences" and not errors:
        card["recent_errors"] = []
    trimmed = _trim_state_card(card)
    trimmed["_meta"] = {"lang": lang, "task": task, "trimmed": trimmed is not card or len(json.dumps(card, ensure_ascii=False)) > STATE_CARD_MAX_CHARS}
    return trimmed


def _validate(task: str, data: Any) -> dict[str, Any]:
    def bad() -> llm.LLMError:
        return llm.LLMError("AI 返回的内容格式不符合要求，可以点「换一版」重试。", code="bad_json", status_code=502)

    if not isinstance(data, dict):
        raise bad()
    if task == "simplify":
        text = _clean_text(data.get("text"), 3000)
        if len(text) < 4:
            raise bad()
        out = {"title": _clean_text(data.get("title"), 120), "text": text, "notes": _clean_list(data.get("notes"), limit=5, item_limit=160)}
        return out
    if task == "explain":
        meaning = _clean_text(data.get("meaning"), 800)
        if not meaning:
            raise bad()
        grammar = _clean_list(data.get("grammar"), limit=4, item_limit=300)
        kws: list[dict[str, str]] = []
        raw_kw = data.get("keywords")
        if isinstance(raw_kw, list):
            for item in raw_kw[:8]:
                if isinstance(item, dict):
                    w = _clean_text(item.get("word"), 80)
                    m = _clean_text(item.get("meaning"), 200)
                    if w:
                        kws.append({"word": w, "meaning": m})
                elif isinstance(item, str) and item.strip():
                    kws.append({"word": _clean_text(item, 80), "meaning": ""})
        return {"meaning": meaning, "grammar": grammar, "keywords": kws, "tip": _clean_text(data.get("tip"), 300)}
    if task == "sentences":
        raw = data.get("sentences")
        if not isinstance(raw, list) or not raw:
            raise bad()
        items: list[dict[str, str]] = []
        for item in raw[:8]:
            if not isinstance(item, dict):
                continue
            word = _clean_text(item.get("word"), 80)
            sentence = _clean_text(item.get("sentence"), 400)
            translation = _clean_text(item.get("translation"), 400)
            if word and sentence:
                items.append({"word": word, "sentence": sentence, "translation": translation})
        if not items:
            raise bad()
        return {"sentences": items, "tip": _clean_text(data.get("tip"), 300)}
    if task == "why_wrong":
        verdict = _clean_text(data.get("verdict"), 600)
        correction = _clean_text(data.get("correction"), 600)
        if not verdict:
            raise bad()
        return {"verdict": verdict, "correction": correction, "explanation": _clean_text(data.get("explanation"), 1200), "tip": _clean_text(data.get("tip"), 300)}
    raise llm.LLMError("不支持的学习助手任务。", code="bad_request", status_code=400)


def _user_prompt(task: str, lang: str, payload: dict[str, Any]) -> str:
    name = LANG_NAME.get(lang, lang)
    lines = ["请根据下面的状态卡完成本次%s学习任务（任务：%s），只返回 JSON。" % (name, TASKS[task]["title"])]
    text = _clean_text(payload.get("text"), 3000)
    context = _clean_text(payload.get("context"), 1500)
    if task == "simplify":
        lines.append("【需要改写的原文（%s）】\n%s" % (name, text or "（未提供，请围绕上下文里的话题写一段简短的%s短文）" % name))
        lines.append("要求：保留原文主题与关键信息，句子更短、用词更基础，篇幅约为原文的三分之二；notes 用中文说明简化了哪里。")
    elif task == "explain":
        lines.append("【需要解释的句子（%s）】\n%s" % (name, text or context or "（未提供句子）"))
        if context and context != text:
            lines.append("【上下文】\n%s" % context)
        lines.append("要求：先用中文说清整句意思，再列出语法/结构要点与关键词，最后给一句记忆提示。")
    elif task == "sentences":
        words = _clean_list(payload.get("errors"), limit=8, item_limit=60)
        if not words:
            words = _clean_list(payload.get("text"), limit=8, item_limit=60) or []
        lines.append("【需要造句的错词/生词】%s" % ("、".join(words) if words else "（未提供，请从上下文里挑 2~3 个常用词）"))
        if context:
            lines.append("【话题/上下文】\n%s" % context)
        lines.append("要求：每个词造 1 个自然、难度适合当前水平的%s例句，并给中文翻译；句子尽量短，方便记忆。" % name)
    else:  # why_wrong
        draft = _clean_text(payload.get("draft") or payload.get("answer"), 600)
        question = _clean_text(payload.get("question"), 600)
        lines.append("【题目/要求】\n%s" % (question or context or "（未提供题目，请根据用户的作答判断常见错误）"))
        lines.append("【我的作答（%s）】\n%s" % (name, draft or "（未提供作答）"))
        lines.append("【正确答案（若已知）】\n%s" % (text or "（未提供，请你判断并给出改正后的正确表达）"))
        lines.append("要求：verdict 用中文直接说清为什么错（是人话，不要堆术语）；correction 给出改正后的%s表达；explanation 讲清规则；tip 给一句好记的提示。" % name)
    return "\n\n".join(lines)


def _conn():
    con = connect()
    con.row_factory = __import__("sqlite3").Row
    return con


def _cache_out(row: Any) -> dict[str, Any]:
    parsed = {}
    try:
        parsed = json.loads(row["parsed"]) if row["parsed"] else {}
    except Exception as exc:  # noqa: BLE001
        log.warning("[assistant] ai_cache.parsed 解析失败，按空对象处理：id=%s err=%s", row["id"], exc)
        parsed = {}
    state_card = {}
    try:
        state_card = json.loads(row["state_card"]) if row["state_card"] else {}
    except Exception as exc:  # noqa: BLE001
        log.warning("[assistant] ai_cache.state_card 解析失败，按空对象处理：id=%s err=%s", row["id"], exc)
        state_card = {}
    return {
        "id": int(row["id"]),
        "task": row["task"],
        "lang": row["lang"],
        "edition": int(row["edition"] or 0),
        "status": row["status"],
        "user_confirmed": bool(row["user_confirmed"]),
        "ai_generated": True,
        "content": parsed,
        "state_card": state_card,
        "has_raw_output": bool(row["raw_output"]),
        "created_at": row["created_at"],
        "revisions_left": max(0, MAX_EDITION - int(row["edition"] or 0)),
    }


def status() -> dict[str, Any]:
    st = llm.status()
    available = bool(st.get("ready"))
    return {
        "available": available,
        "reason": "" if available else _unavailable_reason(st),
        "channel": st.get("channel", "none"),
        "release": bool(st.get("release")),
        "max_edition": MAX_EDITION,
        "tasks": [{"id": k, "title": v["title"], "desc": v["desc"]} for k, v in TASKS.items()],
    }


def _unavailable_reason(st: dict[str, Any]) -> str:
    err = str(st.get("error") or "")
    return err or "尚未配置 AI 模型。请先点击「AI 接入设置」填写你自己的 API Key（仅保存在本机）后再使用；阅读、查词、复习、拼写等非 AI 功能不受影响。"


def generate(payload: dict[str, Any], user_id: str = DEFAULT_USER) -> dict[str, Any]:
    task = str(payload.get("task") or "").strip().lower()
    if task not in TASKS:
        raise llm.LLMError("不支持的学习助手任务。", code="bad_request", status_code=400)
    try:
        lang = ai_lang.normalize(payload.get("lang"))
    except ValueError as exc:
        raise llm.LLMError(str(exc), code="bad_request", status_code=400) from exc
    try:
        edition = int(payload.get("edition") or 0)
    except Exception as exc:  # noqa: BLE001
        log.warning("[assistant] 换版序号无法解析，按初次生成处理：%s err=%s", payload.get("edition"), exc)
        edition = 0
    if edition < 0:
        edition = 0
    if edition > MAX_EDITION:
        raise llm.LLMError("这一版已经换过 %d 次了，先看看当前这版，或点「重新开始」再来一轮。" % MAX_EDITION, code="edition_limit", status_code=400)
    if task in ("explain", "simplify", "why_wrong") and not _clean_text(payload.get("text") or payload.get("context") or payload.get("draft")):
        raise llm.LLMError("请先选中需要处理的句子或文章内容，再让 AI 帮忙。", code="bad_request", status_code=400)
    if task == "sentences" and not (_clean_list(payload.get("errors"), limit=8) or _clean_text(payload.get("text") or payload.get("context"))):
        raise llm.LLMError("请先提供要用到的错词/生词，或先做几道题再来造句。", code="bad_request", status_code=400)

    st = llm.status()
    if not st.get("ready"):
        raise llm.LLMError(_unavailable_reason(st), code=str(st.get("code") or "no_key"), status_code=400)

    prof = _profile()
    level = _clean_text(payload.get("level") or prof.get("level") or "A1", 16).upper() or "A1"
    card = build_state_card(task, lang, payload)
    system = _system_prompt(task, lang, level)
    user = _user_prompt(task, lang, payload)
    started = time.time()
    raw: Any = None
    raw = llm.complete_json(system, user, max_tokens=MAX_TOKENS, temperature=TEMPERATURE, timeout=TIMEOUT_SECONDS, attempts=2)
    if isinstance(raw, str):
        raw_text = raw
        try:
            raw_obj = llm.extract_json(raw)
        except Exception as exc:
            raise llm.LLMError("AI 返回的内容格式不符合要求，可以点「换一版」重试。", code="bad_json", status_code=502) from exc
    else:
        raw_obj = raw
        raw_text = json.dumps(raw, ensure_ascii=False)
    content = _validate(task, raw_obj)
    # R5：校验目标语言输出，串语种直接拦截（不写入 ai_cache、不返回错语种内容）
    from app.modules.ai import lang_guard as _lg
    check: list[tuple[str, Any]] = []
    if task == "simplify":
        check = [("标题", content.get("title")), ("改写正文", content.get("text"))]
    elif task == "sentences":
        for it in content.get("sentences") or []:
            if isinstance(it, dict):
                check.append(("造句", it.get("sentence")))
    elif task == "why_wrong":
        check = [("订正句", content.get("correction"))]
    _lg.check_fields(lang, check)
    now = _now()
    con = _conn()
    try:
        cur = con.execute(
            "INSERT INTO ai_cache(user_id, task, lang, state_card, raw_output, parsed, status, user_confirmed, edition, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (user_id, task, lang, json.dumps(card, ensure_ascii=False), raw_text[:20000], json.dumps(content, ensure_ascii=False), "draft", 0, edition, now, now),
        )
        cache_id = int(cur.lastrowid)
        # 只保留每个任务最近 200 条缓存
        con.execute(
            "DELETE FROM ai_cache WHERE user_id=? AND task=? AND id NOT IN (SELECT id FROM ai_cache WHERE user_id=? AND task=? ORDER BY id DESC LIMIT ?)",
            (user_id, task, user_id, task, CACHE_KEEP),
        )
        con.commit()
        row = con.execute("SELECT * FROM ai_cache WHERE id=?", (cache_id,)).fetchone()
    finally:
        con.close()
    out = _cache_out(row)
    out["latency_ms"] = int((time.time() - started) * 1000)
    out["_raw_type"] = type(raw).__name__
    out.pop("_raw_type", None)
    return out


def confirm(cache_id: int, payload: dict[str, Any], user_id: str = DEFAULT_USER) -> dict[str, Any]:
    """用户确认采纳：只更新 ai_cache（写入用户编辑后的最终文本并把 user_confirmed 置 1）。"""
    con = _conn()
    try:
        row = con.execute("SELECT * FROM ai_cache WHERE id=? AND user_id=?", (cache_id, user_id)).fetchone()
        if not row:
            raise llm.LLMError("找不到这条 AI 草稿（可能已被清理），请重新生成。", code="not_found", status_code=404)
        parsed = {}
        try:
            parsed = json.loads(row["parsed"]) if row["parsed"] else {}
        except Exception as exc:  # noqa: BLE001
            log.warning("[assistant] 确认采纳时解析草稿失败，按空对象处理：id=%s err=%s", cache_id, exc)
            parsed = {}
        edited = payload.get("content")
        if isinstance(edited, dict):
            task = row["task"]
            try:
                parsed = _validate(task, edited)
            except llm.LLMError:
                # 允许用户自由编辑，但保持结构化包裹
                parsed = edited
        elif isinstance(edited, str) and edited.strip():
            parsed = dict(parsed)
            parsed["text"] = _clean_text(edited, 4000)
        now = _now()
        con.execute(
            "UPDATE ai_cache SET parsed=?, status='confirmed', user_confirmed=1, updated_at=? WHERE id=? AND user_id=?",
            (json.dumps(parsed, ensure_ascii=False), now, cache_id, user_id),
        )
        con.commit()
        row = con.execute("SELECT * FROM ai_cache WHERE id=?", (cache_id,)).fetchone()
    finally:
        con.close()
    return _cache_out(row)


def history(task: str | None = None, limit: int = 20, user_id: str = DEFAULT_USER) -> dict[str, Any]:
    con = _conn()
    try:
        sql = "SELECT * FROM ai_cache WHERE user_id=?"
        args: list[Any] = [user_id]
        if task and task in TASKS:
            sql += " AND task=?"
            args.append(task)
        sql += " ORDER BY id DESC LIMIT ?"
        args.append(max(1, min(int(limit or 20), 50)))
        rows = con.execute(sql, args).fetchall()
    finally:
        con.close()
    return {"items": [_cache_out(r) for r in rows], "total": len(rows)}


def get(cache_id: int, user_id: str = DEFAULT_USER) -> dict[str, Any]:
    con = _conn()
    try:
        row = con.execute("SELECT * FROM ai_cache WHERE id=? AND user_id=?", (cache_id, user_id)).fetchone()
    finally:
        con.close()
    if not row:
        raise llm.LLMError("找不到这条 AI 草稿（可能已被清理），请重新生成。", code="not_found", status_code=404)
    return _cache_out(row)
