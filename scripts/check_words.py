"""验收：抽查常用词等级是否合理，并核对表结构。"""

import sqlite3
from pathlib import Path

DB = Path(r"D:\project\deepspace\deepspace\data\deepspace.db")
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row

print("=== 表结构 ===")
for r in con.execute("PRAGMA table_info(words)"):
    print(f"  {r['cid']:>2} {r['name']:<14} {r['type']:<10} notnull={r['notnull']} default={r['dflt_value']}")

print("\n=== 索引 ===")
for r in con.execute("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='words'"):
    print(" ", r["name"])

print("\n=== 总行数 / 版本 ===")
print(" words:", con.execute("SELECT COUNT(*) FROM words").fetchone()[0])
print(" user_version:", con.execute("PRAGMA user_version").fetchone()[0])

print("\n=== 常用词抽查 ===")
check = ["the", "apple", "book", "water", "happy", "government", "habit",
         "knowledge", "opportunity", "environment", "acquisition",
         "sustainable", "ambiguous", "ubiquitous", "ephemeral",
         "children", "went", "studies", "data", "better"]
for w in check:
    r = con.execute("SELECT word, level, level_source, frq, collins FROM words WHERE word=?",
                    (w,)).fetchone()
    print(f"  {w:<14} {(r['level'] if r else '缺失'):<4} "
          f"{('src=' + str(r['level_source']) + ' frq=' + str(r['frq'])) if r else ''}")

print("\n=== 每级随机 8 词（带中文释义前 30 字）===")
for lv in ["A1", "A2", "B1", "B2", "C1", "C2"]:
    rows = con.execute(
        "SELECT word, translation FROM words WHERE level=? ORDER BY RANDOM() LIMIT 8", (lv,)).fetchall()
    print(f"  [{lv}]")
    for r in rows:
        t = (r["translation"] or "").replace("\n", " / ")[:30]
        print(f"    {r['word']:<14} {t}")

print("\n=== level_source 分布 ===")
for r in con.execute("SELECT level_source, COUNT(*) FROM words GROUP BY level_source"):
    print(" ", r[0], r[1])
con.close()
