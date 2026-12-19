# -*- coding: utf-8 -*-
"""通用 AI 对话业务层：JSON 持久化配置与历史，OpenAI 兼容接口调用。"""
from __future__ import annotations

import base64
import html
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

from app.core.config import AICHAT_STORE_PATH
from app.modules.study import service as study_service

STORE_PATH = AICHAT_STORE_PATH
_lock = threading.RLock()


def _env_timeout(name: str, default: int) -> int:
    try:
        value = int(str(os.environ.get(name) or "").strip())
        return max(3, min(300, value)) if value else default
    except ValueError:
        return default


CHAT_TIMEOUT = _env_timeout("DEEPSPACE_AI_TIMEOUT", 90)
TEST_TIMEOUT = _env_timeout("DEEPSPACE_AI_TEST_TIMEOUT", 25)


class AIChatError(RuntimeError):
    """用户可读的模型接入错误：code 供前端/接口判断类别，message 为中文人话提示。"""

    def __init__(self, code: str, message: str, status_code: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _classify_http(status: int, detail: str = "", api_key: str = "") -> AIChatError:
    """把上游 HTTP 错误翻译成明确的中文提示（绝不回显 Key）。"""
    text = str(detail or "")
    if api_key:
        text = text.replace(api_key, "***")
    low = text.lower()
    short = re.sub(r"\s+", " ", text).strip()[:220]
    if status in (401, 403):
        return AIChatError(
            "invalid_key",
            "API Key 无效或没有权限（HTTP %d）。请检查 Key 是否填错、已过期或被服务商收回，修改后可点「测试连接」重试。" % status,
            401,
        )
    if status == 402 or any(k in low for k in ("insufficient balance", "insufficient_quota", "insufficient quota", "balance not enough", "余额不足", "欠费")):
        return AIChatError(
            "insufficient_balance",
            "账户余额不足或额度已用完（HTTP %d）。请到服务商控制台充值，或更换一个有余额的 API Key 后重试。" % status,
            402,
        )
    if status == 429:
        return AIChatError(
            "rate_limit",
            "请求太频繁或额度受限（HTTP 429）。请稍等片刻后重试；若一直出现，请检查服务商套餐额度或更换 Key。",
            429,
        )
    if status == 400:
        return AIChatError(
            "bad_request",
            "请求被服务商拒绝（HTTP 400）：%s。请检查模型名称是否正确、该 Key 是否有此模型权限。" % (short or "参数错误"),
            400,
        )
    if status == 404:
        return AIChatError(
            "not_found",
            "接口地址或模型不存在（HTTP 404）。请检查 Base URL 是否填写正确（通常以 /v1 结尾）以及模型名称。",
            502,
        )
    if status >= 500:
        return AIChatError(
            "upstream_error",
            "模型服务商暂时出错（HTTP %d）。请稍后重试，或更换模型/服务商。" % status,
            502,
        )
    return AIChatError(
        "upstream_error",
        "模型接口返回错误（HTTP %d）：%s。请检查 AI 接入设置后重试。" % (status, short or "未知错误"),
        502,
    )


def _release_mode() -> bool:
    from app.infra import llm

    return llm.release_mode()

PRESETS: list[dict[str, Any]] = [
    {
        "id": "deepseek",
        "name": "DeepSeek",
        "base_url": "https://api.deepseek.com/v1",
        "models": ["deepseek-chat", "deepseek-reasoner"],
    },
    {
        "id": "openai",
        "name": "OpenAI",
        "base_url": "https://api.openai.com/v1",
        "models": ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    },
    {
        "id": "openrouter",
        "name": "OpenRouter",
        "base_url": "https://openrouter.ai/api/v1",
        "models": ["openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet"],
    },
    {
        "id": "qwen",
        "name": "通义千问 DashScope",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "models": ["qwen-plus", "qwen-turbo", "qwen-max"],
    },
    {
        "id": "moonshot",
        "name": "Kimi Moonshot",
        "base_url": "https://api.moonshot.cn/v1",
        "models": ["moonshot-v1-8k", "kimi-k2-0905-preview"],
    },
    {
        "id": "zhipu",
        "name": "智谱 GLM",
        "base_url": "https://open.bigmodel.cn/api/paas/v4",
        "models": ["glm-4-flash", "glm-4-plus"],
    },
    {
        "id": "custom",
        "name": "自定义 OpenAI 兼容接口",
        "base_url": "",
        "models": [],
    },
]

DEFAULT_CONFIG: dict[str, Any] = {
    "provider": "deepseek",
    "base_url": "https://api.deepseek.com/v1",
    "model": "deepseek-chat",
    "api_key": "",
    "temperature": 0.7,
    "system_prompt": "",
}


def _now_iso() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def _load() -> dict[str, Any]:
    if not STORE_PATH.is_file():
        return {"config": dict(DEFAULT_CONFIG), "conversations": []}
    try:
        data = json.loads(STORE_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"config": dict(DEFAULT_CONFIG), "conversations": []}
    if not isinstance(data, dict):
        data = {}
    cfg = dict(DEFAULT_CONFIG)
    if isinstance(data.get("config"), dict):
        cfg.update({k: v for k, v in data["config"].items() if k in DEFAULT_CONFIG})
    convs = data.get("conversations") if isinstance(data.get("conversations"), list) else []
    return {"config": cfg, "conversations": [c for c in convs if isinstance(c, dict)]}


def _save(data: dict[str, Any]) -> None:
    STORE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STORE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(STORE_PATH)


def _mask_key(key: str) -> str:
    k = str(key or "")
    if not k:
        return ""
    if len(k) <= 8:
        return "****" + k[-2:]
    return k[:4] + "****" + k[-4:]


def _config_out(cfg: dict[str, Any]) -> dict[str, Any]:
    key = str(cfg.get("api_key") or "")
    base_url = str(cfg.get("base_url") or "").strip()
    model = str(cfg.get("model") or "").strip()
    error = ""
    ready = bool(key and base_url and model)
    channel = "user" if ready else "none"
    if not ready:
        from app.infra import llm

        if not key:
            if not llm.release_mode() and llm.test_channel_available():
                channel = "test"
                ready = True
            elif llm.release_mode():
                error = "尚未配置 AI 接入：请在「AI 接入设置」中填写你自己的 API Key（仅保存在本机）。"
            else:
                error = "请先填写 Base URL、模型名称和 API Key"
        else:
            error = "请先填写 Base URL、模型名称和 API Key"
    return {
        "provider": str(cfg.get("provider") or "custom"),
        "base_url": base_url,
        "model": model,
        "api_key_set": bool(key),
        "api_key_mask": _mask_key(key),
        "temperature": float(cfg.get("temperature") if cfg.get("temperature") is not None else 0.7),
        "system_prompt": str(cfg.get("system_prompt") or ""),
        "presets": [dict(p) for p in PRESETS],
        "channel": channel,
        "release": _release_mode(),
        "ready": ready,
        "error": error,
    }


def get_config() -> dict[str, Any]:
    with _lock:
        return _config_out(_load()["config"])


def save_config(payload: Any) -> dict[str, Any]:
    with _lock:
        data = _load()
        cfg = data["config"]
        provider_ids = {p["id"] for p in PRESETS}
        provider = str(getattr(payload, "provider", "") or "custom").strip()
        cfg["provider"] = provider if provider in provider_ids else "custom"
        cfg["base_url"] = str(getattr(payload, "base_url", "") or "").strip().rstrip("/")[:300]
        cfg["model"] = str(getattr(payload, "model", "") or "").strip()[:120]
        cfg["temperature"] = max(0.0, min(2.0, float(getattr(payload, "temperature", 0.7) or 0)))
        cfg["system_prompt"] = str(getattr(payload, "system_prompt", "") or "").strip()[:2000]
        if getattr(payload, "clear_key", False):
            cfg["api_key"] = ""
        else:
            new_key = str(getattr(payload, "api_key", "") or "").strip()
            if new_key:
                cfg["api_key"] = new_key[:400]
        if cfg["base_url"] and not cfg["base_url"].startswith(("http://", "https://")):
            raise ValueError("Base URL 需要以 http:// 或 https:// 开头")
        _save(data)
        return _config_out(cfg)


def _clean_messages(msgs: Any) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    if not isinstance(msgs, list):
        return out
    for m in msgs[-60:]:
        if not isinstance(m, dict):
            continue
        role = str(m.get("role") or "")
        content = str(m.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            out.append({"role": role, "content": content[:12000]})
    return out


def _conv_out(conv: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(conv.get("id") or ""),
        "title": str(conv.get("title") or "新对话"),
        "messages": [
            {
                "id": str(m.get("id") or ""),
                "role": str(m.get("role") or "user"),
                "content": str(m.get("content") or ""),
                "created_at": str(m.get("created_at") or ""),
                "attachments": [
                    {"name": str(a.get("name") or ""), "kind": str(a.get("kind") or "text")}
                    for a in (m.get("attachments") or [])
                    if isinstance(a, dict)
                ],
                "web_search": bool(m.get("web_search")),
                "search": [
                    {
                        "title": str(r.get("title") or ""),
                        "url": str(r.get("url") or ""),
                        "snippet": str(r.get("snippet") or ""),
                    }
                    for r in (m.get("search") or [])
                    if isinstance(r, dict)
                ],
            }
            for m in (conv.get("messages") or [])
            if isinstance(m, dict)
        ],
        "created_at": str(conv.get("created_at") or ""),
        "updated_at": str(conv.get("updated_at") or ""),
    }


def list_conversations() -> dict[str, Any]:
    with _lock:
        data = _load()
        convs = sorted(
            data["conversations"],
            key=lambda c: str(c.get("updated_at") or ""),
            reverse=True,
        )
        items = []
        for c in convs[:80]:
            msgs = c.get("messages") if isinstance(c.get("messages"), list) else []
            items.append(
                {
                    "id": str(c.get("id") or ""),
                    "title": str(c.get("title") or "新对话"),
                    "updated_at": str(c.get("updated_at") or ""),
                    "message_count": len(msgs),
                }
            )
        return {"items": [x for x in items if x["id"]]}


def create_conversation(title: str = "") -> dict[str, Any]:
    with _lock:
        data = _load()
        now = _now_iso()
        conv = {
            "id": uuid.uuid4().hex[:16],
            "title": (str(title or "").strip() or "新对话")[:60],
            "messages": [],
            "created_at": now,
            "updated_at": now,
        }
        data["conversations"].insert(0, conv)
        _save(data)
        return _conv_out(conv)


def get_conversation(conv_id: str) -> dict[str, Any]:
    with _lock:
        data = _load()
        conv = next((c for c in data["conversations"] if c.get("id") == conv_id), None)
        if conv is None:
            raise LookupError("对话不存在或已删除")
        return _conv_out(conv)


def delete_conversation(conv_id: str) -> dict[str, Any]:
    with _lock:
        data = _load()
        before = len(data["conversations"])
        data["conversations"] = [c for c in data["conversations"] if c.get("id") != conv_id]
        if len(data["conversations"]) == before:
            raise LookupError("对话不存在或已删除")
        _save(data)
        return {"ok": True}


def test_channel_available() -> bool:
    """非发行版下，是否可用现有测试通道（DSH 本机凭据 / 测试环境变量）。"""
    from app.infra import llm

    if llm.release_mode():
        return False
    try:
        return bool(llm.test_channel_status().get("ready"))
    except Exception:  # noqa: BLE001
        return False


def merged_config_for_test(payload: Any = None) -> dict[str, Any]:
    """测试连接用：以已保存配置为底，叠加本次表单里填写的值（不落盘）。"""
    with _lock:
        cfg = dict(_load()["config"])
    if payload is not None:
        provider = str(getattr(payload, "provider", "") or "").strip()
        if provider and provider in {p["id"] for p in PRESETS}:
            cfg["provider"] = provider
        base_url = str(getattr(payload, "base_url", "") or "").strip().rstrip("/")
        if base_url:
            cfg["base_url"] = base_url[:300]
        model = str(getattr(payload, "model", "") or "").strip()
        if model:
            cfg["model"] = model[:120]
        new_key = str(getattr(payload, "api_key", "") or "").strip()
        if new_key:
            cfg["api_key"] = new_key[:400]
        if getattr(payload, "clear_key", False):
            cfg["api_key"] = ""
    return cfg


def test_config(payload: Any = None) -> dict[str, Any]:
    """测试当前表单/已保存配置能否真正连上模型；不修改已保存配置。"""
    cfg = merged_config_for_test(payload)
    api_key = str(cfg.get("api_key") or "").strip()
    base_url = str(cfg.get("base_url") or "").strip().rstrip("/")
    model = str(cfg.get("model") or "").strip()
    provider = str(cfg.get("provider") or "custom")
    result: dict[str, Any] = {
        "ok": False,
        "code": "",
        "message": "",
        "channel": "user" if api_key else "none",
        "provider": provider,
        "model": model,
        "base_url": base_url,
        "api_key_mask": _mask_key(api_key),
        "latency_ms": 0,
    }
    started = time.time()
    probe = [{"role": "user", "content": "Connectivity check. Reply with OK only."}]
    try:
        if api_key and base_url and model:
            _request_user_chat(
                cfg,
                [{"role": "system", "content": "You are a connectivity check. Reply with OK."}] + probe,
                timeout=TEST_TIMEOUT,
                max_tokens=16,
            )
        elif api_key and (not base_url or not model):
            raise AIChatError("config", "请先把 Base URL 和模型名称填写完整，再测试连接。", 400)
        elif not api_key:
            if _release_mode():
                raise AIChatError(
                    "no_key",
                    "还没有填写 API Key。请填写你自己的 API Key（仅保存在本机），再点「测试连接」。",
                    400,
                )
            from app.infra import llm

            if not llm.test_channel_available():
                raise AIChatError(
                    "no_key",
                    "还没有填写 API Key，当前环境也没有可用的测试通道。请填写你自己的 API Key 后重试。",
                    400,
                )
            result["channel"] = "test"
            llm.call_messages(probe, system="You are a connectivity check. Reply with OK.", max_tokens=16, temperature=0, timeout=TEST_TIMEOUT)
        else:
            raise AIChatError("config", "请先填写 Base URL 和模型名称。", 400)
        result["ok"] = True
        result["message"] = "连接成功，模型已正常响应。"
    except AIChatError as exc:
        result["code"] = exc.code
        result["message"] = exc.message
    except Exception as exc:  # noqa: BLE001
        from app.infra import llm

        if isinstance(exc, llm.LLMError):
            result["code"] = getattr(exc, "code", "") or "upstream_error"
            result["message"] = str(exc)
        else:
            result["code"] = "unknown"
            result["message"] = "测试连接失败：%s" % str(exc)[:200]
    result["latency_ms"] = int((time.time() - started) * 1000)
    if result["ok"]:
        result["message"] = "连接成功，模型已正常响应（耗时 %d 毫秒）。" % result["latency_ms"]
    return result


def _request_user_chat(
    cfg: dict[str, Any],
    body_messages: list[dict[str, Any]],
    *,
    timeout: int = CHAT_TIMEOUT,
    max_tokens: int | None = None,
) -> str:
    """用用户自己配置的 OpenAI 兼容接口发起一次 chat/completions 请求。"""
    base_url = str(cfg.get("base_url") or "").strip().rstrip("/")
    model = str(cfg.get("model") or "").strip()
    api_key = str(cfg.get("api_key") or "").strip()
    if not api_key:
        raise AIChatError("no_key", "还没有填写 API Key。请打开「AI 接入设置」填写你自己的 API Key（仅保存在本机）。", 400)
    if not base_url or not model:
        raise AIChatError("config", "请先在「AI 接入设置」中补全 Base URL 和模型名称。", 400)
    payload: dict[str, Any] = {
        "model": model,
        "messages": body_messages,
        "temperature": float(cfg.get("temperature") if cfg.get("temperature") is not None else 0.7),
        "stream": False,
    }
    if max_tokens:
        payload["max_tokens"] = int(max_tokens)
    url = base_url if base_url.endswith("/chat/completions") else base_url + "/chat/completions"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            err_body = exc.read().decode("utf-8", "replace")
            parsed = json.loads(err_body)
            err = parsed.get("error") if isinstance(parsed, dict) else None
            if isinstance(err, dict):
                detail = str(err.get("message") or err.get("code") or "")
            elif isinstance(err, str):
                detail = err
            elif isinstance(parsed, dict) and parsed.get("message"):
                detail = str(parsed.get("message"))
            detail = detail or err_body
        except Exception:  # noqa: BLE001
            detail = ""
        raise _classify_http(exc.code, detail, api_key) from exc
    except urllib.error.URLError as exc:
        reason = exc.reason
        if isinstance(reason, (TimeoutError, OSError)) and "timed out" in str(reason).lower():
            raise AIChatError(
                "timeout",
                "模型接口响应超时（超过 %d 秒）。请检查网络后重试，或在设置中换一个更快的模型。" % timeout,
                504,
            ) from exc
        raise AIChatError(
            "network",
            "无法连接模型接口：%s。请检查 Base URL 是否正确、网络是否可用、是否需要代理。" % str(reason)[:120],
            502,
        ) from exc
    except TimeoutError as exc:
        raise AIChatError(
            "timeout",
            "模型接口响应超时（超过 %d 秒）。请检查网络后重试，或在设置中换一个更快的模型。" % timeout,
            504,
        ) from exc
    except OSError as exc:
        raise AIChatError("network", "无法连接模型接口：%s。请检查网络或 Base URL。" % str(exc)[:120], 502) from exc
    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise AIChatError(
            "bad_response",
            "模型接口返回了无法解析的内容。请确认 Base URL 指向 OpenAI 兼容接口（通常以 /v1 结尾），或更换模型。",
            502,
        ) from exc
    if isinstance(data, dict) and data.get("error"):
        err = data.get("error")
        msg = str(err.get("message") or "") if isinstance(err, dict) else str(err)
        raise AIChatError("upstream_error", "模型服务商返回错误：%s" % (msg[:200] or "未知错误"), 502)
    choices = data.get("choices") if isinstance(data, dict) else None
    if not isinstance(choices, list) or not choices:
        raise AIChatError("bad_response", "模型没有返回内容，请稍后重试或更换模型。", 502)
    message = choices[0].get("message") if isinstance(choices[0], dict) else None
    content = ""
    if isinstance(message, dict):
        content = str(message.get("content") or "")
        if not content:
            content = str(message.get("reasoning_content") or "")
    if not content.strip():
        raise AIChatError("bad_response", "模型返回了空内容，请稍后重试或更换模型。", 502)
    return content.strip()


def _call_model(
    cfg: dict[str, Any], messages: list[dict[str, Any]], extra_system: str = ""
) -> str:
    """统一调用入口：优先用户自配 Key；发行版绝不使用测试通道；测试期无 Key 时可回退测试通道。"""
    base_url = str(cfg.get("base_url") or "").strip().rstrip("/")
    model = str(cfg.get("model") or "").strip()
    api_key = str(cfg.get("api_key") or "").strip()
    system_prompt = str(cfg.get("system_prompt") or "").strip() or "你是一个乐于助人的 AI 助手，请使用与用户相同的语言回答，回答清晰、准确、简洁。"
    if extra_system:
        system_prompt = system_prompt + "\n\n" + extra_system
    if api_key:
        body_messages = [{"role": "system", "content": system_prompt}] + messages
        return _request_user_chat(cfg, body_messages, timeout=CHAT_TIMEOUT)
    from app.infra import llm

    if llm.release_mode():
        raise AIChatError(
            "no_key",
            "尚未配置 AI 接入：请打开「AI 接入设置」填写你自己的 API Key（仅保存在本机），测试连接成功后即可使用。",
            400,
        )
    if llm.test_channel_available():
        plain_messages = []
        for m in messages:
            if m.get("role") not in ("user", "assistant"):
                continue
            c = m.get("content")
            if isinstance(c, list):
                texts = [str(x.get("text") or "") for x in c if isinstance(x, dict) and x.get("type") == "text"]
                c = "\n".join(x for x in texts if x) + "\n（当前为测试通道，暂不支持图片附件，已仅发送文字）"
            plain_messages.append({"role": m.get("role"), "content": c})
        try:
            return llm.call_messages(
                plain_messages,
                system=system_prompt,
                max_tokens=1600,
                temperature=float(cfg.get("temperature") if cfg.get("temperature") is not None else 0.7),
                timeout=CHAT_TIMEOUT,
            )
        except llm.LLMError as exc:
            code = getattr(exc, "code", "") or "upstream_error"
            status = {"no_key": 400, "invalid_key": 401, "rate_limit": 429, "timeout": 504}.get(code, 502)
            raise AIChatError(code, str(exc), status) from exc
    raise AIChatError(
        "no_key",
        "尚未配置 AI 接入：请打开「AI 接入设置」填写你自己的 API Key（仅保存在本机）。",
        400,
    )


def _clean_attachments(raw: Any) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    if not isinstance(raw, list):
        return out
    for item in raw[:6]:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "附件").strip()[:120] or "附件"
        kind = "image" if str(item.get("kind") or "") == "image" else "text"
        if kind == "image":
            data_url = str(item.get("data_url") or "")
            if not data_url.startswith("data:image/"):
                continue
            if len(data_url) > 6_000_000:
                continue
            out.append({"name": name, "kind": "image", "text": "", "data_url": data_url})
        else:
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            out.append({"name": name, "kind": "text", "text": text[:15000], "data_url": ""})
    return out


_TEXT_EXTS = {
    ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml",
    ".log", ".ini", ".py", ".js", ".jsx", ".ts", ".tsx", ".html", ".htm", ".css",
    ".c", ".cpp", ".h", ".java", ".go", ".rs", ".sql", ".sh", ".bat", ".ps1",
    ".srt", ".vtt",
}
_IMAGE_EXTS = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".webp": "image/webp", ".gif": "image/gif",
}


