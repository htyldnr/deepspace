# -*- coding: utf-8 -*-
"""学习档案服务：首次引导、学习语种/界面语种、目标水平，以及 data 目录备份/校验/恢复。

备份与迁移设计（schema 2）：
- 备份是带清单与 SHA-256 校验值的 zip，只包含明确的运行时白名单文件：
  deepspace.db（SQLite 一致性快照）、profile.json、progress.json、aichat.json（存在时）。
  词典、模型、TTS 缓存、备份目录与临时文件不进入备份。
- aichat.json 中的 API Key 不导出；恢复时也不覆盖本机已有 API Key。
- profile.json 中的备份目录/最近备份信息不跨设备恢复，保留本机设置。
- 恢复前必须通过 verify_backup（压缩包 CRC、清单、大小、SHA-256、JSON 结构、
  SQLite integrity_check、数据库版本不能高于当前程序支持的最高迁移）。
- 恢复时先在 data/backups 为当前数据创建安全备份，再在暂存库上完成旧版本迁移，
  校验通过后用 SQLite Online Backup API 写回当前库（WAL 安全，不删除 sidecar），
  配置文件写入失败时回滚，任何一步失败都不会用未验证的数据覆盖当前数据。
- 默认关闭自动备份；开启后每次设置变更 / 学习数据变更时按 10 分钟节流自动备份。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import tempfile
import threading
import time
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

from app.core.config import (
    AICHAT_STORE_PATH,
    APP_VERSION,
    BACKUP_DIR,
    DATA_DIR,
    DB_PATH,
    MIGRATIONS_DIR,
    PROFILE_PATH,
)
from app.core.logsetup import get_logger
from app.modules.learning.catalog import (
    DEFAULT_LEARNING_BY_UI,
    GOALS,
    LANGUAGES,
    LEVELS,
    UI_LANGUAGES,
    get_catalog,
)
from app.modules.learning import course_catalog

log = get_logger(__name__)

_UI_CODES = {item["code"] for item in UI_LANGUAGES}
_LEARNING_CODES = {item["code"] for item in LANGUAGES}
_GOAL_CODES = {item["code"] for item in GOALS}
_LEVEL_CODES = {item["code"] for item in LEVELS}

_backup_lock = threading.Lock()
_auto_backup_thread: threading.Thread | None = None
PROGRESS_PATH = DATA_DIR / "progress.json"
AICHAT_PATH = AICHAT_STORE_PATH

_BACKUP_SCHEMA = 2
_BACKUP_FORMAT = "deepspace-backup-v2"
_BACKUP_CORE_FILES = ("data/deepspace.db", "data/profile.json")
_BACKUP_OPTIONAL_FILES = ("data/progress.json", "data/aichat.json")
_BACKUP_ALLOWED_FILES = frozenset(("manifest.json", *_BACKUP_CORE_FILES, *_BACKUP_OPTIONAL_FILES))
_BACKUP_MAX_DB_BYTES = 2 * 1024 * 1024 * 1024
_BACKUP_MAX_JSON_BYTES = 64 * 1024 * 1024
_BACKUP_MAX_MANIFEST_BYTES = 1 * 1024 * 1024
_BACKUP_NAME_RE = re.compile(r"^deepspace-.*\.zip$", re.IGNORECASE)
_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")


def _now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def default_profile() -> dict[str, Any]:
    now = _now()
    return {
        "ui_language": "",
        "learning_language": "en",
        "goal": "daily",
        "level": "starter",
        "course_id": "",
        "course_by_lang": {},
        "onboarding_done": False,
        "backup": {
            "enabled": False,
            "directory": "",
            "last_at": None,
            "last_file": "",
            "last_size": 0,
        },
        "created_at": now,
        "updated_at": now,
    }


def _normalize(profile: dict[str, Any]) -> dict[str, Any]:
    base = default_profile()
    base.update({k: v for k, v in profile.items() if k in base and k != "backup"})
    backup = profile.get("backup") if isinstance(profile.get("backup"), dict) else {}
    base["backup"].update({k: backup.get(k, base["backup"][k]) for k in base["backup"]})
    if base.get("ui_language") not in (_UI_CODES | {""}):
        base["ui_language"] = ""
    if base.get("learning_language") not in _LEARNING_CODES:
        base["learning_language"] = "en"
    if base.get("goal") not in _GOAL_CODES:
        base["goal"] = "daily"
    if base.get("level") not in _LEVEL_CODES:
        base["level"] = "starter"
    # Remember the chosen course for every language, not just the active one.
    # Desktop builds may open on a different local port after a restart, so
    # browser localStorage alone cannot be the source of truth.
    stored_map = profile.get("course_by_lang") if isinstance(profile.get("course_by_lang"), dict) else {}
    course_map: dict[str, str] = {}
    for code in _LEARNING_CODES:
        cid = str(stored_map.get(code) or "").strip()
        if cid and course_catalog.find_course(code, cid):
            course_map[code] = cid
    active_lang = base["learning_language"]
    active_course = str(base.get("course_id") or "").strip()
    if active_course and course_catalog.find_course(active_lang, active_course):
        base["course_id"] = active_course
    elif course_catalog.find_course(active_lang, course_map.get(active_lang, "")):
        base["course_id"] = course_map[active_lang]
    else:
        base["course_id"] = course_catalog.normalize_course_id(active_lang, "")
    if base["course_id"]:
        course_map[active_lang] = base["course_id"]
    base["course_by_lang"] = course_map
    base["onboarding_done"] = bool(base.get("onboarding_done"))
    base["backup"]["enabled"] = bool(base["backup"].get("enabled"))
    base["backup"]["directory"] = str(base["backup"].get("directory") or "")
    return base


def _quarantine_corrupt_profile(exc: BaseException) -> None:
    """配置不可解析时先把原文件改名留存，避免随后的保存用默认值覆盖它。

    以前这里静默退回默认值，下一次任何设置变更都会把坏文件（连同里面尚可
    抢救的部分）整体覆盖，用户的所有学习配置凭空消失且无任何痕迹。
    """
    stamp = time.strftime("%Y%m%d-%H%M%S")
    kept = PROFILE_PATH.with_name(f"{PROFILE_PATH.name}.corrupt-{stamp}")
    try:
        PROFILE_PATH.replace(kept)
    except OSError as move_exc:
        log.error(
            "学习档案不可解析（%s），且未能留存现场（%s）：下次保存将覆盖它",
            exc,
            move_exc,
        )
        return
    log.error("学习档案不可解析，已留存为 %s，本次改用默认配置。原因：%s", kept.name, exc)


def _load_raw() -> dict[str, Any]:
    if not PROFILE_PATH.is_file():
        return default_profile()
    try:
        text = PROFILE_PATH.read_text(encoding="utf-8")
    except OSError as exc:
        # 读不出来（被占用/权限）时不动原文件：改名只会让情况更糟。
        log.warning("学习档案读取失败，本次改用默认配置（原文件未改动）：%s", exc)
        return default_profile()
    try:
        data = json.loads(text)
        if not isinstance(data, dict):
            raise ValueError(f"顶层不是 JSON 对象（实际为 {type(data).__name__}）")
        return _normalize(data)
    except Exception as exc:
        _quarantine_corrupt_profile(exc)
        return default_profile()


def _save_raw(profile: dict[str, Any]) -> None:
    PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = PROFILE_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(profile, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(PROFILE_PATH)


def _validate_directory(raw: str) -> str:
    text = (raw or "").strip().strip('"')
    if not text:
        return ""
    path = Path(os.path.expandvars(os.path.expanduser(text)))
    if not path.is_absolute():
        raise ValueError("备份目录必须是绝对路径，例如 D:\\DeepSpaceBackup")
    resolved = path.resolve()
    data_root = DATA_DIR.resolve()
    if resolved == data_root or data_root in resolved.parents:
        raise ValueError("备份目录不能位于 data 数据目录内；请选择 data 之外、且不随重装删除的独立文件夹")
    try:
        path.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise ValueError(f"无法创建备份目录：{exc}") from exc
    if not path.is_dir():
        raise ValueError("备份目录不可用")
    return str(path.resolve())


def course_binding(lang: str, course_id: Any = "") -> tuple[dict[str, Any], str, str]:
    """解析一次 AI 请求的权威课程绑定（课程域业务，供 ai / aichat 共用）。

    客户端只提交 course_id；CEFR 目标级别与教学约束一律以服务端课程目录为准，
    请求体里自报的 ``level`` 永不采信。未提交 course_id 时回退到已保存的统一画像
    （仅当画像语种匹配），否则用该语种的默认课程。
    """
    raw = str(course_id or "").strip()
    course: dict[str, Any] | None = None
    if raw:
        course = course_catalog.find_course(lang, raw)
        if not course:
            raise ValueError("所选课程不存在或不属于当前学习语种")
    else:
        try:
            prof = get_profile()
            if str(prof.get("learning_language") or "") == lang:
                course = course_catalog.find_course(lang, str(prof.get("course_id") or ""))
        except Exception as exc:  # noqa: BLE001
            log.warning("[learning] 读取统一画像失败，回退语言默认课程：%s", exc)
            course = None
        if course is None:
            course = course_catalog.default_course(lang)
    if not course:
        raise ValueError("当前语种没有可用的统一课程")
    level = course_catalog.normalize_level(course.get("level"))
    return course, level, course_catalog.context_for(course)


def get_profile() -> dict[str, Any]:
    profile = _normalize(_load_raw())
    profile["data_dir"] = str(DATA_DIR)
    return profile


def needs_welcome(profile: dict[str, Any] | None = None) -> bool:
    """Whether this launch is a brand-new learner who should see the welcome page.

    A pristine data directory contains only the bundled seed database. The
    profile file is created on the first saved preference (or restored from a
    backup), so its presence identifies an existing or migrated installation.
    Completed onboarding is always authoritative.
    """
    current = profile if isinstance(profile, dict) else get_profile()
    if current.get("onboarding_done"):
        return False
    if PROFILE_PATH.is_file():
        return False
    try:
        if PROGRESS_PATH.is_file() and PROGRESS_PATH.stat().st_size > 2:
            return False
    except OSError:
        pass
    return True


def update_profile(patch: dict[str, Any]) -> dict[str, Any]:
    """更新档案字段并返回最新档案；参数值为 None 的字段保持原样。"""
    profile = _load_raw()
    if patch.get("ui_language") is not None:
        ui = str(patch["ui_language"]).strip()
        if ui not in (_UI_CODES | {""}):
            raise ValueError(f"不支持的界面语言：{ui}")
        profile["ui_language"] = ui
    if patch.get("learning_language") is not None:
        lang = str(patch["learning_language"]).strip().lower()
        if lang not in _LEARNING_CODES:
            raise ValueError(f"不支持的学习语种：{lang}")
        profile["learning_language"] = lang
        if patch.get("course_id") is None:
            saved_for_lang = str((profile.get("course_by_lang") or {}).get(lang) or "").strip()
            if course_catalog.find_course(lang, saved_for_lang):
                profile["course_id"] = saved_for_lang
            elif course_catalog.find_course(lang, str(profile.get("course_id") or "").strip()):
                pass
            else:
                default = course_catalog.default_course(lang)
                profile["course_id"] = default["id"] if default else ""
            if profile.get("course_id"):
                profile.setdefault("course_by_lang", {})[lang] = profile["course_id"]
    if patch.get("course_id") is not None:
        course_id = str(patch["course_id"]).strip()
        course = course_catalog.find_course(profile["learning_language"], course_id)
        if not course:
            raise ValueError("所选课程不存在或不属于当前学习语种")
        profile["course_id"] = course["id"]
        profile.setdefault("course_by_lang", {})[profile["learning_language"]] = course["id"]
    if patch.get("course_by_lang") is not None:
        incoming = patch.get("course_by_lang")
        if not isinstance(incoming, dict):
            raise ValueError("课程记忆格式不正确")
        course_map = dict(profile.get("course_by_lang") or {})
        for code, raw_id in incoming.items():
            code = str(code or "").strip().lower()
            if code not in _LEARNING_CODES:
                continue
            cid = str(raw_id or "").strip()
            if not cid:
                course_map.pop(code, None)
                continue
            if not course_catalog.find_course(code, cid):
                raise ValueError(f"所选课程不存在或不属于该学习语种：{code}")
            course_map[code] = cid
        profile["course_by_lang"] = course_map
        if patch.get("course_id") is None and profile["learning_language"] in course_map:
            profile["course_id"] = course_map[profile["learning_language"]]
    # Keep the active language's entry and the legacy single-course field in
    # lockstep for older clients that only read course_id.
    if profile.get("course_id"):
        profile.setdefault("course_by_lang", {})[profile["learning_language"]] = profile["course_id"]
    if patch.get("goal") is not None:
        goal = str(patch["goal"]).strip()
        if goal not in _GOAL_CODES:
            raise ValueError("学习目标不在可选范围内")
        profile["goal"] = goal
    if patch.get("level") is not None:
        level = str(patch["level"]).strip()
        if level not in _LEVEL_CODES:
            raise ValueError("当前水平不在可选范围内")
        profile["level"] = level
    if patch.get("onboarding_done") is not None:
        profile["onboarding_done"] = bool(patch["onboarding_done"])

    backup = profile["backup"]
    if patch.get("backup_directory") is not None:
        backup["directory"] = _validate_directory(str(patch["backup_directory"]))
    if patch.get("backup_enabled") is not None:
        enabled = bool(patch["backup_enabled"])
        if enabled and not (backup.get("directory") or "").strip():
            raise ValueError("开启自动备份前，请先填写备份目录")
        if enabled:
            _validate_directory(backup["directory"])
        backup["enabled"] = enabled

    profile["updated_at"] = _now()
    _save_raw(profile)
    if backup.get("enabled") and backup.get("directory"):
        # 开启自动备份 / 更改目录后立刻做一次，失败不影响设置保存
        try:
            run_backup(trigger="auto")
        except Exception:
            pass
    return get_profile()


def _unique_backup_path(directory: Path) -> Path:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    candidate = directory / f"DeepSpace-backup-{stamp}.zip"
    n = 1
    while candidate.exists():
        candidate = directory / f"DeepSpace-backup-{stamp}-{n}.zip"
        n += 1
    return candidate


def _max_migration_version() -> int:
    versions: list[int] = []
    for path in MIGRATIONS_DIR.glob("*.sql"):
        try:
            versions.append(int(path.name.split("_", 1)[0]))
        except ValueError:
            continue
    return max(versions or [0])


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _write_db_snapshot(target: Path) -> None:
    """使用 sqlite3 backup API 生成一致性快照（WAL 模式下也安全）。"""
    if not DB_PATH.is_file():
        raise ValueError("数据库文件不存在，无法创建完整备份；请先启动应用完成初始化")
    src = sqlite3.connect(DB_PATH, timeout=10)
    try:
        dst = sqlite3.connect(target)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()


def _sanitized_aichat_bytes() -> tuple[bytes | None, str | None]:
    """返回移除 API Key 后的 aichat.json 字节；仅保留模型配置与对话。"""
    if not AICHAT_PATH.is_file():
        return None, None
    try:
        raw = json.loads(AICHAT_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None, "aichat.json 无法解析，已跳过（未导出可能含密钥的原始内容）"
    if not isinstance(raw, dict):
        return None, "aichat.json 结构无法识别，已跳过（未导出可能含密钥的原始内容）"
    clean = dict(raw)
    warning: str | None = None
    config = raw.get("config")
    if isinstance(config, dict):
        cfg = dict(config)
        if str(cfg.get("api_key") or "").strip():
            warning = "aichat.json 已移除 API Key（保留模型配置与对话；恢复时不会覆盖本机已有 Key）"
        cfg["api_key"] = ""
        clean["config"] = cfg
    else:
        # 即使没有 config 字段也做一次防御性清理，避免未来结构变化泄露密钥
        def _strip(obj: Any) -> Any:
            if isinstance(obj, dict):
                return {
                    k: ("***" if "key" in str(k).lower() or "secret" in str(k).lower() else _strip(v))
                    for k, v in obj.items()
                }
            if isinstance(obj, list):
                return [_strip(v) for v in obj]
            return obj

        clean = _strip(raw)
        warning = "aichat.json 未找到 config 字段，密钥类字段已掩码处理"
    return json.dumps(clean, ensure_ascii=False, indent=2).encode("utf-8"), warning


def _backup_profile_snapshot(profile: dict[str, Any]) -> dict[str, Any]:
    """备份中的档案不携带本机备份目录/最近文件等设备相关字段。"""
    copy = json.loads(json.dumps(profile, ensure_ascii=False))
    copy["backup"] = {
        "enabled": False,
        "directory": "",
        "last_at": None,
        "last_file": "",
        "last_size": 0,
    }
    return copy


def _build_backup(
    dest_dir: Path,
    trigger: str,
    *,
    record_profile: bool = True,
) -> dict[str, Any]:
    """在已持有 _backup_lock 时创建 schema 2 备份。"""
    if not DB_PATH.is_file():
        raise ValueError("数据库文件不存在，无法创建完整备份；请先启动应用完成初始化")
    dest_dir.mkdir(parents=True, exist_ok=True)
    profile = _load_raw()
    now = _now()
    final_path = _unique_backup_path(dest_dir)
    tmp_zip = final_path.with_name(final_path.name + ".tmp")
    manifest: dict[str, Any] = {
        "app": "DeepSpace",
        "schema": _BACKUP_SCHEMA,
        "format": _BACKUP_FORMAT,
        "version": APP_VERSION,
        "created_at": now,
        "trigger": trigger,
        "note": "仅包含 DeepSpace 核心运行时数据；请用应用内“验证备份/从备份恢复”，不要直接覆盖 data 目录。",
        "contains_api_key": False,
        "entries": [],
        "warnings": [],
    }
    with tempfile.TemporaryDirectory(prefix="deepspace-backup-") as td:
        tmp_dir = Path(td)
        try:
            with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
                def add_bytes(arcname: str, data: bytes) -> None:
                    zf.writestr(arcname, data)
                    manifest["entries"].append({"path": arcname, "size": len(data), "sha256": _sha256(data)})

                profile_bytes = json.dumps(
                    _backup_profile_snapshot(profile), ensure_ascii=False, indent=2
                ).encode("utf-8")
                add_bytes("data/profile.json", profile_bytes)

                snap = tmp_dir / "deepspace.db"
                _write_db_snapshot(snap)
                db_bytes = snap.read_bytes()
                add_bytes("data/deepspace.db", db_bytes)

                aichat_bytes, aichat_warning = _sanitized_aichat_bytes()
                if aichat_warning:
                    manifest["warnings"].append(aichat_warning)
                if aichat_bytes is not None:
                    add_bytes("data/aichat.json", aichat_bytes)

                if PROGRESS_PATH.is_file():
                    progress_bytes = PROGRESS_PATH.read_bytes()
                    if _valid_progress_snapshot(progress_bytes):
                        add_bytes("data/progress.json", progress_bytes)
                    else:
                        manifest["warnings"].append(
                            "progress.json 无法识别或结构无效，已跳过（未导出损坏的旧式进度文件）"
                        )

                chk = sqlite3.connect(snap)
                try:
                    user_version = int(chk.execute("PRAGMA user_version").fetchone()[0])
                finally:
                    chk.close()
                manifest["db_user_version"] = user_version
                manifest["entries"].sort(key=lambda item: item["path"])
                zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
            # 先对刚写出的包做与恢复入口相同的完整校验，再发布最终文件。
            # 这样不会出现“界面提示备份成功，但验证/恢复时才发现包不可用”。
            _inspect_backup(tmp_zip)
            tmp_zip.replace(final_path)
        finally:
            try:
                if tmp_zip.exists():
                    tmp_zip.unlink()
            except OSError:
                pass

    size = final_path.stat().st_size
    if record_profile:
        latest = _load_raw()
        latest["backup"]["last_at"] = now
        latest["backup"]["last_file"] = str(final_path)
        latest["backup"]["last_size"] = size
        latest["updated_at"] = now
        _save_raw(latest)
    return {
        "ok": True,
        "file": str(final_path),
        "name": final_path.name,
        "size": size,
        "at": now,
        "schema": _BACKUP_SCHEMA,
        "db_user_version": user_version,
        "warnings": manifest["warnings"],
        "message": f"备份完成：{final_path.name}",
    }


def run_backup(directory: str | None = None, trigger: str = "manual") -> dict[str, Any]:
    """把核心运行时白名单数据打包到指定目录（默认档案里设置的目录）。"""
    profile = _load_raw()
    target_text = directory if directory is not None else profile["backup"].get("directory", "")
    checked = _validate_directory(target_text)
    if not checked:
        raise ValueError("请先设置备份目录")
    dest_dir = Path(checked)

    if not _backup_lock.acquire(blocking=False):
        raise RuntimeError("已有备份任务正在进行，请稍后再试")
    try:
        return _build_backup(dest_dir, trigger)
    finally:
        _backup_lock.release()


def _configured_backup_roots() -> list[Path]:
    data_root = DATA_DIR.resolve()
    roots: list[Path] = []
    configured = str((_load_raw().get("backup") or {}).get("directory") or "").strip()
    if configured:
        candidate = Path(os.path.expandvars(os.path.expanduser(configured))).resolve()
        if candidate != data_root and data_root not in candidate.parents:
            roots.append(candidate)
    local = BACKUP_DIR.resolve()
    if local not in roots:
        roots.append(local)
    return roots


def _resolve_allowed_backup(raw_file: str, directory: str | None = None) -> Path:
    text = str(raw_file or "").strip().strip('"')
    if not text:
        raise ValueError("请选择一个备份文件")
    if directory and directory.strip():
        roots = _configured_backup_roots()
        explicit_root = Path(_validate_directory(directory)).resolve()
        if explicit_root not in roots:
            roots.insert(0, explicit_root)
    else:
        roots = _configured_backup_roots()
    raw_path = Path(os.path.expandvars(os.path.expanduser(text)))
    candidate: Path | None = None
    if raw_path.is_absolute():
        candidate = raw_path.resolve()
    else:
        for root in roots:
            trial = (root / raw_path)
            if trial.exists():
                candidate = trial.resolve()
                break
        if candidate is None:
            raise ValueError("找不到该备份文件")
    if not candidate.is_file() or candidate.parent not in roots:
        raise ValueError("只能操作备份目录或 data/backups 中直接放置的 DeepSpace 备份 zip")
    if not _BACKUP_NAME_RE.match(candidate.name):
        raise ValueError("备份文件名必须以 DeepSpace- 开头并以 .zip 结尾")
    return candidate


def _manifest_preview(path: Path) -> dict[str, Any]:
    meta: dict[str, Any] = {"version": "", "created_at": "", "db_user_version": None, "valid_manifest": False}
    try:
        with zipfile.ZipFile(path) as zf:
            info = zf.getinfo("manifest.json")
            if info.file_size > _BACKUP_MAX_MANIFEST_BYTES:
                return meta
            data = json.loads(zf.read("manifest.json").decode("utf-8"))
        if isinstance(data, dict) and data.get("app") == "DeepSpace":
            meta["version"] = str(data.get("version") or "")
            meta["created_at"] = str(data.get("created_at") or "")
            uv = data.get("db_user_version")
            if isinstance(uv, int):
                meta["db_user_version"] = uv
            meta["valid_manifest"] = True
    except Exception:
        pass
    return meta


def list_backups(directory: str | None = None) -> dict[str, Any]:
    """列出备份目录（以及 data/backups）中可选的 DeepSpace 备份，不读取大文件。"""
    explicit = bool(directory and directory.strip())
    roots = _configured_backup_roots()
    if explicit:
        explicit_root = Path(_validate_directory(directory)).resolve()
        if explicit_root not in roots:
            roots.insert(0, explicit_root)
    seen: set[Path] = set()
    items: list[dict[str, Any]] = []
    for root in roots:
        if not root.is_dir():
            continue
        try:
            candidates = list(root.iterdir())
        except OSError:
            continue
        for path in candidates:
            try:
                if not path.is_file() or not _BACKUP_NAME_RE.match(path.name):
                    continue
                resolved = path.resolve()
                if resolved in seen or resolved.parent != root:
                    continue
                seen.add(resolved)
                st = path.stat()
                meta = _manifest_preview(path)
                items.append(
                    {
                        "name": path.name,
                        "file": str(resolved),
                        "size": st.st_size,
                        "modified_at": datetime.fromtimestamp(st.st_mtime).astimezone().isoformat(timespec="seconds"),
                        "version": meta["version"],
                        "created_at": meta["created_at"],
                        "db_user_version": meta["db_user_version"],
                        "valid_manifest": meta["valid_manifest"],
                    }
                )
            except OSError:
                continue
    items.sort(key=lambda item: (item["modified_at"], item["name"]), reverse=True)
    return {
        "ok": True,
        "backups": items[:50],
        "total": len(items),
        "directory": str(roots[0]) if explicit and roots else "",
        "roots": [str(root) for root in roots if root.is_dir()],
        "current_version": APP_VERSION,
    }


def _validate_v2_profile_snapshot(obj: dict[str, Any]) -> None:
    """schema 2 备份必须包含可安全归一化的学习档案，不能静默用默认值覆盖本机。"""
    for key in ("learning_language", "goal", "level"):
        if not isinstance(obj.get(key), str) or not obj[key].strip():
            raise ValueError(f"备份中的 data/profile.json 缺少有效的学习配置：{key}")
    if obj["learning_language"] not in _LEARNING_CODES:
        raise ValueError("备份中的 data/profile.json 包含不支持的学习语言")
    if obj["goal"] not in _GOAL_CODES:
        raise ValueError("备份中的 data/profile.json 包含不支持的学习目标")
    if obj["level"] not in _LEVEL_CODES:
        raise ValueError("备份中的 data/profile.json 包含不支持的当前水平")
    for key in ("backup", "course_by_lang"):
        if key in obj and not isinstance(obj[key], dict):
            raise ValueError(f"备份中的 data/profile.json 字段结构无效：{key}")
    if "onboarding_done" in obj and not isinstance(obj["onboarding_done"], bool):
        raise ValueError("备份中的 data/profile.json 字段结构无效：onboarding_done")
    for key in ("ui_language", "course_id", "created_at", "updated_at"):
        if key in obj and not isinstance(obj[key], str):
            raise ValueError(f"备份中的 data/profile.json 字段结构无效：{key}")


def _validate_optional_payloads(
    progress_obj: dict[str, Any] | None,
    aichat_obj: dict[str, Any] | None,
    *,
    strict: bool,
) -> None:
    if not strict:
        return
    if progress_obj is not None:
        for code, value in progress_obj.items():
            if code not in _LEARNING_CODES or not isinstance(value, dict):
                raise ValueError("备份中的 data/progress.json 结构无效（应为按支持语言存放的对象）")
    if aichat_obj is not None:
        if "config" in aichat_obj and not isinstance(aichat_obj["config"], dict):
            raise ValueError("备份中的 data/aichat.json 字段结构无效：config")
        for key in ("conversations", "messages"):
            if key in aichat_obj and not isinstance(aichat_obj[key], list):
                raise ValueError(f"备份中的 data/aichat.json 字段结构无效：{key}")


def _valid_progress_snapshot(raw: bytes) -> bool:
    try:
        obj = json.loads(raw.decode("utf-8"))
    except Exception:
        return False
    if not isinstance(obj, dict):
        return False
    try:
        _validate_optional_payloads(obj, None, strict=True)
    except ValueError:
        return False
    return True


def _validate_zip_entries(zf: zipfile.ZipFile) -> set[str]:
    """校验备份压缩包条目：重复、白名单、核心文件、体积上限与 CRC。"""
    infos = zf.infolist()
    names = [info.filename for info in infos]
    if len(names) != len(set(names)):
        raise ValueError("备份压缩包包含重复条目，已拒绝")
    name_set = set(names)
    extra = name_set - _BACKUP_ALLOWED_FILES
    if extra:
        raise ValueError("备份包含未预期的文件条目，已拒绝：" + "、".join(sorted(extra)[:5]))
    if "manifest.json" not in name_set:
        raise ValueError("备份缺少 manifest.json，无法确认完整性与来源")
    if not set(_BACKUP_CORE_FILES).issubset(name_set):
        missing = [n for n in _BACKUP_CORE_FILES if n not in name_set]
        raise ValueError("备份缺少核心数据文件：" + "、".join(missing))
    limits = {"manifest.json": _BACKUP_MAX_MANIFEST_BYTES, "data/deepspace.db": _BACKUP_MAX_DB_BYTES}
    for info in infos:
        if info.file_size > limits.get(info.filename, _BACKUP_MAX_JSON_BYTES):
            raise ValueError(f"备份条目体积超出安全上限：{info.filename}")
    try:
        bad_crc = zf.testzip()
    except Exception as exc:
        raise ValueError("备份压缩数据损坏，无法读取") from exc
    if bad_crc is not None:
        raise ValueError(f"备份压缩包 CRC 校验失败：{bad_crc}")
    return name_set


def _load_manifest(zf: zipfile.ZipFile) -> dict[str, Any]:
    """读取并解析 manifest.json，校验其为 DeepSpace 生成的清单。"""
    try:
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
    except Exception as exc:
        raise ValueError("备份 manifest.json 无法解析") from exc
    if not isinstance(manifest, dict) or manifest.get("app") != "DeepSpace":
        raise ValueError("备份清单不是 DeepSpace 生成的格式")
    return manifest


def _validate_manifest_schema(manifest: dict[str, Any]) -> bool:
    """校验清单 schema/格式/安全标记，返回是否为旧版（schema 1 或缺失）。"""
    schema = manifest.get("schema")
    if schema is not None and (not isinstance(schema, int) or isinstance(schema, bool)):
        raise ValueError(f"不支持的备份格式版本：{schema!r}（当前支持 schema {_BACKUP_SCHEMA}）")
    legacy = schema is None or schema == 1
    if not legacy and schema != _BACKUP_SCHEMA:
        raise ValueError(f"不支持的备份格式版本：{schema!r}（当前支持 schema {_BACKUP_SCHEMA}）")
    if not legacy:
        if manifest.get("format") != _BACKUP_FORMAT:
            raise ValueError(f"备份清单格式标识无效（应为 {_BACKUP_FORMAT}）")
        if not isinstance(manifest.get("version"), str) or not manifest["version"].strip():
            raise ValueError("备份清单缺少有效的来源版本 version")
        if manifest.get("contains_api_key") is not False:
            raise ValueError("备份清单的 contains_api_key 安全标记无效，已拒绝")
        declared_version = manifest.get("db_user_version")
        if (
            not isinstance(declared_version, int)
            or isinstance(declared_version, bool)
            or declared_version < 0
        ):
            raise ValueError("备份清单缺少有效的数据库版本 db_user_version")
    return legacy


def _reconcile_entries(
    manifest: dict[str, Any], name_set: set[str], legacy: bool
) -> tuple[list[str], dict[str, dict[str, Any]] | None]:
    """校验 warnings/entries 并与压缩包内容对账，返回 (warnings, expected)。"""
    raw_warnings = manifest.get("warnings", [])
    if not isinstance(raw_warnings, list) or not all(isinstance(w, str) for w in raw_warnings):
        raise ValueError("备份清单的 warnings 字段无效（应为字符串数组）")
    entries = manifest.get("entries")
    if not isinstance(entries, list) or not entries:
        raise ValueError("备份清单缺少文件条目")
    data_names = name_set - {"manifest.json"}
    warnings: list[str] = list(raw_warnings)
    expected: dict[str, dict[str, Any]] | None = None
    if legacy:
        if not all(isinstance(item, str) and item in data_names for item in entries):
            raise ValueError("备份清单条目与压缩包内容不一致")
        if set(entries) != data_names:
            raise ValueError("备份清单与压缩包内容不一致（存在未登记或缺失的文件）")
        warnings.append("旧版备份（schema 1）没有大小与 SHA-256，已做 CRC、结构与数据库完整性检查")
    else:
        expected = {}
        for item in entries:
            if not isinstance(item, dict):
                raise ValueError("备份清单条目格式错误")
            arc = item.get("path")
            size = item.get("size")
            digest = item.get("sha256")
            if arc not in _BACKUP_ALLOWED_FILES or arc == "manifest.json":
                raise ValueError(f"备份清单包含不允许的路径：{arc!r}")
            if (
                not isinstance(size, int)
                or isinstance(size, bool)
                or size < 0
                or not isinstance(digest, str)
                or not _SHA256_RE.fullmatch(digest)
            ):
                raise ValueError(f"备份清单条目缺少有效的大小或 SHA-256：{arc}")
            if arc in expected:
                raise ValueError(f"备份清单条目重复：{arc}")
            expected[arc] = item
        if set(expected) != data_names:
            raise ValueError("备份清单与压缩包内容不一致（存在未登记或缺失的文件）")
    return warnings, expected


def _verify_blob_hashes(
    blobs: dict[str, bytes], expected: dict[str, dict[str, Any]] | None
) -> None:
    """非旧版备份：按清单复验每个数据文件的大小与 SHA-256。"""
    if expected is None:
        return
    for name, data in blobs.items():
        item = expected[name]
        if len(data) != item["size"]:
            raise ValueError(f"备份文件大小与清单不一致：{name}")
        if _sha256(data) != str(item["sha256"]).lower():
            raise ValueError(f"备份文件 SHA-256 校验失败：{name}")


def _parse_backup_jsons(
    blobs: dict[str, bytes], legacy: bool
) -> tuple[dict[str, Any], dict[str, Any] | None, dict[str, Any] | None]:
    """解析备份内的 profile/progress/aichat JSON 并做结构校验。"""

    def parse_json(name: str, required: bool = False) -> dict[str, Any] | None:
        if name not in blobs:
            if required:
                raise ValueError(f"备份缺少 {name}")
            return None
        try:
            obj = json.loads(blobs[name].decode("utf-8"))
        except Exception as exc:
            raise ValueError(f"备份中的 {name} 不是有效 JSON") from exc
        if not isinstance(obj, dict):
            raise ValueError(f"备份中的 {name} 结构无效（应为 JSON 对象）")
        return obj

    profile_obj = parse_json("data/profile.json", required=True)
    assert profile_obj is not None
    progress_obj = parse_json("data/progress.json")
    aichat_obj = parse_json("data/aichat.json")
    if not legacy:
        _validate_v2_profile_snapshot(profile_obj)
    _validate_optional_payloads(progress_obj, aichat_obj, strict=not legacy)
    return profile_obj, progress_obj, aichat_obj


def _verify_backup_database(
    blobs: dict[str, bytes],
    manifest: dict[str, Any],
    legacy: bool,
    max_supported: int,
) -> tuple[int, int]:
    """在临时副本上校验数据库并预演待应用的迁移，返回 (db_user_version, preview_version)。

    验证阶段绝不触碰当前数据库。
    """
    with tempfile.TemporaryDirectory(prefix="deepspace-verify-") as td:
        db_tmp = Path(td) / "check.db"
        db_tmp.write_bytes(blobs["data/deepspace.db"])
        try:
            con = sqlite3.connect(db_tmp)
            try:
                con.execute("PRAGMA foreign_keys = ON")
                rows = con.execute("PRAGMA integrity_check").fetchall()
                if len(rows) != 1 or rows[0][0] != "ok":
                    raise ValueError("备份数据库完整性检查失败：" + "；".join(str(r[0]) for r in rows[:3]))
                db_user_version = int(con.execute("PRAGMA user_version").fetchone()[0])
                if db_user_version > max_supported:
                    raise ValueError(
                        f"备份数据库版本（{db_user_version}）高于当前程序支持的版本（{max_supported}）；请先升级 DeepSpace 后再恢复"
                    )
                if not legacy and db_user_version != manifest["db_user_version"]:
                    raise ValueError(
                        "备份清单记录的数据库版本与 deepspace.db 快照不一致"
                        f"（清单 v{manifest['db_user_version']}，实际 v{db_user_version}）"
                    )
                preview_version = db_user_version
                # 在临时副本上真实执行待应用的迁移，确认升级不会破坏数据或违反约束。
                if db_user_version < max_supported:
                    from app.core.database import migrate as _migrate_preview

                    try:
                        preview_version = int(_migrate_preview(con))
                    except Exception as exc:
                        raise ValueError(f"备份数据库迁移预检失败，已禁止恢复：{exc}") from exc
                    rows = con.execute("PRAGMA integrity_check").fetchall()
                    if len(rows) != 1 or rows[0][0] != "ok":
                        raise ValueError("备份数据库迁移后完整性检查失败：" + "；".join(str(r[0]) for r in rows[:3]))
                    fk_rows = con.execute("PRAGMA foreign_key_check").fetchall()
                    if fk_rows:
                        raise ValueError("备份数据库迁移后外键检查失败，已禁止恢复")
            finally:
                con.close()
        except sqlite3.DatabaseError as exc:
            raise ValueError(f"备份数据库无法读取或已损坏：{exc}") from exc
    return db_user_version, preview_version


def _inspect_backup(path: Path) -> dict[str, Any]:
    """完整校验备份：压缩包 CRC、清单、大小/SHA-256、JSON 结构、数据库完整性与版本。"""
    try:
        zf_ctx = zipfile.ZipFile(path, "r")
    except (zipfile.BadZipFile, OSError) as exc:
        raise ValueError("不是有效的 zip 备份文件（无法打开）") from exc
    with zf_ctx as zf:
        name_set = _validate_zip_entries(zf)
        manifest = _load_manifest(zf)
        legacy = _validate_manifest_schema(manifest)
        warnings, expected = _reconcile_entries(manifest, name_set, legacy)
        try:
            blobs = {name: zf.read(name) for name in sorted(name_set - {"manifest.json"})}
        except Exception as exc:
            raise ValueError("读取备份数据失败，压缩包可能已损坏") from exc

    _verify_blob_hashes(blobs, expected)
    _parse_backup_jsons(blobs, legacy)
    max_supported = _max_migration_version()
    db_user_version, preview_version = _verify_backup_database(blobs, manifest, legacy, max_supported)
    return {
        "ok": True,
        "file": str(path),
        "name": path.name,
        "size": path.stat().st_size,
        "schema": _BACKUP_SCHEMA if not legacy else (manifest.get("schema") or 1),
        "legacy": legacy,
        "app_version": str(manifest.get("version") or ""),
        "created_at": str(manifest.get("created_at") or ""),
        "trigger": str(manifest.get("trigger") or ""),
        "db_user_version": db_user_version,
        "current_supported_db_version": max_supported,
        "migration_preview_version": preview_version,
        "migration_checked": True,
        "will_migrate": db_user_version < max_supported,
        "entries": [
            {"path": name, "size": len(blobs[name]), "sha256": _sha256(blobs[name])}
            for name in sorted(blobs)
        ],
        "warnings": warnings,
        "message": "备份验证通过：压缩包完整、清单一致、数据库完整，版本兼容且迁移预检通过",
    }


def verify_backup(file: str, directory: str | None = None) -> dict[str, Any]:
    path = _resolve_allowed_backup(file, directory)
    return _inspect_backup(path)


def _read_local_api_key() -> str:
    if not AICHAT_PATH.is_file():
        return ""
    try:
        raw = json.loads(AICHAT_PATH.read_text(encoding="utf-8"))
        cfg = raw.get("config") if isinstance(raw, dict) else None
        return str(cfg.get("api_key") or "") if isinstance(cfg, dict) else ""
    except Exception:
        return ""


def _write_live_db_from_staged(staged_db: Path) -> None:
    """把已验证/迁移的暂存库通过 Online Backup API 事务性写回当前库。

    不替换数据库文件、不删除或强行 checkpoint WAL sidecar：其他连接即使在
    WAL 下持有读事务，也不会因为恢复而丢失本地尚未合并的日志或遇到锁文件错误。
    """
    src = sqlite3.connect(staged_db, timeout=15)
    try:
        dst = sqlite3.connect(DB_PATH, timeout=15)
        try:
            dst.execute("PRAGMA busy_timeout = 15000")
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()


def _read_restore_payloads(
    path: Path,
) -> tuple[dict[str, Any], bytes, bytes | None, bytes | None]:
    """读取已通过校验的备份内容：profile、db、progress、aichat。"""
    with zipfile.ZipFile(path, "r") as zf:
        restored_profile_raw = json.loads(zf.read("data/profile.json").decode("utf-8"))
        db_bytes = zf.read("data/deepspace.db")
        progress_bytes = zf.read("data/progress.json") if "data/progress.json" in zf.namelist() else None
        aichat_bytes = zf.read("data/aichat.json") if "data/aichat.json" in zf.namelist() else None
    return restored_profile_raw, db_bytes, progress_bytes, aichat_bytes


def _build_restored_profile(
    restored_profile_raw: dict[str, Any],
    local_backup: dict[str, Any],
    restored_at: str,
) -> dict[str, Any]:
    """规范化恢复的 profile，并标记为已 onboard、保留本机备份记录。"""
    new_profile = _normalize(restored_profile_raw)
    # Restored/migrated data belongs to an existing learner.
    new_profile["onboarding_done"] = True
    new_profile["backup"] = dict(local_backup)
    new_profile["updated_at"] = restored_at
    return new_profile


def _merge_restored_aichat(aichat_bytes: bytes | None, local_key: str) -> tuple[bytes | None, bool]:
    """合并恢复的 aichat 配置：本机 Key 优先，返回 (输出 bytes, 是否保留了本机 Key)。"""
    if aichat_bytes is None:
        return None, False
    restored_aichat = json.loads(aichat_bytes.decode("utf-8"))
    config = restored_aichat.get("config")
    key_preserved = False
    if isinstance(config, dict):
        if local_key and not str(config.get("api_key") or "").strip():
            config["api_key"] = local_key
            key_preserved = True
        elif not local_key and str(config.get("api_key") or "").strip():
            # 手工构造的旧备份可能带 Key；不以备份覆盖本机空 Key 以外的值
            pass
    aichat_out = json.dumps(restored_aichat, ensure_ascii=False, indent=2).encode("utf-8")
    return aichat_out, key_preserved


def _stage_database(td_path: Path, db_bytes: bytes, db_before: int) -> tuple[Path, int]:
    """在 staging 目录迁移备份数据库并做完整性/外键检查，返回 (staged_db, db_after)。"""
    staged_db = td_path / "deepspace.db"
    staged_db.write_bytes(db_bytes)
    db_after = db_before
    con = sqlite3.connect(staged_db)
    try:
        con.execute("PRAGMA foreign_keys = ON")
        from app.core.database import migrate as _migrate_db

        db_after = int(_migrate_db(con))
        chk = con.execute("PRAGMA integrity_check").fetchall()
        if len(chk) != 1 or chk[0][0] != "ok":
            raise ValueError("备份数据库迁移后完整性检查失败，未修改当前数据")
        fk = con.execute("PRAGMA foreign_key_check").fetchall()
        if fk:
            raise ValueError("备份数据库迁移后外键检查失败，未修改当前数据")
    finally:
        con.close()
    return staged_db, db_after


def _stage_json_files(
    td_path: Path,
    new_profile: dict[str, Any],
    progress_bytes: bytes | None,
    aichat_out: bytes | None,
) -> list[tuple[str, Path, bytes | None]]:
    """把恢复的 JSON 写进 staging 目录，返回待替换清单。"""
    staged: list[tuple[str, Path, bytes | None]] = []
    profile_bytes = json.dumps(new_profile, ensure_ascii=False, indent=2).encode("utf-8")
    for key, data in (
        ("profile.json", profile_bytes),
        ("progress.json", progress_bytes),
        ("aichat.json", aichat_out),
    ):
        # 旧备份可能不含 aichat.json：恢复时保留本机现有模型配置，不删除、不清空 Key。
        if key == "aichat.json" and data is None:
            continue
        src = td_path / ("new-" + key)
        if data is not None:
            src.write_bytes(data)
        staged.append((key, src, data))
    return staged


def _commit_with_rollback(
    staged: list[tuple[str, Path, bytes | None]],
    staged_db: Path,
    destinations: dict[str, Path],
    old_files: dict[str, bytes | None],
) -> None:
    """替换 JSON 文件并用 Online Backup API 原子写回数据库；失败时回滚已写文件。

    回滚失败时用 add_note 追加上下文（不改异常类型，router 依赖
    ValueError/RuntimeError/OSError 映射 400/409/500）。
    """
    written: list[str] = []
    try:
        for key, src, data in staged:
            dest = destinations[key]
            if data is not None:
                os.replace(src, dest)
            elif dest.exists():
                dest.unlink()
            written.append(key)
        # 用 SQLite Online Backup API 原子写回当前库；不删除 WAL/SHM、
        # 不用 os.replace 绕过其他连接正在使用的数据库文件。
        _write_live_db_from_staged(staged_db)
    except Exception as exc:
        failed: list[str] = []
        for key in written:
            dest = destinations[key]
            old = old_files[key]
            try:
                if old is None:
                    if dest.exists():
                        dest.unlink()
                else:
                    dest.write_bytes(old)
            except OSError as rollback_exc:
                failed.append(f"{key}: {rollback_exc}")
        if failed:
            # 回滚失败＝磁盘上是半恢复状态，必须留下痕迹。原异常类型
            # 不能改（router 按 ValueError/RuntimeError/OSError 映射
            # 400/409/500），所以用 add_note 追加上下文而不是改抛异常。
            log.error(
                "备份恢复失败且回滚不完整（%d/%d）：%s",
                len(failed),
                len(written),
                "；".join(failed),
            )
            exc.add_note(
                f"回滚未完成（{len(failed)}/{len(written)} 个文件），"
                f"以下文件可能处于半恢复状态：{'；'.join(failed)}"
            )
        raise


def restore_backup(
    file: str,
    directory: str | None = None,
    confirm: bool = False,
) -> dict[str, Any]:
    """验证通过后恢复备份：先为当前数据做安全备份，再替换白名单文件。"""
    if not confirm:
        raise ValueError("恢复会覆盖当前学习数据，请先明确确认恢复")
    path = _resolve_allowed_backup(file, directory)
    if not _backup_lock.acquire(blocking=False):
        raise RuntimeError("已有备份或恢复任务正在进行，请稍后再试")
    try:
        summary = _inspect_backup(path)
        local_profile = _load_raw()
        local_backup = dict(local_profile.get("backup") or {})
        local_key = _read_local_api_key()
        restored_at = _now()

        # 1) 恢复前安全备份当前数据（不修改本机最近备份记录）
        BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        safety = _build_backup(BACKUP_DIR, "pre-restore", record_profile=False)

        # 2) 读取已通过校验的备份 bytes
        restored_profile_raw, db_bytes, progress_bytes, aichat_bytes = _read_restore_payloads(path)
        new_profile = _build_restored_profile(restored_profile_raw, local_backup, restored_at)
        aichat_out, key_preserved = _merge_restored_aichat(aichat_bytes, local_key)

        destinations = {
            "profile.json": DATA_DIR / "profile.json",
            "progress.json": DATA_DIR / "progress.json",
            "aichat.json": DATA_DIR / "aichat.json",
        }
        old_files = {
            key: (dest.read_bytes() if dest.exists() else None)
            for key, dest in destinations.items()
        }

        with tempfile.TemporaryDirectory(prefix=".restore-", dir=str(DATA_DIR)) as td:
            td_path = Path(td)
            db_before = summary["db_user_version"]
            staged_db, db_after = _stage_database(td_path, db_bytes, db_before)
            staged = _stage_json_files(td_path, new_profile, progress_bytes, aichat_out)
            _commit_with_rollback(staged, staged_db, destinations, old_files)

        return {
            "ok": True,
            "file": str(path),
            "name": path.name,
            "restored_at": restored_at,
            "db_user_version_from": db_before,
            "db_user_version_to": db_after,
            "migrated": db_before != db_after,
            "safety_file": safety["file"],
            "safety_name": safety["name"],
            "api_key_preserved": key_preserved,
            "warnings": summary.get("warnings", []),
            "message": "备份已恢复；恢复前数据已保存为安全备份，请重新载入工作区。",
        }
    finally:
        _backup_lock.release()


def maybe_auto_backup(min_interval_seconds: int = 600) -> dict[str, Any] | None:
    """开启自动备份且距上次备份超过节流间隔时备份一次；未开启或失败返回 None。"""
    profile = _load_raw()
    backup = profile.get("backup") or {}
    if not backup.get("enabled") or not (backup.get("directory") or "").strip():
        return None
    last_at = backup.get("last_at")
    if last_at:
        try:
            last_ts = datetime.fromisoformat(str(last_at)).timestamp()
            if time.time() - last_ts < min_interval_seconds:
                return None
        except Exception:
            pass
    try:
        return run_backup(trigger="auto")
    except Exception:
        return None


def schedule_auto_backup() -> None:
    """后端异步触发一次自动备份检查（不阻塞请求）。"""
    global _auto_backup_thread
    profile = _load_raw()
    backup = profile.get("backup") or {}
    if not backup.get("enabled") or not (backup.get("directory") or "").strip():
        return
    if _auto_backup_thread and _auto_backup_thread.is_alive():
        return

    def _work() -> None:
        maybe_auto_backup()

    t = threading.Thread(target=_work, daemon=True, name="deepspace-auto-backup")
    _auto_backup_thread = t
    t.start()


def catalog_payload() -> dict[str, Any]:
    data = get_catalog()
    data["default_learning_by_ui"] = DEFAULT_LEARNING_BY_UI
    data["app"] = {"name": "DeepSpace", "version": APP_VERSION}
    return data


def _load_progress_all() -> dict[str, Any]:
    if PROGRESS_PATH.is_file():
        try:
            data = json.loads(PROGRESS_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def get_progress(language: str) -> dict[str, Any]:
    code = str(language or "").strip().lower()
    if code not in _LEARNING_CODES:
        raise ValueError("不支持的语言")
    data = _load_progress_all().get(code) or {}
    return {"language": code, "progress": data if isinstance(data, dict) else {}}


def save_progress(language: str, progress: dict[str, Any]) -> dict[str, Any]:
    code = str(language or "").strip().lower()
    if code not in _LEARNING_CODES:
        raise ValueError("不支持的语言")
    if not isinstance(progress, dict):
        progress = {}
    # 只保存精简的结构，避免任意大对象写入数据目录
    clean: dict[str, Any] = {}
    for kind in ("char", "vocab", "phrase"):
        part = progress.get(kind)
        if isinstance(part, dict):
            clean[kind] = {str(k)[:80]: 1 for k, v in list(part.items())[:2000] if v}
    if isinstance(progress.get("quiz"), (int, float)):
        clean["quiz"] = int(progress.get("quiz"))
    data = _load_progress_all()
    data[code] = clean
    PROGRESS_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = PROGRESS_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(PROGRESS_PATH)
    return {"language": code, "progress": clean}
