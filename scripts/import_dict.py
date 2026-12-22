"""M1: 从 ECDICT 清洗通用英语词条并分级，导入 words 表。

用法（项目根目录下）：
    .venv\\Scripts\\python.exe scripts\\import_dict.py             # 实际导入 words 表
    .venv\\Scripts\\python.exe scripts\\import_dict.py --self-check # 只读 ECDICT 统计，不写库

清洗规则（形态分类见 classify_word，取舍见 decide_keep）：
- 普通小写单词：保留；屈折变体（exchange 1:i/1:d/1:p，或 0: 且无词频）不收；
  纯罗马数字、人名/地名不收；仅 bnc 排名且无其他信号的不收。
- 多词词组（如 "a few" / "according to"）：2-4 个英文词，词内允许撇号/连字符/句点；
  含 sth/sb 等占位符的不收。
- 连字符复合词（如 "well-known" / "CD-ROM"）、常见缩略式（如 "don't" / "o'clock"）保留。
- 首字母大写专名（月份、国家、语言等）：排除人名/地名/品牌名，且要求有考纲标签、
  柯林斯星级或牛津标志之一（无信号的冷门地名不收）。
- 缩写：只收白名单 ABBREVIATIONS 中的常见通用缩写（AI、NASA、a.m.、Dec.、CEO 等；
  带点缩写按形态识别），冷门专业缩写、单字母（I 除外）、全大写长词（>6）不收。
- 数据来自 ECDICT 3,402,564 行；放宽候选门槛（加入 collins>=1 / oxford=1）后
  候选 27,861 行（旧规则候选 26,288 行）。本规则形态与语义过滤后保留 21,822 条
  （word 20,217 / phrase 879 / hyphen 385 / proper 203 / abbrev 82 / contraction 45 /
  mixed_abbrev 11）、拒绝 6,039 条（infl 2,083、person 1,309、proper_uncommon 1,008、
  bnc_only 709、variant 448、abbrev_not_common 417、upper_long 19、single_letter 19、
  noise 11、placeholder 8、mixed_not_allowlisted 6、invalid_shape 1、fragment 1）。
  按 A1→C2 配额 20,000 条：词组/连字符/缩略式/常见缩写优先保留（共 1,402 条），
  超出部分从 C2 尾部的普通词截掉 1,822 条（word 1,817 + proper 5）。
  最终分布 A1 741 / A2 1,748 / B1 2,900 / B2 4,743 / C1 6,329 / C2 3,539。
  以上数字可用 `--self-check` 只读复现（不写库）。

分级：
- 难度主指标 = 词频排名（frq 优先，无则 bnc）
- 考纲标签做上限修正：中考词(zk)不高于 A2，高考词(gk)不高于 B1
- 无词频无考纲标签的补充词条（词组/缩写等）：默认 C2，来源标 default
"""

import argparse
import re
import sys
from dataclasses import dataclass, field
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

# 人名/地名标记（ECDICT 释义特征）
PERSON_MARKERS = ("(人名)", "（人名）", "(姓氏)", "（姓氏）", "(男子名)", "（男子名）",
                  "(女子名)", "（女子名）", "(地名)", "（地名）")
# 不带括号/其他写法的姓名提示词
NAME_HINTS = ("人名", "姓氏", "男子名", "女子名", "男名", "女名",
              "(m.)", "(f.)", "（m.）", "（f.）")

# ---- 词形规则（ASCII；与 validate_word_content.py 的通用英语词形口径保持同源） ----
WORD_TOKEN = r"[A-Za-z]+(?:['.\-][A-Za-z]+)*\.?"
WORD_RE = re.compile(r"[A-Za-z]+")
PHRASE_RE = re.compile(WORD_TOKEN + r"(?: " + WORD_TOKEN + r"){1,3}")
HYPHEN_RE = re.compile(r"[A-Za-z]+(?:-[A-Za-z]+)+")
CONTRACTION_RE = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)+")
DOT_ABBR_RE = re.compile(r"(?:[A-Za-z]{1,4}\.)+")
PLACEHOLDER_RE = re.compile(r"\b(?:sth|sb|somebody|something|oneself)\b", re.IGNORECASE)

MAX_WORD_LEN = 40
MAX_ABBR_LEN = 6
MAX_TOTAL = 20000
# 无词频、无考纲标签的补充词条默认等级
DEFAULT_SUPPLEMENT_LEVEL = "C2"

