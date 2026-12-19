# -*- coding: utf-8 -*-
"""通用 AI 对话 HTTP 路由：/api/aichat/*。"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.modules.aichat import service as aichat_service
from app.modules.aichat.schemas import (
    ChatConfigIn,
    ChatConfigOut,
    ChatConfigTestOut,
    ConversationBriefOut,
    ConversationCreateIn,
    ConversationListOut,
    ConversationOut,
    MessageIn,
    MessageOut,
    UploadIn,
    UploadOut,
)

router = APIRouter(prefix="/api/aichat", tags=["aichat"])


@router.get("/config", response_model=ChatConfigOut)
def get_config():
    return aichat_service.get_config()


@router.put("/config", response_model=ChatConfigOut)
def save_config(payload: ChatConfigIn):
    try:
        return aichat_service.save_config(payload)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.post("/config/test", response_model=ChatConfigTestOut)
def test_config(payload: ChatConfigIn | None = None):
    """测试连接：只探测，不保存配置，不返回完整 Key。"""
    return aichat_service.test_config(payload)


@router.get("/conversations", response_model=ConversationListOut)
def list_conversations():
    return aichat_service.list_conversations()


@router.post("/conversations", response_model=ConversationOut)
def create_conversation(payload: ConversationCreateIn):
    return aichat_service.create_conversation(payload.title)


@router.get("/conversations/{conv_id}", response_model=ConversationOut)
def get_conversation(conv_id: str):
    try:
        return aichat_service.get_conversation(conv_id)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc


@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: str):
    try:
        return aichat_service.delete_conversation(conv_id)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc


@router.post("/conversations/{conv_id}/messages", response_model=MessageOut)
def send_message(conv_id: str, payload: MessageIn):
    try:
        return aichat_service.send_message(
            conv_id,
            payload.content,
            attachments=payload.attachments,
            web_search=payload.web_search,
            word_source=payload.word_source,
            lang=payload.lang,
            context=payload.context,
            course_id=payload.course_id,
        )
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
    except aichat_service.AIChatError as exc:
        raise HTTPException(exc.status_code, detail=exc.message) from exc
    except RuntimeError as exc:
        raise HTTPException(502, detail=str(exc)) from exc


@router.post("/upload", response_model=UploadOut)
def upload(payload: UploadIn):
    try:
        return aichat_service.upload_file(payload.name, payload.data_url)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
