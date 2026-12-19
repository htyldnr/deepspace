# -*- coding: utf-8 -*-
"""统一 AI 工作台的 SQLite 存取层。"""
from __future__ import annotations

import json
import uuid
from datetime import datetime
from typing import Any


def now_str() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def new_session_id() -> str:
    return "wb-" + uuid.uuid4().hex[:16]


def _loads(text: Any, fallback: Any) -> Any:
    try:
        value = json.loads(text or "")
        return value if isinstance(value, type(fallback)) else fallback
    except (TypeError, ValueError):
        return fallback


def create_session(con, *, user_id: str, lang: str, course_id: str, title: str = "新对话") -> dict[str, Any]:
    sid = new_session_id()
    now = now_str()
    con.execute(
        """INSERT INTO ai_workbench_sessions
           (id,user_id,lang,course_id,title,active_artifact_id,created_at,updated_at)
           VALUES (?,?,?,?,?,NULL,?,?)""",
        (sid, user_id, lang, course_id, title, now, now),
    )
    con.commit()
    return get_session_row(con, sid, user_id)


def get_session_row(con, session_id: str, user_id: str):
    return con.execute(
        "SELECT * FROM ai_workbench_sessions WHERE id=? AND user_id=?",
        (session_id, user_id),
    ).fetchone()


def list_session_rows(con, user_id: str, lang: str, limit: int = 60):
    return con.execute(
        """SELECT * FROM ai_workbench_sessions
           WHERE user_id=? AND lang=?
           ORDER BY updated_at DESC, rowid DESC LIMIT ?""",
        (user_id, lang, int(limit)),
    ).fetchall()


def update_session(con, session_id: str, user_id: str, **fields) -> None:
    allowed = {"title", "lang", "course_id", "active_artifact_id", "updated_at"}
    parts = []
    values: list[Any] = []
    for key, value in fields.items():
        if key in allowed:
            parts.append(f"{key}=?")
            values.append(value)
    if not parts:
        return
    parts.append("updated_at=?")
    values.append(fields.get("updated_at") or now_str())
    values.extend([session_id, user_id])
    con.execute(
        f"UPDATE ai_workbench_sessions SET {', '.join(parts)} WHERE id=? AND user_id=?",
        values,
    )
    con.commit()


def delete_session(con, session_id: str, user_id: str) -> int:
    # 成果不随会话删除：外键 ON DELETE SET NULL 保留书架中的历史内容。
    cur = con.execute(
        "DELETE FROM ai_workbench_sessions WHERE id=? AND user_id=?",
        (session_id, user_id),
    )
    con.commit()
    return int(cur.rowcount or 0)


def insert_message(
    con, *, session_id: str, role: str, content: str, meta: dict[str, Any] | None = None
) -> int:
    cur = con.execute(
        """INSERT INTO ai_workbench_messages (session_id,role,content,meta_json,created_at)
           VALUES (?,?,?,?,?)""",
        (session_id, role, content, json.dumps(meta or {}, ensure_ascii=False), now_str()),
    )
    con.commit()
    return int(cur.lastrowid)


def list_message_rows(con, session_id: str) -> list[Any]:
    return con.execute(
        "SELECT * FROM ai_workbench_messages WHERE session_id=? ORDER BY id ASC",
        (session_id,),
    ).fetchall()


def message_out(row) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "role": str(row["role"]),
        "content": str(row["content"]),
        "meta": _loads(row["meta_json"], {}),
        "created_at": str(row["created_at"] or ""),
    }


def insert_artifact(
    con,
    *,
    user_id: str,
    session_id: str | None,
    lang: str,
    course_id: str,
    course_name: str,
    kind: str,
    title: str,
    title_zh: str,
    summary: str,
    data: dict[str, Any],
) -> int:
    now = now_str()
    cur = con.execute(
        """INSERT INTO ai_workbench_artifacts
           (user_id,session_id,lang,course_id,course_name,kind,title,title_zh,summary,data_json,version,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)""",
        (
            user_id, session_id, lang, course_id, course_name, kind,
            title, title_zh, summary, json.dumps(data, ensure_ascii=False), now, now,
        ),
    )
    con.commit()
    return int(cur.lastrowid)


def update_artifact(
    con,
    artifact_id: int,
    user_id: str,
    *,
    title: str,
    title_zh: str,
    summary: str,
    data: dict[str, Any],
    course_id: str,
    course_name: str,
) -> int:
    now = now_str()
    cur = con.execute(
        """UPDATE ai_workbench_artifacts
           SET title=?, title_zh=?, summary=?, data_json=?, course_id=?, course_name=?,
               version=version+1, updated_at=?
           WHERE id=? AND user_id=?""",
        (
            title, title_zh, summary, json.dumps(data, ensure_ascii=False),
            course_id, course_name, now, artifact_id, user_id,
        ),
    )
    con.commit()
    return int(cur.rowcount or 0)


def get_artifact_row(con, artifact_id: int, user_id: str):
    return con.execute(
        "SELECT * FROM ai_workbench_artifacts WHERE id=? AND user_id=?",
        (artifact_id, user_id),
    ).fetchone()


def list_artifact_rows(con, user_id: str, lang: str | None = None, kind: str | None = None, limit: int = 100):
    sql = "SELECT * FROM ai_workbench_artifacts WHERE user_id=?"
    args: list[Any] = [user_id]
    if lang:
        sql += " AND lang=?"
        args.append(lang)
    if kind:
        sql += " AND kind=?"
        args.append(kind)
    sql += " ORDER BY updated_at DESC, id DESC LIMIT ?"
    args.append(int(limit))
    return con.execute(sql, args).fetchall()


def artifact_data(row) -> dict[str, Any]:
    return _loads(row["data_json"], {})


def delete_artifact_row(con, artifact_id: int, user_id: str) -> int:
    con.execute(
        "UPDATE ai_workbench_sessions SET active_artifact_id=NULL WHERE active_artifact_id=? AND user_id=?",
        (artifact_id, user_id),
    )
    cur = con.execute(
        "DELETE FROM ai_workbench_artifacts WHERE id=? AND user_id=?",
        (artifact_id, user_id),
    )
    con.commit()
    return int(cur.rowcount or 0)


def get_memory_row(con, user_id: str, lang: str):
    return con.execute(
        "SELECT * FROM ai_workbench_memory WHERE user_id=? AND lang=?",
        (user_id, lang),
    ).fetchone()


def get_facts(con, user_id: str, lang: str) -> list[str]:
    row = get_memory_row(con, user_id, lang)
    if not row:
        return []
    raw = _loads(row["facts_json"], [])
    return [str(item).strip() for item in raw if isinstance(item, str) and str(item).strip()][:8]


def save_facts(con, user_id: str, lang: str, facts: list[str]) -> tuple[list[str], str]:
    now = now_str()
    con.execute(
        """INSERT INTO ai_workbench_memory(user_id,lang,facts_json,updated_at)
           VALUES (?,?,?,?)
           ON CONFLICT(user_id,lang) DO UPDATE SET facts_json=excluded.facts_json, updated_at=excluded.updated_at""",
        (user_id, lang, json.dumps(facts, ensure_ascii=False), now),
    )
    con.commit()
    return facts, now
