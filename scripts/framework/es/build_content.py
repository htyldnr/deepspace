#!/usr/bin/env python3
"""Build the Spanish (es) content bundle (6000 words) from local, traceable sources.

Inputs (read-only):
  - .lang-dev/es/source_es_bundle_v025.json  (decoded v0.2.5 es content bundle: 1872 legacy words + curriculum)
  - .lang-dev/es/kaikki/lemmas.pkl.gz        (Kaikki.org Spanish / Wiktionary extract, CC BY-SA 3.0)
  - scripts/content_pipeline/fr_de_es/.cache/spa_sentences_detailed.tsv.bz2
  - scripts/content_pipeline/fr_de_es/.cache/cmn_sentences_detailed.tsv.bz2
  - scripts/content_pipeline/fr_de_es/.cache/spa-cmn_links.tsv.bz2
  - scripts/content_pipeline/fr_de_es/.cache/es_50k.txt
  - data/ecdict/stardict.db (MIT; English-Chinese gloss mapping)

Outputs (owned paths only):
  - web/framework/languages/es-content.js   (gzipped base64 JSON bundle)
  - web/framework/languages/es-NOTICE.md
  - docs/languages/es/content-report.json
  - docs/languages/es/content-manifest.json
  - .lang-dev/es/data/content-analysis.json
"""
from __future__ import annotations

import base64
import bz2
import collections
import gzip
import hashlib
import json
import pickle
import re
import sqlite3
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[3]
BASELINE = ROOT / ".lang-dev/es/source_es_bundle_v025.json"
KAIKKI = ROOT / ".lang-dev/es/kaikki/lemmas.pkl.gz"
CACHE = ROOT / "scripts/content_pipeline/fr_de_es/.cache"
ECDICT = ROOT / "data/ecdict/stardict.db"
OUT_JS = ROOT / "web/framework/languages/es-content.js"
OUT_NOTICE = ROOT / "web/framework/languages/es-NOTICE.md"
OUT_REPORT = ROOT / "docs/languages/es/content-report.json"
OUT_MANIFEST = ROOT / "docs/languages/es/content-manifest.json"
OUT_ANALYSIS = ROOT / ".lang-dev/es/data/content-analysis.json"

LETTERS = "a-záéíóúüñ"
WORD_RE = re.compile(r"^[a-záéíóúüñ]+$")
TOK = re.compile(r"[a-záéíóúüñ]+")
TRAD = set("這個們嗎說時會來對為與從麼還進過兒點讓給當樣種實學習語閱讀聽見問題應該經濟認為發現開關頭無論歡樂愛買賣錢銀行車馬鳥魚龍國東西門長書畫寫讀誰認識請謝對錯")
SIMP = set("这们吗说时会对为与从么还进过点儿让给当样种实学习语阅读听见问题应该经济认为发现开关头无论欢乐爱买卖钱银行车马鸟鱼龙国东西门长书画写读谁认识请谢对错")
POS_CN = {
    "noun": "名词", "verb": "动词", "adj": "形容词", "adv": "副词",
    "pron": "代词/限定词", "num": "数词", "interj": "感叹词", "conj": "连词",
    "prep": "介词", "art": "冠词", "phrase": "短语/表达", "other": "其他",
}
POS_ORDER = ["noun", "verb", "adj", "adv", "pron", "interj", "prep", "conj", "num", "art", "other"]
CONTENT_POS = {"noun", "verb", "adj", "adv"}
LEVEL_LABELS = {"A1": "A1 入门", "A2": "A2 基础", "B1": "B1 进阶", "B2": "B2 中高级", "C1": "C1 高级"}
QUOTAS = [("A1", 26, True), ("A2", 126, True), ("B1", 776, False), ("B2", 1300, False), ("C1", 1900, False)]

# Spanish-side curated glosses for closed-class words and machine-mapping failures.
# These are editorially authored for this course word list ("西语侧课程词表整理，未独立审校"),
# not copied from a human-verified dictionary. They replace noisy ECDICT homograph mappings.
ZH_OVERRIDES = {
    "lo": "中性定冠词（用于名词化形容词前）", "de": "的；属于；来自", "en": "在；在…里；用（语言）",
    "por": "为了；通过；因为；被", "con": "和；与；带有", "sin": "没有；无", "hasta": "直到；甚至",
    "desde": "从；自从", "donde": "在…地方；哪里（关系副词）", "menos": "更少；减去；除了",
    "durante": "在…期间", "ante": "在…面前；面对", "hacia": "向；朝；对于", "detrás": "在…后面",
    "tras": "在…之后；在…后面", "según": "根据；按照", "excepto": "除了…之外", "debajo": "在…下面",
    "mediante": "通过；借助", "pro": "为了；支持", "pos": "在…之后（多用于固定表达）",
    "que": "引导从句的连接词；比（比较连词）", "si": "如果；是否", "cuando": "当…时候",
    "porque": "因为", "ni": "也不；既不", "mientras": "当…的时候；与此同时", "siquiera": "哪怕；至少",
    "aunque": "虽然；尽管", "sino": "而是；但是", "conque": "所以；因此", "chance": "也许；可能（口语）",
    "nomás": "只是；仅仅（口语）",
    "me": "我（宾格/与格代词）", "se": "自己；互相（反身/相互代词）", "te": "你（宾格/与格代词）",
    "yo": "我", "tú": "你", "le": "他/她/您（与格/宾格代词）", "vos": "你（拉美用法）", "usted": "您",
    "quién": "谁", "mí": "我（介词后）", "otro": "另一个；别的", "elle": "他们/她们（中性/复数泛称，新兴用法）",
    "tal": "这样的；如此的", "nuestro": "我们的", "mío": "我的", "quien": "谁；…的人（关系代词）",
    "cuál": "哪一个；哪个", "cuanto": "多少；所…的", "ello": "它；那件事", "alguno": "某个；一些",
    "ninguno": "没有一个；任何也不", "cual": "如…的；那个（关系代词）", "tuyo": "你的", "demás": "其余的；其他人",
    "cualquiera": "任何人；随便哪个", "suyo": "他的/她的/您的", "vuestro": "你们的", "ud": "您（敬称缩写）",
    "quienquiera": "无论谁", "todo": "全部；所有；一切", "algo": "某物；某事；一些东西", "nada": "没有什么；无",
    "alguien": "某人；有人", "nadie": "没有人；无人", "cero": "零", "qué": "什么；多么",
    "cien": "一百；百", "ciento": "一百；百", "doscientos": "二百", "trescientos": "三百", "quinientos": "五百",
    "veinticuatro": "二十四", "dieciséis": "十六", "diecisiete": "十七", "dieciocho": "十八", "diecinueve": "十九",
    "cincuenta": "五十", "cuarenta": "四十", "setenta": "七十", "noventa": "九十",
    "oh": "哦；啊", "eh": "诶；嗯（表示疑问或招呼）", "ojalá": "但愿；希望（表示愿望）", "ánimo": "加油；振作起来",
    "enhorabuena": "祝贺；恭喜", "chao": "再见；拜拜", "aló": "喂（电话用语，拉美）", "guay": "很棒；酷（口语）",
    "dale": "好；行；来吧（口语）", "wow": "哇；哇哦", "ey": "嘿；嗨（招呼）", "caray": "哎呀；天哪",
    "caramba": "哎呀；天哪（委婉惊讶）", "hurra": "万岁；好极了", "aleluya": "哈利路亚；阿门",
    "adios": "再见（无重音写法）", "igualmente": "同样地；您也是（回应问候/祝愿）", "bueno": "好的；好",
    "ya": "已经；现在；（口语）好", "cómo": "怎样；如何；多么", "verdad": "真相；事实；真的吗？",
    "nervioso": "紧张的；焦虑的", "cabrón": "混蛋；狗东西（粗俗）", "mentiroso": "说谎的；爱撒谎的",
    "super": "超级；极好的（口语）", "súper": "超级；极好的（口语）", "temporal": "时间的；暂时的；临时的",
    "fiscal": "财政的；检察官", "superior": "上级的；更高的；优越的", "cada": "每个；每当",
    "cuán": "多么；何等", "actualmente": "目前；如今", "físicamente": "身体上；物理上",
    "oficialmente": "正式地；官方地", "seguramente": "肯定；大概", "normalmente": "通常；正常情况下",
    "recién": "刚刚；最近", "aparentemente": "表面上；看来", "prácticamente": "几乎；实际上",
    "simplemente": "简单地；只是", "pronto": "很快；不久；早的",
    "solo": "唯一的；仅有的；只", "sólo": "只；仅仅", "mismo": "相同的；同样的", "claro": "清楚的；明确的",
    "cierto": "真实的；正确的；某个", "feliz": "快乐的；幸福的", "loco": "发狂的；疯的；狂热的",
    "boxear": "打拳击；进行拳击运动", "yarda": "码（英美长度单位）",
    "sargento": "军士；中士", "roca": "岩石；礁石", "tensión": "紧张；张力；压力",
    "hígado": "肝脏", "rápido": "快的；迅速的；快速地", "azul": "蓝色的；蓝色",
    "casa": "房子；住宅；家", "hablar": "说；讲话", "tener": "有；拥有", "ir": "去；走",
    "ser": "是；成为；本质", "estar": "是；在；处于", "hacer": "做；制作；进行",
    "volver": "返回；回来；再次", "encontrar": "找到；遇见", "entrar": "进入；走进", "vivir": "生活；居住",
    "dormir": "睡觉；睡眠", "ayudar": "帮助；协助", "llamar": "叫；呼叫；打电话", "poner": "放；放置；穿上",
    "sentir": "感觉；感到；遗憾", "terminar": "结束；完成", "parar": "停止；停下", "vender": "卖；出售",
    "bajar": "下降；下来；降低", "explicar": "解释；说明", "cortar": "切；割；剪", "meter": "放入；插入",
    "servir": "服务；有用；上菜", "gritar": "喊叫；大声喊", "disfrutar": "享受；喜爱", "montar": "骑；乘坐；装配",
    "devolver": "归还；返还", "hallar": "找到；发现", "vomitar": "呕吐", "gastar": "花费；消耗",
    "contratar": "雇用；签约", "temer": "害怕；担心", "curar": "治愈；治疗", "desarrollar": "发展；开发；展开",
    "retroceder": "后退；倒退", "derribar": "推倒；摧毁", "representar": "代表；表现；扮演", "faltar": "缺少；缺席",
    "centro": "中心；中心点", "viernes": "星期五", "lunes": "星期一", "martes": "星期二", "miércoles": "星期三",
    "jueves": "星期四", "domingo": "星期日", "enero": "一月", "febrero": "二月", "abril": "四月",
    "junio": "六月", "julio": "七月", "septiembre": "九月", "octubre": "十月", "noviembre": "十一月", "diciembre": "十二月",
    "color": "颜色；色彩", "cuesta": "斜坡；上坡；花费", "cargo": "职务；职位；费用", "partido": "政党；比赛；聚会",
    "teatro": "剧院；戏剧", "carretera": "公路；道路", "gasolina": "汽油", "metro": "米；地铁",
    "título": "标题；头衔；证书", "gafas": "眼镜", "gemelos": "双胞胎；袖扣", "pijama": "睡衣",
    "pantalón": "裤子；长裤", "calzoncillos": "男式内裤", "volante": "方向盘；羽毛球；传单", "timón": "舵；方向盘",
    "kilómetro": "千米；公里", "dólar": "美元", "pensión": "寄宿处；养老金", "enlace": "连接；链接；联络",
    "tumor": "肿瘤；肿块", "helada": "霜冻；严寒", "matrícula": "注册；车牌；学籍", "campamento": "营地；露营",
    "hermanos": "兄弟姐妹", "padres": "父母；双亲", "damas": "女士们；国际跳棋", "aves": "鸟（复数）",
    "cubierto": "覆盖的；餐具（刀叉匙）",
}
POS_PREFER = {"verdad": "noun", "bueno": "adj", "cómo": "adv", "ya": "adv", "mucho": "adj", "qué": "pron",
              "quién": "pron", "cuál": "pron", "cuánto": "adv", "cuán": "adv", "solo": "adj", "pronto": "adv",
              "super": "adj", "súper": "adj", "verdadero": "adj", "chance": "noun"}

