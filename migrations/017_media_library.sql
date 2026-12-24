-- AI 工作台：统一图片库（017）：上传 / 粘贴 / 对话 / AI 生成都登记在一处。
-- 用途（purpose）：book_cover / folder_cover / chat 长期保留（status=used）；
-- 没有实际用途的（status=unused）按 expires_at（创建或失去用途起 30 天）自动清理。

CREATE TABLE IF NOT EXISTS ai_media_images (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  storage TEXT NOT NULL DEFAULT 'media',
  file_ref TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'upload',
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unused',
  purpose TEXT NOT NULL DEFAULT '',
  purpose_ref TEXT NOT NULL DEFAULT '',
  vision_status TEXT NOT NULL DEFAULT '',
  vision_text TEXT NOT NULL DEFAULT '',
  vision_model TEXT NOT NULL DEFAULT '',
  vision_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  last_used_at TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ai_media_user_time
  ON ai_media_images(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_media_url
  ON ai_media_images(url);
