# -*- coding: utf-8 -*-
"""把 scripts/grammar_seed/*.json 内容资产灌入语法 · 音标模块的数据库。

用法：
    .venv\\Scripts\\python.exe scripts/seed_grammar.py

幂等：
- grammar_topics 按 slug upsert（不删除已有用户状态）
- grammar_exercises 按 (topic_id, seq) upsert；多出来的旧题删除
- grammar_book_entries 重建每本书的 seq 顺序（保留 topic_id）
- 不碰 grammar_topic_state / 会话 / 日志 / 设置

种子 JSON 约定（见 docs/语法音标模块-设计.md §6）：
{
  "book": {"id":"ipa-uk","name":"国际音标 · 英式","kind":"phonetic",
           "level":"","description":"...","sort":1},
  "topics": [
    {"slug":"ipa-i-long","title":"/iː/","kind":"phonetic","category":"长元音",
     "level":"A1","summary":"...","symbol":"/iː/","section":"单元音",
     "content":{"blocks":[...]},
     "exercises":[{"type":"choice","prompt":"...","options":[...],
                   "answer":[1],"analysis":"...","audio_text":"see"}]},
    ...
  ]
}
教材书也可只引用已有 slug：
  {"book":{...},"topics":[{"slug":"present-simple","section":"Unit 1"}]}
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import db  # noqa: E402


def _seed_dir() -> Path:
    """Locate grammar seed JSON in both source checkouts and frozen bundles.

    PyInstaller puts data files under ``sys._MEIPASS``; the source layout keeps
    them next to this module. Checking the packaged resource directory first
    prevents a frozen build from silently reporting ``seed_dir_missing`` while
    development runs keep passing against the source tree.
    """
    candidates = []
    try:
        from app.core.config import RESOURCE_DIR

        candidates.append(RESOURCE_DIR / "scripts" / "grammar_seed")
    except Exception:
        pass
    candidates.append(Path(__file__).resolve().parent / "grammar_seed")
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return candidates[-1]


SEED_DIR = _seed_dir()


def _load_files(seed_dir: Path) -> list[dict]:
    files = []
    for p in sorted(seed_dir.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except Exception as e:
            raise RuntimeError(f"读取失败 {p.name}: {e}")
        if not isinstance(data, dict):
            raise RuntimeError(f"格式不对（应为 JSON 对象）: {p.name}")
        files.append({"path": p, "data": data})
    return files


def _collect_topics(files: list[dict]) -> dict[str, dict]:
    """把各文件里定义了内容的主题收进 topics_by_slug；只引用 slug 的条目跳过。"""
    topics: dict[str, dict] = {}
    for item in files:
        data = item["data"]
        entries = data.get("topics") or data.get("entries") or []
        for t in entries:
            if not isinstance(t, dict):
                continue
            slug = str(t.get("slug") or "").strip()
            if not slug:
                continue
            has_body = bool(t.get("content")) or bool(t.get("exercises"))
            if not has_body:
                continue
            prev = topics.get(slug)
            if prev is None:
                topics[slug] = dict(t)
            else:
                # 同一 slug 多处定义：把缺的字段补齐，内容/题目以先出现的为准
                for k, v in t.items():
                    if k not in prev or prev[k] in (None, "", [], {}):
                        prev[k] = v
    return topics


def _upsert_topic(con, t: dict) -> int:
    slug = str(t["slug"]).strip()
    kind = str(t.get("kind") or ("phonetic" if str(t.get("symbol") or "").strip() else "grammar"))
    content = t.get("content") or {"blocks": []}
    content_json = json.dumps(content, ensure_ascii=False)
    con.execute(
        """INSERT INTO grammar_topics
             (slug, kind, title, category, level, summary, symbol, content_json)
           VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(slug) DO UPDATE SET
             kind=excluded.kind, title=excluded.title, category=excluded.category,
             level=excluded.level, summary=excluded.summary,
             symbol=excluded.symbol, content_json=excluded.content_json""",
        (
            slug,
            kind,
            str(t.get("title") or slug),
            str(t.get("category") or ""),
            str(t.get("level") or ""),
            str(t.get("summary") or ""),
            str(t.get("symbol") or ""),
            content_json,
        ),
    )
    row = con.execute("SELECT id FROM grammar_topics WHERE slug=?", (slug,)).fetchone()
    return int(row["id"])

def _normalize_exercise(t, ex: dict) -> dict:
    etype = str(ex.get("type") or "choice").strip()
    options = ex.get("options") or []
    if not isinstance(options, list):
        options = []
    answer = ex.get("answer")
    if answer is None:
        answer = ex.get("answers")
    if answer is None:
        answer = []
    return {
        "type": etype,
        "prompt": str(ex.get("prompt") or ""),
        "options": options,
        "answer": answer,
        "analysis": str(ex.get("analysis") or ex.get("analysis_text") or ""),
        "audio_text": str(ex.get("audio_text") or ex.get("audio") or ""),
    }


def _upsert_exercises(con, topic_id: int, t: dict) -> int:
    exercises = t.get("exercises") or []
    n = 0
    for i, raw in enumerate(exercises, start=1):
        if not isinstance(raw, dict):
            continue
        ex = _normalize_exercise(t, raw)
        con.execute(
            """INSERT INTO grammar_exercises
                 (topic_id, seq, type, prompt, options_json, answer_json, analysis, audio_text)
               VALUES (?,?,?,?,?,?,?,?)
               ON CONFLICT(topic_id, seq) DO UPDATE SET
                 type=excluded.type, prompt=excluded.prompt,
                 options_json=excluded.options_json,
                 answer_json=excluded.answer_json,
                 analysis=excluded.analysis,
                 audio_text=excluded.audio_text""",
            (
                topic_id, i, ex["type"], ex["prompt"],
                json.dumps(ex["options"], ensure_ascii=False),
                json.dumps(ex["answer"], ensure_ascii=False),
                ex["analysis"], ex["audio_text"],
            ),
        )
        n += 1
    con.execute("DELETE FROM grammar_exercises WHERE topic_id=? AND seq > ?", (topic_id, n))
    return n


def _upsert_book(con, meta: dict) -> dict:
    bid = str(meta.get("id") or meta.get("book_id") or "").strip()
    if not bid:
        raise RuntimeError(f"书缺少 id：{meta}")
    name = str(meta.get("name") or meta.get("title") or bid)
    kind = str(meta.get("kind") or "stage")
    level = str(meta.get("level") or "")
    description = str(meta.get("description") or meta.get("desc") or "")
    sort = int(meta.get("sort") or 0)
    con.execute(
        """INSERT INTO grammar_books (id, name, kind, level, description, sort)
           VALUES (?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, kind=excluded.kind, level=excluded.level,
             description=excluded.description, sort=excluded.sort""",
        (bid, name, kind, level, description, sort),
    )
    return {"id": bid, "name": name, "kind": kind}


def _write_entries(con, book_id: str, entries: list[dict], topics_by_slug: dict[str, dict]) -> int:
    con.execute("DELETE FROM grammar_book_entries WHERE book_id=?", (book_id,))
    for i, raw in enumerate(entries, start=1):
        if isinstance(raw, str):
            slug = raw.strip()
            section = ""
        elif isinstance(raw, dict):
            slug = str(raw.get("slug") or raw.get("topic_slug") or "").strip()
            tdef = topics_by_slug.get(slug)
            section = str(raw.get("section") or (tdef or {}).get("section") or "")
        else:
            continue
        if not slug:
            continue
        tdef = topics_by_slug.get(slug)
        if tdef is None:
            row = con.execute("SELECT id FROM grammar_topics WHERE slug=?", (slug,)).fetchone()
            if row is None:
                raise RuntimeError(f"书 {book_id} 引用了不存在的知识点 slug: {slug}")
            topic_id = int(row["id"])
        else:
            topic_id = int(con.execute("SELECT id FROM grammar_topics WHERE slug=?", (slug,)).fetchone()["id"])
        con.execute(
            "INSERT INTO grammar_book_entries (book_id, topic_id, seq, section) VALUES (?,?,?,?)",
            (book_id, topic_id, i, section),
        )
    return len(entries)


def seed_fingerprint(seed_dir: Path = SEED_DIR) -> str:
    """内容指纹：任一种子文件新增或改动都会触发下一次幂等导入。"""
    h = hashlib.sha256()
    for p in sorted(Path(seed_dir).glob("*.json")):
        h.update(p.name.encode("utf-8"))
        h.update(b"\0")
        h.update(p.read_bytes())
        h.update(b"\0")
    return h.hexdigest()


def apply_seed(con, seed_dir: Path = SEED_DIR) -> tuple[list[dict], int, int]:
    """把种子写入已迁移的数据库连接（不提交、不关闭连接）。"""
    if not seed_dir.exists():
        raise RuntimeError(f"种子目录不存在：{seed_dir}")
    files = _load_files(seed_dir)
    if not files:
        raise RuntimeError(f"种子目录为空：{seed_dir}")

    topics = _collect_topics(files)
    if not topics:
        raise RuntimeError("没有找到带 content/exercises 的知识点，检查种子 JSON")

    # 1. 写所有知识点主题
    ex_total = 0
    for slug, t in topics.items():
        tid = _upsert_topic(con, t)
        ex_total += _upsert_exercises(con, tid, t)

    # 2. 写书的 entries（按文件顺序）
    book_rows = []
    for item in files:
        data = item["data"]
        meta = data.get("book")
        if not isinstance(meta, dict):
            meta = {
                "id": data.get("book_id") or item["path"].stem,
                "name": data.get("name") or item["path"].stem,
                "kind": data.get("kind") or "stage",
                "level": data.get("level") or "",
                "description": data.get("description") or "",
                "sort": data.get("sort") or 0,
            }
        book = _upsert_book(con, meta)
        entries = data.get("topics") or data.get("entries") or []
        count = _write_entries(con, book["id"], entries, topics)
        book_rows.append({"id": book["id"], "name": book["name"], "count": count})

    # 3. 只清理种子里已不存在的旧 stage 书；保留数据库里独立维护的
    #    音标 / 教材 / 旧版练习书，避免整库重灌时误删它们及历史外键引用。
    seed_book_ids = [b["id"] for b in book_rows]
    if seed_book_ids:
        marks = ",".join("?" for _ in seed_book_ids)
        con.execute(
            f"DELETE FROM grammar_books WHERE kind='stage' AND id NOT IN ({marks})",
            tuple(seed_book_ids),
        )
    return book_rows, len(topics), ex_total


def ensure_seed(seed_dir: Path = SEED_DIR) -> dict:
    """启动时保证语法种子与当前发行版一致；已有用户进度表完全不动。"""
    seed_dir = Path(seed_dir)
    if not seed_dir.exists():
        return {"seeded": False, "reason": "seed_dir_missing"}
    fp = seed_fingerprint(seed_dir)
    con = db.connect()
    try:
        db.migrate(con)
        con.execute(
            "CREATE TABLE IF NOT EXISTS grammar_seed_meta ("
            "key TEXT PRIMARY KEY, value TEXT NOT NULL)"
        )
        row = con.execute(
            "SELECT value FROM grammar_seed_meta WHERE key='fingerprint'"
        ).fetchone()
        if row and row[0] == fp:
            return {"seeded": False, "fingerprint": fp}
        book_rows, topic_count, ex_total = apply_seed(con, seed_dir)
        con.execute(
            "INSERT INTO grammar_seed_meta(key, value) VALUES('fingerprint', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (fp,),
        )
        con.commit()
        return {
            "seeded": True,
            "fingerprint": fp,
            "topics": topic_count,
            "exercises": ex_total,
            "books": len(book_rows),
        }
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def main() -> None:
    try:
        con = db.connect()
        db.migrate(con)
        fp = seed_fingerprint(SEED_DIR)
        book_rows, topic_count, ex_total = apply_seed(con, SEED_DIR)
        con.execute(
            "CREATE TABLE IF NOT EXISTS grammar_seed_meta ("
            "key TEXT PRIMARY KEY, value TEXT NOT NULL)"
        )
        con.execute(
            "INSERT INTO grammar_seed_meta(key, value) VALUES('fingerprint', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (fp,),
        )
        con.commit()
    except RuntimeError as e:
        raise SystemExit(str(e))
    print(f"语法种子导入完成：{topic_count} 个知识点，{ex_total} 道题")
    for b in book_rows:
        print(f"  {b['id']}: {b['name']} → {b['count']} 条目录")
    con.close()

if __name__ == "__main__":
    main()
