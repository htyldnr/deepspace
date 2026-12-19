# -*- coding: utf-8 -*-
"""语法 · 音标模块业务层：规则判断、事务、组装响应；SQL 只在 repository 里。"""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timedelta

from app.core.config import DEFAULT_USER
from app.infra import audio
from app.modules.grammar import repository as repo


# ---------------------------------------------------------------------------
# 小工具
# ---------------------------------------------------------------------------

def _today() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _date_add(date_str: str, days: int) -> str:
    base = datetime.strptime(date_str, "%Y-%m-%d")
    return (base + timedelta(days=max(0, int(days)))).strftime("%Y-%m-%d")


def _tomorrow() -> str:
    return _date_add(_today(), 1)


def _interval(stability: int) -> int:
    """FSRS 简化间隔：1天→1，2→3，3→7，>3→round(3*2.5^(s-3))，上限 365。"""
    if stability <= 1:
        return 1
    if stability == 2:
        return 3
    if stability == 3:
        return 7
    return min(365, max(7, round(3 * (2.5 ** (stability - 3)))))


def _parse_json(text, default):
    if text is None or text == "":
        return default
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return default


def _parse_content(content_json) -> dict:
    data = _parse_json(content_json, {"blocks": []})
    if isinstance(data, list):
        return {"blocks": data}
    if not isinstance(data, dict):
        return {"blocks": []}
    if not isinstance(data.get("blocks"), list):
        data["blocks"] = []
    return data


def _state_values(row) -> dict:
    if row is None:
        return {
            "viewed": 0, "learned": 0, "learned_by": None, "learned_at": None,
            "wrong_times": 0, "wrong_at": None, "fsrs": None,
        }
    fsrs = _parse_json(row["fsrs_json"], None)
    if not isinstance(fsrs, dict):
        fsrs = None
    return {
        "viewed": int(row["viewed"] or 0),
        "learned": int(row["learned"] or 0),
        "learned_by": row["learned_by"],
        "learned_at": row["learned_at"],
        "wrong_times": int(row["wrong_times"] or 0),
        "wrong_at": row["wrong_at"],
        "fsrs": fsrs,
    }


def _save_state(con, user_id, book_id, topic_id, st):
    repo.upsert_state(
        con, user_id, book_id, topic_id,
        viewed=int(st["viewed"] or 0),
        learned=int(st["learned"] or 0),
        learned_by=st["learned_by"],
        learned_at=st["learned_at"],
        wrong_times=int(st["wrong_times"] or 0),
        wrong_at=st["wrong_at"],
        fsrs_json=json.dumps(st["fsrs"], ensure_ascii=False) if st["fsrs"] else None,
    )


def _topic_item(row, state_row=None) -> dict:
    st = _state_values(state_row)
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "kind": row["kind"],
        "category": row["category"] if "category" in row.keys() else "",
        "level": row["level"] if "level" in row.keys() else "",
        "summary": row["summary"] if "summary" in row.keys() else "",
        "symbol": row["symbol"] if "symbol" in row.keys() else "",
        "seq": row["seq"] if "seq" in row.keys() else 0,
        "section": row["section"] if "section" in row.keys() else "",
        "viewed": st["viewed"],
        "learned": st["learned"],
        "learned_by": st["learned_by"],
        "learned_at": st["learned_at"],
        "wrong_times": st["wrong_times"],
        "wrong_at": st["wrong_at"],
        "fsrs": st["fsrs"],
    }


def _topic_state_out(topic_id: int, state_row=None) -> dict:
    st = _state_values(state_row)
    return {"topic_id": topic_id, **st}


def _option_texts(row) -> list[str]:
    options = _parse_json(row["options_json"], [])
    if not isinstance(options, list):
        return []
    out: list[str] = []
    for item in options:
        if isinstance(item, dict):
            text = item.get("text") or item.get("label") or item.get("value") or ""
            out.append(str(text))
        else:
            out.append(str(item))
    return out


def _expected_answer(row):
    ans = _parse_json(row["answer_json"], [])
    if row["type"] == "fill":
        if isinstance(ans, str):
            return [ans]
        if isinstance(ans, list):
            return [str(x) for x in ans]
        return [str(ans)]
    if row["type"] == "choice":
        if isinstance(ans, int):
            return [ans]
        if isinstance(ans, list):
            out = []
            for x in ans:
                try:
                    out.append(int(x))
                except (TypeError, ValueError):
                    pass
            return out
        return []
    if row["type"] == "order":
        if isinstance(ans, list):
            out = []
            for x in ans:
                try:
                    out.append(int(x))
                except (TypeError, ValueError):
                    pass
            return out
        return []
    return []


