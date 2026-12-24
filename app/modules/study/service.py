# -*- coding: utf-8 -*-
"""学习日历与学习进度业务层。

- 日历按自然日实时汇总各模块已有的学习记录（单词、语法/音标、练习会话、每日笔记），
  不额外复制学习数据，避免数据不一致。
- 学习进度上下文供 AI 模块使用：把当前词书难度、已学单词、今日单词、已学语法
  组装成提示词，保证生成内容与用户当前进度匹配。
"""
from __future__ import annotations

import calendar as _calendar
import json
import re
import time
from datetime import date, datetime, timedelta
from typing import Any

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# 词书 → (CEFR 等级, 中文难度说明)
BOOK_LEVEL_INFO: dict[str, tuple[str, str]] = {
    "zhongkao": ("A2", "初中 / 中考水平"),
    "gaokao": ("B1", "高中 / 高考水平"),
    "cet4": ("B1", "大学英语四级水平"),
    "cet6": ("B2", "大学英语六级水平"),
    "kaoyan": ("B2", "考研英语水平"),
    "ielts": ("B2", "雅思水平"),
    "toefl": ("B2", "托福水平"),
    "gre": ("C1", "GRE / 高级水平"),
}

# 语法书等级（没有在 BOOK_LEVEL_INFO 里的词书使用默认）
DEFAULT_LEVEL_INFO = ("B1", "中级水平")


def _today() -> str:
    return date.today().isoformat()


def _parse_date(value: Any) -> str:
    s = str(value or "").strip()
    if not DATE_RE.match(s):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    try:
        datetime.strptime(s, "%Y-%m-%d")
    except ValueError as exc:
        raise ValueError("无效的日期") from exc
    return s


def _json_list(raw: Any) -> list[Any]:
    if not raw:
        return []
    if isinstance(raw, list):
        return raw
    try:
        val = json.loads(raw)
        return val if isinstance(val, list) else []
    except (TypeError, ValueError):
        return []


def _minutes(ms: Any) -> int:
    try:
        n = int(ms or 0)
    except (TypeError, ValueError):
        n = 0
    if n <= 0:
        return 0
    # 不足 1 分钟按 1 分钟计，避免日历上出现 0 分钟的已学习记录
    return max(1, int(round(n / 60000.0)))


def _weekday(date_str: str) -> int:
    return datetime.strptime(date_str, "%Y-%m-%d").weekday()


# ---------------------------------------------------------------------------
# 当前词书与难度
# ---------------------------------------------------------------------------

def current_word_book(con, user_id: str) -> dict[str, Any]:
    """读取当前单词模块选中的词书（来自 word_module_state 快照）。"""
    book_id = ""
    row = con.execute(
        "SELECT state_json FROM word_module_state WHERE user_id=?", (user_id,)
    ).fetchone()
    if row is not None:
        try:
            state = json.loads(row["state_json"] or "{}")
        except (TypeError, ValueError):
            state = {}
        if isinstance(state, dict):
            book_id = str(state.get("book") or "")
    book = None
    if book_id:
        book = con.execute(
            "SELECT id, name, category, description, length, sort FROM wordbooks WHERE id=?",
            (book_id,),
        ).fetchone()
    if book is None:
        book = con.execute(
            "SELECT id, name, category, description, length, sort FROM wordbooks ORDER BY sort, id LIMIT 1"
        ).fetchone()
    if book is None:
        return {
            "id": "", "name": "", "total": 0, "learned": 0, "per_day": 10,
            "cefr": DEFAULT_LEVEL_INFO[0], "level_label": DEFAULT_LEVEL_INFO[1],
        }
    bid = str(book["id"])
    total = con.execute(
        "SELECT COUNT(*) FROM wordbook_entries WHERE book_id=?", (bid,)
    ).fetchone()[0]
    learned = con.execute(
        "SELECT COUNT(*) FROM word_state WHERE user_id=? AND book_id=? AND learned=1",
        (user_id, bid),
    ).fetchone()[0]
    per_day = 10
    setting = con.execute(
        "SELECT per_day FROM word_book_settings WHERE user_id=? AND book_id=?",
        (user_id, bid),
    ).fetchone()
    if setting is not None and setting["per_day"]:
        per_day = int(setting["per_day"])
    cefr, label = BOOK_LEVEL_INFO.get(bid, DEFAULT_LEVEL_INFO)
    return {
        "id": bid,
        "name": str(book["name"] or ""),
        "total": int(total or 0),
        "learned": int(learned or 0),
        "per_day": per_day,
        "cefr": cefr,
        "level_label": label,
    }


def _word_rows(con, words: list[str], limit: int = 60) -> list[dict[str, Any]]:
    clean = [str(w) for w in words if str(w or "").strip()]
    if not clean:
        return []
    clean = clean[:limit]
    marks = ",".join("?" for _ in clean)
    rows = con.execute(
        f"SELECT word, phonetic, pos, translation, level FROM words WHERE word IN ({marks})",
        tuple(clean),
    ).fetchall()
    by_word = {str(r["word"]): r for r in rows}
    out: list[dict[str, Any]] = []
    for w in clean:
        r = by_word.get(w)
        out.append({
            "word": w,
            "phonetic": _flat(r["phonetic"] if r else ""),
            "pos": _flat(r["pos"] if r else ""),
            "translation": _flat(r["translation"] if r else ""),
            "level": (r["level"] if r else "") or "",
        })
    return out


def _today_word_rows(con, user_id: str, book_id: str) -> list[dict[str, Any]]:
    if not book_id:
        return []
    row = con.execute(
        "SELECT words_json FROM daily_state WHERE user_id=? AND book_id=? AND date=?",
        (user_id, book_id, _today()),
    ).fetchone()
    if row is None:
        return []
    words = [str(w) for w in _json_list(row["words_json"]) if str(w or "").strip()]
    return _word_rows(con, words, limit=60)


