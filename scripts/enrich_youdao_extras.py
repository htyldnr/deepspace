"""用有道词典 jsonapi 给缺少例句的词补例句 / 短语 / 近义词，写入 word_extras。

只补空缺字段，不覆盖已有内容（TypeWords 导入的优先）。
支持断点续跑：已有例句的词默认跳过。

用法：
    .venv\\Scripts\\python.exe scripts\\enrich_youdao_extras.py --book cet4 --limit 200
    .venv\\Scripts\\python.exe scripts\\enrich_youdao_extras.py            # 全部缺例句的词
"""
from __future__ import annotations

import argparse
import html
import json
import random
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from db import connect  # noqa: E402

API = "https://dict.youdao.com/jsonapi?q="
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36"
)


def fetch(word: str, timeout: int = 12) -> dict | None:
    url = API + urllib.parse.quote(word)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
        return json.loads(raw)
    except Exception:
        return None


def _empty_json(v) -> bool:
    return (not v) or str(v).strip() in ("null", "[]", "{}", "")


def _fetch_worker(word: str, delay: float):
    data = fetch(word)
    if delay > 0:
        time.sleep(delay + random.random() * 0.1)
    if not data:
        return None
    return parse(data)


def _text(v) -> str:
    if isinstance(v, dict):
        # 有道偶尔给 {"i": "..."} / {"l": {"i": "..."}}
        if "i" in v:
            return _text(v["i"])
        if "l" in v:
            return _text(v["l"])
        return ""
    s = html.unescape(str(v or ""))
    s = re.sub(r"<[^>]+>", "", s)
    return s.strip()


def parse(data: dict) -> tuple[list, list, list]:
    sentences: list[list[str]] = []
    phrases: list[list[str]] = []
    synos: list[list[str]] = []

    bl = data.get("blng_sents_part")
    if isinstance(bl, dict):
        pairs = bl.get("sentence-pair") or []
        if isinstance(pairs, dict):
            pairs = [pairs]
        for p in pairs:
            if not isinstance(p, dict):
                continue
            en = _text(p.get("sentence-eng") or p.get("sentence"))
            cn = _text(p.get("sentence-translation"))
            if en and len(en) <= 240:
                sentences.append([en, cn])
            if len(sentences) >= 3:
                break

    ph = data.get("phrs")
    if isinstance(ph, dict):
        for item in (ph.get("phrs") or []):
            if not isinstance(item, dict):
                continue
            phr = item.get("phr") or {}
            en = _text((phr.get("headword") or {}).get("l") or {})
            trs = phr.get("trs") or []
            cn = ""
            if trs and isinstance(trs[0], dict):
                cn = _text((trs[0].get("tr") or {}).get("l") or {})
            if en:
                phrases.append([en, cn])
            if len(phrases) >= 4:
                break

    sy = data.get("syno")
    if isinstance(sy, dict):
        for item in (sy.get("synos") or []):
            if not isinstance(item, dict):
                continue
            s = item.get("syno") or {}
            pos = _text(s.get("pos"))
            ws = []
            for w in (s.get("ws") or []):
                if isinstance(w, dict):
                    v = _text(w.get("w"))
                    if v:
                        ws.append(v)
            if ws:
                synos.append([pos, _text(s.get("tran")), " / ".join(ws)])
            if len(synos) >= 3:
                break

    return sentences, phrases, synos


def load_targets(con, book: str | None, limit: int | None, include_with_ex: bool) -> list[tuple[int, str, str | None]]:
    sql = """
        SELECT w.id, w.word, e.sentences_json, e.phrases_json, e.synos_json
        FROM words w
        JOIN wordbook_entries we ON we.word_id = w.id
        JOIN wordbooks b ON b.id = we.book_id
        LEFT JOIN word_extras e ON e.word_id = w.id
        WHERE b.id = ? 
        ORDER BY we.seq
    """
    if book:
        params = (book,)
        rows = con.execute(sql, params).fetchall()
    else:
        rows = con.execute(sql.replace("WHERE b.id = ?", "WHERE 1=1")).fetchall()
    out = []
    seen = set()
    for wid, word, sj, pj, syj in rows:
        if wid in seen:
            continue
        seen.add(wid)
        has_ex = not _empty_json(sj)
        has_ph = not _empty_json(pj)
        has_sy = not _empty_json(syj)
        if include_with_ex:
            # 只要例句 / 短语 / 近义词任一为空就补
            if has_ex and has_ph and has_sy:
                continue
        elif has_ex:
            continue
        out.append((wid, word, sj))
    if limit:
        out = out[:limit]
    return out


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--book", default="cet4", help="词书 id；all 表示所有词书")
    ap.add_argument("--limit", type=int, default=0, help="最多处理 N 个词（0=全部）")
    ap.add_argument("--delay", type=float, default=0.22, help="每次请求后的休眠秒数")
    ap.add_argument("--include-with-ex", action="store_true",
                    help="例句/短语/近义词任一缺失的词都补（含已有例句但缺短语/近义的词）")
    ap.add_argument("--workers", type=int, default=4, help="并发请求线程数")
    args = ap.parse_args()

    con = connect()
    try:
        book = None if args.book in ("", "all") else args.book
        targets = load_targets(con, book, args.limit or None, args.include_with_ex)
        total = len(targets)
        print(f"待补充词数：{total}，并发：{args.workers}", flush=True)
        done = filled = failed = 0
        pending_writes = 0
        workers = max(1, args.workers)
        pool = ThreadPoolExecutor(max_workers=workers)
        futures = {
            pool.submit(_fetch_worker, word, args.delay): (wid, word)
            for wid, word, _old in targets
        }
        try:
            for fut in as_completed(futures):
                wid, word = futures[fut]
                done += 1
                try:
                    parsed = fut.result()
                except Exception:
                    parsed = None
                if not parsed:
                    failed += 1
                else:
                    sentences, phrases, synos = parsed
                    if sentences or phrases or synos:
                        row = con.execute(
                            "SELECT phonetic_uk, phonetic_us, means_json, sentences_json, "
                            "phrases_json, synos_json FROM word_extras WHERE word_id = ?",
                            (wid,),
                        ).fetchone()
                        old = list(row) if row else [None] * 6
                        new_s = json.dumps(sentences, ensure_ascii=False) if sentences and _empty_json(old[3]) else old[3]
                        new_p = json.dumps(phrases, ensure_ascii=False) if phrases and _empty_json(old[4]) else old[4]
                        new_sy = json.dumps(synos, ensure_ascii=False) if synos and _empty_json(old[5]) else old[5]
                        if row:
                            con.execute(
                                "UPDATE word_extras SET sentences_json=?, phrases_json=?, synos_json=? WHERE word_id=?",
                                (new_s, new_p, new_sy, wid),
                            )
                        else:
                            con.execute(
                                "INSERT INTO word_extras(word_id, sentences_json, phrases_json, synos_json) VALUES(?,?,?,?)",
                                (wid, new_s, new_p, new_sy),
                            )
                        filled += 1
                        pending_writes += 1
                        if pending_writes >= 20:
                            con.commit()
                            pending_writes = 0
                if done % 100 == 0:
                    con.commit()
                    pending_writes = 0
                    print(f"[{done}/{total}] filled={filled} failed={failed}", flush=True)
        finally:
            pool.shutdown(wait=False, cancel_futures=True)
        con.commit()
        print(f"完成：处理 {done}，补充 {filled}，请求失败 {failed}")
    finally:
        con.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
