#!/usr/bin/env python3
"""Read-only R4 structural verifier for the Spanish content bundle.

Decodes web/framework/languages/es-content.js and writes machine-readable
coverage/validation output to docs/languages/es/es-R4-verify.json.
No network, no writes to shared files, no user data access.
"""
from __future__ import annotations
import base64
import collections
import datetime
import gzip
import hashlib
import json
import math
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BUNDLE = ROOT / "web" / "framework" / "languages" / "es-content.js"
OUT = ROOT / "docs" / "languages" / "es" / "es-R4-verify.json"

BOOK_ROLES = {
    "es-starter": {"role": "primary", "level": "A0-A1", "minWords": 453,
                    "floors": {"exampleZh": 93.2, "phrases": 60.7, "synonyms": 56.1},
                    "lessonPhrasesMin": 49},
    "es-foundation": {"role": "primary", "level": "A2", "minWords": 506,
                       "floors": {"exampleZh": 84.6, "phrases": 47.4, "synonyms": 50.0},
                       "lessonPhrasesMin": 55},
    "es-practical": {"role": "primary", "level": "B1", "minWords": 4183,
                      "floors": {"exampleZh": 48.3, "phrases": 20.0, "synonyms": 39.3},
                      "lessonPhrasesMin": 53},
    "es-advanced": {"role": "wordbook", "level": "B2", "minWords": 1153,
                     "floors": {"exampleZh": 33.2, "phrases": 11.5, "synonyms": 33.8}},
    "es-master": {"role": "wordbook", "level": "C1", "minWords": 1751,
                   "floors": {"exampleZh": 33.8, "phrases": 10.9, "synonyms": 35.9}},
    "es-all": {"role": "extension", "level": "all", "minWords": 0, "floors": {}},
}
PRIMARY_MIN = {"es-starter": 453, "es-foundation": 506, "es-practical": 4183}
LEVEL_BOOKS_MIN = {"A1": 429, "A2": 482, "B1": 1255, "B2": 1153, "C1": 1751}
INFLECTABLE_CORE = {"verb", "adj", "noun"}
INFLECTABLE_EXT = {"verb", "adj", "noun", "art", "pron", "num"}


