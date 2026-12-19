# -*- coding: utf-8 -*-
"""语法 · 音标模块 HTTP 路由层：只做参数接收、调用 service、异常映射。"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.modules.grammar import service as grammar_service
from app.modules.grammar.schemas import (
    AudioDevicesOut,
    BookTopicsOut,
    BootstrapOut,
    OkOut,
    ReviewPlanOut,
    SessionAnswerIn,
    SessionAnswerOut,
    SessionCreate,
    SessionOut,
    SessionSummaryOut,
    SettingsOut,
    SettingsUpdate,
    SpeakRequest,
    SpeakResponse,
    StatsOut,
    TodayOut,
    TodayViewIn,
    TopicDetailOut,
    TopicMarkIn,
    TopicStateOut,
    WrongOut,
)

router = APIRouter(prefix="/api/grammar-module", tags=["grammar-module"])


def _http(err: Exception) -> HTTPException:
    if isinstance(err, LookupError):
        return HTTPException(404, detail=str(err))
    return HTTPException(400, detail=str(err))


# ---------------------------------------------------------------------------
# 书架 / 目录 / 详情
# ---------------------------------------------------------------------------

@router.get("/bootstrap", response_model=BootstrapOut)
def bootstrap(con=Depends(get_db)):
    return grammar_service.bootstrap_data(con, DEFAULT_USER)


@router.get("/books/{book_id}/topics", response_model=BookTopicsOut)
def book_topics(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.get_book_topics(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.get("/topics/{topic_id}", response_model=TopicDetailOut)
def topic_detail(
    topic_id: int,
    book_id: str = Query(..., min_length=1),
    con=Depends(get_db),
):
    try:
        return grammar_service.get_topic_detail(con, DEFAULT_USER, book_id, topic_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 今日学习 / 标记学会
# ---------------------------------------------------------------------------

@router.get("/books/{book_id}/today", response_model=TodayOut)
def today(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.today_plan(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.post("/books/{book_id}/today/view", response_model=TopicStateOut)
def today_view(book_id: str, payload: TodayViewIn, con=Depends(get_db)):
    try:
        return grammar_service.mark_viewed(con, DEFAULT_USER, book_id, payload.topic_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.post("/books/{book_id}/topics/{topic_id}/mark", response_model=TopicStateOut)
def topic_mark(book_id: str, topic_id: int, payload: TopicMarkIn, con=Depends(get_db)):
    try:
        return grammar_service.mark_learned(
            con, DEFAULT_USER, book_id, topic_id, payload.learned
        )
    except (LookupError, ValueError) as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 设置 / 复习 / 错题 / 统计
# ---------------------------------------------------------------------------

@router.get("/books/{book_id}/settings", response_model=SettingsOut)
def get_settings(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.get_settings(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.put("/books/{book_id}/settings", response_model=SettingsOut)
def put_settings(book_id: str, payload: SettingsUpdate, con=Depends(get_db)):
    try:
        return grammar_service.save_settings(
            con, DEFAULT_USER, book_id, payload.per_day, payload.review_total
        )
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.get("/books/{book_id}/review/plan", response_model=ReviewPlanOut)
def review_plan(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.get_review_plan(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.get("/books/{book_id}/wrong", response_model=WrongOut)
def wrong_list(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.list_wrong(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.delete("/books/{book_id}/wrong/{topic_id}", response_model=OkOut)
def wrong_delete(book_id: str, topic_id: int, con=Depends(get_db)):
    try:
        return grammar_service.remove_wrong(con, DEFAULT_USER, book_id, topic_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.get("/books/{book_id}/stats", response_model=StatsOut)
def stats(book_id: str, con=Depends(get_db)):
    try:
        return grammar_service.get_stats(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

@router.post("/books/{book_id}/sessions", response_model=SessionOut)
def create_session(book_id: str, payload: SessionCreate, con=Depends(get_db)):
    try:
        return grammar_service.create_session(
            con, DEFAULT_USER, book_id, payload.kind, payload.topic_ids, payload.mode
        )
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.get("/sessions/active", response_model=Optional[SessionOut])
def active_session(book_id: str = Query(..., min_length=1), con=Depends(get_db)):
    try:
        return grammar_service.get_active_session(con, DEFAULT_USER, book_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.post("/sessions/{session_id}/answers", response_model=SessionAnswerOut)
def answer(session_id: str, payload: SessionAnswerIn, con=Depends(get_db)):
    try:
        return grammar_service.answer_session(
            con, DEFAULT_USER, session_id, payload.exercise_id,
            payload.answer, payload.duration_ms,
        )
    except (LookupError, ValueError) as e:
        raise _http(e)


@router.post("/sessions/{session_id}/finish", response_model=SessionSummaryOut)
def finish(session_id: str, con=Depends(get_db)):
    try:
        return grammar_service.finish_session(con, DEFAULT_USER, session_id)
    except (LookupError, ValueError) as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 发音
# ---------------------------------------------------------------------------

@router.get("/audio-devices", response_model=AudioDevicesOut)
def audio_devices():
    return grammar_service.get_audio_devices()


@router.post("/speak", response_model=SpeakResponse)
def speak(payload: SpeakRequest):
    try:
        return grammar_service.speak(payload.text, payload.lang, payload.device)
    except (LookupError, ValueError) as e:
        raise _http(e)
