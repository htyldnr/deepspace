# -*- coding: utf-8 -*-
"""更新元数据检测：只读取公开 feed 并比较版本，不自动下载/执行任何文件。

更新源由应用入口或部署者通过环境变量配置：
- DEEPSPACE_UPDATE_FEED_URL：公开 JSON 清单 URL；正式入口（main.py / desktop.py）
  在未设置时注入官方公开仓库的默认清单；显式设为空字符串可关闭检测并返回 unconfigured。
- DEEPSPACE_UPDATE_CHANNEL：默认 stable，可选 stable/beta。
安全约束：生产更新源必须 HTTPS（仅本机回环地址允许 HTTP 供离线测试）；
限制重定向、响应大小与超时；严格校验清单字段、版本号、通道与 SHA-256 格式。
"""
from __future__ import annotations

import json
import os
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from typing import Any

from app.core.config import APP_VERSION, PUBLIC_UPDATE_FEED_MIRRORS, PUBLIC_UPDATE_FEED_URL

UPDATE_FEED_ENV = "DEEPSPACE_UPDATE_FEED_URL"
UPDATE_CHANNEL_ENV = "DEEPSPACE_UPDATE_CHANNEL"
UPDATE_TIMEOUT_ENV = "DEEPSPACE_UPDATE_TIMEOUT"
DEFAULT_CHANNEL = "stable"
ALLOWED_CHANNELS = ("stable", "beta")
FEED_SCHEMA_VERSION = 1
MAX_FEED_BYTES = 256 * 1024
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}
SEMVER_RE = re.compile(
    r"^v?(?P<major>0|[1-9]\d*)\.(?P<minor>0|[1-9]\d*)\.(?P<patch>0|[1-9]\d*)"
    r"(?:-(?P<pre>[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+(?P<build>[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
)
SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")


class FeedError(ValueError):
    """更新源不可达或内容不符合格式。"""


def _now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _channel() -> str:
    value = (os.environ.get(UPDATE_CHANNEL_ENV) or DEFAULT_CHANNEL).strip().lower() or DEFAULT_CHANNEL
    return value


def _feed_url() -> str:
    return (os.environ.get(UPDATE_FEED_ENV) or "").strip()


def _feed_candidates() -> list[str]:
    """返回本次检测依次尝试的清单地址。

    只有使用官方默认源时才附带 CDN 镜像；管理员或测试显式设置的其他地址
    必须原样单独使用，避免配置了内网/预发源却悄悄读到线上版本。
    """
    url = _feed_url()
    if not url:
        return []
    if url != PUBLIC_UPDATE_FEED_URL:
        return [url]
    candidates = [url]
    for mirror in PUBLIC_UPDATE_FEED_MIRRORS:
        if mirror and mirror not in candidates:
            candidates.append(mirror)
    return candidates


def _feed_host(url: str) -> str:
    try:
        parsed = urllib.parse.urlsplit(url)
        return parsed.hostname or ""
    except ValueError:
        return ""


def _validate_url(url: str, *, field: str = "更新源地址") -> str:
    try:
        parsed = urllib.parse.urlsplit(url)
    except ValueError as exc:
        raise FeedError(f"{field}格式无效") from exc
    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").lower()
    if scheme not in ("https", "http") or not host:
        raise FeedError(f"{field}必须是以 https:// 开头的完整 URL")
    if scheme == "http" and host not in LOOPBACK_HOSTS:
        raise FeedError(f"{field}必须使用 HTTPS（仅本机回环测试地址允许 HTTP）")
    if parsed.username or parsed.password:
        raise FeedError(f"{field}不能包含用户名或密码")
    return url


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        _validate_url(newurl, field="更新源重定向地址")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def normalize_version(value: str) -> str:
    text = str(value or "").strip()
    if not SEMVER_RE.match(text):
        raise FeedError(f"版本号格式无效：{text!r}（应类似 0.3.0 或 0.3.0-beta.1）")
    return text[1:] if text.startswith("v") else text


def _version_key(value: str) -> tuple[Any, ...]:
    normalized = normalize_version(value)
    match = SEMVER_RE.match(normalized)
    assert match is not None
    pre = match.group("pre")
    if pre is None:
        # 正式版高于同主次补丁的预发布版
        return (int(match.group("major")), int(match.group("minor")), int(match.group("patch")), 1, ())
    identifiers: list[tuple[int, Any]] = []
    for part in pre.split("."):
        if part.isdigit():
            identifiers.append((0, int(part)))
        else:
            identifiers.append((1, part.lower()))
    return (int(match.group("major")), int(match.group("minor")), int(match.group("patch")), 0, tuple(identifiers))


def compare_versions(left: str, right: str) -> int:
    a, b = _version_key(left), _version_key(right)
    return (a > b) - (a < b)