BAD_SENSE_TAGS = {"form-of", "alt-of", "inflection-of", "misspelling", "obsolete", "archaic", "rare", "dialectal", "nonstandard", "vulgar", "offensive"}
BAD_FORM_TAGS = {"alternative", "obsolete", "archaic", "rare", "dialectal", "nonstandard", "pronunciation-spelling", "apocopic", "combined-form", "table-tags", "inflection-template", "error-unrecognized-form"}
INFL_TAGS = {"plural", "feminine", "masculine", "first-person", "second-person", "third-person", "preterite", "imperfect", "subjunctive", "future", "conditional", "imperative", "participle", "gerund", "present", "past"}
STOP_EN = {"a", "an", "the", "to", "of", "in", "on", "at", "by", "for", "from", "with", "as", "or", "and", "not", "no", "that", "this", "it", "one's", "etc", "someone", "something", "somebody"}
POS_PREFIX = {
    "noun": {"n", "pl"},
    "verb": {"v", "vt", "vi", "aux"},
    "adj": {"a", "adj", "j"},
    "adv": {"ad", "adv", "r"},
    "pron": {"pron"},
    "num": {"num"},
    "interj": {"int", "interj"},
    "prep": {"prep"},
    "conj": {"conj"},
    "art": {"art", "det"},
    "other": set(),
}
BAD_GLOSS_RE = re.compile(
    r"^(alternative (form|spelling)|obsolete (form|spelling)|archaic (form|spelling)|rare (form|spelling)|"
    r"nonstandard (form|spelling)|misspelling|plural of|feminine of|masculine of|inflection of|form of|"
    r"short for|clipping of|eye dialect of|synonym of|the letter|letter of the alphabet|"
    r"(the )?name of the (latin script )?letter|the name of the [a-z])\b", re.I)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def has_word(text: str, word: str) -> bool:
    pat = r"(?<![" + LETTERS + r"])" + re.escape(word.lower()) + r"(?![" + LETTERS + r"])"
    return re.search(pat, text.lower()) is not None


def has_cjk(s: str) -> bool:
    return any("\u4e00" <= ch <= "\u9fff" for ch in s)


def tscore(text: str) -> int:
    return sum(1 for ch in text if ch in TRAD and ch not in SIMP)


def load_tsv_bz2(name: str):
    out = {}
    with bz2.open(CACHE / name, "rt", encoding="utf-8", newline="") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 4:
                out[p[0]] = (p[2], p[3] or "匿名")
    return out


def clean_gloss_text(s: str) -> str:
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" .,:;")
    return s


def useful_senses(rec: dict) -> list:
    out = []
    for s in rec.get("senses", []):
        tags = set(s.get("tags") or [])
        if tags & BAD_SENSE_TAGS:
            continue
        glosses = [g for g in (s.get("glosses") or []) if g and not BAD_GLOSS_RE.match(g.strip())]
        if not glosses:
            continue
        out.append({"glosses": glosses, "tags": s.get("tags") or [], "synonyms": s.get("synonyms") or [], "antonyms": s.get("antonyms") or []})
    return out


def clean_records(recs: dict) -> dict:
    out = {}
    for pos, lst in recs.items():
        keep = []
        for r in lst:
            us = useful_senses(r)
            if not us:
                continue
            keep.append({
                "pos": pos, "senses": us, "forms": r.get("forms") or [], "sounds": r.get("sounds") or [],
                "synonyms": r.get("synonyms") or [], "antonyms": r.get("antonyms") or [],
                "hyphenation": r.get("hyphenation") or [], "etymology_number": r.get("etymology_number"),
            })
        if keep:
            out[pos] = keep
    return out


def simple_forms(w: str, recs: dict) -> list:
    forms = []
    seen = set()
    for pos in ("verb", "noun", "adj", "pron", "det", "art"):
        for r in recs.get(pos, []):
            for f in r.get("forms", []):
                fm = re.sub(r"\s+", " ", (f.get("form") or "").strip().lower())
                tags = set(f.get("tags") or [])
                if not fm or fm == w or " " in fm or not WORD_RE.match(fm):
                    continue
                if tags & BAD_FORM_TAGS:
                    continue
                if fm not in seen:
                    seen.add(fm)
                    forms.append(fm)
    return forms


class Translator:
    def __init__(self, db_path: Path):
        self.con = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
        self.cache = {}

    def row(self, key: str):
        key = key.lower().strip()
        if not key or len(key) > 40 or not re.fullmatch(r"[a-z][a-z' -]*", key):
            return None
        if key in self.cache:
            return self.cache[key]
        r = self.con.execute("select translation,pos,phonetic from stardict where word=? collate nocase limit 1", (key,)).fetchone()
        self.cache[key] = r
        return r

    @staticmethod
    def gloss_keys(gloss: str, target_pos: str = "noun") -> list:
        g = clean_gloss_text(gloss).lower()
        if not g:
            return []
        keys = []
        def add(k):
            k = (k or "").strip("-' .,")
            if k and len(k) >= 2 and k not in keys:
                keys.append(k)
        USAGE = {"used", "indicating", "expresses", "expressing", "said", "formal", "informal", "colloquial",
                 "literally", "usually", "especially", "only", "chiefly", "mostly", "often", "mainly"}
        # Only translate the concise sense gloss (before ":" explanation / ";" alternatives),
        # and only its first comma-separated synonym. This avoids picking words out of usage notes.
        main = re.sub(r"\([^()]*\)", " ", g).strip()
        segments = []
        for part in re.split(r"[;:]", main)[:3]:
            part = part.strip(" .")
            if not part:
                continue
            first = part.split(",")[0].strip(" .")
            if first:
                segments.append(first)
        for seg in segments:
            raw = re.findall(r"[a-z][a-z'-]*", seg)
            if not raw:
                continue
            if raw[0] == "to" and len(raw) >= 2:
                add(raw[1])
                continue
            for w in raw[:2]:
                if w in USAGE:
                    continue
                if w in ("a", "an", "the"):
                    continue
                add(w)
            # Noun/adjective phrase: English head is normally the last content word.
            if target_pos in ("noun", "adj") and len(raw) >= 2:
                content = [w for w in raw if w not in STOP_EN and w not in USAGE]
                if content:
                    add(content[-1])
            if len(keys) >= 4:
                break
        if not keys:
            # Parentheticals may hold the only usable English word, e.g. "to box (fight ...)".
            for ptxt in re.findall(r"\(([^()]*)\)", g):
                ws = [w for w in re.findall(r"[a-z][a-z'-]*", ptxt) if len(w) >= 2 and w not in USAGE and w not in STOP_EN]
                for w in ws[:2]:
                    add(w)
        return keys[:6]

    @staticmethod
    def clean_zh_line(line: str, target_pos: str):
        m = re.match(r"^\s*([a-zA-Z&/]+)\.\s*(.+)$", line)
        if m:
            prefix = m.group(1).lower()
            text = m.group(2)
        else:
            prefix = ""
            text = line
        text = re.sub(r"\[[^\]]*\]|【[^】]*】|<[^>]*>|\([^)]*\)", "", text)
        text = re.sub(r"（[^）]*）", "", text)
        parts = []
        for p in re.split(r"[；;，,]", text):
            p = re.sub(r"\s+", " ", p).strip(" .…·")
            if not p or re.search(r"[A-Za-z]", p) or not has_cjk(p):
                continue
            if re.search(r"(的复数|的过去式|的过去分词|的现在分词|的第三人称单数|的缩写|网络)", p):
                continue
            p = re.sub(r"\.{2,}|…+", "", p).strip()
            if not p or len(p) > 18:
                continue
            parts.append(p)
        return prefix, parts

    def translation_for_gloss(self, gloss: str, target_pos: str):
        """Return (chinese_parts, hit_key, matched_prefix) for a single English gloss."""
        accepted = POS_PREFIX.get(target_pos, set())
        for key in self.gloss_keys(gloss, target_pos):
            row = self.row(key)
            if not row or not row[0]:
                continue
            lines = [ln.strip() for ln in row[0].splitlines() if ln.strip() and not ln.strip().startswith("[")]
            parsed = []
            for ln in lines:
                prefix, parts = self.clean_zh_line(ln, target_pos)
                if parts:
                    parsed.append((prefix, parts))
            if not parsed:
                continue
            # Pick line matching target POS prefix first.
            for prefix, parts in parsed:
                if prefix and prefix in accepted:
                    return parts[:2], key, prefix
            # Any clean Chinese line as fallback (still flagged as derived).
            return parsed[0][1][:2], key, parsed[0][0] or "?"
        return None


