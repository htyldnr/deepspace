# -*- coding: utf-8 -*-
"""数据库连接与迁移执行器。

- 项目库：data/deepspace.db（运行时数据，gitignore）
- 词典库：data/ecdict/stardict.db（只读内置资源，gitignore）

根目录的 db.py 只是兼容旧脚本的转发入口，真正实现在这里。
"""
from __future__ import annotations

import re
import sqlite3
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path

from app.core.config import BASE_DIR, DB_PATH, ECDICT_DB, MIGRATIONS_DIR
from app.core.logsetup import get_logger

log = get_logger(__name__)

# 迁移前快照的保留份数（只有版本升级才会产生一份，5 份足够回溯）
_MIGRATION_BACKUP_KEEP = 5

# 迁移脚本自带的事务语句：命中时不再外套 BEGIN，避免嵌套冲突
_TX_RE = re.compile(
    r"^\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b",
    re.IGNORECASE | re.MULTILINE,
)


class MigrationError(RuntimeError):
    """迁移失败：携带文件名、目标版本、回滚结果与快照位置。"""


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


def _migration_backup_dir() -> Path:
    """迁移快照目录：随数据目录走，便携版拷贝 data/ 时一并带走。"""
    return DB_PATH.parent / "backups" / "migration"


def _prune_backups(directory: Path) -> None:
    """只保留最近 N 份快照；清理失败只告警，不影响迁移本身。"""
    try:
        backups = sorted(
            directory.glob("pre-migration-v*.db"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
    except OSError as exc:
        log.warning("列举迁移快照失败：%s", exc)
        return
    for stale in backups[_MIGRATION_BACKUP_KEEP:]:
        try:
            stale.unlink()
        except OSError as exc:
            log.warning("删除过期迁移快照失败 %s：%s", stale, exc)


def _snapshot_before_migration(applied: int) -> Path | None:
    """执行未应用迁移前做一次一致性快照，返回快照路径。

    用 SQLite Backup API 而非文件复制，保证 WAL 模式下快照自洽。
    快照只是额外保险：失败仅告警并继续，原子性由迁移事务本身保证。
    """
    directory = _migration_backup_dir()
    try:
        directory.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        target = directory / f"pre-migration-v{applied}-{stamp}.db"
        src = connect()
        dst = sqlite3.connect(target)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        _prune_backups(directory)
        log.info("迁移前快照：%s", target)
        return target
    except Exception as exc:  # 快照是保险，绝不能让启动失败
        log.warning("迁移前快照失败（继续执行迁移）：%s", exc)
        return None


def _apply_migration(
    con: sqlite3.Connection,
    path: Path,
    version: int,
    snapshot: Path | None,
) -> None:
    """执行单个迁移文件。

    脚本自带事务语句时按原样执行（保持旧行为）；否则把 DDL 与
    ``PRAGMA user_version`` 包进同一个事务：要么整个文件生效且版本前进，
    要么整体回滚停留在旧版本，不再留下"已提交一半"的结构。
    """
    sql = path.read_text(encoding="utf-8")
    has_own_tx = bool(_TX_RE.search(sql))
    body = sql if has_own_tx else f"BEGIN;\n{sql}\nPRAGMA user_version = {version};\nCOMMIT;"

    try:
        con.executescript(body)
        if has_own_tx:
            # 自带事务的脚本不含版本推进，这里单独补上（保持原实现语义）
            con.execute(f"PRAGMA user_version = {version}")
            con.commit()
    except Exception as exc:
        try:
            con.rollback()
        except sqlite3.Error:
            pass
        try:
            left_at = current_version(con)
        except sqlite3.Error:
            left_at = -1
        hint = f"，可从快照恢复：{snapshot}" if snapshot else ""
        raise MigrationError(
            f"迁移 {path.name}（目标 user_version={version}）失败，已回滚，"
            f"数据库停留 user_version={left_at}{hint}：{exc}"
        ) from exc
    log.info("[migrate] %s -> user_version=%d", path.name, version)


def migrate(con: sqlite3.Connection | None = None) -> int:
    """按编号顺序执行未应用的迁移，返回最新版本号。

    相比原实现的三点加固（正常路径的返回值与迁移结果不变）：

    1. 只在确有未应用迁移时先做一次一致性快照，失败可回溯；
    2. 单个迁移包进事务，失败整体回滚，不再留下已提交片段；
    3. 编号按数值排序，编号到四位（1000 与 999）不会乱序。
    """
    own = con is None
    con = con or connect()
    try:
        applied = current_version(con)
        pending: list[tuple[int, Path]] = []
        for path in MIGRATIONS_DIR.glob("*.sql"):
            version = int(path.name.split("_", 1)[0])
            if version > applied:
                pending.append((version, path))
        if not pending:
            return applied

        pending.sort(key=lambda item: item[0])
        snapshot = _snapshot_before_migration(applied)
        start_version = applied
        for version, path in pending:
            _apply_migration(con, path, version, snapshot)
            applied = version
        log.info(
            "[migrate] 完成：%d 个迁移（user_version %d -> %d）",
            len(pending),
            start_version,
            applied,
        )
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
    "MigrationError",
    "connect",
    "connect_ecdict",
    "current_version",
    "get_db",
    "migrate",
    "run_cli",
]
