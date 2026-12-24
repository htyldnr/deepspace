# -*- coding: utf-8 -*-
"""统一 AI 工作台 HTTP 路由：/api/ai/workbench/*。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from app.core.config import DEFAULT_USER
from app.core.database import get_db
from app.infra.llm import LLMError
from app.modules.ai import image_gen
from app.modules.ai import media_store
from app.modules.ai import workbench_service as svc
from app.modules.ai.workbench_schemas import (
    WbBookCoverIn,
    WbBookProgressIn,
    WbBookRenameIn,
    WbCourseIn,
    WbFolderIn,
    WbFolderUpdateIn,
    WbImageConfigIn,
    WbMediaGenerateIn,
    WbMessageIn,
    WbMoveIn,
    WbProfileIn,
    WbReaderPrefsIn,
    WbReaderProgressIn,
    WbSessionCreateIn,
    WbSessionRenameIn,
    WbVisionConfigIn,
)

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


@router.patch("/sessions/{session_id}")
def rename_session(session_id: str, payload: WbSessionRenameIn, con=Depends(get_db)):
    try:
        return svc.rename_session(con, session_id, payload.title, DEFAULT_USER)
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


@router.post("/sessions/{session_id}/uploads")
async def upload_book(
    session_id: str,
    file: UploadFile = File(...),
    lang: str = Query("en"),
    con=Depends(get_db),
):
    """对话式电子书上传：只解析并生成待确认草稿，用户确认后才入库。"""
    try:
        blob = await file.read()
        return svc.upload_book_draft(con, session_id, file.filename or "", blob, lang, DEFAULT_USER)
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


@router.get("/folders")
def folder_list(con=Depends(get_db)):
    try:
        return svc.list_folders(con, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/folders")
def folder_create(payload: WbFolderIn, con=Depends(get_db)):
    try:
        return svc.create_folder(con, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.patch("/folders/{folder_id}")
def folder_update(folder_id: int, payload: WbFolderUpdateIn, con=Depends(get_db)):
    try:
        return svc.update_folder(con, folder_id, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.delete("/folders/{folder_id}")
def folder_delete(folder_id: int, con=Depends(get_db)):
    try:
        return svc.delete_folder(con, folder_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/artifacts/{artifact_id}/move")
def artifact_move(artifact_id: str, payload: WbMoveIn, con=Depends(get_db)):
    try:
        return svc.move_artifact_to_folder(con, str(artifact_id), payload.folder_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/books")
def book_list(lang: str = Query("en"), con=Depends(get_db)):
    try:
        return svc.list_books(con, DEFAULT_USER, lang)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/books/{book_id}/move")
def book_move(book_id: str, payload: WbMoveIn, con=Depends(get_db)):
    try:
        return svc.move_book(con, book_id, payload.folder_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/books/{book_id}/cover")
def book_cover(book_id: str, payload: WbBookCoverIn, con=Depends(get_db)):
    try:
        return svc.set_book_cover(con, book_id, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/books/{book_id}/progress")
def book_progress(book_id: str, payload: WbBookProgressIn, con=Depends(get_db)):
    try:
        return svc.save_book_progress(
            con, book_id, payload.chapter, payload.section, payload.pct,
            payload.last_article_id, DEFAULT_USER,
        )
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.delete("/books/{book_id}")
def book_delete(book_id: str, con=Depends(get_db)):
    try:
        return svc.delete_book(con, book_id, DEFAULT_USER)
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


@router.get("/image-config")
def image_config_get():
    return image_gen.public_config()


@router.put("/image-config")
def image_config_save(payload: WbImageConfigIn):
    try:
        return image_gen.save_config(payload.base_url, payload.api_key, payload.model, payload.clear_key)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/images/{name}")
def image_file(name: str):
    path = image_gen.resolve_image_path(name)
    if path is None:
        raise HTTPException(404, detail="图片不存在")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


@router.post("/artifacts/{artifact_id}/translate")
def translate_artifact(
    artifact_id: str,
    con=Depends(get_db),
):
    """按章懒翻译：用户打开某一章并点击「翻译本章」时才翻译这一章里未译的句子。"""
    try:
        return svc.translate_artifact(con, artifact_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/reader/state")
def reader_state(artifact_id: str = Query(""), con=Depends(get_db)):
    """阅读器 v3：取某篇稿件的阅读进度与当前用户的阅读偏好。"""
    try:
        return svc.get_reader_state(con, DEFAULT_USER, artifact_id)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/reader/progress")
def reader_progress_save(payload: WbReaderProgressIn, con=Depends(get_db)):
    """保存阅读进度（页码 + 页首段落 + 滚动位置），重启程序后仍在。"""
    try:
        return svc.save_reader_progress(con, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.put("/reader/prefs")
def reader_prefs_save(payload: WbReaderPrefsIn, con=Depends(get_db)):
    """保存阅读偏好（字号/行距/每页内容量），所有语种生效。"""
    try:
        return svc.save_reader_prefs(con, payload, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/sessions/{session_id}/attachments")
async def upload_chat_attachment(session_id: str, file: UploadFile = File(...), con=Depends(get_db)):
    """对话附件（图片/文件）：先存到本机数据目录，发送消息时再带上附件 id。"""
    try:
        blob = await file.read()
        return svc.save_chat_attachment(con, session_id, file.filename or "", blob, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/files/{name}")
def chat_attachment_file(name: str):
    path = svc.attachment_path(name)
    if path is None:
        raise HTTPException(404, detail="附件不存在")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


# ---------------------------------------------------------------------------
# v5：电子书重命名 / 统一图片库 / 识图模型配置
# ---------------------------------------------------------------------------

@router.patch("/books/{book_id}")
def book_rename(book_id: str, payload: WbBookRenameIn, con=Depends(get_db)):
    try:
        return svc.rename_book(con, book_id, payload.title, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/media")
def media_list(filter: str = Query("all"), con=Depends(get_db)):
    try:
        return media_store.list_images(con, DEFAULT_USER, filter)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/media/upload")
async def media_upload(file: UploadFile = File(...), source: str = Query("upload"), con=Depends(get_db)):
    try:
        blob = await file.read()
        kind = source if source in ("upload", "paste") else "upload"
        return media_store.save_media_upload(con, file.filename or "", blob, source=kind, user_id=DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/media/{name}")
def media_file(name: str):
    path = media_store.resolve_media_path(name)
    if path is None:
        raise HTTPException(404, detail="图片不存在")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


@router.delete("/media/{image_id}")
def media_delete(image_id: str, con=Depends(get_db)):
    try:
        return media_store.delete_image(con, image_id, DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/media/{image_id}/vision")
def media_vision(image_id: str, force: bool = Query(False), con=Depends(get_db)):
    try:
        return media_store.vision_for_image(con, image_id, force=force, user_id=DEFAULT_USER)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.get("/vision-config")
def vision_config_get():
    return media_store.public_vision_config()


@router.put("/vision-config")
def vision_config_save(payload: WbVisionConfigIn):
    try:
        return media_store.save_vision_config(payload.base_url, payload.api_key, payload.model, payload.clear_key, payload.use_main)
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)


@router.post("/media/generate")
def media_generate(payload: WbMediaGenerateIn, con=Depends(get_db)):
    """按描述生成一张图片并登记进图片库（source=generate）。只生成候选，不会自动应用到任何书或文件夹。"""
    try:
        desc = " ".join(str(payload.prompt or "").split()).strip()[:500]
        if not desc:
            raise ValueError("请先写下你想要的封面画面")
        result = image_gen.generate_image(("Book cover illustration without any text, letters or watermark. " + desc)[:1800])
        url_val = str((result or {}).get("url") or "")
        if not url_val:
            raise ValueError("图片生成失败，请稍后重试")
        file_ref = str((result or {}).get("file") or url_val.rsplit("/", 1)[-1])
        ext = file_ref.rsplit(".", 1)[-1] if "." in file_ref else "png"
        img = media_store.register_external_image(
            con, url=url_val, user_id=DEFAULT_USER, name=("封面候选.%s" % ext),
            source="generate", prompt=desc[:400], storage="gen", file_ref=file_ref,
        )
        return {"ok": True, "image": img}
    except Exception as exc:  # noqa: BLE001
        raise _http(exc)