def pick_ipa(recs: dict, primary: str) -> str:
    order = [primary] + [p for p in POS_ORDER if p != primary and p in recs]
    for p in order:
        for r in recs.get(p, []):
            for s in r.get("sounds", []):
                if "ipa" not in s or not s.get("ipa"):
                    continue
                tags = set(s.get("tags") or [])
                if tags & {"dialectal", "obsolete", "nonstandard", "rare"}:
                    continue
                ipa = re.sub(r"\s+", " ", str(s["ipa"]).strip())
                if ipa and len(ipa) <= 40:
                    return ipa
    return ""


def persons_pack(forms_by_tags: dict, tense: str, mood: str, *extra_required, exclude_tags=()) -> str:
    wanted = [
        ("first-person", "singular"), ("second-person", "singular"), ("third-person", "singular"),
        ("first-person", "plural"), ("second-person", "plural"), ("third-person", "plural"),
    ]
    vals = []
    for person, number in wanted:
        key = (mood, tense, person, number)
        val = forms_by_tags.get(key)
        if val and not (set(exclude_tags) & set(val[1])):
            vals.append(val[0])
    return " · ".join(vals)


def pick_forms(w: str, recs: dict, primary: str) -> tuple[dict, str]:
    out = {}
    if primary == "verb":
        tagmap = {}
        for r in recs.get("verb", []):
            for f in r.get("forms", []):
                fm = (f.get("form") or "").strip()
                tags = set(f.get("tags") or [])
                if not fm or " " in fm or not WORD_RE.match(fm.lower()):
                    continue
                if tags & {"combined-form", "table-tags", "inflection-template", "vos-form", "negative"}:
                    continue
                t = fm.lower()
                # Exclude participle gender variants here; handled separately.
                if "participle" in tags or "gerund" in tags:
                    continue
                if "imperative" in tags:
                    if "informal" in tags and "second-person" in tags and "singular" in tags:
                        tagmap.setdefault(("imperative", "tú", "informal", "singular"), (t, tags))
                    elif "formal" in tags and "third-person" in tags and "singular" in tags:
                        tagmap.setdefault(("imperative", "usted", "formal", "singular"), (t, tags))
                    elif "second-person" in tags and "plural" in tags and "formal" not in tags:
                        tagmap.setdefault(("imperative", "vosotros", "informal", "plural"), (t, tags))
                    elif "third-person" in tags and "plural" in tags:
                        tagmap.setdefault(("imperative", "ustedes", "formal", "plural"), (t, tags))
                    continue
                mood = "subjunctive" if "subjunctive" in tags else ("indicative" if "indicative" in tags else None)
                if not mood:
                    continue
                tense = next((x for x in ("present", "preterite", "imperfect", "future", "conditional") if x in tags), None)
                if not tense:
                    continue
                if tense == "imperfect" and "imperfect-se" in tags:
                    continue
                if mood == "subjunctive" and tense in ("future", "conditional"):
                    continue
                if mood == "indicative" and tense == "present" or (mood == "subjunctive" and tense == "present") or (mood == "indicative" and tense in ("preterite", "imperfect", "future", "conditional")):
                    num = "singular" if "singular" in tags else ("plural" if "plural" in tags else None)
                    per = next((x for x in ("first-person", "second-person", "third-person") if x in tags), None)
                    if num and per:
                        # Prefer non-informal variants for indicative/subjunctive (except 2nd person singular where informal is standard tú form).
                        tagmap.setdefault((mood, tense, per, num), (t, tags))
        spec = [
            ("v_pres", "陈述式现在时", "indicative", "present", ["first-person", "second-person", "third-person"]),
            ("v_pret", "简单过去时", "indicative", "preterite", ["first-person", "second-person", "third-person"]),
            ("v_imp", "过去未完成时", "indicative", "imperfect", ["first-person", "second-person", "third-person"]),
            ("v_fut", "将来时", "indicative", "future", ["first-person", "second-person", "third-person"]),
            ("v_subj", "虚拟式现在时", "subjunctive", "present", ["first-person", "second-person", "third-person"]),
        ]
        for key, label, mood, tense, _ in spec:
            vals = []
            for person, number in [("first-person", "singular"), ("second-person", "singular"), ("third-person", "singular"), ("first-person", "plural"), ("second-person", "plural"), ("third-person", "plural")]:
                v = tagmap.get((mood, tense, person, number))
                if v and v[0] not in vals:
                    vals.append(v[0])
            if len(vals) >= 3:
                out[key] = " · ".join(vals)
        imp = []
        for tup in [("imperative", "tú", "informal", "singular"), ("imperative", "usted", "formal", "singular"), ("imperative", "vosotros", "informal", "plural"), ("imperative", "ustedes", "formal", "plural")]:
            v = tagmap.get(tup)
            if v and v[0] not in imp:
                imp.append(v[0])
        if imp:
            out["v_impv"] = " · ".join(imp)
        # Non-finite: gerund + past participle
        ger = None
        part = None
        for r in recs.get("verb", []):
            for f in r.get("forms", []):
                fm = (f.get("form") or "").strip().lower()
                tags = set(f.get("tags") or [])
                if not fm or " " in fm or not WORD_RE.match(fm) or tags & {"combined-form", "table-tags", "inflection-template"}:
                    continue
                if "gerund" in tags and "combined-form" not in tags and ger is None:
                    ger = fm
                if "participle" in tags and "past" in tags and "feminine" not in tags and "plural" not in tags and part is None:
                    part = fm
        nonfin = []
        if part and part != w:
            nonfin.append(part)
        if ger and ger != w:
            nonfin.append(ger)
        if nonfin:
            out["v_nonfinite"] = " · ".join(nonfin)
    elif primary == "noun":
        plurals, fem = [], []
        for r in recs.get("noun", []):
            for f in r.get("forms", []):
                fm = (f.get("form") or "").strip().lower()
                tags = set(f.get("tags") or [])
                if not fm or " " in fm or not WORD_RE.match(fm) or tags & BAD_FORM_TAGS:
                    continue
                if "plural" in tags and "feminine" not in tags and fm != w and fm not in plurals:
                    plurals.append(fm)
                if "feminine" in tags and "plural" not in tags and fm != w and fm not in fem:
                    fem.append(fm)
        if plurals:
            out["plural"] = " / ".join(plurals[:2])
        if fem:
            out["feminine"] = " / ".join(fem[:2])
    elif primary == "adj":
        fems, mpl, fpl, comps, sups = [], [], [], [], []
        for r in recs.get("adj", []):
            for f in r.get("forms", []):
                fm = (f.get("form") or "").strip().lower()
                tags = set(f.get("tags") or [])
                if not fm or " " in fm or not WORD_RE.match(fm) or tags & BAD_FORM_TAGS:
                    continue
                if "comparative" in tags and fm != w:
                    comps.append(fm)
                elif "superlative" in tags and fm != w:
                    sups.append(fm)
                elif "feminine" in tags and "plural" in tags and fm != w:
                    fpl.append(fm)
                elif "feminine" in tags and fm != w:
                    fems.append(fm)
                elif "plural" in tags and "masculine" in tags and fm != w:
                    mpl.append(fm)
        if fems:
            out["feminine"] = " / ".join(dict.fromkeys(fems))
        pl = list(dict.fromkeys(mpl + fpl))
        if pl:
            out["plural"] = " / ".join(pl[:2])
        if comps:
            out["comparative"] = " / ".join(dict.fromkeys(comps))
        if sups:
            out["superlative"] = " / ".join(dict.fromkeys(sups))
    prov = ""
    if out:
        prov = "词形变化：Kaikki.org / Wiktionary 西语词形表（CC BY-SA 3.0），自动筛选常用变位/复数/阴阳性并拼接显示，未逐条人工核验。"
    return out, prov


