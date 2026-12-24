-- AI 工作台：对话式电子书上传的「解析草稿」（待与用户商量后再正式入库），014 -> 015。
-- 草稿只在用户于对话里确认后，才会写入 ai_articles / library_books；
-- 放弃的草稿保留行仅作会话记录，不产生任何书架内容。

CREATE TABLE IF NOT EXISTS ai_workbench_book_drafts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  filename TEXT NOT NULL DEFAULT '',
  file_format TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  chapters_json TEXT NOT NULL DEFAULT '[]',
  report_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  book_id TEXT NOT NULL DEFAULT '',
  article_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_wb_book_drafts_session
  ON ai_workbench_book_drafts(session_id, status);