def _norm(text: str) -> str:
    s = str(text or "").strip().lower()
    s = re.sub(r"\s+", " ", s)
    s = s.strip(" .,!?;:\"'`“”‘’")
    return s


def _grade(row, answer) -> bool:
    expected = _expected_answer(row)
    qtype = row["type"]
    if qtype == "choice":
        if isinstance(answer, list):
            answer = answer[0] if answer else None
        try:
            picked = int(answer)
        except (TypeError, ValueError):
            return False
        return picked in expected
    if qtype == "order":
        if not isinstance(answer, list):
            return False
        picked: list[int] = []
        for x in answer:
            try:
                picked.append(int(x))
            except (TypeError, ValueError):
                return False
        return picked == expected
    if qtype == "fill":
        if isinstance(answer, str):
            got = [answer]
        elif isinstance(answer, list):
            got = [str(x) for x in answer]
        else:
            return False
        if len(got) != len(expected):
            return False
        for g, want in zip(got, expected):
            alts = [a for a in str(want).split("|")]
            if not any(_norm(g) == _norm(a) for a in alts):
                return False
        return True
    return False


def _display_answer(row) -> str:
    expected = _expected_answer(row)
    options = _option_texts(row)
    qtype = row["type"]
    if qtype == "choice":
        if expected and 0 <= expected[0] < len(options):
            return options[expected[0]]
        return " / ".join(str(x) for x in expected)
    if qtype == "order":
        return " ".join(options[i] for i in expected if 0 <= i < len(options))
    return " / ".join(str(x) for x in expected)


def _question_out(con, ex_row) -> dict:
    topic = repo.get_topic_brief(con, ex_row["topic_id"])
    return {
        "exercise_id": ex_row["id"],
        "topic_id": ex_row["topic_id"],
        "topic_title": topic["title"] if topic else "",
        "topic_symbol": topic["symbol"] if topic else "",
        "type": ex_row["type"],
        "prompt": ex_row["prompt"],
        "options": _option_texts(ex_row),
        "audio_text": ex_row["audio_text"] if "audio_text" in ex_row.keys() else "",
    }


def _exercise_public(ex_row) -> dict:
    return {
        "id": ex_row["id"],
        "topic_id": ex_row["topic_id"],
        "type": ex_row["type"],
        "prompt": ex_row["prompt"],
        "options": _option_texts(ex_row),
        "audio_text": ex_row["audio_text"] if "audio_text" in ex_row.keys() else "",
    }


# ---------------------------------------------------------------------------
# 书 / 设置
# ---------------------------------------------------------------------------

# 英语分级语法书是「累积范围」的入口：stage-b1 表示 CEFR B1 及以下
# 已收录的掌握内容，而不是只包含 B1 一册。其他教材/音标书保持单书语义。
_STAGE_SCOPES = {"a1": 1, "a2": 2, "b1": 3, "b2": 4, "c1": 5, "c2": 6}
_STAGE_LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")


def _scope_context(con, book_id: str) -> dict:
    """解析请求的书。英语 stage-* 是虚拟累积范围，其余保持原样。

    虚拟范围内每个知识点只归属第一次出现的真实分级书（owner）。状态、
    日志和作答都写到 owner，因此升级课程后旧进度仍可读取；仅会话按所请求
    的范围隔离，避免把 A2 的进行中练习带进 B1 页面。
    """
    row = repo.get_book_row(con, book_id)
    if row is None:
        raise LookupError(f"语法书不存在：{book_id}")
    m = re.fullmatch(r"stage-(a1|a2|b1|b2|c1|c2)", str(book_id))
    if not m or row["kind"] != "stage":
        return {"id": book_id, "row": row, "virtual": False, "members": [row], "target": ""}
    target_rank = _STAGE_SCOPES[m.group(1)]
    members = []
    for r in repo.list_books(con):
        mm = re.fullmatch(r"stage-(a1|a2|b1|b2|c1|c2)", str(r["id"]))
        if mm and r["kind"] == "stage" and _STAGE_SCOPES[mm.group(1)] <= target_rank:
            members.append(r)
    members.sort(key=lambda r: (_STAGE_SCOPES[r["id"].split("-", 1)[1]], int(r["sort"] or 0), r["id"]))
    return {"id": book_id, "row": row, "virtual": True, "members": members,
            "target": _STAGE_LEVELS[target_rank - 1]}


