-- M1: 单词表（只做 words，articles/sentences 后续再加）
CREATE TABLE IF NOT EXISTS words (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    word         TEXT NOT NULL UNIQUE,
    phonetic     TEXT,
    pos          TEXT,
    translation  TEXT NOT NULL,
    level        TEXT,
    level_source TEXT,
    status       TEXT NOT NULL DEFAULT 'new',
    source       TEXT NOT NULL DEFAULT 'ecdict',
    collins      INTEGER,
    bnc          INTEGER,
    frq          INTEGER,
    created_at   TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_words_level  ON words(level);
CREATE INDEX IF NOT EXISTS idx_words_status ON words(status);
