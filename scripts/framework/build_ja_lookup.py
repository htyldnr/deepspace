#!/usr/bin/env python3
"""Build the lazy Japanese AI-reader lookup supplement.

Sources (already used and attributed by ja-NOTICE.md):
  * EDRDG JMdict_e.gz (CC BY-SA 4.0): all headwords/readings, POS tags, English glosses.
  * lxl66566/Japanese-Chinese-thesaurus final.json (Unlicense, upstream terms recorded in
    licenses/): Chinese glosses for matching keys.
The existing 5,142-entry Japanese catalogue still wins for exact lookups; this bundle only
fills words it lacks (e.g. 話す) and supplies readings/POS needed by runtime de-inflection.
No entry is hand-verified and no translation is invented here.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import io
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
JMDICT = ROOT / "scripts/content_pipeline/ja_ko/.cache/JMdict_e.gz"
ZH = ROOT / "scripts/content_pipeline/ja_ko/.cache/zh_ja_final.json"
OUT = ROOT / "web/framework/languages/ja-lookup.js"

CIRCLED = "⓪①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
TONE_RE = re.compile(r"^[" + CIRCLED + r"0-9０-９]+\s*")
READING_RE = re.compile(r"^[（(]([^）)]*)[）)]\s*")
POS_BR_RE = re.compile(r"^【([^】]+)】\s*")

POS_MAP = [
    ("adj-na", "な形容词"), ("adj-i", "い形容词"), ("adj-no", "连体词"),
    ("adj-f", "连体词"), ("adj-t", "タル形"), ("adj-ku", "ク形"),
    ("v5", "五段动词"), ("v1", "一段动词"), ("vk", "カ变动词"),
    ("vs-i", "サ变"), ("vs-s", "サ变"), ("vs", "サ变名词"), ("vz", "ザ变"),
    ("vt", "及物"), ("vi", "不及物"), ("aux-v", "助动词"), ("aux", "助动词"),
    ("n-adv", "副词"), ("n-t", "时间名词"), ("n-pr", "专有名词"), ("n", "名词"),
    ("pn", "代词"), ("pron", "代词"), ("num", "数词"), ("adv", "副词"),
    ("prt", "助词"), ("conj", "接续词"), ("pref", "接头词"), ("suf", "接尾词"),
    ("exp", "惯用语"), ("int", "感叹词"), ("cop", "系动词"), ("ctr", "量词"),
    ("conj", "接续词"), ("unc", "未分类"), ("num", "数词"),
]

# For a few extremely common kana-only surface tokens JMdict has several
# homographs. These preferred primary spellings were chosen manually from the
# JMdict entries (the exact kana spelling still stays visible to the reader).
KANA_PREFER = {
    "する": "為る", "いる": "居る", "ある": "有る", "ない": "無い",
    "くる": "来る", "いく": "行く", "できる": "出来る", "わかる": "分かる",
    "みる": "見る", "いう": "言う", "なる": "成る", "やる": "遣る",
    "くれる": "呉れる", "もらう": "貰う", "あげる": "上げる", "しまう": "仕舞う",
}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def clean_zh(raw: str) -> tuple[str, str, str]:
    """Return (reading, pos_label, gloss) from the upstream Chinese value."""
    s = str(raw or "").strip()
    reading = ""
    m = READING_RE.match(s)
    if m:
        reading = m.group(1).strip()
        s = s[m.end():]
    # A reading may carry a pitch accent number at its end: にほんご0, あ⓪.
    reading = re.sub(r"[0-9０-９" + CIRCLED + r"]+\s*$", "", reading).strip()
    pos = ""
    m = POS_BR_RE.match(s)
    if m:
        pos = m.group(1).strip()
        s = s[m.end():]
    # The source sometimes puts the tone number before or after the POS bracket.
    s = TONE_RE.sub("", s).strip()
    m = POS_BR_RE.match(s)
    if m:
        if not pos:
            pos = m.group(1).strip()
        s = s[m.end():].strip()
    return reading, pos, s


def pos_label(tags: list[str]) -> str:
    """Translate either JMdict_e verbose labels or the short entity tags."""
    labels: list[str] = []

    def add(label: str) -> None:
        if label and label not in labels:
            labels.append(label)

    for tag in tags:
        t = tag.lower()
        # Verb classes first (the verbose label also carries ending information).
        if "godan verb" in t or t.startswith("v5"):
            add("五段动词")
        elif "ichidan verb" in t or t.startswith("v1"):
            add("一段动词")
        elif "kuru verb" in t or t == "vk":
            add("カ变动词")
        elif "suru verb" in t or t.startswith("vs"):
            add("サ变动词")
        elif "nidan verb" in t or "yodan verb" in t:
            add("文语动词")
        elif "irregular ru verb" in t:
            add("特殊动词")
        if ("transitive verb" in t and "intransitive verb" not in t) or t == "vt":
            add("他动词")
        if "intransitive verb" in t or t == "vi":
            add("自动词")
        if "auxiliary verb" in t or t in {"aux-v", "aux"}:
            add("助动词")
        if "auxiliary adjective" in t:
            add("补助形容词")
        if "adjective (keiyoushi)" in t or t in {"adj-i", "adj-ku"}:
            add("い形容词")
        if "adjectival nouns" in t or "na-adjective" in t or "archaic/formal form of na-adjective" in t or t == "adj-na":
            add("な形容词")
        if "'taru' adjective" in t or t in {"adj-t"}:
            add("タル形")
        if "pre-noun adjectival" in t or "acting prenominally" in t or t == "adj-no":
            add("连体词")
        if "noun, used as a suffix" in t or t == "suf":
            add("接尾词")
        elif "noun, used as a prefix" in t or t == "pref":
            add("接头词")
        elif "noun or participle which takes" in t or t == "vs":
            add("サ变名词")
        elif "noun (proper)" in t:
            add("专有名词")
        elif "noun (temporal)" in t:
            add("时间名词")
        elif "noun (common)" in t or t.startswith("n-") or t == "n":
            add("名词")
        if "adverb taking" in t or "adverb" in t or t == "adv":
            add("副词")
        if "expressions" in t or t == "exp":
            add("惯用语")
        if "interjection" in t or t == "int":
            add("感叹词")
        if "pronoun" in t or t in {"pron", "pn"}:
            add("代词")
        if "particle" in t or t == "prt":
            add("助词")
        if "conjunction" in t or t == "conj":
            add("接续词")
        if "counter" in t or t == "ctr":
            add("量词")
        if t in {"prefix"}:
            add("接头词")
        if t in {"suffix"}:
            add("接尾词")
        if "numeric" in t or t == "num":
            add("数词")
        if "copula" in t:
            add("系动词")
        if "unclassified" in t or t == "unc":
            add("未分类")
        if "verb unspecified" in t:
            add("动词")
    return "・".join(labels[:2])


def common_score(pri: list[str]) -> int:
    score = 0
    for p in pri:
        if p.startswith("nf"):
            score += 1
        elif p in {"ichi1", "news1", "spec1", "gai1", "common"}:
            score += 1
    return score


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=OUT)
    ap.add_argument("--no-zh", action="store_true", help="debug only: omit Chinese glosses")
    args = ap.parse_args()

    zh_raw = json.loads(ZH.read_text(encoding="utf-8"))
    zh: dict[str, tuple[str, str, str]] = {}
    if not args.no_zh:
        for k, v in zh_raw.items():
            if not isinstance(v, str):
                continue
            key = str(k).strip()
            if not key or any(ch in key for ch in "（()）～~"):
                continue
            reading, pos, gloss = clean_zh(v)
            if gloss:
                zh[key] = (reading, pos, gloss)

    entries: list[list[str]] = []
    # key -> [index, priority_score]; a higher score replaces a weaker homograph.
    key_best: dict[str, tuple[int, int]] = {}

    def add_entry(word: str, reading: str, pos: str, zh_gloss: str, en_gloss: str,
                  keys: list[str], score: int, rebs: list[str] | None = None) -> None:
        if not word or not keys:
            return
        idx = len(entries)
        entries.append([word, reading, pos, zh_gloss, en_gloss])
        for key in keys:
            prev = key_best.get(key)
            effective = score
            if rebs and key in rebs and KANA_PREFER.get(key) == word:
                effective += 1_000_000
            if prev is None or effective > prev[1]:
                key_best[key] = (idx, effective)

    matched_zh: set[str] = set()
    n_jm = 0
    with gzip.open(JMDICT, "rb") as fh:
        for event, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "entry":
                continue
            n_jm += 1
            kebs = [e.text.strip() for e in elem.findall("k_ele/keb") if e.text and e.text.strip()]
            rebs = [e.text.strip() for e in elem.findall("r_ele/reb") if e.text and e.text.strip()]
            pri = [e.text.strip() for e in elem.findall("k_ele/ke_pri") if e.text] + \
                  [e.text.strip() for e in elem.findall("r_ele/re_pri") if e.text]
            word = kebs[0] if kebs else (rebs[0] if rebs else "")
            reading = rebs[0] if rebs else word
            pos_tags: list[str] = []
            gloss_parts: list[str] = []
            seen_g: set[str] = set()
            for sense in elem.findall("sense"):
                for p in sense.findall("pos"):
                    if p.text and p.text.strip() and p.text.strip() not in pos_tags:
                        pos_tags.append(p.text.strip())
                for g in sense.findall("gloss"):
                    if g.attrib.get("{http://www.w3.org/XML/1998/namespace}lang", "eng") != "eng":
                        continue
                    text = (g.text or "").strip()
                    if text and text not in seen_g:
                        seen_g.add(text)
                        gloss_parts.append(text)
            en = "; ".join(gloss_parts[:6])
            if len(en) > 240:
                en = en[:238].rstrip(";, ") + "…"
            keys: list[str] = []
            for k in kebs + rebs:
                if k and k not in keys:
                    keys.append(k)
            zh_hit = None
            # Only link a Chinese gloss by its own kanji/spelling key (or a
            # genuinely kana-only headword). Matching by an ambiguous reading
            # would attach e.g. 或る's gloss to 有る.
            zh_candidates = list(kebs)
            if word in rebs and not kebs:
                zh_candidates.append(word)
            for k in zh_candidates:
                if k in zh:
                    zh_hit = (k, zh[k])
                    break
            if zh_hit:
                matched_zh.add(zh_hit[0])
                zr, zp, zg = zh_hit[1]
                p = zp or pos_label(pos_tags)
                # Prefer the JMdict reading when available; the Chinese parser's reading
                # is a fallback for entries with unusual readings.
                if not reading:
                    reading = zr
                zg_clean = zg
                # Keep the upstream Chinese text as-is after removing reading/pitch/POS.
            else:
                p = pos_label(pos_tags)
                zg_clean = ""
            add_entry(word, reading, p, zg_clean, en, keys, common_score(pri), rebs)
            elem.clear()

    # Chinese-only entries: add only a modest, genuinely present-word supplement. Skip
    # sentence-like grammar descriptions and punctuation keys.
    n_zh_only = 0
    for key, (zr, zp, zg) in zh.items():
        if key in key_best or key in matched_zh:
            continue
        if len(key) > 12 or len(zg) > 120 or any(ch in zg for ch in ("。", "〜", "～")):
            continue
        if any(ch in key for ch in " 　、。・！？!?"):
            continue
        if not re.search(r"[\u3040-\u30ff\u3400-\u9fff]", key):
            continue
        rad = zr or key
        add_entry(key, rad, zp, zg, "", [key], 0)
        n_zh_only += 1

    # At runtime key lookup returns an entry index. Entries are unique by sequence.
    mapping = {k: v[0] for k, v in key_best.items()}
    data = {"v": 1, "entries": entries, "map": mapping}
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    buf = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buf, mtime=0, compresslevel=9) as gz:
        gz.write(raw)
    packed = buf.getvalue()
    b64 = base64.b64encode(packed).decode("ascii")
    header = (
        "/* Generated by scripts/framework/build_ja_lookup.py. Do not hand edit.\n"
        " * Lazy lookup supplement for the Japanese AI reader.\n"
        " * Sources: EDRDG JMdict_e.gz (CC BY-SA 4.0) and lxl66566/Japanese-Chinese-thesaurus\n"
        " * final.json (Unlicense; upstream terms in licenses/ and ja-NOTICE.md).\n"
        f" * JMdict sha256={sha256(JMDICT)} zh_ja sha256={sha256(ZH)}\n"
        f" * payload sha256={hashlib.sha256(raw).hexdigest()} entries={len(entries)} keys={len(mapping)}\n"
        " * Automatic extraction/matching; not individually human-verified. Derived bundle CC BY-SA 4.0.\n"
        " */\n"
    )
    js = header + "window.__DS_JA_LOOKUP_B64__='" + b64 + "';\n"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(js, encoding="utf-8", newline="\n")
    print(json.dumps({
        "out": str(args.out), "jm_entries": n_jm, "entries": len(entries), "keys": len(mapping),
        "zh_matched": len(matched_zh), "zh_only": n_zh_only, "raw_bytes": len(raw),
        "gzip_bytes": len(packed), "js_bytes": len(js.encode("utf-8")),
        "raw_sha256": hashlib.sha256(raw).hexdigest(),
        "has_hanasu": "話す" in mapping, "has_hanasimashita": "話しました" in mapping,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