# 常见通用缩写白名单（键统一用大写；带点缩写用点号大写）。
# 选取口径：通用英语学习/生活/科技/机构/月份星期缩写，不含陌生人名、地名、品牌、
# 冷门专业缩写（如 ANOVA/SCSI/NHSO 之类）。新增需有明确学习价值。
ABBREVIATIONS = frozenset({
    # 科技/医疗/生活
    "AI", "AIDS", "APP", "ASCII", "ATM", "CD", "CDROM", "CEO", "CPU", "DNA", "DVD",
    "FAQ", "FAX", "FM", "GDP", "GNP", "GPS", "HIV", "HQ", "IBM", "ICT", "IQ",
    "IT", "LCD", "MBA", "MRI", "NASA", "PC", "PDF", "PHD", "PR", "PVC", "RNA",
    "ROM", "RPM", "SIM", "SMS", "SQL", "TV", "UFO", "UI", "UNIX", "USB", "VAT",
    "VCR", "VIP", "VPN", "WIFI", "WWW",
    # 机构/称谓/通用
    "BBC", "CIA", "DIY", "DJ", "EU", "FBI", "IMF", "NATO", "NHS", "OPEC", "UK",
    "UN", "UNESCO", "USA", "USSR", "WC", "WTO",
    "AM", "PM", "BC", "BA", "BS", "MA", "MD", "MS", "MR", "MRS", "DR", "OK",
    "ST", "ET",
    # 带点缩写（month / time / unit / abbreviation markers）
    "A.M.", "P.M.", "B.C.", "E.G.", "I.E.", "CF.", "DEC.", "FEB.", "JUL.",
    "JUN.", "MAR.", "NOV.", "OCT.", "SEPT.", "KG.", "LB.", "OZ.", "MR.", "MS.",
    "NO.", "TEL.",
    # 混合大小写技术/网络缩写（按 uppercase 匹配）
    "CDNA", "DG", "DOH", "MRNA", "TRNA", "PH", "PNP", "MSC", "NETWARE",
    "UNIXWARE", "NATWEST",
})

# 分类标签
CAT_WORD = "word"
CAT_PHRASE = "phrase"
CAT_HYPHEN = "hyphen"
CAT_CONTRACTION = "contraction"
CAT_PROPER = "proper"
CAT_ABBREV = "abbrev"
CAT_MIXED = "mixed_abbrev"
CAT_NOISE = "noise"
CAT_SINGLE = "single_letter"
CAT_UPPER_LONG = "upper_long"
CAT_FRAGMENT = "fragment"
CAT_INVALID = "invalid"

# 补充词条类别：词组/连字符复合词/缩略式/常见缩写。配额内优先于普通单词保留，
# 避免它们因缺少词频排名而被 C2 尾部的普通词挤出（否则 879 个词组几乎全部落选）。
SUPPLEMENT_CATEGORIES = frozenset({
    CAT_PHRASE, CAT_HYPHEN, CAT_CONTRACTION, CAT_ABBREV, CAT_MIXED,
})


def level_by_rank(rank: int) -> str:
    for limit, level in FREQ_BANDS:
        if rank <= limit:
            return level
    return "C2"


def level_by_tag(tag_str: str) -> str | None:
    levels = [TAG_LEVELS[t] for t in (tag_str or "").split() if t in TAG_LEVELS]
    return min(levels, key=LEVELS.index) if levels else None


def lower(a: str, b: str) -> str:
    return a if LEVELS.index(a) <= LEVELS.index(b) else b


def classify_word(word: str) -> str:
    """按形态给 ECDICT 候选词归类；无法识别的形态返回 invalid。"""
    if not word or word != word.strip() or len(word) > MAX_WORD_LEN:
        return CAT_INVALID
    if any(ord(c) > 127 for c in word) or any(c.isdigit() for c in word):
        return CAT_INVALID
    if " " in word:
        return CAT_PHRASE if PHRASE_RE.fullmatch(word) else CAT_INVALID
    if "-" in word:
        return CAT_HYPHEN if HYPHEN_RE.fullmatch(word) else CAT_INVALID
    if "'" in word:
        if word == "n't":
            return CAT_FRAGMENT
        return CAT_CONTRACTION if CONTRACTION_RE.fullmatch(word) else CAT_INVALID
    if "." in word:
        return CAT_ABBREV if DOT_ABBR_RE.fullmatch(word) else CAT_INVALID
    if not WORD_RE.fullmatch(word):
        return CAT_INVALID
    if word.isupper():
        if len(word) == 1:
            return CAT_SINGLE
        if len(word) > MAX_ABBR_LEN:
            return CAT_UPPER_LONG
        if word.casefold() in NOISE:
            return CAT_NOISE
        return CAT_ABBREV
    if word.islower():
        return CAT_WORD
    if word[0].isupper() and word[1:].islower():
        return CAT_PROPER
    return CAT_MIXED


