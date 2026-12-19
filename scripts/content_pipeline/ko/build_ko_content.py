# -*- coding: utf-8 -*-
"""Build the Korean runtime content bundle (web/framework/languages/ko-content.js).

Owned Korean pipeline. Inputs (read-only):
  * base catalogue snapshot `main:app/modules/learning/data_ko_books.json`
    (Krdict graded words + authored/legacy phrases, grammar, readings);
  * cached Krdict parquet at scripts/content_pipeline/ja_ko/.cache/krdict_hf_train.parquet
    (한국어기초사전, CC BY-SA 2.0 대한민국, via HF mirror hac541309/basic_korean_dict).

Enrichment is field-by-field from source rows: POS, pronunciation, 활용, Chinese/English
counterparts, example sentences and 유의어 relations. Nothing is machine-translated or
invented here. Run from the repository root:
  PYTHONUTF8=1 .venv/Scripts/python.exe scripts/content_pipeline/ko/build_ko_content.py
"""
from __future__ import annotations

import gzip
import base64
import json
import re
import subprocess
import sys
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / "scripts/content_pipeline/ja_ko/.cache"
PARQUET = CACHE / "krdict_hf_train.parquet"
OUT = ROOT / "web/framework/languages/ko-content.js"
REPORT = ROOT / ".lang-dev/ko/content-report.json"

POS_ALLOWED = {"명사", "동사", "형용사", "부사", "대명사", "수사", "감탄사", "관형사"}
POS_MAP = {
    "명사": "noun", "동사": "verb", "형용사": "adj", "부사": "adv",
    "대명사": "pron", "수사": "num", "감탄사": "interj", "관형사": "det",
}
REAL_KEYS = [
    "표제어", "구분", "품사", "어휘 등급", "고유어 여부", "뜻풀이",
    "중국어 대역어 뜻풀이", "중국어 대역어", "일본어 대역어 뜻풀이", "타이어 대역어",
    "타이어 대역어 뜻풀이", "프랑스어 대역어 뜻풀이", "프랑스어 대역어", "영어 대역어 뜻풀이",
    "영어 대역어", "일본어 대역어", "아랍어 대역어 뜻풀이", "아랍어 대역어",
    "스페인어 대역어 뜻풀이", "스페인어 대역어", "베트남어 대역어 뜻풀이", "베트남어 대역어",
    "몽골어 대역어 뜻풀이", "몽골어 대역어", "러시아어 대역어 뜻풀이", "러시아어 대역어",
    "인도네시아어 대역어 뜻풀이", "인도네시아어 대역어", "용례", "발음", "원어", "문형",
    "관련어", "활용", "파생어", "의미 범주", "주제 및 상황 범주", "의미 참고", "다중 매체 정보",
    "부표제어", "부표제어 뜻풀이", "부표제어 용례", "부표제어 문형", "부표제어 관련어",
    "부표제어 문형 참고", "부표제어 의미 참고", "부표제어 전체 참고",
    "중국어 부표제어 대역어", "중국어 부표제어 대역어 뜻풀이",
    "베트남어 부표제어 대역어", "베트남어 부표제어 대역어 뜻풀이",
    "영어 부표제어 대역어", "영어 부표제어 대역어 뜻풀이",
    "인도네시아어 부표제어 대역어", "인도네시아어 부표제어 대역어 뜻풀이",
    "타이어 부표제어 대역어", "타이어 부표제어 대역어 뜻풀이",
    "스페인어 부표제어 대역어", "스페인어 부표제어 대역어 뜻풀이",
    "프랑스어 부표제어 대역어", "프랑스어 부표제어 대역어 뜻풀이",
    "일본어 부표제어 대역어", "일본어 부표제어 대역어 뜻풀이",
    "아랍어 부표제어 대역어", "아랍어 부표제어 대역어 뜻풀이",
    "러시아어 부표제어 대역어", "러시아어 부표제어 대역어 뜻풀이",
    "몽골어 부표제어 대역어", "몽골어 부표제어 대역어 뜻풀이",
    "전체 참고", "검색용 이형태",
]
KEY_PAT = re.compile(
    r"(?:^|, )(" + "|".join(re.escape(k) for k in sorted(REAL_KEYS, key=len, reverse=True)) + r"): "
)
TARGET = {"표제어", "구분", "품사", "발음", "활용", "어휘 등급", "용례", "중국어 대역어", "영어 대역어", "관련어", "뜻풀이"}
KRF = str.maketrans("０１２３４５６７８９", "0123456789")


