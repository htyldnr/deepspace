"""M1: 从 ECDICT 清洗出 2 万词并分级，导入 words 表。

用法（项目根目录下）：
    .venv\\Scripts\\python.exe scripts\\import_dict.py

清洗规则：
- 只收「纯小写字母」单词，排除短语、缩写、罗马数字、人名地名
- 排除屈折变体：exchange 里 1:i/1:d/1:p（-ing/-ed/-过去式）一律不收；
  0:s 复数形式若是罕见变体也不收（data、better 这类自身高频的词保留）
- 难度主指标 = 词频排名（frq 优先，无则 bnc）
- 考纲标签做上限修正：中考词(zk)不高于 A2，高考词(gk)不高于 B1——
  词频会把 apple(bnc 2446) 判成 B1、把 government(新闻高频) 判成 A1，靠标签拉回
"""

import re
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from db import connect, connect_ecdict, migrate  # noqa: E402

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]

# 词频排名分段（按纯字母词累积数量校准：每级都有足够词可用）
FREQ_BANDS = [
    (800, "A1"),
    (2300, "A2"),
    (5300, "B1"),
    (12000, "B2"),
    (20000, "C1"),
]

# 考纲标签 -> 等级（无词频的词按最低标签定级）
TAG_LEVELS = {
    "zk": "A2",
    "gk": "B1",
    "cet4": "B2",
    "cet6": "C1",
    "ky": "C1",
    "toefl": "C1",
    "ielts": "C1",
    "gre": "C2",
}

# 上限修正：中考词不超过 A2，高考词不超过 B1
TAG_CAPS = {"zk": "A2", "gk": "B1"}

# 罗马数字等非学习词，GLOB 过滤挡不住，显式排除
NOISE = {
    "ii", "iii", "iv", "vi", "vii", "viii", "ix", "xi", "xii", "xiii",
    "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx", "xxi", "xxii",
    "xxiii", "xxiv", "xxv", "xxvi", "xxvii", "xxviii", "xxix", "xxx",
}

# 人名/地名标记
PERSON_MARKERS = ("(人名)", "（人名）", "(姓氏)", "（姓氏）", "(男子名)", "（男子名）",
                  "(女子名)", "（女子名）", "(地名)", "（地名）")

WORD_RE = re.compile(r"[a-z]+")

# 总词数上限（超出的从 C2 尾部截掉）
MAX_TOTAL = 20000


def level_by_rank(rank: int) -> str:
    for limit, level in FREQ_BANDS:
        if rank <= limit:
            return level
    return "C2"


def level_by_tag(tag_str: str) -> str | None:
    levels = [TAG_LEVELS[t] for t in tag_str.split() if t in TAG_LEVELS]
    return min(levels, key=LEVELS.index) if levels else None


def lower(a: str, b: str) -> str:
    return a if LEVELS.index(a) <= LEVELS.index(b) else b


def main() -> None:
    rule = connect_ecdict()
    rows = rule.execute(
        """
        SELECT word, phonetic, pos, translation, tag, collins, oxford, bnc, frq, exchange
        FROM stardict
        WHERE translation IS NOT NULL AND translation <> ''
          AND word GLOB '[a-z]*'
          AND word NOT GLOB '*[^a-z]*'
          AND (
                frq BETWEEN 1 AND 20000
             OR bnc BETWEEN 1 AND 20000
             OR tag <> ''
          )
        """
    ).fetchall()
    rule.close()
    print(f"[候选] ECDICT 命中 {len(rows)} 行")

    buckets: dict[str, list] = {level: [] for level in LEVELS}
    skipped = {"noise": 0, "infl": 0, "variant": 0, "person": 0,
               "abbr": 0, "bnc_only": 0}
    for row in rows:
        word = (row["word"] or "").strip()
        if not WORD_RE.fullmatch(word) or word in NOISE:
            skipped["noise"] += 1
            continue

        frq = row["frq"] or 0
        bnc = row["bnc"] or 0
        tag = (row["tag"] or "").strip()
        exchange = row["exchange"] or ""
        translation = (row["translation"] or "").strip()

        # 1) -ing/-ed/过去式形式不单独收
        if "0:" in exchange and any(f"1:{k}" in exchange for k in "idp"):
            skipped["infl"] += 1
            continue
        # 2) 其余屈折变体：自身没有词频排名的一律不收（accidents/studies/reports）
        if "0:" in exchange and frq <= 0:
            skipped["variant"] += 1
            continue
        # 3) 人名地名
        if any(m in translation for m in PERSON_MARKERS):
            skipped["person"] += 1
            continue
        # 4) 缩写词条（abbr. / 缩写）不作为学习词
        if "abbr." in translation or "缩写" in translation:
            skipped["abbr"] += 1
            continue
        # 5) 只有 bnc 排名、没有任何其他信号 → 多为专名/极冷词，不收
        if frq <= 0 and not tag and not row["collins"] and not row["oxford"]:
            skipped["bnc_only"] += 1
            continue

        rank = frq or bnc
        if rank > 0:
            level, source = level_by_rank(rank), ("freq" if frq > 0 else "bnc")
        else:
            level = level_by_tag(tag)
            source = "tag"
        if level is None:
            continue

        tags = set(tag.split())
        for t, cap in TAG_CAPS.items():
            if t in tags:
                capped = lower(level, cap)
                if capped != level:
                    level, source = capped, "cap"
        buckets[level].append((rank, row["collins"] or 0, word, row, source))

    print("[过滤] " + "，".join(f"{k} {v}" for k, v in skipped.items()))

    # 按等级依次收录，超出 2 万的部分从最高等级尾部截掉
    records = []
    stats = {level: 0 for level in LEVELS}
    for level in LEVELS:
        items = sorted(
            buckets[level],
            key=lambda x: (
                0 if x[0] > 0 else 1,      # 有词频排名的优先
                -x[1],                      # 柯林斯星级高的优先
                x[0] or 999999,
            ),
        )
        room = MAX_TOTAL - len(records)
        for _rank, _collins, word, row, source in items[:room]:
            records.append(
                (
                    word,
                    (row["phonetic"] or "").strip("'\"").strip() or None,
                    (row["pos"] or "").strip() or None,
                    (row["translation"] or "").strip(),
                    level,
                    source,
                    row["collins"] or None,
                    row["bnc"] or None,
                    row["frq"] or None,
                )
            )
            stats[level] += 1

    print(f"[配额] 上限 {MAX_TOTAL} 词")
    for level in LEVELS:
        print(f"[分布] {level}: {stats[level]:>5} 词")

    con = connect()
    migrate(con)
    con.execute("DELETE FROM words")
    con.executemany(
        """
        INSERT INTO words (word, phonetic, pos, translation, level, level_source,
                           collins, bnc, frq)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        records,
    )
    con.commit()

    total = con.execute("SELECT COUNT(*) FROM words").fetchone()[0]
    print(f"\n[完成] words 表共 {total} 词")
    for level in LEVELS:
        sample = [r[0] for r in con.execute(
            "SELECT word FROM words WHERE level = ? ORDER BY RANDOM() LIMIT 10",
            (level,))]
        print(f"  {level}: {stats[level]:>5} 词   抽样  {', '.join(sample)}")
    con.close()


if __name__ == "__main__":
    main()