def _learned_word_rows(con, user_id: str, limit: int = 40) -> list[dict[str, Any]]:
    rows = con.execute(
        """
        SELECT s.word AS word, s.book_id AS book_id, s.learned_at AS learned_at,
               w.phonetic AS phonetic, w.pos AS pos, w.translation AS translation
        FROM word_state s JOIN words w ON w.word = s.word
        WHERE s.user_id=? AND s.learned=1
        ORDER BY COALESCE(s.learned_at, '') DESC, COALESCE(s.updated_at, '') DESC
        LIMIT ?
        """,
        (user_id, limit),
    ).fetchall()
    return [
        {
            "word": str(r["word"]),
            "phonetic": _flat(r["phonetic"]),
            "pos": _flat(r["pos"]),
            "translation": _flat(r["translation"]),
            "book_id": str(r["book_id"] or ""),
            "learned_at": str(r["learned_at"] or ""),
        }
        for r in rows
    ]


def _grammar_context(con, user_id: str) -> dict[str, Any]:
    learned = con.execute(
        """
        SELECT t.id AS topic_id, t.title AS title, t.category AS category,
               t.kind AS kind, b.id AS book_id, b.name AS book_name,
               s.learned_at AS learned_at
        FROM grammar_topic_state s
        JOIN grammar_topics t ON t.id = s.topic_id
        JOIN grammar_books b ON b.id = s.book_id
        WHERE s.user_id=? AND s.learned=1
        ORDER BY COALESCE(s.learned_at, '') DESC
        LIMIT 40
        """,
        (user_id,),
    ).fetchall()
    viewed = con.execute(
        """
        SELECT t.id AS topic_id, t.title AS title, t.category AS category, t.kind AS kind,
               b.id AS book_id, b.name AS book_name
        FROM grammar_topic_state s
        JOIN grammar_topics t ON t.id = s.topic_id
        JOIN grammar_books b ON b.id = s.book_id
        WHERE s.user_id=? AND s.viewed=1 AND s.learned=0
        ORDER BY COALESCE(s.updated_at, '') DESC
        LIMIT 20
        """,
        (user_id,),
    ).fetchall()
    books = con.execute(
        """
        SELECT b.id AS id, b.name AS name, b.level AS level,
               SUM(CASE WHEN s.learned=1 THEN 1 ELSE 0 END) AS learned,
               SUM(CASE WHEN s.viewed=1 THEN 1 ELSE 0 END) AS viewed
        FROM grammar_books b
        LEFT JOIN grammar_topic_state s
               ON s.book_id = b.id AND s.user_id = ?
        GROUP BY b.id
        ORDER BY b.sort, b.id
        """,
        (user_id,),
    ).fetchall()
    return {
        "learned": [
            {
                "topic_id": int(r["topic_id"]), "title": str(r["title"] or ""),
                "category": str(r["category"] or ""), "kind": str(r["kind"] or ""),
                "book_id": str(r["book_id"] or ""), "book_name": str(r["book_name"] or ""),
                "learned_at": str(r["learned_at"] or ""),
            }
            for r in learned
        ],
        "viewed": [
            {
                "topic_id": int(r["topic_id"]), "title": str(r["title"] or ""),
                "category": str(r["category"] or ""), "kind": str(r["kind"] or ""),
                "book_id": str(r["book_id"] or ""), "book_name": str(r["book_name"] or ""),
            }
            for r in viewed
        ],
        "books": [
            {
                "id": str(r["id"]), "name": str(r["name"] or ""),
                "level": str(r["level"] or ""),
                "learned": int(r["learned"] or 0), "viewed": int(r["viewed"] or 0),
            }
            for r in books
        ],
    }


def _today_learned_rows(con, user_id: str) -> list[dict[str, Any]]:
    rows = con.execute(
        """
        SELECT s.word AS word, s.book_id AS book_id, s.learned_at AS learned_at,
               w.phonetic AS phonetic, w.translation AS translation
        FROM word_state s JOIN words w ON w.word = s.word
        WHERE s.user_id=? AND s.learned=1 AND substr(COALESCE(s.learned_at,''),1,10)=?
        ORDER BY COALESCE(s.updated_at, '') DESC
        """,
        (user_id, _today()),
    ).fetchall()
    return [
        {
            "word": str(r["word"]), "book_id": str(r["book_id"] or ""),
            "learned_at": str(r["learned_at"] or ""),
            "phonetic": _flat(r["phonetic"]), "translation": _flat(r["translation"]),
        }
        for r in rows
    ]


def _flat(value: Any) -> str:
    """压缩空白（ECDICT 释义里含换行，直接进提示词会撑乱格式）。"""
    return " ".join(str(value or "").split())


def _word_entry_for_prompt(w: dict[str, Any]) -> str:
    text = _flat(w.get("word"))
    if not text:
        return ""
    extra = []
    if w.get("pos"):
        extra.append(_flat(w["pos"]))
    if w.get("translation"):
        extra.append(_flat(w["translation"]))
    return text + (" (" + " ".join(extra) + ")" if extra else "")


def _selected_words_for_source(
    source: str,
    today_words: list[dict[str, Any]],
    learned_words: list[dict[str, Any]],
    limit: int = 20,
) -> list[str]:
    src = str(source or "learned").lower()
    if src == "today":
        return [str(w["word"]) for w in today_words if w.get("word")][:limit]
    if src == "none" or src == "off" or src == "false":
        return []
    # learned：优先使用已学词；如果还没有已学词，退回到今日单词卡里的词
    if learned_words:
        picked = [str(w["word"]) for w in learned_words if w.get("word")]
        extra = [str(w["word"]) for w in today_words if w.get("word") and w["word"] not in picked]
        return (picked + extra)[:limit]
    return [str(w["word"]) for w in today_words if w.get("word")][:limit]


