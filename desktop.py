# -*- coding: utf-8 -*-
"""桌面端入口：后台线程启动 FastAPI，动态端口规避 8000 被占用，再用 WebView 打开首页。"""
from __future__ import annotations

import multiprocessing
import os
import sys
import threading
import time
import urllib.request
from pathlib import Path

# 保证无论从哪个工作目录启动，都能 import 到本目录的 main.py
_APP_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
sys.path.insert(0, str(_APP_DIR))

import uvicorn
import webview

from app.core.config import ensure_runtime_data, pick_free_port
from main import app

PORT = pick_free_port()
BASE_URL = f"http://127.0.0.1:{PORT}"


def serve():
    try:
        uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
    except Exception as exc:  # 端口被占等异常，打印出来而不是静默死掉
        print(f"[desktop] 后端启动失败: {exc}")


def wait_backend(timeout=30.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/health", timeout=1) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    return False


def centered_geometry(width: int = 1280, height: int = 800, margin: int = 24):
    """按主屏工作区计算居中位置；窗口超出工作区时收缩，确保完整可见。"""
    try:
        screens = list(webview.screens or [])
    except Exception:
        screens = []
    if not screens:
        return width, height, None, None
    screen = next((s for s in screens if getattr(s, "x", 0) == 0 and getattr(s, "y", 0) == 0), screens[0])
    frame = getattr(screen, "frame", None)
    try:
        avail_w, avail_h = int(frame.Width), int(frame.Height)
        screen_x, screen_y = int(frame.X), int(frame.Y)
        if avail_w <= 0 or avail_h <= 0:
            raise ValueError
    except Exception:
        avail_w, avail_h = int(screen.width), int(screen.height)
        screen_x, screen_y = int(getattr(screen, "x", 0)), int(getattr(screen, "y", 0))
    w = min(width, max(0, avail_w - margin * 2))
    h = min(height, max(0, avail_h - margin * 2))
    if w < 960:
        w = min(avail_w, max(w, 960)) if avail_w >= 960 else avail_w
    if h < 640:
        h = min(avail_h, max(h, 640)) if avail_h >= 640 else avail_h
    w = min(w, avail_w)
    h = min(h, avail_h)
    x = screen_x + max(0, (avail_w - w) // 2)
    y = screen_y + max(0, (avail_h - h) // 2)
    return w, h, x, y


def main() -> None:
    ensure_runtime_data()
    os.environ["DEEPSPACE_PORT"] = str(PORT)
    threading.Thread(target=serve, daemon=True).start()
    if not wait_backend():
        print(f"[desktop] 后端没起来：{BASE_URL}/api/health 无法访问")
        raise SystemExit(1)
    # 自动化冒烟测试可只启动打包后的本地后端，不拉起桌面窗口。
    # 必须显式设置环境变量才启用，正式启动流程保持不变。
    if os.environ.get("DEEPSPACE_SERVER_ONLY") == "1":
        print(f"[desktop] server-only {BASE_URL}", flush=True)
        threading.Event().wait()
        return
    width, height, x, y = centered_geometry(1280, 800)
    kwargs = {
        "width": width,
        "height": height,
        "min_size": (960, 640),
    }
    if x is not None and y is not None:
        kwargs["x"] = x
        kwargs["y"] = y
    webview.create_window("DeepSpace · 深空", f"{BASE_URL}/", **kwargs)
    icon_path = _APP_DIR / "web" / "assets" / "favicon.ico"
    if not icon_path.is_file():
        icon_path = _APP_DIR / "assets" / "favicon.ico"
    webview.start(icon=str(icon_path) if icon_path.is_file() else None)


if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
