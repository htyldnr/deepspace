# -*- coding: utf-8 -*-
"""跨模块共用的通用工具。"""
from __future__ import annotations

import json
from datetime import date, timedelta
from typing import Any


def today_local() -> str:
    """本机时区的自然日 YYYY-MM-DD（不要用 utcnow，凌晨会变成昨天）。"""
    return date.today().isoformat()


def day_shift(days: int) -> str:
    """相对今天的日期偏移（正数未来，负数过去）。"""
    return (date.today() + timedelta(days=days)).isoformat()


def clamp(value: int, low: int, high: int) -> int:
    """把整数夹在 [low, high]。"""
    return max(low, min(high, int(value)))


def json_loads(value: Any, default: Any = None) -> Any:
    """解析数据库里的 JSON 文本；空值或坏数据返回 default，不让接口 500。"""
    if not value:
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (ValueError, TypeError):
        return default