def _scope_entries(con, ctx) -> list:
    if not ctx["virtual"]:
        return repo.list_entry_rows(con, ctx["id"])
    if "_entries" in ctx:
        return ctx["_entries"]
    rows, owners, seen, seq = [], {}, set(), 0
    for member in ctx["members"]:
        for e in repo.list_entry_rows(con, member["id"]):
            tid = int(e["id"])
            if tid in seen:
                continue
            seen.add(tid)
            seq += 1
            item = dict(e)
            item["seq"] = seq
            rows.append(item)
            owners[tid] = member["id"]
    ctx["_entries"] = rows
    ctx["_owners"] = owners
    return rows


def _scope_states(con, user_id, ctx) -> dict:
    if not ctx["virtual"]:
        return repo.list_state_rows(con, user_id, ctx["id"])
    _scope_entries(con, ctx)
    out = {}
    for member in ctx["members"]:
        for tid, row in repo.list_state_rows(con, user_id, member["id"]).items():
            if ctx["_owners"].get(int(tid)) == member["id"]:
                out[int(tid)] = row
    return out


def _scope_owner(con, ctx, topic_id: int) -> str:
    if not ctx["virtual"]:
        return ctx["id"]
    _scope_entries(con, ctx)
    return ctx["_owners"].get(int(topic_id), ctx["id"])


def _scope_entry(con, ctx, topic_id: int):
    for e in _scope_entries(con, ctx):
        if int(e["id"]) == int(topic_id):
            return e
    return None


def _scope_member_rows(con, ctx, fetch) -> list:
    """把各真实分级书的动态队列合成一份，按知识点去重并保持累积目录顺序。"""
    entries = _scope_entries(con, ctx)
    seq_by_id = {int(e["id"]): int(e["seq"]) for e in entries}
    out, seen = [], set()
    for member in ctx["members"]:
        for row in fetch(member["id"]):
            tid = int(row["id"])
            if tid in seen or ctx["_owners"].get(tid) != member["id"]:
                continue
            seen.add(tid)
            item = dict(row)
            item["seq"] = seq_by_id.get(tid, int(row["seq"] or 0))
            out.append(item)
    return out

def _book_or_404(con, book_id: str):
    return _scope_context(con, book_id)["row"]


def _settings(con, user_id: str, book_id: str) -> dict:
    row = repo.get_settings_row(con, user_id, book_id)
    if row is None:
        return {"per_day": 3, "review_total": 10}
    return {"per_day": int(row["per_day"]), "review_total": int(row["review_total"])}


def _book_out(con, user_id: str, row) -> dict:
    ctx = _scope_context(con, row["id"])
    entries = _scope_entries(con, ctx)
    states = _scope_states(con, user_id, ctx)
    learned = viewed = wrong = 0
    for e in entries:
        s = states.get(e["id"])
        if s is None:
            continue
        if s["learned"]:
            learned += 1
        if s["viewed"]:
            viewed += 1
        if s["wrong_times"] and s["wrong_times"] > 0:
            wrong += 1
    settings = _settings(con, user_id, ctx["id"])
    out = {
        "id": row["id"],
        "name": row["name"],
        "kind": row["kind"],
        "level": row["level"] or "",
        "description": row["description"] or "",
        "sort": int(row["sort"] or 0),
        "total": len(entries),
        "learned": learned,
        "viewed": viewed,
        "wrong": wrong,
        "per_day": settings["per_day"],
        "review_total": settings["review_total"],
    }
    if ctx["virtual"]:
        included = []
        for member in ctx["members"]:
            count = sum(1 for e in entries if ctx["_owners"].get(int(e["id"])) == member["id"])
            if count:
                mm = re.fullmatch(r"stage-(a1|a2|b1|b2|c1|c2)", str(member["id"]))
                included.append({"id": member["id"], "name": member["name"],
                                 "level": _STAGE_LEVELS[_STAGE_SCOPES[mm.group(1)] - 1], "count": count})
        target = ctx["target"]
        detail = "、".join(x["name"] for x in included)
        summary = (f"按当前课程目标 {target} 累积显示已收录的语法：共 {len(entries)} 条，"
                   f"来自 {len(included)} 本分级教程（{detail}），已按知识点去重。"
                   f"已包含目标 {target} 及以下的前置与复习内容；高于 {target} 的语法已自动排除。")
        out.update({"description": summary, "scope": True, "scope_summary": summary,
                    "scope_target": target, "scope_included": included})
    return out