def is_name_like(translation: str) -> bool:
    return any(m in translation for m in PERSON_MARKERS) or any(m in translation for m in NAME_HINTS)


@dataclass(frozen=True)
class Decision:
    keep: bool
    category: str
    reason: str = ""


def decide_keep(word: str, translation: str, exchange: str = "", tag: str = "",
                collins: int = 0, oxford: int = 0, frq: int = 0, bnc: int = 0) -> Decision:
    """判定单个 ECDICT 词条是否收录，并给出可审计的形态类别/拒绝原因。"""
    word = (word or "").strip()
    translation = (translation or "").strip()
    tag = (tag or "").strip()
    exchange = exchange or ""
    collins = int(collins or 0)
    oxford = int(oxford or 0)
    frq = int(frq or 0)
    bnc = int(bnc or 0)
    cat = classify_word(word)

    def keep(category: str) -> Decision:
        return Decision(True, category, "")

    def reject(reason: str) -> Decision:
        return Decision(False, cat, reason)

    if cat == CAT_INVALID:
        return reject("invalid_shape")
    if not translation:
        return reject("no_translation")
    first_line = translation.splitlines()[0].strip().lower()

    if cat in (CAT_WORD, CAT_SINGLE):
        if cat == CAT_WORD:
            wl = word.lower()
            if wl in NOISE:
                return reject("noise")
            # 词典明确标为缩写的全小写条目（如 ceo/dvd/phd）：只放行白名单
            if first_line.startswith("abbr."):
                if word.upper() in ABBREVIATIONS:
                    return keep(CAT_ABBREV)
                return reject("abbrev_not_common")
            if is_name_like(translation):
                return reject("person")
            if "0:" in exchange and any(f"1:{k}" in exchange for k in "idp"):
                return reject("infl")
            if "0:" in exchange and frq <= 0:
                return reject("variant")
            if frq <= 0 and not tag and not collins and not oxford and bnc > 0:
                return reject("bnc_only")
            return keep(CAT_WORD)
        # 全大写单字母
        if word == "I":
            return keep(CAT_WORD)
        return reject("single_letter")
    if cat == CAT_NOISE:
        return reject("noise")
    if cat == CAT_UPPER_LONG:
        return reject("upper_long")
    if cat == CAT_PROPER:
        if is_name_like(translation):
            return reject("person")
        if tag or collins or oxford:
            return keep(CAT_PROPER)
        return reject("proper_uncommon")
    if cat == CAT_ABBREV:
        if is_name_like(translation):
            return reject("person")
        if word.upper() in ABBREVIATIONS:
            return keep(CAT_ABBREV)
        return reject("abbrev_not_common")
    if cat == CAT_MIXED:
        if is_name_like(translation):
            return reject("person")
        if word.upper() in ABBREVIATIONS:
            return keep(CAT_MIXED)
        return reject("mixed_not_allowlisted")
    if cat == CAT_PHRASE:
        if PLACEHOLDER_RE.search(word):
            return reject("placeholder")
        return keep(CAT_PHRASE)
    if cat == CAT_HYPHEN:
        if PLACEHOLDER_RE.search(word):
            return reject("placeholder")
        return keep(CAT_HYPHEN)
    if cat == CAT_CONTRACTION:
        return keep(CAT_CONTRACTION)
    return reject("fragment")


def resolve_level(frq: int, bnc: int, tag: str, word: str = "") -> tuple[str, str, int]:
    """返回 (level, level_source, rank)；无词频无考纲标签的补充词条默认 C2/default。"""
    frq = int(frq or 0)
    bnc = int(bnc or 0)
    tag = (tag or "").strip()
    rank = frq or bnc
    if rank > 0:
        level, source = level_by_rank(rank), ("freq" if frq > 0 else "bnc")
    else:
        level = level_by_tag(tag)
        source = "tag"
        if level is None:
            level, source = DEFAULT_SUPPLEMENT_LEVEL, "default"
    tags = set(tag.split())
    for t, cap in TAG_CAPS.items():
        if t in tags:
            capped = lower(level, cap)
            if capped != level:
                level, source = capped, "cap"
    return level, source, rank


