-- M4: 单词模块业务层落地所需的结构补充
-- 1) 每本书独立设置（每日新词、今日复习总数、起始位置）
CREATE TABLE IF NOT EXISTS word_book_settings (
    user_id      TEXT NOT NULL,
    book_id      TEXT NOT NULL REFERENCES wordbooks(id) ON DELETE CASCADE,
    per_day      INTEGER NOT NULL DEFAULT 10,
    review_total INTEGER NOT NULL DEFAULT 30,
    start_index  INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, book_id)
);

-- 用全局设置初始化每本书的默认值
INSERT OR IGNORE INTO word_book_settings (user_id, book_id, per_day, review_total, start_index, updated_at)
SELECT s.user_id, b.id, COALESCE(s.per_day, 10), COALESCE(s.review_total, 30), 0, datetime('now', 'localtime')
FROM word_module_settings s CROSS JOIN wordbooks b;

-- 2) word_state：最近一次答错日期（今天错词归类）
ALTER TABLE word_state ADD COLUMN wrong_at TEXT NOT NULL DEFAULT '';

-- 3) daily_state：今日复习/随机复习的缓存词单
ALTER TABLE daily_state ADD COLUMN review_words_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE daily_state ADD COLUMN random_words_json TEXT NOT NULL DEFAULT '[]';

-- 4) 查询索引
CREATE INDEX IF NOT EXISTS idx_word_state_book_learned ON word_state(user_id, book_id, learned);
CREATE INDEX IF NOT EXISTS idx_review_logs_user_book_date ON review_logs(user_id, book_id, date);
CREATE INDEX IF NOT EXISTS idx_practice_sessions_active ON practice_sessions(user_id, book_id, done, started_at);