def upload_file(name: str, data_url: str) -> dict[str, Any]:
    """解析前端 data URL：文本类抽文本，图片保留 data URL 供视觉模型读取。"""
    fname = str(name or "附件").strip()[:120] or "附件"
    raw_url = str(data_url or "")
    if not raw_url.startswith("data:"):
        raise ValueError("文件数据无效")
    m = re.match(r"^data:([^;,]*)(;base64)?,(.*)$", raw_url, re.S)
    if not m:
        raise ValueError("文件数据无效")
    mime = (m.group(1) or "").lower()
    is_b64 = bool(m.group(2))
    encoded = m.group(3)
    try:
        data = (
            base64.b64decode(encoded)
            if is_b64
            else urllib.parse.unquote_to_bytes(encoded)
        )
    except Exception as exc:  # noqa: BLE001
        raise ValueError("文件解码失败") from exc
    size = len(data)
    if size > 8 * 1024 * 1024:
        raise ValueError("文件不能超过 8MB")
    ext = "." + fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
    if ext in _IMAGE_EXTS or mime.startswith("image/"):
        if size > 4 * 1024 * 1024:
            raise ValueError("图片不能超过 4MB")
        if ext == ".svg" or mime == "image/svg+xml":
            raise ValueError("暂不支持 SVG 图片")
        img_mime = mime if mime.startswith("image/") else _IMAGE_EXTS.get(ext, "image/png")
        data_url_out = f"data:{img_mime};base64,{base64.b64encode(data).decode()}"
        return {
            "name": fname, "kind": "image", "size": size,
            "text": "", "data_url": data_url_out, "error": "",
        }
    if (
        ext in _TEXT_EXTS
        or mime.startswith("text/")
        or mime in ("application/json", "application/xml", "application/javascript")
    ):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = data.decode("gbk")
            except UnicodeDecodeError as exc:
                raise ValueError("无法识别文件编码，请转成 UTF-8 文本") from exc
        return {
            "name": fname, "kind": "text", "size": size,
            "text": text[:15000], "data_url": "", "error": "",
        }
    if ext in (".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt"):
        raise ValueError("暂不支持解析 PDF/Word/Excel/PPT，请复制文本内容粘贴，或先转为 .txt/.md")
    raise ValueError("暂不支持该文件类型，支持 txt/md/csv/json/代码等文本文件和常见图片")


