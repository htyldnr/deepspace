# -*- coding: utf-8 -*-
"""AI 生图：独立的 OpenAI 兼容 images/generations 配置与本机图片保存。

- 生图模型与对话模型分开配置（``data/image.json``），API Key 只保存在本机、不回显；
- 支持 OpenAI 兼容响应：``data[0].b64_json`` 或 ``data[0].url``；
- 图片保存到 ``DATA_DIR/images/gen-<hex>.<ext>``，通过
  ``/api/ai/workbench/images/{name}`` 读取；
- 所有调用失败都抛 ``ImageGenError``（继承 ``LLMError``），由工作台路由统一转成带 code 的错误。
"""
from __future__ import annotations

import base64
import http.client
import json
import os
import re
import socket
import threading
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
import urllib.error
import urllib.request

from app.core import config as cfg
from app.core.logsetup import get_logger
from app.infra.llm import LLMError

log = get_logger(__name__)

_lock = threading.RLock()
MAX_IMAGE_BYTES = 15 * 1024 * 1024
DEFAULT_TIMEOUT = 120.0
_IMAGE_NAME_RE = re.compile(r"^gen-[0-9a-f]{20}\.(png|jpg|webp|gif)$")
_EXT_BY_MAGIC = (
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"\xff\xd8\xff", "jpg"),
)


class ImageGenError(LLMError):
    """生图配置 / 调用 / 解析失败。"""


def _config_path() -> Path:
    return Path(cfg.DATA_DIR) / "image.json"


def _images_dir() -> Path:
    path = Path(cfg.DATA_DIR) / "images"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _read_cfg() -> dict[str, str]:
    path = _config_path()
    try:
        raw = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    except (OSError, ValueError):
        raw = {}
    if not isinstance(raw, dict):
        raw = {}
    return {
        "base_url": str(raw.get("base_url") or "").strip().rstrip("/"),
        "api_key": str(raw.get("api_key") or "").strip(),
        "model": str(raw.get("model") or "").strip(),
    }


def _write_cfg(data: dict[str, str]) -> None:
    path = _config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def get_config() -> dict[str, str]:
    with _lock:
        return _read_cfg()


def _key_hint(key: str) -> str:
    if not key:
        return ""
    tail = key[-4:] if len(key) >= 4 else key[-2:]
    return "••••" + tail


def public_config() -> dict[str, Any]:
    """给前端的脱敏配置：绝不返回完整 API Key。"""
    with _lock:
        data = _read_cfg()
    return {
        "configured": bool(data["base_url"] and data["model"] and data["api_key"]),
        "base_url": data["base_url"],
        "model": data["model"],
        "has_key": bool(data["api_key"]),
        "key_hint": _key_hint(data["api_key"]),
    }


def save_config(base_url: Any = "", api_key: Any = "", model: Any = "", clear_key: bool = False) -> dict[str, Any]:
    base = str(base_url or "").strip().rstrip("/")
    name = str(model or "").strip()
    key = str(api_key or "").strip()
    if base and not re.match(r"^https?://[^\s/]+", base, re.I):
        raise ValueError("生图接口的 Base URL 需要以 http:// 或 https:// 开头")
    if len(base) > 400:
        raise ValueError("生图接口的 Base URL 太长了")
    if len(name) > 120:
        raise ValueError("生图模型名称太长了")
    with _lock:
        old = _read_cfg()
        if clear_key:
            next_key = ""
        elif key:
            next_key = key
        else:
            next_key = old["api_key"]
        data = {"base_url": base, "api_key": next_key, "model": name}
        _write_cfg(data)
    return public_config()


def resolve_image_path(name: str) -> Path | None:
    """只允许读取本应用生成并保存的图片文件（防目录穿越）。"""
    raw = str(name or "").strip()
    if not _IMAGE_NAME_RE.match(raw):
        return None
    try:
        path = (_images_dir() / raw).resolve()
        root = _images_dir().resolve()
        if path.parent != root or not path.is_file():
            return None
        return path
    except OSError:
        return None


