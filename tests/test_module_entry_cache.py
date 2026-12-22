"""主壳入口的共享导航脚本必须统一带版本，避免桌面端缓存旧界面。"""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


class ModuleEntryCacheTest(unittest.TestCase):
    def test_all_entry_pages_share_fresh_navigation_version(self):
        versions = {}
        for page in sorted(WEB.glob("*.html")):
            for version in re.findall(r"module-document\.js\?v=([0-9a-z-]+)", page.read_text(encoding="utf-8")):
                versions.setdefault(version, []).append(page.name)
        self.assertEqual(len(versions), 1, f"入口页的导航脚本版本不一致: {versions}")
        self.assertEqual(sum(len(v) for v in versions.values()), 17)
        self.assertNotIn("20261221-r73", versions)

    def test_non_english_primary_rail_exposes_reading(self):
        source = (WEB / "framework/pages/module-document.js").read_text(encoding="utf-8")
        self.assertIn("secondary = code === 'en'", source)
        self.assertRegex(source, r"\{\s*mod:\s*'reading',\s*main:\s*'阅读'")
        self.assertIn("rail(secondary.mod, secondary.main", source)


if __name__ == "__main__":
    unittest.main()