def learning_context(con, user_id: str, word_source: str = "learned") -> dict[str, Any]:
    """组装学习进度上下文；word_source: learned / today / none。"""
    source = str(word_source or "learned").strip().lower()
    if source not in ("learned", "today", "none"):
        source = "learned"
    book = current_word_book(con, user_id)
    today_words = _today_word_rows(con, user_id, book.get("id", ""))
    learned_words = _learned_word_rows(con, user_id, limit=40)
    today_learned = _today_learned_rows(con, user_id)
    grammar = _grammar_context(con, user_id)

    if source == "today":
        selected = [str(w["word"]) for w in today_words][:20]
    else:
        selected = _selected_words_for_source(source, today_words, learned_words, limit=20)

    lines: list[str] = ["【学习者当前进度（请严格以此为准）】"]
    if book.get("id"):
        lines.append(
            f"- 当前词书：《{book['name']}》，难度：{book['level_label']}（CEFR {book['cefr']}）；"
            f"已学 {book['learned']}/{book['total']} 词，每日新词 {book['per_day']} 个。"
        )
        lines.append(
            f"- 生成内容的词汇和语法难度必须匹配「{book['level_label']} / CEFR {book['cefr']}」，"
            "禁止使用明显低于当前进度的初中/小学内容；高中阶段应使用高中词汇与句式。"
        )
    if today_words:
        lines.append(
            "- 今日单词（今天词卡里的词）："
            + "；".join(_word_entry_for_prompt(w) for w in today_words)
        )
    else:
        lines.append("- 今日还没有撕开今日词卡或今日单词为空。")
    if today_learned:
        lines.append(
            "- 今天已学会的单词："
            + "；".join(_word_entry_for_prompt(w) for w in today_learned)
        )
    if learned_words:
        lines.append(
            "- 已学过的单词（请尽量自然复用这些词，不要大量超纲）："
            + "；".join(_word_entry_for_prompt(w) for w in learned_words[:30])
        )
    else:
        lines.append("- 还没有已学单词记录；可参考今日单词和当前词书难度，不要超纲。")
    gl = grammar.get("learned") or []
    gv = grammar.get("viewed") or []
    if gl:
        lines.append(
            "- 已学语法/音标："
            + "；".join(str(x["title"]) for x in gl[:20])
        )
    if gv:
        lines.append(
            "- 已看过但未掌握的知识点："
            + "；".join(str(x["title"]) for x in gv[:10])
        )
    if not gl and not gv:
        lines.append("- 语法/音标尚未开始学习，可暂不涉及复杂语法。")
    if source == "today":
        lines.append(
            "- 本次生成请围绕「今日单词」出题/写文章/编对话，尽量把今日单词都用上（自然融入，不要生硬堆砌）。"
        )
    elif source == "learned":
        lines.append("- 本次生成请优先使用上面列出的已学单词和已学语法，控制生词量。")
    prompt_context = "\n".join(lines)
    return {
        "date": _today(),
        "book": book,
        "today_words": today_words,
        "today_learned": today_learned,
        "learned_words": learned_words,
        "grammar": grammar,
        "word_source": source,
        "selected_words": selected,
        "prompt_context": prompt_context,
    }


def context_prompt(con, user_id: str, word_source: str = "learned") -> str:
    """只取提示词文本，供 AI 模块注入 system prompt。"""
    try:
        return str(learning_context(con, user_id, word_source).get("prompt_context") or "")
    except Exception:  # noqa: BLE001
        return ""


def selected_words(con, user_id: str, word_source: str = "learned", limit: int = 20) -> list[str]:
    """按来源取目标词列表（今日单词 / 已学词）。"""
    source = str(word_source or "learned").strip().lower()
    if source == "today":
        book = current_word_book(con, user_id)
        words = _today_word_rows(con, user_id, book.get("id", ""))
        return [str(w["word"]) for w in words if w.get("word")][:limit]
    learned = _learned_word_rows(con, user_id, limit=limit * 2)
    picked = [str(w["word"]) for w in learned if w.get("word")]
    if len(picked) < limit:
        book = current_word_book(con, user_id)
        for w in _today_word_rows(con, user_id, book.get("id", "")):
            word = str(w.get("word") or "")
            if word and word not in picked:
                picked.append(word)
    return picked[:limit]


# ---------------------------------------------------------------------------
# 日历汇总
# ---------------------------------------------------------------------------

def _calendar_language(language: Any) -> str | None:
    if language is None:
        return None
    value = str(language).strip().lower()
    if value in ("", "all"):
        return None
    if value not in {"en", "ja", "de", "fr", "es", "ko"}:
        raise ValueError("不支持的语言")
    return value


def _legacy_book_matches(book_id: Any, language: str | None) -> bool:
    """Legacy word tables only know English and Japanese books."""
    if language is None:
        return True
    if language not in ("en", "ja"):
        return False
    return ("ja" if str(book_id or "").startswith("ja-") else "en") == language


def _active_dates(con, user_id: str, language: str | None = None) -> set[str]:
    dates: set[str] = set()
    queries: list[tuple[str, tuple[Any, ...]]] = []
    # Legacy tables predate the multi-language profile and belong to English
    # (or to Japanese books by the ``ja-`` prefix).
    if language is None or language in ("en", "ja"):
        ja_clause = " AND book_id LIKE 'ja-%'" if language == "ja" else " AND COALESCE(book_id,'') NOT LIKE 'ja-%'"
        queries += [
            ("SELECT DISTINCT substr(learned_at,1,10) FROM word_state WHERE user_id=? AND learned=1 AND COALESCE(learned_at,'')<>''" + ja_clause, (user_id,)),
            ("SELECT DISTINCT date FROM review_logs WHERE user_id=? AND COALESCE(date,'')<>''" + ja_clause, (user_id,)),
            ("SELECT DISTINCT substr(COALESCE(finished_at, started_at),1,10) FROM practice_sessions WHERE user_id=? AND done=1 AND COALESCE(finished_at, started_at, '')<>''" + ja_clause, (user_id,)),
        ]
    if language is None or language == "en":
        queries += [
            ("SELECT DISTINCT substr(learned_at,1,10) FROM grammar_topic_state WHERE user_id=? AND learned=1 AND COALESCE(learned_at,'')<>''", (user_id,)),
            ("SELECT DISTINCT substr(COALESCE(finished_at, started_at),1,10) FROM grammar_practice_sessions WHERE user_id=? AND done=1 AND COALESCE(finished_at, started_at, '')<>''", (user_id,)),
            ("SELECT DISTINCT date FROM grammar_review_logs WHERE user_id=? AND COALESCE(date,'')<>''", (user_id,)),
        ]
    if language is None:
        queries += [
            ("SELECT DISTINCT date FROM study_notes WHERE user_id=? AND COALESCE(content,'')<>''", (user_id,)),
            ("SELECT DISTINCT date FROM learning_activity WHERE user_id=? AND COALESCE(date,'')<>''", (user_id,)),
        ]
    else:
        queries += [
            ("SELECT DISTINCT date FROM study_notes WHERE user_id=? AND COALESCE(content,'')<>''", (user_id,)),
            ("SELECT DISTINCT date FROM learning_activity WHERE user_id=? AND language=? AND COALESCE(date,'')<>''", (user_id, language)),
        ]
    for sql, params in queries:
        try:
            for r in con.execute(sql, params):
                d = str(r[0] or "")
                if DATE_RE.match(d):
                    dates.add(d)
        except Exception:  # noqa: BLE001
            continue
    return dates


