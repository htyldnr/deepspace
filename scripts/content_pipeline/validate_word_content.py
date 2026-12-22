#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""导入前质量门：校验六语种外部单词内容（JSONL / JSON 数组）。

只读校验，不连接或写入数据库。字段契约和语种策略见
docs/prompts/word-content/README.zh-CN.md。仅依赖 Python 标准库。

通用词条扩展（2026-12）：拉丁四语种（en/fr/de/es）词头允许 1-4 个词构成的词组、
词内连字符/撇号/句点、大写专名与缩写，并可用 pos=phrase/abbr、释义标签 短语/缩写；
日/韩保持原词形口径。词条可选字段 accepted_variants（1-8 个合法变体拼写，如
colour→color），仅在例句/短语/近义词匹配与重复判定中作为词头的等价写法参与。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Iterable

LANGS = ("en", "ja", "ko", "fr", "de", "es")
LATIN_LANGS = frozenset({"en", "fr", "de", "es"})
LANG_NAMES = {"en": "英语", "ja": "日语", "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语"}

COMMON_FIELDS = ("lang", "word", "pos", "level", "book_id", "seq", "translation", "means", "examples", "phrases", "synonyms")
# 可选字段（出现时才校验，不强制存在）：
#   accepted_variants：词条可接受的等价写法列表（如英式/美式拼写、首字母缩写变体），
#   元素须符合该语种词头/写法规则、不能重复、也不能与词头相同；参与例句/短语包含判断。
OPTIONAL_FIELDS = ("accepted_variants",)
MAX_ACCEPTED_VARIANTS = 8
# 拉丁语种通用词条最多允许的词数（单词/连字符词算 1 个；2-4 个词可构成词组）
MAX_HEADWORD_WORDS = 4
READING_REQUIRED = {
    "en": ("phonetic_uk", "phonetic_us"),
    "ja": ("roman", "kana"),
    "ko": ("roman",),
    "fr": ("ipa",),
    "de": ("ipa",),
    "es": ("ipa",),
}
READING_OPTIONAL = {"ko": ("pron",)}
READING_DESC = {
    "en": "英式音标 phonetic_uk 与美式音标 phonetic_us，均用正斜线 /.../ 包裹",
    "ja": "Hepburn 罗马字 roman（小写 ASCII）与假名 kana（仅假名，不写汉字/罗马字）",
    "ko": "国立国语院罗马字拼写 roman（小写 ASCII）；仅当标准发音与拼写不同时另填 pron（谚文）",
    "fr": "法语 IPA 音标 ipa，用正斜线 /.../ 包裹",
    "de": "德语 IPA 音标 ipa，用正斜线 /.../ 包裹",
    "es": "西班牙语（西班牙地区）IPA 音标 ipa，用正斜线 /.../ 包裹",
}

POS = {
    "en": ("noun", "verb", "adj", "adv", "num", "art", "prep", "conj", "pron", "interj", "aux", "phrase", "abbr"),
    "de": ("noun", "verb", "adj", "adv", "prep", "conj", "pron", "num", "part", "interj", "phrase", "abbr"),
    "fr": ("noun", "verb", "adj", "adv", "exp", "pron", "num", "conj", "prep", "interj", "intj", "det", "aux", "article", "phrase", "name", "participle", "abbr"),
    "es": ("noun", "verb", "adj", "adv", "pron", "num", "interj", "conj", "prep", "art", "phrase", "other", "abbr"),
    "ja": ("noun", "verb", "adj", "adv", "exp", "interj", "pron", "num", "conj", "aux", "particle", "prefix", "suffix", "counter", "copula"),
    "ko": ("noun", "verb", "adj", "adv", "pron", "num", "interj", "det"),
}
LEVELS = {
    "en": ("A1", "A2", "B1", "B2", "C1", "C2"),
    "ja": ("入门", "N5", "N4", "N3", "N2", "N1"),
    "ko": ("入门", "初级", "中级", "高级"),
    "fr": ("入门", "基础", "进阶", "综合"),
    "de": ("入门", "基础", "进阶"),
    "es": ("入门", "基础", "进阶", "拓展一", "拓展二"),
}

# 释义标签与前端各语言词性中文标签一致；en 同时兼容现有英文词库的缩写标签。
_POS_LABELS = {
    "en": {
        "noun": ("名词", "n.", "n"), "verb": ("动词", "v.", "v", "vt.", "vi."),
        "adj": ("形容词", "adj.", "adj", "a."), "adv": ("副词", "adv.", "adv"),
        "num": ("数词", "num.", "num"), "art": ("冠词", "art.", "art"),
        "prep": ("介词", "prep.", "prep"), "conj": ("连词", "conj.", "conj"),
        "pron": ("代词", "pron.", "pron"), "interj": ("感叹词", "interj.", "interj"),
        "aux": ("助动词", "aux.", "aux"),
        "phrase": ("短语", "phr.", "phrase"), "abbr": ("缩写", "abbr.", "abbrev."),
    },
    "de": {"noun": ("名词",), "verb": ("动词",), "adj": ("形容词",), "adv": ("副词",), "prep": ("介词",), "conj": ("连词",), "pron": ("代词",), "num": ("数词",), "part": ("语气词", "小品词"), "interj": ("感叹词",), "phrase": ("短语",), "abbr": ("缩写",)},
    "fr": {"noun": ("名词",), "verb": ("动词",), "adj": ("形容词",), "adv": ("副词",), "exp": ("表达",), "pron": ("代词",), "num": ("数词",), "conj": ("连词",), "prep": ("介词",), "interj": ("感叹词",), "intj": ("感叹词",), "det": ("限定词",), "aux": ("助动词",), "article": ("冠词",), "phrase": ("短语",), "name": ("专名",), "participle": ("分词",), "abbr": ("缩写",)},
    "es": {"noun": ("名词",), "verb": ("动词",), "adj": ("形容词",), "adv": ("副词",), "pron": ("代词", "代词/限定词", "限定词"), "num": ("数词",), "interj": ("感叹词",), "conj": ("连词",), "prep": ("介词",), "art": ("冠词",), "phrase": ("短语",), "other": ("其他",), "abbr": ("缩写",)},
    "ja": {"noun": ("名词",), "verb": ("动词",), "adj": ("形容词",), "adv": ("副词",), "exp": ("表达",), "interj": ("感叹词",), "pron": ("代词",), "num": ("数词",), "conj": ("接续词",), "aux": ("助动词",), "particle": ("助词",), "prefix": ("前缀",), "suffix": ("后缀",), "counter": ("量词",), "copula": ("判断词",)},
    "ko": {"noun": ("名词",), "verb": ("动词",), "adj": ("形容词",), "adv": ("副词",), "pron": ("代词",), "num": ("数词",), "interj": ("感叹词",), "det": ("冠形词",)},
}
# 同一个中文标签在不同语种/词性表里可能对应多个代码（如 fr 的 interj/intj 均显示为
# “感叹词”）。保留集合，首条释义只需与其中一个代码相符，不能由后写入的代码覆盖。
LABEL_TO_POS: dict[str, dict[str, set[str]]] = {}
for _lang, _table in _POS_LABELS.items():
    LABEL_TO_POS[_lang] = {}
    for _code, _labels in _table.items():
        for _label in _labels:
            LABEL_TO_POS[_lang].setdefault(_label, set()).add(_code)


@dataclass
class Ref:
    path: str
    line: int | None
    index: int | None
    word: str = "?"

    def locator(self) -> str:
        if self.line is not None:
            item = f"word={self.word}" if self.word != "?" else "record"
            return f"{self.path}:{self.line}: {item}"
        return f"{self.path}: 条目[{self.index}] word={self.word}"


@dataclass
class Issue:
    ref: Ref
    field: str
    code: str
    message: str
    hint: str

    def format(self) -> str:
        return f"{self.ref.locator()}: field={self.field}: {self.message}。修复：{self.hint} [{self.code}]"


