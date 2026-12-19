-- Speaking coach: natural conversation + post-dialogue evidence-backed handout.
-- Per-turn assessment is intentionally NOT stored here; only final reports.
CREATE TABLE IF NOT EXISTS speaking_sessions (
    conversation_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'local',
    lang TEXT NOT NULL DEFAULT 'en',
    level TEXT NOT NULL DEFAULT 'B1',
    status TEXT NOT NULL DEFAULT 'active',
    report_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_speaking_sessions_user ON speaking_sessions(user_id, lang, updated_at DESC);

CREATE TABLE IF NOT EXISTS speaking_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    message_id INTEGER NOT NULL DEFAULT 0,
    recording_id TEXT NOT NULL DEFAULT '',
    duration REAL NOT NULL DEFAULT 0,
    words_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    UNIQUE(conversation_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_speaking_evidence_conv ON speaking_evidence(conversation_id, id);