def _image_endpoint(base_url: str) -> str:
    base = str(base_url or "").strip().rstrip("/")
    if not base:
        raise ImageGenError("还没有配置生图接口的 Base URL", code="no_image_config", status_code=400)
    if base.endswith("/images/generations"):
        return base
    if re.search(r"/v\d+(?:alpha|beta)?$", base, re.I):
        return base + "/images/generations"
    if re.search(r"/v\d+(?:alpha|beta)?/openai$", base, re.I):
        return base + "/images/generations"
    return base + "/v1/images/generations"


def _ext_from_bytes(data: bytes) -> str:
    for magic, ext in _EXT_BY_MAGIC:
        if data.startswith(magic):
            return ext
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    return ""


def _redact(text: str, key: str) -> str:
    out = str(text or "")
    if key:
        out = out.replace(key, "***")
    return out.strip()


def _http_error(status: int, detail: str, key: str) -> ImageGenError:
    text = _redact(detail, key)[:200]
    if status in (401, 403):
        message = f"生图模型的 API Key 无效或没有权限（HTTP {status}）"
        code = "invalid_image_key"
    elif status == 404:
        message = "找不到生图接口，请检查 Base URL 是否填对（一般类似 https://…/v1）"
        code = "image_not_found"
    elif status == 429:
        message = "生图模型请求太快或额度不足（HTTP 429），请稍后再试"
        code = "image_rate_limit"
    else:
        message = f"生图模型调用失败（HTTP {status}）" + (f"：{text}" if text else "")
        code = "image_http"
    return ImageGenError(message, code=code, status_code=502 if status >= 500 else 400)


def _is_timeout(exc: BaseException) -> bool:
    if isinstance(exc, (TimeoutError, socket.timeout)):
        return True
    reason = getattr(exc, "reason", None)
    if isinstance(reason, (TimeoutError, socket.timeout)):
        return True
    return "timed out" in str(exc).lower()


def _http_post_json(url: str, headers: dict[str, str], payload: dict[str, Any], timeout: float) -> tuple[int, str]:
    """POST JSON（标准库 urllib，与 app/infra/llm.py 一致）。

    返回 (HTTP 状态码, 响应文本)；HTTP 4xx/5xx 也按状态码返回，网络错误 / 超时向上抛出。
    """
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    eff = max(1.0, min(float(timeout), 300.0))
    try:
        with urllib.request.urlopen(req, timeout=eff) as resp:
            status = int(getattr(resp, "status", 200) or 200)
            raw = resp.read(4 * 1024 * 1024)
            return status, raw.decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        try:
            detail = exc.read(65536).decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            detail = ""
        return int(exc.code or 500), detail


def _http_get_bytes(url: str, timeout: float = 60.0) -> tuple[int, bytes]:
    """GET 图片字节；HTTP 4xx/5xx 返回状态码，网络错误 / 超时向上抛出。"""
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "DeepSpace/1.0", "Accept": "image/*,*/*;q=0.8"},
        method="GET",
    )
    eff = max(1.0, min(float(timeout), 300.0))
    try:
        with urllib.request.urlopen(req, timeout=eff) as resp:
            status = int(getattr(resp, "status", 200) or 200)
            data = resp.read(MAX_IMAGE_BYTES + 1)
            return status, data
    except urllib.error.HTTPError as exc:
        return int(exc.code or 500), b""


def _extract_from_item(item: dict[str, Any], key: str) -> bytes:
    b64 = item.get("b64_json")
    if isinstance(b64, str) and b64.strip():
        try:
            return base64.b64decode(b64.strip())
        except Exception as exc:  # noqa: BLE001
            raise ImageGenError("生图模型返回的图片数据无法解码", code="bad_response") from exc
    url = item.get("url")
    if isinstance(url, str) and url.strip():
        u = url.strip()
        if u.startswith("data:image/"):
            try:
                return base64.b64decode(u.split(",", 1)[1])
            except Exception as exc:  # noqa: BLE001
                raise ImageGenError("生图模型返回的图片数据无法解码", code="bad_response") from exc
        parsed = urlparse(u)
        if parsed.scheme not in ("http", "https"):
            raise ImageGenError("生图模型返回的图片地址不合法", code="bad_response")
        try:
            status, content = _http_get_bytes(u, timeout=60.0)
        except ImageGenError:
            raise
        except (urllib.error.URLError, TimeoutError, socket.timeout, OSError, http.client.HTTPException) as exc:
            if _is_timeout(exc):
                raise ImageGenError("图片已生成，但下载超时了，请稍后再试", code="timeout", status_code=504) from exc
            raise ImageGenError("图片已生成，但下载失败（网络异常）", code="network") from exc
        if status >= 400:
            raise ImageGenError(f"图片已生成，但下载失败（HTTP {status}）", code="image_download")
        if len(content) > MAX_IMAGE_BYTES:
            raise ImageGenError("生成的图片超过 15MB 上限", code="bad_response")
        return content
    raise ImageGenError("生图模型返回里没有图片（data[0] 缺少 b64_json 或 url）", code="bad_response")


