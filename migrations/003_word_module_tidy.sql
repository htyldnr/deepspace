-- M3: 单词模块表结构收尾
-- 1) 设置表补齐界面偏好（主题、发音输出设备）
ALTER TABLE word_module_settings ADD COLUMN theme TEXT NOT NULL DEFAULT 'light';
ALTER TABLE word_module_settings ADD COLUMN audio_output TEXT NOT NULL DEFAULT '';

-- 2) 同一本词书里的 seq（排序号）必须唯一，原非唯一索引升级为唯一索引
DROP INDEX IF EXISTS idx_wordbook_entries_book_seq;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wordbook_entries_book_seq ON wordbook_entries(book_id, seq);