def bootstrap_data(con, user_id: str = DEFAULT_USER) -> dict:
    rows = repo.list_books(con)
    books = [_book_out(con, user_id, r) for r in rows]
    return {"books": books, "book": books[0]["id"] if books else ""}


def get_settings(con, user_id: str, book_id: str) -> dict:
    ctx = _scope_context(con, book_id)
    s = _settings(con, user_id, book_id)
    return {"book_id": book_id, **s}


def save_settings(con, user_id: str, book_id: str, per_day: int, review_total: int) -> dict:
    ctx = _scope_context(con, book_id)
    per_day = int(per_day)
    review_total = int(review_total)
    if not (1 <= per_day <= 50):
        raise ValueError("每日新学数量必须在 1~50 之间")
    if not (1 <= review_total <= 100):
        raise ValueError("今日复习总数必须在 1~100 之间")
    repo.upsert_settings(con, user_id, book_id, per_day, review_total)
    con.commit()
    return {"book_id": book_id, "per_day": per_day, "review_total": review_total}


# ---------------------------------------------------------------------------
# 目录 / 知识点详情 / 标记
# ---------------------------------------------------------------------------

def get_book_topics(con, user_id: str, book_id: str) -> dict:
    ctx = _scope_context(con, book_id)
    book_row = ctx["row"]
    entries = _scope_entries(con, ctx)
    states = _scope_states(con, user_id, ctx)
    items: list[dict] = []
    sections: dict[str, list[dict]] = {}
    for e in entries:
        item = _topic_item(e, states.get(e["id"]))
        items.append(item)
        sec = item["section"] or "未分组"
        sections.setdefault(sec, []).append(item)
    return {
        "book": _book_out(con, user_id, book_row),
        "total": len(items),
        "sections": [{"section": k, "topics": v} for k, v in sections.items()],
        "topics": items,
    }


def get_topic_detail(con, user_id: str, book_id: str, topic_id: int) -> dict:
    ctx = _scope_context(con, book_id)
    topic_row = repo.get_topic_row(con, topic_id)
    if topic_row is None:
        raise LookupError("知识点不存在")
    entry = _scope_entry(con, ctx, topic_id)
    if entry is None:
        raise LookupError("该知识点不在当前书中")
    state_row = repo.get_state_row(con, user_id, _scope_owner(con, ctx, topic_id), topic_id)
    merged = dict(topic_row)
    merged.update({"seq": entry["seq"], "section": entry["section"]})
    exercises = [_exercise_public(e) for e in repo.list_topic_exercises(con, topic_id)]
    return {
        "book_id": book_id,
        "topic": _topic_item(merged, state_row),
        "content": _parse_content(topic_row["content_json"]),
        "exercises": exercises,
    }


def mark_viewed(con, user_id: str, book_id: str, topic_id: int) -> dict:
    ctx = _scope_context(con, book_id)
    if _scope_entry(con, ctx, topic_id) is None:
        raise LookupError("该知识点不在当前书中")
    owner = _scope_owner(con, ctx, topic_id)
    row = repo.get_state_row(con, user_id, owner, topic_id)
    st = _state_values(row)
    if not st["viewed"]:
        st["viewed"] = 1
        _save_state(con, user_id, owner, topic_id, st)
        con.commit()
    return _topic_state_out(topic_id, repo.get_state_row(con, user_id, owner, topic_id))


