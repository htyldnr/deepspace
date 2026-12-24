-- 阅读器 v3：阅读进度与偏好写库（跨重启/跨语种生效）。015 -> 016。
-- 进度按 (用户, 成果) 一行：翻到第几页、页首段落、滚动位置、稿件版本；
-- 偏好按用户一行：字号 0-3、行距 0-2、每页内容量 0-4。不删改任何既有文章/成果表。

CREATE TABLE IF NOT EXISTS ai_reading_progress (
  user_id TEXT NOT NULL DEFAULT '',
  artifact_id TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  page_index INTEGER NOT NULL DEFAULT 0,
  block_index INTEGER NOT NULL DEFAULT 0,
  scroll_top INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, artifact_id)
);
CREATE INDEX IF NOT EXISTS idx_reading_progress_updated
  ON ai_reading_progress(user_id, updated_at);

CREATE TABLE IF NOT EXISTS ai_reader_prefs (
  user_id TEXT NOT NULL DEFAULT '',
  font_level INTEGER NOT NULL DEFAULT 1,
  line_level INTEGER NOT NULL DEFAULT 1,
  density_level INTEGER NOT NULL DEFAULT 2,
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id)
);
