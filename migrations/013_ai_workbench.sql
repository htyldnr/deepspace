-- 统一 AI 工作台：会话、消息、工具成果（阅读稿 / 演绎稿）与用户可纠正的画像偏好。
-- 独立于旧 ai_conversations / ai_messages / ai_articles，旧数据不迁移、不改写；
-- 书架读取时兼容展示旧 ai_articles。

CREATE TABLE IF NOT EXISTS ai_workbench_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  course_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  active_artifact_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_wb_sessions_user_lang
  ON ai_workbench_sessions(user_id, lang, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_workbench_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES ai_workbench_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_wb_messages_session
  ON ai_workbench_messages(session_id, id);

CREATE TABLE IF NOT EXISTS ai_workbench_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  session_id TEXT REFERENCES ai_workbench_sessions(id) ON DELETE SET NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  course_id TEXT NOT NULL DEFAULT '',
  course_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  title_zh TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  data_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_wb_artifacts_library
  ON ai_workbench_artifacts(user_id, lang, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_wb_artifacts_session
  ON ai_workbench_artifacts(session_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_workbench_memory (
  user_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  facts_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  PRIMARY KEY(user_id, lang)
);
