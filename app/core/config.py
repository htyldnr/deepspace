# -*- coding: utf-8 -*-
"""应用级配置：运行时路径、数据目录与端口选择。

设计目标（发行版 / 便携版）：
- 源码运行：项目根目录就是应用根目录，数据在 <项目根>/data。
- PyInstaller 打包：应用根目录是可执行文件所在目录，数据在 <exe 目录>/data。
  只读资源（web、migrations、seed_data）放在 sys._MEIPASS 里。
- 可以用环境变量 DEEPSPACE_DATA_DIR 指向其他数据目录（测试 / 多用户）。
- 数据目录可直接整个拷贝到新设备实现迁移；首次启动时从 seed_data 复制初始库。
"""
from __future__ import annotations

import os
import shutil
import socket
import sys
from pathlib import Path

APP_NAME = "DeepSpace"
APP_VERSION = "1.0.5"

# 官方公开仓库里的稳定版更新清单。应用入口在用户未显式设置
# DEEPSPACE_UPDATE_FEED_URL 时注入它；显式设为空字符串可关闭在线检测，
# 设置为本机回环地址可用于离线测试或镜像。
PUBLIC_UPDATE_FEED_URL = (
    "https://api.github.com/repos/htyldnr/deepspace/contents/update/stable/feed.json?ref=main"
)
# 官方默认源的备用地址。仅在主源不可达时由更新服务顺序回退，
# 不覆盖用户显式配置的其他更新源。清单仍经过同一套 HTTPS 与字段校验。
# 实测 raw 在部分网络超时，而发布后 jsDelivr 的 main 别名可能继续返回旧的
# 合法清单（cdn 与 fastly 均出现过）；所以主源使用直接读取 main 内容的
# GitHub Contents API，并以其 raw 媒体类型取回同一份 JSON；旧 CDN 仅作兜底。
PUBLIC_UPDATE_FEED_MIRRORS = (
    "https://raw.githubusercontent.com/htyldnr/deepspace/main/update/stable/feed.json",
    "https://cdn.jsdelivr.net/gh/htyldnr/deepspace@main/update/stable/feed.json",
    "https://fastly.jsdelivr.net/gh/htyldnr/deepspace@main/update/stable/feed.json",
)


def apply_public_update_defaults() -> None:
    """为运行进程填入默认更新源，不覆盖管理员或测试显式设置的值。"""
    os.environ.setdefault("DEEPSPACE_UPDATE_FEED_URL", PUBLIC_UPDATE_FEED_URL)


def _resolve_app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    # app/core/config.py -> app/core -> app -> <项目根>/
    return Path(__file__).resolve().parents[2]


# 应用根目录：便携版可执行文件所在目录 / 源码项目根
BASE_DIR = _resolve_app_root()
# 只读资源根：PyInstaller 解包目录或项目根
RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", BASE_DIR)).resolve()
WEB_DIR = RESOURCE_DIR / "web"
MIGRATIONS_DIR = RESOURCE_DIR / "migrations"
SEED_DIR = RESOURCE_DIR / "seed_data"

# 可写数据目录：默认在应用根目录第一级 data/
DATA_DIR = Path(os.environ.get("DEEPSPACE_DATA_DIR") or (BASE_DIR / "data")).expanduser().resolve()
DB_PATH = DATA_DIR / "deepspace.db"
ECDICT_DB = DATA_DIR / "ecdict" / "stardict.db"
MODELS_DIR = DATA_DIR / "models"
PROFILE_PATH = DATA_DIR / "profile.json"
AICHAT_STORE_PATH = DATA_DIR / "aichat.json"
TTS_CACHE_DIR = DATA_DIR / "tts_cache"
TTS_LOCAL_CACHE_DIR = DATA_DIR / "tts_local_cache"
TTS_NEURAL_CACHE_DIR = DATA_DIR / "tts_neural_cache"
SPEAKING_AUDIO_DIR = DATA_DIR / "speaking_audio"
RESOURCES_DIR = RESOURCE_DIR / "resources"
BACKUP_DIR = DATA_DIR / "backups"

# 桌面端本地单用户：所有学习状态、设置都记在这个 user_id 下
DEFAULT_USER = "local"


def ensure_runtime_data() -> Path:
    """创建运行所需数据目录；首次启动时从打包资源复制初始数据库。

    该函数幂等，必须在数据库迁移之前调用。
    """
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for sub in ("ecdict", "models", "tts_cache", "tts_local_cache", "tts_neural_cache", "speaking_audio", "backups"):
        (DATA_DIR / sub).mkdir(parents=True, exist_ok=True)
    if not DB_PATH.exists():
        seed = SEED_DIR / "deepspace.db"
        if seed.exists():
            shutil.copy2(seed, DB_PATH)
    return DATA_DIR


def pick_free_port(preferred: int | None = None) -> int:
    """选一个本机可用端口：优先 DEEPSPACE_PORT / 8000，被占用则退回系统分配。"""
    candidates: list[int] = []
    if preferred is not None:
        candidates.append(int(preferred))
    env_port = os.environ.get("DEEPSPACE_PORT", "").strip()
    if env_port.isdigit():
        candidates.append(int(env_port))
    candidates.append(8000)
    seen: set[int] = set()
    for port in candidates:
        if port in seen or not (1 <= port <= 65535):
            continue
        seen.add(port)
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", port))
            except OSError:
                continue
        return port
    # 全部被占用时让操作系统给一个临时可用端口
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


# 兼容旧代码的别名
DATA_FILES_IGNORE = ("ecdict", "models", "tts_cache", "tts_local_cache", "tts_neural_cache", "speaking_audio", "backups")