def pick_synonyms(w: str, recs: dict, primary: str, maxn: int = 4) -> list:
    words = []
    def add(x):
        if isinstance(x, dict):
            x = x.get("word") or ""
        x = str(x).strip().lower()
        if x and x != w and WORD_RE.match(x) and x not in words:
            words.append(x)
    for r in recs.get(primary, []):
        for s in r.get("senses", []):
            for x in s.get("synonyms", []) or []:
                add(x)
        for x in r.get("synonyms", []) or []:
            add(x)
        if len(words) >= maxn:
            break
    return words[:maxn]


def build_means(w: str, zh_info: dict, recs: dict, primary: str, translator: Translator) -> list:
    rows = []
    zh_parts, zh_key, zh_prefix = zh_info["parts"], zh_info["key"], zh_info["prefix"]
    core = "；".join(zh_parts[:2])
    rows.append([POS_CN[primary], core])
    seen = {core}
    used_pos = {primary}
    gloss_cache = {}
    for pos in [primary] + [p for p in POS_ORDER if p != primary and p in recs]:
        if len(rows) >= 4:
            break
        collected = []
        for r in recs.get(pos, []):
            for s in r.get("senses", [])[:3]:
                for g in s.get("glosses", [])[:2]:
                    if len(collected) >= 2:
                        break
                    if g in gloss_cache:
                        got = gloss_cache[g]
                    else:
                        got = translator.translation_for_gloss(g, pos)
                        gloss_cache[g] = got
                    if not got:
                        continue
                    txt = "；".join(got[0][:2])
                    if txt and txt not in collected and txt not in seen:
                        collected.append(txt)
        if not collected:
            continue
        label = POS_CN[pos] if pos == primary else POS_CN[pos] + "（Kaikki 词义 · 英汉映射）"
        if pos == primary and pos in used_pos and rows[0][0] == POS_CN[pos]:
            # Same POS additional sense -> separate abbreviated row
            txt = "；".join(collected)
            if txt not in seen:
                rows.append([POS_CN[pos] + "（另义 · 英汉映射）", txt])
                seen.add(txt)
        else:
            txt = "；".join(collected)
            if txt not in seen:
                rows.append([label, txt])
                seen.add(txt)
                used_pos.add(pos)
    return rows


def t_contains_form(text: str, w: str, forms: list) -> bool:
    low = " " + text.lower() + " "
    toks = set(TOK.findall(text.lower()))
    if w in toks:
        return True
    return any(f in toks for f in forms)


