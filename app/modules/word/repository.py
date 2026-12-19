# -*- coding: utf-8 -*-
"""单词模块数据访问层：只写 SQL 与行处理，不写业务判断，不 commit。

调用方（service）负责开启事务 / commit。
"""
from __future__ import annotations

import json
import uuid

# ---------------------------------------------------------------------------
# 词书与词条（只读）
# ---------------------------------------------------------------------------

def list_books(con):
    return con.execute(
        """SELECT id, name, COALESCE(category,'') AS category,
                  COALESCE(description,'') AS description,
                  COALESCE(length,0) AS length
           FROM wordbooks ORDER BY sort, id"""
    ).fetchall()


def get_book_row(con, book_id):
    return con.execute(
        """SELECT id, name, COALESCE(category,'') AS category,
                  COALESCE(description,'') AS description,
                  COALESCE(length,0) AS length
           FROM wordbooks WHERE id=?""",
        (book_id,),
    ).fetchone()


def book_exists(con, book_id: str) -> bool:
    return get_book_row(con, book_id) is not None


def count_book_words(con, book_id: str) -> int:
    return con.execute(
        "SELECT COUNT(*) FROM wordbook_entries WHERE book_id=?", (book_id,)
    ).fetchone()[0]


def list_book_word_rows(con, book_id: str):
    return con.execute(
        """SELECT w.word, w.phonetic, w.pos, w.translation,
                  COALESCE(w.level,'') AS level,
                  x.phonetic_uk, x.phonetic_us,
                  x.means_json, x.sentences_json, x.phrases_json, x.synos_json
           FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           LEFT JOIN word_extras x ON x.word_id = w.id
           WHERE e.book_id=? ORDER BY e.seq""",
        (book_id,),
    ).fetchall()


def lookup_word_row(con, word: str):
    """按词形查本地词库（不区分大小写），带上 word_extras 的扩展字段。"""
    return con.execute(
        """SELECT w.word, w.phonetic, w.pos, w.translation,
                  COALESCE(w.level,'') AS level,
                  x.phonetic_uk, x.phonetic_us,
                  x.means_json, x.sentences_json, x.phrases_json, x.synos_json
           FROM words w
           LEFT JOIN word_extras x ON x.word_id = w.id
           WHERE w.word = ? COLLATE NOCASE
           LIMIT 1""",
        (word,),
    ).fetchone()


def list_book_word_names(con, book_id: str):
    rows = con.execute(
        """SELECT w.word FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           WHERE e.book_id=? ORDER BY e.seq""",
        (book_id,),
    ).fetchall()
    return [r["word"] for r in rows]


def word_in_book(con, book_id: str, word: str) -> bool:
    row = con.execute(
        """SELECT 1 FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           WHERE e.book_id=? AND w.word=?""",
        (book_id, word),
    ).fetchone()
    return row is not None


# ---------------------------------------------------------------------------
# 设置（全局 UI 偏好 + 每本书学习设置）
# ---------------------------------------------------------------------------

def get_settings_row(con, user_id):
    return con.execute(
        "SELECT * FROM word_module_settings WHERE user_id=?", (user_id,)
    ).fetchone()


def upsert_settings(
    con, user_id, *,
    per_day, review_total, phonetic_pref, spell_phonetic, theme, audio_output,
):
    con.execute(
        """INSERT INTO word_module_settings
             (user_id, per_day, review_total, phonetic_pref, spell_phonetic,
              theme, audio_output, updated_at)
           VALUES (?,?,?,?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id) DO UPDATE SET
             per_day=excluded.per_day,
             review_total=excluded.review_total,
             phonetic_pref=excluded.phonetic_pref,
             spell_phonetic=excluded.spell_phonetic,
             theme=excluded.theme,
             audio_output=excluded.audio_output,
             updated_at=excluded.updated_at""",
        (user_id, per_day, review_total, phonetic_pref, spell_phonetic,
         theme, audio_output),
    )


