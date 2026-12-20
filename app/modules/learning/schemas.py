# -*- coding: utf-8 -*-
"""学习档案、首次引导与备份的请求/响应模型。"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class BackupState(BaseModel):
    enabled: bool = False
    directory: str = ""
    last_at: str | None = None
    last_file: str = ""
    last_size: int = 0


class ProfileOut(BaseModel):
    ui_language: str = ""
    learning_language: str = "en"
    course_id: str = ""
    course_by_lang: dict[str, str] = Field(default_factory=dict)
    goal: str = "daily"
    level: str = "starter"
    onboarding_done: bool = False
    backup: BackupState = Field(default_factory=BackupState)
    data_dir: str = ""
    created_at: str | None = None
    updated_at: str | None = None


class ProfileUpdateIn(BaseModel):
    ui_language: str | None = None
    learning_language: str | None = None
    course_id: str | None = None
    course_by_lang: dict[str, str] | None = None
    goal: str | None = None
    level: str | None = None
    onboarding_done: bool | None = None
    backup_enabled: bool | None = None
    backup_directory: str | None = None


class BackupRunIn(BaseModel):
    directory: str | None = None


class BackupFileIn(BaseModel):
    file: str
    directory: str | None = None


class BackupRestoreIn(BackupFileIn):
    confirm: bool = False


class BackupResultOut(BaseModel):
    ok: bool = True
    file: str = ""
    name: str = ""
    size: int = 0
    at: str = ""
    schema_version: int = Field(default=2, alias="schema")
    db_user_version: int | None = None
    warnings: list[str] = Field(default_factory=list)
    message: str = ""


class ProgressIn(BaseModel):
    progress: dict[str, Any] = Field(default_factory=dict)