@dataclass
class EntryResult:
    ref: Ref
    lang: str
    word: str
    errors: list[str] = field(default_factory=list)


class Recorder:
    def __init__(self, issues: list[Issue]):
        self.issues = issues

    def for_ref(self, ref: Ref) -> Callable[[str, str, str, str], None]:
        def add(field: str, code: str, message: str, hint: str) -> None:
            self.issues.append(Issue(ref, field, code, message, hint))
        return add


# ---------------------------------------------------------------------------
# 字符与文字工具
# ---------------------------------------------------------------------------

def _is_han(c: str) -> bool:
    o = ord(c)
    return 0x4E00 <= o <= 0x9FFF or 0x3400 <= o <= 0x4DBF or 0x20000 <= o <= 0x2FA1F or c in "々〆ヶ"


def _is_hiragana(c: str) -> bool:
    return 0x3041 <= ord(c) <= 0x3096


def _is_katakana(c: str) -> bool:
    o = ord(c)
    return 0x30A1 <= o <= 0x30FA or 0x31F0 <= o <= 0x31FF or o == 0x30FC


def _is_kana(c: str) -> bool:
    return _is_hiragana(c) or _is_katakana(c)


def _is_hangul(c: str) -> bool:
    o = ord(c)
    return 0xAC00 <= o <= 0xD7A3 or 0x1100 <= o <= 0x11FF or 0x3131 <= o <= 0x318E


def _is_latin_letter(c: str) -> bool:
    return c.isalpha() and "LATIN" in unicodedata.name(c, "")


def _counts(text: str) -> dict[str, int]:
    return {"kana": sum(_is_kana(c) for c in text), "han": sum(_is_han(c) for c in text), "hangul": sum(_is_hangul(c) for c in text)}