def mark_learned(con, user_id: str, book_id: str, topic_id: int, learned: bool) -> dict:
    ctx = _scope_context(con, book_id)
    if _scope_entry(con, ctx, topic_id) is None:
        raise LookupError("该知识点不在当前书中")
    owner = _scope_owner(con, ctx, topic_id)
    row = repo.get_state_row(con, user_id, owner, topic_id)
    st = _state_values(row)
    if learned:
        st["learned"] = 1
        st["learned_by"] = "manual"  # 手动标记是最高权限
        st["learned_at"] = _now()
        st["fsrs"] = {"due": _tomorrow(), "stability": 1}
    else:
        st["learned"] = 0
        st["learned_by"] = None
        st["learned_at"] = None
        st["fsrs"] = None
    _save_state(con, user_id, owner, topic_id, st)
    con.commit()
    return _topic_state_out(topic_id, repo.get_state_row(con, user_id, owner, topic_id))


# ---------------------------------------------------------------------------
# 今日学习 / 复习 / 错题 / 统计
# ---------------------------------------------------------------------------

def _topic_items_from_rows(rows, states) -> list[dict]:
    return [_topic_item(r, states.get(r["id"])) for r in rows]


def today_plan(con, user_id: str, book_id: str) -> dict:
    ctx = _scope_context(con, book_id)
    settings = _settings(con, user_id, book_id)
    date = _today()
    entries = _scope_entries(con, ctx)
    states = _scope_states(con, user_id, ctx)
    if ctx["virtual"]:
        learned_today_rows = _scope_member_rows(
            con, ctx, lambda bid: repo.list_learned_today_rows(con, user_id, bid, date))
    else:
        learned_today_rows = repo.list_learned_today_rows(con, user_id, book_id, date)
    learned_today_count = len(learned_today_rows)
    cap = max(0, settings["per_day"] - learned_today_count)
    unlearned = [e for e in entries if not (states.get(e["id"]) and states[e["id"]]["learned"])]
    new_rows = unlearned[:cap]
    if ctx["virtual"]:
        due_rows = _scope_member_rows(
            con, ctx,
            lambda bid: repo.list_due_review_rows(con, user_id, bid, date, settings["review_total"]))
        due_rows.sort(key=lambda r: (str(r["due"] or "9999-12-31"), int(r["seq"] or 0)))
        due_rows = due_rows[:settings["review_total"]]
    else:
        due_rows = repo.list_due_review_rows(con, user_id, book_id, date, settings["review_total"])
    new_topics = _topic_items_from_rows(new_rows, states)
    review_topics = _topic_items_from_rows(due_rows, states)
    return {
        "date": date,
        "book_id": book_id,
        "per_day": settings["per_day"],
        "review_total": settings["review_total"],
        "learned_today_count": learned_today_count,
        "learned_today": _topic_items_from_rows(learned_today_rows, states),
        "new_topics": new_topics,
        "review_topics": review_topics,
        "done": not new_topics and not review_topics,
    }


def get_stats(con, user_id: str, book_id: str) -> dict:
    ctx = _scope_context(con, book_id)
    date = _today()
    entries = _scope_entries(con, ctx)
    states = _scope_states(con, user_id, ctx)
    learned = viewed = wrong = 0
    for e in entries:
        st = states.get(e["id"])
        if st is None:
            continue
        if st["learned"]:
            learned += 1
        if st["viewed"]:
            viewed += 1
        if st["wrong_times"] and st["wrong_times"] > 0:
            wrong += 1
    settings = _settings(con, user_id, book_id)
    if ctx["virtual"]:
        learned_today = len(_scope_member_rows(
            con, ctx, lambda bid: repo.list_learned_today_rows(con, user_id, bid, date)))
        member_logs = [repo.today_log_stats(con, user_id, m["id"], date) for m in ctx["members"]]
        logs = {k: sum(int(r[k] or 0) for r in member_logs if r) for k in ("reviewed", "correct", "wrong")}
    else:
        learned_today = len(repo.list_learned_today_rows(con, user_id, book_id, date))
        logs = repo.today_log_stats(con, user_id, book_id, date)
    return {
        "book_id": book_id,
        "date": date,
        "total": len(entries),
        "viewed": viewed,
        "learned": learned,
        "wrong": wrong,
        "today_learned": learned_today,
        "today_reviewed": int(logs["reviewed"] or 0) if logs else 0,
        "today_correct": int(logs["correct"] or 0) if logs else 0,
        "today_wrong": int(logs["wrong"] or 0) if logs else 0,
        "per_day": settings["per_day"],
        "review_total": settings["review_total"],
    }


def get_review_plan(con, user_id: str, book_id: str) -> dict:
    plan = today_plan(con, user_id, book_id)
    return {
        "date": plan["date"],
        "book_id": book_id,
        "review_total": plan["review_total"],
        "due_topics": plan["review_topics"],
        "stats": get_stats(con, user_id, book_id),
    }