def get_book_settings(con, user_id, book_id):
    return con.execute(
        "SELECT per_day, review_total, start_index FROM word_book_settings "
        "WHERE user_id=? AND book_id=?",
        (user_id, book_id),
    ).fetchone()


def upsert_book_settings(
    con, user_id, book_id, *, per_day, review_total, start_index,
):
    con.execute(
        """INSERT INTO word_book_settings
             (user_id, book_id, per_day, review_total, start_index, updated_at)
           VALUES (?,?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id, book_id) DO UPDATE SET
             per_day=excluded.per_day,
             review_total=excluded.review_total,
             start_index=excluded.start_index,
             updated_at=excluded.updated_at""",
        (user_id, book_id, per_day, review_total, start_index),
    )


# ---------------------------------------------------------------------------
# 今日计划（daily_state）
# ---------------------------------------------------------------------------

def get_daily_row(con, user_id, book_id, date):
    return con.execute(
        "SELECT * FROM daily_state WHERE user_id=? AND book_id=? AND date=?",
        (user_id, book_id, date),
    ).fetchone()


def pick_new_word_names(con, user_id, book_id, start_index, per_day):
    rows = con.execute(
        """SELECT w.word
           FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           LEFT JOIN word_state s
             ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
           WHERE e.book_id=? AND e.seq > ? AND COALESCE(s.learned, 0)=0
           ORDER BY e.seq LIMIT ?""",
        (user_id, book_id, int(start_index), int(per_day)),
    ).fetchall()
    return [r["word"] for r in rows]


def upsert_daily_state(
    con, user_id, book_id, *, date, phase, torn,
    words_json, viewed_json, trans_ok_json, spell_ok_json,
    review_words_json="[]", random_words_json="[]",
):
    con.execute(
        """INSERT INTO daily_state
             (user_id, book_id, date, phase, torn, words_json, viewed_json,
              trans_ok_json, spell_ok_json, review_words_json, random_words_json,
              updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id, book_id, date) DO UPDATE SET
             phase=excluded.phase, torn=excluded.torn,
             words_json=excluded.words_json, viewed_json=excluded.viewed_json,
             trans_ok_json=excluded.trans_ok_json, spell_ok_json=excluded.spell_ok_json,
             review_words_json=excluded.review_words_json,
             random_words_json=excluded.random_words_json,
             updated_at=excluded.updated_at""",
        (user_id, book_id, date, phase, int(torn), words_json, viewed_json,
         trans_ok_json, spell_ok_json, review_words_json, random_words_json),
    )


# ---------------------------------------------------------------------------
# 词学习状态（word_state）与答题流水（review_logs）
# ---------------------------------------------------------------------------

def get_word_state(con, user_id, book_id, word):
    return con.execute(
        "SELECT * FROM word_state WHERE user_id=? AND book_id=? AND word=?",
        (user_id, book_id, word),
    ).fetchone()


def get_word_states_for_words(con, user_id, book_id, words):
    if not words:
        return {}
    marks = ",".join("?" * len(words))
    rows = con.execute(
        f"""SELECT * FROM word_state
            WHERE user_id=? AND book_id=? AND word IN ({marks})""",
        (user_id, book_id, *words),
    ).fetchall()
    return {r["word"]: r for r in rows}


def list_word_states_for_book(con, user_id, book_id):
    return con.execute(
        """SELECT w.word, s.learned, s.learned_by, s.learned_at,
                  s.wrong_times, s.wrong_at, s.viewed, s.trans_ok, s.spell_ok,
                  s.fsrs_json
           FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           JOIN word_state s
             ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
           WHERE e.book_id=? ORDER BY e.seq""",
        (user_id, book_id),
    ).fetchall()