def _streaks(dates: set[str]) -> tuple[int, int]:
    if not dates:
        return 0, 0
    today = date.today()
    today_s = today.isoformat()
    # 当前连续：今天有记录从今天起算；否则昨天有记录从昨天起算
    cursor = today if today_s in dates else (today - timedelta(days=1))
    current = 0
    if cursor.isoformat() in dates:
        while cursor.isoformat() in dates:
            current += 1
            cursor -= timedelta(days=1)
    longest = 0
    run = 0
    prev: date | None = None
    for d in sorted(dates):
        try:
            cur = date.fromisoformat(d)
        except ValueError:
            continue
        if prev is not None and (cur - prev).days == 1:
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        prev = cur
    return current, longest


def _calendar_filters(lang_filter: str | None) -> tuple[bool, str, bool]:
    """按语种返回旧表聚合开关与 book_id 过滤子句：(legacy_enabled, legacy_clause, grammar_enabled)。"""
    legacy_enabled = lang_filter is None or lang_filter in ("en", "ja")
    legacy_clause = ""
    if lang_filter == "ja":
        legacy_clause = " AND book_id LIKE 'ja-%'"
    elif lang_filter in ("en", "de", "fr", "es", "ko"):
        legacy_clause = " AND COALESCE(book_id,'') NOT LIKE 'ja-%'"
    grammar_enabled = lang_filter is None or lang_filter == "en"
    return legacy_enabled, legacy_clause, grammar_enabled



def _accumulate_legacy_tables(
    con,
    user_id: str,
    start_s: str,
    end_s: str,
    next_s: str,
    legacy_enabled: bool,
    legacy_clause: str,
    grammar_enabled: bool,
    _acc,
) -> None:
    """把英语/日语旧表（word_state、review_logs、practice_sessions、grammar_*）聚合成日历累加。"""
    # 单词新学
    if legacy_enabled:
        for r in con.execute(
            "SELECT substr(learned_at,1,10) AS d, COUNT(*) AS n FROM word_state "
            "WHERE user_id=? AND learned=1 AND learned_at>=? AND learned_at<?" + legacy_clause + " GROUP BY d",
            (user_id, start_s, next_s),
        ):
            _acc(str(r["d"] or ""), "words_learned", int(r["n"] or 0))

    # 单词复习日志
    if legacy_enabled:
        for r in con.execute(
            "SELECT date AS d, COUNT(*) AS n, "
            "SUM(CASE WHEN result='wrong' THEN 1 ELSE 0 END) AS w "
            "FROM review_logs WHERE user_id=? AND date>=? AND date<=?" + legacy_clause + " GROUP BY date",
            (user_id, start_s, end_s),
        ):
            _acc(str(r["d"] or ""), "words_reviewed", int(r["n"] or 0))
            _acc(str(r["d"] or ""), "words_wrong", int(r["w"] or 0))

    # 单词练习会话
    if legacy_enabled:
        for r in con.execute(
            "SELECT substr(COALESCE(finished_at, started_at),1,10) AS d, COUNT(*) AS n, "
            "COALESCE(SUM(duration_ms),0) AS ms FROM practice_sessions "
            "WHERE user_id=? AND done=1 AND COALESCE(finished_at, started_at, '')>=? "
            "AND COALESCE(finished_at, started_at, '')<?" + legacy_clause + " GROUP BY d",
            (user_id, start_s, next_s),
        ):
            _acc(str(r["d"] or ""), "sessions", int(r["n"] or 0))
            _acc(str(r["d"] or ""), "study_ms", int(r["ms"] or 0))

    # 语法/音标新学
    if grammar_enabled:
        for r in con.execute(
            "SELECT substr(learned_at,1,10) AS d, COUNT(*) AS n FROM grammar_topic_state "
            "WHERE user_id=? AND learned=1 AND learned_at>=? AND learned_at<? GROUP BY d",
            (user_id, start_s, next_s),
        ):
            _acc(str(r["d"] or ""), "grammar_learned", int(r["n"] or 0))

    # 语法练习会话
    if grammar_enabled:
        for r in con.execute(
            "SELECT substr(COALESCE(finished_at, started_at),1,10) AS d, COUNT(*) AS n "
            "FROM grammar_practice_sessions WHERE user_id=? AND done=1 "
            "AND COALESCE(finished_at, started_at, '')>=? AND COALESCE(finished_at, started_at, '')<? "
            "GROUP BY d",
            (user_id, start_s, next_s),
        ):
            _acc(str(r["d"] or ""), "sessions", int(r["n"] or 0))

    # 语法复习日志
    if grammar_enabled:
        for r in con.execute(
            "SELECT date AS d, COUNT(*) AS n, SUM(CASE WHEN result=0 THEN 1 ELSE 0 END) AS w "
            "FROM grammar_review_logs WHERE user_id=? AND date>=? AND date<=? GROUP BY date",
            (user_id, start_s, end_s),
        ):
            _acc(str(r["d"] or ""), "grammar_reviewed", int(r["n"] or 0))
            _acc(str(r["d"] or ""), "grammar_wrong", int(r["w"] or 0))



