# -*- coding: utf-8 -*-
"""语音模块 HTTP 路由：/api/voice/*（合成、设备、识别）。"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.modules.voice import service as voice_service
from app.modules.voice.schemas import (
    ListenOut,
    ListenStartIn,
    TtsIn,
    TtsLocalIn,
    TtsLocalOut,
    TtsNeuralIn,
    TtsNeuralOut,
    TtsOut,
    VoicesOut,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.get("/voices", response_model=VoicesOut)
def voices():
    return voice_service.voices()


@router.post("/tts", response_model=TtsOut)
def synthesize(payload: TtsIn):
    try:
        return voice_service.synthesize(payload.text, payload.voice, payload.speed, payload.pitch)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(502, detail=str(exc)) from exc


@router.get("/tts/{key}.mp3")
def tts_audio(key: str):
    path = voice_service.cache_path(key)
    if path is None:
        raise HTTPException(404, detail="音频不存在或已过期")
    return FileResponse(
        path,
        media_type="audio/mpeg",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.post("/tts-local", response_model=TtsLocalOut)
def synthesize_local(payload: TtsLocalIn):
    try:
        return voice_service.synthesize_local(payload.text, payload.lang, payload.speed)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(502, detail=str(exc)) from exc


@router.get("/tts-local/{key}.wav")
def tts_local_audio(key: str):
    path = voice_service.local_cache_path(key)
    if path is None:
        raise HTTPException(404, detail="音频不存在或已过期")
    return FileResponse(
        path,
        media_type="audio/wav",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.post("/tts-neural", response_model=TtsNeuralOut)
def synthesize_neural(payload: TtsNeuralIn):
    """本地 Supertonic 神经语音：纯 CPU、离线、带缓存；不是 SAPI 机械音。"""
    try:
        return voice_service.synthesize_neural(payload.text, payload.lang, payload.speed, payload.speaker)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(502, detail=str(exc)) from exc


@router.get("/tts-neural/{key}.wav")
def tts_neural_audio(key: str):
    path = voice_service.neural_cache_path(key)
    if path is None:
        raise HTTPException(404, detail="音频不存在或已过期")
    return FileResponse(
        path,
        media_type="audio/wav",
        headers={"Cache-Control": "public, max-age=604800"},
    )


@router.get("/devices")
def devices():
    return voice_service.devices()


@router.get("/output-status")
def output_status():
    """当前系统默认输出是扬声器还是耳机，用于全局设置自动切换两套音量。"""
    return voice_service.default_output_status()


@router.post("/listen/start", response_model=ListenOut)
def listen_start(payload: ListenStartIn):
    try:
        return voice_service.listen_start(payload.device, payload.auto_stop, payload.lang, payload.record)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.post("/listen/stop", response_model=ListenOut)
def listen_stop():
    return voice_service.listen_stop()


@router.get("/listen/status", response_model=ListenOut)
def listen_status():
    return voice_service.listen_status()


@router.get("/recordings/{recording_id}.wav")
def listen_recording(recording_id: str):
    path = voice_service.recording_path(recording_id)
    if path is None:
        raise HTTPException(404, detail="录音不存在或已清理")
    return FileResponse(path, media_type="audio/wav", headers={"Cache-Control": "private, max-age=86400"})
