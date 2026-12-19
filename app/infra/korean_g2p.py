# -*- coding: utf-8 -*-
"""Small Hangul pronunciation helper for pronunciation evidence.

The phonological rules and table are adapted from g2pkk 0.1.2
(https://github.com/harmlessman/g2pkk, originally g2pK by Kyubyong Park),
Apache License 2.0 — see resources/licenses/g2pkk-APACHE-2.0.txt.

Only the deterministic Hangul rules are kept; no morphological tagger, English
transliteration, NLTK download, or external process is required. This is a
reference reading tool, not a complete linguistic dictation authority.
"""
from __future__ import annotations

import re
from pathlib import Path

_CHO = "ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑᄒ"
_JUNG = "ᅡᅢᅣᅤᅥᅦᅧᅨᅩᅪᅫᅬᅭᅮᅯᅰᅱᅲᅳᅴᅵ"
_JONG = ["", "ᆨ", "ᆩ", "ᆪ", "ᆫ", "ᆬ", "ᆭ", "ᆮ", "ᆯ", "ᆰ", "ᆱ", "ᆲ", "ᆳ", "ᆴ", "ᆵ", "ᆶ", "ᆷ", "ᆸ", "ᆹ", "ᆺ", "ᆻ", "ᆼ", "ᆽ", "ᆾ", "ᆿ", "ᇀ", "ᇁ", "ᇂ"]
_COMPAT_JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"]
_TO_COMPAT = dict(zip(_CHO, "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"))
_TO_COMPAT.update(dict(zip(_JUNG, "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ")))
_TO_COMPAT.update(dict(zip(_JONG, _COMPAT_JONG)))
_COMPAT_CHO = {c: i for i, c in enumerate("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ")}
_COMPAT_JUNG = {c: i for i, c in enumerate("ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ")}
_COMPAT_JONG_LIST = _COMPAT_JONG
_COMPAT_JONG = {c: i for i, c in enumerate(_COMPAT_JONG_LIST) if c}
_C = {c: c for c in _CHO}
_C.update(_TO_COMPAT)
_V = {c: c for c in _JUNG}
_V.update(_TO_COMPAT)