def _accumulate_activities(
    con,
    user_id: str,
    start_s: str,
    end_s: str,
    lang_filter: str | None,
    _acc,
) -> set[str]:
    """聚合通用学习活动流水（离线语言包：日语等），返回出现过的语种集合。"""
    # 通用学习活动流水（离线语言包：日语等）；与英语旧表合并进同一个日历与总计。
    activity_langs: set[str] = set()
    activity_sql = (
        "SELECT date AS d, language, module, kind, SUM(amount) AS n, "
        "COALESCE(SUM(duration_ms),0) AS ms "
        "FROM learning_activity WHERE user_id=? AND date>=? AND date<=?"
    )
    activity_params: tuple[Any, ...] = (user_id, start_s, end_s)
    if lang_filter:
        activity_sql += " AND language=?"
        activity_params += (lang_filter,)
    activity_sql += " GROUP BY date, language, module, kind"
    for r in con.execute(activity_sql, activity_params):
        d = str(r["d"] or "")
        kind = str(r["kind"] or "")
        n = int(r["n"] or 0)
        lang = str(r["language"] or "")
        if lang:
            activity_langs.add(lang)
        _acc(d, "activity_count", n)
        if kind == "word_learned":
            _acc(d, "words_learned", n)
        elif kind == "word_reviewed":
            _acc(d, "words_reviewed", n)
        elif kind == "word_wrong":
            _acc(d, "words_reviewed", n)
            _acc(d, "words_wrong", n)
        elif kind == "grammar_learned":
            _acc(d, "grammar_learned", n)
        elif kind == "grammar_reviewed":
            _acc(d, "grammar_reviewed", n)
        elif kind == "grammar_wrong":
            _acc(d, "grammar_reviewed", n)
            _acc(d, "grammar_wrong", n)
        elif kind == "practice_session":
            _acc(d, "sessions", n)
        if kind == "practice_session":
            _acc(d, "study_ms", int(r["ms"] or 0))

    return activity_langs


def _accumulate_notes(con, user_id: str, start_s: str, end_s: str, days: dict[str, dict[str, Any]]) -> None:
    """把每日笔记写进 days（has_note / note_preview）。"""
    # 每日笔记
    for r in con.execute(
        "SELECT date AS d, content FROM study_notes WHERE user_id=? AND date>=? AND date<=?",
        (user_id, start_s, end_s),
    ):
        d = str(r["d"] or "")
        if d in days and str(r["content"] or "").strip():
            days[d]["has_note"] = True
            preview = str(r["content"]).strip().replace("\n", " ")
            days[d]["note_preview"] = preview[:48]



def _summarize_days(
    days: dict[str, dict[str, Any]],
    year: int,
    month: int,
    last_day: int,
) -> tuple[list[dict[str, Any]], int, int, int, int]:
    """逐日计算 study_minutes/active 并汇总，返回 (out_days, active_days, learned, grammar, reviewed)。"""
    out_days: list[dict[str, Any]] = []
    active_days = 0
    total_learned = 0
    total_grammar = 0
    total_reviewed = 0
    total_ms = 0
    for i in range(1, last_day + 1):
        ds = date(year, month, i).isoformat()
        d = days[ds]
        d["study_minutes"] = _minutes(d.pop("study_ms", 0))
        d["active"] = bool(
            d["words_learned"] or d["words_reviewed"] or d["grammar_learned"]
            or d["grammar_reviewed"] or d["sessions"] or d["has_note"] or d["activity_count"]
        )
        if d["active"]:
            active_days += 1
        total_learned += d["words_learned"]
        total_grammar += d["grammar_learned"]
        total_reviewed += d["words_reviewed"] + d["grammar_reviewed"]
        out_days.append(d)

    return out_days, active_days, total_learned, total_grammar, total_reviewed


def _infer_languages(
    con,
    user_id: str,
    start_s: str,
    end_s: str,
    next_s: str,
    activity_langs: set[str],
) -> set[str]:
    """从旧表 book_id 与语法学习记录推断当月涉及的语种（失败静默，返回活动流水语种）。"""
    languages = set(activity_langs)
    try:
        for r in con.execute(
            "SELECT DISTINCT book_id FROM word_state WHERE user_id=? AND learned=1 AND learned_at>=? AND learned_at<?",
            (user_id, start_s, next_s),
        ):
            languages.add("ja" if str(r["book_id"] or "").startswith("ja-") else "en")
        for r in con.execute(
            "SELECT DISTINCT l.book_id FROM review_logs l WHERE l.user_id=? AND l.date>=? AND l.date<=?",
            (user_id, start_s, end_s),
        ):
            languages.add("ja" if str(r["book_id"] or "").startswith("ja-") else "en")
        if con.execute(
            "SELECT 1 FROM grammar_topic_state WHERE user_id=? AND learned=1 AND learned_at>=? AND learned_at<? LIMIT 1",
            (user_id, start_s, next_s),
        ).fetchone():
            languages.add("en")
    except Exception:  # noqa: BLE001
        pass
    return languages


