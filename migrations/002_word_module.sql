-- M2: 单词模块（词书 / 词条扩展 / 学习状态 / 今日状态 / 练习会话 / 复习日志）
CREATE TABLE IF NOT EXISTS wordbooks (
    id                 TEXT PRIMARY KEY,
    name               TEXT NOT NULL,
    category           TEXT,
    description        TEXT,
    length             INTEGER NOT NULL DEFAULT 0,
    language           TEXT NOT NULL DEFAULT 'en',
    translate_language TEXT NOT NULL DEFAULT 'zh',
    sort               INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wordbook_entries (
    book_id TEXT NOT NULL REFERENCES wordbooks(id) ON DELETE CASCADE,
    word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    seq     INTEGER NOT NULL,
    PRIMARY KEY (book_id, word_id)
);

CREATE INDEX IF NOT EXISTS idx_wordbook_entries_book_seq ON wordbook_entries(book_id, seq);

-- 词条扩展：一词多义（means）、例句、短语、近义词
CREATE TABLE IF NOT EXISTS word_extras (
    word_id      INTEGER PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
    phonetic_uk  TEXT,
    phonetic_us  TEXT,
    audio_uk     TEXT,
    audio_us     TEXT,
    means_json   TEXT,
    sentences_json TEXT,
    phrases_json TEXT,
    synos_json   TEXT
);

CREATE TABLE IF NOT EXISTS word_module_settings (
    user_id          TEXT PRIMARY KEY,
    per_day          INTEGER NOT NULL DEFAULT 10,
    review_total     INTEGER NOT NULL DEFAULT 30,
    phonetic_pref    TEXT NOT NULL DEFAULT 'both',
    spell_phonetic   INTEGER NOT NULL DEFAULT 1,
    updated_at       TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 每题/每词的学习状态（可直接聚合出待学、到期复习、错词、已学）
CREATE TABLE IF NOT EXISTS word_state (
    user_id      TEXT NOT NULL,
    book_id      TEXT NOT NULL,
    word         TEXT NOT NULL,
    learned      INTEGER NOT NULL DEFAULT 0,
    learned_by   TEXT,
    learned_at   TEXT,
    wrong_times  INTEGER NOT NULL DEFAULT 0,
    favorited    INTEGER NOT NULL DEFAULT 0,
    viewed       INTEGER NOT NULL DEFAULT 0,
    trans_ok     INTEGER NOT NULL DEFAULT 0,
    spell_ok     INTEGER NOT NULL DEFAULT 0,
    fsrs_json    TEXT,
    updated_at   TEXT,
    PRIMARY KEY (user_id, book_id, word)
);

CREATE TABLE IF NOT EXISTS daily_state (
    user_id        TEXT NOT NULL,
    book_id        TEXT NOT NULL,
    date           TEXT NOT NULL,
    phase          TEXT NOT NULL DEFAULT 'new',
    torn           INTEGER NOT NULL DEFAULT 0,
    words_json     TEXT,
    viewed_json    TEXT,
    trans_ok_json  TEXT,
    spell_ok_json  TEXT,
    updated_at     TEXT,
    PRIMARY KEY (user_id, book_id, date)
);

CREATE TABLE IF NOT EXISTS practice_sessions (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL,
    book_id      TEXT NOT NULL,
    kind         TEXT,
    mode         TEXT,
    label        TEXT,
    words_json   TEXT,
    answers_json TEXT,
    index_no     INTEGER NOT NULL DEFAULT 0,
    total        INTEGER NOT NULL DEFAULT 0,
    wrong        INTEGER NOT NULL DEFAULT 0,
    first_try_ok INTEGER NOT NULL DEFAULT 0,
    duration_ms  INTEGER,
    done         INTEGER NOT NULL DEFAULT 0,
    back         TEXT,
    started_at   TEXT,
    finished_at  TEXT
);

CREATE TABLE IF NOT EXISTS review_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     TEXT NOT NULL,
    book_id     TEXT NOT NULL,
    date        TEXT NOT NULL,
    word        TEXT NOT NULL,
    kind        TEXT,
    mode        TEXT,
    result      TEXT,
    wrong_times INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_review_logs_book_date ON review_logs(book_id, date);

-- 前端整包状态快照（等价 localStorage：刷新、换设备恢复现场）
CREATE TABLE IF NOT EXISTS word_module_state (
    user_id    TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