def build_candidate_query() -> str:
    """候选查询：有释义，且有词频/考纲/柯林斯/牛津任一信号。"""
    return """
        SELECT word, phonetic, pos, translation, tag, collins, oxford, bnc, frq, exchange
        FROM stardict
        WHERE translation IS NOT NULL AND translation <> ''
          AND (
                frq BETWEEN 1 AND 20000
             OR bnc BETWEEN 1 AND 20000
             OR (tag IS NOT NULL AND tag <> '')
             OR collins >= 1
             OR oxford = 1
          )
        ORDER BY word
    """


def load_candidates():
    """只读打开 ECDICT 并返回候选行（调用方负责关闭连接）。"""
    rule = connect_ecdict()
    rows = rule.execute(build_candidate_query()).fetchall()
    rule.close()
    return rows


def _row_dict(row) -> dict:
    if isinstance(row, dict):
        return row
    return {k: row[k] for k in row.keys()}


def _preference(item: dict) -> tuple:
    """同一大小写归一形式出现多条时选优：有词频 > 普通词 > 高柯林斯 > 排名靠前 > 词形。"""
    d = item["decision"]
    return (
        1 if item["rank"] > 0 else 0,
        1 if d.category in (CAT_WORD, CAT_PROPER) else 0,
        item["collins"],
        -item["rank"] if item["rank"] > 0 else -999999,
        item["word"],
    )


@dataclass
class ImportPlan:
    records: list = field(default_factory=list)
    stats: dict = field(default_factory=dict)


def build_plan(rows) -> ImportPlan:
    """纯函数：把候选行编译成待写入记录与可审计统计。不访问数据库。"""
    decisions = []
    shape_counts: dict[str, int] = {}
    kept_by_cat: dict[str, int] = {}
    rejected_by_reason: dict[str, int] = {}
    kept_samples: dict[str, list[str]] = {}
    rejected_samples: dict[str, list[str]] = {}

    for raw in rows:
        row = _row_dict(raw)
        word = (row.get("word") or "").strip()
        translation = (row.get("translation") or "").strip()
        exchange = row.get("exchange") or ""
        tag = (row.get("tag") or "").strip()
        collins = int(row.get("collins") or 0)
        oxford = int(row.get("oxford") or 0)
        frq = int(row.get("frq") or 0)
        bnc = int(row.get("bnc") or 0)
        cat = classify_word(word)
        shape_counts[cat] = shape_counts.get(cat, 0) + 1
        decision = decide_keep(word, translation, exchange, tag, collins, oxford, frq, bnc)
        level, source, rank = resolve_level(frq, bnc, tag, word)
        item = {
            "row": row, "word": word, "translation": translation, "tag": tag,
            "collins": collins, "oxford": oxford, "frq": frq, "bnc": bnc,
            "rank": rank, "level": level, "source": source, "decision": decision,
        }
        decisions.append(item)
        if decision.keep:
            kept_by_cat[decision.category] = kept_by_cat.get(decision.category, 0) + 1
            kept_samples.setdefault(decision.category, [])
            if len(kept_samples[decision.category]) < 12:
                kept_samples[decision.category].append(word)
        else:
            rejected_by_reason[decision.reason] = rejected_by_reason.get(decision.reason, 0) + 1
            rejected_samples.setdefault(decision.reason, [])
            if len(rejected_samples[decision.reason]) < 12:
                rejected_samples[decision.reason].append(word)

    # 大小写归一冲突：words.word 在业务上按不区分大小写使用，同一 casefold 只保留一条
    groups: dict[str, list[dict]] = {}
    for item in decisions:
        if item["decision"].keep:
            groups.setdefault(item["word"].casefold(), []).append(item)
    conflicts = []
    winners: dict[str, dict] = {}
    for key, group in sorted(groups.items()):
        ordered = sorted(group, key=_preference, reverse=True)
        best = ordered[0]
        winners[key] = best
        if len(group) > 1:
            conflicts.append({
                "key": key,
                "kept": best["word"],
                "dropped": [it["word"] for it in ordered[1:]],
            })

    kept = list(winners.values())
    buckets: dict[str, list[dict]] = {level: [] for level in LEVELS}
    for item in kept:
        buckets[item["level"]].append(item)

    records = []
    stats = {level: 0 for level in LEVELS}
    truncated_by_level = {}
    truncated_by_cat: dict[str, int] = {}
    for level in LEVELS:
        items = sorted(
            buckets[level],
            key=lambda it: (
                0 if it["decision"].category in SUPPLEMENT_CATEGORIES else 1,
                0 if it["rank"] > 0 else 1,
                -it["collins"],
                it["rank"] or 999999,
                it["word"],
            ),
        )
        room = MAX_TOTAL - len(records)
        taken = items[:room]
        dropped = items[room:]
        if dropped:
            truncated_by_level[level] = len(dropped)
            for it in dropped:
                c = it["decision"].category
                truncated_by_cat[c] = truncated_by_cat.get(c, 0) + 1
        for it in taken:
            row = it["row"]
            records.append((
                it["word"],
                (row.get("phonetic") or "").strip("'\"").strip() or None,
                (row.get("pos") or "").strip() or None,
                it["translation"],
                level,
                it["source"],
                it["collins"] or None,
                it["bnc"] or None,
                it["frq"] or None,
            ))
            stats[level] += 1

    plan = ImportPlan(records=records)
    plan.stats = {
        "candidates": len(decisions),
        "kept_before_dedupe": sum(1 for it in decisions if it["decision"].keep),
        "kept_after_dedupe": len(kept),
        "deduped": sum(len(g) - 1 for g in groups.values()),
        "conflicts": conflicts,
        "kept_total": len(records),
        "shape_counts": dict(sorted(shape_counts.items(), key=lambda kv: -kv[1])),
        "kept_by_category": dict(sorted(kept_by_cat.items(), key=lambda kv: -kv[1])),
        "rejected_by_reason": dict(sorted(rejected_by_reason.items(), key=lambda kv: -kv[1])),
        "level_counts": stats,
        "truncated_by_level": truncated_by_level,
        "truncated_by_category": truncated_by_cat,
        "kept_samples": kept_samples,
        "rejected_samples": rejected_samples,
        "records": records,
    }
    return plan


