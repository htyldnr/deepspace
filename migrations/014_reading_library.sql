-- 阅读书架：自定义文件夹 + 书维度聚合（封面 / 进度 / 归属 / 续读锚点），013 -> 014。
-- 依据 docs/阅读器交互规格.md §1（文件夹模式）、§2（封面来源）、§5（进度续读）、§9（数据落点）。
-- 单篇文章（阅读稿/演绎稿）归属存自己行的 folder_id；电子书（多章节）的封面/进度/归属
-- 存 library_books（书维度一行），章节明细行不承载聚合属性。

CREATE TABLE IF NOT EXISTS folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  cover_type TEXT NOT NULL DEFAULT 'programmatic',
  cover_value TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_folders_user_sort
  ON folders(user_id, sort, id);

CREATE TABLE IF NOT EXISTS library_books (
  book_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  title TEXT NOT NULL DEFAULT '',
  folder_id INTEGER NOT NULL DEFAULT 0,
  cover_type TEXT NOT NULL DEFAULT 'programmatic',
  cover_value TEXT NOT NULL DEFAULT '',
  progress_json TEXT NOT NULL DEFAULT '{}',
  last_article_id INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_library_books_user
  ON library_books(user_id, updated_at DESC);

ALTER TABLE ai_articles ADD COLUMN folder_id INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_workbench_artifacts ADD COLUMN folder_id INTEGER NOT NULL DEFAULT 0;