def list_wrong(con, user_id: str, book_id: str) -> dict:
    ctx = _scope_context(con, book_id)
    states = _scope_states(con, user_id, ctx)
    if ctx["virtual"]:
        rows = _scope_member_rows(con, ctx, lambda bid: repo.list_wrong_rows(con, user_id, bid))
    else:
        rows = repo.list_wrong_rows(con, user_id, book_id)
    return {"book_id": book_id, "topics": _topic_items_from_rows(rows, states)}


def remove_wrong(con, user_id: str, book_id: str, topic_id: int) -> dict:
    ctx = _scope_context(con, book_id)
    if _scope_entry(con, ctx, topic_id) is None:
        raise LookupError("该知识点不在当前书中")
    owner = _scope_owner(con, ctx, topic_id)
    st = _state_values(repo.get_state_row(con, user_id, owner, topic_id))
    st["wrong_times"] = 0
    st["wrong_at"] = None
    _save_state(con, user_id, owner, topic_id, st)
    con.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

def _session_out(con, sess) -> dict:
    qids = _parse_json(sess["questions_json"], [])
    idx = int(sess["index_no"] or 0)
    question = None
    if idx < len(qids):
        ex = repo.get_exercise_row(con, int(qids[idx]))
        if ex is not None:
            question = _question_out(con, ex)
    return {
        "session_id": sess["id"],
        "book_id": sess["book_id"],
        "kind": sess["kind"],
        "mode": sess["mode"],
        "total": int(sess["total"] or 0),
        "done": int(sess["done"] or 0),
        "index_no": idx,
        "correct_cnt": int(sess["correct_cnt"] or 0),
        "question": question,
        "started_at": sess["started_at"],
        "finished": bool(sess["finished_at"]),
    }


def _session_summary(con, user_id: str, sess) -> dict:
    ctx = _scope_context(con, sess["book_id"])
    answers = _parse_json(sess["answers_json"], [])
    topics = [int(x) for x in _parse_json(sess["topics_json"], [])]
    answered = len(answers)
    correct = sum(1 for a in answers if a.get("correct"))
    wrong = answered - correct
    learned_topics: list[dict] = []
    wrong_topics: list[dict] = []
    seen_wrong: set[int] = set()
    for tid in topics:
        topic = repo.get_topic_brief(con, tid)
        if topic is None:
            continue
        st_row = repo.get_state_row(con, user_id, _scope_owner(con, ctx, tid), tid)
        st = _state_values(st_row)
        info = {"id": tid, "title": topic["title"], "symbol": topic["symbol"], "kind": topic["kind"]}
        if st["learned"]:
            learned_topics.append(info)
        if any(not a.get("correct") and int(a.get("topic_id", -1)) == tid for a in answers):
            if tid not in seen_wrong:
                seen_wrong.add(tid)
                wrong_topics.append(info)
    return {
        "session_id": sess["id"],
        "book_id": sess["book_id"],
        "kind": sess["kind"],
        "total": int(sess["total"] or 0),
        "answered": answered,
        "correct": correct,
        "wrong": wrong,
        "correct_rate": round(correct / answered * 100) if answered else 0,
        "learned_topics": learned_topics,
        "wrong_topics": wrong_topics,
        "finished": True,
    }


def list_exercises_for_topics(con, topic_ids: list[int]) -> list[int]:
    qids: list[int] = []
    for tid in topic_ids:
        qids.extend(e["id"] for e in repo.list_topic_exercises(con, tid))
    return qids


