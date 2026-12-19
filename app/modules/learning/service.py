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
  全部成功后才原子替换；任何一步失败都不会用未验证的数据覆盖当前数据。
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
from app.modules.learning.catalog import (
    DEFAULT_LEARNING_BY_UI,
    GOALS,
    LANGUAGES,
    LEVELS,
    UI_LANGUAGES,
    get_catalog,
)
from app.modules.learning import course_catalog

_UI_CODES = {item["code"] for item in UI_LANGUAGES}
_LEARNING_CODES = {item["code"] for item in LANGUAGES}
_GOAL_CODES = {item["code"] for item in GOALS}
_LEVEL_CODES = {item["code"] for item in LEVELS}

_backup_lock = threading.Lock()
_auto_backup_thread: threading.Thread | None = None
PROGRESS_PATH = DATA_DIR / "progress.json"
AICHAT_PATH = AICHAT_STORE_PATH

_BACKUP_SCHEMA = 2
_BACKUP_CORE_FILES = ("data/deepspace.db", "data/profile.json")
_BACKUP_OPTIONAL_FILES = ("data/progress.json", "data/aichat.json")
_BACKUP_ALLOWED_FILES = frozenset(("manifest.json", *_BACKUP_CORE_FILES, *_BACKUP_OPTIONAL_FILES))
_BACKUP_MAX_DB_BYTES = 2 * 1024 * 1024 * 1024
_BACKUP_MAX_JSON_BYTES = 64 * 1024 * 1024
_BACKUP_MAX_MANIFEST_BYTES = 1 * 1024 * 1024
_BACKUP_NAME_RE = re.compile(r"^deepspace-.*\.zip$", re.IGNORECASE)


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
    base["course_id"] = course_catalog.normalize_course_id(
        base["learning_language"], base.get("course_id")
    )
    base["onboarding_done"] = bool(base.get("onboarding_done"))
    base["backup"]["enabled"] = bool(base["backup"].get("enabled"))
    base["backup"]["directory"] = str(base["backup"].get("directory") or "")
    return base


def _load_raw() -> dict[str, Any]:
    if PROFILE_PATH.is_file():
        try:
            data = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return _normalize(data)
        except Exception:
            pass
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


def get_profile() -> dict[str, Any]:
    profile = _normalize(_load_raw())
    profile["data_dir"] = str(DATA_DIR)
    return profile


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
            current_course = str(profile.get("course_id") or "").strip()
            if not course_catalog.find_course(lang, current_course):
                default = course_catalog.default_course(lang)
                profile["course_id"] = default["id"] if default else ""
    if patch.get("course_id") is not None:
        course_id = str(patch["course_id"]).strip()
        course = course_catalog.find_course(profile["learning_language"], course_id)
        if not course:
            raise ValueError("所选课程不存在或不属于当前学习语种")
        profile["course_id"] = course["id"]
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
        "format": "deepspace-backup-v2",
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
                    add_bytes("data/progress.json", PROGRESS_PATH.read_bytes())

                chk = sqlite3.connect(snap)
                try:
                    user_version = int(chk.execute("PRAGMA user_version").fetchone()[0])
                finally:
                    chk.close()
                manifest["db_user_version"] = user_version
                manifest["entries"].sort(key=lambda item: item["path"])
                zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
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


