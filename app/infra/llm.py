# -*- coding: utf-8 -*-
"""统一的大模型调用封装（AI 辅助模块 + 通用 ai-chat 共用）。

通道优先级：
1. **用户自配 API Key（发行版唯一通道）**：来自本机 ``data/aichat.json``（由
   「AI 接入设置」写入，仅保存在本机）；按 OpenAI 兼容的 ``/chat/completions`` 调用，
   Base URL / 模型 / 服务商由用户选择。Key 只在内存中使用，不写日志、不返回给前端。
2. **测试通道（仅开发/测试期，发行版禁用）**：当发行版关闭（非 PyInstaller 打包且未设置
   ``DEEPSPACE_RELEASE=1``）且用户未配置 Key 时，回退到现有可用通道：
   - 环境变量 ``DS_AI_AUTH_TOKEN`` / ``DSH_AUTH_TOKEN``（Anthropic Messages 兼容端点；
     ``DS_AI_BASE_URL`` / ``DS_AI_MODEL`` 可覆盖），
   - 本机 ``~/.dsh/.credentials.yaml`` 中的 deepseek-account token（``x-dsh-auth-token``），
   - 环境变量 ``DEEPSEEK_API_KEY``（``x-api-key``）。
   发行版（``sys.frozen`` 或 ``DEEPSPACE_RELEASE=1``）完全忽略以上凭据与环境变量，因此
   干净用户环境不会被引导去登录 DSH。

模型调用失败时统一抛出 :class:`LLMError`，带中文人话提示与 ``code``（no_key / invalid_key /
insufficient_balance / rate_limit / upstream_error / timeout / network / bad_response）。
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


class LLMError(RuntimeError):
    """模型调用 / 解析失败；``code`` 供路由与前端区分错误类别。"""

    def __init__(self, message: str, *, code: str = "upstream_error", status_code: int = 502):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


DEFAULT_BASE = "https://api.deepseek.com/anthropic"
DEFAULT_MODEL = "deepseek-chat"
ANTHROPIC_VERSION = "2023-06-01"
TIMEOUT = 90


def _env_timeout(name: str, default: int) -> int:
    try:
        value = int(str(os.environ.get(name) or "").strip())
        return max(3, min(300, value)) if value else default
    except ValueError:
        return default


def release_mode() -> bool:
    """是否发行版环境：打包后的 exe，或显式 DEEPSPACE_RELEASE=1（测试/验证用）。"""
    if getattr(sys, "frozen", False):
        return True
    flag = str(os.environ.get("DEEPSPACE_RELEASE") or "").strip().lower()
    return flag in ("1", "true", "yes", "on")


def is_test_channel_allowed() -> bool:
    return not release_mode()


# ---------------------------------------------------------------------------
# 用户自配配置（data/aichat.json，唯一来源）
# ---------------------------------------------------------------------------

def user_llm_config() -> dict[str, str]:
    """读取用户自配的接入配置；任何异常都视为未配置，不阻断主流程。"""
    try:
        from app.modules.aichat import service as aichat_service

        with aichat_service._lock:  # noqa: SLF001 - 同应用内的本机 JSON 配置
            cfg = dict(aichat_service._load().get("config") or {})  # noqa: SLF001
    except Exception:  # noqa: BLE001
        return {"api_key": "", "base_url": "", "model": "", "provider": ""}
    return {
        "api_key": str(cfg.get("api_key") or "").strip(),
        "base_url": str(cfg.get("base_url") or "").strip().rstrip("/"),
        "model": str(cfg.get("model") or "").strip(),
        "provider": str(cfg.get("provider") or "custom").strip(),
    }


# ---------------------------------------------------------------------------
# 测试通道（仅非发行版）
# ---------------------------------------------------------------------------

def _read_credentials_file() -> Path | None:
    env = os.environ.get("DSH_CREDENTIALS_FILE")
    candidates = [Path(env)] if env else []
    home = Path.home()
    candidates.append(home / ".dsh" / ".credentials.yaml")
    for p in candidates:
        try:
            if p.is_file():
                return p
        except OSError:
            continue
    return None


def _token_from_yaml(text: str) -> str:
    """从 credentials.yaml 文本提取 deepseek-account-platform/default 的 token。

    不依赖 PyYAML；按缩进块解析。
    """
    lines = text.splitlines()
    in_account = False
    account_indent = -1
    in_payload = False
    payload_indent = -1
    for raw in lines:
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        indent = len(raw) - len(raw.lstrip(" "))
        line = raw.strip()
        if line.startswith("deepseek-account-platform/default:"):
            in_account = True
            account_indent = indent
            in_payload = False
            continue
        if in_account and indent <= account_indent:
            in_account = False
            in_payload = False
            continue
        if in_account:
            if line.startswith("payload:"):
                in_payload = True
                payload_indent = indent
                continue
            if in_payload and line.startswith("token:"):
                val = line.split(":", 1)[1].strip().strip("\"'")
                if val:
                    return val
            if in_payload and indent <= payload_indent and not line.startswith("version:") and not line.startswith("token:"):
                in_payload = False
    m = re.search(r"deepseek-account-platform/default:[\s\S]{0,400}?^\s*token:\s*(\S+)", text, flags=re.M)
    return m.group(1).strip("\"'") if m else ""


def _test_channel_config() -> dict[str, str] | None:
    """解析测试期可用通道；没有则返回 None。发行版下永远返回 None。"""
    if release_mode():
        return None
    token = (os.environ.get("DS_AI_AUTH_TOKEN") or os.environ.get("DSH_AUTH_TOKEN") or "").strip()
    if not token:
        p = _read_credentials_file()
        if p is not None:
            try:
                token = _token_from_yaml(p.read_text(encoding="utf-8"))
            except OSError:
                token = ""
    base = (os.environ.get("DS_AI_BASE_URL") or DEFAULT_BASE).rstrip("/")
    model = (os.environ.get("DS_AI_MODEL") or DEFAULT_MODEL).strip()
    if token:
        return {"channel": "test", "auth": "account:" + token, "base_url": base, "model": model}
    api_key = (os.environ.get("DEEPSEEK_API_KEY") or "").strip()
    if api_key:
        return {"channel": "test", "auth": "api-key:" + api_key, "base_url": base, "model": model}
    return None


def test_channel_status() -> dict[str, Any]:
    """测试通道是否可用（不外泄任何凭据）。"""
    try:
        cfg = _test_channel_config()
    except Exception:  # noqa: BLE001
        cfg = None
    if not cfg:
        return {"ready": False, "provider": "none"}
    provider = "deepseek-account" if cfg["auth"].startswith("account:") else "deepseek-api-key"
    return {"ready": True, "provider": provider}


def test_channel_available() -> bool:
    return bool(test_channel_status().get("ready"))


def _resolve_config() -> tuple[str, str, str]:
    """兼容旧调用：返回 (base_url, model, auth)。用户配置优先，其次是测试通道。"""
    resolved = _resolve()
    return resolved["base_url"], resolved["model"], resolved["auth"]


def _resolve() -> dict[str, str]:
    user = user_llm_config()
    if user["api_key"] and user["base_url"] and user["model"]:
        return {
            "channel": "user",
            "auth": "bearer:" + user["api_key"],
            "base_url": user["base_url"],
            "model": user["model"],
            "provider": "user-configured",
        }
    if release_mode():
        raise LLMError(
            "尚未配置 AI 接入：请打开「AI 接入设置」填写你自己的 API Key（仅保存在本机），测试连接成功后即可使用。",
            code="no_key",
            status_code=400,
        )
    cfg = _test_channel_config()
    if cfg:
        return {
            "channel": "test",
            "auth": cfg["auth"],
            "base_url": cfg["base_url"],
            "model": cfg["model"],
            "provider": "deepseek-account" if cfg["auth"].startswith("account:") else "deepseek-api-key",
        }
    raise LLMError(
        "尚未配置 AI 接入：请打开「AI 接入设置」填写你自己的 API Key（仅保存在本机）。"
        "（当前是测试/开发环境，也可以登录 DSH 或设置测试用环境变量后使用测试通道；发行版不会读取这些凭据。）",
        code="no_key",
        status_code=400,
    )


def status() -> dict[str, Any]:
    """返回前端展示用的状态（不返回任何 token / key）。"""
    release = release_mode()
    test_ready = (not release) and test_channel_available()
    try:
        info = _resolve()
    except LLMError as exc:
        return {
            "ready": False,
            "model": DEFAULT_MODEL,
            "provider": "none",
            "base_url": "",
            "error": str(exc),
            "channel": "none",
            "release": release,
            "test_channel_available": test_ready,
            "code": getattr(exc, "code", "no_key"),
        }
    return {
        "ready": True,
        "model": info["model"],
        "provider": info["provider"],
        "base_url": info["base_url"],
        "error": "",
        "channel": info["channel"],
        "release": release,
        "test_channel_available": test_ready,
        "code": "",
    }


def messages_url(base_url: str) -> str:
    b = base_url.rstrip("/")
    if b.endswith("/v1/messages"):
        return b
    if b.endswith("/v1"):
        return b + "/messages"
    return b + "/v1/messages"


def chat_url(base_url: str) -> str:
    b = base_url.rstrip("/")
    if b.endswith("/chat/completions"):
        return b
    return b + "/chat/completions"


def _sanitize(text: str, *secrets: str) -> str:
    out = str(text or "")
    for s in secrets:
        if s:
            out = out.replace(s, "***")
    return out


def _http_error(status: int, detail: str, *, channel: str, secrets: tuple[str, ...] = ()) -> LLMError:
    """把上游 HTTP 错误翻译为中文人话提示。"""
    text = _sanitize(detail, *secrets)
    low = text.lower()
    short = re.sub(r"\s+", " ", text).strip()[:220]
    if channel == "test":
        if status in (401, 403):
            return LLMError(
                "测试通道凭据无效或已过期（HTTP %d）。请重新登录 DSH、更新测试环境变量，或在「AI 接入设置」改用你自己的 API Key。"
                % status,
                code="invalid_key",
                status_code=401,
            )
    if status in (401, 403):
        return LLMError(
            "API Key 无效或没有权限（HTTP %d）。请检查 Key 是否填错、已过期或被服务商收回，修改后点「测试连接」重试。" % status,
            code="invalid_key",
            status_code=401,
        )
    if status == 402 or any(
        k in low
        for k in ("insufficient balance", "insufficient_quota", "insufficient quota", "balance not enough", "余额不足", "欠费")
    ):
        return LLMError(
            "账户余额不足或额度已用完（HTTP %d）。请到服务商控制台充值，或更换一个有余额的 API Key 后重试。" % status,
            code="insufficient_balance",
            status_code=402,
        )
    if status == 429:
        return LLMError(
            "请求太频繁或额度受限（HTTP 429）。请稍等片刻后重试；若一直出现，请检查服务商套餐额度或更换 Key。",
            code="rate_limit",
            status_code=429,
        )
    if status == 400:
        return LLMError(
            "请求被服务商拒绝（HTTP 400）：%s。%s"
            % (short or "参数错误", "请检查模型名称是否正确、该 Key 是否有此模型权限。" if channel == "user" else "测试通道不接受当前请求。"),
            code="bad_request",
            status_code=400,
        )
    if status == 404:
        return LLMError(
            "接口地址或模型不存在（HTTP 404）。请检查 Base URL 是否填写正确（通常以 /v1 结尾）以及模型名称。",
            code="not_found",
            status_code=502,
        )
    if status >= 500:
        return LLMError(
            "模型服务商暂时出错（HTTP %d）。请稍后重试，或更换模型/服务商。" % status,
            code="upstream_error",
            status_code=502,
        )
    return LLMError(
        "模型接口返回错误（HTTP %d）：%s。请检查 AI 接入设置后重试。" % (status, short or "未知错误"),
        code="upstream_error",
        status_code=502,
    )


class ChatTransportError(RuntimeError):
    """chat/completions 传输层失败：HTTP 状态、超时、网络、坏响应。

    只携带结构化事实（code/status/detail/seconds）与已组装的网络类文案；
    HTTP 分类与超时话术由调用方按自己的错误类型翻译，保证各模块文案不变。
    """

    def __init__(
        self,
        code: str,
        message: str = "",
        *,
        status: int = 0,
        detail: str = "",
        seconds: int = 0,
    ) -> None:
        super().__init__(message or detail or code)
        self.code = code
        self.status = status
        self.detail = detail
        self.seconds = seconds


def post_chat_json(
    body: dict[str, Any],
    *,
    url: str,
    api_key: str,
    timeout: int,
) -> str:
    """POST OpenAI 兼容 chat/completions 并取回首条消息文本。

    只负责传输与解包：Request 构造、HTTP 读取、错误体解析、JSON 解包、content 提取。
    失败抛 ChatTransportError（detail/reason 已脱敏并截断）；HTTP 分类、超时文案、
    错误类型（LLMError / AIChatError）由调用方翻译，确保各模块用户可见文案不变。
    """
    req = urllib.request.Request(
        url,
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": "Bearer " + api_key,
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
                detail = str(err.get("message") or err.get("code") or "") or err_body
            elif isinstance(err, str):
                detail = err or err_body
            elif isinstance(parsed, dict) and parsed.get("message"):
                detail = str(parsed.get("message"))
            else:
                detail = err_body
        except Exception:  # noqa: BLE001
            detail = ""
        raise ChatTransportError(
            "http",
            status=int(exc.code),
            detail=_sanitize(detail, api_key)[:600],
        ) from exc
    except urllib.error.URLError as exc:
        reason = exc.reason
        if isinstance(reason, (TimeoutError, OSError)) and (
            "timed out" in str(reason).lower() or "timeout" in str(reason).lower()
        ):
            raise ChatTransportError("timeout", seconds=timeout) from exc
        raise ChatTransportError(
            "network",
            "无法连接模型接口：%s。请检查 Base URL 是否正确、网络是否可用、是否需要代理。"
            % _sanitize(str(reason), api_key)[:120],
        ) from exc
    except TimeoutError as exc:
        raise ChatTransportError("timeout", seconds=timeout) from exc
    except OSError as exc:
        raise ChatTransportError(
            "network",
            "无法连接模型接口：%s。请检查网络或 Base URL。" % _sanitize(str(exc), api_key)[:120],
        ) from exc
    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise ChatTransportError(
            "bad_response",
            "模型接口返回了无法解析的内容。请确认 Base URL 指向 OpenAI 兼容接口（通常以 /v1 结尾），或更换模型。",
        ) from exc
    if isinstance(data, dict) and data.get("error"):
        err = data.get("error")
        msg = str(err.get("message") or "") if isinstance(err, dict) else str(err)
        raise ChatTransportError(
            "upstream_error",
            "模型服务商返回错误：%s" % (_sanitize(msg, api_key)[:200] or "未知错误"),
        )
    choices = data.get("choices") if isinstance(data, dict) else None
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        raise ChatTransportError("bad_response", "模型没有返回内容，请稍后重试或更换模型。")
    message = choices[0].get("message")
    content: Any = None
    if isinstance(message, dict):
        content = message.get("content")
        if isinstance(content, list):
            content = "".join(
                str(part.get("text") or "") for part in content if isinstance(part, dict) and part.get("type") in ("text", "output_text", None)
            )
        if not content:
            content = message.get("reasoning_content")
    text = str(content or "").strip()
    if not text:
        raise ChatTransportError("bad_response", "模型返回了空内容，请稍后重试或更换模型。")
    return text


def _call_user(
    info: dict[str, str],
    messages: list[dict[str, Any]],
    *,
    system: str,
    max_tokens: int,
    temperature: float,
    model: str | None,
    timeout: int,
) -> str:
    api_key = info["auth"][len("bearer:"):]
    body_messages: list[dict[str, Any]] = []
    if system:
        body_messages.append({"role": "system", "content": system})
    for m in messages:
        role = str(m.get("role") or "user")
        body_messages.append({"role": role if role in ("user", "assistant", "system") else "user", "content": m.get("content")})
    body = {
        "model": model or info["model"],
        "messages": body_messages,
        "max_tokens": int(max_tokens),
        "temperature": float(temperature),
        "stream": False,
    }
    try:
        return post_chat_json(body, url=chat_url(info["base_url"]), api_key=api_key, timeout=timeout)
    except ChatTransportError as exc:
        if exc.code == "timeout":
            raise LLMError(
                "模型接口响应超时（超过 %d 秒）。请检查网络后重试，或在 AI 接入设置中换一个更快的模型。" % timeout,
                code="timeout",
                status_code=504,
            ) from exc
        if exc.code == "network":
            raise LLMError(str(exc), code="network", status_code=502) from exc
        if exc.code in ("bad_response", "upstream_error"):
            raise LLMError(str(exc), code=exc.code) from exc
        raise _http_error(exc.status, exc.detail, channel="user", secrets=(api_key,)) from exc


def _call_test(
    info: dict[str, str],
    messages: list[dict[str, Any]],
    *,
    system: str,
    max_tokens: int,
    temperature: float,
    model: str | None,
    timeout: int,
) -> str:
    auth = info["auth"]
    secret = auth.split(":", 1)[1] if ":" in auth else ""
    body: dict[str, Any] = {
        "model": model or info["model"],
        "max_tokens": int(max_tokens),
        "temperature": float(temperature),
        "messages": messages,
    }
    if system:
        body["system"] = system
    headers = {
        "Content-Type": "application/json",
        "anthropic-version": ANTHROPIC_VERSION,
    }
    if auth.startswith("account:"):
        headers["x-dsh-auth-token"] = secret
    else:
        headers["x-api-key"] = secret
    req = urllib.request.Request(
        messages_url(info["base_url"]),
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="replace")[:600]
        except Exception:  # noqa: BLE001
            pass
        raise _http_error(exc.code, detail or str(exc.reason or ""), channel="test", secrets=(secret,)) from exc
    except urllib.error.URLError as exc:
        reason = exc.reason
        if isinstance(reason, (TimeoutError, OSError)) and ("timed out" in str(reason).lower() or "timeout" in str(reason).lower()):
            raise LLMError(
                "模型接口响应超时（超过 %d 秒）。请检查网络后重试。" % timeout,
                code="timeout",
                status_code=504,
            ) from exc
        raise LLMError("无法连接模型接口：%s。请检查网络是否可用、是否需要代理。" % _sanitize(str(reason), secret)[:120], code="network") from exc
    except TimeoutError as exc:
        raise LLMError("模型接口响应超时（超过 %d 秒）。请检查网络后重试。" % timeout, code="timeout", status_code=504) from exc
    except OSError as exc:
        raise LLMError("无法连接模型接口：%s。请检查网络。" % _sanitize(str(exc), secret)[:120], code="network") from exc
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise LLMError("模型接口返回非 JSON 内容，测试通道可能不可用。", code="bad_response") from exc
    if isinstance(data, dict) and data.get("type") == "error":
        err = data.get("error") or {}
        raise LLMError(
            "模型返回错误：%s" % _sanitize(str(err.get("message") or err.get("type") or "unknown"), secret)[:200],
            code="upstream_error",
        )
    content = data.get("content") if isinstance(data, dict) else None
    parts: list[str] = []
    if isinstance(content, list):
        for block in content:
            if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
                parts.append(block["text"])
    elif isinstance(content, str):
        parts.append(content)
    text = "".join(parts).strip()
    if not text:
        raise LLMError("模型没有返回文本内容", code="bad_response")
    return text


def call_messages(
    messages: list[dict[str, Any]],
    *,
    system: str = "",
    max_tokens: int = 1600,
    temperature: float = 0.7,
    model: str | None = None,
    timeout: int | None = None,
) -> str:
    """调用模型并返回文本。用户自配为 OpenAI 兼容；测试通道为 Anthropic Messages 兼容。"""
    info = _resolve()
    effective_timeout = int(timeout if timeout is not None else _env_timeout("DEEPSPACE_AI_TIMEOUT", TIMEOUT))
    if info["channel"] == "user":
        return _call_user(
            info,
            messages,
            system=system,
            max_tokens=max_tokens,
            temperature=temperature,
            model=model,
            timeout=effective_timeout,
        )
    return _call_test(
        info,
        messages,
        system=system,
        max_tokens=max_tokens,
        temperature=temperature,
        model=model,
        timeout=effective_timeout,
    )


def extract_json(text: str) -> Any:
    """从模型输出中尽量可靠地提取 JSON 对象/数组。"""
    s = (text or "").strip()
    s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.I)
    s = re.sub(r"\s*```$", "", s)
    starts = [i for i in (s.find("{"), s.find("[")) if i != -1]
    if starts:
        s = s[min(starts):]
    dec = json.JSONDecoder()
    try:
        obj, _ = dec.raw_decode(s)
        return obj
    except json.JSONDecodeError:
        pass
    for end_ch in ("}", "]"):
        idx = s.rfind(end_ch)
        if idx > 0:
            try:
                return json.loads(s[: idx + 1])
            except json.JSONDecodeError:
                continue
    raise LLMError("模型输出格式不符合要求（不是合法 JSON），已自动重试仍失败，请重试一次或更换模型。", code="bad_json")


_NON_RETRYABLE = {"invalid_key", "no_key", "insufficient_balance", "rate_limit", "timeout", "network", "bad_request", "not_found"}


def complete_json(
    system: str,
    user: str,
    *,
    max_tokens: int = 1600,
    temperature: float = 0.6,
    attempts: int = 2,
    timeout: int | None = None,
) -> Any:
    """调用模型并解析 JSON；JSON 格式错误或 5xx 时自动重试，其余错误立即返回明确提示。"""
    last_err: LLMError | None = None
    for i in range(max(1, attempts)):
        try:
            text = call_messages(
                [
                    {
                        "role": "user",
                        "content": user
                        if i == 0
                        else user
                        + "\n\n上一轮输出无法解析为 JSON，请只输出严格合法的 JSON 对象，不要 Markdown 代码块或解释文字。",
                    }
                ],
                system=system,
                max_tokens=max_tokens,
                temperature=temperature,
                timeout=timeout,
            )
            return extract_json(text)
        except LLMError as exc:
            last_err = exc
            if exc.code in _NON_RETRYABLE:
                raise
            if i + 1 < attempts:
                time.sleep(0.6)
    if last_err is not None:
        raise last_err
    raise LLMError("模型调用失败", code="upstream_error")