def create_session(
    con, user_id: str, book_id: str, kind: str,
    topic_ids: list[int] | None = None, mode: str | None = None,
) -> dict:
    _book_or_404(con, book_id)
    kind = (kind or "learn").strip()
    if kind not in ("learn", "review", "free", "wrong"):
        raise ValueError("不支持的会话类型")
    ctx = _scope_context(con, book_id)
    entries = _scope_entries(con, ctx)
    entry_ids = [int(e["id"]) for e in entries]
    valid = set(entry_ids)
    picked = [int(x) for x in (topic_ids or [])]
    if any(t not in valid for t in picked):
        raise LookupError("知识点不在本书中")

    chosen: list[int] = []
    qids: list[int] = []

    if kind == "learn":
        if not picked:
            raise ValueError("请选择要学习的知识点")
        for tid in picked:
            exs = repo.list_topic_exercises(con, tid)
            if not exs:
                continue
            chosen.append(tid)
            qids.extend(e["id"] for e in exs)
    elif kind == "review":
        plan = today_plan(con, user_id, book_id)
        due_ids = [int(t["id"]) for t in plan["review_topics"]]
        if picked:
            due_ids = [t for t in due_ids if t in set(picked)]
        if not due_ids:
            raise ValueError("今天没有到期的复习")
        for tid in due_ids:
            exs = repo.list_topic_exercises(con, tid)
            if not exs:
                continue
            pref = repo.prefer_wrong_exercise(con, user_id, _scope_owner(con, ctx, tid), tid)
            ex_ids = [e["id"] for e in exs]
            eid = pref if pref in ex_ids else ex_ids[0]
            chosen.append(tid)
            qids.append(eid)
    elif kind == "wrong":
        wrong_ids = [int(t["id"]) for t in list_wrong(con, user_id, book_id)["topics"]]
        if picked:
            wrong_ids = [t for t in wrong_ids if t in set(picked)]
        if not wrong_ids:
            raise ValueError("错题本是空的")
        for tid in wrong_ids:
            exs = repo.list_topic_exercises(con, tid)
            if not exs:
                continue
            chosen.append(tid)
            qids.extend(e["id"] for e in exs)
    else:  # free
        if not picked:
            raise ValueError("请选择要练习的知识点")
        for tid in picked:
            exs = repo.list_topic_exercises(con, tid)
            if not exs:
                continue
            chosen.append(tid)
            qids.extend(e["id"] for e in exs)

    seen: set[int] = set()
    qids = [x for x in qids if not (x in seen or seen.add(x))]
    if not qids:
        raise ValueError("所选知识点暂无练习题")

    repo.close_open_sessions(con, user_id, book_id)
    session_id = uuid.uuid4().hex
    repo.insert_session(
        con, session_id=session_id, user_id=user_id, book_id=book_id, kind=kind,
        mode=mode, topics_json=json.dumps(chosen), questions_json=json.dumps(qids),
        total=len(qids),
    )
    con.commit()
    return _session_out(con, repo.get_session_row(con, session_id))


def get_active_session(con, user_id: str, book_id: str) -> dict | None:
    _book_or_404(con, book_id)
    sess = repo.get_active_session_row(con, user_id, book_id)
    if sess is None:
        return None
    return _session_out(con, sess)


def _apply_answer(
    con, user_id: str, book_id: str, sess, ex_row, qids: list[int],
    answers: list[dict], ex_map: dict, correct: bool, duration_ms: int | None,
):
    topic_id = int(ex_row["topic_id"])
    ctx = _scope_context(con, book_id)
    owner = _scope_owner(con, ctx, topic_id)
    kind = sess["kind"]
    date = _today()
    now = _now()
    st = _state_values(repo.get_state_row(con, user_id, owner, topic_id))

    if not correct:
        st["wrong_times"] = int(st["wrong_times"] or 0) + 1
        st["wrong_at"] = now
        if kind == "review":
            st["fsrs"] = {"due": _tomorrow(), "stability": 1}
    else:
        if kind == "review":
            old_fsrs = st["fsrs"] if isinstance(st["fsrs"], dict) else {}
            old_stab = int(old_fsrs.get("stability") or 1)
            new_stab = min(365, old_stab + 1)
            st["fsrs"] = {"due": _date_add(date, _interval(new_stab)), "stability": new_stab}

    # 判断这个知识点在本次会话里的题是否全部答完
    topic_qids = [qid for qid in qids if int(ex_map[qid]["topic_id"]) == topic_id]
    answered_ids = {int(a["exercise_id"]) for a in answers}
    complete = all(qid in answered_ids for qid in topic_qids)
    topic_answers = [
        a for a in answers if int(ex_map[int(a["exercise_id"])]["topic_id"]) == topic_id
    ]
    all_ok = complete and all(a.get("correct") for a in topic_answers)

    if complete:
        if kind == "learn":
            if all_ok:
                st["learned"] = 1
                st["learned_by"] = st["learned_by"] or "auto"
                st["learned_at"] = st["learned_at"] or now
                st["fsrs"] = {"due": _tomorrow(), "stability": 1}
        elif kind == "wrong":
            if all_ok:
                st["wrong_times"] = 0
                st["wrong_at"] = None
                st["learned"] = 1
                st["learned_by"] = st["learned_by"] or "auto"
                st["learned_at"] = st["learned_at"] or now
                st["fsrs"] = {"due": _tomorrow(), "stability": 1}
        # free 不改 learned；review 已在上面改 fsrs / wrong_times

    _save_state(con, user_id, owner, topic_id, st)
    repo.insert_log(
        con, user_id=user_id, book_id=owner, date=date, topic_id=topic_id,
        exercise_id=int(ex_row["id"]), mode=kind, result=1 if correct else 0,
        wrong_times=int(st["wrong_times"] or 0), duration_ms=duration_ms,
    )


