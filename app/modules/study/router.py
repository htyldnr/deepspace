# -*- coding: utf-8 -*-
"""学习日历与学习进度 HTTP 路由：/api/study/*。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.modules.study import service as study_service
from app.modules.study.schemas import (
    ActivityIn,
    CalendarMonthOut,
    DayDetailOut,
    LearningContextOut,
    NoteIn,
    NoteSaveOut,
)

router = APIRouter(prefix="/api/study", tags=["study"])


@router.get("/calendar", response_model=CalendarMonthOut)
def calendar(
    year: int | None = Query(None),
    month: int | None = Query(None),
    language: str | None = Query(None, pattern="^(en|ja|de|fr|es|ko)$"),
    con=Depends(get_db),
):
    from datetime import date as _date
    today = _date.today()
    try:
        return study_service.calendar_month(
            con, DEFAULT_USER, year if year is not None else today.year,
            month if month is not None else today.month,
            language=language,
        )
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.get("/day", response_model=DayDetailOut)
def day(
    date: str = Query(...),
    language: str | None = Query(None, pattern="^(en|ja|de|fr|es|ko)$"),
    con=Depends(get_db),
):
    try:
        return study_service.day_detail(con, DEFAULT_USER, date, language=language)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.put("/note", response_model=NoteSaveOut)
def save_note(payload: NoteIn, con=Depends(get_db)):
    try:
        return study_service.save_note(con, DEFAULT_USER, payload.date, payload.content)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.get("/learning-context", response_model=LearningContextOut)
def learning_context(
    word_source: str = Query("learned"),
    con=Depends(get_db),
):
    return study_service.learning_context(con, DEFAULT_USER, word_source)


@router.post("/activity")
def record_activity(payload: ActivityIn, con=Depends(get_db)):
    try:
        return study_service.record_activity(con, DEFAULT_USER, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
