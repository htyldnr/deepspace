"""联网搜索（必应 HTML 端点，无需 API Key）。

供 aichat 对话与阅读生成等模块共用；搜索本身不消耗 LLM token，
只有把结果写进提示词才会产生模型费用。全部端点失败时抛 RuntimeError，
由调用方决定是否阻断（约定：搜索失败不阻断主流程）。
"""
from __future__ import annotations

import html
import re
import urllib.parse
import urllib.request

from app.core.logsetup import get_logger

log = get_logger(__name__)

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Accept": "text/html,application/xhtml+xml",
}


def _strip_tags(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", value or ""))).strip()


def _normalize_url(href: str) -> str:
    """还原搜索引擎重定向链接（uddg= 参数 / 协议相对地址）。"""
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


def web_search(query: str, limit: int = 5) -> list[dict[str, str]]:
    """必应 HTML 端点联网搜索，返回前 limit 条 {title, url, snippet}。

    - 空查询返回空列表；
    - 单条 title 截 200 字符、snippet 截 400 字符；
    - 全部端点失败抛 RuntimeError，调用方自行决定降级策略。
    """
    q = urllib.parse.quote_plus(str(query or "").strip()[:200])
    if not q:
        return []
    try:
        limit = max(1, min(int(limit), 10))
    except (TypeError, ValueError):
        limit = 5
    endpoints = [
        f"https://cn.bing.com/search?q={q}&setlang=zh-CN",
        f"https://www.bing.com/search?q={q}",
    ]
    for endpoint in endpoints:
        try:
            req = urllib.request.Request(endpoint, headers=_HEADERS, method="GET")
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8", "replace")
        except Exception as exc:  # noqa: BLE001
            log.info("[websearch] 搜索端点请求失败，换下一个端点：%s", exc)
            continue
        results: list[dict[str, str]] = []
        blocks = re.split(r'<li[^>]+class="[^"]*\bb_algo\b[^"]*"', raw)[1:]
        for blk in blocks:
            m = re.search(r'<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', blk, re.S)
            if not m:
                continue
            title = _strip_tags(m.group(2))
            if not title:
                continue
            sm = re.search(r'<p[^>]*>(.*?)</p>', blk, re.S)
            results.append({
                "title": title[:200],
                "url": _normalize_url(m.group(1)),
                "snippet": (_strip_tags(sm.group(1)) if sm else "")[:400],
            })
            if len(results) >= limit:
                break
        if results:
            return results
    raise RuntimeError("联网搜索暂时不可用（无法访问 Bing 搜索服务）")