def update_info() -> dict[str, Any]:
    channel = _channel()
    url = _feed_url()
    message = ""
    configured = bool(url)
    if not configured:
        message = "尚未配置更新源；当前只能查看版本，无法在线检查更新。"
    elif channel not in ALLOWED_CHANNELS:
        message = f"更新通道配置无效：{channel!r}（仅支持 stable / beta）"
    else:
        try:
            _validate_url(url)
            message = "更新源已配置；点击“检查更新”会联网读取公开版本清单。"
        except FeedError as exc:
            message = str(exc)
            configured = False
    return {
        "current_version": APP_VERSION,
        "channel": channel,
        "feed_configured": configured,
        "feed_host": _feed_host(url) if configured else "",
        "status": "ok" if configured else "unconfigured",
        "message": message,
        "official_signing_configured": False,
    }


def _safe_text(value: Any, field: str, max_len: int, *, required: bool = False) -> str:
    if value is None:
        if required:
            raise FeedError(f"更新清单缺少必填字段：{field}")
        return ""
    if not isinstance(value, str):
        raise FeedError(f"更新清单字段 {field} 应为字符串")
    text = value.strip()
    if required and not text:
        raise FeedError(f"更新清单缺少必填字段：{field}")
    if len(text) > max_len:
        raise FeedError(f"更新清单字段 {field} 过长（上限 {max_len} 字符）")
    return text


def validate_feed(data: Any, expected_channel: str) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise FeedError("更新清单根节点应为 JSON 对象")
    schema = data.get("schema")
    if schema != FEED_SCHEMA_VERSION:
        raise FeedError(f"不支持的更新清单 schema：{schema!r}（当前支持 {FEED_SCHEMA_VERSION}）")
    channel = _safe_text(data.get("channel"), "channel", 16, required=True).lower()
    if channel not in ALLOWED_CHANNELS:
        raise FeedError(f"更新清单 channel 无效：{channel!r}")
    if expected_channel not in ALLOWED_CHANNELS:
        raise FeedError(f"本机更新通道配置无效：{expected_channel!r}")
    if channel != expected_channel:
        raise FeedError(f"更新清单通道（{channel}）与本机配置通道（{expected_channel}）不一致")
    latest = normalize_version(_safe_text(data.get("latest"), "latest", 64, required=True))
    published_at = _safe_text(data.get("published_at"), "published_at", 64) or None
    notes = _safe_text(data.get("release_notes"), "release_notes", 8000)
    release_url = _safe_text(data.get("release_url"), "release_url", 2000)
    if release_url:
        try:
            parsed = urllib.parse.urlsplit(release_url)
        except ValueError as exc:
            raise FeedError("release_url 格式无效") from exc
        if parsed.scheme.lower() not in ("https", "http") or not parsed.hostname:
            raise FeedError("release_url 必须是完整的 http(s) URL")
        if parsed.scheme.lower() == "http" and parsed.hostname.lower() not in LOOPBACK_HOSTS:
            raise FeedError("release_url 必须使用 HTTPS（仅本机回环测试地址允许 HTTP）")
    minimum = None
    raw_min = data.get("minimum_supported_version")
    if raw_min not in (None, ""):
        minimum = normalize_version(_safe_text(raw_min, "minimum_supported_version", 64))
        if compare_versions(minimum, latest) > 0:
            raise FeedError("minimum_supported_version 不能高于 latest")
    required_raw = data.get("required", False)
    if not isinstance(required_raw, bool):
        raise FeedError("更新清单字段 required 应为布尔值")

    raw_assets = data.get("assets", [])
    if not isinstance(raw_assets, list):
        raise FeedError("更新清单字段 assets 应为数组")
    if len(raw_assets) > 30:
        raise FeedError("更新清单 assets 数量过多（上限 30）")
    assets: list[dict[str, Any]] = []
    for idx, raw in enumerate(raw_assets):
        if not isinstance(raw, dict):
            raise FeedError(f"assets[{idx}] 应为对象")
        platform = _safe_text(raw.get("platform"), f"assets[{idx}].platform", 64, required=True).lower()
        kind = (_safe_text(raw.get("kind"), f"assets[{idx}].kind", 32) or "installer").lower()
        name = _safe_text(raw.get("name"), f"assets[{idx}].name", 160)
        url_raw = _safe_text(raw.get("url"), f"assets[{idx}].url", 2000, required=True)
        # 下载资产允许与更新源不同的主机，但同样只允许 HTTPS（或本机回环测试）
        _validate_url(url_raw, field=f"assets[{idx}].url")
        digest = _safe_text(raw.get("sha256"), f"assets[{idx}].sha256", 64, required=True).lower()
        if not SHA256_RE.match(digest):
            raise FeedError(f"assets[{idx}].sha256 应为 64 位十六进制字符串")
        size = raw.get("size", 0)
        if not isinstance(size, int) or isinstance(size, bool) or size < 0:
            raise FeedError(f"assets[{idx}].size 应为非负整数")
        if not name:
            name = os.path.basename(urllib.parse.urlsplit(url_raw).path) or "download"
        assets.append(
            {
                "platform": platform,
                "kind": kind,
                "name": name,
                "url": url_raw,
                "sha256": digest,
                "size": size,
            }
        )
    return {
        "schema": FEED_SCHEMA_VERSION,
        "channel": channel,
        "latest_version": latest,
        "published_at": published_at,
        "release_notes": notes,
        "release_url": release_url,
        "minimum_supported_version": minimum,
        "required": required_raw,
        "assets": assets,
    }


