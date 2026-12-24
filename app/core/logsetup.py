# -*- coding: utf-8 -*-
"""统一日志配置。

约定（ADR #64）：
- 业务代码用 ``get_logger(__name__)``，不再用 ``print`` 输出运行期信息；
  ``print`` 只保留给面向命令行的直接输出（如 ``python db.py`` 的调试结果）。
- ``setup_logging()`` 幂等，可在导入期调用；控制台 INFO 及以上，
  同时按大小滚动写入 ``data/logs/deepspace.log``。
- 测试未调用 ``setup_logging`` 时，logging 走内置 lastResort 处理器
  （仅 WARNING 及以上进 stderr），不会污染测试的 stdout 断言。
"""
from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler

from app.core.config import DATA_DIR

# 日志落盘位置随数据目录走（便携版：拷贝 data/ 即带走日志）
LOG_DIR = DATA_DIR / "logs"
LOG_FILE = LOG_DIR / "deepspace.log"

_FORMAT = "%(asctime)s %(levelname)-7s [%(name)s] %(message)s"
_DATEFMT = "%Y-%m-%d %H:%M:%S"

# 单文件 5MB、保留 3 份，避免长期运行撑满数据目录
_MAX_BYTES = 5 * 1024 * 1024
_BACKUP_COUNT = 3

_configured = False


def setup_logging(level: int = logging.INFO) -> None:
    """配置根 logger：控制台 + 滚动文件。重复调用只生效一次。"""
    global _configured
    if _configured:
        return

    root = logging.getLogger()
    root.setLevel(level)
    formatter = logging.Formatter(_FORMAT, _DATEFMT)

    console = logging.StreamHandler()
    console.setFormatter(formatter)
    root.addHandler(console)

    try:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        file_handler = RotatingFileHandler(
            LOG_FILE,
            maxBytes=_MAX_BYTES,
            backupCount=_BACKUP_COUNT,
            encoding="utf-8",
        )
        file_handler.setFormatter(formatter)
        root.addHandler(file_handler)
    except OSError as exc:  # 日志文件不可用不应阻断应用启动
        root.warning("日志文件不可用，本次仅输出到控制台：%s", exc)

    _configured = True


def get_logger(name: str) -> logging.Logger:
    """取模块 logger（未 setup 时同样可用，走默认降级输出）。"""
    return logging.getLogger(name)


__all__ = ["LOG_DIR", "LOG_FILE", "get_logger", "setup_logging"]
