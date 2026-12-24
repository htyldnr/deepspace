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


# ---------------------------------------------------------------------------
# 书架文件夹与书维度聚合（迁移 014，规格 §1/§2/§5/§9）
# ---------------------------------------------------------------------------


def list_folder_rows(con, user_id: str) -> list[Any]:
    return con.execute(
        "SELECT * FROM folders WHERE user_id=? ORDER BY sort ASC, id ASC",
        (user_id,),
    ).fetchall()


def get_folder_row(con, folder_id: int, user_id: str):
    return con.execute(
        "SELECT * FROM folders WHERE id=? AND user_id=?",
        (int(folder_id), user_id),
    ).fetchone()


def insert_folder(
    con, *, user_id: str, name: str, cover_type: str = "programmatic",
    cover_value: str = "", sort: int = 0,
) -> int:
    cur = con.execute(
        """INSERT INTO folders(user_id,name,cover_type,cover_value,sort,created_at)
           VALUES (?,?,?,?,?,?)""",
        (user_id, name, cover_type, cover_value, int(sort), now_str()),
    )
    con.commit()
    return int(cur.lastrowid)


def update_folder(con, folder_id: int, user_id: str, **fields) -> None:
    allowed = {"name", "cover_type", "cover_value", "sort"}
    parts: list[str] = []
    values: list[Any] = []
    for key, value in fields.items():
        if key in allowed:
            parts.append(f"{key}=?")
            values.append(value)
    if not parts:
        return
    values.extend([int(folder_id), user_id])
    con.execute(
        f"UPDATE folders SET {', '.join(parts)} WHERE id=? AND user_id=?",
        values,
    )
    con.commit()


def delete_folder(con, folder_id: int, user_id: str) -> int:
    """删除文件夹：内容回落「未分类」（folder_id=0），不删内容（规格 §1.1）。"""
    cur = con.execute(
        "DELETE FROM folders WHERE id=? AND user_id=?",
        (int(folder_id), user_id),
    )
    for table in ("ai_articles", "ai_workbench_artifacts", "library_books"):
        con.execute(
            f"UPDATE {table} SET folder_id=0 WHERE folder_id=? AND user_id=?",
            (int(folder_id), user_id),
        )
    con.commit()
    return int(cur.rowcount or 0)


def move_artifact(con, artifact_id: int, user_id: str, folder_id: int, *, legacy: bool) -> int:
    """单篇（阅读稿/演绎稿，含 legacy ai_articles 行）移到文件夹；0 = 未分类。"""
    table = "ai_articles" if legacy else "ai_workbench_artifacts"
    cur = con.execute(
        f"UPDATE {table} SET folder_id=? WHERE id=? AND user_id=?",
        (int(folder_id), int(artifact_id), user_id),
    )
    con.commit()
    return int(cur.rowcount or 0)


def get_book_row(con, book_id: str, user_id: str):
    return con.execute(
        "SELECT * FROM library_books WHERE book_id=? AND user_id=?",
        (str(book_id), user_id),
    ).fetchone()


def list_book_rows(con, user_id: str, lang: str | None = None) -> list[Any]:
    sql = "SELECT * FROM library_books WHERE user_id=?"
    params: list[Any] = [user_id]
    if lang:
        sql += " AND lang=?"
        params.append(lang)
    sql += " ORDER BY updated_at DESC, book_id ASC"
    return con.execute(sql, params).fetchall()


def upsert_book(
    con, *, book_id: str, user_id: str, lang: str, title: str,
    folder_id: int = 0, cover_type: str = "programmatic", cover_value: str = "",
    progress: dict[str, Any] | None = None, last_article_id: int = 0,
) -> None:
    """建书行；已存在时只刷新 lang/title/updated_at，绝不覆盖用户的文件夹/封面/进度。"""
    con.execute(
        """INSERT INTO library_books(book_id,user_id,lang,title,folder_id,cover_type,cover_value,
                                     progress_json,last_article_id,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(book_id) DO UPDATE SET
             lang=excluded.lang,
             title=excluded.title,
             updated_at=excluded.updated_at""",
        (
            str(book_id), user_id, lang, title, int(folder_id), cover_type, cover_value,
            json.dumps(progress or {}, ensure_ascii=False), int(last_article_id), now_str(),
        ),
    )
    con.commit()