def generate_image(prompt: str, *, timeout: float | None = None) -> dict[str, Any]:
    """调用用户配置的生图模型，把结果保存到本机并返回可访问的 URL。"""
    text = str(prompt or "").strip()
    if not text:
        raise ImageGenError("生图提示词是空的", code="bad_request", status_code=400)
    with _lock:
        config = _read_cfg()
    if not (config["base_url"] and config["model"] and config["api_key"]):
        raise ImageGenError(
            "还没有配置生图模型。请打开「设置 → 生图模型」，填写接口地址、API Key 和模型名称。",
            code="no_image_config", status_code=400,
        )
    endpoint = _image_endpoint(config["base_url"])
    key = config["api_key"]
    headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json", "Accept": "application/json"}
    payload = {"model": config["model"], "prompt": text, "n": 1}
    raw_timeout = timeout if timeout is not None else os.environ.get("DEEPSPACE_IMAGE_TIMEOUT") or DEFAULT_TIMEOUT
    try:
        eff_timeout = float(raw_timeout)
    except (TypeError, ValueError):
        eff_timeout = DEFAULT_TIMEOUT
    eff_timeout = max(10.0, min(eff_timeout, 300.0))
    try:
        status, resp_text = _http_post_json(endpoint, headers, payload, eff_timeout)
        if status >= 400:
            raise _http_error(status, resp_text or "", key)
        try:
            data = json.loads(resp_text) if resp_text else None
        except ValueError as exc:
            raise ImageGenError("生图模型返回的不是合法 JSON，请检查接口是否为 OpenAI 兼容的生图接口", code="bad_response") from exc
        items = data.get("data") if isinstance(data, dict) else None
        if not isinstance(items, list) or not items or not isinstance(items[0], dict):
            raise ImageGenError("生图模型没有返回图片（响应里缺少 data）", code="bad_response")
        raw = _extract_from_item(items[0], key)
    except ImageGenError:
        raise
    except (urllib.error.URLError, TimeoutError, socket.timeout, OSError, http.client.HTTPException) as exc:
        if _is_timeout(exc):
            raise ImageGenError(f"生图超时了（超过 {int(eff_timeout)} 秒），可以稍后再试，或在设置里换一个更快的模型", code="timeout", status_code=504) from exc
        raise ImageGenError(f"连不上生图模型接口（{type(exc).__name__}），请检查 Base URL 和网络", code="network") from exc
    if not raw:
        raise ImageGenError("生图模型返回的图片是空的", code="bad_response")
    if len(raw) > MAX_IMAGE_BYTES:
        raise ImageGenError("生成的图片超过 15MB 上限", code="bad_response")
    ext = _ext_from_bytes(raw)
    if not ext:
        raise ImageGenError("生图模型返回的内容不是可识别的图片（支持 PNG / JPEG / WebP / GIF）", code="bad_response")
    name = "gen-" + uuid.uuid4().hex[:20] + "." + ext
    try:
        path = _images_dir() / name
        path.write_bytes(raw)
    except OSError as exc:
        log.warning("[image_gen] 保存图片失败：%s", exc)
        raise ImageGenError("图片生成成功，但保存到本机时失败了，请检查磁盘空间或数据目录权限", code="save_failed", status_code=500) from exc
    return {
        "url": "/api/ai/workbench/images/" + name,
        "file": name,
        "bytes": len(raw),
        "model": config["model"],
        "prompt": text,
    }