def calendar_month(con, user_id: str, year: int, month: int, language: str | None = None) -> dict[str, Any]:
    year = int(year)
    month = int(month)
    lang_filter = _calendar_language(language)
    if not (2000 <= year <= 2100) or not (1 <= month <= 12):
        raise ValueError("年份或月份无效")
    last_day = _calendar.monthrange(year, month)[1]
    start_d = date(year, month, 1)
    end_d = date(year, month, last_day)
    start_s = start_d.isoformat()
    end_s = end_d.isoformat()
    next_s = (end_d + timedelta(days=1)).isoformat()

    days: dict[str, dict[str, Any]] = {}
    for i in range(1, last_day + 1):
        ds = date(year, month, i).isoformat()
        days[ds] = {
            "date": ds, "weekday": _weekday(ds),
            "words_learned": 0, "words_reviewed": 0, "words_wrong": 0,
            "grammar_learned": 0, "grammar_reviewed": 0, "grammar_wrong": 0,
            "sessions": 0, "study_ms": 0, "has_note": False, "note_preview": "",
            "activity_count": 0,
        }

    def _acc(date_str: str, key: str, value: Any = 1) -> None:
        if date_str in days:
            days[date_str][key] = days[date_str].get(key, 0) + value

    legacy_enabled, legacy_clause, grammar_enabled = _calendar_filters(lang_filter)
    _accumulate_legacy_tables(
        con, user_id, start_s, end_s, next_s,
        legacy_enabled, legacy_clause, grammar_enabled, _acc,
    )
    activity_langs = _accumulate_activities(con, user_id, start_s, end_s, lang_filter, _acc)
    _accumulate_notes(con, user_id, start_s, end_s, days)
    out_days, active_days, total_learned, total_grammar, total_reviewed = _summarize_days(
        days, year, month, last_day
    )
    streak, longest = _streaks(_active_dates(con, user_id, lang_filter))
    if lang_filter:
        return {
            "year": year,
            "month": month,
            "days": out_days,
            "active_days": active_days,
            "learned_words": total_learned,
            "grammar_learned": total_grammar,
            "reviewed": total_reviewed,
            "study_minutes": sum(d["study_minutes"] for d in out_days),
            "languages": [lang_filter],
            "streak": streak,
            "longest_streak": longest,
            "today": _today(),
            "language": lang_filter,
        }
    languages = _infer_languages(con, user_id, start_s, end_s, next_s, activity_langs)
    return {
        "year": year,
        "month": month,
        "days": out_days,
        "active_days": active_days,
        "learned_words": total_learned,
        "grammar_learned": total_grammar,
        "reviewed": total_reviewed,
        "study_minutes": sum(d["study_minutes"] for d in out_days),
        "languages": sorted(languages),
        "streak": streak,
        "longest_streak": longest,
        "today": _today(),
    }




def _note_out(con, user_id: str, date_str: str) -> dict[str, Any]:
    row = con.execute(
        "SELECT content, updated_at FROM study_notes WHERE user_id=? AND date=?",
        (user_id, date_str),
    ).fetchone()
    return {
        "date": date_str,
        "content": str(row["content"] or "") if row is not None else "",
        "updated_at": str(row["updated_at"] or "") if row is not None else "",
    }


def _fetch_day_rows(con, user_id: str, ds: str) -> dict[str, list[Any]]:
    """查询当日六组明细：新学单词、复习日志、练习会话、语法新学/会话/复习。"""
    word_learned = con.execute(
        """
        SELECT s.word AS word, s.book_id AS book_id, s.learned_at AS learned_at,
               s.learned_by AS learned_by, w.translation AS translation,
               w.phonetic AS phonetic, b.name AS book_name
        FROM word_state s
        JOIN words w ON w.word = s.word
        LEFT JOIN wordbooks b ON b.id = s.book_id
        WHERE s.user_id=? AND s.learned=1 AND substr(COALESCE(s.learned_at,''),1,10)=?
        ORDER BY COALESCE(s.updated_at, '') DESC
        """,
        (user_id, ds),
    ).fetchall()

    word_reviewed = con.execute(
        """
        SELECT l.word AS word, l.book_id AS book_id, l.kind AS kind, l.mode AS mode,
               l.result AS result, l.wrong_times AS wrong_times, l.created_at AS created_at,
               w.translation AS translation, b.name AS book_name
        FROM review_logs l
        LEFT JOIN words w ON w.word = l.word
        LEFT JOIN wordbooks b ON b.id = l.book_id
        WHERE l.user_id=? AND l.date=?
        ORDER BY l.created_at DESC LIMIT 200
        """,
        (user_id, ds),
    ).fetchall()

    word_sessions = con.execute(
        """
        SELECT id, book_id, kind, mode, label, total, first_try_ok, wrong,
               duration_ms, started_at, finished_at
        FROM practice_sessions
        WHERE user_id=? AND done=1 AND substr(COALESCE(finished_at, started_at),1,10)=?
        ORDER BY COALESCE(finished_at, started_at) DESC
        """,
        (user_id, ds),
    ).fetchall()

    grammar_learned = con.execute(
        """
        SELECT s.topic_id AS topic_id, t.title AS title, t.category AS category,
               t.kind AS kind, s.book_id AS book_id, b.name AS book_name,
               s.learned_at AS learned_at
        FROM grammar_topic_state s
        JOIN grammar_topics t ON t.id = s.topic_id
        LEFT JOIN grammar_books b ON b.id = s.book_id
        WHERE s.user_id=? AND s.learned=1 AND substr(COALESCE(s.learned_at,''),1,10)=?
        ORDER BY COALESCE(s.updated_at, '') DESC
        """,
        (user_id, ds),
    ).fetchall()

    grammar_sessions = con.execute(
        """
        SELECT id, book_id, kind, total, correct_cnt, started_at, finished_at
        FROM grammar_practice_sessions
        WHERE user_id=? AND done=1 AND substr(COALESCE(finished_at, started_at),1,10)=?
        ORDER BY COALESCE(finished_at, started_at) DESC
        """,
        (user_id, ds),
    ).fetchall()

    grammar_reviewed = con.execute(
        """
        SELECT l.topic_id AS topic_id, t.title AS title, l.book_id AS book_id,
               l.mode AS mode, l.result AS result, l.wrong_times AS wrong_times,
               l.created_at AS created_at
        FROM grammar_review_logs l
        LEFT JOIN grammar_topics t ON t.id = l.topic_id
        WHERE l.user_id=? AND l.date=?
        ORDER BY l.created_at DESC LIMIT 200
        """,
        (user_id, ds),
    ).fetchall()

    return {
        "word_learned": word_learned,
        "word_reviewed": word_reviewed,
        "word_sessions": word_sessions,
        "grammar_learned": grammar_learned,
        "grammar_sessions": grammar_sessions,
        "grammar_reviewed": grammar_reviewed,
    }


