# -*- coding: utf-8 -*-
"""把 scripts/phrase_seed/en.json 增量合入各英语词书。

启动时由 main.py 调用 ensure_seed()，也可手动运行：
    .venv\\Scripts\\python.exe scripts\\seed_phrases.py

安全口径：
- 只新增缺失的 words / wordbook_entries，已有映射的 seq 与学习状态一律不动；
- 所有缺词追加到每本书现有最大 seq 之后，不重排原有词条；
- 原独立的 phrases 书停止展示（只删它的书面行与目录映射），不删 words、
  word_extras 或 word_state，避免破坏性清理用户数据；
- 种子指纹未变化时不写库。
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import db  # noqa: E402

LEGACY_PHRASE_BOOK_ID = "phrases"
META_TABLE = "phrase_seed_meta"


def _seed_dir() -> Path:
    candidates = []
    try:
        from app.core.config import RESOURCE_DIR

        candidates.append(RESOURCE_DIR / "scripts" / "phrase_seed")
    except Exception:
        pass
    candidates.append(Path(__file__).resolve().parent / "phrase_seed")
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return candidates[-1]


SEED_DIR = _seed_dir()
SEED_FILE = SEED_DIR / "en.json"


def fingerprint(seed_file: Path = SEED_FILE) -> str:
    return hashlib.sha256(Path(seed_file).read_bytes()).hexdigest()


def load_seed(seed_file: Path = SEED_FILE) -> dict:
    data = json.loads(Path(seed_file).read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("entries"), list):
        raise RuntimeError(f"短语种子格式错误: {seed_file}")
    return data


def apply_seed(con, seed: dict) -> dict:
    """在一个调用方事务内合入种子；不 commit，不修改任何已有词条内容或进度。"""
    cur = con.cursor()
    stats: dict = {
        "new_words": 0, "new_entries": 0, "kept_entries": 0,
        "skipped_books": set(), "books": {}, "legacy_phrase_book_retired": False,
    }
    book_ids = {
        row["id"] for row in cur.execute("SELECT id FROM wordbooks")
    }
    existing = {r["word"].casefold(): r["id"] for r in cur.execute("SELECT id, word FROM words")}
    seq_by_book: dict[str, dict[int, int]] = {}

    for bid in book_ids:
        rows = cur.execute(
            "SELECT word_id, seq FROM wordbook_entries WHERE book_id=?", (bid,)
        ).fetchall()
        seq_by_book[bid] = {row["word_id"]: row["seq"] for row in rows}

    for item in seed["entries"]:
        word = str(item.get("w") or "").strip()
        meaning = str(item.get("m") or "").strip()
        if not word or not meaning:
            raise RuntimeError("短语种子条目缺少词形或释义")
        targets = [bid for bid in item.get("books", []) if bid in book_ids and bid != LEGACY_PHRASE_BOOK_ID]
        if not targets:
            for bid in item.get("books", []):
                stats["skipped_books"].add(bid)
            continue
        key = word.casefold()
        wid = existing.get(key)
        if wid is None:
            origin = str(item.get("origin") or "phrasebook")
            level = item.get("lv")
            level_source = "editorial" if origin == "DeepSpace editorial" else "2ndLA/ECDICT"
            cur.execute(
                """INSERT INTO words(word, phonetic, pos, translation, level, level_source,
                                      status, source, collins, bnc, frq)
                   VALUES(?, ?, 'phrase', ?, ?, ?, 'new', ?, 0, 0, 0)""",
                (word, str(item.get("uk") or ""), meaning, level, level_source, origin),
            )
            wid = cur.lastrowid
            existing[key] = wid
            stats["new_words"] += 1
        for bid in targets:
            row_map = seq_by_book[bid]
            if wid in row_map:
                continue
            next_seq = max(row_map.values(), default=0) + 1
            cur.execute(
                "INSERT INTO wordbook_entries(book_id, word_id, seq) VALUES(?,?,?)",
                (bid, wid, next_seq),
            )
            row_map[wid] = next_seq
            stats["new_entries"] += 1
            bstat = stats["books"].setdefault(bid, {"added": 0, "kept": 0})
            bstat["added"] += 1

    # 先用实际目录重算每本书总数与保留数，避免新增词在多本书间重复计数造成误判。
    for bid in sorted(book_ids):
        if bid == LEGACY_PHRASE_BOOK_ID:
            continue
        rows = cur.execute(
            "SELECT word_id FROM wordbook_entries WHERE book_id=?", (bid,)
        ).fetchall()
        total = len(rows)
        cur.execute("UPDATE wordbooks SET length=? WHERE id=?", (total, bid))
        bstat = stats["books"].setdefault(bid, {"added": 0, "kept": 0})
        bstat["total"] = total
        bstat["kept"] = total - bstat["added"]
    stats["kept_entries"] = sum(b["kept"] for b in stats["books"].values())

    # 停用旧独立词组书：只清理它的目录映射和书面行；其他表原样保留。
    if LEGACY_PHRASE_BOOK_ID in book_ids:
        cur.execute("DELETE FROM wordbook_entries WHERE book_id=?", (LEGACY_PHRASE_BOOK_ID,))
        cur.execute("DELETE FROM wordbooks WHERE id=?", (LEGACY_PHRASE_BOOK_ID,))
        stats["legacy_phrase_book_retired"] = True
    stats["skipped_books"] = sorted(stats["skipped_books"])
    return stats


def ensure_seed(seed_file: Path = SEED_FILE) -> dict:
    """启动时按种子内容指纹增量同步；已有进度表不动。失败回滚并抛给调用方记录。"""
    seed_file = Path(seed_file)
    if not seed_file.is_file():
        return {"seeded": False, "reason": "phrase_seed_missing"}
    fp = fingerprint(seed_file)
    con = db.connect()
    try:
        db.migrate(con)
        con.execute(
            f"CREATE TABLE IF NOT EXISTS {META_TABLE} (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
        )
        row = con.execute(f"SELECT value FROM {META_TABLE} WHERE key='fingerprint'").fetchone()
        if row and row[0] == fp:
            return {"seeded": False, "fingerprint": fp}
        stats = apply_seed(con, load_seed(seed_file))
        con.execute(
            f"INSERT INTO {META_TABLE}(key, value) VALUES('fingerprint', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (fp,),
        )
        con.commit()
        return {"seeded": True, "fingerprint": fp, **stats}
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def main() -> None:
    result = ensure_seed()
    if result.get("reason"):
        raise SystemExit(f"短语种子未同步: {result['reason']}")
    if not result.get("seeded"):
        print("短语种子已是当前版本，无需写入。")
        return
    print(
        f"短语种子同步完成：新增词 {result['new_words']}，新增映射 {result['new_entries']}，"
        f"保留映射 {result['kept_entries']}，旧独立词组书停用={result['legacy_phrase_book_retired']}"
    )
    for bid, stat in sorted(result["books"].items()):
        if stat["added"]:
            print(f"  {bid}: +{stat['added']}，共 {stat['total']} 条")


if __name__ == "__main__":
    main()
