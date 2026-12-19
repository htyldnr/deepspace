# -*- coding: utf-8 -*-
"""语法 · 音标模块数据访问层：只写 SQL 与行处理，不写业务判断，不 commit。

调用方（service）负责开启事务 / commit。
"""
from __future__ import annotations

# ---------------------------------------------------------------------------
# 内容资产（只读）
# ---------------------------------------------------------------------------

def list_books(con):
    return con.execute(
        """SELECT id, name, kind, COALESCE(level,'') AS level,
                  COALESCE(description,'') AS description, sort
           FROM grammar_books ORDER BY sort, id"""
    ).fetchall()


def get_book_row(con, book_id: str):
    return con.execute(
        """SELECT id, name, kind, COALESCE(level,'') AS level,
                  COALESCE(description,'') AS description, sort
           FROM grammar_books WHERE id=?""",
        (book_id,),
    ).fetchone()


def book_exists(con, book_id: str) -> bool:
    return get_book_row(con, book_id) is not None


def list_entry_rows(con, book_id: str):
    """某本书的全部知识点（按书内 seq 顺序），附带目录分组。"""
    return con.execute(
        """SELECT e.seq, COALESCE(e.section,'') AS section,
                  t.id, t.slug, t.kind, t.title, COALESCE(t.category,'') AS category,
                  COALESCE(t.level,'') AS level, COALESCE(t.summary,'') AS summary,
                  COALESCE(t.symbol,'') AS symbol
           FROM grammar_book_entries e
           JOIN grammar_topics t ON t.id = e.topic_id
           WHERE e.book_id=? ORDER BY e.seq""",
        (book_id,),
    ).fetchall()


def get_topic_row(con, topic_id: int):
    return con.execute(
        """SELECT id, slug, kind, title, COALESCE(category,'') AS category,
                  COALESCE(level,'') AS level, COALESCE(summary,'') AS summary,
                  COALESCE(symbol,'') AS symbol, content_json
           FROM grammar_topics WHERE id=?""",
        (topic_id,),
    ).fetchone()


def get_entry_row(con, book_id: str, topic_id: int):
    return con.execute(
        """SELECT e.seq, COALESCE(e.section,'') AS section
           FROM grammar_book_entries e WHERE e.book_id=? AND e.topic_id=?""",
        (book_id, topic_id),
    ).fetchone()


def get_topic_brief(con, topic_id: int):
    return con.execute(
        """SELECT id, slug, kind, title, COALESCE(symbol,'') AS symbol
           FROM grammar_topics WHERE id=?""",
        (topic_id,),
    ).fetchone()


# ---------------------------------------------------------------------------
# 题目
# ---------------------------------------------------------------------------

def list_topic_exercises(con, topic_id: int):
    return con.execute(
        """SELECT id, topic_id, seq, type, prompt, options_json, answer_json,
                  COALESCE(analysis,'') AS analysis, COALESCE(audio_text,'') AS audio_text
           FROM grammar_exercises WHERE topic_id=? ORDER BY seq, id""",
        (topic_id,),
    ).fetchall()


def get_exercise_row(con, exercise_id: int):
    return con.execute(
        """SELECT id, topic_id, seq, type, prompt, options_json, answer_json,
                  COALESCE(analysis,'') AS analysis, COALESCE(audio_text,'') AS audio_text
           FROM grammar_exercises WHERE id=?""",
        (exercise_id,),
    ).fetchone()


def get_exercises_by_ids(con, ids: list[int]):
    if not ids:
        return {}
    marks = ",".join("?" for _ in ids)
    rows = con.execute(
        f"""SELECT id, topic_id, seq, type, prompt, options_json, answer_json,
                   COALESCE(analysis,'') AS analysis, COALESCE(audio_text,'') AS audio_text
            FROM grammar_exercises WHERE id IN ({marks})""",
        tuple(ids),
    ).fetchall()
    return {r["id"]: r for r in rows}


def prefer_wrong_exercise(con, user_id: str, book_id: str, topic_id: int):
    """复习抽题：优先取该知识点历史上答错过的题；没有错题则取 seq 最小的一题。"""
    row = con.execute(
        """SELECT l.exercise_id FROM grammar_review_logs l
           WHERE l.user_id=? AND l.book_id=? AND l.topic_id=? AND l.result=0
             AND l.exercise_id IS NOT NULL
           ORDER BY l.id DESC LIMIT 1""",
        (user_id, book_id, topic_id),
    ).fetchone()
    if row is not None:
        ex = con.execute(
            "SELECT id FROM grammar_exercises WHERE id=? AND topic_id=?",
            (row["exercise_id"], topic_id),
        ).fetchone()
        if ex is not None:
            return ex["id"]
    first = con.execute(
        "SELECT id FROM grammar_exercises WHERE topic_id=? ORDER BY seq, id LIMIT 1",
        (topic_id,),
    ).fetchone()
    return first["id"] if first is not None else None