def _norm(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def _case(text: str) -> str:
    return _norm(text).casefold()


def _strip_punct(text: str) -> str:
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", text).casefold())


def _contains_control(text: str) -> bool:
    return any(unicodedata.category(c) in ("Cc", "Cf", "Zl", "Zp") for c in text)


LATIN_WORD_CHARS = {
    "en": set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"),
    "de": set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜäöüßẞ"),
    "fr": set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸàâæçéèêëîïôœùûüÿ"),
    "es": set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÚÜÑáéíóúüñ"),
}
LATIN_PUNCT = set(" .,!?;:'\"()-–—…«»“”‘’¿¡/&%+")
JA_PUNCT = set(" 　、。！？「」『』（）・ー…～〜／：；％, .!?'\"()-")
KO_PUNCT = set(" .,!?;:'\"()-–—…「」『』“”‘’ㆍ·ᆢ")
KANA_CHARS = set(chr(o) for o in list(range(0x3041, 0x3097)) + list(range(0x30A1, 0x30FB)) + [0x30FC])
BOOK_ID_RE = re.compile(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")
LATIN_WORD_RE = {lang: re.compile("^[" + re.escape("".join(sorted(chars))) + "]+(?:['’-][" + re.escape("".join(sorted(chars))) + "]+)*$") for lang, chars in LATIN_WORD_CHARS.items()}
KO_WORD_RE = re.compile(r"^[가-힣]+(?: [가-힣]+)*$")
JA_WORD_RE = re.compile(r"^[一-龯々〆ヶぁ-んァ-ヶー]+$")
ROMAN_JA_RE = re.compile(r"^[a-z]+(?: [a-z]+)*$")
ROMAN_KO_RE = re.compile(r"^[a-z]+(?:[ -][a-z]+)*$")


def _latin_token_pattern(lang: str) -> str:
    letters = re.escape("".join(sorted(LATIN_WORD_CHARS[lang])))
    plain = f"[{letters}]+(?:['’-][{letters}]+)*"
    dotted = f"(?:[{letters}]{{1,4}}\\.){{1,4}}"
    return f"(?:{dotted}|{plain})"


# 通用词条词头（拉丁语种）：单词、连字符复合词、词内撇号、带点缩写（a.m. / z.B.）
# 与 2-4 个词的词组；允许首字母大写/全大写专名与缩写；仍拒绝数字、连续空格、
# 首尾标点、斜杠/括号等符号、非本语种字符。日/韩仍走各自的 JA_WORD_RE / KO_WORD_RE。
_LATIN_TOKEN_PATTERNS = {lang: _latin_token_pattern(lang) for lang in LATIN_WORD_CHARS}
LATIN_HEADWORD_RE = {
    lang: re.compile("^" + tok + "(?: " + tok + "){0," + str(MAX_HEADWORD_WORDS - 1) + "}$")
    for lang, tok in _LATIN_TOKEN_PATTERNS.items()
}

# 常见简体中文专用字形（与日语新字体/旧字体均不同）。用于拦截“中文汉字冒充日语
# 汉字”的串语种内容；不追求覆盖全部简体字，但下列字在规范日语中不会使用。
SIMPLIFIED_ONLY_HAN = frozenset(
    "谢吗这说请对们时问间语汉见爱为个东车马鸟鱼龙门听读书长张发买卖开关无电让给还过运动员师习课试题错"
    "欢兴乐处备规划计设认识觉义务满实现应该种样经历验际联网络软专业"
    "传伤价众从优劳势单压变响图场坏块坚报拥择据较权构标树检气决测济热环产离积稳穷节类约级纪线练组终结"
    "续绿维编缩罗职胜艺苏获药虽补观讨训议记讲许论访证评词译贵费资赛转轻边达迁选递遗邮释钟钢钱铁队阳"
    "阴阵阶难项顺预领频额饭馆"
)


def _has_non_japanese_han(text: str) -> str | None:
    for c in text:
        if c in SIMPLIFIED_ONLY_HAN:
            return c
    return None


def latin_headword_error(lang: str, word: str) -> str | None:
    """拉丁语种通用词条词形（单词/词组/缩写/专名）；英语仅 ASCII。"""
    if lang not in LATIN_HEADWORD_RE:
        return None
    if lang == "en" and any(ord(c) > 127 for c in word):
        return "英语通用词条只允许 ASCII 英文字母及词内连字符/撇号/缩写句点，不能含重音字母或其他文字"
    if word.count(" ") >= MAX_HEADWORD_WORDS:
        return f"词头最多 {MAX_HEADWORD_WORDS} 个词（连字符复合词算 1 个词）；更长的句子请放 phrases"
    if word != word.strip() or "  " in word:
        return "词内单词之间只能用单个空格分隔，不能有首尾/连续空格"
    if not LATIN_HEADWORD_RE[lang].match(word):
        return (f"词头不符合{LANG_NAMES[lang]}通用词条词形：允许单词、2-{MAX_HEADWORD_WORDS} 个词的词组、词内连字符/撇号、"
                "带点缩写（如 a.m. / z.B.）与首字母大写/全大写专名缩写；不允许数字、标点开头、斜杠或括号等符号")
    return None


def word_form_error(lang: str, word: str) -> str | None:
    if lang in LATIN_WORD_CHARS:
        err = latin_headword_error(lang, word)
        if err:
            return err
    elif lang == "ja":
        if not JA_WORD_RE.match(word):
            return "日语词头只允许日语汉字/假名/长音符ー（不加空格；罗马字放 roman，读音假名放 kana）"
        bad_han = _has_non_japanese_han(word)
        if bad_han:
            return f"日语词头含简体中文专用字 {bad_han!r}，不是规范日语字形（例如 谢谢→ありがとう / 感謝）"
    elif lang == "ko":
        if not KO_WORD_RE.match(word):
            return "韩语词头只允许现代谚文音节及词内单个空格（不加汉字、拉丁字母或标点）"
    return None


def variant_form_error(lang: str, item: str) -> str | None:
    """accepted_variants 单项写法校验：与词头同一套语种词形规则。"""
    if lang in LATIN_LANGS:
        return latin_headword_error(lang, item)
    if lang == "ja":
        if not JA_WORD_RE.match(item):
            return "日语变体只允许日语汉字/假名/长音符ー（不加空格；罗马字读音放 roman，假名读音放 kana）"
        bad_han = _has_non_japanese_han(item)
        if bad_han:
            return f"日语变体含简体中文专用字 {bad_han!r}，不是规范日语字形"
        return None
    if lang == "ko":
        if not KO_WORD_RE.match(item):
            return "韩语变体只允许现代谚文音节及词内单个空格（不加汉字、拉丁字母或标点）"
        return None
    return None


def _norm_key(lang: str, word: str) -> str:
    """词头/变体的语种内归一化键：拉丁语种忽略大小写并统一撇号，日/韩用 NFC。"""
    if lang in LATIN_LANGS:
        return _case(word).replace("’", "'")
    return _norm(word)


def _headword_present(lang: str, text: str, word: str, variants: list[str]) -> bool:
    """文本是否包含词头或任一被接受的变体（允许规则屈折）。"""
    if contains_target(lang, text, word):
        return True
    return any(contains_target(lang, text, variant) for variant in variants)


def _headword_keys(word: str, variants: list[str]) -> set[str]:
    """去标点/大小写后的词头与变体键集合，用于判断短语/近义词是否只是重复词头。"""
    return {_strip_punct(_case(word))} | {_strip_punct(_case(v)) for v in variants}


def target_text_error(lang: str, text: str) -> str | None:
    """目标语例句/短语/近义词的字形白名单；中文、他语种文字不得混入。"""
    if lang in LATIN_LANGS:
        allowed = LATIN_WORD_CHARS[lang]
        for c in text:
            if c.isdigit() or c in allowed or c in LATIN_PUNCT or _is_latin_letter(c):
                # 其他拉丁字母（如英语里的 ñ）也不允许：先白名单本语种字母。
                if _is_latin_letter(c) and c not in allowed:
                    return f"含非{LANG_NAMES[lang]}拉丁字母 {c!r}"
                continue
            if unicodedata.category(c) == "Mn" and any(_is_latin_letter(x) for x in text):
                return f"含未 NFC 规范化或非{LANG_NAMES[lang]}的组合字符"
            return f"含非{LANG_NAMES[lang]}字符 {c!r}（U+{ord(c):04X}），目标语文本中不可混入中文或其他语种文字"
    elif lang == "ja":
        for c in text:
            if c in SIMPLIFIED_ONLY_HAN:
                return f"含简体中文专用字 {c!r}，不是规范日语汉字；请改用日语对应表达/新字体，不可把中文句子或中文词直接混入日语例句"
            if _is_han(c) or _is_kana(c) or c in JA_PUNCT or c.isdigit() or c in "０１２３４５６７８９":
                continue
            return f"含非日语字符 {c!r}（U+{ord(c):04X}）；例句/短语只用日文汉字、假名与日文标点，不可夹中文或罗马字"
        if not any(_is_kana(c) or _is_han(c) for c in text):
            return "不含任何日语汉字或假名"
    elif lang == "ko":
        for c in text:
            if _is_hangul(c) or c in KO_PUNCT or c.isdigit():
                continue
            return f"含非韩语字符 {c!r}（U+{ord(c):04X}）；目标语文本只用谚文与标点，汉字/拉丁字母不混入"
        if not any(_is_hangul(c) for c in text):
            return "不含任何谚文音节"
    return None


def chinese_error(text: str) -> str | None:
    """中文释义/译文：必须有汉字，不允许假名/谚文/西里尔字母；英文仅允许全大写缩写。"""
    if not any(_is_han(c) for c in text):
        return "缺少中文汉字（不能用目标语、拼音或纯符号充当释义/译文）"
    for c in text:
        if _is_kana(c) or _is_hangul(c) or (0x0400 <= ord(c) <= 0x04FF):
            return f"混入非中文文字 {c!r}"
    for token in re.findall(r"[A-Za-z]+", text):
        if not re.fullmatch(r"[A-Z]{2,6}", token):
            return f"混入小写/非缩写外文词 {token!r}；请译为自然中文，不保留机器翻译说明或外文原句"
    return None


def foreign_latin_error(lang: str, text: str) -> str | None:
    """拉丁语种近义词的串语种提示：整词命中其他拉丁语种的高频功能词/问候语，且不属于本语种词表。"""
    if lang not in ("fr", "de", "es"):
        return None
    for token in re.findall(r"[^\W\d_]+", text.casefold(), flags=re.UNICODE):
        if token in STOPWORDS[lang]:
            continue
        owners = [other for other, words in STOPWORDS.items() if other != lang and token in words]
        if len(owners) == 1:
            return f"含{LANG_NAMES[owners[0]]}高频词 {token!r}，疑似混入其他语种；近义词必须是{LANG_NAMES[lang]}词或固定表达"
    return None


# ---------------------------------------------------------------------------
# 语种自动检测：只读目标语字段，不读取声明的 lang 或中文翻译
# ---------------------------------------------------------------------------
STOPWORDS = {
    "en": set("i you he she it we they the and is are be been to of in on at for with from by this that these those my your his her its our their do does did have has had will would can could should not yes hello how what where when who why very please thank thanks good morning afternoon evening book water friend student teacher school house home fine nice day today like want need speak english problem name meet".split()),
    "fr": set("le les des du et est sont je il elle nous vous ils elles ce cette ces mon ma mes ton ta ses dans sur pour avec pas ne qui quoi comment où bonjour merci oui non très au aux se font être avoir mais ou salut chien livre maison école suis ont vais allez habite parle aime travaille mange regarde eau pain ami amie étudiant étudiante professeur à désolé excusez plaît bonsoir".split()),
    "de": set("der die das den dem des ein eine einen einem einer und ist sind ich du er sie wir ihr mein meine dein deine mit von zu zum zur für auf aus bei nicht kein keine wie was wer wo wann warum guten tag morgen danke bitte ja nein sehr gut haben sein werden wird hat habe hast kann können möchte geht ihnen dir mir dich mich unser uns euer eure oder aber auch nur schon noch immer heute hier dort viel mehr gerne mal machen arbeitet arbeit wohnt wohnen kommt kommen heißt bin bist seid wasser buch haus schule lehrer schüler freund freundin sprache deutsch sprechen lernen lesen tschüss hallo entschuldigung".split()),
    "es": set("el los las una unos unas del y yo tú él ella usted nosotros ustedes ellos ellas mi mis tus su sus con por para sin sí qué cómo dónde cuánto muy bien gracias hola buenos buenas días tardes noches adiós favor está estoy soy eres tengo tiene hablar hablo habla hablan llamo llamas llama estudiante profesor profesora amigo amiga agua pan libro casa escuela comer come comen vivir vivo vive trabajar trabaja trabajo quiero quieres quiere puedo puede hoy mañana ahora siempre nunca también tampoco mucho mucha muchos muchas poco poca otro otra este esta ese esa encantado gusto".split()),
}


def latin_scores(text: str) -> dict[str, int]:
    scores = {lang: 0 for lang in LATIN_LANGS}
    lower = text.casefold()
    for token in re.findall(r"[^\W\d_]+", lower, flags=re.UNICODE):
        for lang, words in STOPWORDS.items():
            if token in words:
                scores[lang] += 1
    scores["es"] += 3 * lower.count("ñ") + 2 * lower.count("¿") + 2 * lower.count("¡")
    scores["de"] += 4 * lower.count("ß") + lower.count("ä") + lower.count("ö")
    scores["fr"] += 2 * sum(lower.count(c) for c in "œæçèêëîïùûàâô")
    return scores


def dominant_langs(text: str) -> tuple[set[str], dict[str, int]]:
    scores = latin_scores(text)
    best = max(scores.values())
    if best <= 0:
        return set(), scores
    return {lang for lang, value in scores.items() if value == best}, scores


def detect_record(record: dict[str, Any]) -> set[str]:
    """返回与目标语证据相容的语种集合；空集=无法检测，多元素=弱证据并列。"""
    evidence: list[str] = []
    if isinstance(record.get("word"), str):
        evidence.append(record["word"])
    if isinstance(record.get("kana"), str):
        evidence.append(record["kana"])
    for key, index in (("examples", 0), ("phrases", 0)):
        value = record.get(key)
        if isinstance(value, list):
            for pair in value:
                if isinstance(pair, list) and pair and isinstance(pair[0], str):
                    evidence.append(pair[0])
    value = record.get("synonyms")
    if isinstance(value, list):
        for triple in value:
            if isinstance(triple, list) and len(triple) >= 3 and isinstance(triple[2], str):
                evidence.append(triple[2])
    joined = " ".join(evidence)
    counts = _counts(joined)
    if counts["kana"] and counts["hangul"]:
        return set()
    if counts["kana"]:
        return {"ja"}
    if counts["hangul"]:
        return {"ko"}
    if counts["han"]:
        return set()
    # 只统计拉丁字母目标语文本，日/韩读音不参与。
    return dominant_langs(" ".join(t for t in evidence if _counts(t)["han"] == 0 and _counts(t)["hangul"] == 0 and _counts(t)["kana"] == 0))[0]


# ---------------------------------------------------------------------------
# 例句/短语中目标词匹配（允许有限的、可解释的规则屈折）
# ---------------------------------------------------------------------------

def _latin_tokens(text: str) -> list[str]:
    return [_case(t).replace("’", "'") for t in re.findall(r"[^\W\d_]+(?:['’-][^\W\d_]+)*", text, flags=re.UNICODE)]


def _english_forms(w: str) -> set[str]:
    forms = {w, w + "s", w + "es", w + "ed", w + "ing", w + "d"}
    if len(w) >= 2 and w.endswith("y") and w[-2] not in "aeiou":
        forms |= {w[:-1] + "ies", w[:-1] + "ied"}
    if w.endswith("e"):
        forms.add(w[:-1] + "ing")
    if len(w) >= 3 and re.fullmatch(r"[^aeiou][aeiou][^aeiouwxy]", w):
        forms |= {w + w[-1] + "ed", w + w[-1] + "ing"}
    return forms


def contains_target(lang: str, text: str, word: str) -> bool:
    if lang == "ja":
        return _norm(word) in _norm(text)
    if lang == "ko":
        if _norm(word) in _norm(text):
            return True
        if len(word) >= 3 and word.endswith("다"):
            stem = word[:-1]
            return len(stem) >= 2 and stem in text
        return False
    tokens = _latin_tokens(text)
    target = _case(word).replace("’", "'")
    target_tokens = tuple(_latin_tokens(word))
    if not target_tokens:
        return False

    def _appears(seq: tuple[str, ...]) -> bool:
        n = len(seq)
        if n == 0 or n > len(tokens):
            return False
        return any(tuple(tokens[i:i + n]) == seq for i in range(len(tokens) - n + 1))

    # 1) 单词、词组、连字符复合词、带撇号词：按完整 token 序列连续匹配
    #    （词组允许中间有屈折变化之外的精确词；词与词之间可隔着标点）。
    if _appears(target_tokens):
        return True
    # 2) 带点缩写 a.m. → token 序列 a, m；也允许去点连写形式 am / eg / usa。
    if "." in word:
        compact = target.replace(".", "").replace(" ", "")
        if re.fullmatch(r"[^\W\d_]+(?:['-][^\W\d_]+)*", compact) and compact in tokens:
            return True
    # 3) 多词词组/带点缩写只做完整形式匹配，不套用单词语种的屈折/词干规则。
    if len(target_tokens) != 1 or " " in target or "." in word:
        return False
    target = target_tokens[0]
    if lang == "en":
        forms = _english_forms(target)
        return any(t in forms for t in tokens)
    if lang == "de":
        stems = {target}
        for ending in ("en", "ern", "eln", "n"):
            if target.endswith(ending) and len(target) - len(ending) >= 4:
                stems.add(target[:-len(ending)])
        return any(t in stems or (len(t) - len(s) <= 5 and t.startswith(s)) for t in tokens for s in stems if len(s) >= 4)
    if lang == "fr":
        forms = {target, target + "s", target + "x", target + "e", target + "es"}
        stems = set()
        for ending in ("er", "re", "ir", "oir"):
            if target.endswith(ending) and len(target) - len(ending) >= 3:
                stems.add(target[:-len(ending)])
        for t in tokens:
            if t in forms:
                return True
            if len(target) >= 4 and t.startswith(target) and len(t) - len(target) <= 3:
                return True
            if any(len(stem) >= 3 and t.startswith(stem) and len(t) - len(stem) <= 5 for stem in stems):
                return True
        return False
    if lang == "es":
        forms = {target, target + "s", target + "es"}
        stems = set()
        for ending in ("ar", "er", "ir"):
            if target.endswith(ending) and len(target) - len(ending) >= 3:
                stems.add(target[:-len(ending)])
        for t in tokens:
            if t in forms:
                return True
            if len(target) >= 4 and t.startswith(target) and len(t) - len(target) <= 2:
                return True
            if any(len(stem) >= 3 and t.startswith(stem) and len(t) - len(stem) <= 4 for stem in stems):
                return True
        return False
    return False


# ---------------------------------------------------------------------------
# 读音校验
# ---------------------------------------------------------------------------
IPA_SYMBOLS = set("θβχϕəɚɝɐɘɵɨʉɯɰʍɥɸʘǀǃǂǁ")


def ipa_error(value: str, word: str) -> str | None:
    if not (len(value) >= 3 and value.startswith("/") and value.endswith("/")):
        return "音标必须是一个完整的 /.../ 字符串（使用正斜线包裹，不能用 [ ]、空格或空串）"
    inner = value[1:-1]
    if not inner or any(c.isspace() for c in inner):
        return "音标斜线内不能为空或含空白"
    if len(inner) > 80:
        return "音标异常长（斜线内超过 80 字符）"
    for c in inner:
        o = ord(c)
        ok = ("a" <= c <= "z") or ("A" <= c <= "Z") or 0x00C0 <= o <= 0x02FF or 0x0300 <= o <= 0x036F or c in ".‿" or c in IPA_SYMBOLS
        if not ok:
            return f"音标含非法字符 {c!r}（只写 IPA 音素，不写数字、中文、注释或重音变体说明）"
    if not re.search(r"[aeiouyæɑɒɔəɜɐɛɘɵɪɨʉɯɤʌɚɝœøɶ]", inner):
        return "音标内没有可识别的元音音素"
    if inner.casefold() == _case(word):
        return "斜线内直接抄了拼写，不是 IPA 音标"
    return None


def roman_ja_error(value: str) -> str | None:
    if not ROMAN_JA_RE.match(value):
        return "日语 roman 只能是小写 ASCII 字母 a-z 与单词内单个空格（Hepburn 罗马字，不写大写、声调数字或长音符号）"
    if len(value) > 120:
        return "日语罗马字过长"
    return None


def kana_error(value: str) -> str | None:
    if not value or any(c not in KANA_CHARS for c in value):
        return "日语 kana 必须是纯平假名/片假名读音（可含长音符ー，不写汉字、罗马字、空格或标点）"
    if not any(_is_kana(c) for c in value):
        return "日语 kana 不含假名"
    return None


def roman_ko_error(value: str) -> str | None:
    if not ROMAN_KO_RE.match(value):
        return "韩语 roman 只能是小写 ASCII 字母 a-z（词内可单个空格/连字符；不写大写、声调、谚文或标点）"
    if len(value) > 120:
        return "韩语罗马字过长"
    return None


def pron_ko_error(value: str, word: str) -> str | None:
    if not KO_WORD_RE.match(value):
        return "韩语 pron 只能写标准韩语发音的谚文（不含拉丁字母、括号、音标符号或空格首尾）"
    if value == word:
        return "pron 与词头拼写相同；只有标准发音确实异于拼写时才填 pron，否则请省略该字段"
    return None


# ---------------------------------------------------------------------------
# 单条校验
# ---------------------------------------------------------------------------

def _clean_text(value: Any, maxlen: int) -> tuple[bool, str]:
    if not isinstance(value, str):
        return False, "必须是字符串"
    if not value or not value.strip():
        return False, "不能为空或仅空白"
    if value != value.strip():
        return False, "首尾不能有空白"
    if _contains_control(value):
        return False, "不能含换行、制表或不可见控制字符"
    if unicodedata.normalize("NFC", value) != value:
        return False, "请先做 Unicode NFC 规范化"
    if len(value) > maxlen:
        return False, f"过长（{len(value)} 字符，上限 {maxlen}）"
    return True, value


def validate_record(rec: Any, expected_lang: str, add: Callable[[str, str, str, str], None]) -> None:
    if not isinstance(rec, dict):
        add("(record)", "record_type", "每条内容必须是 JSON 对象", "每行写一个 {...}；不要写数组元素为字符串或裸数组")
        return
    declared = rec.get("lang")
    valid_declared = isinstance(declared, str) and declared in LANGS
    if "lang" not in rec:
        add("lang", "missing", "缺少语种声明 lang", "填入 en/ja/ko/fr/de/es 之一")
        lang = None
    elif not valid_declared:
        add("lang", "lang_invalid", f"lang={declared!r} 不是支持语种", "只允许 en、ja、ko、fr、de、es 的小写代码")
        lang = None
    else:
        lang = declared
        if expected_lang != "all" and lang != expected_lang:
            add("lang", "lang_expected_mismatch", f"声明 lang={lang}，与命令行 --lang {expected_lang} 不一致", f"移除不属于 {expected_lang} 的记录或改用正确文件与 --lang")

    allowed = set(COMMON_FIELDS) | set(OPTIONAL_FIELDS)
    required = list(COMMON_FIELDS)
    if lang:
        allowed |= set(READING_REQUIRED[lang]) | set(READING_OPTIONAL.get(lang, ()))
        required += list(READING_REQUIRED[lang])
    for key in rec:
        if key not in allowed and lang:
            add(key, "unknown_field", f"未知字段 {key!r}", "删除该字段或改为契约字段；不要附会导入器不会读取的键")
    for key in required:
        if key not in rec:
            hint = READING_DESC[lang] if lang and key in READING_REQUIRED[lang] else "补齐必填字段后再提交"
            add(key, "missing", f"缺少必填字段 {key}", hint)
    # 基本标量字段
    clean: dict[str, str] = {}
    for key, maxlen in (("word", 80), ("pos", 20), ("level", 20), ("book_id", 40), ("translation", 240)):
        if key not in rec:
            continue
        ok, info = _clean_text(rec[key], maxlen)
        if not ok:
            add(key, "type_or_empty", f"{key} {info}", "使用非空、去首尾空白的 UTF-8 字符串")
        else:
            clean[key] = info
    if "seq" in rec:
        seq = rec["seq"]
        if isinstance(seq, bool) or not isinstance(seq, int):
            add("seq", "seq_type", f"seq={seq!r} 不是整数", "填从 1 开始的正整数，例如 1")
        elif seq < 1 or seq > 1000000:
            add("seq", "seq_range", f"seq={seq} 越界", "填 1..1000000 的正整数，并保证同词书从 1 连续递增")
    word = clean.get("word")
    pos = clean.get("pos")
    level = clean.get("level")
    if pos is not None and lang and pos not in POS[lang]:
        add("pos", "pos_invalid", f"pos={pos!r} 不是 {LANG_NAMES[lang]}词性代码", "仅用：" + "、".join(POS[lang]))
    if level is not None and lang and level not in LEVELS[lang]:
        add("level", "level_invalid", f"level={level!r} 不是 {LANG_NAMES[lang]}支持的级别", "仅用：" + "、".join(LEVELS[lang]))
    book_id = clean.get("book_id")
    if book_id is not None and not BOOK_ID_RE.match(book_id):
        add("book_id", "book_id_format", f"book_id={book_id!r} 不符合目标词书 ID 约定", "使用小写字母开头的 slug，如 primary、cet4、ja-n5、de-a1（仅小写字母、数字、连字符，不能有空格或下划线）")
    if word and lang:
        err = word_form_error(lang, word)
        if err:
            add("word", "word_form", err, f"修正后重填；{LANG_NAMES[lang]}词头字形必须纯正")
    translation = clean.get("translation")
    if translation is not None:
        err = chinese_error(translation)
        if err:
            add("translation", "translation_not_chinese", f"中文核心释义无效：{err}", "写简洁、可直接显示的简体中文释义；不要复制外文原句或机翻说明")

    # accepted_variants：可选的等价写法（如 colour/color、缩写全称）；出现时才校验
    variants: list[str] = []
    if lang and "accepted_variants" in rec:
        raw_variants = rec.get("accepted_variants")
        if not isinstance(raw_variants, list):
            add("accepted_variants", "variants_type", "accepted_variants 必须是字符串数组", "省略该字段，或写成 [\"colour\", ...] 形式；空数组请直接省略")
        elif not 1 <= len(raw_variants) <= MAX_ACCEPTED_VARIANTS:
            add("accepted_variants", "variants_length", f"accepted_variants 有 {len(raw_variants)} 项，要求 1-{MAX_ACCEPTED_VARIANTS} 项", "省略该字段，或只列 1-8 个确实等价的写法")
        else:
            seen_variants: set[str] = set()
            if word:
                seen_variants.add(_norm_key(lang, word))
            for i, item in enumerate(raw_variants):
                f = f"accepted_variants[{i}]"
                ok, info = _clean_text(item, 80)
                if not ok:
                    add(f, "variant_type", f"变体 {info}", "每个变体填非空、去首尾空白的写法字符串")
                    continue
                err = variant_form_error(lang, info)
                if err:
                    add(f, "variant_form", f"变体 {info!r} 字形不合规：{err}", f"{LANG_NAMES[lang]}变体须与词头同语种同写法；读音放对应读音字段")
                    continue
                key = _norm_key(lang, info)
                if word and key == _norm_key(lang, word):
                    add(f, "variant_same_as_word", f"变体 {info!r} 与词头相同", "删除与词头相同的写法；accepted_variants 只列其他可接受写法")
                    continue
                if key in seen_variants:
                    add(f, "duplicate_variant", f"变体 {info!r} 在本词条内重复（大小写不敏感）", "每种等价写法只列一次")
                    continue
                seen_variants.add(key)
                variants.append(info)

    # 读音字段
    if lang:
        for key in READING_REQUIRED[lang]:
            if key not in rec:
                continue
            val = rec[key]
            ok, info = _clean_text(val, 120)
            if not ok:
                add(key, "reading_type", f"{key} {info}", READING_DESC[lang])
                continue
            if key in ("phonetic_uk", "phonetic_us", "ipa"):
                err = ipa_error(info, word or "")
            elif key == "roman":
                err = roman_ja_error(info) if lang == "ja" else roman_ko_error(info)
            elif key == "kana":
                err = kana_error(info)
            else:
                err = None
            if err:
                add(key, "reading_format", err, READING_DESC[lang])
        for key in READING_OPTIONAL.get(lang, ()):
            if key not in rec:
                continue
            val = rec[key]
            ok, info = _clean_text(val, 120)
            if not ok:
                add(key, "reading_type", f"{key} {info}", "省略该字段，或填标准韩语发音谚文")
                continue
            err = pron_ko_error(info, word or "")
            if err:
                add(key, "reading_format", err, "只有标准读音与拼写确有差异时填 pron，例如 좋다→조타；否则省略")

    # means
    means = rec.get("means")
    if "means" in rec:
        if not isinstance(means, list):
            add("means", "means_type", "means 必须是数组", "写成 [[\"词性标签\", \"中文释义\"], ...]")
        elif not 1 <= len(means) <= 6:
            add("means", "means_length", f"means 有 {len(means)} 项，要求 1..6 项", "保留按常用度排序的 1-6 条核心释义，删空项和重复项")
        else:
            seen_gloss: set[str] = set()
            for i, pair in enumerate(means):
                f = f"means[{i}]"
                if not isinstance(pair, list) or len(pair) != 2:
                    add(f, "means_item_shape", "释义项必须是 [词性标签, 中文释义] 两元素数组", "例如 [\"感叹词\", \"你好\"]；不要写成长度为 1 或 3 的数组/对象")
                    continue
                label, gloss = pair
                label_ok, label_clean = _clean_text(label, 20)
                if not label_ok:
                    add(f + "[0]", "means_label_type", f"词性标签 {label!r} {label_clean}", "使用契约列出的中文词性标签")
                    label_pos = None
                else:
                    label_pos = LABEL_TO_POS.get(lang or "", {}).get(label_clean) if lang else label_clean
                    if lang and label_pos is None:
                        add(f + "[0]", "means_label_invalid", f"词性标签 {label_clean!r} 不在 {LANG_NAMES[lang]}允许的标签集合", "使用本语种词性中文标签：" + "、".join(dict.fromkeys(v[0] for v in _POS_LABELS[lang].values())))
                    if i == 0 and lang and pos and label_pos and pos not in label_pos:
                        add(f + "[0]", "means_pos_mismatch", f"首条释义标签 {label_clean!r} 表示的词性与主词性 pos={pos} 不一致", "把与主词性一致的最常用释义放在首条，或修正 pos；其他词性释义可排在后面")
                g_ok, g_clean = _clean_text(gloss, 200)
                if not g_ok:
                    add(f + "[1]", "means_gloss_type", f"中文释义 {g_clean}", "每条释义都填非空中文，不留空、不用 N/A 或占位符")
                else:
                    err = chinese_error(g_clean)
                    if err:
                        add(f + "[1]", "means_not_chinese", f"中文释义无效：{err}", "只写自然中文释义；英文源词、机翻说明、日/韩/俄文说明都应删除")
                    key = _strip_punct(g_clean)
                    if key in seen_gloss:
                        add(f + "[1]", "duplicate_definition", f"中文释义 {g_clean!r} 在本词条内重复", "合并或删除重复义项，保留不同义项（按常用度排序）")
                    seen_gloss.add(key)

    # examples：1-2 条 [目标语例句, 中文译文]
    examples = rec.get("examples")
    if "examples" in rec:
        if not isinstance(examples, list):
            add("examples", "examples_type", "examples 必须是数组", "写成 [[\"目标语例句\", \"中文译文\"], ...]，1-2 条")
        elif not 1 <= len(examples) <= 2:
            add("examples", "examples_length", f"examples 有 {len(examples)} 条，要求 1-2 条", "提供 1-2 个真实、自然、完整的例句，删去凑数句")
        else:
            seen_sent: set[str] = set()
            for i, pair in enumerate(examples):
                f = f"examples[{i}]"
                if not isinstance(pair, list) or len(pair) != 2:
                    add(f, "example_item_shape", "例句项必须是 [目标语句子, 中文译文] 两元素数组", "不要用对象、字符串或长度不为 2 的数组")
                    continue
                sentence, zh = pair
                s_ok, s_clean = _clean_text(sentence, 300)
                if not s_ok:
                    add(f + "[0]", "example_target_type", f"目标语例句 {s_clean}", "写完整自然的目标语例句（非空字符串）")
                else:
                    err = target_text_error(lang or "", s_clean) if lang else None
                    if err:
                        add(f + "[0]", "example_target_language", f"目标语例句字形不合规：{err}", "只用目标语文字写完整句子，中文译文单独放第二项")
                    elif word and lang and not _headword_present(lang, s_clean, word, variants):
                        add(f + "[0]", "example_missing_headword", f"例句未包含词头 {word!r} 或其可接受变体（也未被规则屈折匹配）", f"例句中必须实际使用该词、其自然屈折或 accepted_variants 中的写法；优先用与词头相同的形式，短语不可只重复词头")
                    if lang in LATIN_LANGS:
                        top, scores = dominant_langs(s_clean)
                        if top and lang not in top and scores.get(lang, 0) + 2 <= max(scores.values()) and max(scores.values()) >= 2:
                            guess = "/".join(sorted(top))
                            add(f + "[0]", "example_wrong_language", f"例句目标语自动检测更像 {guess}，与本词条 {lang} 不符", "用本语种独立造句，不要整句复制其他语种或英文；必要时换更有语种特征的完整句子")
                    skey = _strip_punct(_case(s_clean))
                    if skey in seen_sent:
                        add(f + "[0]", "duplicate_example", "同一词条内例句重复", "换成不同语境的不同自然例句")
                    seen_sent.add(skey)
                z_ok, z_clean = _clean_text(zh, 300)
                if not z_ok:
                    add(f + "[1]", "example_zh_type", f"中文译文 {z_clean}", "每条例句第二项必须是完整自然的中文译文")
                else:
                    err = chinese_error(z_clean)
                    if err:
                        add(f + "[1]", "example_zh_language", f"例句译文无效：{err}", "译成自然、准确的简体中文，不把外文原句或机翻标注放在译文里")

    # phrases：1-6 条 [目标语短语/搭配, 中文]
    phrases = rec.get("phrases")
    if "phrases" in rec:
        if not isinstance(phrases, list):
            add("phrases", "phrases_type", "phrases 必须是数组", "写成 [[\"目标语短语\", \"中文释义\"], ...]，1-6 条")
        elif not 1 <= len(phrases) <= 6:
            add("phrases", "phrases_length", f"phrases 有 {len(phrases)} 条，要求 1-6 条", "至少 1 个自然高频搭配，最多 6 个；不要用空串/占位符凑数")
        else:
            seen_ph: set[str] = set()
            for i, pair in enumerate(phrases):
                f = f"phrases[{i}]"
                if not isinstance(pair, list) or len(pair) != 2:
                    add(f, "phrase_item_shape", "短语项必须是 [目标语短语, 中文释义] 两元素数组", "不要用对象或长度不为 2 的数组")
                    continue
                target, zh = pair
                t_ok, t_clean = _clean_text(target, 160)
                if not t_ok:
                    add(f + "[0]", "phrase_target_type", f"目标语短语 {t_clean}", "写自然的目标语固定搭配或短语")
                else:
                    err = target_text_error(lang or "", t_clean) if lang else None
                    if err:
                        add(f + "[0]", "phrase_target_language", f"目标语短语字形不合规：{err}", "只用目标语文字和标点写搭配，中文释义放第二项")
                    elif word and lang:
                        if _strip_punct(_case(t_clean)) in _headword_keys(word, variants):
                            add(f + "[0]", "phrase_is_headword", "短语项仅重复了词头，没有形成搭配", "写包含该词的自然短语/固定搭配（如 say hello to / 向……问好）")
                        elif not _headword_present(lang, t_clean, word, variants):
                            add(f + "[0]", "phrase_missing_headword", f"短语未包含词头 {word!r}、其可接受变体或规则屈折", "每个短语/搭配都应实际包含目标词，便于词卡点查；换自然且包含该词的搭配")
                    pkey = _strip_punct(_case(t_clean))
                    if pkey in seen_ph:
                        add(f + "[0]", "duplicate_phrase", f"短语 {t_clean!r} 在本词条内重复", "删除重复搭配")
                    seen_ph.add(pkey)
                z_ok, z_clean = _clean_text(zh, 160)
                if not z_ok:
                    add(f + "[1]", "phrase_zh_type", f"短语中文释义 {z_clean}", "填准确中文释义")
                else:
                    err = chinese_error(z_clean)
                    if err:
                        add(f + "[1]", "phrase_zh_language", f"短语中文释义无效：{err}", "只写简洁自然中文释义")

    # synonyms：[词性标签, 中文辨析/释义, "近义词1 / 近义词2"]；允许空数组（无自然近义词）
    synonyms = rec.get("synonyms")
    if "synonyms" in rec:
        if not isinstance(synonyms, list):
            add("synonyms", "synonyms_type", "synonyms 必须是数组", "写成 [[\"词性标签\", \"中文辨析\", \"近义词1 / 近义词2\"], ...]；没有合适近义词时写 []")
        elif len(synonyms) > 6:
            add("synonyms", "synonyms_length", f"synonyms 有 {len(synonyms)} 组，上限 6 组", "只保留最有辨析价值的 1-6 组；无自然近义词用 []")
        else:
            seen_syn_groups: set[tuple[str, str]] = set()
            all_syns: set[str] = set()
            for i, triple in enumerate(synonyms):
                f = f"synonyms[{i}]"
                if not isinstance(triple, list) or len(triple) != 3:
                    add(f, "synonym_item_shape", "近义词项必须是 [标签, 中文辨析, \"近义词串\"] 三元素数组", "第三项用 \" / \" 连接目标语近义词；不要写对象、字符串或反义字段")
                    continue
                label, gloss, words = triple
                label_ok, label_clean = _clean_text(label, 20)
                if not label_ok:
                    add(f + "[0]", "synonym_label_type", f"标签 {label!r} {label_clean}", "使用本语种可显示的词性/表达标签")
                elif lang and label_clean not in LABEL_TO_POS[lang]:
                    add(f + "[0]", "synonym_label_invalid", f"标签 {label_clean!r} 不在 {LANG_NAMES[lang]}允许的标签集合", "使用与释义相同的词性标签，如 感叹词/动词")
                g_ok, g_clean = _clean_text(gloss, 120)
                if not g_ok:
                    add(f + "[1]", "synonym_gloss_type", f"中文辨析 {g_clean}", "用中文简洁说明近义词之间的语义或用法差异")
                else:
                    err = chinese_error(g_clean)
                    if err:
                        add(f + "[1]", "synonym_gloss_language", f"中文辨析无效：{err}", "只写中文辨析，不写英文/目标语原句")
                w_ok, w_clean = _clean_text(words, 160)
                if not w_ok:
                    add(f + "[2]", "synonym_words_type", f"近义词串 {w_clean}", "第三项填由 \" / \" 分隔的目标语近义词，如 \"hi / hiya\"")
                    continue
                if label_ok and g_ok:
                    group_key = (_strip_punct(g_clean), _case(w_clean))
                    if group_key in seen_syn_groups:
                        add(f, "duplicate_synonym_group", "该近义词组在本词条内重复", "删除重复组")
                    seen_syn_groups.add(group_key)
                parts = re.split(r"\s*/\s*", w_clean)
                if any(not part for part in parts):
                    add(f + "[2]", "synonym_list_empty_item", f"近义词串 {w_clean!r} 含空项（斜线两侧都必须有词）", "用 \"近义词1 / 近义词2\"，删去多余斜线")
                    continue
                if len(parts) > 6:
                    add(f + "[2]", "synonym_list_length", f"一组近义词超过 6 个（{len(parts)} 个）", "每组只保留 2-4 个最贴近的近义词")
                for j, part in enumerate(parts):
                    part = part.strip()
                    sub = f + f"[2].{j}"
                    perr = (target_text_error(lang or "", part) or foreign_latin_error(lang or "", part)) if lang else None
                    if perr:
                        add(sub, "synonym_target_language", f"近义词 {part!r} 字形不合规：{perr}", "近义词必须是目标语词/表达，不用中文释义、英文源词或其他语种")
                        continue
                    if word and _case(part) in ({_case(word)} | {_case(v) for v in variants}):
                        add(sub, "synonym_is_headword", f"近义词 {part!r} 与词头相同", "删去词头自身；用真正近义的其他表达")
                    skey = _case(part)
                    if skey in all_syns:
                        add(sub, "duplicate_synonym", f"近义词 {part!r} 在本词条内重复出现", "每个近义词只保留一次，归入最合适的义项组")
                    all_syns.add(skey)

    # 自动检测与声明一致性（不使用 rec['lang'] 参与检测）
    if lang:
        detected = detect_record(rec)
        has_signal = isinstance(rec.get("word"), str) or isinstance(rec.get("examples"), list)
        if has_signal:
            if not detected:
                add("lang", "lang_undetectable", f"不能从目标语内容自动检测出语种（声明 {lang}）", "补全自然的目标语例句/短语，确保目标语文字充足且不混入其他文字；检测不读取 lang 声明和中文译文")
            elif lang not in detected:
                add("lang", "lang_detected_mismatch", f"自动检测语种为 {'/'.join(sorted(detected))}，与声明 lang={lang} 不一致", "核对词条与示例是否写错语种；如声明正确，请改用该语种的规范拼写和完整例句")


# ---------------------------------------------------------------------------
# 读取、汇总、重复/排序检查
# ---------------------------------------------------------------------------

def _bad_constant(value: str) -> None:
    raise ValueError(f"不允许非标准 JSON 常量 {value}")


def _pairs_no_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, val in pairs:
        if key in out:
            raise ValueError(f"同一 JSON 对象内字段 {key!r} 重复")
        out[key] = val
    return out


def _loads_strict(text: str) -> Any:
    return json.loads(text, parse_constant=_bad_constant, object_pairs_hook=_pairs_no_duplicate_keys)


@dataclass
class RawRecord:
    ref: Ref
    obj: Any


def collect_paths(inputs: list[str]) -> tuple[list[Path], list[str]]:
    files: list[Path] = []
    problems: list[str] = []
    seen: set[Path] = set()
    for raw in inputs:
        p = Path(raw)
        if not p.exists():
            problems.append(f"{raw}: 路径不存在")
            continue
        if p.is_dir():
            found = sorted((q for q in p.rglob("*") if q.is_file() and q.suffix.lower() in (".json", ".jsonl")), key=lambda q: str(q).lower())
            if not found:
                problems.append(f"{raw}: 目录下没有 .jsonl 或 .json 文件")
            for q in found:
                rq = q.resolve()
                if rq not in seen:
                    seen.add(rq)
                    files.append(q)
        elif p.is_file():
            if p.suffix.lower() not in (".json", ".jsonl"):
                problems.append(f"{raw}: 只接受 .jsonl 或 .json")
            else:
                rq = p.resolve()
                if rq not in seen:
                    seen.add(rq)
                    files.append(p)
        else:
            problems.append(f"{raw}: 不是普通文件或目录")
    return files, problems


def parse_file(path: Path, issues: list[Issue]) -> list[RawRecord]:
    display = str(path)
    try:
        text = path.read_bytes().decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        issues.append(Issue(Ref(display, 1, None), "(file)", "encoding", f"不是合法 UTF-8：{exc}", "用 UTF-8（无 BOM 也可）重新保存文件，不要用 GBK/UTF-16"))
        return []
    except OSError as exc:
        issues.append(Issue(Ref(display, 1, None), "(file)", "read_error", f"无法读取：{exc}", "检查路径和文件权限"))
        return []
    records: list[RawRecord] = []
    if path.suffix.lower() == ".jsonl":
        for line_no, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue
            ref = Ref(display, line_no, None)
            try:
                obj = _loads_strict(line)
            except (json.JSONDecodeError, ValueError) as exc:
                col = getattr(exc, "colno", None)
                where = f"（第 {col} 列）" if col else ""
                issues.append(Issue(ref, "(record)", "json_invalid", f"JSON 解析失败：{exc}{where}", "检查引号、逗号、括号；必须一行一个完整 ASCII JSON 对象，不能用单引号/注释/尾逗号/NaN"))
                continue
            records.append(RawRecord(ref, obj))
        if not text.strip():
            issues.append(Issue(Ref(display, 1, None), "(file)", "empty_file", "文件为空，不含任何词条", "每行放一个词条对象；空批次不要提交校验"))
    else:
        try:
            root = _loads_strict(text)
        except (json.JSONDecodeError, ValueError) as exc:
            line = getattr(exc, "lineno", 1)
            col = getattr(exc, "colno", None)
            where = f"（第 {line} 行{f'第 {col} 列' if col else ''}）"
            issues.append(Issue(Ref(display, 1, None), "(file)", "json_invalid", f"JSON 解析失败：{exc}{where}", "检查引号、逗号、括号；不允许注释、尾逗号或重复键"))
            return []
        if not isinstance(root, list):
            issues.append(Issue(Ref(display, 1, None), "(root)", "json_root", "JSON 文件的根必须是数组", "用 [...] 包住词条对象，或改存 .jsonl（每行一个对象）"))
            return []
        if not root:
            issues.append(Issue(Ref(display, 1, None), "(file)", "empty_file", "JSON 数组为空，不含任何词条", "至少提交一个词条或不要提交空批次"))
        for index, obj in enumerate(root):
            records.append(RawRecord(Ref(display, None, index), obj))
    return records


def check_cross_records(items: list[tuple[Ref, Any]], issues: list[Issue]) -> None:
    words_seen: dict[tuple[str, str], Ref] = {}
    seq_seen: dict[tuple[str, str, int], Ref] = {}
    book_groups: dict[tuple[str, str], list[tuple[int, Ref]]] = defaultdict(list)
    book_has_dup: set[tuple[str, str]] = set()
    for ref, rec in items:
        if not isinstance(rec, dict):
            continue
        lang = rec.get("lang")
        if not isinstance(lang, str) or lang not in LANGS:
            continue
        word = rec.get("word")
        shareable = False
        if isinstance(word, str) and word.strip() and word == word.strip():
            if lang in LATIN_LANGS:
                # 拉丁语种允许通用词条内的单个空格（词组），其余空白字符仍视为无效词头
                shareable = not any(c.isspace() and c != " " for c in word)
            elif lang == "ko":
                shareable = True
            else:
                shareable = not any(c.isspace() for c in word)
        if shareable:
            key = (lang, _norm_key(lang, word))
            if key in words_seen:
                prev = words_seen[key]
                issues.append(Issue(ref, "word", "duplicate_word", f"词头 {word!r} 与 {prev.locator()} 重复（同语种规范化后必须唯一）", "同一语言每个词头只保留一条词条；不同词书也须合并为一个词条或拆批由项目分配，不要重复交同词。"))
            else:
                words_seen[key] = ref
        book_id = rec.get("book_id")
        seq = rec.get("seq")
        if isinstance(book_id, str) and BOOK_ID_RE.match(book_id) and isinstance(seq, int) and not isinstance(seq, bool) and seq >= 1:
            bkey = (lang, book_id)
            if (bkey, seq) in seq_seen:
                prev = seq_seen[(bkey, seq)]
                issues.append(Issue(ref, "seq", "duplicate_seq", f"{lang}/{book_id} 的 seq={seq} 与 {prev.locator()} 重复", "同一本词书 seq 必须唯一；重新按词书内最终顺序编号。"))
                book_has_dup.add(bkey)
            else:
                seq_seen[(bkey, seq)] = ref
            book_groups[bkey].append((seq, ref))
    for (lang, book_id), rows in sorted(book_groups.items()):
        if (lang, book_id) in book_has_dup:
            continue
        rows_sorted = sorted(rows, key=lambda x: x[0])
        values = [s for s, _ in rows_sorted]
        expected = list(range(1, len(values) + 1))
        if values != expected:
            first_ref = rows_sorted[0][1]
            issues.append(Issue(first_ref, "seq", "seq_not_contiguous", f"{lang}/{book_id} 的 seq 须从 1 开始连续无重复；本批实际为 {values[:20]}{'...' if len(values) > 20 else ''}，应为 {expected[:20]}{'...' if len(expected) > 20 else ''}", "每一本词书提交完整连续批次（seq=1..N），同一词书不要分散为多个互不相关的残缺批次；排序按教学目标顺序而非字母序。"))


def load_and_validate(inputs: list[str], expected_lang: str) -> tuple[list[Issue], list[EntryResult], dict[str, int]]:
    files, problems = collect_paths(inputs)
    issues: list[Issue] = []
    items: list[tuple[Ref, Any]] = []
    results: list[EntryResult] = []
    for problem in problems:
        issues.append(Issue(Ref("(命令行)", None, None), "path", "path_error", problem, "传入一个或多个存在的 .jsonl/.json 文件或目录"))
    for path in files:
        raw_records = parse_file(path, issues)
        for raw in raw_records:
            rec = raw.obj
            ref = raw.ref
            if isinstance(rec, dict) and isinstance(rec.get("word"), str) and rec.get("word", "").strip():
                ref.word = rec["word"]
            declared = rec.get("lang") if isinstance(rec, dict) else None
            stat_lang = declared if isinstance(declared, str) and declared in LANGS else "unknown"
            before = len(issues)
            add = Recorder(issues).for_ref(ref)
            validate_record(rec, expected_lang, add)
            results.append(EntryResult(ref, stat_lang, ref.word, [i.code for i in issues[before:]]))
            items.append((ref, rec))
    before_cross = len(issues)
    check_cross_records(items, issues)
    # 跨条目错误归属到对应词条；通过/失败以该 ref 的全部问题为准。
    for result in results:
        result.errors = [i.code for i in issues if i.ref is result.ref]
    return issues, results, {"files": len(files)}


def summarize(results: list[EntryResult], issues: list[Issue]) -> list[str]:
    lines: list[str] = []
    lines.append("校验摘要（按语种）")
    lines.append("语种    条目  通过  失败  错误")
    order = list(LANGS) + ["unknown"]
    total_e = 0
    total_fail = 0
    total_errors = len(issues)
    for lang in order:
        rows = [r for r in results if r.lang == lang]
        if not rows and lang == "unknown":
            continue
        failed = sum(1 for r in rows if r.errors)
        label = f"{lang}({LANG_NAMES[lang]})" if lang in LANG_NAMES else lang
        lines.append(f"{label:<10} {len(rows):>4}  {len(rows) - failed:>3}  {failed:>3}  {sum(len(r.errors) for r in rows):>3}")
        total_e += len(rows)
        total_fail += failed
    lines.append(f"合计       {total_e:>4}  {total_e - total_fail:>3}  {total_fail:>3}  {total_errors:>3}")
    # 按词条状态：只列失败项（成功数量已在按语种摘要给出），避免生产批次几千行刷屏。
    failed_rows = [r for r in results if r.errors]
    if failed_rows:
        lines.append("失败词条：")
        for r in failed_rows[:100]:
            lines.append(f"  [失败] {r.lang} {r.word} ({r.ref.locator()})")
        if len(failed_rows) > 100:
            lines.append(f"  ... 其余 {len(failed_rows) - 100} 条失败词条见上方问题清单")
    parse_only = total_errors - sum(len(r.errors) for r in results)
    lines.append(f"问题总数：{total_errors}（其中词条外/解析问题 {max(0, parse_only)}）；失败词条数：{total_fail}")
    return lines


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="六语种外部单词内容（JSONL / JSON 数组）只读校验器，按语种与词条输出可操作问题。")
    parser.add_argument("paths", nargs="+", help="一个或多个 .jsonl/.json 文件或目录（目录递归扫描 .jsonl/.json）")
    parser.add_argument("--lang", choices=list(LANGS) + ["all"], default="all", help="期望语种（默认 all）；自动检测每条目标语证据并与声明/此参数比对")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    issues, results, meta = load_and_validate(args.paths, args.lang)
    if meta["files"] == 0:
        for issue in issues:
            print(issue.format())
        print("错误：没有可校验的输入文件。", file=sys.stderr)
        return 2
    for issue in issues:
        print(issue.format())
    for line in summarize(results, issues):
        print(line)
    return 1 if issues else 0


def _configure_stdio() -> None:
    """Keep CLI output readable as UTF-8 when Windows pipes or captures stdout."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is None:
            continue
        try:
            reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError, OSError):
            pass


if __name__ == "__main__":
    _configure_stdio()
    sys.exit(main())