def _filter_day_rows(rows: dict[str, list[Any]], lang_filter: str) -> dict[str, list[Any]]:
    """按语种过滤旧表明细；非英语语种清空语法组。"""
    word_learned = rows["word_learned"]
    word_reviewed = rows["word_reviewed"]
    word_sessions = rows["word_sessions"]
    grammar_learned = rows["grammar_learned"]
    grammar_sessions = rows["grammar_sessions"]
    grammar_reviewed = rows["grammar_reviewed"]
    if lang_filter:
        word_learned = [r for r in word_learned if _legacy_book_matches(r["book_id"], lang_filter)]
        word_reviewed = [r for r in word_reviewed if _legacy_book_matches(r["book_id"], lang_filter)]
        word_sessions = [r for r in word_sessions if _legacy_book_matches(r["book_id"], lang_filter)]
        if lang_filter != "en":
            grammar_learned = []
            grammar_sessions = []
            grammar_reviewed = []

    return {
        "word_learned": word_learned,
        "word_reviewed": word_reviewed,
        "word_sessions": word_sessions,
        "grammar_learned": grammar_learned,
        "grammar_sessions": grammar_sessions,
        "grammar_reviewed": grammar_reviewed,
    }


def _fetch_day_activities(con, user_id: str, ds: str, lang_filter: str | None) -> list[dict[str, Any]]:
    """查询当日通用学习活动流水并映射为可序列化 dict。"""
    activity_sql = (
        "SELECT id, language, module, kind, ref, title, detail, amount, duration_ms, created_at "
        "FROM learning_activity WHERE user_id=? AND date=?"
    )
    activity_params: tuple[Any, ...] = (user_id, ds)
    if lang_filter:
        activity_sql += " AND language=?"
        activity_params += (lang_filter,)
    activity_sql += " ORDER BY id DESC"
    activity_rows = con.execute(activity_sql, activity_params).fetchall()
    activities = [
        {
            "id": int(r["id"]), "language": str(r["language"] or ""),
            "module": str(r["module"] or ""), "kind": str(r["kind"] or ""),
            "ref": str(r["ref"] or ""), "title": str(r["title"] or ""),
            "detail": str(r["detail"] or ""), "amount": int(r["amount"] or 1),
            "duration_ms": int(r["duration_ms"] or 0),
            "created_at": str(r["created_at"] or ""),
        }
        for r in activity_rows
    ]

    return activities


def _summarize_day(
    rows: dict[str, list[Any]],
    activities: list[dict[str, Any]],
) -> tuple[dict[str, int], set[str]]:
    """汇总当日 totals 与涉及语种，返回 (totals, languages)。"""
    word_learned = rows["word_learned"]
    word_reviewed = rows["word_reviewed"]
    word_sessions = rows["word_sessions"]
    grammar_learned = rows["grammar_learned"]
    grammar_sessions = rows["grammar_sessions"]
    grammar_reviewed = rows["grammar_reviewed"]
    def _ms_of(rows: list[Any]) -> int:
        total = 0
        for r in rows:
            total += int(r["duration_ms"] or 0)
        return total

    word_ms = _ms_of(word_sessions)
    grammar_ms = 0
    # 语法会话表没有 duration_ms 字段，按题量估算（每题 30 秒）→ 这里不估算，只统计单词会话
    grammar_wrong = sum(1 for r in grammar_reviewed if not int(r["result"] or 0))
    act_extra = {"words_learned": 0, "words_reviewed": 0, "words_wrong": 0,
                 "grammar_learned": 0, "grammar_reviewed": 0, "grammar_wrong": 0,
                 "sessions": 0, "study_minutes": 0}
    act_ms = 0
    for a in activities:
        n, k = a["amount"], a["kind"]
        if k == "word_learned": act_extra["words_learned"] += n
        elif k == "word_reviewed": act_extra["words_reviewed"] += n
        elif k == "word_wrong":
            act_extra["words_reviewed"] += n; act_extra["words_wrong"] += n
        elif k == "grammar_learned": act_extra["grammar_learned"] += n
        elif k == "grammar_reviewed": act_extra["grammar_reviewed"] += n
        elif k == "grammar_wrong":
            act_extra["grammar_reviewed"] += n; act_extra["grammar_wrong"] += n
        elif k == "practice_session":
            act_extra["sessions"] += n; act_ms += a["duration_ms"]
    act_extra["study_minutes"] = _minutes(act_ms)
    totals = {
        "words_learned": len(word_learned) + act_extra["words_learned"],
        "words_reviewed": len(word_reviewed) + act_extra["words_reviewed"],
        "words_wrong": sum(1 for r in word_reviewed if str(r["result"] or "") == "wrong") + act_extra["words_wrong"],
        "grammar_learned": len(grammar_learned) + act_extra["grammar_learned"],
        "grammar_reviewed": len(grammar_reviewed) + act_extra["grammar_reviewed"],
        "grammar_wrong": grammar_wrong + act_extra["grammar_wrong"],
        "sessions": len(word_sessions) + len(grammar_sessions) + act_extra["sessions"],
        "study_minutes": _minutes(word_ms + grammar_ms + act_ms),
    }
    languages: set[str] = set()
    for r in word_learned:
        languages.add("ja" if str(r["book_id"] or "").startswith("ja-") else "en")
    for r in word_reviewed:
        languages.add("ja" if str(r["book_id"] or "").startswith("ja-") else "en")
    for r in grammar_learned + grammar_reviewed + grammar_sessions:
        languages.add("en")
    for a in activities:
        if a["language"]:
            languages.add(a["language"])
    return totals, languages