def _inspect_backup(path: Path) -> dict[str, Any]:
    """完整校验备份：压缩包 CRC、清单、大小/SHA-256、JSON 结构、数据库完整性与版本。"""
    try:
        zf_ctx = zipfile.ZipFile(path, "r")
    except (zipfile.BadZipFile, OSError) as exc:
        raise ValueError("不是有效的 zip 备份文件（无法打开）") from exc
    with zf_ctx as zf:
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
        try:
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        except Exception as exc:
            raise ValueError("备份 manifest.json 无法解析") from exc
        if not isinstance(manifest, dict) or manifest.get("app") != "DeepSpace":
            raise ValueError("备份清单不是 DeepSpace 生成的格式")
        schema = manifest.get("schema")
        legacy = schema is None or schema == 1
        if not legacy and schema != _BACKUP_SCHEMA:
            raise ValueError(f"不支持的备份格式版本：{schema!r}（当前支持 schema {_BACKUP_SCHEMA}）")
        entries = manifest.get("entries")
        if not isinstance(entries, list) or not entries:
            raise ValueError("备份清单缺少文件条目")
        data_names = name_set - {"manifest.json"}
        warnings: list[str] = [str(w) for w in (manifest.get("warnings") or []) if isinstance(w, str)]
        expected: dict[str, dict[str, Any]] | None = None
        if legacy:
            if not all(isinstance(item, str) and item in data_names for item in entries):
                raise ValueError("备份清单条目与压缩包内容不一致")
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
                if not isinstance(size, int) or size < 0 or not isinstance(digest, str) or len(digest) != 64:
                    raise ValueError(f"备份清单条目缺少有效的大小或 SHA-256：{arc}")
                if arc in expected:
                    raise ValueError(f"备份清单条目重复：{arc}")
                expected[arc] = item
            if set(expected) != data_names:
                raise ValueError("备份清单与压缩包内容不一致（存在未登记或缺失的文件）")
        try:
            blobs = {name: zf.read(name) for name in sorted(data_names)}
        except Exception as exc:
            raise ValueError("读取备份数据失败，压缩包可能已损坏") from exc

    if expected is not None:
        for name, data in blobs.items():
            item = expected[name]
            if len(data) != item["size"]:
                raise ValueError(f"备份文件大小与清单不一致：{name}")
            if _sha256(data) != str(item["sha256"]).lower():
                raise ValueError(f"备份文件 SHA-256 校验失败：{name}")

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
    if "data/progress.json" in blobs:
        parse_json("data/progress.json")
    if "data/aichat.json" in blobs:
        parse_json("data/aichat.json")

    max_supported = _max_migration_version()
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
                preview_version = db_user_version
                # 在临时副本上真实执行待应用的迁移，确认升级不会破坏数据或违反约束；
                # 验证阶段绝不触碰当前数据库。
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
    return {
        "ok": True,
        "file": str(path),
        "name": path.name,
        "size": path.stat().st_size,
        "schema": _BACKUP_SCHEMA if not legacy else (schema or 1),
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
        with zipfile.ZipFile(path, "r") as zf:
            restored_profile_raw = json.loads(zf.read("data/profile.json").decode("utf-8"))
            db_bytes = zf.read("data/deepspace.db")
            progress_bytes = zf.read("data/progress.json") if "data/progress.json" in zf.namelist() else None
            aichat_bytes = zf.read("data/aichat.json") if "data/aichat.json" in zf.namelist() else None

        new_profile = _normalize(restored_profile_raw)
        new_profile["backup"] = dict(local_backup)
        new_profile["updated_at"] = restored_at

        aichat_out: bytes | None = None
        key_preserved = False
        if aichat_bytes is not None:
            restored_aichat = json.loads(aichat_bytes.decode("utf-8"))
            config = restored_aichat.get("config")
            if isinstance(config, dict):
                if local_key and not str(config.get("api_key") or "").strip():
                    config["api_key"] = local_key
                    key_preserved = True
                elif not local_key and str(config.get("api_key") or "").strip():
                    # 手工构造的旧备份可能带 Key；不以备份覆盖本机空 Key 以外的值
                    pass
            aichat_out = json.dumps(restored_aichat, ensure_ascii=False, indent=2).encode("utf-8")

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
            staged_db = td_path / "deepspace.db"
            staged_db.write_bytes(db_bytes)
            db_before = summary["db_user_version"]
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

            written: list[str] = []
            try:
                for key, src, data in staged:
                    dest = destinations[key]
                    if data is not None:
                        os.replace(src, dest)
                    elif dest.exists():
                        dest.unlink()
                    written.append(key)
                # 尽量把当前 WAL 合入旧主库，再替换主库并清理旧的 sidecar，避免旧 WAL 污染新库
                try:
                    old_con = sqlite3.connect(DB_PATH, timeout=10)
                    try:
                        old_con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
                    finally:
                        old_con.close()
                except sqlite3.Error:
                    pass
                for suffix in ("-wal", "-shm"):
                    side = Path(str(DB_PATH) + suffix)
                    if side.exists():
                        side.unlink()
                os.replace(staged_db, DB_PATH)
            except Exception:
                for key in written:
                    dest = destinations[key]
                    old = old_files[key]
                    try:
                        if old is None:
                            if dest.exists():
                                dest.unlink()
                        else:
                            dest.write_bytes(old)
                    except OSError:
                        pass
                raise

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