def print_plan(stats: dict, verbose: bool = False) -> None:
    print(f"[候选] ECDICT 命中 {stats['candidates']} 行")
    print("[形态] " + "，".join(f"{k} {v}" for k, v in stats["shape_counts"].items()))
    print("[保留·去重前] " + "，".join(f"{k} {v}" for k, v in stats["kept_by_category"].items()))
    print("[拒绝] " + "，".join(f"{k} {v}" for k, v in stats["rejected_by_reason"].items()))
    print(f"[去重] 大小写归一冲突 {len(stats['conflicts'])} 组，去重 {stats['deduped']} 条")
    print(f"[配额] 上限 {MAX_TOTAL} 词，实际写入 {stats['kept_total']} 词")
    for level in LEVELS:
        print(f"[分布] {level}: {stats['level_counts'][level]:>5} 词")
    if stats["truncated_by_level"]:
        print("[截断] 超配额：" + "，".join(
            f"{lv} 截掉 {n}（{[f'{k} {v}' for k, v in stats['truncated_by_category'].items()]}）"
            for lv, n in stats["truncated_by_level"].items()))
    if verbose:
        print("\n[冲突明细]")
        for c in stats["conflicts"]:
            print(f"  {c['key']}: 保留 {c['kept']}，丢弃 {', '.join(c['dropped'])}")
        print("\n[保留抽样]")
        for cat, words in stats["kept_samples"].items():
            print(f"  {cat}: {', '.join(words)}")
        print("\n[拒绝抽样]")
        for reason, words in stats["rejected_samples"].items():
            print(f"  {reason}: {', '.join(words)}")


def self_check() -> ImportPlan:
    """只读自检：读取 ECDICT 统计，不连接/不写入 words 数据库。"""
    plan = build_plan(load_candidates())
    print_plan(plan.stats, verbose=True)
    return plan


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="从 ECDICT 清洗导入 words 表")
    parser.add_argument("--self-check", action="store_true",
                        help="只读统计 ECDICT 候选与过滤结果，不写数据库")
    args = parser.parse_args(argv)
    if args.self_check:
        self_check()
        return 0

    plan = build_plan(load_candidates())
    stats = plan.stats
    print_plan(stats, verbose=False)
    records = plan.records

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
        print(f"  {level}: {stats['level_counts'][level]:>5} 词   抽样  {', '.join(sample)}")
    con.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
