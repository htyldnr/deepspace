# -*- coding: utf-8 -*-
"""FastAPI 应用入口：建 app + 注册系统路由与业务模块路由 + 挂静态目录。

目录约定（参考生产项目 app/common、app/core、app/infra、app/modules）：
- app/common/     跨模块通用工具（JSON 等）
- app/core/       配置、数据库、系统路由（健康检查与页面入口）
- app/infra/      外部能力适配（语音合成 / 语音识别）
- app/modules/    业务模块，每个模块一个子包，内部固定：
    models.py      数据结构
    repository.py  数据访问（SQL）
    service.py     业务逻辑
    schemas.py     接口请求/响应模型
    router.py      HTTP 路由
"""
from __future__ import annotations

import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.requests import Request

from app.core.config import (
    APP_VERSION,
    WEB_DIR,
    apply_public_update_defaults,
    ensure_runtime_data,
    pick_free_port,
)
from app.core import system

# 在线检测更新默认读取官方公开仓库的稳定版清单（环境变量未显式设置时）。
apply_public_update_defaults()

# 迁移前先确保数据目录与初始数据库就位（便携版首次启动会从 seed_data 复制）
ensure_runtime_data()

from app.core.database import migrate  # noqa: E402
from app.modules.aichat.router import router as aichat_router  # noqa: E402
from app.modules.ai.router import router as ai_router  # noqa: E402
from app.modules.ai.workbench_router import router as ai_workbench_router  # noqa: E402
from app.modules.grammar.router import router as grammar_router  # noqa: E402
from app.modules.learning import service as learning_service  # noqa: E402
from app.modules.learning.router import router as learning_router  # noqa: E402
from app.modules.study.router import router as study_router  # noqa: E402
from app.modules.update.router import router as update_router  # noqa: E402
from app.modules.voice.router import router as voice_router  # noqa: E402
from app.modules.word.router import router as word_router  # noqa: E402

# 启动时补齐数据库结构（幂等）
migrate()

# 启动时补齐/更新语法与音标种子（幂等，按种子内容指纹判断）。
# 发行包或旧数据目录可能只有早期 A1 种子；不自动补齐时，
# 英语 A2–C1 累积语法书会被统一课程页面误判为“暂未配置”。
try:
    from scripts import seed_grammar as _grammar_seed

    _seed_info = _grammar_seed.ensure_seed()
    if _seed_info.get("seeded"):
        print(
            "[seed] grammar seed synced: "
            f"{_seed_info.get('topics')} topics, "
            f"{_seed_info.get('exercises')} exercises, "
            f"{_seed_info.get('books')} books",
            flush=True,
        )
    elif _seed_info.get("reason"):
        print(f"[seed] WARNING: grammar seed not applied: {_seed_info.get('reason')}", flush=True)
except Exception as _seed_exc:  # 种子异常不应阻断应用启动；页面会如实提示资源缺失
    print(f"[seed] WARNING: grammar seed sync skipped: {_seed_exc}", flush=True)

# 英语短语与日常整句增量并入各词书；指纹未变化时不会重复写库。
# 旧版独立「常用词组」书在此停用，但不会清空 words / word_extras / word_state。
try:
    from scripts import seed_phrases as _phrase_seed

    _phrase_info = _phrase_seed.ensure_seed()
    if _phrase_info.get("seeded"):
        print(
            "[seed] phrases merged into wordbooks: "
            f"+{_phrase_info.get('new_entries', 0)} entries, "
            f"legacy phrase book retired={_phrase_info.get('legacy_phrase_book_retired')}",
            flush=True,
        )
    elif _phrase_info.get("reason"):
        print(f"[seed] WARNING: phrase seed not applied: {_phrase_info.get('reason')}", flush=True)
except Exception as _phrase_exc:
    print(f"[seed] WARNING: phrase seed sync skipped: {_phrase_exc}", flush=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # 启动后按节流触发一次自动备份（若用户已开启）
    learning_service.schedule_auto_backup()
    # Preload the local CPU voice in the background so the first word is snappy.
    from app.infra import tts_neural
    threading.Thread(target=tts_neural.warmup, name="ds-tts-warmup", daemon=True).start()
    yield


app = FastAPI(title="深空 DeepSpace", version=APP_VERSION, lifespan=lifespan)
app.include_router(system.router)
app.include_router(learning_router)
app.include_router(word_router)
app.include_router(grammar_router)
app.include_router(ai_router)
app.include_router(ai_workbench_router)
app.include_router(aichat_router)
app.include_router(voice_router)
app.include_router(study_router)
app.include_router(update_router)


@app.middleware("http")
async def auto_backup_middleware(request: Request, call_next):
    response = await call_next(request)
    try:
        if (
            request.method in ("POST", "PUT", "PATCH", "DELETE")
            and request.url.path.startswith("/api/")
            and not request.url.path.startswith("/api/learning/backup")
        ):
            learning_service.schedule_auto_backup()
    except Exception:
        # 自动备份失败不能影响业务请求
        pass
    return response


@app.middleware("http")
async def persistent_shell_middleware(request: Request, call_next):
    """Browser page requests boot the persistent shell; frame requests pass."""
    if request.method in ("GET", "HEAD") and not request.url.path.startswith("/api/"):
        from app.core.shell import serve_page_or_shell

        shell = serve_page_or_shell(request.url.path, request.url.query)
        if shell is not None:
            return shell
    return await call_next(request)


@app.middleware("http")
async def static_revalidate_middleware(request: Request, call_next):
    """Always revalidate static front-end assets.

    The desktop app is updated in place while the browser profile survives.
    A module wrapper or script may keep the same URL (or even the same query
    version) across an update, so ``no-cache`` is required here: the browser
    may keep the bytes but must check ETag/Last-Modified before reusing them.
    Unchanged files still return a cheap 304 instead of being re-downloaded.
    """
    response = await call_next(request)
    if request.method in ("GET", "HEAD") and request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
        if request.url.path.endswith(".html"):
            response.headers["Cache-Control"] = "no-store"
    return response


# 前端资源（css / js / 图片）统一走 /static
app.mount("/static", StaticFiles(directory=WEB_DIR), name="static")


if __name__ == "__main__":
    import uvicorn

    port = pick_free_port()
    os.environ.setdefault("DEEPSPACE_PORT", str(port))
    print(f"[DeepSpace] 本地服务：http://127.0.0.1:{port}/  (数据目录：{ensure_runtime_data()})")
    # 默认关闭 reload（打包环境无效）；开发时设置 DEEPSPACE_RELOAD=1
    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=port,
        reload=os.environ.get("DEEPSPACE_RELOAD") == "1",
    )
