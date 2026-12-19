# ---------- 每本书设置----------
def get_book_settings(con, user_id, book_id):
    return con.execute(
    "SELECT per_day, review_total, start_index FROM word_book_settings "
    "WHERE user_id=? AND book_id=?",
    (user_id, book_id),
    ).fetchone()
def upsert_book_settings(con, user_id, book_id, *, per_day, review_total, start_index):
    con.execute(
    """INSERT INTO word_book_settings
    (user_id, book_id, per_day, review_total, start_index, updated_at)
    VALUES (?,?,?,?,?, datetime('now','localtime'))
    ON CONFLICT(user_id, book_id) DO UPDATE SET
    per_day=excluded.per_day,
    review_total=excluded.review_total,
    start_index=excluded.start_index,
    updated_at=excluded.updated_at""",
    (user_id, book_id, per_day, review_total, start_index),
    )
def count_book_words(con, book_id: str) -> int:
    return con.execute(
    "SELECT COUNT(*) FROM wordbook_entries WHERE book_id=?", (book_id,)
    ).fetchone()[0]