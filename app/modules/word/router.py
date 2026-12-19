# -*- coding: utf-8 -*-
"""单词模块 HTTP 路由层：只做参数接收、调用 service、异常映射。"""
from __future__ import annotations

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.modules.word import service as word_service
from app.modules.word.schemas import (
    ActiveSessionOut,
    AnswerIn,
    AnswerOut,
    AudioDevicesOut,
    BookWordsOut,
    BootstrapOut,
    FreeGroupsOut,
    MarkIn,
    MarkOut,
    PoolOut,
    RandomPlanOut,
    RecentOut,
    ResetOut,
    ReviewPlanOut,
    ReviewTotalIn,
    SessionAnswerIn,
    SessionAnswerOut,
    SessionCreate,
    SessionFinishOut,
    SessionOut,
    SettingsOut,
    SettingsUpdate,
    SpeakRequest,
    SpeakResponse,
    StateResponse,
    StatsOut,
    TodayOut,
    ViewIn,
    WordLookupOut,
)

router = APIRouter(prefix="/api/word-module", tags=["word-module"])


def _http(err: Exception) -> HTTPException:
    if isinstance(err, LookupError):
        return HTTPException(404, detail=str(err))
    return HTTPException(400, detail=str(err))


# ---------------------------------------------------------------------------
# 词库与状态快照
# ---------------------------------------------------------------------------

@router.get("/bootstrap", response_model=BootstrapOut)
def bootstrap(con=Depends(get_db)):
    try:
        return word_service.bootstrap_data(con, DEFAULT_USER)
    except LookupError as e:
        raise _http(e)