# ---------------------------------------------------------------------------
# 设置
# ---------------------------------------------------------------------------

def get_settings_row(con, user_id: str, book_id: str):
    return con.execute(
        "SELECT * FROM grammar_book_settings WHERE user_id=? AND book_id=?",
        (user_id, book_id),
    ).fetchone()


def upsert_settings(con, user_id: str, book_id: str, per_day: int, review_total: int):
    con.execute(
        """INSERT INTO grammar_book_settings
             (user_id, book_id, per_day, review_total, updated_at)
           VALUES (?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id, book_id) DO UPDATE SET
             per_day=excluded.per_day,
             review_total=excluded.review_total,
             updated_at=excluded.updated_at""",
        (user_id, book_id, per_day, review_total),
    )


# ---------------------------------------------------------------------------
# 用户状态
# ---------------------------------------------------------------------------

def get_state_row(con, user_id: str, book_id: str, topic_id: int):
    return con.execute(
        """SELECT * FROM grammar_topic_state
           WHERE user_id=? AND book_id=? AND topic_id=?""",
        (user_id, book_id, topic_id),
    ).fetchone()


def list_state_rows(con, user_id: str, book_id: str):
    rows = con.execute(
        "SELECT * FROM grammar_topic_state WHERE user_id=? AND book_id=?",
        (user_id, book_id),
    ).fetchall()
    return {r["topic_id"]: r for r in rows}


def upsert_state(
    con, user_id: str, book_id: str, topic_id: int, *,
    viewed: int, learned: int, learned_by, learned_at,
    wrong_times: int, wrong_at, fsrs_json,
):
    con.execute(
        """INSERT INTO grammar_topic_state
             (user_id, book_id, topic_id, viewed, learned, learned_by,
              learned_at, wrong_times, wrong_at, fsrs_json, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id, book_id, topic_id) DO UPDATE SET
             viewed=excluded.viewed,
             learned=excluded.learned,
             learned_by=excluded.learned_by,
             learned_at=excluded.learned_at,
             wrong_times=excluded.wrong_times,
             wrong_at=excluded.wrong_at,
             fsrs_json=excluded.fsrs_json,
             updated_at=excluded.updated_at""",
        (user_id, book_id, topic_id, viewed, learned, learned_by,
         learned_at, wrong_times, wrong_at, fsrs_json),
    )


def list_learned_today_rows(con, user_id: str, book_id: str, date: str):
    """今天通过「学会」的知识点（learned=1 且 learned_at 在今天）。"""
    return con.execute(
        """SELECT e.seq, COALESCE(e.section,'') AS section,
                  t.id, t.slug, t.kind, t.title, COALESCE(t.category,'') AS category,
                  COALESCE(t.level,'') AS level, COALESCE(t.summary,'') AS summary,
                  COALESCE(t.symbol,'') AS symbol
           FROM grammar_book_entries e
           JOIN grammar_topics t ON t.id = e.topic_id
           JOIN grammar_topic_state s ON s.topic_id = e.topic_id
                AND s.book_id = e.book_id AND s.user_id = ?
           WHERE e.book_id=? AND s.learned=1
             AND s.learned_at IS NOT NULL AND substr(s.learned_at,1,10)=?
           ORDER BY e.seq""",
        (user_id, book_id, date),
    ).fetchall()


def list_due_review_rows(con, user_id: str, book_id: str, date: str, limit: int):
    """复习队列：learned=1 且 fsrs.due <= 今天；今天复习已答对的不再出现。"""
    return con.execute(
        """SELECT e.seq, COALESCE(e.section,'') AS section,
                  t.id, t.slug, t.kind, t.title, COALESCE(t.category,'') AS category,
                  COALESCE(t.level,'') AS level, COALESCE(t.summary,'') AS summary,
                  COALESCE(t.symbol,'') AS symbol
           FROM grammar_book_entries e
           JOIN grammar_topics t ON t.id = e.topic_id
           JOIN grammar_topic_state s ON s.topic_id = e.topic_id
                AND s.book_id = e.book_id AND s.user_id = ?
           WHERE e.book_id=? AND s.learned=1
             AND s.fsrs_json IS NOT NULL
             AND json_extract(s.fsrs_json,'$.due') IS NOT NULL
             AND json_extract(s.fsrs_json,'$.due') <= ?
             AND NOT EXISTS (
               SELECT 1 FROM grammar_review_logs l
               WHERE l.user_id=s.user_id AND l.book_id=s.book_id
                 AND l.topic_id=s.topic_id AND l.date=?
                 AND l.mode='review' AND l.result=1
             )
           ORDER BY json_extract(s.fsrs_json,'$.due') ASC, e.seq ASC
           LIMIT ?""",
        (user_id, book_id, date, date, limit),
    ).fetchall()


