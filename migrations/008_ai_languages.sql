-- 008_ai_languages.sql
-- AI 对话与阅读按语言隔离。旧数据均为英语，默认 'en'，不迁移、不改写用户历史。
ALTER TABLE ai_conversations ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';
ALTER TABLE ai_articles ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';
CREATE INDEX IF NOT EXISTS idx_ai_conv_user_lang ON ai_conversations(user_id, lang, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_articles_user_lang ON ai_articles(user_id, lang, created_at DESC);
