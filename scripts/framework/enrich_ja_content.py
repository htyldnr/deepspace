#!/usr/bin/env python3
"""Enrich the licensed Japanese catalogue with already-cached open data.

Only deterministic transformations of CC BY-SA 4.0 sources are performed:
* EDRDG JMdict_e.gz supplies part-of-speech labels, kana readings and English
  gloss senses.  Chinese glosses, readings and examples of the original
  catalogue stay the primary content and are never machine-translated here.
* Additional books re-group the existing licensed vocabulary; no new words,
  explanations, translations or examples are invented.

The cache lives under scripts/content_pipeline/ja_ko/.cache and is the same
input used by the original v0.2.5 content pipeline.
"""
from __future__ import annotations

import collections
import bz2
import csv
import gzip
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

CACHE = Path("scripts/content_pipeline/ja_ko/.cache")
JMDICT = CACHE / "JMdict_e.gz"
ACCENTS = CACHE / "kanjium_accents.txt"
SYNONYMS = CACHE / "sudachi_synonyms.txt"
# Bound suffixes/particles are poor substring targets for sentence fallback:
# e.g. さん must not "match" 皆さん. They keep their dictionary entry and any
# original course phrase, and otherwise stay explicitly marked 待補.
TATOEBA_STOPWORDS = {
    "さん", "さま", "ちゃん", "くん", "君", "たち", "達", "ら", "お", "ご", "御",
    "は", "が", "を", "に", "へ", "と", "も", "の", "で", "や", "か", "ね", "よ", "わ",
    "から", "まで", "より", "だけ", "しか", "ほど", "くらい", "ぐらい", "など",
    "です", "ます", "だ", "だっ", "である", "ない", "ぬ", "ん", "第", "的", "性", "化",
    "者", "員", "家", "屋", "中", "前", "後", "頃", "ごろ", "ため", "よう",
}

# (canonical key, short Chinese label shown in compact chips / meaning rows)
POS_MAP = {
    "noun (common) (futsuumeishi)": ("noun", "名词"),
    "noun or participle which takes the aux. verb suru": ("noun", "名词·サ变"),
    "nouns which may take the genitive case particle 'no'": ("noun", "名词（の）"),
    "noun, used as a suffix": ("suffix", "名词后缀"),
    "noun, used as a prefix": ("prefix", "名词前缀"),
    "noun or verb acting prenominally": ("adj", "连体修饰"),
    "noun, used as an adverb": ("adv", "名词副词"),
    "transitive verb": ("verb", "他动词"),
    "intransitive verb": ("verb", "自动词"),
    "Ichidan verb": ("verb", "一段动词"),
    "Godan verb with 'ru' ending": ("verb", "五段动词（る）"),
    "Godan verb with 'su' ending": ("verb", "五段动词（す）"),
    "Godan verb with 'ku' ending": ("verb", "五段动词（く）"),
    "Godan verb with 'u' ending": ("verb", "五段动词（う）"),
    "Godan verb with 'mu' ending": ("verb", "五段动词（む）"),
    "Godan verb with 'bu' ending": ("verb", "五段动词（ぶ）"),
    "Godan verb with 'tsu' ending": ("verb", "五段动词（つ）"),
    "Godan verb with 'gu' ending": ("verb", "五段动词（ぐ）"),
    "Godan verb with 'nu' ending": ("verb", "五段动词（ぬ）"),
    "Godan verb with 'u' ending (special class)": ("verb", "五段动词（う·特殊）"),
    "Godan verb - Iku/Yuku special class": ("verb", "五段动词（行く）"),
    "Godan verb with 'ru' ending (irregular verb)": ("verb", "五段动词（る·特殊）"),
    "suru verb - special class": ("verb", "サ变动词"),
    "suru verb - included": ("verb", "サ变动词"),
    "Kuru verb - special class": ("verb", "カ变动词"),
    "Nidan verb with 'u' ending (archaic)": ("verb", "二段动词（古语）"),
    "adjectival nouns or quasi-adjectives (keiyodoshi)": ("adj", "な形容词"),
    "adjective (keiyoushi)": ("adj", "い形容词"),
    "adjective (keiyoushi) - yoi/ii class": ("adj", "い形容词（よい/いい）"),
    "'taru' adjective": ("adj", "タル形容词"),
    "'ku' adjective (archaic)": ("adj", "ク形容词（古语）"),
    "auxiliary adjective": ("adj", "补助形容词"),
    "pre-noun adjectival (rentaishi)": ("adj", "连体词"),
    "adverb (fukushi)": ("adv", "副词"),
    "adverb taking the 'to' particle": ("adv", "副词（と）"),
    "suffix": ("suffix", "后缀"),
    "prefix": ("prefix", "前缀"),
    "counter": ("counter", "量词"),
    "expressions (phrases, clauses, etc.)": ("exp", "表达"),
    "interjection (kandoushi)": ("interj", "感叹词"),
    "pronoun": ("pron", "代词"),
    "auxiliary verb": ("aux", "助动词"),
    "conjunction": ("conj", "接续词"),
    "particle": ("particle", "助词"),
    "numeric": ("num", "数词"),
    "copula": ("copula", "判断词"),
    "auxiliary": ("aux", "助动词"),
    "prenoun adjectival (rentaishi)": ("adj", "连体词"),
    "irregular verb": ("verb", "不规则动词"),
    "intransitive verb (special class)": ("verb", "自动词（特殊）"),
    "transitive verb (special class)": ("verb", "他动词（特殊）"),
}