def clean_gloss(raw: str, lang: str) -> str:
    v = (raw or "").strip()
    if not v or v.startswith("(") or "无对应" in v or v.lower().startswith("(no"):
        return ""
    # Krdict uses ~ for the headword placeholder; keep the learner-facing text readable.
    v = v.replace("~", "").strip()
    if lang == "zh":
        v = re.split(r"[；;]", v)[0].strip().strip("，,。 ")
        parts = [p.strip() for p in re.split(r"[，,]", v) if p.strip()]
        out = "，".join(parts[:3])
        return out[:38]
    v = re.sub(r"^to\s+", "", v, flags=re.I).strip().rstrip(". ")
    parts = [p.strip() for p in re.split(r"[;；]", v) if p.strip()]
    out = "; ".join(parts[:2])
    return out[:68]


def parse_fields(line: str) -> dict:
    matches = list(KEY_PAT.finditer(line))
    out = {}
    for i, m in enumerate(matches):
        key = m.group(1)
        if key not in TARGET or key in out:
            continue
        end = matches[i + 1].start() if i + 1 < len(matches) else len(line)
        out[key] = line[m.end():end].rstrip(", ")
    return out


def pick_sentence(raw: str) -> str:
    for line in (raw or "").split("\n"):
        if not line.startswith("<문장> "):
            continue
        sent = line[len("<문장> "):].strip()
        if 10 <= len(sent) <= 90 and "<" not in sent and ">" not in sent:
            return sent
    return ""


