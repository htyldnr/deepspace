# -*- coding: utf-8 -*-
"""学习档案 / 多语种目录 / 数据备份 HTTP 路由。"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.modules.learning import service
from app.modules.learning.schemas import (
    BackupFileIn,
    BackupRestoreIn,
    BackupResultOut,
    BackupRunIn,
    ProgressIn,
    ProfileOut,
    ProfileUpdateIn,
)

router = APIRouter(prefix="/api/learning", tags=["learning"])


@router.get("/catalog")
def catalog():
    return service.catalog_payload()


@router.get("/profile", response_model=ProfileOut)
def profile():
    return service.get_profile()


@router.put("/profile", response_model=ProfileOut)
def update_profile(body: ProfileUpdateIn):
    try:
        patch = body.model_dump(exclude_unset=True)
        # None 表示未修改；但对 onboarding_done=False / enabled=False 要保留
        patch = {k: v for k, v in patch.items() if v is not None}
        return service.update_profile(patch)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/backup/run", response_model=BackupResultOut)
def run_backup(body: BackupRunIn | None = None):
    try:
        directory = body.directory if body else None
        return service.run_backup(directory=directory, trigger="manual")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/backup/inventory")
def backup_inventory(directory: str | None = None):
    try:
        return service.list_backups(directory=directory)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/backup/verify")
def verify_backup(body: BackupFileIn):
    try:
        return service.verify_backup(body.file, body.directory)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/backup/restore")
def restore_backup(body: BackupRestoreIn):
    try:
        return service.restore_backup(body.file, body.directory, confirm=body.confirm)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"恢复写入失败：{exc}") from exc


@router.get("/progress/{language}")
def get_progress(language: str):
    try:
        return service.get_progress(language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.put("/progress/{language}")
def save_progress(language: str, body: ProgressIn):
    try:
        return service.save_progress(language, body.progress)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
