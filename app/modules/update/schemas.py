# -*- coding: utf-8 -*-
"""更新检测接口响应模型。"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class UpdateInfoOut(BaseModel):
    current_version: str
    channel: str
    feed_configured: bool = False
    feed_host: str = ""
    status: str = "unconfigured"
    message: str = ""
    official_signing_configured: bool = False


class UpdateAssetOut(BaseModel):
    platform: str = ""
    kind: str = "installer"
    name: str = ""
    url: str = ""
    sha256: str = ""
    size: int = 0


class UpdateCheckOut(BaseModel):
    status: str
    current_version: str
    channel: str = "stable"
    latest_version: str | None = None
    update_available: bool = False
    update_required: bool = False
    published_at: str | None = None
    release_notes: str = ""
    release_url: str = ""
    minimum_supported_version: str | None = None
    assets: list[UpdateAssetOut] = Field(default_factory=list)
    checked_at: str = ""
    message: str = ""
    feed_host: str = ""
    warnings: list[str] = Field(default_factory=list)
