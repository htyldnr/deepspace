# -*- coding: utf-8 -*-
"""更新检测 HTTP 路由。"""
from __future__ import annotations

from fastapi import APIRouter, Response

from app.modules.update import service
from app.modules.update.schemas import UpdateCheckOut, UpdateInfoOut

router = APIRouter(prefix="/api/update", tags=["update"])


@router.get("/info", response_model=UpdateInfoOut)
def info(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return service.update_info()


@router.get("/check", response_model=UpdateCheckOut)
def check(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return service.check_update()