# Prefer the POS of the first sense; these buckets make the compact label
# readable without losing the detailed POS which is shown on the word card.
POS_ORDER = ["noun", "verb", "adj", "adv", "exp", "interj", "pron", "num", "conj", "aux", "particle", "prefix", "suffix", "counter", "copula"]

STOP = {"to", "a", "an", "the", "of", "or", "and", "in", "on", "for", "be", "is", "it", "that", "one", "with", "as", "at", "by", "from", "something", "someone", "etc", "usually", "esp"}


def _words(s: str) -> set[str]:
    raw = re.findall(r"[a-z]+", (s or "").lower())
    out = set()
    for w in raw:
        if w in STOP:
            continue
        out.add(w)
        if len(w) > 3 and w.endswith("s"):
            out.add(w[:-1])
    return out


def _is_kana(s: str) -> bool:
    return bool(s) and all("\u3040" <= c <= "\u30ff" or c == "ー" for c in s)


def roman_to_hiragana(roman: str) -> str:
    """Convert the catalogue's lowercase Hepburn romanisation to kana.

    Used only to choose the right JMdict homograph (e.g. 金 kane=money vs
    kin=gold, 証 akashi=proof vs shō=certificate).  It is never shown as a
    replacement for licensed readings.
    """
    s = re.sub(r"[^a-z]", "", (roman or "").lower())
    digraph = {
        "kya": "きゃ", "kyu": "きゅ", "kyo": "きょ", "gya": "ぎゃ", "gyu": "ぎゅ", "gyo": "ぎょ",
        "sha": "しゃ", "shu": "しゅ", "sho": "しょ", "she": "しぇ", "shi": "し",
        "ja": "じゃ", "ju": "じゅ", "jo": "じょ", "je": "じぇ", "ji": "じ",
        "cha": "ちゃ", "chu": "ちゅ", "cho": "ちょ", "che": "ちぇ", "chi": "ち",
        "tsu": "つ", "dzu": "づ", "dji": "ぢ",
        "nya": "にゃ", "nyu": "にゅ", "nyo": "にょ", "hya": "ひゃ", "hyu": "ひゅ", "hyo": "ひょ",
        "bya": "びゃ", "byu": "びゅ", "byo": "びょ", "pya": "ぴゃ", "pyu": "ぴゅ", "pyo": "ぴょ",
        "mya": "みゃ", "myu": "みゅ", "myo": "みょ", "rya": "りゃ", "ryu": "りゅ", "ryo": "りょ",
        "fa": "ふぁ", "fi": "ふぃ", "fe": "ふぇ", "fo": "ふぉ", "va": "ゔぁ", "vi": "ゔぃ", "ve": "ゔぇ", "vo": "ゔぉ",
    }
    single = {
        "a": "あ", "i": "い", "u": "う", "e": "え", "o": "お",
        "ka": "か", "ki": "き", "ku": "く", "ke": "け", "ko": "こ",
        "sa": "さ", "si": "し", "su": "す", "se": "せ", "so": "そ",
        "ta": "た", "ti": "ち", "tu": "つ", "te": "て", "to": "と",
        "na": "な", "ni": "に", "nu": "ぬ", "ne": "ね", "no": "の",
        "ha": "は", "hi": "ひ", "hu": "ふ", "fu": "ふ", "he": "へ", "ho": "ほ",
        "ma": "ま", "mi": "み", "mu": "む", "me": "め", "mo": "も",
        "ya": "や", "yu": "ゆ", "yo": "よ",
        "ra": "ら", "ri": "り", "ru": "る", "re": "れ", "ro": "ろ",
        "wa": "わ", "wo": "を", "ga": "が", "gi": "ぎ", "gu": "ぐ", "ge": "げ", "go": "ご",
        "za": "ざ", "zu": "ず", "ze": "ぜ", "zo": "ぞ",
        "da": "だ", "di": "ぢ", "du": "づ", "de": "で", "do": "ど",
        "ba": "ば", "bi": "び", "bu": "ぶ", "be": "べ", "bo": "ぼ",
        "pa": "ぱ", "pi": "ぴ", "pu": "ぷ", "pe": "ぺ", "po": "ぽ",
        "vu": "ゔ", "n": "ん",
    }
    vowels = set("aeiou")
    out = []
    i, n = 0, len(s)
    while i < n:
        # doubled consonant (except n) -> small っ
        if i + 1 < n and s[i] == s[i + 1] and s[i] not in "aeioun":
            out.append("っ")
            i += 1
            continue
        # n before a consonant/y is moraic ん; n + vowel stays な行
        if s[i] == "n" and i + 1 < n and (s[i + 1] not in vowels and s[i + 1] != "y"):
            out.append("ん")
            i += 1
            continue
        if i + 3 <= n and s[i:i + 3] in digraph:
            out.append(digraph[s[i:i + 3]])
            i += 3
            continue
        if i + 2 <= n and s[i:i + 2] in single:
            out.append(single[s[i:i + 2]])
            i += 2
            continue
        if s[i] in single:
            out.append(single[s[i]])
            i += 1
            continue
        i += 1
    return "".join(out)


