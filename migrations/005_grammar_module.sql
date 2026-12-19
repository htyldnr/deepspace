-- 005_grammar_module.sql
-- 语法 · 音标模块（内容资产 + 用户学习状态），user_version 4 -> 5
-- 设计见 docs/语法音标模块-设计.md

-- 内容表（只读资产，可随时由 scripts/seed_grammar.py 重建，不动用户状态）
CREATE TABLE IF NOT EXISTS grammar_books (
  id          TEXT PRIMARY KEY,                  -- 'ipa-uk' / 'stage-a1' / 'textbook-pep7a'
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'stage',     -- 'phonetic' | 'stage' | 'textbook'
  level       TEXT,                              -- 'A1'..'C2' 可空
  description TEXT,
  sort        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS grammar_topics (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,             -- 稳定键：present-simple / ipa-i-long
  kind         TEXT NOT NULL DEFAULT 'grammar',  -- 'grammar' | 'phonetic'
  title        TEXT NOT NULL,                    -- '一般现在时' / '/iː/'
  category     TEXT,                             -- 时态 / 词法 或 长元音 / 短元音
  level        TEXT,
  summary      TEXT,
  symbol       TEXT,                             -- 音标符号，语法为空
  content_json TEXT NOT NULL DEFAULT '{"blocks":[]}',
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS grammar_book_entries (
  book_id  TEXT NOT NULL REFERENCES grammar_books(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES grammar_topics(id) ON DELETE CASCADE,
  seq      INTEGER NOT NULL,
  section  TEXT,                                 -- 目录分组：'Unit 1 · 基础句型'
  PRIMARY KEY (book_id, topic_id),
  UNIQUE (book_id, seq)
);

CREATE TABLE IF NOT EXISTS grammar_exercises (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id     INTEGER NOT NULL REFERENCES grammar_topics(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL,
  type         TEXT NOT NULL,                    -- 'choice' | 'fill' | 'order'
  prompt       TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  answer_json  TEXT NOT NULL,                    -- choice/order: 下标数组；fill: 字符串数组
  analysis     TEXT,
  audio_text   TEXT,                             -- 可选：朗读文本（音标例词）
  UNIQUE (topic_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_grammar_entries_book
  ON grammar_book_entries(book_id, seq);
CREATE INDEX IF NOT EXISTS idx_grammar_exercises_topic
  ON grammar_exercises(topic_id, seq);

-- 用户表（user_id 沿用 local）
CREATE TABLE IF NOT EXISTS grammar_book_settings (
  user_id      TEXT NOT NULL,
  book_id      TEXT NOT NULL REFERENCES grammar_books(id) ON DELETE CASCADE,
  per_day      INTEGER NOT NULL DEFAULT 3,
  review_total INTEGER NOT NULL DEFAULT 10,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS grammar_topic_state (
  user_id     TEXT NOT NULL,
  book_id     TEXT NOT NULL,
  topic_id    INTEGER NOT NULL,
  viewed      INTEGER NOT NULL DEFAULT 0,
  learned     INTEGER NOT NULL DEFAULT 0,
  learned_by  TEXT,                              -- 'auto' | 'manual'
  learned_at  TEXT,
  wrong_times INTEGER NOT NULL DEFAULT 0,
  wrong_at    TEXT,
  fsrs_json   TEXT,                              -- {"due":"YYYY-MM-DD","stability":N}
  updated_at  TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, book_id, topic_id)
);
CREATE INDEX IF NOT EXISTS idx_grammar_topic_state_book
  ON grammar_topic_state(user_id, book_id, learned, wrong_times);

CREATE TABLE IF NOT EXISTS grammar_practice_sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  book_id      TEXT NOT NULL,
  kind         TEXT NOT NULL,                    -- 'learn' | 'review' | 'free' | 'wrong'
  mode         TEXT,                             -- 预留
  topics_json  TEXT NOT NULL DEFAULT '[]',       -- 本次知识点 id 列表
  questions_json TEXT NOT NULL DEFAULT '[]',     -- 本次题目 id 列表（按答题顺序）
  answers_json TEXT NOT NULL DEFAULT '[]',       -- [{exercise_id, topic_id, answer, correct, duration_ms, at}]
  index_no     INTEGER NOT NULL DEFAULT 0,
  total        INTEGER NOT NULL DEFAULT 0,
  done         INTEGER NOT NULL DEFAULT 0,
  correct_cnt  INTEGER NOT NULL DEFAULT 0,
  started_at   TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  finished_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_grammar_sessions_user
  ON grammar_practice_sessions(user_id, book_id, done, started_at);

CREATE TABLE IF NOT EXISTS grammar_review_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  book_id     TEXT NOT NULL,
  date        TEXT NOT NULL,                     -- 本地日期 YYYY-MM-DD
  topic_id    INTEGER NOT NULL,
  exercise_id INTEGER,
  mode        TEXT NOT NULL,
  result      INTEGER NOT NULL,                  -- 1 对 / 0 错
  wrong_times INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_grammar_logs_book_date
  ON grammar_review_logs(user_id, book_id, date);
