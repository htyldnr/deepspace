-- 009_learning_activity.sql
-- 学习日历通用活动流水：面向离线语言包（日语等）在浏览器保存进度的模块，
-- 将新学、复习、语法、阅读与会话时长幂等上报到同一个共享日历。
CREATE TABLE IF NOT EXISTS learning_activity (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  date        TEXT NOT NULL,
  language    TEXT NOT NULL DEFAULT '',
  module      TEXT NOT NULL DEFAULT '',
  kind        TEXT NOT NULL,
  ref         TEXT NOT NULL DEFAULT '',
  title       TEXT NOT NULL DEFAULT '',
  detail      TEXT NOT NULL DEFAULT '',
  amount      INTEGER NOT NULL DEFAULT 1,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE(user_id, date, language, module, kind, ref)
);
CREATE INDEX IF NOT EXISTS idx_learning_activity_date
  ON learning_activity(user_id, date);