def _load_jmdict(path: Path, wanted: set[str]):
    idx: dict[str, list[dict]] = collections.defaultdict(list)
    with gzip.open(path, "rb") as f:
        for _event, el in ET.iterparse(f, events=("end",)):
            if el.tag != "entry":
                continue
            kebs = [x.text for x in el.findall("./k_ele/keb") if x.text]
            rebs = [x.text for x in el.findall("./r_ele/reb") if x.text]
            keys = (set(kebs) | set(rebs)) & wanted
            if keys:
                senses = []
                for s in el.findall("sense"):
                    pos = [x.text for x in s.findall("pos") if x.text]
                    gl = [x.text for x in s.findall("gloss") if x.text]
                    if gl:
                        senses.append((pos, gl))
                rec = {
                    "kebs": kebs,
                    "rebs": rebs,
                    "kp": len(el.findall("./k_ele/ke_pri")),
                    "rp": len(el.findall("./r_ele/re_pri")),
                    "senses": senses,
                    "pos_tags": list(dict.fromkeys(t for s in senses for t in s[0])),
                }
                for k in keys:
                    idx[k].append(rec)
            el.clear()
    return idx


def _pick(surface: str, old_en: str, old_roman: str, cands: list[dict]) -> dict:
    old_tokens = _words(old_en)
    old_lower = (old_en or "").lower()
    rk = roman_to_hiragana(old_roman)

    def score(e: dict) -> int:
        sc = 0
        if surface in e["kebs"]:
            sc += 100
        if surface in e["rebs"]:
            sc += 80
        if rk and any(r == rk or r == rk.replace("おー", "おう") for r in e["rebs"]):
            sc += 45
        gloss_tokens: set[str] = set()
        gloss_parts = []
        for _pos, gl in e["senses"][:10]:
            for g in gl[:4]:
                gloss_tokens |= _words(g)
                gloss_parts.append(g)
        gl_lower = " ".join(gloss_parts).lower()
        overlap = old_tokens & gloss_tokens
        sc += len(overlap) * 35
        # Prefix fallback handles like/liking and singular/plural differences.
        for w in old_tokens - gloss_tokens:
            if len(w) > 2 and w[: max(3, min(4, len(w)))] in gl_lower:
                sc += 18
        if old_lower and gl_lower and old_lower in gl_lower:
            sc += 15
        sc += e["rp"] * 4 + e["kp"] * 2
        sc += min(len(e["senses"]), 12)
        if _is_kana(surface) and not e["kebs"]:
            sc += 25
        return sc

    return max(cands, key=score)