def answer_session(
    con, user_id: str, session_id: str, exercise_id: int,
    answer, duration_ms: int | None = None,
) -> dict:
    sess = repo.get_session_row(con, session_id)
    if sess is None or sess["user_id"] != user_id:
        raise LookupError("会话不存在")
    if sess["finished_at"]:
        raise ValueError("会话已结束")
    qids = [int(x) for x in _parse_json(sess["questions_json"], [])]
    answers = _parse_json(sess["answers_json"], [])
    idx = len(answers)
    if idx >= len(qids):
        raise ValueError("本会话题目已答完")
    expected_id = qids[idx]
    if int(exercise_id) != expected_id:
        raise ValueError("题目顺序不匹配，请刷新会话")
    ex_row = repo.get_exercise_row(con, expected_id)
    if ex_row is None:
        raise LookupError("题目不存在")
    ex_map = repo.get_exercises_by_ids(con, qids)
    correct = _grade(ex_row, answer)
    correct_answer = _display_answer(ex_row)
    analysis = ex_row["analysis"] or ""
    duration = int(duration_ms) if duration_ms is not None else None
    answers.append({
        "exercise_id": expected_id,
        "topic_id": int(ex_row["topic_id"]),
        "answer": answer,
        "correct": bool(correct),
        "duration_ms": duration,
        "at": _now(),
    })
    _apply_answer(
        con, user_id, sess["book_id"], sess, ex_row, qids, answers, ex_map,
        bool(correct), duration,
    )
    correct_cnt = int(sess["correct_cnt"] or 0) + (1 if correct else 0)
    new_index = idx + 1
    finished = new_index >= len(qids)
    repo.update_session_progress(
        con, session_id, answers_json=json.dumps(answers, ensure_ascii=False),
        index_no=new_index, done=new_index, correct_cnt=correct_cnt, finished=finished,
    )
    con.commit()
    updated = repo.get_session_row(con, session_id)
    next_question = None
    if not finished and new_index < len(qids):
        nxt = repo.get_exercise_row(con, qids[new_index])
        if nxt is not None:
            next_question = _question_out(con, nxt)
    summary = _session_summary(con, user_id, updated) if finished else None
    return {
        "correct": bool(correct),
        "correct_answer": correct_answer,
        "analysis": analysis,
        "done": new_index,
        "total": len(qids),
        "correct_cnt": correct_cnt,
        "finished": finished,
        "next": next_question,
        "summary": summary,
    }


def finish_session(con, user_id: str, session_id: str) -> dict:
    sess = repo.get_session_row(con, session_id)
    if sess is None or sess["user_id"] != user_id:
        raise LookupError("会话不存在")
    if not sess["finished_at"]:
        repo.finish_session_row(con, session_id)
        con.commit()
        sess = repo.get_session_row(con, session_id)
    return _session_summary(con, user_id, sess)


# ---------------------------------------------------------------------------
# 发音
# ---------------------------------------------------------------------------

def get_audio_devices() -> dict:
    try:
        return {"devices": audio.list_audio_devices()}
    except Exception:
        return {"devices": []}


def speak(text: str, lang: str = "en-US", device: str = "") -> dict:
    try:
        result = audio.speak(text, lang=lang, device=device)
    except Exception as e:  # 音频服务不可用时不崩，返回 400
        raise ValueError(f"发音失败：{e}")
    if isinstance(result, dict):
        return {"ok": bool(result.get("ok", True)), "error": str(result.get("error") or "")}
    return {"ok": True}
