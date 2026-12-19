-- 006_ai_module.sql
-- AI 辅助模块：对话（情景/自由/自写与生成评判）与阅读（AI 生成文章 + 精确句子朗读）。
-- 说明：user_id 当前固定 'local'（与单词/语法模块一致，无登录鉴权）。

CREATE TABLE IF NOT EXISTS ai_conversations (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL DEFAULT 'local',
    mode          TEXT NOT NULL DEFAULT 'free',      -- free | roleplay
    title         TEXT NOT NULL DEFAULT '',
    topic         TEXT NOT NULL DEFAULT '',
    level         TEXT NOT NULL DEFAULT 'B1',
    scenario_json TEXT NOT NULL DEFAULT '{}',        -- {title, scenario, goals, opening:{en,zh}}
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON ai_conversations(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_messages (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role            TEXT NOT NULL,                   -- user | assistant
    content         TEXT NOT NULL,                   -- 英文对话原文
    evaluation_json TEXT NOT NULL DEFAULT '{}',      -- 仅用户消息：模型评判结果
    created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON ai_messages(conversation_id, id);

CREATE TABLE IF NOT EXISTS ai_articles (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           TEXT NOT NULL DEFAULT 'local',
    title             TEXT NOT NULL,
    topic             TEXT NOT NULL DEFAULT '',
    level             TEXT NOT NULL DEFAULT 'B1',
    genre             TEXT NOT NULL DEFAULT 'short',
    paragraphs_json   TEXT NOT NULL,                 -- [[{en, zh}], ...]
    summary_zh        TEXT NOT NULL DEFAULT '',
    target_words_json TEXT NOT NULL DEFAULT '[]',
    created_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_articles_user ON ai_articles(user_id, created_at DESC);