def _mean_label(pos_tags: list[str]) -> str:
    for tag in pos_tags:
        hit = POS_MAP.get(tag)
        if hit:
            return hit[1]
    return "其他"


# ---------------------------------------------------------------------------
# 活用（按 JMdict 词性规则推导，明确标注“规则推导、未逐条人工核验”）
# ---------------------------------------------------------------------------
GODAN_ROWS = {
    "う": {"a": "わ", "i": "い", "e": "え", "o": "お", "te": "って", "ta": "った"},
    "く": {"a": "か", "i": "き", "e": "け", "o": "こ", "te": "いて", "ta": "いた"},
    "ぐ": {"a": "が", "i": "ぎ", "e": "げ", "o": "ご", "te": "いで", "ta": "いだ"},
    "す": {"a": "さ", "i": "し", "e": "せ", "o": "そ", "te": "して", "ta": "した"},
    "つ": {"a": "た", "i": "ち", "e": "て", "o": "と", "te": "って", "ta": "った"},
    "ぬ": {"a": "な", "i": "に", "e": "ね", "o": "の", "te": "んで", "ta": "んだ"},
    "ぶ": {"a": "ば", "i": "び", "e": "べ", "o": "ぼ", "te": "んで", "ta": "んだ"},
    "む": {"a": "ま", "i": "み", "e": "め", "o": "も", "te": "んで", "ta": "んだ"},
    "る": {"a": "ら", "i": "り", "e": "れ", "o": "ろ", "te": "って", "ta": "った"},
}


def _conjugate(surface: str, tags: list[str]) -> tuple[dict[str, str], str]:
    """Return (forms, kind). Rules are deterministic and auditable; no forms
    are invented for a word whose POS class is not in JMdict."""
    s = surface.strip()
    tagset = set(tags)
    f: dict[str, str] = {}

    def kuru(stem: str):
        return {
            "masu": stem + "ます", "te": stem + "て", "ta": stem + "た", "nai": stem + "ない",
            "ba": stem + "れば", "potential": stem + "られる", "passive": stem + "られる",
            "causative": stem + "させる", "volitional": stem + "よう", "imperative": stem + "い",
            "prohibitive": stem + "るな",
        }

    if "Kuru verb - special class" in tagset and s.endswith("来る"):
        return kuru(s[:-2] + "来"), "kuru"
    if any(t.startswith("suru verb") for t in tagset):
        stem = s[:-2] if s.endswith("する") else s
        return {
            "masu": stem + "します", "te": stem + "して", "ta": stem + "した", "nai": stem + "しない",
            "ba": stem + "すれば", "potential": stem + "できる", "passive": stem + "される",
            "causative": stem + "させる", "volitional": stem + "しよう", "imperative": stem + "しろ",
            "prohibitive": stem + "するな",
        }, "suru"
    if "Ichidan verb" in tagset and s.endswith("る"):
        stem = s[:-1]
        return {
            "masu": stem + "ます", "te": stem + "て", "ta": stem + "た", "nai": stem + "ない",
            "ba": stem + "れば", "potential": stem + "られる", "passive": stem + "られる",
            "causative": stem + "させる", "volitional": stem + "よう", "imperative": stem + "ろ",
            "prohibitive": stem + "るな",
        }, "ichidan"
    if any(t.startswith("Godan verb") for t in tagset) and s:
        ending = s[-1]
        row = GODAN_ROWS.get(ending)
        if row:
            base = s[:-1]
            te, ta = row["te"], row["ta"]
            # 行く is the standard Godan exception taught with the rule set.
            if (s == "行く" or s.endswith("行く") or s == "いく" or s.endswith("ていく") or s.endswith("でいく")
                    or any("iku/yuku" in t.lower() for t in tagset)):
                te, ta = "って", "った"
                row = dict(row, i="き", a="か", e="け", o="こ")
            nai = base + "ない" if s == "ある" else base + row["a"] + "ない"
            return {
                "masu": base + row["i"] + "ます", "te": base + te, "ta": base + ta, "nai": nai,
                "ba": base + row["e"] + "ば", "potential": base + row["e"] + "る",
                "passive": base + row["a"] + "れる", "causative": base + row["a"] + "せる",
                "volitional": base + row["o"] + "う", "imperative": base + row["e"],
                "prohibitive": s + "な",
            }, "godan"
    if "adjective (keiyoushi)" in tagset or "adjective (keiyoushi) - yoi/ii class" in tagset:
        if s.endswith("いい"):
            stem = s[:-2] + "よ"
        elif s.endswith("い"):
            stem = s[:-1]
        else:
            stem = s
        return {
            "adverbial": stem + "く", "te": stem + "くて", "past": stem + "かった",
            "negative": stem + "くない", "ba": stem + "ければ", "polite": s + "です",
        }, "i-adj"
    if "adjectival nouns or quasi-adjectives (keiyodoshi)" in tagset or "'taru' adjective" in tagset:
        return {
            "adverbial": s + "に", "te": s + "で", "past": s + "だった",
            "negative": s + "ではない", "polite": s + "です",
        }, "na-adj"
    if any(tag in tagset for tag in ("noun (common) (futsuumeishi)", "pronoun", "numeric", "counter", "prefix", "suffix")) or "noun" in " ".join(tagset):
        return {}, "noun"
    if any(tag in tagset for tag in ("expressions (phrases, clauses, etc.)", "adverb (fukushi)", "conjunction", "interjection (kandoushi)", "particle")):
        return {}, "other"
    return {}, "unknown"


