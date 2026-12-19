-- Long-form AI reading: outline + section metadata, reading history.
-- Additive only: existing articles stay readable with default metadata.
ALTER TABLE ai_articles ADD COLUMN meta_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE ai_articles ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_ai_articles_user_lang ON ai_articles(user_id, lang, created_at DESC);
