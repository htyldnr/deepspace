# -*- coding: utf-8 -*-
"""验收：分词 -> 词形还原候选 -> 查词库等级。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from db import connect  # noqa: E402
from textproc import lemma_candidates, tokenize  # noqa: E402

SAMPLE = (
    "The children went to school and studied hard. "
    "She is going to leave. Leaves change color in autumn. "
    "He is better than me. The mice ran away quickly. "
    "My children's books are on the left shelf. "
    "They are here, but she was there and they were late."
)


def main() -> int:
    conn = connect()
    seen = set()
    missed = []
    print(f"{'token':12s} {'候选':32s} 命中")
    print("-" * 70)
    for token in tokenize(SAMPLE):
        key = token.lower()
        if key in seen:
            continue
        seen.add(key)
        candidates = lemma_candidates(token)
        hit = None
        for cand in candidates:
            row = conn.execute(
                "select word, level from words where word = ?", (cand,)
            ).fetchone()
            if row:
                hit = row
                break
        if hit is None:
            missed.append(token)
            mark = "未命中"
        elif hit[0] != candidates[0]:
            mark = f"{hit[0]} = {hit[1]}（靠还原命中）"
        else:
            mark = f"{hit[0]} = {hit[1]}"
        print(f"{token:12s} {str(candidates):32s} {mark}")
    conn.close()
    print("-" * 70)
    print(f"tokens={len(seen)} 未命中={len(missed)} {missed}")
    return 0 if not missed else 1


if __name__ == "__main__":
    raise SystemExit(main())
