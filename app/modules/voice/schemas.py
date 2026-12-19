# -*- coding: utf-8 -*-
"""语音模块接口模型：神经语音合成、设备枚举、本机语音识别会话。"""
from __future__ import annotations

from pydantic import BaseModel, Field


class TtsIn(BaseModel):
    text: str = Field(max_length=4000)
    voice: str = ""
    speed: float = 1.0
    pitch: float = 0.0


class TtsOut(BaseModel):
    ok: bool
    key: str
    url: str
    voice: str
    rate: str
    pitch: str = "+0Hz"
    cached: bool
    chars: int


class TtsLocalIn(BaseModel):
    text: str = Field(max_length=2000)
    lang: str = "en-US"
    speed: float = 1.0


class TtsLocalOut(BaseModel):
    ok: bool
    key: str
    url: str
    lang: str
    cached: bool
    chars: int


class TtsNeuralIn(BaseModel):
    text: str = Field(max_length=2000)
    lang: str = "en-US"
    speed: float = 1.0
    speaker: int = 0


class TtsNeuralOut(BaseModel):
    ok: bool
    key: str
    url: str
    lang: str
    cached: bool
    chars: int
    engine: str = "supertonic"
    voice: str = ""
    sample_rate: int = 44100


class VoiceItem(BaseModel):
    id: str
    name: str
    locale: str
    gender: str
    desc: str


class VoicesOut(BaseModel):
    voices: list[VoiceItem]
    defaults: dict[str, str]


class ListenStartIn(BaseModel):
    device: str = ""
    auto_stop: bool = True
    lang: str = "en"
    record: bool = False


class ListenOut(BaseModel):
    id: str = ""
    active: bool = False
    done: bool = False
    text: str = ""
    partial: str = ""
    error: str = ""
    duration: float = 0.0
    model_ready: bool = False
    available: bool = False
    lang: str = "en"
    recording_id: str = ""
    audio_url: str = ""
    words: list[dict] = Field(default_factory=list)
