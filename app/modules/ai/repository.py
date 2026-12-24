# -*- coding: utf-8 -*-
"""AI 模块数据访问层：只写 SQL 与行处理，不写业务判断，不 commit。"""
from __future__ import annotations

import json


# ---------------------------------------------------------------------------
# 对话
# ---------------------------------------------------------------------------

def insert_conversation(
    con,
    *,
    id: str,
    user_id: str,
    mode: str,
    title: str,
    topic: str,
    level: str,
    scenario_json: str,
    created_at: str,
    updated_at: str,
    lang: str = "en",
) -> None:
    con.execute(
        """INSERT INTO ai_conversations
           (id, user_id, lang, mode, title, topic, level, scenario_json, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (id, user_id, lang, mode, title, topic, level, scenario_json, created_at, updated_at),
    )


def get_conversation_row(con, conversation_id: str, user_id: str):
    return con.execute(
        """SELECT id, mode, title, topic, level, scenario_json, created_at, updated_at, lang, user_id
           FROM ai_conversations WHERE id=? AND user_id=?""",
        (conversation_id, user_id),
    ).fetchone()


def list_conversation_rows(con, user_id: str, limit: int = 20, lang: str = "en"):
    return con.execute(
        """SELECT c.id, c.lang, c.mode, c.title, c.topic, c.level, c.updated_at,
                  (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
           FROM ai_conversations c
           WHERE c.user_id=? AND c.lang=?
           ORDER BY c.updated_at DESC, c.created_at DESC
           LIMIT ?""",
        (user_id, lang, int(limit)),
    ).fetchall()


def touch_conversation(con, conversation_id: str, updated_at: str) -> None:
    con.execute(
        "UPDATE ai_conversations SET updated_at=? WHERE id=?",
        (updated_at, conversation_id),
    )


def update_conversation_title(con, conversation_id: str, title: str) -> None:
    con.execute(
        "UPDATE ai_conversations SET title=? WHERE id=?",
        (title, conversation_id),
    )


def update_conversation_scenario(con, conversation_id: str, user_id: str, scenario_json: str) -> None:
    """写入对话场景（自由对话首次生成的情景设定与长期记忆）。"""
    con.execute(
        "UPDATE ai_conversations SET scenario_json=? WHERE id=? AND user_id=?",
        (scenario_json, conversation_id, user_id),
    )


def update_conversation_level(con, conversation_id: str, user_id: str, level: str) -> None:
    """更新对话难度等级。"""
    con.execute(
        "UPDATE ai_conversations SET level=? WHERE id=? AND user_id=?",
        (level, conversation_id, user_id),
    )


def delete_conversation(con, conversation_id: str, user_id: str) -> int:
    cur = con.execute(
        "DELETE FROM ai_conversations WHERE id=? AND user_id=?",
        (conversation_id, user_id),
    )
    return cur.rowcount


# ---------------------------------------------------------------------------
# 消息
# ---------------------------------------------------------------------------

def insert_message(
    con,
    *,
    conversation_id: str,
    role: str,
    content: str,
    evaluation_json: str = "{}",
    created_at: str,
) -> int:
    cur = con.execute(
        """INSERT INTO ai_messages (conversation_id, role, content, evaluation_json, created_at)
           VALUES (?,?,?,?,?)""",
        (conversation_id, role, content, evaluation_json, created_at),
    )
    return int(cur.lastrowid)


def update_message_evaluation(con, message_id: int, evaluation_json: str) -> None:
    con.execute(
        "UPDATE ai_messages SET evaluation_json=? WHERE id=?",
        (evaluation_json, message_id),
    )


def delete_message(con, message_id: int) -> None:
    """删除单条消息（LLM 调用失败时回滚刚写入的用户消息）。"""
    con.execute("DELETE FROM ai_messages WHERE id=?", (message_id,))


def get_message_row(con, message_id: int):
    return con.execute(
        """SELECT id, conversation_id, role, content, evaluation_json, created_at
           FROM ai_messages WHERE id=?""",
        (message_id,),
    ).fetchone()


def list_message_rows(con, conversation_id: str, limit: int | None = None):
    if limit is None:
        return con.execute(
            """SELECT id, role, content, evaluation_json, created_at
               FROM ai_messages WHERE conversation_id=? ORDER BY id""",
            (conversation_id,),
        ).fetchall()
    rows = con.execute(
        """SELECT id, role, content, evaluation_json, created_at
           FROM ai_messages WHERE conversation_id=? ORDER BY id DESC LIMIT ?""",
        (conversation_id, int(limit)),
    ).fetchall()
    return list(reversed(rows))


# ---------------------------------------------------------------------------
# 文章
# ---------------------------------------------------------------------------

def insert_article(
    con,
    *,
    user_id: str,
    title: str,
    topic: str,
    level: str,
    genre: str,
    paragraphs_json: str,
    summary_zh: str,
    target_words_json: str,
    created_at: str,
    lang: str = "en",
    meta_json: str = "{}",
) -> int:
    cur = con.execute(
        """INSERT INTO ai_articles
           (user_id, lang, title, topic, level, genre, paragraphs_json, summary_zh, target_words_json, created_at, meta_json, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (user_id, lang, title, topic, level, genre, paragraphs_json, summary_zh, target_words_json, created_at, meta_json, created_at),
    )
    return int(cur.lastrowid)


def get_article_row(con, article_id: int, user_id: str):
    return con.execute(
        """SELECT id, lang, title, topic, level, genre, paragraphs_json, summary_zh, target_words_json, created_at, meta_json, updated_at, folder_id
           FROM ai_articles WHERE id=? AND user_id=?""",
        (article_id, user_id),
    ).fetchone()


def list_article_rows(con, user_id: str, lang: str = "en", limit: int = 30):
    return con.execute(
        """SELECT id, lang, title, topic, level, genre, paragraphs_json, summary_zh, target_words_json, created_at, meta_json, updated_at, folder_id
           FROM ai_articles WHERE user_id=? AND lang=?
           ORDER BY created_at DESC, id DESC LIMIT ?""",
        (user_id, lang, int(limit)),
    ).fetchall()


def delete_article_row(con, article_id: int, user_id: str) -> int:
    cur = con.execute("DELETE FROM ai_articles WHERE id=? AND user_id=?", (article_id, user_id))
    return cur.rowcount


def row_to_message(row) -> dict:
    try:
        evaluation = json.loads(row["evaluation_json"] or "{}")
    except (ValueError, TypeError):
        evaluation = {}
    if not isinstance(evaluation, dict):
        evaluation = {}
    return {
        "id": row["id"],
        "role": row["role"],
        "content": row["content"],
        "evaluation": evaluation,
        "created_at": row["created_at"],
    }