def update_book(con, book_id: str, user_id: str, **fields) -> None:
    allowed = {"title", "folder_id", "cover_type", "cover_value", "progress_json", "last_article_id"}
    parts: list[str] = []
    values: list[Any] = []
    for key, value in fields.items():
        if key in allowed:
            parts.append(f"{key}=?")
            values.append(value)
    if not parts:
        return
    parts.append("updated_at=?")
    values.append(now_str())
    values.extend([str(book_id), user_id])
    con.execute(
        f"UPDATE library_books SET {', '.join(parts)} WHERE book_id=? AND user_id=?",
        values,
    )
    con.commit()


def list_article_meta(con, user_id: str) -> list[Any]:
    """只读章行的 meta（Python 侧聚合，避免依赖 SQLite JSON1 扩展）。"""
    return con.execute(
        "SELECT id, title, lang, meta_json, updated_at FROM ai_articles WHERE user_id=? ORDER BY id ASC",
        (user_id,),
    ).fetchall()


def delete_book(con, book_id: str, user_id: str) -> int:
    """删除整本书：先删 chapters（ai_articles 里 meta.book_id 匹配的行），再删书卡。返回删除章数。"""
    rows = con.execute(
        "SELECT id, meta_json FROM ai_articles WHERE user_id=?",
        (user_id,),
    ).fetchall()
    doomed: list[int] = []
    for row in rows:
        try:
            meta = json.loads(str(row["meta_json"] or "{}"))
        except (TypeError, ValueError):
            continue
        if isinstance(meta, dict) and str(meta.get("book_id") or "") == str(book_id):
            doomed.append(int(row["id"]))
    for aid in doomed:
        con.execute("DELETE FROM ai_articles WHERE id=? AND user_id=?", (aid, user_id))
    con.execute("DELETE FROM library_books WHERE book_id=? AND user_id=?", (str(book_id), user_id))
    con.commit()
    return len(doomed)


# ---------------------------------------------------------------------------
# 对话式电子书上传：解析草稿（待用户在对话里商量后再正式入库）
# ---------------------------------------------------------------------------

def new_draft_id() -> str:
    return "d" + uuid.uuid4().hex[:12]


def get_book_draft_row(con, draft_id: str, user_id: str):
    return con.execute(
        "SELECT * FROM ai_workbench_book_drafts WHERE id=? AND user_id=?",
        (str(draft_id), user_id),
    ).fetchone()


def get_pending_draft_row(con, session_id: str, user_id: str):
    """同一会话同一时间最多只保留一份待确认草稿；取最新的 pending 行。"""
    return con.execute(
        """SELECT * FROM ai_workbench_book_drafts
           WHERE session_id=? AND user_id=? AND status='pending'
           ORDER BY created_at DESC, rowid DESC LIMIT 1""",
        (str(session_id), user_id),
    ).fetchone()


def insert_book_draft(
    con, *, user_id: str, session_id: str, lang: str, filename: str,
    file_format: str, file_size: int, title: str, chapters: list[Any],
    report: dict[str, Any],
) -> str:
    did = new_draft_id()
    now = now_str()
    con.execute(
        """INSERT INTO ai_workbench_book_drafts
           (id,user_id,session_id,lang,filename,file_format,file_size,title,
            chapters_json,report_json,status,book_id,article_ids_json,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,'pending','','[]',?,?)""",
        (
            did, user_id, str(session_id), lang, filename, file_format, int(file_size),
            title, json.dumps(chapters, ensure_ascii=False),
            json.dumps(report, ensure_ascii=False), now, now,
        ),
    )
    con.commit()
    return did