def _day_result_payload(
    ds: str,
    note: dict[str, Any],
    rows: dict[str, list[Any]],
    activities: list[dict[str, Any]],
    totals: dict[str, int],
    languages: set[str],
) -> dict[str, Any]:
    """组装 day_detail 的响应体（不含语种覆盖字段）。"""
    word_learned = rows["word_learned"]
    word_reviewed = rows["word_reviewed"]
    word_sessions = rows["word_sessions"]
    grammar_learned = rows["grammar_learned"]
    grammar_sessions = rows["grammar_sessions"]
    grammar_reviewed = rows["grammar_reviewed"]
    result = {
        "date": ds,
        "weekday": _weekday(ds),
        "note": note,
        "word_learned": [
            {
                "word": str(r["word"] or ""), "book_id": str(r["book_id"] or ""),
                "book_name": str(r["book_name"] or ""), "phonetic": str(r["phonetic"] or ""),
                "translation": str(r["translation"] or ""),
                "learned_at": str(r["learned_at"] or ""), "learned_by": str(r["learned_by"] or ""),
            }
            for r in word_learned
        ],
        "word_reviewed": [
            {
                "word": str(r["word"] or ""), "book_id": str(r["book_id"] or ""),
                "book_name": str(r["book_name"] or ""), "translation": str(r["translation"] or ""),
                "kind": str(r["kind"] or ""), "mode": str(r["mode"] or ""),
                "result": str(r["result"] or ""), "wrong_times": int(r["wrong_times"] or 0),
                "created_at": str(r["created_at"] or ""),
            }
            for r in word_reviewed
        ],
        "word_sessions": [
            {
                "id": str(r["id"] or ""), "book_id": str(r["book_id"] or ""),
                "kind": str(r["kind"] or ""), "mode": str(r["mode"] or ""),
                "label": str(r["label"] or ""), "total": int(r["total"] or 0),
                "first_try_ok": int(r["first_try_ok"] or 0), "wrong": int(r["wrong"] or 0),
                "duration_ms": int(r["duration_ms"] or 0),
                "started_at": str(r["started_at"] or ""), "finished_at": str(r["finished_at"] or ""),
            }
            for r in word_sessions
        ],
        "grammar_learned": [
            {
                "topic_id": int(r["topic_id"]), "title": str(r["title"] or ""),
                "category": str(r["category"] or ""), "kind": str(r["kind"] or ""),
                "book_id": str(r["book_id"] or ""), "book_name": str(r["book_name"] or ""),
                "learned_at": str(r["learned_at"] or ""),
            }
            for r in grammar_learned
        ],
        "grammar_sessions": [
            {
                "id": str(r["id"] or ""), "book_id": str(r["book_id"] or ""),
                "kind": str(r["kind"] or ""), "total": int(r["total"] or 0),
                "correct_cnt": int(r["correct_cnt"] or 0),
                "started_at": str(r["started_at"] or ""), "finished_at": str(r["finished_at"] or ""),
            }
            for r in grammar_sessions
        ],
        "activities": activities,
        "languages": sorted(languages),
        "totals": totals,
    }
    return result


def day_detail(con, user_id: str, date_str: str, language: str | None = None) -> dict[str, Any]:
    ds = _parse_date(date_str)
    lang_filter = _calendar_language(language)
    note = _note_out(con, user_id, ds)

    rows = _fetch_day_rows(con, user_id, ds)
    if lang_filter:
        rows = _filter_day_rows(rows, lang_filter)
    activities = _fetch_day_activities(con, user_id, ds, lang_filter)
    totals, languages = _summarize_day(rows, activities)
    result = _day_result_payload(ds, note, rows, activities, totals, languages)
    if lang_filter:
        result["languages"] = [lang_filter]
        result["language"] = lang_filter
    return result




ACTIVITY_KINDS = {
    "word_learned", "word_reviewed", "word_wrong",
    "grammar_learned", "grammar_reviewed", "grammar_wrong",
    "practice_session", "reading", "extension_reviewed", "extension_wrong",
}


def record_activity(con, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Idempotently record a compact learning-calendar event.

    Used by the offline Japanese pack (and future language packs) whose progress
    lives in the browser's isolated storage. One shared calendar merges these
    rows with the English module tables without changing English progress.
    """
    date_s = _parse_date(str(payload.get("date") or "")) if payload.get("date") else _today()
    kind = str(payload.get("kind") or "")
    if kind not in ACTIVITY_KINDS:
        raise ValueError("不支持的学习活动类型")
    ref = str(payload.get("ref") or "").strip()
    if not ref:
        ref = f"{kind}:{date_s}:{int(time.time() * 1000)}"
    cur = con.execute(
        "INSERT OR IGNORE INTO learning_activity "
        "(user_id, date, language, module, kind, ref, title, detail, amount, duration_ms) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        (
            user_id, date_s, str(payload.get("language") or "ja")[:12],
            str(payload.get("module") or "word")[:24], kind, ref[:160],
            str(payload.get("title") or "")[:200], str(payload.get("detail") or "")[:200],
            int(payload.get("amount") or 1), int(payload.get("duration_ms") or 0),
        ),
    )
    con.commit()
    return {"ok": True, "id": int(cur.lastrowid or 0), "date": date_s, "kind": kind}


def save_note(con, user_id: str, date_str: str, content: str) -> dict[str, Any]:
    ds = _parse_date(date_str)
    text = str(content or "").strip()
    if len(text) > 2000:
        text = text[:2000]
    if text:
        con.execute(
            """
            INSERT INTO study_notes (user_id, date, content, updated_at)
            VALUES (?, ?, ?, datetime('now','localtime'))
            ON CONFLICT(user_id, date) DO UPDATE SET
              content=excluded.content, updated_at=excluded.updated_at
            """,
            (user_id, ds, text),
        )
    else:
        con.execute("DELETE FROM study_notes WHERE user_id=? AND date=?", (user_id, ds))
    con.commit()
    return {"ok": True, "note": _note_out(con, user_id, ds)}