def _strip_tags(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", value or ""))).strip()


def _ddg_url(href: str) -> str:
    href = html.unescape(href or "").strip()
    if "uddg=" in href:
        parsed = urllib.parse.urlparse(href)
        qs = urllib.parse.parse_qs(parsed.query)
        target = (qs.get("uddg") or [""])[0]
        if target:
            return target
    if href.startswith("//"):
        return "https:" + href
    return href


def _web_search(query: str) -> list[dict[str, str]]:
    """必应 HTML 端点联网搜索（无需 API Key），返回前 5 条结果。"""
    q = urllib.parse.quote_plus(str(query or "").strip()[:200])
    if not q:
        return []
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
        ),
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept": "text/html,application/xhtml+xml",
    }
    endpoints = [
        f"https://cn.bing.com/search?q={q}&setlang=zh-CN",
        f"https://www.bing.com/search?q={q}",
    ]
    for endpoint in endpoints:
        try:
            req = urllib.request.Request(endpoint, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            continue
        results: list[dict[str, str]] = []
        blocks = re.split(r'<li[^>]+class="[^"]*\bb_algo\b[^"]*"', raw)[1:]
        for blk in blocks:
            m = re.search(
                r'<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', blk, re.S
            )
            if not m:
                continue
            title = _strip_tags(m.group(2))
            if not title:
                continue
            sm = re.search(r'<p[^>]*>(.*?)</p>', blk, re.S)
            results.append({
                "title": title[:200],
                "url": _ddg_url(m.group(1)),
                "snippet": (_strip_tags(sm.group(1)) if sm else "")[:400],
            })
            if len(results) >= 5:
                break
        if results:
            return results
    raise RuntimeError("联网搜索暂时不可用（无法访问 Bing 搜索服务）")


def _learning_context_for_chat(word_source: str = "learned", lang: str = "en") -> str:
    try:
        if str(lang or "").strip().lower() != "en":
            # 内置词库/学习进度目前只有英语词书；其他语种不注入英语词表，避免把非英语学习者当英语学习者。
            return ""
        from app.core.config import DEFAULT_USER
        from app.core.database import connect

        con = connect()
        try:
            source = str(word_source or "learned").strip().lower()
            if source not in ("learned", "today", "none"):
                source = "learned"
            return study_service.context_prompt(con, DEFAULT_USER, source)
        finally:
            con.close()
    except Exception:  # noqa: BLE001
        return ""


def send_message(
    conv_id: str,
    content: str,
    attachments: Any = None,
    web_search: bool = False,
    word_source: str = "learned",
    lang: str = "",
    context: str = "",
    course_id: str = "",
) -> dict[str, Any]:
    text = str(content or "").strip()
    atts = _clean_attachments(attachments)
    if not text and not atts:
        raise ValueError("消息不能为空")
    if len(text) > 12000:
        text = text[:12000]
    stored_parts: list[str] = []
    if text:
        stored_parts.append(text)
    model_text = text
    for a in atts:
        if a["kind"] == "text":
            stored_parts.append(f"[附件：{a['name']}]\n{a['text']}")
            model_text += f"\n\n[附件：{a['name']}]\n{a['text']}"
        else:
            stored_parts.append(f"[图片附件：{a['name']}]")
    stored_content = "\n\n".join(stored_parts)[:12000]
    model_text = model_text.strip()[:16000] or "请阅读附件内容。"
    image_atts = [a for a in atts if a["kind"] == "image"]

    source = str(word_source or "learned").strip().lower()
    if source not in ("learned", "today", "none"):
        source = "learned"
    _LANG_NAMES = {"en": "英语", "ja": "日语", "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语"}
    lang_code = str(lang or "").strip().lower()[:8]
    if lang_code not in _LANG_NAMES:
        raise AIChatError(
            "unsupported_language",
            "当前学习语种暂不支持 AI 对话（目前支持英语、日语、韩语、法语、德语、西班牙语）。阅读、查词、复习等非 AI 功能不受影响。",
            400,
        )
    # The terminal answer must never bypass the unified course. Resolve the
    # authoritative course on the server from course_id (or the persisted
    # learning profile) instead of trusting a prompt/level supplied by the UI.
    from app.modules.ai.service import _course_binding

    course, course_level, course_context = _course_binding(lang_code, course_id)
    search_results: list[dict[str, str]] = []
    search_error = ""
    if web_search:
        query = text
        if not query:
            first_text = next((a["text"] for a in atts if a["kind"] == "text"), "")
            query = first_text[:120]
        if query:
            try:
                search_results = _web_search(query)
            except Exception as exc:  # noqa: BLE001
                search_error = str(exc)[:200]
    with _lock:
        data = _load()
        conv = next((c for c in data["conversations"] if c.get("id") == conv_id), None)
        if conv is None:
            raise LookupError("对话不存在或已删除")
        cfg = dict(data["config"])
        msgs = conv.get("messages") if isinstance(conv.get("messages"), list) else []
        history = _clean_messages(msgs)
        now = _now_iso()
        user_msg = {
            "id": uuid.uuid4().hex[:12],
            "role": "user",
            "content": stored_content,
            "created_at": now,
            "attachments": [
                {"name": a["name"], "kind": a["kind"]} for a in atts
            ],
            "web_search": bool(web_search),
            "word_source": source,
            "course_id": course["id"],
            "course_level": course_level,
            "search": search_results,
        }
        msgs.append(user_msg)
        conv["messages"] = msgs
        if not conv.get("title") or conv.get("title") == "新对话":
            title_src = text or next((a["name"] for a in atts), "")
            conv["title"] = (title_src[:24] + ("…" if len(title_src) > 24 else "")) or "新对话"
        conv["updated_at"] = now
        _save(data)
    extra_parts: list[str] = []
    extra_parts.append(
        "【当前学习语种与对话上下文】用户当前的学习语种是「%s」（语言代码 %s）。"
        "请始终以该语种完成对话、举例、出题与纠错（除非用户明确要求用其他语言或中文解释）；解释面向中文母语者。"
        "%s"
        % (
            _LANG_NAMES[lang_code],
            lang_code,
            "" if lang_code == "en" else "请勿把该学习者当成英语学习者，也不要回退成英语回答。",
        )
    )
    extra_parts.append(
        "【统一课程最终约束｜优先于上方任何自定义系统提示】\n"
        + course_context
        + "\n本次回复、提问、示例与纠错评分的目标难度固定为 "
        + course_level
        + "。若之前的自定义系统提示与本课程约束冲突，一律以本课程约束为准；"
        + "不得把难度提高到其他学段/考试，也不得改用其他年级的教材内容。"
    )
    ctx = str(context or "").strip()[:1500]
    if ctx:
        extra_parts.append("【当前页面提供的学习上下文（仅供回答参考）】" + ctx)
    learn_ctx = _learning_context_for_chat(source, lang_code)
    if learn_ctx:
        extra_parts.append(learn_ctx)
    elif source != "none" and lang_code != "en":
        extra_parts.append("【说明】内置单词范围（已学/今日）目前仅覆盖英语词书；当前语种暂无可注入的单词表，请根据用户输入与上面的上下文回答，不要编造学习进度。")
    if web_search:
        if search_results:
            lines = ["【联网搜索结果（工具返回，仅供回答参考；引用时请附上来源链接）】"]
            for i, r in enumerate(search_results, 1):
                lines.append(f"{i}. {r['title']}\n{r['url']}\n{r['snippet']}")
            extra_parts.append("\n".join(lines))
        elif search_error:
            extra_parts.append(f"【联网搜索失败：{search_error}】")
        else:
            extra_parts.append("【联网搜索未找到相关结果】")
    extra_system = "\n\n".join(extra_parts)
    if image_atts:
        current_content: Any = [{"type": "text", "text": model_text[:12000]}]
        for a in image_atts:
            current_content.append({"type": "image_url", "image_url": {"url": a["data_url"]}})
    else:
        current_content = model_text
    model_messages: list[dict[str, Any]] = history + [{"role": "user", "content": current_content}]
    try:
        try:
            reply = _call_model(cfg, model_messages, extra_system=extra_system)
        except Exception as first_exc:  # noqa: BLE001
            # 仅在“疑似模型不支持图片”时退回纯文本重试；Key 无效/余额不足/限流/超时等不重试、不掩盖
            retryable_image = isinstance(first_exc, AIChatError) and first_exc.code == "bad_request"
            if image_atts and retryable_image:
                fallback_messages: list[dict[str, Any]] = history + [
                    {
                        "role": "user",
                        "content": model_text + "\n（注：当前模型接口不支持图片，已忽略图片附件）",
                    }
                ]
                reply = _call_model(cfg, fallback_messages, extra_system=extra_system)
            else:
                raise
        # R5：校验回复语种；串语种时做一次纠正重试，仍不合格按失败处理并回滚用户消息
        from app.modules.ai import lang_guard as _lg
        reason = _lg.wrong_reason(lang_code, reply)
        if reason:
            try:
                reply = _call_model(
                    cfg,
                    model_messages,
                    extra_system=extra_system + "\n\n【上一次回复不合格】" + reason + "。这次必须严格使用" + _LANG_NAMES[lang_code] + "（" + lang_code + "）回答，不得混入其他语言。",
                )
            except Exception:
                reply = reply
            reason = _lg.wrong_reason(lang_code, reply)
            if reason:
                raise AIChatError(
                    "wrong_language",
                    "模型返回的不是%s：%s。已拦截本次回复（未保存），请重试或在「AI 接入设置」中更换模型。" % (_LANG_NAMES[lang_code], reason),
                    502,
                )
    except Exception:
        # 调用失败时回滚刚添加的用户消息，避免历史里出现重复消息
        with _lock:
            data = _load()
            conv = next((c for c in data["conversations"] if c.get("id") == conv_id), None)
            if conv is not None and isinstance(conv.get("messages"), list):
                conv["messages"] = [m for m in conv["messages"] if not (isinstance(m, dict) and m.get("id") == user_msg["id"])]
                _save(data)
        raise
    with _lock:
        data = _load()
        conv = next((c for c in data["conversations"] if c.get("id") == conv_id), None)
        if conv is None:
            raise LookupError("对话不存在或已删除")
        now = _now_iso()
        msgs = conv.get("messages") if isinstance(conv.get("messages"), list) else []
        msgs.append({"id": uuid.uuid4().hex[:12], "role": "assistant", "content": reply, "created_at": now})
        conv["messages"] = msgs
        conv["updated_at"] = now
        _save(data)
        return {"conversation": _conv_out(conv), "reply": reply}