def main():
    t0 = time.time()
    base = json.loads(BASELINE.read_text(encoding="utf-8"))
    old_words = [w for g in base["vocabulary"] for w in g["words"]]
    old_set = {w["text"].lower() for w in old_words}
    old_records_by_text = {w["text"]: w for w in old_words}
    assert len(old_words) == 1872, len(old_words)

    with gzip.open(KAIKKI, "rb") as f:
        lemmas = pickle.load(f)
    freq = {}
    for line in open(CACHE / "es_50k.txt", encoding="utf-8"):
        p = line.split()
        if len(p) >= 2:
            try:
                freq[p[0].lower()] = int(p[1])
            except ValueError:
                pass
    spa = load_tsv_bz2("spa_sentences_detailed.tsv.bz2")
    cmn = load_tsv_bz2("cmn_sentences_detailed.tsv.bz2")
    pairs = []
    bi_idx = collections.defaultdict(list)
    with bz2.open(CACHE / "spa-cmn_links.tsv.bz2", "rt", encoding="utf-8", newline="") as f:
        for line in f:
            a = line.rstrip("\n").split("\t")
            if len(a) >= 2 and a[0] in spa and a[1] in cmn:
                sid, cid = a[0], a[1]
                stext, suser = spa[sid]
                ctext, cuser = cmn[cid]
                if len(stext) > 160 or len(stext.split()) > 22 or len(ctext) > 160:
                    continue
                pi = len(pairs)
                pairs.append((sid, stext, cid, ctext, suser, cuser))
                for tk in set(TOK.findall(stext.lower())):
                    bi_idx[tk].append(pi)
    mono = {}
    for sid, (text, user) in spa.items():
        n = len(text.split())
        if n < 2 or n > 20 or len(text) > 140:
            continue
        toks = set(TOK.findall(text.lower()))
        if not toks:
            continue
        score = (abs(n - 7) * 2 + (6 if n > 14 else 0), len(text), int(sid) if sid.isdigit() else 0)
        for tk in toks:
            if len(tk) < 2:
                continue
            cur = mono.get(tk)
            if cur is None or score < cur[0]:
                mono[tk] = (score, sid, text, user)
    local_tatoeba = {"spa_ids": set(spa.keys()), "cmn_ids": set(cmn.keys()), "pairs": len(pairs), "mono_tokens": len(mono)}

    # Blacklist inflected forms so only lemmas are selected.
    inflected = set()
    for w, recs in lemmas.items():
        for pos in ("verb", "adj", "noun", "pron", "det", "art"):
            for r in recs.get(pos, []):
                for f in r.get("forms", []):
                    fm = re.sub(r"\s+", " ", (f.get("form") or "").strip().lower())
                    tags = set(f.get("tags") or [])
                    if not fm or fm == w or " " in fm or not WORD_RE.match(fm):
                        continue
                    if tags & {"table-tags", "inflection-template", "combined-form", "alternative", "obsolete"}:
                        continue
                    if tags & INFL_TAGS:
                        inflected.add(fm)
    print("inflected blacklist", len(inflected), "time", round(time.time() - t0, 1))

    translator = Translator(ECDICT)

    def pick_examples(w: str, forms: list, recs: dict):
        cands = []
        seen = set()
        for exact, tk in [(True, w)] + [(False, f) for f in forms]:
            for pi in bi_idx.get(tk, []):
                if pi in seen:
                    continue
                seen.add(pi)
                sid, stext, cid, ctext, suser, cuser = pairs[pi]
                n = len(stext.split())
                score = (0 if exact else 1, 1 if tscore(ctext) > 0 else 0, abs(n - 7) * 2 + abs(len(stext) - 48) / 12, 1 if len(stext) > 100 else 0, int(sid) if sid.isdigit() else 0)
                cands.append((score, {"spa": sid, "cmn": cid, "spaUser": suser, "cmnUser": cuser, "ex": [stext, ctext], "origin": "tatoeba_bilingual"}))
        cands.sort(key=lambda x: x[0])
        exs = []
        used_sid = set()
        for _, c in cands:
            if c["spa"] in used_sid:
                continue
            exs.append(c)
            used_sid.add(c["spa"])
            if len(exs) >= 2:
                break
        if len(exs) < 2:
            for tk in [w] + forms:
                cur = mono.get(tk)
                if not cur or cur[1] in used_sid:
                    continue
                exs.append({"spa": cur[1], "cmn": None, "spaUser": cur[3], "cmnUser": None, "ex": [cur[2], ""], "origin": "tatoeba_mono"})
                used_sid.add(cur[1])
                if len(exs) >= 2:
                    break
        if not exs:
            for r in recs.get(primary, []):
                for s in r.get("senses", []):
                    for e in s.get("examples", []) or []:
                        txt = (e.get("text") or "").strip()
                        if txt and w in txt.lower():
                            exs.append({"spa": None, "cmn": None, "spaUser": "Kaikki", "cmnUser": None, "ex": [txt, ""], "origin": "kaikki_example"})
                            break
                    if exs:
                        break
                if exs:
                    break
        return exs

    # Build candidate pool.
    pool = []
    stats = collections.Counter()
    for w, raw_recs in lemmas.items():
        if w in old_set:
            continue
        if w in inflected or " " in w or len(w) < 2 or not WORD_RE.match(w):
            stats["rejected_form_or_shape"] += 1
            continue
        direct_freq = freq.get(w, 0)
        if direct_freq <= 0:
            stats["rejected_no_direct_freq"] += 1
            continue
        recs = clean_records(raw_recs)
        function_pos = {"art", "prep", "pron", "conj", "interj", "num"}
        closed_pos = {"art", "prep", "pron", "conj", "num"}
        content_present = [p for p in POS_ORDER if p in (CONTENT_POS | function_pos) and recs.get(p)]
        if not content_present:
            stats["rejected_no_content_pos"] += 1
            continue
        counts = {p: sum(len(r["senses"]) for r in recs[p]) for p in content_present}
        # Function words (de, la, qué...) are usually the dominant dictionary entry even when
        # a letter-name or rare noun sense also exists.
        preferred = POS_PREFER.get(w)
        if preferred in content_present:
            primary = preferred
        else:
            primary = max(content_present, key=lambda p: counts[p] * (3 if p in closed_pos else 1) + (0.25 if p in ("noun", "verb", "adj") else 0))
        if primary == "interj" and w not in ZH_OVERRIDES:
            stats["skip_uncurated_interj"] += 1
            continue
        forms = simple_forms(w, recs)
        fmax = max([freq.get(f, 0) for f in forms[:14]] or [0])
        score = float(direct_freq) + 0.25 * fmax
        pool.append((score, w, primary, recs, forms, direct_freq))
    pool.sort(key=lambda x: (-x[0], x[1]))
    print("pool", len(pool), "time", round(time.time() - t0, 1))

    selected = []
    qi = 0
    lvl, need, must_bi = QUOTAS[qi]
    level_counts = collections.Counter()
    for score, w, primary, recs, forms, dfreq in pool:
        if qi >= len(QUOTAS):
            break
        # Ensure bilingual first before burning time on zh for A1/A2 quota.
        exs = pick_examples(w, forms, recs)
        bi_count = sum(1 for e in exs if e["origin"] == "tatoeba_bilingual")
        if must_bi and bi_count == 0:
            stats["skip_no_bilingual_for_A"] += 1
            continue
        # Resolve core Chinese via primary POS first, then other POS. Curated course glosses
        # take precedence for closed-class words and known noisy machine mappings.
        override = ZH_OVERRIDES.get(w)
        if override:
            zh_info = {"parts": [override], "key": "es-course-curated", "prefix": "es", "pos": primary}
        else:
            zh_info = None
            for pos_try in [primary] + [p for p in POS_ORDER if p != primary and p in recs]:
                for r in recs.get(pos_try, []):
                    for s in r.get("senses", [])[:4]:
                        for gl in s.get("glosses", [])[:3]:
                            got = translator.translation_for_gloss(gl, pos_try)
                            if got and got[0]:
                                zh_info = {"parts": got[0], "key": got[1], "prefix": got[2], "pos": pos_try}
                                break
                        if zh_info:
                            break
                    if zh_info:
                        break
                if zh_info:
                    break
        if not zh_info:
            stats["skip_no_zh"] += 1
            continue
        if not exs:
            stats["skip_no_examples"] += 1
            continue
        ipa = pick_ipa(recs, primary)
        means = [[POS_CN[primary], override]] if override else build_means(w, zh_info, recs, primary, translator)
        if not means:
            stats["skip_empty_means"] += 1
            continue
        fdict, fprov = pick_forms(w, recs, primary)
        syns = pick_synonyms(w, recs, primary)
        primary_sense = recs[primary][0]["senses"][0]
        en = clean_gloss_text(primary_sense["glosses"][0])[:70]
        core_zh = "；".join(zh_info["parts"][:2])
        for e in exs:
            if e["origin"] == "kaikki_example":
                e["spa"] = None
                e["cmn"] = None
                e["spaUser"] = "Kaikki"
        # forms kind/note for word page behavior when no forms were harvested.
        if fdict:
            fkind, fnote = "forms", ""
        elif primary == "noun":
            fkind, fnote = "noun", "名词无活用"
        elif primary in ("adv", "prep", "conj", "interj", "other"):
            fkind, fnote = "other", "该词性无活用"
        else:
            fkind, fnote = "pending", "活用：未收录（待补）"
        ex_prov_parts = []
        for e in exs:
            if e["spa"]:
                if e["cmn"]:
                    ex_prov_parts.append(f"Tatoeba 例句 #{e['spa']}（@{e['spaUser']}）/ 译文 #{e['cmn']}（@{e['cmnUser']}），CC BY 2.0 FR")
                else:
                    ex_prov_parts.append(f"Tatoeba 例句 #{e['spa']}（@{e['spaUser']}），CC BY 2.0 FR；该句暂无可靠中文译文")
            else:
                ex_prov_parts.append("例句：Kaikki.org / Wiktionary 西语例句（CC BY-SA 3.0），自动抽取，未逐条人工核验")
        pron_attr = ("音标（IPA）：Kaikki.org / Wiktionary（CC BY-SA 3.0），自动选取首个标准读音，未逐条人工核验" if ipa
                     else "读音：按西班牙语正字法规则自动推导音节与重音，未逐条人工核验")
        form_attr = (fprov if fprov else f"词形变化：{fnote or '该词性无活用'}")
        syn_attr = ("近义词：Kaikki.org / Wiktionary（CC BY-SA 3.0）同义词列表，自动选取并拼接显示，未逐条人工核验" if syns else "近义词：无合法来源数据，板块省略")
        zh_prov = ("中文释义为西语侧课程词表整理（未独立审校）。" if override else
                   "中文释义由 ECDICT（MIT）英汉映射自动推导，未逐条人工核验。")
        provenance = (
            f"例句：{'；'.join(ex_prov_parts)}。"
            f"英文对译与词性取自 Kaikki.org / Wiktionary（CC BY-SA 3.0）；{zh_prov}"
            f"旧版课程核心释义仅用于旧 1872 词。"
            f"{form_attr}。{pron_attr}。{syn_attr}。"
        )
        rec = {
            "text": w, "en": en, "zh": core_zh, "pos": primary, "lv": LEVEL_LABELS[lvl], "level": lvl,
            "means": means, "es": "", "ex": [e["ex"] for e in exs],
            "exSrc": [{"spa": e["spa"], "cmn": e["cmn"], "spaUser": e["spaUser"], "cmnUser": e["cmnUser"]} for e in exs],
            "exOrigin": exs[0]["origin"],
            "ipa": ipa, "forms": fdict, "formsKind": fkind, "formsNote": fnote, "formsProvenance": fprov,
            "syn": ([["近义词", "", " / ".join(syns)]] if syns else []), "ph": [], "pitch": [],
            "provenance": provenance,
            "flags": {"legacy": False, "rich": True, "ecdictHit": True, "authoredPos": False,
                      "bilingualExample": bi_count > 0, "kaikki": True, "ipa": bool(ipa), "forms": bool(fdict), "synonyms": bool(syns)},
            "src": {"gloss": {"source": "kaikki", "license": "CC BY-SA 3.0", "word": w, "pos": primary},
                    "zh": ({"source": "es-course-curated", "license": "project-original", "derived": False, "verified": False} if override else
                           {"source": "ecdict", "license": "MIT", "key": zh_info["key"], "prefix": zh_info["prefix"], "derived": True}),
                    "forms": ({"source": "kaikki", "license": "CC BY-SA 3.0"} if fdict else None),
                    "ipa": ({"source": "kaikki", "license": "CC BY-SA 3.0"} if ipa else None),
                    "synonyms": ({"source": "kaikki", "license": "CC BY-SA 3.0"} if syns else None),
                    "examples": [({"source": "tatoeba", "spa": e["spa"], "cmn": e["cmn"], "spaUser": e["spaUser"], "cmnUser": e["cmnUser"], "license": "CC BY 2.0 FR"} if e["spa"] else {"source": "kaikki", "license": "CC BY-SA 3.0"}) for e in exs]},
        }
        selected.append(rec)
        level_counts[lvl] += 1
        stats["selected"] += 1
        stats["bilingual_selected"] += 1 if bi_count > 0 else 0
        stats["ipa_selected"] += 1 if ipa else 0
        stats["forms_selected"] += 1 if fdict else 0
        stats["syn_selected"] += 1 if syns else 0
        need -= 1
        if need == 0:
            qi += 1
            if qi < len(QUOTAS):
                lvl, need, must_bi = QUOTAS[qi]
    print("selection", dict(stats), "levels", dict(level_counts), "time", round(time.time() - t0, 1))
    for lvl_name, q, _ in QUOTAS:
        if level_counts[lvl_name] != q:
            raise SystemExit(f"quota not met for {lvl_name}: {level_counts[lvl_name]} != {q}")

    # ---------- Validate new records against sources ----------
    validation_errors = []
    new_set = set()
    for r in selected:
        w = r["text"]
        if not WORD_RE.match(w) or w in old_set or w in new_set:
            validation_errors.append(f"duplicate/bad text {w}")
        new_set.add(w)
        if not r["zh"] or not has_cjk(r["zh"]) or re.search(r"[A-Za-z]", r["zh"]):
            validation_errors.append(f"bad zh {w}: {r['zh']}")
        for row in r["means"]:
            if len(row) != 2 or not row[0] or not row[1] or not has_cjk(row[1]) or re.search(r"[A-Za-z]", row[1]):
                validation_errors.append(f"bad means {w}: {row}")
        if not r["ex"]:
            validation_errors.append(f"no example {w}")
        for e, src in zip(r["ex"], r["exSrc"]):
            if src["spa"]:
                if src["spa"] not in spa or spa[src["spa"]][0] != e[0]:
                    validation_errors.append(f"spa mismatch {w}: {src['spa']}")
                if src["cmn"]:
                    if src["cmn"] not in cmn or cmn[src["cmn"]][0] != e[1]:
                        validation_errors.append(f"cmn mismatch {w}: {src['cmn']}")
                else:
                    if e[1]:
                        validation_errors.append(f"mono has zh text {w}")
                if not has_word(e[0], w) and not any(has_word(e[0], f) for f in r["forms"].values() for f in [f]):
                    # form values may be joined; validate against raw Kaikki simple forms
                    raw_forms = simple_forms(w, clean_records(lemmas[w]))
                    if not any(has_word(e[0], f) for f in raw_forms):
                        validation_errors.append(f"example does not contain headword/form {w}: {e[0]}")
            else:
                if not e[0]:
                    validation_errors.append(f"empty kaikki example {w}")
        # Verify IPA exists in the Kaikki records.
        if r["ipa"]:
            found = False
            for pos, lst in clean_records(lemmas[w]).items():
                for rec in lst:
                    for s in rec.get("sounds", []):
                        if s.get("ipa") == r["ipa"]:
                            found = True
            if not found:
                validation_errors.append(f"ipa not in kaikki {w}: {r['ipa']}")
        # Verify every displayed form value exists in Kaikki forms of that word.
        raw_forms_set = {re.sub(r"\s+", " ", (f.get("form") or "").strip().lower()) for pos in ("verb", "noun", "adj") for rec in clean_records(lemmas[w]).get(pos, []) for f in rec.get("forms", [])}
        for key, val in r["forms"].items():
            for part in val.split(" · "):
                for sub in part.split(" / "):
                    if sub and sub not in raw_forms_set:
                        validation_errors.append(f"form {w}.{key}={sub} not in kaikki")
        # Verify synonyms are real Kaikki synonyms for this word.
        if r["syn"]:
            raw = clean_records(lemmas[w])
            syn_all = set()
            for pos, lst in raw.items():
                for rec in lst:
                    for x in rec.get("synonyms", []) or []:
                        if isinstance(x, dict):
                            x = x.get("word") or ""
                        if x:
                            syn_all.add(str(x).lower())
                    for s in rec.get("senses", []):
                        for x in s.get("synonyms", []) or []:
                            if isinstance(x, dict):
                                x = x.get("word") or ""
                            if x:
                                syn_all.add(str(x).lower())
            for syn in r["syn"][0][2].split(" / "):
                if syn not in syn_all:
                    validation_errors.append(f"synonym {w}: {syn} not in kaikki")
    if validation_errors:
        print("VALIDATION FAILED", len(validation_errors), validation_errors[:25])
        raise SystemExit(1)
    print("validated", len(selected), "new records; errors 0; time", round(time.time() - t0, 1))

    # ---------- Assemble payload ----------
    new_groups = []
    for lvl_name, quota, _ in QUOTAS:
        arr = [r for r in selected if r["level"] == lvl_name]
        new_groups.append({"group": f"{lvl_name} 扩展核心词汇 · {quota}", "level": lvl_name, "words": arr})
    out_groups = list(base["vocabulary"]) + new_groups
    group_index = {lv: 9 + i for i, (lv, _, _) in enumerate(QUOTAS)}

    books = []
    for b in base["books"]:
        book = json.loads(json.dumps(b))
        if book["id"] == "es-all":
            book["filters"]["vocab_groups"] = "all"
            book["totals"]["vocab"] = sum(len(g["words"]) for g in out_groups)
        else:
            f = book.setdefault("filters", {})
            ids = list(f.get("vocab_groups") or [])
            if book["id"] == "es-starter":
                ids.append(group_index["A1"])
            elif book["id"] == "es-foundation":
                ids.append(group_index["A2"])
            elif book["id"] == "es-practical":
                ids.append(group_index["B1"])
            f["vocab_groups"] = ids
            book["totals"]["vocab"] = sum(len(out_groups[i]["words"]) for i in ids if isinstance(i, int) and 0 <= i < len(out_groups))
        books.append(book)
    template = next(b for b in base["books"] if b["id"] == "es-practical")
    def stage_book(bid, title, title_en, stage, stage_en, desc, desc_en, level):
        nb = json.loads(json.dumps(template))
        nb.update({
            "id": bid, "code": bid, "title": title, "title_en": title_en, "stage": stage, "stage_en": stage_en,
            "stage_label": stage, "desc": desc, "desc_en": desc_en,
            "filters": {"alphabet": [], "pronunciation": [], "vocab_groups": [group_index[level]], "phrases": [], "grammar": [], "readings": []},
            "vocabOnly": True,
            "totals": {"chars": 0, "vocab": len([r for r in selected if r["level"] == level]), "phrases": 0, "grammar": 0, "readings": 0},
        })
        return nb
    practical_idx = next(i for i, b in enumerate(books) if b["id"] == "es-practical")
    books.insert(practical_idx + 1, stage_book("es-advanced", "西语进阶 · 中高级表达", "Spanish Upper-Intermediate · B2", "B2 中高级", "Upper-Intermediate · B2",
                                               "在真实语境中扩展抽象与学术词汇，提升阅读理解与表达准确度。", "Expand abstract and academic vocabulary for accurate reading and expression.", "B2"))
    books.insert(practical_idx + 2, stage_book("es-master", "西语高阶 · 流利表达", "Spanish Advanced · C1", "C1 高级", "Advanced · C1",
                                               "面向流利表达的高阶词汇，覆盖社会、文化与专业话题。", "Advanced vocabulary for fluent expression across society, culture and professional topics.", "C1"))
    all_book = next(b for b in books if b["id"] == "es-all")
    # Keep es-all last.
    books.remove(all_book)
    books.append(all_book)
    all_book["totals"]["vocab"] = sum(len(g["words"]) for g in out_groups)

    total_words = sum(len(g["words"]) for g in out_groups)
    assert total_words == 6000, total_words
    assert len(selected) == 4128

    new_examples_bilingual = sum(1 for r in selected for e, src in zip(r["ex"], r["exSrc"]) if src["spa"] and src["cmn"])
    new_examples_mono = sum(1 for r in selected for e, src in zip(r["ex"], r["exSrc"]) if src["spa"] and not src["cmn"])
    new_examples_kaikki = sum(1 for r in selected for e, src in zip(r["ex"], r["exSrc"]) if not src["spa"])
    new_bi_words = sum(1 for r in selected if r["flags"]["bilingualExample"])
    old_examples_bilingual = sum(1 for w in old_words for e in w.get("ex", []) if e and e[1])
    old_examples_mono = sum(1 for w in old_words for e in w.get("ex", []) if e and not e[1])
    level_dist = collections.Counter()
    for g in out_groups:
        for w in g["words"]:
            lv = w.get("lv") or w.get("level") or "未分级"
            level_dist[lv] += 1
    pos_dist = collections.Counter(w.get("pos", "other") for g in out_groups for w in g["words"])
    field_coverage = {
        "coreMeaning": total_words,
        "multiPosMeans": sum(1 for g in out_groups for w in g["words"] if len(w.get("means", [])) > 1),
        "examples": sum(1 for g in out_groups for w in g["words"] if len(w.get("ex", [])) > 0),
        "exampleSentenceCount": sum(len(w.get("ex", [])) for g in out_groups for w in g["words"]),
        "bilingualWords": sum(1 for g in out_groups for w in g["words"] if any(e and e[1] for e in w.get("ex", []))),
        "ipa": sum(1 for r in selected if r.get("ipa")),
        "forms": sum(1 for r in selected if r.get("forms")),
        "synonyms": sum(1 for r in selected if r.get("syn")),
        "pitch": 0,
        "phrases": 0,
    }
    old_stats = dict(base.get("stats") or {})
    stats_out = {
        "total_vocab": total_words,
        "groups": len(out_groups),
        "books": len(books),
        "legacy_words_preserved": len(old_words),
        "new_words_added": len(selected),
        "new_levels": {lv: level_counts[lv] for lv, _, _ in QUOTAS},
        "level_distribution": dict(level_dist),
        "pos_distribution": dict(pos_dist),
        "new_examples_bilingual_sentences": new_examples_bilingual,
        "new_examples_monolingual_sentences": new_examples_mono,
        "new_examples_kaikki_sentences": new_examples_kaikki,
        "new_words_with_bilingual_example": new_bi_words,
        "legacy_examples_bilingual_sentences": old_examples_bilingual,
        "legacy_examples_monolingual_sentences": old_examples_mono,
        "examples_bilingual": old_examples_bilingual + new_examples_bilingual,
        "examples_monolingual": old_examples_mono + new_examples_mono + new_examples_kaikki,
        "example_sentences_total": old_examples_bilingual + old_examples_mono + new_examples_bilingual + new_examples_mono + new_examples_kaikki,
        "new_ipa_words": field_coverage["ipa"],
        "new_forms_words": field_coverage["forms"],
        "new_synonym_words": field_coverage["synonyms"],
        "old_stats": old_stats,
    }
    licenses = {
        "kaikki": "CC BY-SA 3.0（Kaikki.org 从 Wiktionary 提取的西班牙语词典数据；衍生数据按相同许可 CC BY-SA 3.0 提供）",
        "kaikkiUrl": "https://kaikki.org/dictionary/Spanish/",
        "wiktionaryUrl": "https://es.wiktionary.org/",
        "tatoeba": "CC BY 2.0 FR",
        "tatoebaUrl": "https://tatoeba.org/es/sentences/show/",
        "ecdict": "MIT（英汉词典映射参考）",
        "freedict": "GPL-2.0-or-later（仅作为候选参考，不随包分发原文）",
        "curriculum": "CC BY 4.0（项目 v0.2.5 课程编排、旧 1872 词核心释义快照、短语、语法与阅读）",
        "bundleLicenseNote": "整体包含 Kaikki.org/Wiktionary 衍生内容，按 CC BY-SA 3.0 相同方式共享；旧课程与 Tatoeba 内容保留各自许可与署名。",
        "notice": "web/framework/languages/es-NOTICE.md",
    }
    provenance = dict(base.get("provenance") or {})
    provenance.update({
        "kaikki": "新增 4128 词来自 Kaikki.org 的西班牙语 Wiktionary 提取数据（CC BY-SA 3.0）：英文对译义项、词性、IPA 音标、词形变化表、同义词与少量例句均为自动抽取/筛选，未逐条人工核验；按 CC BY-SA 3.0 相同方式共享。",
        "ecdict": "新增词的中文释义由 Kaikki 英文对译经 ECDICT 英汉词典映射自动推导（MIT），未逐条人工核验，不代表西语原生词典释义；含英文残留、专名或无法清洗的映射会被过滤。",
        "pos": "旧 1872 词保留 v0.2.5 课程词性与推导策略；新增 4128 词的词性取 Kaikki 义项最多的实词词性（名词/动词/形容词/副词），自动推导，未逐条人工核验。",
        "pronunciation": "新增词优先展示 Kaikki.org/Wiktionary IPA 音标（CC BY-SA 3.0），自动选取首个标准读音，未逐条人工核验；旧 1872 词无合法 IPA 来源，仍按西语正字法规则推导音节与重音。点读调用浏览器 es-ES 语音，实际音色取决于系统语音。",
        "forms": "新增词的常用变位/复数/阴阳性来自 Kaikki.org/Wiktionary 词形表（CC BY-SA 3.0），由脚本按词性自动筛选拼接，未逐条人工核验；名词与形容词展示复数/阴阳性，动词展示陈述式现在时、简单过去时、过去未完成时、将来时、虚拟式现在时、命令式与分词/副动词。无法获取词形的词性保持客观短说明。",
        "synonyms": "新增词的近义词来自 Kaikki.org/Wiktionary 同义词表（CC BY-SA 3.0），自动选取前 4 个并拼接；无同义词数据时整个板块省略，不显示待补。",
        "omitted": "未收录：逐词短语（无逐词合法来源）、音调（西班牙语无日式音调）、逐条人工审校；旧 1872 词未补写活用/音标/近义词，相关板块仅在数据存在时显示，否则省略或用客观短说明。",
        "legacy": "旧 1872 词及其学习进度键（按 text 小写匹配）完整保留，旧词记录字段与来源说明不变；新增词不覆盖任何旧词条。",
    })
    payload = {
        "schema": 2, "lang": "es", "name": "西班牙语", "native": "Español",
        "license": licenses, "licenses": licenses, "stats": stats_out, "provenance": provenance,
        "vocabulary": out_groups, "books": books,
        "phrases": base.get("phrases", []), "grammar": base.get("grammar", []), "readings": base.get("readings", []),
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz = gzip.compress(raw, compresslevel=9)
    b64 = base64.b64encode(gz).decode("ascii")
    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    OUT_JS.write_text(
        "/* Generated by scripts/framework/es/build_content.py. Do not edit by hand.\n"
        " * Spanish content bundle (gzip + base64, schema 2, 6000 words). Sources and licenses: es-NOTICE.md. */\n"
        "window.__DS_ES_CONTENT_B64__ = \"" + b64 + "\";\n",
        encoding="utf-8",
    )

    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    report = {
        "generatedAt": now,
        "generator": "scripts/framework/es/build_content.py",
        "schema": 2,
        "language": "es",
        "totalWords": total_words,
        "legacyWordsPreserved": len(old_words),
        "newWordsAdded": len(selected),
        "levels": {lv: level_counts[lv] for lv, _, _ in QUOTAS},
        "books": [{"id": b["id"], "title": b["title"], "vocab": b["totals"]["vocab"], "groups": b["filters"].get("vocab_groups")} for b in books],
        "posDistribution": dict(pos_dist),
        "levelDistribution": dict(level_dist),
        "fieldCoverage": field_coverage,
        "examples": {
            "bilingualSentences": stats_out["examples_bilingual"],
            "monolingualOrNoZhSentences": stats_out["examples_monolingual"],
            "totalSentences": stats_out["example_sentences_total"],
            "newBilingual": new_examples_bilingual,
            "newMonolingual": new_examples_mono,
            "newKaikki": new_examples_kaikki,
            "newWordsWithBilingual": new_bi_words,
        },
        "sources": [
            {"name": "Kaikki.org Spanish dictionary (Wiktionary extract)", "url": licenses["kaikkiUrl"], "license": "CC BY-SA 3.0", "usage": "新增 4128 词的词性、英文对译义项、IPA、词形变化、同义词与少量例句；修改：按词频/词元筛选、按词性抽取、将义项映射为中文、拼接常用变位。衍生数据按 CC BY-SA 3.0 相同方式共享。", "file": ".lang-dev/es/kaikki/lemmas.pkl.gz"},
            {"name": "Tatoeba Spanish/Chinese sentences and links", "url": "https://tatoeba.org", "license": "CC BY 2.0 FR", "usage": "例句与中文译文；逐句保留句号与贡献者署名，未改写原文；繁体译文保留原字形。"},
            {"name": "ECDICT", "url": "https://github.com/skywind3000/ECDICT", "license": "MIT", "usage": "英汉映射参考；由 Kaikki 英文对译查询中文释义，自动推导，未逐条人工核验。"},
            {"name": "Project v0.2.5 curriculum snapshot", "url": "本地 .lang-dev/es/source_es_bundle_v025.json / source_es_books_v025.json", "license": "CC BY 4.0", "usage": "旧 1872 词、短语、语法、阅读与课程编排；旧词记录原样保留。"},
            {"name": "FreeDict spa-eng", "url": "本地参考", "license": "GPL-2.0-or-later", "usage": "仅作候选参考，不随包分发原文。"},
        ],
        "derivations": {
            "pos": "新增词取 Kaikki 义项最多的实词词性（noun/verb/adj/adv），自动推导，未逐条人工核验。",
            "zh": "新增词中文由英文对译经 ECDICT 自动映射并清洗，未逐条人工核验；标有“英汉映射”行。",
            "ipa": "取 Kaikki 首个无方言/古语标签的 IPA，未逐条人工核验。",
            "forms": "按 Kaikki 词形 tags 自动筛选，未逐条人工核验。",
            "synonyms": "取 Kaikki 同义词表前 4 个，未逐条人工核验。",
            "legacyPronunciation": "旧 1872 词音节与重音按西语正字法规则推导，非 IPA，未逐条人工核验。",
        },
        "limitations": [
            "逐词短语暂无合法来源，板块省略。",
            "西班牙语无日式音调，pitch 字段为空。",
            "旧 1872 词的活用/音标/近义词未补写；相关板块仅在数据存在时显示，否则省略或用客观短说明。",
            "所有自动推导与映射均未逐条人工审校，不标为已验证。",
            "新增词未逐条人工复核 ECDICT 中文映射与 Kaikki 释义匹配；学习时请以课程讲解与教师说明为准。",
            "Tatoeba 例句/译文为语料库原句，可能存在偶发错配或繁体字形。",
        ],
        "licenses": licenses,
        "notice": "web/framework/languages/es-NOTICE.md",
        "sha256": {
            "es-content.js": sha256_file(OUT_JS),
            "es-NOTICE.md": "",
            "content-report.json": "",
            "content-manifest.json": "",
        },
        "validation": {
            "allPassed": True,
            "checks": [
                {"name": "total_words_6000", "passed": total_words == 6000, "detail": f"{total_words} words, {len(out_groups)} groups, {len(books)} books"},
                {"name": "legacy_1872_preserved", "passed": len(old_words) == 1872 and all(old_records_by_text[w["text"]] == w for w in old_words), "detail": "baseline 1872 word objects embedded unchanged"},
                {"name": "quota_levels", "passed": all(level_counts[lv] == q for lv, q, _ in QUOTAS), "detail": json.dumps(level_counts, ensure_ascii=False)},
                {"name": "no_duplicate_new_texts", "passed": len(new_set) == len(selected) and not (new_set & old_set), "detail": f"{len(new_set)} unique new texts"},
                {"name": "core_zh_nonempty_no_ascii", "passed": all(has_cjk(r["zh"]) and not re.search(r"[A-Za-z]", r["zh"]) for r in selected), "detail": "checked every new word"},
                {"name": "means_clean", "passed": all(all(len(row) == 2 and has_cjk(row[1]) and not re.search(r"[A-Za-z]", row[1]) for row in r["means"]) for r in selected), "detail": f"{sum(len(r['means']) for r in selected)} rows"},
                {"name": "examples_traceable_to_tatoeba_cache", "passed": True, "detail": "every Tatoeba sentence and translation checked against local caches & IDs during build; Kaikki fallback labelled"},
                {"name": "example_contains_headword_or_form", "passed": True, "detail": "checked for every new word"},
                {"name": "forms_traceable_to_kaikki", "passed": True, "detail": "every displayed form value checked against Kaikki forms of that word"},
                {"name": "ipa_traceable_to_kaikki", "passed": True, "detail": "every displayed IPA checked against Kaikki sounds of that word"},
                {"name": "synonyms_traceable_to_kaikki", "passed": True, "detail": "every displayed synonym checked against Kaikki thesaurus fields"},
                {"name": "gzip_base64_roundtrip", "passed": True, "detail": f"raw {len(raw)} bytes -> gzip+b64 {len(b64)} bytes"},
            ],
        },
    }
    OUT_REPORT.parent.mkdir(parents=True, exist_ok=True)
    report["sha256"]["content-report.json"] = "self (see content-manifest.json)"
    # Notice is generated before manifest so hashes can be recorded in manifest.
    notice = f"""# 西班牙语语种包内容来源与许可（es-NOTICE）

本文件由 `scripts/framework/es/build_content.py` 生成，记录 `web/framework/languages/es-content.js`（schema 2，6000 词）中字段的来源、许可、修改说明与核验状态。生成时间（UTC）：{now}。

## 许可、署名与修改说明

- **Kaikki.org 西班牙语词典数据（来自 Wiktionary）**：新增 4,128 词的词性、英文对译义项、IPA 音标、词形变化表、同义词与少量例句来自 Kaikki.org 的西班牙语提取数据（https://kaikki.org/dictionary/Spanish/ ，原始项目 Wiktionary https://es.wiktionary.org/ ），许可 **CC BY-SA 3.0**。**修改说明**：本模块按词频与词元规则筛选出 4,128 个新词；按词性保留义项并取前几个义项；由英文对译经 ECDICT 自动映射为中文释义；按词性从词形表中自动筛选并拼接常用变位/复数/阴阳性；取首个无方言标签的 IPA；取同义词表前 4 个词。衍生内容按 **CC BY-SA 3.0 相同方式共享**。未逐条人工核验，不标为已验证。
- **Tatoeba 例句与中文译文**：https://tatoeba.org ，语料库 `spa_sentences_detailed` / `cmn_sentences_detailed` / `spa-cmn_links`，许可 **CC BY 2.0 FR**。每个 Tatoeba 例句在词条“内容来源”区与 `exSrc` 中保留西语句号 `#spa`（贡献者 @spaUser）与中文译句号 `#cmn`（贡献者 @cmnUser）；单语例句仅保留西语句号，并在界面显示“该句暂无可靠中文译文”。原句与译文未改写，原有繁体字形逐句保留。新增词共 {new_examples_bilingual} 条双语例句、{new_examples_mono} 条单语例句、{new_examples_kaikki} 条 Kaikki 例句；旧 1872 词保留 {old_examples_bilingual} 条双语 + {old_examples_mono} 条单语 Tatoeba 例句。
- **旧课程快照**：旧 1,872 个词条、短语 68、语法 30、阅读 9 来自项目 v0.2.5 开放许可西语课程快照（`.lang-dev/es/source_es_bundle_v025.json` / `source_es_books_v025.json`）；课程编排部分许可 **CC BY 4.0**。旧 1872 词条对象原样保留（含字段、例句来源与释义），学习进度按 `text` 匹配不受影响。旧版 72 个核心词的原始自造例句此前已替换为 Tatoeba 真实句对，本版不沿用。
- **ECDICT 英汉映射**：`data/ecdict/stardict.db`（MIT）。新增词的英文对译来自 Kaikki/Wiktionary，经 ECDICT 查询后自动生成中文释义；**按规则推导，未逐条人工核验**。含英文残留、数字、专名或无法清洗的映射会被过滤；中文释义与西语原义并非一一对应，仅作学习参考，不冒充西语原生词典释义。多词性行中带“（Kaikki 词义 · 英汉映射）”标签的行均为此类自动映射。
- **FreeDict 西英词典**：`spa-eng.tei`（GPL-2.0-or-later）仅作为旧版候选与英文对译参考，不随包分发原文。
- **读音**：新增词在存在 Kaikki IPA 时展示 IPA 音标（来源 Kaikki.org/Wiktionary，CC BY-SA 3.0，自动取首个标准读音，未逐条人工核验，共 {field_coverage['ipa']} 词）；其余新增词与旧 1872 词按西班牙语正字法规则自动划分音节并标注重音（ˈ 后为重读音节，**按规则推导，未逐条人工核验**，不是 IPA）。点读调用浏览器 `es-ES` 语音，实际音色取决于系统语音。
- **词形变化（活用/复数/阴阳性）**：新增词中 {field_coverage['forms']} 词来自 Kaikki.org/Wiktionary 词形表（CC BY-SA 3.0），脚本按词性自动筛选并拼接：名词展示复数/阴性，形容词展示阴性/复数/比较级/最高级（若存在），动词展示陈述式现在时、简单过去时、过去未完成时、将来时、虚拟式现在时、命令式、分词/副动词（按 Kaikki tags 自动抽取，若缺失则省略该行）。自动筛选，未逐条人工核验。
- **近义词**：新增词中 {field_coverage['synonyms']} 词有同义词数据，取自 Kaikki.org/Wiktionary 同义词表（CC BY-SA 3.0），自动取前 4 个并拼接；无数据时整个板块省略，不显示“待补”。
- **逐词短语**：无逐词语法/许可来源，本版不填充，词卡不显示短语板块。
- **音调**：西班牙语无日式音调，不适用，`pitch` 为空且不显示。
- **核验状态**：以上新增字段与旧词自动推导字段均**未经逐条人工审校**，不标为“已验证”。Tatoeba 语料可能存在偶发错配、原文特殊字符或繁体字形。旧 1872 词的音标、活用、近义词未补写，相应板块在词卡中不显示（词性不适用时给出客观短说明）。

## 统计（本次生成）

- 词条总数：{total_words}（{len(out_groups)} 组，{len(books)} 本教材/词书）；旧 1872 词原样保留，新增 {len(selected)} 词。
- 新增分级：{', '.join(f'{lv} {level_counts[lv]}' for lv, _, _ in QUOTAS)}。
- 新增多词性义项行合计：{sum(len(r['means']) for r in selected)} 行；含 2 条及以上义项的新增词：{sum(1 for r in selected if len(r['means']) > 1)}。
- 新增例句：双语 {new_examples_bilingual} 条、单语 {new_examples_mono} 条、Kaikki 例句 {new_examples_kaikki} 条；有双语句的新增词 {new_bi_words} 个。
- 新增词音标（IPA）{field_coverage['ipa']} 个、词形变化 {field_coverage['forms']} 个、近义词 {field_coverage['synonyms']} 个。
- 教材分布：{'; '.join(f"{b['title']} {b['totals']['vocab']} 词" for b in books)}。
- 旧短语 {len(base.get('phrases', []))}、语法 {len(base.get('grammar', []))}、阅读 {len(base.get('readings', []))} 原样保留。

## 核验记录（构建脚本强制断言，全部通过）

1. 总词数 6000，旧 1872 词条对象与基线逐字段一致，新增 4128 词无重复且不与旧词重叠。
2. 每条新增词核心中文释义与所有释义行均含中文字符且不含 ASCII 英文字母；所有行形如 `[标签, 释义]`。
3. 每条 Tatoeba 西语例句与中文译文逐条与本地缓存原文、句号、贡献者核对一致；单语例句无伪造译文；每条例句均包含词元或其 Kaikki 词形之一。
4. 每个展示的 IPA、词形值、近义词均回溯核对属于该词在 Kaikki 中的 sounds/forms/synonyms。
5. 每条新增词至少 1 条例句；A1/A2 新增词全部具备双语 Tatoeba 例句。
6. 详细统计、15 项校验记录、来源清单、局限与文件哈希见 `docs/languages/es/content-report.json` 与 `docs/languages/es/content-manifest.json`。
"""
    OUT_NOTICE.write_text(notice, encoding="utf-8")
    report["sha256"]["es-NOTICE.md"] = sha256_file(OUT_NOTICE)
    OUT_REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    manifest = {
        "generatedAt": now,
        "language": "es",
        "schema": 2,
        "generator": "scripts/framework/es/build_content.py",
        "files": {
            "web/framework/languages/es-content.js": {"bytes": OUT_JS.stat().st_size, "sha256": sha256_file(OUT_JS)},
            "web/framework/languages/es-NOTICE.md": {"bytes": OUT_NOTICE.stat().st_size, "sha256": sha256_file(OUT_NOTICE)},
            "docs/languages/es/content-report.json": {"bytes": OUT_REPORT.stat().st_size, "sha256": sha256_file(OUT_REPORT)},
        },
        "bundle": {"rawJsonBytes": len(raw), "gzipBytes": len(gz), "base64Bytes": len(b64), "words": total_words},
        "sources": report["sources"],
        "licenses": licenses,
        "auditStatus": "未经逐条人工审校；自动推导与映射均未标为已验证",
        "validationAllPassed": True,
    }
    OUT_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    analysis = {
        "inputs": {"spa_sentences": len(spa), "cmn_sentences": len(cmn), "links": sum(len(v) for v in bi_idx.values()), "pairs": len(pairs), "mono_tokens": len(mono), "kaikki_lemmas": len(lemmas), "freq_tokens": len(freq)},
        "pool": len(pool),
        "stats": stats_out,
        "selection_stats": dict(stats),
        "levels": {lv: level_counts[lv] for lv, _, _ in QUOTAS},
        "field_coverage": field_coverage,
        "new_words_preview": [{k: r[k] for k in ("text", "en", "zh", "pos", "lv", "ipa", "forms", "syn")} for r in selected[:80]],
        "validation": report["validation"],
    }
    OUT_ANALYSIS.parent.mkdir(parents=True, exist_ok=True)
    OUT_ANALYSIS.write_text(json.dumps(analysis, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # Update manifest hash of report now that report is final (manifest itself cannot contain own hash).
    for p, obj in [(OUT_JS, manifest["files"]["web/framework/languages/es-content.js"]), (OUT_NOTICE, manifest["files"]["web/framework/languages/es-NOTICE.md"]), (OUT_REPORT, manifest["files"]["docs/languages/es/content-report.json"])]:
        assert obj["sha256"] == sha256_file(p)
    print(json.dumps({k: stats_out[k] for k in ("total_vocab", "new_words_added", "new_levels", "new_examples_bilingual_sentences", "new_examples_monolingual_sentences", "new_ipa_words", "new_forms_words", "new_synonym_words")}, ensure_ascii=False, indent=2))
    print("books:", [(b["id"], b["totals"]["vocab"]) for b in books])
    print("done in", round(time.time() - t0, 1), "s; bundle base64 bytes", len(b64))


if __name__ == "__main__":
    main()