def upsert_word_state_full(
    con, user_id, book_id, *, word,
    learned, learned_by, learned_at,
    wrong_times, wrong_at,
    viewed, trans_ok, spell_ok, fsrs_json,
):
    con.execute(
        """INSERT INTO word_state
             (user_id, book_id, word, learned, learned_by, learned_at,
              wrong_times, wrong_at, viewed, trans_ok, spell_ok, fsrs_json,
              updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?, datetime('now','localtime'))
           ON CONFLICT(user_id, book_id, word) DO UPDATE SET
             learned=excluded.learned, learned_by=excluded.learned_by,
             learned_at=excluded.learned_at, wrong_times=excluded.wrong_times,
             wrong_at=excluded.wrong_at, viewed=excluded.viewed,
             trans_ok=excluded.trans_ok, spell_ok=excluded.spell_ok,
             fsrs_json=excluded.fsrs_json, updated_at=excluded.updated_at""",
        (user_id, book_id, word, int(learned), learned_by, learned_at,
         int(wrong_times), wrong_at or "", int(viewed), int(trans_ok),
         int(spell_ok), fsrs_json),
    )


def insert_review_log(
    con, user_id, book_id, *, date, word, kind, mode,
    result, wrong_times, created_at=None,
):
    con.execute(
        """INSERT INTO review_logs
             (user_id, book_id, date, word, kind, mode, result, wrong_times, created_at)
           VALUES (?,?,?,?,?,?,?,?, COALESCE(?, datetime('now','localtime')))""",
        (user_id, book_id, date, word, kind, mode, result, int(wrong_times), created_at),
    )


def review_log_aggregates(con, user_id, book_id, start_date, end_date):
    return con.execute(
        """SELECT date, COUNT(*) AS answered,
                  SUM(CASE WHEN result != 'correct' THEN 1 ELSE 0 END) AS wrong
           FROM review_logs
           WHERE user_id=? AND book_id=? AND date BETWEEN ? AND ?
           GROUP BY date ORDER BY date""",
        (user_id, book_id, start_date, end_date),
    ).fetchall()


# ---------------------------------------------------------------------------
# 复习池查询
# ---------------------------------------------------------------------------

def learned_pool_rows(con, user_id, book_id):
    return con.execute(
        """SELECT e.seq, w.word, s.learned_at, s.learned_by,
                  s.wrong_times, s.wrong_at, s.fsrs_json
           FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           JOIN word_state s
             ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
           WHERE e.book_id=? AND s.learned=1
           ORDER BY e.seq""",
        (user_id, book_id),
    ).fetchall()


def recent_learned_rows(con, user_id, book_id, start_date, end_date):
    return con.execute(
        """SELECT e.seq, w.word, s.learned_at
           FROM wordbook_entries e
           JOIN words w ON w.id = e.word_id
           JOIN word_state s
             ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
           WHERE e.book_id=? AND s.learned=1
             AND s.learned_at != '' AND s.learned_at BETWEEN ? AND ?
           ORDER BY s.learned_at DESC, e.seq""",
        (user_id, book_id, start_date, end_date),
    ).fetchall()


_POOL_WHERE = {
    "all": "1=1",
    "learned": "COALESCE(s.learned,0)=1",
    "learning": "COALESCE(s.learned,0)=0 AND (COALESCE(s.viewed,0)=1 OR COALESCE(s.wrong_times,0)>0)",
    "wrong": "COALESCE(s.wrong_times,0)>0",
    "new": "COALESCE(s.learned,0)=0 AND COALESCE(s.viewed,0)=0 AND COALESCE(s.wrong_times,0)=0",
}


def count_pool(con, user_id, book_id, filter_name):
    cond = _POOL_WHERE.get(filter_name, _POOL_WHERE["all"])
    return con.execute(
        f"""SELECT COUNT(*)
            FROM wordbook_entries e
            JOIN words w ON w.id = e.word_id
            LEFT JOIN word_state s
              ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
            WHERE e.book_id=? AND {cond}""",
        (user_id, book_id),
    ).fetchone()[0]


