# -*- coding: utf-8 -*-
"""数据库连接与迁移执行器。

- 项目库：data/deepspace.db（运行时数据，gitignore）
- 词典库：data/ecdict/stardict.db（只读内置资源，gitignore）

根目录的 db.py 只是兼容旧脚本的转发入口，真正实现在这里。
"""
from __future__ import annotations

import sqlite3
from collections.abc import Iterator

from app.core.config import BASE_DIR, DB_PATH, ECDICT_DB, MIGRATIONS_DIR


def connect() -> sqlite3.Connection:
    """打开项目库（不存在时自动创建目录与文件）。

    check_same_thread=False：FastAPI 的同步依赖与同步端点可能落在不同
    工作线程里执行，每个请求仍各自打开/关闭连接，不会跨请求共享。
    """
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode = WAL")
    con.execute("PRAGMA foreign_keys = ON")
    return con


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI 依赖：每个请求打开一个连接，请求结束自动关闭。"""
    con = connect()
    try:
        yield con
    finally:
        con.close()


def connect_ecdict() -> sqlite3.Connection:
    """以只读方式打开 ECDICT 词典库。"""
    if not ECDICT_DB.exists():
        raise FileNotFoundError(f"找不到词典库：{ECDICT_DB}")
    con = sqlite3.connect(f"file:{ECDICT_DB.as_posix()}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    return con


def current_version(con: sqlite3.Connection) -> int:
    return con.execute("PRAGMA user_version").fetchone()[0]


def migrate(con: sqlite3.Connection | None = None) -> int:
    """按文件名顺序执行未应用的迁移，返回最新版本号。"""
    own = con is None
    con = con or connect()
    try:
        applied = current_version(con)
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            version = int(path.name.split("_", 1)[0])
            if version <= applied:
                continue
            con.executescript(path.read_text(encoding="utf-8"))
            con.execute(f"PRAGMA user_version = {version}")
            con.commit()
            print(f"[migrate] {path.name} -> user_version={version}")
            applied = version
        return applied
    finally:
        if own:
            con.close()


def run_cli() -> None:
    """python db.py 的调试输出：数据库路径、版本号与表名。"""
    con = connect()
    try:
        version = migrate(con)
        tables = [
            r[0]
            for r in con.execute(
                "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
            )
        ]
        print(f"数据库：{DB_PATH}")
        print(f"版本：{version}")
        print(f"表：{tables}")
    finally:
        con.close()


__all__ = [
    "BASE_DIR",
    "DB_PATH",
    "ECDICT_DB",
    "MIGRATIONS_DIR",
    "connect",
    "connect_ecdict",
    "current_version",
    "get_db",
    "migrate",
    "run_cli",
]