def list_wrong_rows(con, user_id: str, book_id: str):
    return con.execute(
        """SELECT e.seq, COALESCE(e.section,'') AS section,
                  t.id, t.slug, t.kind, t.title, COALESCE(t.category,'') AS category,
                  COALESCE(t.level,'') AS level, COALESCE(t.summary,'') AS summary,
                  COALESCE(t.symbol,'') AS symbol
           FROM grammar_book_entries e
           JOIN grammar_topics t ON t.id = e.topic_id
           JOIN grammar_topic_state s ON s.topic_id = e.topic_id
                AND s.book_id = e.book_id AND s.user_id = ?
           WHERE e.book_id=? AND s.wrong_times > 0
           ORDER BY COALESCE(s.wrong_at,'') DESC, e.seq ASC""",
        (user_id, book_id),
    ).fetchall()


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

def insert_session(
    con, *, session_id: str, user_id: str, book_id: str, kind: str,
    mode, topics_json: str, questions_json: str, total: int,
):
    con.execute(
        """INSERT INTO grammar_practice_sessions
             (id, user_id, book_id, kind, mode, topics_json, questions_json,
              answers_json, index_no, total, done, correct_cnt, started_at)
           VALUES (?,?,?,?,?,?,?,'[]',0,?,0,0, datetime('now','localtime'))""",
        (session_id, user_id, book_id, kind, mode,
         topics_json, questions_json, total),
    )


def get_session_row(con, session_id: str):
    return con.execute(
        "SELECT * FROM grammar_practice_sessions WHERE id=?",
        (session_id,),
    ).fetchone()


def get_active_session_row(con, user_id: str, book_id: str):
    return con.execute(
        """SELECT * FROM grammar_practice_sessions
           WHERE user_id=? AND book_id=? AND finished_at IS NULL
           ORDER BY started_at DESC, rowid DESC LIMIT 1""",
        (user_id, book_id),
    ).fetchone()


def close_open_sessions(con, user_id: str, book_id: str):
    con.execute(
        """UPDATE grammar_practice_sessions
           SET finished_at = datetime('now','localtime')
           WHERE user_id=? AND book_id=? AND finished_at IS NULL""",
        (user_id, book_id),
    )


def update_session_progress(
    con, session_id: str, *, answers_json: str, index_no: int,
    done: int, correct_cnt: int, finished: bool,
):
    if finished:
        con.execute(
            """UPDATE grammar_practice_sessions
               SET answers_json=?, index_no=?, done=?, correct_cnt=?,
                   finished_at=datetime('now','localtime')
               WHERE id=?""",
            (answers_json, index_no, done, correct_cnt, session_id),
        )
    else:
        con.execute(
            """UPDATE grammar_practice_sessions
               SET answers_json=?, index_no=?, done=?, correct_cnt=?
               WHERE id=?""",
            (answers_json, index_no, done, correct_cnt, session_id),
        )


def finish_session_row(con, session_id: str):
    con.execute(
        """UPDATE grammar_practice_sessions
           SET finished_at = COALESCE(finished_at, datetime('now','localtime'))
           WHERE id=?""",
        (session_id,),
    )


# ---------------------------------------------------------------------------
# 作答流水 / 统计
# ---------------------------------------------------------------------------

def insert_log(
    con, *, user_id: str, book_id: str, date: str, topic_id: int,
    exercise_id: int | None, mode: str, result: int,
    wrong_times: int, duration_ms: int | None,
):
    con.execute(
        """INSERT INTO grammar_review_logs
             (user_id, book_id, date, topic_id, exercise_id, mode, result,
              wrong_times, duration_ms, created_at)
           VALUES (?,?,?,?,?,?,?,?,?, datetime('now','localtime'))""",
        (user_id, book_id, date, topic_id, exercise_id, mode, result,
         wrong_times, duration_ms),
    )


def today_log_stats(con, user_id: str, book_id: str, date: str):
    row = con.execute(
        """SELECT
             SUM(CASE WHEN result=1 THEN 1 ELSE 0 END) AS correct,
             SUM(CASE WHEN result=0 THEN 1 ELSE 0 END) AS wrong,
             COUNT(DISTINCT CASE WHEN mode='review' THEN topic_id END) AS reviewed
           FROM grammar_review_logs
           WHERE user_id=? AND book_id=? AND date=?""",
        (user_id, book_id, date),
    ).fetchone()
    return row
