# -*- coding: utf-8 -*-
"""兼容旧脚本的数据库入口。

真正的实现在 app/core/database.py；这里的名字继续导出，
让 scripts/*.py 里的 `from db import connect` 无需改动即可工作。
"""
from app.core.database import (
    BASE_DIR,
    DB_PATH,
    ECDICT_DB,
    MIGRATIONS_DIR,
    connect,
    connect_ecdict,
    current_version,
    get_db,
    migrate,
    run_cli,
)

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


if __name__ == "__main__":
    run_cli()