def update_book_draft(con, draft_id: str, user_id: str, **fields) -> None:
    allowed = {
        "title", "chapters_json", "report_json", "status", "book_id",
        "article_ids_json", "lang", "updated_at",
    }
    parts: list[str] = []
    values: list[Any] = []
    for key, value in fields.items():
        if key not in allowed:
            continue
        if key in ("chapters_json", "article_ids_json") and not isinstance(value, str):
            value = json.dumps(value, ensure_ascii=False)
        if key == "report_json" and not isinstance(value, str):
            value = json.dumps(value, ensure_ascii=False)
        parts.append(f"{key}=?")
        values.append(value)
    if not parts:
        return
    parts.append("updated_at=?")
    values.append(fields.get("updated_at") or now_str())
    values.extend([str(draft_id), user_id])
    con.execute(
        f"UPDATE ai_workbench_book_drafts SET {', '.join(parts)} WHERE id=? AND user_id=?",
        values,
    )
    con.commit()


def get_reader_progress(con, user_id: str, artifact_id: str):
    return con.execute(
        "SELECT * FROM ai_reading_progress WHERE user_id=? AND artifact_id=?",
        (user_id, str(artifact_id)),
    ).fetchone()


def reader_progress_out(row) -> dict[str, Any] | None:
    if not row:
        return None
    return {
        "artifact_id": str(row["artifact_id"]),
        "lang": str(row["lang"] or ""),
        "version": int(row["version"] or 0),
        "page_index": int(row["page_index"] or 0),
        "block_index": int(row["block_index"] or 0),
        "scroll_top": int(row["scroll_top"] or 0),
        "updated_at": str(row["updated_at"] or ""),
    }


def upsert_reader_progress(
    con, *, user_id: str, artifact_id: str, lang: str, version: int,
    page_index: int, block_index: int, scroll_top: int,
) -> dict[str, Any]:
    now = now_str()
    con.execute(
        """INSERT INTO ai_reading_progress
           (user_id, artifact_id, lang, version, page_index, block_index, scroll_top, updated_at)
           VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(user_id, artifact_id) DO UPDATE SET
             lang=excluded.lang, version=excluded.version, page_index=excluded.page_index,
             block_index=excluded.block_index, scroll_top=excluded.scroll_top,
             updated_at=excluded.updated_at""",
        (
            user_id, str(artifact_id), str(lang or ""), int(version), int(page_index),
            int(block_index), int(scroll_top), now,
        ),
    )
    con.commit()
    return reader_progress_out(get_reader_progress(con, user_id, str(artifact_id)))


def get_reader_prefs(con, user_id: str):
    return con.execute(
        "SELECT * FROM ai_reader_prefs WHERE user_id=?",
        (user_id,),
    ).fetchone()


def reader_prefs_out(row) -> dict[str, Any] | None:
    if not row:
        return None
    return {
        "font": int(row["font_level"]),
        "line": int(row["line_level"]),
        "density": int(row["density_level"]),
        "updated_at": str(row["updated_at"] or ""),
    }


def upsert_reader_prefs(
    con, *, user_id: str, font_level: int, line_level: int, density_level: int,
) -> dict[str, Any]:
    now = now_str()
    con.execute(
        """INSERT INTO ai_reader_prefs
           (user_id, font_level, line_level, density_level, updated_at)
           VALUES (?,?,?,?,?)
           ON CONFLICT(user_id) DO UPDATE SET
             font_level=excluded.font_level, line_level=excluded.line_level,
             density_level=excluded.density_level, updated_at=excluded.updated_at""",
        (user_id, int(font_level), int(line_level), int(density_level), now),
    )
    con.commit()
    return reader_prefs_out(get_reader_prefs(con, user_id))
