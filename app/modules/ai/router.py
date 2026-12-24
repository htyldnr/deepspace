# -*- coding: utf-8 -*-
"""AI 辅助模块 HTTP 路由层：只做参数接收、调用 service、异常映射。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.core.logsetup import get_logger
from app.infra.llm import LLMError
from app.modules.ai import assistant as ai_assistant
from app.modules.ai import service as ai_service
from app.modules.ai.schemas import (
    AIStatusOut,
    AssistantCacheOut,
    AssistantConfirmIn,
    AssistantGenerateIn,
    AssistantHistoryOut,
    AssistantStatusOut,
    AudioDevicesOut,
    ChatIn,
    ChatOut,
    ConversationCreateIn,
    ConversationListOut,
    ConversationOut,
    DialogueEvaluateIn,
    DialogueEvaluateOut,
    DialogueGenerateIn,
    DialogueGenerateOut,
    ReadingGenerateIn,
    ReadingExplainIn,
    ReadingExplainOut,
    ReadingListOut,
    ReadingOut,
    SpeakIn,
    SpeakOut,
    SpeakingFinishIn,
    SpeakingHintIn,
    SpeakingHintOut,
)
from app.modules.ai import speaking as speaking_coach

log = get_logger(__name__)

router = APIRouter(prefix="/api/ai", tags=["ai"])


def _http(err: Exception) -> HTTPException:
    if isinstance(err, LookupError):
        log.info("[ai] 请求的资源不存在，映射 404：%s", err)
        return HTTPException(404, detail=str(err))
    if isinstance(err, LLMError):
        status = int(getattr(err, "status_code", 502) or 502)
        log.warning("[ai] LLM 调用失败，映射 %d：code=%s", status, getattr(err, "code", ""))
        return HTTPException(status, detail=str(err))
    log.warning("[ai] 未预期异常，映射 400：%s", err)
    return HTTPException(400, detail=str(err))


@router.get("/status", response_model=AIStatusOut)
def status():
    return ai_service.status()


@router.get("/audio-devices", response_model=AudioDevicesOut)
def audio_devices():
    return ai_service.audio_devices()


@router.post("/speak", response_model=SpeakOut)
def speak(payload: SpeakIn):
    try:
        return ai_service.speak(payload.text, payload.lang, payload.device)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/conversations", response_model=ConversationListOut)
def list_conversations(
    limit: int = Query(20, ge=1, le=50),
    lang: str = Query("en"),
    con=Depends(get_db),
):
    try:
        return ai_service.list_conversations(con, DEFAULT_USER, limit, lang)
    except ValueError as e:
        raise _http(e)


@router.post("/conversations", response_model=ConversationOut)
def create_conversation(payload: ConversationCreateIn, con=Depends(get_db)):
    try:
        return ai_service.create_conversation(con, DEFAULT_USER, payload)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/conversations/{conversation_id}", response_model=ConversationOut)
def get_conversation(conversation_id: str, con=Depends(get_db)):
    try:
        return ai_service.get_conversation(con, conversation_id, DEFAULT_USER)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str, con=Depends(get_db)):
    try:
        return ai_service.delete_conversation(con, conversation_id, DEFAULT_USER)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/conversations/{conversation_id}/chat", response_model=ChatOut)
def chat(conversation_id: str, payload: ChatIn, con=Depends(get_db)):
    try:
        return ai_service.chat(
            con, conversation_id, payload.message, DEFAULT_USER,
            context=payload.context, course_id=payload.course_id,
            evidence=payload.evidence,
        )
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/speaking/conversations/{conversation_id}/report")
def speaking_get_report(conversation_id: str, con=Depends(get_db)):
    try:
        return ai_service.speaking_report(con, conversation_id, DEFAULT_USER)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/speaking/conversations/{conversation_id}/finish")
def speaking_finish(conversation_id: str, payload: SpeakingFinishIn, con=Depends(get_db)):
    try:
        return {"conversation_id": conversation_id, "status": "finished", "report": ai_service.finish_speaking(
            con, conversation_id, DEFAULT_USER, course_id=payload.course_id, context=payload.context,
        )}
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/speaking/conversations/{conversation_id}/hint", response_model=SpeakingHintOut)
def speaking_hint(conversation_id: str, payload: SpeakingHintIn, con=Depends(get_db)):
    try:
        return ai_service.speaking_hint(
            con, conversation_id, DEFAULT_USER, course_id=payload.course_id, context=payload.context,
        )
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/dialogue/generate", response_model=DialogueGenerateOut)
def dialogue_generate(payload: DialogueGenerateIn, con=Depends(get_db)):
    try:
        return ai_service.dialogue_generate(con, DEFAULT_USER, payload)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/dialogue/evaluate", response_model=DialogueEvaluateOut)
def dialogue_evaluate(payload: DialogueEvaluateIn):
    try:
        return ai_service.dialogue_evaluate(payload)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/reading/upload")
async def reading_upload(
    file: UploadFile = File(...),
    lang: str = Query("en"),
    con=Depends(get_db),
):
    """电子书导入（阶段4）：multipart 上传 PDF/DOCX，同步返回章节目录骨架。"""
    try:
        blob = await file.read()
        return ai_service.upload_book(con, DEFAULT_USER, file.filename or "", blob, lang)
    except (ValueError, LookupError) as e:
        raise _http(e)


@router.post("/reading/generate", response_model=ReadingOut)
def reading_generate(payload: ReadingGenerateIn, con=Depends(get_db)):
    try:
        return ai_service.generate_reading(con, DEFAULT_USER, payload)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/reading/catalog")
def reading_catalog(lang: str = Query("en")):
    try:
        return ai_service.reading_catalog(lang)
    except ValueError as e:
        raise _http(e)


@router.get("/reading", response_model=ReadingListOut)
def reading_list(lang: str = Query("en"), con=Depends(get_db)):
    try:
        return ai_service.list_readings(con, DEFAULT_USER, lang)
    except ValueError as e:
        raise _http(e)


@router.get("/reading/{article_id}", response_model=ReadingOut)
def reading_get(article_id: int, con=Depends(get_db)):
    try:
        return ai_service.get_reading(con, article_id, DEFAULT_USER)
    except (ValueError, LookupError) as e:
        raise _http(e)


@router.delete("/reading/{article_id}")
def reading_delete(article_id: int, con=Depends(get_db)):
    try:
        return ai_service.delete_reading(con, article_id, DEFAULT_USER)
    except (ValueError, LookupError) as e:
        raise _http(e)


@router.post("/reading/explain", response_model=ReadingExplainOut)
def reading_explain(payload: ReadingExplainIn):
    try:
        return ai_service.explain_reading(payload)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/assistant/status", response_model=AssistantStatusOut)
def assistant_status():
    return ai_assistant.status()


@router.post("/assistant/generate", response_model=AssistantCacheOut)
def assistant_generate(payload: AssistantGenerateIn):
    try:
        return ai_assistant.generate(payload.model_dump())
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.get("/assistant/history", response_model=AssistantHistoryOut)
def assistant_history(task: str | None = Query(default=None), limit: int = Query(default=20, ge=1, le=50)):
    return ai_assistant.history(task, limit)


@router.get("/assistant/{cache_id}", response_model=AssistantCacheOut)
def assistant_get(cache_id: int):
    try:
        return ai_assistant.get(cache_id)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)


@router.post("/assistant/{cache_id}/confirm", response_model=AssistantCacheOut)
def assistant_confirm(cache_id: int, payload: AssistantConfirmIn | None = None):
    try:
        data = payload.model_dump() if payload else {}
        return ai_assistant.confirm(cache_id, data)
    except (ValueError, LookupError, LLMError) as e:
        raise _http(e)
