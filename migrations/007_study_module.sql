-- 007_study_module.sql
-- 学习日历：每日笔记与学习情况记录（汇总数据实时由各模块学习记录计算）
CREATE TABLE IF NOT EXISTS study_notes (
  user_id    TEXT NOT NULL,
  date       TEXT NOT NULL,              -- 本地日期 YYYY-MM-DD
  content    TEXT NOT NULL DEFAULT '',   -- 当天学习记录 / 心得 / 计划
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, date)
);
