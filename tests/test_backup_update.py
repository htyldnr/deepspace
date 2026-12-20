# -*- coding: utf-8 -*-
"""备份/校验/恢复 与 更新检测 的隔离回归测试。

运行：
    .venv/Scripts/python.exe -B -m unittest tests.test_backup_update -v

测试只使用 TemporaryDirectory 与 127.0.0.1 临时 HTTP 服务，不接触真实 data/ 或外网。
"""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import tempfile
import threading
import tomllib
import unittest
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from app.core.config import (
    APP_VERSION,
    MIGRATIONS_DIR,
    PUBLIC_UPDATE_FEED_URL,
    apply_public_update_defaults,
)
from app.modules.learning import service as learning
from app.modules.update import service as update
from app.modules.update.service import FeedError, compare_versions, validate_feed


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class _FeedHandler(BaseHTTPRequestHandler):
    body = b"{}"
    status = 200
    content_type = "application/json"
    requests = 0

    def do_GET(self):  # noqa: N802
        type(self).requests += 1
        data = type(self).body
        self.send_response(type(self).status)
        self.send_header("Content-Type", type(self).content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args, **kwargs):  # noqa: D401
        return


def valid_feed(**overrides):
    feed = {
        "schema": 1,
        "channel": "stable",
        "latest": "9.0.0",
        "published_at": "2026-12-18T12:00:00+08:00",
        "release_notes": "修复备份恢复边界情况\n增加更新检测",
        "release_url": "https://example.com/deepspace/releases/v9.0.0",
        "minimum_supported_version": "0.2.0",
        "required": False,
        "assets": [
            {
                "platform": "windows-x64",
                "kind": "installer",
                "name": "DeepSpace-Setup-9.0.0.exe",
                "url": "https://example.com/deepspace/download/DeepSpace-Setup-9.0.0.exe",
                "sha256": "a" * 64,
                "size": 123456789,
            }
        ],
    }
    feed.update(overrides)
    return feed


class BackupServiceTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="deepspace-backup-test-")
        self.root = Path(self._tmp.name)
        self.data = self.root / "data"
        self.data.mkdir()
        self.backups = self.data / "backups"
        self.external = self.root / "external-backups"
        self.db_path = self.data / "deepspace.db"
        self.profile_path = self.data / "profile.json"
        self.progress_path = self.data / "progress.json"
        self.aichat_path = self.data / "aichat.json"
        self._patches = [
            mock.patch.object(learning, "DATA_DIR", self.data),
            mock.patch.object(learning, "DB_PATH", self.db_path),
            mock.patch.object(learning, "PROFILE_PATH", self.profile_path),
            mock.patch.object(learning, "PROGRESS_PATH", self.progress_path),
            mock.patch.object(learning, "AICHAT_PATH", self.aichat_path),
            mock.patch.object(learning, "BACKUP_DIR", self.backups),
        ]
        for p in self._patches:
            p.start()
            self.addCleanup(p.stop)
        self.addCleanup(self._tmp.cleanup)
        self._make_current_db()

    def _make_current_db(self, marker: str = "local"):
        con = sqlite3.connect(self.db_path)
        try:
            con.executescript((MIGRATIONS_DIR / "001_init.sql").read_text(encoding="utf-8"))
            for path in sorted(MIGRATIONS_DIR.glob("*.sql"))[1:]:
                con.executescript(path.read_text(encoding="utf-8"))
                version = int(path.name.split("_", 1)[0])
                con.execute(f"PRAGMA user_version = {version}")
            con.commit()
        finally:
            con.close()

    def _make_old_db(self, version: int = 8):
        tmp = self.root / "old.db"
        if tmp.exists():
            tmp.unlink()
        con = sqlite3.connect(tmp)
        try:
            for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
                v = int(path.name.split("_", 1)[0])
                if v > version:
                    break
                con.executescript(path.read_text(encoding="utf-8"))
                con.execute(f"PRAGMA user_version = {v}")
            con.commit()
        finally:
            con.close()
        return tmp

    def _write_profile(self, **patch):
        profile = learning.default_profile()
        profile.update({"learning_language": "fr", "goal": "daily", "level": "elementary", "onboarding_done": True})
        profile.update(patch)
        self.profile_path.write_text(json.dumps(profile, ensure_ascii=False, indent=2), encoding="utf-8")

    def _seed_a(self):
        self._write_profile(level="elementary")
        self.progress_path.write_text(json.dumps({"fr": {"learned": 3}}), encoding="utf-8")
        self.aichat_path.write_text(
            json.dumps(
                {
                    "config": {
                        "provider": "deepseek",
                        "base_url": "https://api.deepseek.com",
                        "model": "deepseek-chat",
                        "api_key": "sk-SECRET-backup-must-not-leak",
                    },
                    "messages": [{"role": "user", "content": "bonjour"}],
                },
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )

    def _seed_b(self):
        self._write_profile(learning_language="en", level="starter", onboarding_done=False)
        self.progress_path.write_text(json.dumps({"en": {"learned": 99}}), encoding="utf-8")
        self.aichat_path.write_text(
            json.dumps({"config": {"provider": "local", "model": "m2", "api_key": "sk-LOCAL-KEEP"}, "messages": []}),
            encoding="utf-8",
        )

    def _raw_bytes(self, name: str):
        return (self.data / name).read_bytes() if (self.data / name).exists() else None

    def _forge_backup(self, source: str | Path, name: str, mutate, *, refresh_hashes: bool = True) -> Path:
        """基于真实备份改写一个包；默认同步更新清单中的大小/哈希，只让目标字段失效。"""
        with zipfile.ZipFile(source) as zin:
            files = {info.filename: zin.read(info.filename) for info in zin.infolist()}
        manifest = json.loads(files.pop("manifest.json"))
        mutate(files, manifest)
        if refresh_hashes:
            for entry in manifest.get("entries", []):
                if isinstance(entry, dict) and entry.get("path") in files:
                    data = files[entry["path"]]
                    entry["size"] = len(data)
                    entry["sha256"] = sha256_bytes(data)
        files["manifest.json"] = json.dumps(manifest, ensure_ascii=False).encode("utf-8")
        dest = self.external / name
        with zipfile.ZipFile(dest, "w") as zout:
            for arcname, data in files.items():
                zout.writestr(arcname, data)
        return dest

    def test_run_verify_manifest_whitelist_and_key_sanitization(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        self.assertTrue(result["ok"])
        self.assertTrue(result["name"].startswith("DeepSpace-backup-"))
        self.assertEqual(result["schema"], 2)
        self.assertEqual(Path(result["file"]).parent, self.external.resolve())

        checked = learning.verify_backup(result["name"])
        self.assertTrue(checked["ok"])
        self.assertEqual(checked["schema"], 2)
        self.assertFalse(checked["legacy"])
        self.assertEqual(checked["db_user_version"], learning._max_migration_version())
        self.assertFalse(checked["will_migrate"])
        self.assertEqual(
            {e["path"] for e in checked["entries"]},
            {"data/deepspace.db", "data/profile.json", "data/progress.json", "data/aichat.json"},
        )

        with zipfile.ZipFile(result["file"]) as zf:
            names = set(zf.namelist())
            self.assertEqual(
                names,
                {"manifest.json", "data/deepspace.db", "data/profile.json", "data/progress.json", "data/aichat.json"},
            )
            manifest = json.loads(zf.read("manifest.json"))
            self.assertEqual(manifest["app"], "DeepSpace")
            self.assertEqual(manifest["schema"], 2)
            self.assertFalse(manifest["contains_api_key"])
            for entry in manifest["entries"]:
                data = zf.read(entry["path"])
                self.assertEqual(len(data), entry["size"])
                self.assertEqual(sha256_bytes(data), entry["sha256"])
            profile_snapshot = json.loads(zf.read("data/profile.json"))
            self.assertEqual(profile_snapshot["backup"]["directory"], "")
            aichat = json.loads(zf.read("data/aichat.json"))
            self.assertEqual(aichat["config"]["api_key"], "")
            self.assertEqual(aichat["config"]["model"], "deepseek-chat")
            self.assertEqual(aichat["messages"], [{"role": "user", "content": "bonjour"}])
            for info in zf.infolist():
                self.assertNotIn(b"sk-SECRET-backup-must-not-leak", zf.read(info.filename))
                self.assertNotIn("ecdict", info.filename)
            self.assertFalse(any("stardict" in name or "backups" in name for name in names))

        # 备份不修改本机 profile 的目录与学习设置，但记录本机最近一次备份路径
        local = learning._load_raw()
        self.assertEqual(local["learning_language"], "fr")
        self.assertEqual(local["backup"]["directory"], str(self.external.resolve()))
        self.assertEqual(local["backup"]["last_file"], result["file"])
        self.assertIn("SECRET", self.aichat_path.read_text(encoding="utf-8"))

    def test_inventory_lists_external_and_local_backups(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        r1 = learning.run_backup(trigger="manual")
        inventory = learning.list_backups()
        self.assertTrue(inventory["ok"])
        names = [b["name"] for b in inventory["backups"]]
        self.assertIn(r1["name"], names)
        self.assertTrue(any(Path(b["file"]).parent == self.external.resolve() for b in inventory["backups"]))
        self.assertEqual(inventory["current_version"], APP_VERSION)
        item = next(b for b in inventory["backups"] if b["name"] == r1["name"])
        self.assertTrue(item["valid_manifest"])
        self.assertEqual(item["version"], APP_VERSION)
        self.assertEqual(item["db_user_version"], learning._max_migration_version())
        # 非 DeepSpace 文件与子目录不进入列表
        (self.external / "other.zip").write_bytes(b"not ours")
        (self.external / "DeepSpace-dir.zip").mkdir()
        self.assertNotIn("other.zip", [b["name"] for b in learning.list_backups()["backups"]])

    def test_backup_directory_inside_data_or_relative_rejected(self):
        self._seed_a()
        for bad in (str(self.data), str(self.data / "nested"), "relative/dir"):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    learning.update_profile({"backup_directory": bad})
        learning.update_profile({"backup_directory": str(self.external)})
        self.assertEqual(learning._load_raw()["backup"]["directory"], str(self.external.resolve()))
        learning.update_profile({"backup_directory": ""})
        self.assertEqual(learning._load_raw()["backup"]["directory"], "")
        with self.assertRaises(ValueError):
            learning.run_backup(str(self.data / "child"))

    def test_tampered_hash_and_extra_file_are_rejected(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        src = Path(result["file"])
        tampered = self.external / "DeepSpace-tampered.zip"
        with zipfile.ZipFile(src) as zin, zipfile.ZipFile(tampered, "w") as zout:
            for info in zin.infolist():
                data = zin.read(info.filename)
                if info.filename == "data/aichat.json":
                    data = data.replace(b"bonjour", b"bonsoir")
                zout.writestr(info.filename, data)
        with self.assertRaisesRegex(ValueError, "SHA-256|大小"):
            learning.verify_backup(tampered.name)

        extra = self.external / "DeepSpace-extra.zip"
        with zipfile.ZipFile(src) as zin, zipfile.ZipFile(extra, "w") as zout:
            for info in zin.infolist():
                zout.writestr(info.filename, zin.read(info.filename))
            zout.writestr("../escape.txt", "nope")
        with self.assertRaisesRegex(ValueError, "未预期"):
            learning.verify_backup(extra.name)

        # 未登记的额外条目同样拒绝
        unlisted = self.external / "DeepSpace-unlisted.zip"
        with zipfile.ZipFile(src) as zin, zipfile.ZipFile(unlisted, "w") as zout:
            for info in zin.infolist():
                zout.writestr(info.filename, zin.read(info.filename))
            zout.writestr("data/extra.json", "{}")
        with self.assertRaisesRegex(ValueError, "未预期"):
            learning.verify_backup(unlisted.name)

    def test_corrupt_sqlite_with_matching_hash_is_rejected(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        bad = self.external / "DeepSpace-corrupt-db.zip"
        with zipfile.ZipFile(result["file"]) as zin:
            files = {info.filename: zin.read(info.filename) for info in zin.infolist()}
        files["data/deepspace.db"] = b"SQLite format 3\x00" + b"not-a-real-database" * 200
        manifest = json.loads(files["manifest.json"])
        for entry in manifest["entries"]:
            data = files[entry["path"]]
            entry["size"] = len(data)
            entry["sha256"] = sha256_bytes(data)
        files["manifest.json"] = json.dumps(manifest).encode("utf-8")
        with zipfile.ZipFile(bad, "w") as zout:
            for name, data in files.items():
                zout.writestr(name, data)
        with self.assertRaisesRegex(ValueError, "数据库"):
            learning.verify_backup(bad.name)

    def test_future_db_version_requires_upgrade(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        future = self.external / "DeepSpace-future.zip"
        with zipfile.ZipFile(result["file"]) as zin:
            files = {info.filename: zin.read(info.filename) for info in zin.infolist()}
        db_tmp = self.root / "future.db"
        db_tmp.write_bytes(files["data/deepspace.db"])
        con = sqlite3.connect(db_tmp)
        con.execute("PRAGMA user_version = 999")
        con.commit()
        con.close()
        files["data/deepspace.db"] = db_tmp.read_bytes()
        manifest = json.loads(files["manifest.json"])
        for entry in manifest["entries"]:
            data = files[entry["path"]]
            entry["size"] = len(data)
            entry["sha256"] = sha256_bytes(data)
        files["manifest.json"] = json.dumps(manifest).encode("utf-8")
        with zipfile.ZipFile(future, "w") as zout:
            for name, data in files.items():
                zout.writestr(name, data)
        with self.assertRaisesRegex(ValueError, "高于当前程序支持"):
            learning.verify_backup(future.name)

    def test_path_traversal_outside_allowed_roots_rejected(self):
        self._seed_a()
        outside = self.root / "outside"
        outside.mkdir()
        zap = outside / "DeepSpace-outside.zip"
        zap.write_bytes(b"zip")
        for raw in (str(zap), "../outside/DeepSpace-outside.zip", "other.zip"):
            with self.subTest(raw=raw):
                with self.assertRaises(ValueError):
                    learning.verify_backup(raw)

    def test_restore_requires_confirm_and_roundtrips_with_safety_backup(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        backup_a = learning.run_backup(str(self.external), trigger="manual")
        b_bytes = {
            "profile": self.profile_path.read_bytes(),
            "progress": self.progress_path.read_bytes(),
            "aichat": self.aichat_path.read_bytes(),
        }
        self._seed_b()
        learning.update_profile({"backup_directory": str(self.external)})
        b_bytes["aichat"] = self.aichat_path.read_bytes()
        with self.assertRaisesRegex(ValueError, "确认"):
            learning.restore_backup(backup_a["name"], confirm=False)
        self.assertEqual(self.aichat_path.read_bytes(), b_bytes["aichat"])
        self.assertEqual(learning._load_raw()["learning_language"], "en")

        restored = learning.restore_backup(backup_a["name"], confirm=True)
        self.assertTrue(restored["ok"])
        self.assertEqual(restored["db_user_version_from"], learning._max_migration_version())
        self.assertEqual(restored["db_user_version_to"], learning._max_migration_version())
        self.assertFalse(restored["migrated"])
        self.assertTrue(Path(restored["safety_file"]).is_file())
        self.assertEqual(learning.verify_backup(Path(restored["safety_file"]).name)["ok"], True)
        self.assertEqual(learning._load_raw()["learning_language"], "fr")
        self.assertEqual(json.loads(self.progress_path.read_text())["fr"]["learned"], 3)
        self.assertEqual(json.loads(self.profile_path.read_text())["level"], "elementary")
        # 备份内 Key 已脱敏为空，恢复后保留本机现有 Key
        self.assertTrue(restored["api_key_preserved"])
        self.assertEqual(json.loads(self.aichat_path.read_text())["config"]["api_key"], "sk-LOCAL-KEEP")
        con = sqlite3.connect(self.db_path)
        try:
            self.assertEqual(con.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(con.execute("PRAGMA user_version").fetchone()[0], learning._max_migration_version())
        finally:
            con.close()

    def test_restore_old_database_migrates_before_replace(self):
        self._seed_b()
        learning.update_profile({"backup_directory": str(self.external)})
        old_db = self._make_old_db(8)
        profile_obj = learning.default_profile()
        profile_obj.update({"learning_language": "fr", "goal": "work", "level": "starter", "onboarding_done": True})
        files = {
            "data/profile.json": json.dumps(profile_obj, ensure_ascii=False).encode("utf-8"),
            "data/deepspace.db": old_db.read_bytes(),
            "data/progress.json": b'{"fr": {"learned": 7}}',
        }
        manifest = {
            "app": "DeepSpace",
            "schema": 2,
            "format": "deepspace-backup-v2",
            "version": "0.2.0",
            "created_at": "2026-12-01T10:00:00+08:00",
            "trigger": "manual",
            "contains_api_key": False,
            "entries": [
                {"path": name, "size": len(data), "sha256": sha256_bytes(data)} for name, data in sorted(files.items())
            ],
            "warnings": [],
            "db_user_version": 8,
        }
        old_zip = self.external / "DeepSpace-old-v8.zip"
        with zipfile.ZipFile(old_zip, "w") as zf:
            for name, data in files.items():
                zf.writestr(name, data)
            zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False))

        checked = learning.verify_backup(old_zip.name)
        self.assertEqual(checked["db_user_version"], 8)
        self.assertEqual(checked["current_supported_db_version"], learning._max_migration_version())
        self.assertEqual(checked["migration_preview_version"], learning._max_migration_version())
        self.assertTrue(checked["migration_checked"])
        self.assertTrue(checked["will_migrate"])

        restored = learning.restore_backup(old_zip.name, confirm=True)
        self.assertTrue(restored["ok"])
        self.assertTrue(restored["migrated"])
        self.assertEqual(restored["db_user_version_from"], 8)
        self.assertEqual(restored["db_user_version_to"], learning._max_migration_version())
        self.assertEqual(learning._load_raw()["learning_language"], "fr")
        self.assertEqual(learning._load_raw()["goal"], "work")
        con = sqlite3.connect(self.db_path)
        try:
            self.assertEqual(con.execute("PRAGMA user_version").fetchone()[0], learning._max_migration_version())
            tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertIn("learning_activity", tables)
            self.assertIn("ai_cache", tables)
            self.assertEqual(con.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        finally:
            con.close()
        # 旧备份没有 aichat.json：不覆盖/不删除本机现有 AI 配置
        self.assertIn("sk-LOCAL-KEEP", self.aichat_path.read_text(encoding="utf-8"))

    def test_verify_rejects_backup_whose_migration_preview_fails(self):
        """迁移预检失败必须在校验阶段阻止恢复，且不能改动当前数据库。"""
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        before = self.db_path.read_bytes()
        import app.core.database as core_db

        with mock.patch.object(learning, "_max_migration_version", return_value=99), mock.patch.object(
            core_db, "migrate", side_effect=sqlite3.IntegrityError("simulated broken migration")
        ):
            with self.assertRaises(ValueError) as ctx:
                learning.verify_backup(result["name"])
        self.assertIn("迁移预检失败", str(ctx.exception))
        self.assertEqual(self.db_path.read_bytes(), before)

    def test_verify_rejects_bad_v2_metadata_and_inconsistent_entries(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        src = Path(result["file"])

        def set_key(key, value):
            return lambda files, manifest: manifest.__setitem__(key, value)

        metadata_cases = [
            ("format", lambda f, m: m.__setitem__("format", "deepspace-backup-v1"), "格式标识"),
            ("version", set_key("version", ""), "来源版本"),
            ("api-flag", set_key("contains_api_key", True), "contains_api_key"),
            ("api-missing", lambda f, m: m.pop("contains_api_key"), "contains_api_key"),
            ("warnings", set_key("warnings", "not-a-list"), "warnings"),
            ("db-type", set_key("db_user_version", "13"), "db_user_version"),
            ("db-mismatch", set_key("db_user_version", learning._max_migration_version() - 1), "不一致"),
            ("schema-bool", set_key("schema", True), "格式版本"),
            (
                "digest-chars",
                lambda f, m: m["entries"][0].__setitem__("sha256", "z" * 64),
                "SHA-256",
            ),
            ("size-bool", lambda f, m: m["entries"][0].__setitem__("size", True), "大小或 SHA-256"),
        ]
        for label, mutate, pattern in metadata_cases:
            with self.subTest(meta=label):
                # 清单条目本身的校验字段被破坏时不再自动重算覆盖它们。
                bad = self._forge_backup(
                    src, f"DeepSpace-bad-{label}.zip", mutate, refresh_hashes=label not in ("digest-chars", "size-bool")
                )
                with self.assertRaisesRegex(ValueError, pattern):
                    learning.verify_backup(bad.name)

        def set_json(path, value):
            return lambda files, manifest: files.__setitem__(path, value)

        structure_cases = [
            (
                "profile-lang",
                lambda f, m: f.__setitem__(
                    "data/profile.json",
                    json.dumps({**json.loads(f["data/profile.json"]), "learning_language": "xx"}).encode(),
                ),
                "学习语言",
            ),
            (
                "profile-missing",
                lambda f, m: f.__setitem__(
                    "data/profile.json",
                    json.dumps({k: v for k, v in json.loads(f["data/profile.json"]).items() if k != "goal"}).encode(),
                ),
                "缺少有效的学习配置",
            ),
            ("progress-language", set_json("data/progress.json", b'{"xx": {"learned": 1}}'), "progress.json"),
            ("progress-value", set_json("data/progress.json", b'{"fr": [1, 2]}'), "progress.json"),
            ("aichat-config", set_json("data/aichat.json", b'{"config": "broken"}'), "aichat.json"),
        ]
        for label, mutate, pattern in structure_cases:
            with self.subTest(structure=label):
                bad = self._forge_backup(src, f"DeepSpace-bad-{label}.zip", mutate)
                with self.assertRaisesRegex(ValueError, pattern):
                    learning.verify_backup(bad.name)

    def test_legacy_schema_one_still_verifies_but_must_register_all_files(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(str(self.external), trigger="manual")
        with zipfile.ZipFile(result["file"]) as zin:
            files = {i.filename: zin.read(i.filename) for i in zin.infolist() if i.filename != "manifest.json"}
        manifest = {"app": "DeepSpace", "schema": 1, "entries": sorted(files)}
        legacy = self.external / "DeepSpace-legacy-v1.zip"
        with zipfile.ZipFile(legacy, "w") as zout:
            for arcname, data in files.items():
                zout.writestr(arcname, data)
            zout.writestr("manifest.json", json.dumps(manifest))
        checked = learning.verify_backup(legacy.name)
        self.assertTrue(checked["ok"])
        self.assertTrue(checked["legacy"])
        self.assertEqual(checked["schema"], 1)
        self.assertTrue(any("schema 1" in w for w in checked["warnings"]))

        manifest["entries"].remove("data/progress.json")
        missing = self.external / "DeepSpace-legacy-unlisted.zip"
        with zipfile.ZipFile(missing, "w") as zout:
            for arcname, data in files.items():
                zout.writestr(arcname, data)
            zout.writestr("manifest.json", json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, "未登记或缺失"):
            learning.verify_backup(missing.name)

    def test_backup_self_check_blocks_unverified_publish_and_records_no_success(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        with mock.patch.object(learning, "_inspect_backup", side_effect=ValueError("模拟自检失败")):
            with self.assertRaisesRegex(ValueError, "模拟自检失败"):
                learning.run_backup(trigger="manual")
        self.assertEqual(list(self.external.iterdir()), [])
        self.assertEqual(learning._load_raw()["backup"]["last_file"], "")

    def test_corrupt_optional_progress_is_skipped_and_reported_not_published_as_broken(self):
        self._seed_a()
        self.progress_path.write_text("{broken-json", encoding="utf-8")
        learning.update_profile({"backup_directory": str(self.external)})
        result = learning.run_backup(trigger="manual")
        self.assertTrue(result["ok"])
        self.assertTrue(any("progress.json" in w for w in result["warnings"]))
        checked = learning.verify_backup(result["name"])
        self.assertTrue(checked["ok"])
        self.assertNotIn("data/progress.json", {e["path"] for e in checked["entries"]})
        with zipfile.ZipFile(result["file"]) as zf:
            self.assertNotIn("data/progress.json", zf.namelist())
            manifest = json.loads(zf.read("manifest.json"))
            self.assertTrue(any("progress.json" in w for w in manifest["warnings"]))

    def test_restore_with_active_wal_reader_uses_online_backup_without_losing_consistency(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        backup_a = learning.run_backup(str(self.external), trigger="manual")
        # 当前库切换到 WAL，并写入一个备份里不存在的本地表，模拟备份之后的新数据。
        live = sqlite3.connect(self.db_path, timeout=10)
        self.addCleanup(live.close)
        self.assertEqual(live.execute("PRAGMA journal_mode = WAL").fetchone()[0], "wal")
        live.execute("CREATE TABLE backup_wal_probe(marker TEXT)")
        live.execute("INSERT INTO backup_wal_probe(marker) VALUES ('latest-local-wal')")
        live.commit()
        self.assertGreater((self.data / "deepspace.db-wal").stat().st_size, 0)
        # 保持一个活跃读事务（旧实现会尝试删除正在使用的 WAL/替换主库文件）。
        live.execute("BEGIN")
        self.assertEqual(live.execute("SELECT marker FROM backup_wal_probe").fetchone()[0], "latest-local-wal")

        restored = learning.restore_backup(backup_a["name"], confirm=True)
        self.assertTrue(restored["ok"])
        self.assertTrue((self.data / "deepspace.db-wal").exists())
        # 旧读事务结束前仍看到旧快照；结束后同一连接应看到恢复后的新库，而不是混合状态。
        self.assertEqual(live.execute("SELECT marker FROM backup_wal_probe").fetchone()[0], "latest-local-wal")
        live.rollback()
        tables = {row[0] for row in live.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertNotIn("backup_wal_probe", tables)
        self.assertEqual(live.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual(live.execute("PRAGMA user_version").fetchone()[0], learning._max_migration_version())
        self.assertEqual(learning._load_raw()["learning_language"], "fr")

    def test_restore_db_failure_rolls_back_configs_and_keeps_live_database(self):
        self._seed_a()
        learning.update_profile({"backup_directory": str(self.external)})
        backup_a = learning.run_backup(str(self.external), trigger="manual")
        self._seed_b()
        learning.update_profile({"backup_directory": str(self.external)})
        con = sqlite3.connect(self.db_path)
        try:
            con.execute("CREATE TABLE restore_failure_probe(marker TEXT)")
            con.execute("INSERT INTO restore_failure_probe(marker) VALUES ('keep-live-after-failure')")
            con.commit()
        finally:
            con.close()
        before = {name: self._raw_bytes(name) for name in ("profile.json", "progress.json", "aichat.json")}
        with mock.patch.object(
            learning, "_write_live_db_from_staged", side_effect=sqlite3.OperationalError("simulated write failure")
        ):
            with self.assertRaisesRegex(sqlite3.OperationalError, "simulated write failure"):
                learning.restore_backup(backup_a["name"], confirm=True)
        for name, raw in before.items():
            self.assertEqual(self._raw_bytes(name), raw, name)
        self.assertEqual(learning._load_raw()["learning_language"], "en")
        con = sqlite3.connect(self.db_path)
        try:
            self.assertEqual(
                con.execute("SELECT marker FROM restore_failure_probe").fetchone()[0], "keep-live-after-failure"
            )
            self.assertEqual(con.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        finally:
            con.close()
        self.assertTrue(any(p.name.startswith("DeepSpace-backup-") for p in self.backups.iterdir()))


class UpdateServiceTests(unittest.TestCase):
    def setUp(self):
        self._env = mock.patch.dict(os.environ, {}, clear=False)
        self._env.start()
        self.addCleanup(self._env.stop)
        for key in (update.UPDATE_FEED_ENV, update.UPDATE_CHANNEL_ENV, update.UPDATE_TIMEOUT_ENV):
            os.environ.pop(key, None)

    def _serve(self, payload: dict, status: int = 200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        handler = type("Handler", (_FeedHandler,), {"body": body, "status": status, "requests": 0})
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_address[1]}/feed.json", handler

    def test_unconfigured_info_and_check_do_not_fabricate_update(self):
        info = update.update_info()
        self.assertFalse(info["feed_configured"])
        self.assertEqual(info["status"], "unconfigured")
        self.assertEqual(info["current_version"], APP_VERSION)
        self.assertFalse(info["official_signing_configured"])
        checked = update.check_update()
        self.assertEqual(checked["status"], "unconfigured")
        self.assertIsNone(checked["latest_version"])
        self.assertFalse(checked["update_available"])
        self.assertFalse(checked["update_required"])
        self.assertEqual(checked["assets"], [])

    def test_public_update_default_is_used_unless_explicitly_overridden(self):
        self.assertNotIn(update.UPDATE_FEED_ENV, os.environ)
        apply_public_update_defaults()
        self.assertEqual(update._feed_url(), PUBLIC_UPDATE_FEED_URL)
        info = update.update_info()
        self.assertTrue(info["feed_configured"])
        self.assertEqual(info["feed_host"], "api.github.com")
        self.assertEqual(info["status"], "ok")
        candidates = update._feed_candidates()
        self.assertEqual(candidates[0], PUBLIC_UPDATE_FEED_URL)
        self.assertEqual(len(candidates), 4)
        self.assertTrue(all(item.startswith("https://") for item in candidates))
        self.assertEqual(
            candidates[0],
            "https://api.github.com/repos/htyldnr/deepspace/contents/update/stable/feed.json?ref=main",
        )
        # 回归保护：raw 在部分网络超时，jsDelivr 的 main 别名可能长期返回旧的合法清单。
        # 默认主源应直接读取 main 的 Contents API，raw 与旧 CDN 只做兜底。
        self.assertTrue(candidates[1].startswith("https://raw.githubusercontent.com/"))
        self.assertTrue(candidates[2].startswith("https://cdn.jsdelivr.net/"))
        self.assertTrue(candidates[3].startswith("https://fastly.jsdelivr.net/"))

        # An operator-provided mirror/staging URL must not be overwritten.
        os.environ[update.UPDATE_FEED_ENV] = "https://mirror.example.invalid/feed.json"
        apply_public_update_defaults()
        self.assertEqual(update._feed_url(), "https://mirror.example.invalid/feed.json")

        # An explicit empty value disables online checks (useful offline/admin).
        os.environ[update.UPDATE_FEED_ENV] = ""
        apply_public_update_defaults()
        self.assertEqual(update._feed_url(), "")
        self.assertFalse(update.update_info()["feed_configured"])
        self.assertEqual(update.check_update()["status"], "unconfigured")

    def test_official_feed_falls_back_to_mirror_when_primary_unavailable(self):
        apply_public_update_defaults()
        candidates = update._feed_candidates()
        self.assertGreaterEqual(len(candidates), 2)
        primary = candidates[0]

        def fake_fetch(url: str):
            if url == primary:
                raise FeedError("连接更新源超时，请检查网络后重试")
            return valid_feed(latest="9.0.0", minimum_supported_version="0.2.0")

        with mock.patch.object(update, "_fetch_feed", side_effect=fake_fetch):
            res = update.check_update()
        self.assertEqual(res["status"], "update_available")
        self.assertEqual(res["latest_version"], "9.0.0")
        self.assertEqual(res["feed_host"], update._feed_host(candidates[1]))
        self.assertTrue(any("备用镜像" in item for item in res["warnings"]))

    def test_github_api_official_feed_requests_raw_media_type(self):
        captured = {}

        class FakeResponse:
            status = 200
            headers = {"Content-Length": "2"}

            def geturl(self):
                return PUBLIC_UPDATE_FEED_URL

            def read(self, size=-1):
                return b"{}"

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        class FakeOpener:
            def open(self, request, timeout=None):
                captured["url"] = request.full_url
                captured["accept"] = request.get_header("Accept")
                captured["timeout"] = timeout
                return FakeResponse()

        with mock.patch.object(update.urllib.request, "build_opener", return_value=FakeOpener()):
            self.assertEqual(update._fetch_feed(PUBLIC_UPDATE_FEED_URL), {})
        self.assertEqual(captured["url"], PUBLIC_UPDATE_FEED_URL)
        self.assertEqual(captured["accept"], "application/vnd.github.raw+json")

    def test_custom_feed_does_not_fall_back_to_official_mirror(self):
        url, handler = self._serve(valid_feed(), status=404)
        os.environ[update.UPDATE_FEED_ENV] = url
        self.assertEqual(update._feed_candidates(), [url])
        res = update.check_update()
        self.assertEqual(res["status"], "error")
        self.assertEqual(handler.requests, 1)
        self.assertEqual(res["warnings"], [])

    def test_http_feed_available_required_and_up_to_date(self):
        url, handler = self._serve(valid_feed())
        os.environ[update.UPDATE_FEED_ENV] = url
        info = update.update_info()
        self.assertTrue(info["feed_configured"])
        self.assertEqual(info["feed_host"], "127.0.0.1")
        res = update.check_update()
        self.assertEqual(res["status"], "update_available")
        self.assertEqual(res["latest_version"], "9.0.0")
        self.assertTrue(res["update_available"])
        self.assertFalse(res["update_required"])
        self.assertEqual(res["release_notes"], "修复备份恢复边界情况\n增加更新检测")
        self.assertEqual(len(res["assets"]), 1)
        self.assertEqual(res["assets"][0]["sha256"], "a" * 64)
        self.assertEqual(handler.requests, 1)

        # required=true 或最低支持版本高于当前版本都标记必需更新
        url2, handler2 = self._serve(valid_feed(required=True))
        os.environ[update.UPDATE_FEED_ENV] = url2
        res2 = update.check_update()
        self.assertTrue(res2["update_available"])
        self.assertTrue(res2["update_required"])
        self.assertIn("尽快升级", res2["message"])

        url3, _ = self._serve(valid_feed(latest=APP_VERSION, minimum_supported_version="0.2.0", release_notes=""))
        os.environ[update.UPDATE_FEED_ENV] = url3
        res3 = update.check_update()
        self.assertEqual(res3["status"], "up_to_date")
        self.assertFalse(res3["update_available"])
        self.assertFalse(res3["update_required"])
        self.assertIn("已是最新版本", res3["message"])

        url4, _ = self._serve(valid_feed(latest="0.1.9", minimum_supported_version=None))
        os.environ[update.UPDATE_FEED_ENV] = url4
        res4 = update.check_update()
        self.assertEqual(res4["status"], "up_to_date")
        self.assertFalse(res4["update_available"])
        self.assertIn("高于更新源", res4["message"])

    def test_feed_errors_and_validation_reject_bad_data(self):
        url, _ = self._serve(valid_feed(channel="beta"))
        os.environ[update.UPDATE_FEED_ENV] = url
        res = update.check_update()
        self.assertEqual(res["status"], "error")
        self.assertFalse(res["update_available"])
        self.assertIn("通道", res["message"])

        url404, _ = self._serve(valid_feed(), status=404)
        os.environ[update.UPDATE_FEED_ENV] = url404
        res404 = update.check_update()
        self.assertEqual(res404["status"], "error")
        self.assertIn("404", res404["message"])

        os.environ[update.UPDATE_FEED_ENV] = "http://example.com/feed.json"
        self.assertFalse(update.update_info()["feed_configured"])
        res_http = update.check_update()
        self.assertEqual(res_http["status"], "error")
        self.assertIn("HTTPS", res_http["message"])

        os.environ[update.UPDATE_FEED_ENV] = "http://127.0.0.1:1/feed.json"
        os.environ[update.UPDATE_TIMEOUT_ENV] = "0.2"
        res_down = update.check_update()
        self.assertEqual(res_down["status"], "error")
        self.assertTrue(res_down["message"])

        cases = [
            ("schema", valid_feed(schema=2), "schema"),
            ("latest", valid_feed(latest="next"), "版本号"),
            ("channel", valid_feed(channel="nightly"), "channel"),
            ("required", valid_feed(required="yes"), "布尔"),
            ("assets-type", valid_feed(assets={}), "数组"),
            ("asset-url", valid_feed(assets=[{"platform": "win", "url": "http://evil.example/a.exe", "sha256": "a" * 64, "size": 1}]), "HTTPS"),
            ("asset-sha", valid_feed(assets=[{"platform": "win", "url": "https://example.com/a.exe", "sha256": "xyz", "size": 1}]), "64"),
            ("asset-size", valid_feed(assets=[{"platform": "win", "url": "https://example.com/a.exe", "sha256": "a" * 64, "size": -1}]), "非负"),
            ("min-gt-latest", valid_feed(minimum_supported_version="10.0.0"), "不能高于"),
            ("release-url", valid_feed(release_url="javascript:alert(1)"), "http"),
        ]
        for name, data, pattern in cases:
            with self.subTest(name=name):
                with self.assertRaisesRegex(FeedError, pattern):
                    validate_feed(data, "stable")

    def test_version_ordering(self):
        self.assertEqual(compare_versions("0.3.0", "0.2.1"), 1)
        self.assertEqual(compare_versions("v1.0.0", "1.0.0"), 0)
        self.assertEqual(compare_versions("1.0.0-beta.2", "1.0.0-beta.10"), -1)
        self.assertEqual(compare_versions("1.0.0-alpha", "1.0.0-alpha.1"), -1)
        self.assertEqual(compare_versions("1.0.0-rc.1", "1.0.0"), -1)
        self.assertEqual(compare_versions("1.0.0+build.5", "1.0.0+build.6"), 0)
        self.assertEqual(compare_versions("0.10.0", "0.9.9"), 1)
        with self.assertRaises(FeedError):
            compare_versions("01.2.3", "1.2.3")


class PublicFeedTests(unittest.TestCase):
    def test_tracked_stable_feed_matches_app_and_pyproject_version(self):
        root = Path(__file__).resolve().parents[1]
        raw = json.loads((root / "update" / "stable" / "feed.json").read_text(encoding="utf-8"))
        feed = validate_feed(raw, "stable")
        self.assertEqual(feed["latest_version"], APP_VERSION)
        with (root / "pyproject.toml").open("rb") as fh:
            self.assertEqual(tomllib.load(fh)["project"]["version"], APP_VERSION)
        self.assertEqual(
            PUBLIC_UPDATE_FEED_URL,
            "https://api.github.com/repos/htyldnr/deepspace/contents/update/stable/feed.json?ref=main",
        )
        self.assertEqual(
            feed["release_url"],
            f"https://github.com/htyldnr/deepspace/releases/tag/v{APP_VERSION}",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