def list_pool_page(con, user_id, book_id, filter_name, limit, offset):
    cond = _POOL_WHERE.get(filter_name, _POOL_WHERE["all"])
    return con.execute(
        f"""SELECT w.word, s.learned, s.learned_at, s.learned_by,
                   s.wrong_times, s.fsrs_json, e.seq
            FROM wordbook_entries e
            JOIN words w ON w.id = e.word_id
            LEFT JOIN word_state s
              ON s.user_id=? AND s.book_id=e.book_id AND s.word=w.word
            WHERE e.book_id=? AND {cond}
            ORDER BY e.seq LIMIT ? OFFSET ?""",
        (user_id, book_id, int(limit), int(offset)),
    ).fetchall()


# ---------------------------------------------------------------------------
# 练习会话（practice_sessions，id 为 TEXT）
# ---------------------------------------------------------------------------

def create_session(con, user_id, book_id, kind, mode, label, back, words, started_at):
    sid = uuid.uuid4().hex
    words_json = json.dumps(words, ensure_ascii=False)
    con.execute(
        """INSERT INTO practice_sessions
             (id, user_id, book_id, kind, mode, label, words_json, answers_json,
              index_no, total, wrong, first_try_ok, duration_ms, done, back,
              started_at, finished_at)
           VALUES (?,?,?,?,?,?,?,?, 0, ?, 0, 0, 0, 0, ?, ?, NULL)""",
        (sid, user_id, book_id, kind, mode, label, words_json,
         "{}", len(words), back, started_at),
    )
    return sid


def get_session(con, user_id, session_id):
    return con.execute(
        "SELECT * FROM practice_sessions WHERE id=? AND user_id=?",
        (session_id, user_id),
    ).fetchone()


def latest_active_session(con, user_id, book_id):
    return con.execute(
        """SELECT * FROM practice_sessions
           WHERE user_id=? AND book_id=? AND done=0
           ORDER BY started_at DESC, rowid DESC LIMIT 1""",
        (user_id, book_id),
    ).fetchone()


def update_session(
    con, user_id, session_id, *, answers_json, index_no,
    first_try_ok, wrong_count, done, finished_at, duration_ms,
):
    con.execute(
        """UPDATE practice_sessions SET
             answers_json=?, index_no=?, first_try_ok=?, wrong=?,
             done=?, finished_at=?, duration_ms=?
           WHERE id=? AND user_id=?""",
        (answers_json, int(index_no), int(first_try_ok), int(wrong_count),
         int(done), finished_at, int(duration_ms), session_id, user_id),
    )


# ---------------------------------------------------------------------------
# 全局 UI 快照（兼容旧前端：只存不参与业务同步）
# ---------------------------------------------------------------------------

def get_state_snapshot(con, user_id):
    return con.execute(
        "SELECT state_json, updated_at FROM word_module_state WHERE user_id=?",
        (user_id,),
    ).fetchone()


def upsert_state_snapshot(con, user_id, state_json):
    con.execute(
        """INSERT INTO word_module_state (user_id, state_json, updated_at)
           VALUES (?,?, datetime('now','localtime'))
           ON CONFLICT(user_id) DO UPDATE SET
             state_json=excluded.state_json,
             updated_at=excluded.updated_at""",
        (user_id, state_json),
    )


# ---------------------------------------------------------------------------
# 重置某本书的学习数据（保留词库、全局 UI 设置）
# ---------------------------------------------------------------------------

def delete_book_progress(con, user_id, book_id):
    for table, col in (
        ("word_state", "book_id"),
        ("daily_state", "book_id"),
        ("review_logs", "book_id"),
        ("practice_sessions", "book_id"),
        ("word_book_settings", "book_id"),
    ):
        con.execute(
            f"DELETE FROM {table} WHERE user_id=? AND {col}=?",
            (user_id, book_id),
        )