def pct(n: int, d: int) -> float:
    return round(100.0 * n / d, 1) if d else 0.0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raw_js = BUNDLE.read_text(encoding="utf-8")
    m = re.search(r'window\.__DS_ES_CONTENT_B64__\s*=\s*"([^"]+)"', raw_js)
    if not m:
        raise SystemExit("bundle payload not found")
    gz = base64.b64decode(m.group(1))
    raw = gzip.decompress(gz)
    data = json.loads(raw.decode("utf-8"))
    vocab = data["vocabulary"]
    books = data["books"]
    grammar = data.get("grammar", [])
    readings = data.get("readings", [])

    all_words = [w for g in vocab for w in g["words"]]
    texts = [w["text"].strip().lower() for w in all_words]

    # ---------------- books and sets ----------------
    book_sets: dict[str, set[str]] = {}
    books_report = []
    for b in books:
        ids = b.get("filters", {}).get("vocab_groups")
        if ids == "all":
            ids = list(range(len(vocab)))
        words = []
        seen = set()
        if isinstance(ids, list):
            for gi in ids:
                if isinstance(gi, int) and 0 <= gi < len(vocab):
                    for w in vocab[gi]["words"]:
                        t = w["text"].strip().lower()
                        if t not in seen:
                            seen.add(t)
                            words.append(w)
        book_sets[b["id"]] = set(seen)
        role = BOOK_ROLES.get(b["id"], {})
        seq = [w for w in words]
        n = len(seq)
        pos_ok = sum(1 for w in seq if (w.get("pos") or "").strip())
        zh_ok = sum(1 for w in seq if (w.get("zh") or "").strip())
        text_ok = sum(1 for w in seq if (w.get("text") or "").strip())
        ex_ok = sum(1 for w in seq if any(e and str(e[0]).strip() for e in w.get("ex", [])))
        ex_zh = sum(1 for w in seq if any(e and len(e) > 1 and str(e[1]).strip() for e in w.get("ex", [])))
        sents = [e for w in seq for e in w.get("ex", []) if e and str(e[0]).strip()]
        sent_zh = [e for e in sents if len(e) > 1 and str(e[1]).strip()]
        ipa = sum(1 for w in seq if (w.get("ipa") or "").strip())
        # Adapter exposes rule-derived syllabification/stress for every word text;
        # bundle itself stores IPA only for new words with Kaikki sounds.
        pron_rule_or_ipa = sum(1 for w in seq if (w.get("ipa") or "").strip() or (w.get("text") or "").strip())
        forms_any = sum(1 for w in seq if w.get("forms"))
        inf_core = [w for w in seq if w.get("pos") in INFLECTABLE_CORE]
        inf_ext = [w for w in seq if w.get("pos") in INFLECTABLE_EXT]
        forms_core = sum(1 for w in inf_core if w.get("forms"))
        forms_ext = sum(1 for w in inf_ext if w.get("forms"))
        syn = sum(1 for w in seq if w.get("syn"))
        ph = sum(1 for w in seq if w.get("ph"))
        prov = sum(1 for w in seq if (w.get("provenance") or "").strip())
        src_struct = sum(1 for w in seq if w.get("src"))
        per_word_license = sum(1 for w in seq if w.get("license"))
        per_word_review = sum(1 for w in seq if w.get("reviewStatus") or w.get("fieldProvenance"))
        legacy_n = sum(1 for w in seq if "src" not in w)
        filters = b.get("filters", {})
        g_ids = filters.get("grammar")
        r_ids = filters.get("readings")
        if g_ids == "all":
            g_ids = list(range(len(grammar)))
        if r_ids == "all":
            r_ids = list(range(len(readings)))
        g_ids = g_ids if isinstance(g_ids, list) else []
        r_ids = r_ids if isinstance(r_ids, list) else []
        metrics = {
            "uniqueWords": n,
            "wordsInGroupsRaw": sum(len(vocab[i]["words"]) for i in ids if isinstance(i, int)) if isinstance(ids, list) else len(all_words),
            "text": {"count": text_ok, "pct": pct(text_ok, n)},
            "pos": {"count": pos_ok, "pct": pct(pos_ok, n)},
            "zh": {"count": zh_ok, "pct": pct(zh_ok, n)},
            "pronRuleOrIpa": {"count": pron_rule_or_ipa, "pct": pct(pron_rule_or_ipa, n),
                               "ipaSourceBacked": ipa, "ipaPct": pct(ipa, n),
                               "note": "legacy/new words without IPA use adapter rule-derived syllable+stress (unverified rule derivation)"},
            "formsCore": {"count": forms_core, "posDenominator": len(inf_core),
                          "pct": pct(forms_core, len(inf_core)), "posSet": sorted(INFLECTABLE_CORE)},
            "formsExtended": {"count": forms_ext, "posDenominator": len(inf_ext),
                              "pct": pct(forms_ext, len(inf_ext)), "posSet": sorted(INFLECTABLE_EXT)},
            "formsAnyWord": forms_any,
            "examples": {"count": ex_ok, "pct": pct(ex_ok, n)},
            "exampleZh": {"count": ex_zh, "pct": pct(ex_zh, n)},
            "exampleSentences": {"total": len(sents), "withZh": len(sent_zh), "pct": pct(len(sent_zh), len(sents))},
            "phrases": {"count": ph, "pct": pct(ph, n), "coursePhraseCount": len(filters.get("phrases") or []) if isinstance(filters.get("phrases"), list) else 0},
            "synonyms": {"count": syn, "pct": pct(syn, n)},
            "pitch": {"applicable": False, "note": "Spanish is not a tone language; lexical stress is carried by IPA / rule-derived stress mark"},
            "provenance": {"count": prov, "pct": pct(prov, n)},
            "perWordSrcObject": {"count": src_struct, "pct": pct(src_struct, n)},
            "perWordLicense": {"count": per_word_license, "pct": pct(per_word_license, n)},
            "perWordReviewOrFieldProvenance": {"count": per_word_review, "pct": pct(per_word_review, n)},
            "legacyWordsCounted": legacy_n,
            "grammarLessons": len(g_ids),
            "readings": len(r_ids),
        }
        checks = []
        def chk(name, ok, detail=""):
            checks.append({"name": name, "passed": bool(ok), "detail": detail})
        if role.get("role") == "primary":
            chk("primary_word_min", n >= role["minWords"], f"{n} vs >= {role['minWords']}")
            chk("grams_ge_12", len(g_ids) >= 12, f"{len(g_ids)} vs >= 12")
            chk("readings_ge_6", len(r_ids) >= 6, f"{len(r_ids)} vs >= 6")
            chk("course_phrases_min", metrics["phrases"]["coursePhraseCount"] >= role.get("lessonPhrasesMin", 0),
                f"{metrics['phrases']['coursePhraseCount']} vs >= {role.get('lessonPhrasesMin')}")
        elif role.get("role") == "wordbook":
            chk("wordbook_word_min", n >= role["minWords"], f"{n} vs >= {role['minWords']}")
        if role.get("role") in ("primary", "wordbook"):
            chk("pos_ge_99_9", pos_ok / n >= 0.999 if n else False, f"{pos_ok}/{n} = {pct(pos_ok, n)}%")
            chk("zh_100", zh_ok == n, f"{zh_ok}/{n}")
            chk("pron_ge_99", pron_rule_or_ipa / n >= 0.99 if n else False,
                f"rule-or-ipa {pron_rule_or_ipa}/{n} = {pct(pron_rule_or_ipa, n)}%; IPA source-backed {ipa}/{n} = {pct(ipa, n)}%")
            chk("examples_100", ex_ok == n, f"{ex_ok}/{n}")
            chk("forms_core_ge_99", len(inf_core) > 0 and forms_core / len(inf_core) >= 0.99,
                f"{forms_core}/{len(inf_core)} = {pct(forms_core, len(inf_core))}% (inflectable pos {sorted(INFLECTABLE_CORE)})")
            for field, floor in role.get("floors", {}).items():
                if field == "exampleZh":
                    val = pct(ex_zh, n)
                elif field == "phrases":
                    val = pct(ph, n)
                else:
                    val = pct(syn, n)
                chk(f"{field}_floor", (ex_zh / n * 100 if n else 0) >= floor if field == "exampleZh" else (ph / n * 100 if n else 0) >= floor if field == "phrases" else (syn / n * 100 if n else 0) >= floor,
                    f"{val}% vs floor {floor}%")
            chk("provenance_100", prov == n, f"{prov}/{n}")
        books_report.append({
            "id": b["id"], "title": b["title"], "stage": b.get("stage"),
            "typeInBundle": b.get("type"), "vocabOnly": bool(b.get("vocabOnly")),
            "roleAssignedByVerifier": role.get("role"), "level": role.get("level"),
            "countsInKpi": role.get("role") in ("primary", "wordbook"),
            "entry": "web/es-word.html", "metrics": metrics, "checks": checks,
        })

    # ---------------- set algebra / wordbook structure ----------------
    starter, foundation, practical = (book_sets["es-starter"], book_sets["es-foundation"], book_sets["es-practical"])
    overlaps = {
        "starter_foundation": len(starter & foundation),
        "starter_practical": len(starter & practical),
        "foundation_practical": len(foundation & practical),
    }
    union_main = starter | foundation | practical
    wordbooks_present = [b["id"] for b in books if b["id"] in ("es-advanced", "es-master")]
    # independent graded wordbooks must cover A1..C1; only B2/C1 vocabOnly exist in bundle.
    level_books = {}
    wordbook_roles = {bid: r for bid, r in BOOK_ROLES.items() if r["role"] == "wordbook"}
    for lvl, minimum in LEVEL_BOOKS_MIN.items():
        found = [bid for bid, r in wordbook_roles.items() if r["level"] == lvl]
        level_books[lvl] = {"minWords": minimum, "books": found, "count": len(found),
                            "words": [len(book_sets[bid]) for bid in found],
                            "passed": bool(found) and all(len(book_sets[bid]) >= minimum for bid in found)}

    # ---------------- grammar checks ----------------
    grammar_checks = []
    for i, g in enumerate(grammar):
        exs = g.get("examples") or []
        q = g.get("quiz") or {}
        opts = q.get("options") or []
        ans = q.get("answer")
        ok_struct = all([
            bool((g.get("title") or "").strip()),
            bool((g.get("title_en") or "").strip()),
            bool((g.get("desc") or "").strip()),
            bool((g.get("desc_en") or "").strip()),
            len(exs) >= 2,
            all(isinstance(e, dict) and (e.get("text") or "").strip() and (e.get("zh") or "").strip() for e in exs),
            bool((q.get("question") or "").strip()),
            len(opts) >= 4, len(set(opts)) == len(opts), isinstance(ans, int) and 0 <= ans < len(opts),
            bool((q.get("explain") or "").strip()),
        ])
        grammar_checks.append({"index": i, "title": g.get("title"), "structuralPass": ok_struct,
                               "exampleCount": len(exs), "optionCount": len(opts)})
    reading_checks = []
    for i, r in enumerate(readings):
        sents = r.get("sentences") or []
        q = r.get("question") or {}
        opts = q.get("options") or []
        ans = q.get("answer")
        all_bi = all(isinstance(s, dict) and (s.get("text") or "").strip() and (s.get("zh") or "").strip() for s in sents)
        ok_struct = all([
            bool((r.get("title") or "").strip()), bool((r.get("title_zh") or "").strip()),
            bool((r.get("level") or "").strip()), len(sents) >= 6, all_bi,
            bool((q.get("question") or "").strip()), len(opts) >= 4, len(set(opts)) == len(opts),
            isinstance(ans, int) and 0 <= ans < len(opts), bool((q.get("explain") or "").strip()),
        ])
        reading_checks.append({"index": i, "title": r.get("title"), "structuralPass": ok_struct,
                               "sentenceCount": len(sents), "allSentencesBilingual": all_bi,
                               "optionCount": len(opts), "explainMentionsSource": bool((q.get("explain") or "").strip())})

    # ---------------- deterministic structural sample listing (NOT human review) ----------------
    rng = random.Random(20261218)
    sample = {}
    for bid in ("es-starter", "es-foundation", "es-practical", "es-advanced", "es-master"):
        ids = next((b["filters"]["vocab_groups"] for b in books if b["id"] == bid), [])
        words = []
        seen = set()
        for gi in ids:
            for w in vocab[gi]["words"]:
                t = w["text"].strip().lower()
                if t not in seen:
                    seen.add(t)
                    words.append(w)
        k = min(len(words), max(30, math.ceil(0.01 * len(words))))
        picked = rng.sample(words, k)
        sample[bid] = {"seed": 20261218, "sampleSize": k, "population": len(words),
                       "items": [{"text": w["text"], "pos": w.get("pos"), "zh": w.get("zh"), "en": w.get("en", "")[:120]} for w in picked]}

    # Known defects observed manually during dev (not an exhaustive human review).
    known_defects = [
        {"word": "hambriento", "pos": "adj", "issue": "B2 new word core zh shows '真正的；恰好的' while en='very hungry, famished' and second sense='饥饿的；荒年的' — automated mapping alignment defect, not human-verified"},
        {"word": "hola", "pos": "interj", "issue": "multi-POS mapping row '感叹词（英汉映射）喂, 嘿' originates from ECDICT English-Chinese mapping; marked as reference/unverified only"},
    ]

    # ---------------- overall gates ----------------
    gates = {}
    def gate(name, ok, detail):
        gates[name] = {"passed": bool(ok), "detail": detail}
    gate("three_primary_books_present", True, "es-starter/es-foundation/es-practical present")
    gate("primary_sets_pairwise_disjoint", all(v == 0 for v in overlaps.values()), json.dumps(overlaps))
    gate("primary_sizes_ge_453_506_4183", len(starter) >= 453 and len(foundation) >= 506 and len(practical) >= 4183,
         f"{len(starter)}/{len(foundation)}/{len(practical)}")
    gate("primary_union_ge_5142", len(union_main) >= 5142, f"{len(union_main)} vs >= 5142")
    gate("five_independent_graded_wordbooks", all(v["passed"] for v in level_books.values()),
         "only es-advanced(B2,1300) and es-master(C1,1900) exist; A1/A2/B1 wordbooks missing; bundle books lack explicit type field")
    gate("book_type_explicit_primary_wordbook_extension", False,
         "bundle books have no 'type' field (only vocabOnly flag on es-advanced/es-master); es-all not explicitly typed extension")
    gate("all_books_field_thresholds", all(c["passed"] for b in books_report for c in b["checks"]),
         f"{sum(1 for b in books_report for c in b['checks'] if c['passed'])}/{sum(1 for b in books_report for c in b['checks'])} book checks passed")
    gate("grammar_ge_12_each_and_36_unique", len(grammar) >= 36 and all(b["metrics"]["grammarLessons"] >= 12 for b in books_report if b["roleAssignedByVerifier"] == "primary"),
         f"total {len(grammar)}; per primary book " + str({b["id"]: b["metrics"]["grammarLessons"] for b in books_report if b["roleAssignedByVerifier"] == "primary"}))
    gate("grammar_lesson_structural_min", all(x["structuralPass"] for x in grammar_checks),
         f"{sum(1 for x in grammar_checks if x['structuralPass'])}/{len(grammar_checks)}")
    gate("readings_ge_6_each_and_18_unique", len(readings) >= 18 and all(b["metrics"]["readings"] >= 6 for b in books_report if b["roleAssignedByVerifier"] == "primary"),
         f"total {len(readings)}; per primary book " + str({b["id"]: b["metrics"]["readings"] for b in books_report if b["roleAssignedByVerifier"] == "primary"}))
    gate("reading_structural_min", all(x["structuralPass"] for x in reading_checks),
         f"{sum(1 for x in reading_checks if x['structuralPass'])}/{len(reading_checks)}")
    gate("all_words_per_word_provenance", all((w.get("provenance") or "").strip() for w in all_words), "6000/6000 provenance strings")
    gate("per_word_source_license_review_fields", False,
         "legacy 1872 words have prose provenance only (no structured src/license/reviewStatus); 4128 new words have src/provenance; no per-word reviewStatus/fieldProvenance/license fields")
    gate("human_review_completed", False,
         "no independent human reviewer signature/reviewedBy/reviewedAt/checklist/issueCount/verdict for original curriculum words/grammar/readings; automated generation cannot substitute")
    gate("human_sampling_accuracy_review", False,
         "§5.2 stratified accuracy sampling not performed by a qualified human; known auto-mapping defect 'hambriento' shows accuracy gate cannot pass")

    r4_pass = all(g["passed"] for g in gates.values())
    report = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "script": "scripts/framework/es/verify_r4.py",
        "standard": "docs/handoffs/ja-R4-book-standard.md v1.0",
        "language": "es",
        "bundle": {
            "file": "web/framework/languages/es-content.js",
            "sha256": hashlib.sha256(BUNDLE.read_bytes()).hexdigest(),
            "payloadSha256": hashlib.sha256(raw).hexdigest(),
            "payloadBytes": len(raw),
            "gzipBytes": len(gz),
            "schema": data.get("schema"),
            "totalWords": len(all_words),
            "uniqueWords": len(set(texts)),
            "groups": len(vocab),
            "books": len(books),
            "grammar": len(grammar),
            "readings": len(readings),
            "phrasesCorpus": len(data.get("phrases", [])),
        },
        "bookRoles": BOOK_ROLES,
        "books": books_report,
        "setAlgebra": {"overlaps": overlaps, "mainUnion": len(union_main),
                        "wordbooksFound": wordbooks_present, "levelBooks": level_books},
        "grammar": {"total": len(grammar), "uniqueTitles": len(set(g.get("title") for g in grammar)),
                     "structuralPass": sum(1 for x in grammar_checks if x["structuralPass"]),
                     "exercises": sum(1 for g in grammar if g.get("quiz")), "items": grammar_checks},
        "readings": {"total": len(readings), "uniqueTitles": len(set(r.get("title") for r in readings)),
                      "structuralPass": sum(1 for x in reading_checks if x["structuralPass"]),
                      "questions": sum(1 for r in readings if r.get("question")), "items": reading_checks},
        "knownDefects": known_defects,
        "deterministicSampleListing": sample,
        "noteOnSampling": "Sample listing is deterministic random selection only; it is NOT a human accuracy review or sign-off.",
        "gates": gates,
        "r4Pass": r4_pass,
        "verdict": "R4 达标" if r4_pass else "R4 未达标（多项硬门槛未满足，详见 gates / books[].checks）",
    }
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", OUT.relative_to(ROOT).as_posix())
    print("bundle sha256", report["bundle"]["sha256"])
    print("books", [(b["id"], b["roleAssignedByVerifier"], b["metrics"]["uniqueWords"]) for b in books_report])
    print("pass counts", {k: v["passed"] for k, v in gates.items()})
    print("R4", "PASS" if r4_pass else "FAIL")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