@router.get("/books/{book_id}/words", response_model=BookWordsOut)
def book_words(book_id: str, con=Depends(get_db)):
    try:
        return word_service.get_book_words(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.get("/lookup", response_model=WordLookupOut)
def lookup_word(word: str = Query(..., min_length=1, max_length=64),
                con=Depends(get_db)):
    try:
        return word_service.lookup_word(con, word)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.get("/state", response_model=StateResponse)
def get_state(con=Depends(get_db)):
    return word_service.load_state(con, DEFAULT_USER)


@router.put("/state")
def put_state(payload: dict = Body(...), con=Depends(get_db)):
    try:
        return word_service.save_state(con, DEFAULT_USER, payload)
    except ValueError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 设置
# ---------------------------------------------------------------------------

@router.get("/settings", response_model=SettingsOut)
def get_settings(book_id: str = Query(...), con=Depends(get_db)):
    try:
        return word_service.load_settings(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.put("/settings", response_model=SettingsOut)
def put_settings(payload: SettingsUpdate, con=Depends(get_db)):
    try:
        data = payload.model_dump(exclude_unset=True, exclude={"book_id"})
        return word_service.save_settings(con, DEFAULT_USER, payload.book_id, data)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 今日学习
# ---------------------------------------------------------------------------

@router.get("/books/{book_id}/today", response_model=TodayOut)
def today(book_id: str, con=Depends(get_db)):
    try:
        return word_service.get_today(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.post("/books/{book_id}/today/tear", response_model=TodayOut)
def today_tear(book_id: str, con=Depends(get_db)):
    try:
        return word_service.tear_today(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.post("/books/{book_id}/today/view", response_model=TodayOut)
def today_view(book_id: str, payload: ViewIn, con=Depends(get_db)):
    try:
        return word_service.view_today_word(con, DEFAULT_USER, book_id, payload.word)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.post("/books/{book_id}/today/finish-study", response_model=TodayOut)
def today_finish_study(book_id: str, con=Depends(get_db)):
    try:
        return word_service.finish_study_today(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.post("/books/{book_id}/words/{word}/mark", response_model=MarkOut)
def mark_word(book_id: str, word: str, payload: MarkIn, con=Depends(get_db)):
    try:
        return word_service.mark_word(con, DEFAULT_USER, book_id, word, payload.learned)
    except LookupError as e:
        raise _http(e)


@router.post("/books/{book_id}/answers", response_model=AnswerOut)
def submit_answer(book_id: str, payload: AnswerIn, con=Depends(get_db)):
    try:
        return word_service.submit_answer(con, DEFAULT_USER, book_id, payload)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 复习域
# ---------------------------------------------------------------------------

@router.get("/books/{book_id}/review/plan", response_model=ReviewPlanOut)
def review_plan(book_id: str, con=Depends(get_db)):
    try:
        return word_service.review_plan(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.put("/books/{book_id}/review/total", response_model=SettingsOut)
def review_total(book_id: str, payload: ReviewTotalIn, con=Depends(get_db)):
    try:
        return word_service.set_review_total(
            con, DEFAULT_USER, book_id, payload.review_total)
    except LookupError as e:
        raise _http(e)


@router.get("/books/{book_id}/recent", response_model=RecentOut)
def recent(book_id: str, days: int = Query(7, ge=1, le=30), con=Depends(get_db)):
    try:
        return word_service.recent_words(con, DEFAULT_USER, book_id, days)
    except LookupError as e:
        raise _http(e)


@router.get("/books/{book_id}/random/plan", response_model=RandomPlanOut)
def random_plan(book_id: str, con=Depends(get_db)):
    try:
        return word_service.random_plan(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.post("/books/{book_id}/random/shuffle", response_model=RandomPlanOut)
def random_shuffle(book_id: str, con=Depends(get_db)):
    try:
        return word_service.random_plan(con, DEFAULT_USER, book_id, force_shuffle=True)
    except LookupError as e:
        raise _http(e)


@router.get("/books/{book_id}/free/groups", response_model=FreeGroupsOut)
def free_groups(book_id: str, group_size: int = Query(20, ge=5, le=100),
                con=Depends(get_db)):
    try:
        return word_service.free_groups(con, book_id, group_size)
    except LookupError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 练习会话
# ---------------------------------------------------------------------------

@router.post("/sessions", response_model=SessionOut)
def create_session(payload: SessionCreate, con=Depends(get_db)):
    try:
        return word_service.create_session(con, DEFAULT_USER, payload)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.get("/sessions/active", response_model=ActiveSessionOut)
def active_session(book_id: str = Query(...), con=Depends(get_db)):
    try:
        return word_service.get_active_session(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.get("/sessions/{session_id}", response_model=SessionOut)
def get_session(session_id: str, con=Depends(get_db)):
    try:
        return word_service.get_session(con, DEFAULT_USER, session_id)
    except LookupError as e:
        raise _http(e)


@router.post("/sessions/{session_id}/answers", response_model=SessionAnswerOut)
def session_answer(session_id: str, payload: SessionAnswerIn, con=Depends(get_db)):
    try:
        return word_service.session_submit_answer(
            con, DEFAULT_USER, session_id, payload)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.post("/sessions/{session_id}/finish", response_model=SessionFinishOut)
def session_finish(session_id: str, con=Depends(get_db)):
    try:
        return word_service.finish_session(con, DEFAULT_USER, session_id)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 统计 / 学会池 / 重置
# ---------------------------------------------------------------------------

@router.get("/books/{book_id}/stats", response_model=StatsOut)
def stats(book_id: str, con=Depends(get_db)):
    try:
        return word_service.stats(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


@router.get("/books/{book_id}/pool", response_model=PoolOut)
def pool(
    book_id: str,
    filter_name: str = Query("all", alias="filter"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    con=Depends(get_db),
):
    try:
        return word_service.pool(
            con, DEFAULT_USER, book_id, filter_name, limit, offset)
    except LookupError as e:
        raise _http(e)
    except ValueError as e:
        raise _http(e)


@router.post("/books/{book_id}/reset", response_model=ResetOut)
def reset_book(book_id: str, con=Depends(get_db)):
    try:
        return word_service.reset_book(con, DEFAULT_USER, book_id)
    except LookupError as e:
        raise _http(e)


# ---------------------------------------------------------------------------
# 音频
# ---------------------------------------------------------------------------

@router.get("/audio-devices", response_model=AudioDevicesOut)
def audio_devices():
    return word_service.get_audio_devices()


@router.post("/speak", response_model=SpeakResponse)
def speak(payload: SpeakRequest):
    return word_service.speak_text(payload)