def _kana(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in (s or "").strip())


def _load_pitch(path: Path):
    idx: dict[tuple[str, str], list[str]] = collections.defaultdict(list)
    if not path.exists():
        return idx
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            surface, reading, pattern = parts[0].strip(), _kana(parts[1]), parts[2].strip()
            if not surface or not reading or not pattern:
                continue
            vals = [p.strip() for p in pattern.split(",") if p.strip().isdigit()]
            if vals and vals not in idx[(surface, reading)]:
                idx[(surface, reading)].append(vals)
    return idx


def _load_synonyms(path: Path):
    groups: dict[str, list[str]] = collections.defaultdict(list)
    if not path.exists():
        return {}, groups
    with path.open("r", encoding="utf-8", newline="") as f:
        for row in csv.reader(f):
            if len(row) < 9 or not row[0] or not row[8].strip():
                continue
            word = row[8].strip()
            if word not in groups[row[0]]:
                groups[row[0]].append(word)
    index: dict[str, list[str]] = collections.defaultdict(list)
    for _gid, ws in groups.items():
        for w in ws:
            for other in ws:
                if other != w and other not in index[w]:
                    index[w].append(other)
    return index, groups


def _load_tatoeba_short(root: Path, wanted: set[str]):
    """Short bilingual Tatoeba sentences containing a headword (same CC BY 2.0
    FR source already used by the v0.2.5 Japanese catalogue)."""
    base = root / CACHE
    jp_path, cn_path, lk_path = base / "jpn_sentences.tsv.bz2", base / "cmn_sentences.tsv.bz2", base / "jpn-cmn_links.tsv.bz2"
    out: dict[str, list[tuple[int, str, str]]] = collections.defaultdict(list)
    if not (jp_path.exists() and cn_path.exists() and lk_path.exists()):
        return out
    cn: dict[str, str] = {}
    with bz2.open(cn_path, "rt", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 3 and 2 <= len(parts[2]) <= 22:
                cn[parts[0]] = parts[2]
    links: dict[str, list[str]] = collections.defaultdict(list)
    with bz2.open(lk_path, "rt", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 2 and parts[1] in cn:
                links[parts[0]].append(parts[1])
    seen: dict[str, set[str]] = collections.defaultdict(set)
    with bz2.open(jp_path, "rt", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            sid, jp = parts[0], parts[2]
            if not (3 <= len(jp) <= 13) or sid not in links:
                continue
            zh = cn[links[sid][0]]
            for n in range(2, min(6, len(jp)) + 1):
                for i in range(0, len(jp) - n + 1):
                    sub = jp[i:i + n]
                    if sub in wanted and jp not in seen[sub]:
                        seen[sub].add(jp)
                        out[sub].append((abs(len(jp) - len(sub)), jp, zh))
    return out


def enrich_ja_data(data: dict, root: Path) -> dict:
    """Mutate and return *data* with JMdict-backed fields and extra books."""
    path = root / JMDICT
    if not path.exists():
        raise FileNotFoundError(f"JMdict cache not found: {path}")
    vocab = data["vocabulary"]
    words = [w for g in vocab for w in g["words"]]
    wanted = {w["text"] for w in words}
    idx = _load_jmdict(path, wanted)
    pitch_idx = _load_pitch(root / ACCENTS)
    syn_index, syn_groups = _load_synonyms(root / SYNONYMS)
    phrases = data.get("phrases") or []
    ph_map: dict[str, list[list[str]]] = {}
    for w in words:
        surface = w["text"]
        if len(surface) < 2:
            continue
        hits = []
        for ph in phrases:
            pt = str(ph.get("text") or "")
            if surface in pt and len(pt) <= len(surface) + 14:
                trans = str(ph.get("zh") or "")
                tip = str(ph.get("tip") or "")
                if tip:
                    trans = (trans + "（" + tip + "）") if trans else tip
                if pt and trans:
                    hits.append((abs(len(pt) - len(surface)), pt, trans))
        if hits:
            hits.sort(key=lambda x: (x[0], len(x[1])))
            seen = set()
            rows = []
            for _d, pt, trans in hits:
                if pt in seen:
                    continue
                seen.add(pt)
                rows.append([pt, trans])
                if len(rows) >= 2:
                    break
            ph_map[surface] = rows
    short_map = _load_tatoeba_short(root, {w["text"] for w in words if len(w["text"]) >= 2 and w["text"] not in ph_map and w["text"] not in TATOEBA_STOPWORDS})
    counts = collections.Counter()
    matched = 0
    unmatched: list[str] = []
    unknown_tags: set[str] = set()
    for w in words:
        surface = w["text"]
        if ph_map.get(surface):
            w["ph"] = ph_map[surface]
            w["phKind"] = "course"
            counts["withPhrases"] += 1
        elif short_map.get(surface):
            short_map[surface].sort(key=lambda x: (x[0], len(x[1])))
            w["ph"] = [[jp, zh + "（Tatoeba 双语短句）"] for _d, jp, zh in short_map[surface][:2]]
            w["phKind"] = "tatoeba"
            counts["withPhrases"] += 1
            counts["withTatoebaPhrases"] += 1
        cands = idx.get(surface, [])
        if not cands:
            unmatched.append(surface)
            continue
        e = _pick(surface, w.get("en", ""), w.get("roman", ""), cands)
        tags: list[str] = []
        for pos, _gl in e["senses"]:
            for tag in pos:
                if tag not in tags:
                    tags.append(tag)
        for tag in tags:
            if tag not in POS_MAP:
                unknown_tags.add(tag)
        canonical: list[str] = []
        details: list[str] = []
        for tag in tags:
            key, label = POS_MAP.get(tag, ("exp", "其他"))
            if key not in canonical:
                canonical.append(key)
            if label not in details:
                details.append(label)
        primary = next((k for k in canonical if k in POS_ORDER), canonical[0] if canonical else "exp")
        reading = next((r for r in e["rebs"] if r == surface), None) or (e["rebs"][0] if e["rebs"] else "")
        en_senses = []
        for pos, gl in e["senses"][:4]:
            text = "; ".join(gl[:4])
            if len(text) > 150:
                text = text[:149].rstrip() + "…"
            if text:
                en_senses.append({"pos": _mean_label(pos), "gloss": text})
        w["pos"] = primary
        w["posDetail"] = details[:8]
        w["kana"] = reading
        w["senses_en"] = [s["gloss"] for s in en_senses]
        means = [[_mean_label(e["senses"][0][0]) if e["senses"] else "释义", w["zh"]]]
        for i, s in enumerate(en_senses[:3]):
            means.append([f"英{'①②③'[i]}", s["gloss"]])
        w["means"] = means
        forms, kind = _conjugate(surface, e.get("pos_tags") or tags)
        if forms:
            w["forms"] = forms
            w["formsKind"] = kind
            w["formsProvenance"] = "活用：按 JMdict 词性规则推导，未逐条人工核验"
            w["formsNote"] = ""
            counts["withForms"] += 1
        else:
            if kind == "noun":
                w["formsKind"] = "noun"
                w["formsNote"] = "活用：名词无活用（不作词形变化）"
                counts["noFormsNoun"] += 1
            elif kind == "other":
                w["formsKind"] = "other"
                w["formsNote"] = "活用：该词性无活用"
                counts["noFormsOther"] += 1
            else:
                w["formsNote"] = "活用：规则未覆盖该词性（待补）"
        pitch_rows = []
        # Kana-only headwords in the catalogue can use the matched JMdict kanji
        # spelling to find the same licensed accent entry (e.g. たべる → 食べる).
        surface_keys = [surface]
        if surface in e["rebs"] and surface not in e["kebs"]:
            for kb in e["kebs"][:4]:
                if kb not in surface_keys:
                    surface_keys.append(kb)
        for sk in surface_keys:
            for rr in (reading, surface):
                rr = _kana(rr)
                vals = pitch_idx.get((sk, rr), [])
                for v in vals:
                    if v not in pitch_rows:
                        pitch_rows.append(v)
        if not pitch_rows and _kana(surface) != _kana(reading):
            pitch_rows = pitch_idx.get((surface, _kana(surface)), [])[:1]
        if pitch_rows:
            w["pitch"] = [" / ".join(v) for v in pitch_rows[:2]]
            w["pitchSource"] = "Kanjium accents（CC BY-SA 4.0）"
            counts["withPitch"] += 1
        syn_ws = []
        for sk in surface_keys:
            for x in syn_index.get(sk, []):
                if x not in syn_ws:
                    syn_ws.append(x)
        syn_others = [x for x in syn_ws if x != surface]
        if syn_others:
            syn_others.sort(key=lambda x: (len(x), syn_ws.index(x)))
            label = _mean_label(e["senses"][0][0]) if e["senses"] else "近义"
            w["syn"] = [[label, w["zh"], " / ".join(syn_others[:6])]]
            w["synSource"] = "Sudachi 同义词词典（Apache-2.0）"
            counts["withSynonyms"] += 1
        bits = [f"词性：{'、'.join(details[:6])}（JMdict）", f"假名：{reading}（JMdict）"]
        bits.append("活用：规则推导" if forms else ("名词无活用" if kind == "noun" else ("该词性无活用" if kind == "other" else "未收录（待补）")))
        bits.append("音调：Kanjium" if pitch_rows else "音调：未收录（待补）")
        bits.append("近义词：Sudachi" if syn_others else "近义词：未收录（待补）")
        if ph_map.get(surface):
            bits.append("短语：原课程短语")
        elif short_map.get(surface):
            bits.append("短语：Tatoeba 双语短句")
        else:
            bits.append("短语：未收录（待补）")
        w["formsNote"] = "；".join(bits) + "。"
        w["provenance"] = (
            "来源：DeepSpace v0.2.5 日语分级词库；EDRDG JMdict（词性、假名、英文义项）、"
            "Kanjium accents（音调，CC BY-SA 4.0）、Sudachi 同义词词典（近义词，Apache-2.0）、"
            "stephenmk/yomitan-jlpt-vocab、lxl66566/Japanese-Chinese-thesaurus、Tatoeba 贡献者。"
            "派生内容随原词库按 CC BY-SA 4.0 共享，详见 ja-NOTICE.md 与逐句署名表。"
        )
        matched += 1

    # Add re-grouped licensed books. Existing ids and word/progress keys stay untouched.
    groups = vocab
    level_groups: dict[str, list[int]] = collections.defaultdict(list)
    for i, g in enumerate(groups):
        name = str(g.get("group", ""))
        m = re.search(r"N[1-5]", name)
        if m:
            level_groups[m.group(0)].append(i)
    new_books = []
    for level in ("N5", "N4", "N3", "N2", "N1"):
        ids = level_groups[level]
        total = sum(len(groups[i]["words"]) for i in ids)
        new_books.append({
            "id": f"ja-{level.lower()}-core",
            "title": f"JLPT {level} · 核心词汇",
            "title_en": f"JLPT {level} Core Vocabulary",
            "stage": f"{level} · 分级词书",
            "desc": f"按 JLPT {level} 词表完整收录本级别 {total} 个核心词条，沿用原词库的中文释义、例句与开放许可来源；适合分级背词与考前集中复习。",
            "filters": {"vocab_groups": ids},
            "vocabOnly": True,
        })
    new_books.append({
        "id": "ja-theme-basic",
        "title": "生活会话 · 问候与数字",
        "title_en": "Daily Talk · Greetings & Numbers",
        "stage": "主题 · 入门",
        "desc": "从问候、告别到数字与时间，2 个生活主题共 24 个高频表达，适合零基础开口与日常复习。",
        "filters": {"vocab_groups": [0, 1]},
        "vocabOnly": True,
    })
    new_books.append({
        "id": "ja-theme-life",
        "title": "生活场景 · 饮食出行与购物",
        "title_en": "Daily Life · Food, Travel & Shopping",
        "stage": "主题 · 入门",
        "desc": "围绕点单、出行问路、购物与应急、常用动词 4 个生活场景精选 48 个高频词，学完就能用。",
        "filters": {"vocab_groups": [2, 3, 4, 5]},
        "vocabOnly": True,
    })
    existing = {b["id"] for b in data["books"]}
    for b in new_books:
        if b["id"] not in existing:
            data["books"].append(b)

    data.setdefault("licenses", {})["note"] = (
        "Derived vocabulary, glosses and example selection © EDRDG, stephenmk, lxl66566 and Tatoeba contributors as attributed in NOTICE.md; "
        "shared under CC BY-SA 4.0. Tatoeba jpn/cmn sentences and links are CC BY 2.0 FR; per-sentence attribution is in attribution/tatoeba_ja_attribution.tsv. "
        "JMdict part-of-speech labels, kana readings and English gloss senses are reused under CC BY-SA 4.0; Japanese-Chinese glosses remain the primary meanings. "
        "Pitch accents are reused from Kanjium accents by Uros O. (CC BY-SA 4.0). Synonym groups are reused from SudachiDict synonyms (Apache-2.0). "
        "Conjugated forms are generated mechanically from JMdict part-of-speech classes and have not been individually reviewed."
    )
    enrichment = {
        "jmdictCache": str(JMDICT).replace("\\", "/"),
        "jmdictSha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "matchedWords": matched,
        "unmatchedWords": unmatched,
        "unknownPosTags": sorted(unknown_tags),
        "newBooks": [b["id"] for b in new_books],
        "coverage": dict(counts),
        "kanjiumSha256": hashlib.sha256((root / ACCENTS).read_bytes()).hexdigest() if (root / ACCENTS).exists() else "",
        "sudachiSynonymsSha256": hashlib.sha256((root / SYNONYMS).read_bytes()).hexdigest() if (root / SYNONYMS).exists() else "",
    }
    data.setdefault("provenance", {})["enrichment"] = enrichment
    data["stats"]["wordBooks"] = len(data["books"])
    data["stats"]["enrichedPos"] = matched
    return data


if __name__ == "__main__":
    # Quick audit helper: print coverage summary without writing the bundle.
    import subprocess
    raw = subprocess.check_output(["git", "show", "8b93061:app/modules/learning/data_ja_books.json"])
    data = json.loads(raw.decode("utf-8"))
    enrich_ja_data(data, Path(__file__).resolve().parents[2])
    print(json.dumps(data["provenance"]["enrichment"], ensure_ascii=False, indent=2))
    print("books", [(b["id"], sum(len(g["words"]) for i, g in enumerate(data["vocabulary"]) if b["filters"]["vocab_groups"] == "all" or i in b["filters"]["vocab_groups"])) for b in data["books"]])
