# -*- coding: utf-8 -*-
"""统一 AI 工作台 HTTP 路由：/api/ai/workbench/*。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.infra.llm import LLMError
from app.modules.ai import workbench_service as svc
from app.modules.ai.workbench_schemas import WbCourseIn, WbMessageIn, WbProfileIn, WbSessionCreateIn

router = APIRouter(prefix="/api/ai/workbench", tags=["ai-workbench"])


def _http(err: Exception) -> HTTPException:
    if isinstance(err, LookupError):
        return HTTPException(404, detail=str(err))
    if isinstance(err, LLMError):
        # 把错误类别带回前端，便于区分未配置、Key 无效、格式不合格等真实原因。
        return HTTPException(
            int(getattr(err, "status_code", 502) or 502),
            detail={"code": getattr(err, "code", "upstream_error"), "message": str(err)},
        )
    return HTTPException(400, detail=str(err))


@router.get("/status")
def status():
    try:
        info = svc.status()
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)
    channel = str(info.get("channel") or "")
    # 不把开发测试通道包装成“用户已接入”。前端只显示中性配置状态。
    return {
        "ready": bool(info.get("ready")),
        "configured": channel == "user",
        "channel": channel,
        "model": info.get("model") if channel == "user" else "",
        "provider": info.get("provider") if channel == "user" else "",
        "error": str(info.get("error") or ""),
        "code": str(info.get("code") or ""),
        "release": bool(info.get("release")),
    }


@router.get("/sessions")
def sessions(
    lang: str = Query("en"),
    limit: int = Query(60, ge=1, le=100),
    con=Depends(get_db),
):
    try:
        return svc.list_sessions(con, DEFAULT_USER, lang, limit)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/sessions")
def create_session(payload: WbSessionCreateIn, con=Depends(get_db)):
    try:
        return svc.create_session(con, DEFAULT_USER, payload.lang, payload.course_id)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/sessions/{session_id}")
def get_session(session_id: str, con=Depends(get_db)):
    try:
        return svc.get_session(con, session_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, con=Depends(get_db)):
    try:
        return svc.delete_session(con, session_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/sessions/{session_id}/course")
def update_session_course(session_id: str, payload: WbCourseIn, con=Depends(get_db)):
    try:
        return svc.update_session_course(con, session_id, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/sessions/{session_id}/messages")
def send_message(session_id: str, payload: WbMessageIn, con=Depends(get_db)):
    try:
        return svc.send_message(con, session_id, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/artifacts")
def artifacts(
    lang: str = Query("en"),
    kind: str = Query(""),
    limit: int = Query(100, ge=1, le=300),
    con=Depends(get_db),
):
    try:
        return svc.list_artifacts(con, DEFAULT_USER, lang, kind, limit)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/artifacts/{artifact_id}")
def artifact(artifact_id: str, con=Depends(get_db)):
    try:
        return svc.get_artifact(con, artifact_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.delete("/artifacts/{artifact_id}")
def delete_artifact(artifact_id: str, con=Depends(get_db)):
    try:
        return svc.delete_artifact(con, artifact_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/profile")
def profile(
    lang: str = Query("en"),
    course_id: str = Query(""),
    con=Depends(get_db),
):
    try:
        return svc.get_profile(con, DEFAULT_USER, lang, course_id)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/profile")
def save_profile(payload: WbProfileIn, con=Depends(get_db)):
    try:
        return svc.save_profile_facts(con, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)