def _fetch_feed(url: str) -> Any:
    _validate_url(url)
    timeout_text = (os.environ.get(UPDATE_TIMEOUT_ENV) or "5").strip()
    try:
        timeout = max(0.2, min(float(timeout_text), 30.0))
    except ValueError:
        timeout = 5.0
    # GitHub Contents API 默认返回带 base64 的包装 JSON；请求 raw 媒体类型
    # 才能拿到与静态 feed.json 完全相同的正文，继续走同一套校验。
    accept = (
        "application/vnd.github.raw+json"
        if _feed_host(url) == "api.github.com"
        else "application/json"
    )
    request = urllib.request.Request(
        url,
        headers={
            "Accept": accept,
            "User-Agent": f"DeepSpace/{APP_VERSION} (update-check)",
            "Cache-Control": "no-cache",
        },
    )
    opener = urllib.request.build_opener(_SafeRedirectHandler())
    try:
        with opener.open(request, timeout=timeout) as response:
            final_url = response.geturl()
            _validate_url(final_url, field="更新源最终地址")
            status = getattr(response, "status", 200)
            if status != 200:
                raise FeedError(f"更新源返回 HTTP {status}")
            length = response.headers.get("Content-Length")
            if length and length.isdigit() and int(length) > MAX_FEED_BYTES:
                raise FeedError("更新清单响应体积超出上限（256 KB）")
            body = response.read(MAX_FEED_BYTES + 1)
            if len(body) > MAX_FEED_BYTES:
                raise FeedError("更新清单响应体积超出上限（256 KB）")
    except FeedError:
        raise
    except urllib.error.HTTPError as exc:
        raise FeedError(f"更新源返回 HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        reason = exc.reason
        if isinstance(reason, (TimeoutError, socket.timeout)):
            raise FeedError("连接更新源超时，请检查网络后重试") from exc
        raise FeedError(f"无法连接更新源：{reason}") from exc
    except (TimeoutError, socket.timeout) as exc:
        raise FeedError("连接更新源超时，请检查网络后重试") from exc
    except OSError as exc:
        raise FeedError(f"读取更新源失败：{exc}") from exc
    try:
        return json.loads(body.decode("utf-8-sig"))
    except Exception as exc:
        raise FeedError("更新源返回的不是有效的 UTF-8 JSON 清单") from exc


def check_update() -> dict[str, Any]:
    current = APP_VERSION
    channel = _channel()
    checked_at = _now()
    base: dict[str, Any] = {
        "status": "error",
        "current_version": current,
        "channel": channel,
        "latest_version": None,
        "update_available": False,
        "update_required": False,
        "published_at": None,
        "release_notes": "",
        "release_url": "",
        "minimum_supported_version": None,
        "assets": [],
        "checked_at": checked_at,
        "message": "",
        "feed_host": "",
        "warnings": [],
    }
    candidates = _feed_candidates()
    if not candidates:
        base["status"] = "unconfigured"
        base["message"] = "未配置更新源，无法检查更新；请由发布方或管理员设置 DEEPSPACE_UPDATE_FEED_URL。"
        return base
    if channel not in ALLOWED_CHANNELS:
        base["message"] = f"本机更新通道配置无效：{channel!r}（仅支持 stable / beta）"
        return base
    base["feed_host"] = _feed_host(candidates[0])
    errors: list[str] = []
    feed: dict[str, Any] | None = None
    for index, candidate in enumerate(candidates):
        try:
            feed = validate_feed(_fetch_feed(candidate), channel)
            base["feed_host"] = _feed_host(candidate)
            if index > 0:
                base["warnings"].append("主更新源暂时不可用，本次已通过备用镜像读取更新清单。")
            break
        except FeedError as exc:
            errors.append(str(exc))
    if feed is None:
        base["message"] = errors[0] if errors else "更新源不可用"
        if len(errors) > 1:
            base["message"] += "；备用更新源也不可用"
        return base
    latest = feed["latest_version"]
    cmp = compare_versions(latest, current)
    available = cmp > 0
    required = bool(feed["required"]) or (
        feed["minimum_supported_version"] is not None
        and compare_versions(current, feed["minimum_supported_version"]) < 0
    )
    base.update(
        {
            "status": "update_available" if available else "up_to_date",
            "latest_version": latest,
            "update_available": available,
            "update_required": bool(required and available),
            "published_at": feed["published_at"],
            "release_notes": feed["release_notes"],
            "release_url": feed["release_url"],
            "minimum_supported_version": feed["minimum_supported_version"],
            "assets": feed["assets"],
        }
    )
    if available:
        base["message"] = (
            f"发现新版本 {latest}（当前 {current}），建议先备份数据再升级。"
        )
        if base["update_required"]:
            base["message"] = f"当前版本 {current} 已低于最低支持版本，请先备份数据并尽快升级到 {latest}。"
    elif cmp < 0:
        base["message"] = f"当前版本 {current} 高于更新源最新版本 {latest}（开发/预发布版本）。"
    else:
        base["message"] = f"当前已是最新版本 {current}。"
    return base