def h2j(text: str) -> str:
    """Decompose Hangul syllables / compatibility jamo into conjoining jamo."""
    out: list[str] = []
    for ch in text:
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            x = code - 0xAC00
            out.extend((_CHO[x // 588], _JUNG[(x % 588) // 28], _JONG[x % 28]))
        else:
            out.append(_C.get(ch, _V.get(ch, ch)))
    return "".join(out)


def _compose(letters: str) -> str:
    """Rebuild conjoining jamo as Hangul syllables (a zero onset is added)."""
    letters = re.sub("(^|[^\u1100-\u1112])([\u1161-\u1175])", r"\1ᄋ\2", letters)
    out: list[str] = []
    i = 0
    n = len(letters)
    while i < n:
        c = letters[i]
        if c in _CHO and i + 1 < n and letters[i + 1] in _JUNG:
            c0 = _CHO.index(c)
            c1 = _JUNG.index(letters[i + 1])
            if i + 2 < n and letters[i + 2] in _JONG and _JONG.index(letters[i + 2]) > 0:
                c2 = _JONG.index(letters[i + 2])
                out.append(chr(0xAC00 + c0 * 588 + c1 * 28 + c2))
                i += 3
                continue
            out.append(chr(0xAC00 + c0 * 588 + c1 * 28))
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def _load_table():
    path = Path(__file__).resolve().parent / "data" / "korean_g2p_table.csv"
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    onsets = lines[0].split(",")
    table: list[tuple[str, str]] = []
    for line in lines[1:]:
        cols = line.split(",")
        coda = cols[0]
        for i, onset in enumerate(onsets):
            if i == 0 or i >= len(cols):
                continue
            cell = cols[i]
            if not cell:
                continue
            if "(" in cell:
                cell = cell.split("(")[0]
            table.append((f"{coda}{onset}", cell))
    return table


_TABLE = _load_table()

_LINK1 = [("ᆨᄋ", "ᄀ"), ("ᆩᄋ", "ᄁ"), ("ᆫᄋ", "ᄂ"), ("ᆮᄋ", "ᄃ"), ("ᆯᄋ", "ᄅ"), ("ᆷᄋ", "ᄆ"), ("ᆸᄋ", "ᄇ"), ("ᆺᄋ", "ᄉ"), ("ᆻᄋ", "ᄊ"), ("ᆽᄋ", "ᄌ"), ("ᆾᄋ", "ᄎ"), ("ᆿᄋ", "ᄏ"), ("ᇀᄋ", "ᄐ"), ("ᇁᄋ", "ᄑ")]
_LINK2 = [("ᆪᄋ", "ᆨᄊ"), ("ᆬᄋ", "ᆫᄌ"), ("ᆰᄋ", "ᆯᄀ"), ("ᆱᄋ", "ᆯᄆ"), ("ᆲᄋ", "ᆯᄇ"), ("ᆳᄋ", "ᆯᄊ"), ("ᆴᄋ", "ᆯᄐ"), ("ᆵᄋ", "ᆯᄑ"), ("ᆹᄋ", "ᆸᄊ")]
_LINK4 = [("ᇂᄋ", "ᄋ"), ("ᆭᄋ", "ᆫ"), ("ᆶᄋ", "ᄅ")]
_RIEUL = [("ᆯ걸", "ᆯ껄"), ("ᆯ밖에", "ᆯ빠께"), ("ᆯ세라", "ᆯ쎄라"), ("ᆯ수록", "ᆯ쑤록"), ("ᆯ지라도", "ᆯ찌라도"), ("ᆯ지언정", "ᆯ찌언정"), ("ᆯ진대", "ᆯ찐대")]


def pronounce(text: str) -> str:
    """Return the standard-reading Hangul of Korean text (best effort)."""
    # Punctuation and spaces break pronunciation units; non-Hangul tokens are
    # left out and can't score. Never apply cross-word assimilation rules.
    clean = "".join(ch if ("\uac00" <= ch <= "\ud7a3" or ch in " \t\n") else " " for ch in str(text or ""))
    return " ".join(_pronounce_word(w) for w in clean.split())


def _pronounce_word(word: str) -> str:
    inp = h2j(word)
    # Special rules (vowels, palatalization, ㄴ insertion only before /P etc.).
    inp = re.sub("([ᄌᄍᄎ])ᅧ", r"\1ᅥ", inp)
    inp = re.sub("([ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄌᄍᄎᄏᄐᄑᄒ])ᅴ", r"\1ᅵ", inp)
    inp = re.sub("([그])ᆮᄋ", r"\1ᄉ", inp)
    inp = re.sub("([으])[ᆽᆾᇀᇂ]ᄋ", r"\1ᄉ", inp)
    inp = re.sub("([으])[ᆿ]ᄋ", r"\1ᄀ", inp)
    inp = re.sub("([으])[ᇁ]ᄋ", r"\1ᄇ", inp)
    inp = re.sub("ᆮᄋ([ᅵᅧ])", r"ᄌ\1", inp)
    inp = re.sub("ᇀᄋ([ᅵᅧ])", r"ᄎ\1", inp)
    inp = re.sub("ᆴᄋ([ᅵᅧ])", r"ᆯᄎ\1", inp)
    inp = re.sub("ᆮᄒ([ᅵ])", r"ᄎ\1", inp)
    for a, b in _RIEUL:
        inp = inp.replace(a, b)
    for a, b in _TABLE:
        inp = re.sub(a, b, inp)
    for pairs in (_LINK1, _LINK2, _LINK4):
        for a, b in pairs:
            inp = inp.replace(a, b)
    return _compose(inp)


def jamo_sequence(text: str) -> list[str]:
    """Flatten Hangul syllables/readings into compatibility jamo (for the model)."""
    out: list[str] = []
    for ch in str(text or ""):
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            x = code - 0xAC00
            c0, rem = divmod(x, 588)
            c1, c2 = divmod(rem, 28)
            out.append(_TO_COMPAT[_CHO[c0]])
            out.append(_TO_COMPAT[_JUNG[c1]])
            if c2:
                out.append(_COMPAT_JONG_LIST[c2])
        elif ch in _COMPAT_CHO or ch in _COMPAT_JUNG or ch in _COMPAT_JONG or ch in "ㄳㄵㄶㄹㄺㄻㄼㄽㄾㄿㅀㅄ":
            out.append(ch)
    return out


def reading_jamo(text: str) -> list[str]:
    return jamo_sequence(pronounce(text))