def main():
    t0 = time.time()
    raw = subprocess.run(
        ["git", "show", "main:app/modules/learning/data_ko_books.json"],
        cwd=str(ROOT), stdout=subprocess.PIPE, check=True,
    ).stdout
    data = json.loads(raw.decode("utf-8"))
    heads = set()
    for g in data["vocabulary"]:
        for w in g["words"]:
            heads.add(w["text"])

    sys.path.insert(0, str(CACHE / "pylibs"))
    import pyarrow.parquet as pq
    lines = pq.read_table(str(PARQUET), columns=["text"])["text"].to_pylist()

    rows_by_head: dict[str, list[dict]] = defaultdict(list)
    for line in lines:
        # Fast pre-filter before running the field regex.
        m = re.search(r"(?:^|, )표제어: ([^,]+), 구분: ([^,]+),", line)
        if not m or m.group(2) != "단어":
            continue
        head = m.group(1).strip()
        if head not in heads:
            continue
        f = parse_fields(line)
        if f.get("품사") not in POS_ALLOWED:
            continue
        rows_by_head[head].append(f)

    stats = {"heads": len(heads), "rows": 0, "multi_pos": 0, "with_pron": 0, "with_forms": 0,
             "with_means_detail": 0, "with_syn": 0, "with_en": 0, "with_noun_note": 0}

    def enrich(x: dict) -> dict:
        head = x["text"]
        rows = rows_by_head.get(head, [])
        stats["rows"] += len(rows)
        # Prefer the row that produced the base catalogue entry (same cleaned glosses),
        # then rows with both Chinese and English counterparts.
        def score(f):
            zh = clean_gloss(f.get("중국어 대역어", ""), "zh")
            en = clean_gloss(f.get("영어 대역어", ""), "en")
            return (0 if zh and zh in x.get("zh", "") else 1,
                    0 if en and (en in x.get("en", "") or x.get("en", "") in en) else 1,
                    0 if zh and en else 1)
        ordered = sorted(rows, key=score)
        primary = ordered[0] if ordered else {}
        pos = POS_MAP.get(primary.get("품사", ""), "")
        if not pos and rows:
            counts = defaultdict(int)
            for f in rows:
                counts[POS_MAP.get(f.get("품사", ""), "")] += 1
            pos = max(counts, key=counts.get) or ""
        all_pos = {POS_MAP.get(f.get("품사", ""), "") for f in rows}
        all_pos.discard("")
        if len(all_pos) > 1:
            stats["multi_pos"] += 1

        pron = ""
        forms_raw = ""
        for f in ([primary] + ordered[1:]):
            if not pron and f.get("발음"):
                pron = f["발음"].split("/")[0].strip()
            if not forms_raw and f.get("활용"):
                forms_raw = f["활용"].strip()
        if pron:
            stats["with_pron"] += 1
        pron_clean = pron.replace("ː", "").replace(":", "").strip()
        reading = x["roman"]
        if pron_clean and pron_clean != head:
            reading += " · [" + pron_clean + "]"

        # Senses: group by POS in first-seen order; keep source Chinese + English counterparts.
        senses = []
        seen = set()
        per_pos = defaultdict(int)
        for f in ordered:
            p = POS_MAP.get(f.get("품사", ""), "")
            if not p:
                continue
            zh = clean_gloss(f.get("중국어 대역어", ""), "zh")
            en = clean_gloss(f.get("영어 대역어", ""), "en")
            if not zh and not en:
                continue
            key = (p, zh, en)
            if key in seen:
                continue
            if per_pos[p] >= 4:
                continue
            seen.add(key)
            per_pos[p] += 1
            senses.append({"pos": p, "zh": zh, "en": en, "korean": f.get("품사", ""), "example": pick_sentence(f.get("용례", "")), "meaningKo": (f.get("뜻풀이", "") or "").strip()[:120]})
        means = []
        pos_total = defaultdict(int)
        for s in senses:
            pos_total[s["pos"]] += 1
        pos_seen = defaultdict(int)
        for s in senses:
            pos_seen[s["pos"]] += 1
            korean = s["korean"]
            if pos_total[s["pos"]] > 1:
                idx = "①②③④⑤⑥⑦⑧⑨"[pos_seen[s["pos"]] - 1]
            else:
                idx = ""
            label = korean + idx
            parts = []
            if s["zh"]:
                parts.append(s["zh"])
            if s["en"]:
                parts.append("EN: " + s["en"])
            if parts:
                means.append([label, " · ".join(parts)])
        if means:
            stats["with_means_detail"] += 1
        if any(s["en"] for s in senses):
            stats["with_en"] += 1

        # Examples: primary base example (with human/authored translation when present)
        # plus up to two original Krdict sentences drawn from other enriched senses.
        ex = []
        if x.get("example"):
            ex.append([x["example"], x.get("example_zh") or ""])
        for s in senses:
            if len(ex) >= 3:
                break
            if s["example"] and all(s["example"] != e[0] for e in ex):
                ex.append([s["example"], ""])

        forms = None
        forms_kind = ""
        forms_note = ""
        if forms_raw and pos in ("verb", "adj"):
            forms = {"ko_forms": forms_raw.rstrip(", ")}
            stats["with_forms"] += 1
        elif not pos:
            forms_kind = ""
            forms_note = ""
        elif pos == "noun":
            forms_kind = "noun"
            forms_note = "名词无活用"
            stats["with_noun_note"] += 1
        else:
            forms_kind = "other"
            forms_note = "该词性无活用"

        # Synonyms explicitly listed by Krdict 관련어 as 유의어.
        syns = []
        for f in rows:
            for s in re.findall(r"유의어\s+([가-힣]{1,8})", f.get("관련어", "")):
                if s != head and s not in syns:
                    syns.append(s)
        syn = [[s, "（Krdict 유의어）", s] for s in syns[:4]]
        if syn:
            stats["with_syn"] += 1

        extra = {
            "ex": ex,
            "ph": [],
            "syn": syn,
            "means": means or None,
            "pron": pron_clean,
            "reading": reading,
            "kana": "",
            "posDetail": sorted({s["pos"] for s in senses}),
            "exampleEn": x.get("en", ""),
            "forms": forms,
            "formsKind": forms_kind,
            "formsProvenance": "来源：Krdict「활용」字段原文（국립국어원），未逐条人工核验。" if forms else "",
            "formsNote": forms_note,
            "pitch": [],
            "synSource": "Krdict 관련어（유의어）",
            "phKind": "",
            "synonymSource": "Krdict 관련어（유의어）" if syn else "",
            "provenance": "词性、多义项中英对译、발음、활용、例句与유의어：한국어기초사전 Krdict（CC BY-SA 2.0 대한민국，HF 镜像）；中英对译为词典机读对译，未逐条人工核验；罗马字：原词库按发音规则转写（未逐条人工核验）；例句译文 Krdict 未提供。"
        }
        out = dict(x)
        out["pos"] = pos
        out["roman"] = x["roman"]
        out["reading"] = x.get("reading") or reading
        out["posDetail"] = sorted({s["pos"] for s in senses})
        out["forms"] = forms
        out["formsKind"] = forms_kind
        out["formsNote"] = forms_note
        out["pron"] = pron_clean
        out["means"] = means
        out["ex"] = ex
        out["syn"] = syn
        # Keep base fields for offline auditing but do not duplicate extra payload in the runtime.
        return {"text": head, "roman": x["roman"], "zh": x["zh"], "en": x.get("en", ""), "example": x.get("example", ""), "example_zh": x.get("example_zh", ""),
                "pos": pos, "reading": reading, "pron": pron_clean, "means": means, "ex": ex, "syn": syn, "forms": forms,
                "formsKind": forms_kind, "formsNote": forms_note,
                "formsProvenance": ("来源：Krdict「활용」字段原文（국립국어원），未逐条人工核验。" if forms else "")}

    for g in data["vocabulary"]:
        g["words"] = [enrich(w) for w in g["words"]]

    # Authored grammar proofreading (base catalogue text is inherited read-only
    # from main). Keep the inherited lesson sequence and quizzes, but correct
    # explanations/examples that misstated the pattern or sounded unnatural.
    # Each entry is matched by its original title and asserted below so a base
    # update cannot silently drop a correction.
    grammar_fixes = {
        "은/는 vs 이/가": {
            "examples": [
                {"text": "저는 학생이에요. 민수 씨가 선생님이에요.", "zh": "我是学生。民秀是老师。"},
                {"text": "오늘은 날씨가 좋아요. 어제는 날씨가 나빴어요.", "zh": "今天天气好。昨天天气不好。"},
            ],
        },
        "动词敬语形 -아요/-어요": {
            "desc": "口语敬语现在时：词干末元音为 ㅏ/ㅗ 时接 -아/어，其余接 -어/어，하다 变 해요；如 가다→가요、먹다→먹어요、공부하다→공부해요。",
        },
        "이에요/예요 与 입니다": {
            "desc": "名词有收音（辅音结尾）用 이에요（학생이에요），无收音（元音结尾）用 예요（의사예요）；正式用 입니다。",
        },
        "现在时 아요/어요/해요": {
            "desc": "词干末元音为 ㅏ/ㅗ 时接 -아/어（ㅏ 与 아 常缩合为 ㅏ：가다→가요；ㅗ 与 아 缩合为 와：오다→와요），其余接 -어/어（먹다→먹어요），하다 变 해요（공부해요）。",
        },
        "否定 안 / 못 / -지 않다": {
            "examples": [
                {"text": "저는 오늘 학교에 안 가요. 그리고 집에서 쉬어요.", "zh": "我今天不去学校。然后在家休息。"},
                {"text": "저는 매운 음식을 못 먹어요. 그래서 맵지 않은 국물을 먹어요.", "zh": "我不能吃辣的食物。所以我喝不辣的汤。"},
            ],
        },
        "-(으)면 좋겠다：希望……": {
            "title_en": "-(eu)myeon johgessda: I wish, it would be nice if",
            "desc": "动词或形容词词干 + -(으)면 좋겠다 表示说话人希望某种情况发生或实现（有收音用 으면，无收音用 면），语气比直接说 원해요 更柔和、更自然。",
            "examples": [
                {"text": "시험이 빨리 끝나면 좋겠어요.", "zh": "希望考试快点结束。"},
                {"text": "내일 날씨가 맑으면 좋겠어요.", "zh": "希望明天天气晴朗。"},
            ],
        },
        "-아/어도 / -더라도：即使……也": {
            "examples": [
                {"text": "아무리 바쁘더라도 식사는 꼭 해야 해요.", "zh": "再怎么忙也一定要吃饭。"},
                {"text": "힘들어도 포기하지 않을 거예요.", "zh": "即使辛苦，我也不会放弃。"},
            ],
        },
        "-았/었어야 했는데：本该……却……": {
            "desc": "动词词干 + 았/었어야 했는데（按词干元音选 았/었）表示过去本应该做某事却没有做，带有后悔、遗憾的语气；-는데 引出与预期不同的现实。",
        },
    }
    fixed_titles = set()
    for lesson in data["grammar"]:
        fix = grammar_fixes.get(lesson.get("title"))
        if fix:
            lesson.update(fix)
            fixed_titles.add(lesson["title"])
    missing_fixes = sorted(set(grammar_fixes) - fixed_titles)
    if missing_fixes:
        raise RuntimeError("Korean grammar corrections no longer match base titles: " + ", ".join(missing_fixes))

    # Stage labels must describe what each textbook actually contains. The
    # legacy catalogue labelled the books A0–A1 / A2 / B1, but its own reading
    # levels and grammar topics place them at A1–A2, A2–B1 and B1–B2. These are
    # content-calibrated CEFR spans (starter: A1/A2 readings + basic grammar;
    # foundation: 5 review + 10 new A2–B1 topics + six B1 readings; practical:
    # 14 B1–B2 topics + six B2 readings), not an official TOPIK/CEFR certificate.
    textbook_stage_overrides = {
        "ko-starter": {
            "stage": "入门 · A1–A2", "stage_en": "Starter · A1–A2",
            "desc": "入门教材（A1–A2）：从辅音元音、收音连音和问候点餐开始，先学会拼读；收录 Krdict 初级词汇，配 12 条基础语法（助词、敬语现在/过去时、存在与连接）与 6 篇 A1–A2 短阅读。",
            "desc_en": "Starter textbook (A1–A2): Hangul sounds, batchim and greetings; Krdict beginner vocabulary with 12 basic grammar lessons and 6 A1–A2 short readings.",
        },
        "ko-foundation": {
            "stage": "基础 · A2–B1", "stage_en": "Foundation · A2–B1",
            "desc": "基础教材（A2–B1）：先复习并深化入门语法，再学定语形、原因、条件、愿望、尝试、名词化、目的、变化、可能与义务等 A2–B1 语法；收录 Krdict 中级词汇，配 15 条语法与 6 篇 B1 阅读。",
            "desc_en": "Foundation textbook (A2–B1): review and deepen basic grammar, then learn A2–B1 topics; Krdict intermediate vocabulary with 15 grammar lessons and 6 B1 readings.",
        },
        "ko-practical": {
            "stage": "进阶 · B1–B2", "stage_en": "Practical · B1–B2",
            "desc": "进阶教材（B1–B2）：学习将来时、否定、推测与委婉、间接疑问、使役与指示、经历、背景转折、让步、递进与状态保持等 B1–B2 语法；收录 Krdict 高级词汇，配 14 条语法与 6 篇 B2 阅读。",
            "desc_en": "Practical textbook (B1–B2): future, negation, conjecture, indirect questions, causative and advanced connectors; Krdict advanced vocabulary with 14 grammar lessons and 6 B2 readings.",
        },
    }
    for book in data["books"]:
        if book.get("id") in textbook_stage_overrides:
            book.update(textbook_stage_overrides[book["id"]])

    # Source-grounded POS collections. Krdict exposes a primary part of speech
    # for every enriched headword; these five books are disjoint rule-based
    # selections over that field (not an official TOPIK list and not manually
    # reviewed word by word). Together with the three graded textbooks and the
    # all-in-one book they give Korean the same nine-book depth as Japanese.
    pos_books = [
        ("ko-nouns", "韩语核心 · 名词专项", "Korean Core · Nouns", ["noun"], "按 Krdict 主词性筛选的名词，覆盖人物、事物与抽象概念。属按词典词性规则编排，非考级官方词表；释义来自词典对译，未逐条人工核验。"),
        ("ko-verbs", "韩语核心 · 动词专项", "Korean Core · Verbs", ["verb"], "按 Krdict 主词性筛选的动词，可配合词典活用、发音、例句与近义词集中复习。属按词典词性规则编排，非考级官方词表；未逐条人工核验。"),
        ("ko-adjectives", "韩语核心 · 形容词专项", "Korean Core · Adjectives", ["adj"], "按 Krdict 主词性筛选的形容词，集中复习性质、状态与描写表达。属按词典词性规则编排，非考级官方词表；活用与释义未逐条人工核验。"),
        ("ko-adverbs", "韩语核心 · 副词专项", "Korean Core · Adverbs", ["adv"], "按 Krdict 主词性筛选的副词，集中复习程度、时间、频率与方式修饰语。属按词典词性规则编排，非考级官方词表；未逐条人工核验。"),
        ("ko-function", "韩语核心 · 功能词与感叹", "Korean Core · Function Words & Interjections", ["num", "pron", "det", "interj"], "按 Krdict 主词性筛选的数词、代词、冠形词与感叹词，覆盖数量、指代、修饰与会话语气。属按词典词性规则编排，非考级官方词表；未逐条人工核验。"),
    ]
    existing_ids = {b["id"] for b in data["books"]}
    for bid, title, title_en, parts, desc in pos_books:
        if bid in existing_ids:
            continue
        data["books"].append({
            "id": bid, "title": title, "title_en": title_en,
            "stage": "专项 · 词性", "stage_en": "Skill · Part of speech",
            "desc": desc, "desc_en": "Rule-based collection selected from Krdict primary part-of-speech metadata; not an official exam list; not manually verified word by word.",
            "vocabOnly": True,
            "filters": {"alphabet": [], "pronunciation": [], "vocab_groups": [], "vocab_pos": parts,
                        "phrases": [], "grammar": [], "readings": []},
        })
    data["stats"]["pos_books"] = {bid: sum(1 for g in data["vocabulary"] for w in g["words"] if w.get("pos") in parts)
                                  for bid, _title, _title_en, parts, _desc in pos_books}

    data["provenance"] = {
        "base": "Legacy DeepSpace Korean starters + Krdict graded vocabulary (main v0.2.5 catalogue, CC BY-SA 4.0 compilation)",
        "krdict": "한국어기초사전 via HF hac541309/basic_korean_dict, CC BY-SA 2.0 대한민국",
        "enrichment": "POS, pronunciation, 활용, zh/en counterparts, examples, 유의어 from Krdict rows; machine-readable counterparts not manually verified; no example translations supplied by Krdict",
    }
    data["stats"]["ko_enrichment"] = stats
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz = gzip.compress(payload, compresslevel=9)
    b64 = base64.b64encode(gz).decode("ascii")
    OUT.write_text("/* Korean runtime content bundle. Generated by scripts/content_pipeline/ko/build_ko_content.py.\n"
                   " * Source data: Krdict (CC BY-SA 2.0 대한민국) + project-authored catalogue (CC BY-SA 4.0).\n"
                   " * See docs/languages/ko/content-license.md and web/framework/languages/ko-NOTICE.md. */\n"
                   "window.__DS_KO_CONTENT_B64__ = \"" + b64 + "\";\n", encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps({"stats": stats, "rawBytes": len(payload), "gzipBytes": len(gz), "b64Bytes": len(b64), "seconds": round(time.time() - t0, 1)}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"stats": stats, "rawBytes": len(payload), "gzipBytes": len(gz), "seconds": round(time.time() - t0, 1)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
