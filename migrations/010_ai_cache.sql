-- 010_ai_cache.sql
-- M9 学习助手（V1 四按钮）AI 证据缓存：AI 输出只允许写这张表。
CREATE TABLE IF NOT EXISTS ai_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL DEFAULT 'local',
    task TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    state_card TEXT NOT NULL DEFAULT '{}',
    raw_output TEXT NOT NULL DEFAULT '',
    parsed TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'draft',
    user_confirmed INTEGER NOT NULL DEFAULT 0,
    edition INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_cache_user_task ON ai_cache(user_id, task, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_cache_user_confirmed ON ai_cache(user_id, user_confirmed);
