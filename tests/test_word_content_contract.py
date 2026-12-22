#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""外部单词内容契约测试：六语种合法样例、典型错误、CLI 退出码、文档示例 Lint。

只使用标准库与临时目录，不读取/写入真实数据库或 data/。
运行：.venv/Scripts/python.exe -m unittest tests.test_word_content_contract -v
"""
from __future__ import annotations

import contextlib
import copy
import importlib.util
import io
import json
import re
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VALIDATOR_PATH = ROOT / "scripts" / "content_pipeline" / "validate_word_content.py"
IMPORT_DICT_PATH = ROOT / "scripts" / "import_dict.py"
SEED_WORDBOOKS_PATH = ROOT / "scripts" / "seed_wordbooks.py"


def _load_validator():
    spec = importlib.util.spec_from_file_location("validate_word_content_under_test", VALIDATOR_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    # dataclasses 在 Python 3.11 需要从 sys.modules 找到当前模块。
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


validator = _load_validator()


VALID = {
    "en": {
        "lang": "en", "word": "hello", "pos": "interj", "level": "A1", "book_id": "primary", "seq": 1,
        "phonetic_uk": "/həˈləʊ/", "phonetic_us": "/həˈloʊ/", "translation": "你好；喂",
        "means": [["感叹词", "你好；喂"], ["名词", "问候；打招呼"]],
        "examples": [
            ["Hello, how are you today?", "你好，你今天怎么样？"],
            ["She said hello to her new teacher.", "她向新老师打了招呼。"],
        ],
        "phrases": [["say hello to", "向……问好"], ["hello there", "你好呀"]],
        "synonyms": [["感叹词", "用于熟人见面时打招呼", "hi / hiya"]],
    },
    "ja": {
        "lang": "ja", "word": "ありがとう", "pos": "interj", "level": "N5", "book_id": "ja-n5-core", "seq": 1,
        "roman": "arigatou", "kana": "ありがとう", "translation": "谢谢",
        "means": [["感叹词", "谢谢"], ["表达", "感谢（礼貌、随和的口语表达）"]],
        "examples": [
            ["ありがとう、とても助かりました。", "谢谢，帮了我大忙。"],
            ["友達にありがとうと言いました。", "我对朋友说了谢谢。"],
        ],
        "phrases": [["ありがとうございます", "非常感谢"], ["ありがとうね", "谢谢你呀"]],
        "synonyms": [["感叹词", "表达谢意的日常说法", "どうも / 感謝します"]],
    },
    "ko": {
        "lang": "ko", "word": "감사합니다", "pos": "verb", "level": "入门", "book_id": "ko-starter", "seq": 1,
        "roman": "gamsahamnida", "translation": "谢谢",
        "means": [["动词", "谢谢；表示感谢（礼貌体）"]],
        "examples": [
            ["감사합니다, 오늘 정말 도와주셔서 기쁩니다.", "谢谢，今天得到您的帮助我很高兴。"],
            ["항상 감사합니다라고 말하는 사람입니다.", "他是一个总是说谢谢的人。"],
        ],
        "phrases": [["정말 감사합니다", "非常感谢"], ["감사합니다 하고 인사하다", "道一声谢谢"]],
        "synonyms": [["动词", "表示感谢的礼貌表达", "고맙습니다 / 감사드립니다"]],
    },
    "fr": {
        "lang": "fr", "word": "bonjour", "pos": "interj", "level": "入门", "book_id": "fr-starter", "seq": 1,
        "ipa": "/bɔ̃.ʒuʁ/", "translation": "你好；早上好",
        "means": [["感叹词", "你好；早上好"], ["名词", "问候；日安（常见于正式称呼）"]],
        "examples": [
            ["Bonjour, comment allez-vous aujourd'hui ?", "你好，今天您过得好吗？"],
            ["Il m'a dit bonjour dans la rue.", "他在街上向我问了声好。"],
        ],
        "phrases": [["dire bonjour à quelqu'un", "向某人问好"], ["bonjour tout le monde", "大家好"]],
        "synonyms": [["感叹词", "见面时最常用的问候语", "salut / coucou"]],
    },
    "de": {
        "lang": "de", "word": "danke", "pos": "interj", "level": "入门", "book_id": "de-a1", "seq": 1,
        "ipa": "/ˈdaŋkə/", "translation": "谢谢",
        "means": [["感叹词", "谢谢"], ["动词", "感谢（口语中与非限定形式连用的非人称表达）"]],
        "examples": [
            ["Danke, das ist sehr freundlich von Ihnen.", "谢谢，您真是太客气了。"],
            ["Sie sagt danke und lächelt freundlich.", "她说了声谢谢，友好地微笑着。"],
        ],
        "phrases": [["danke schön", "非常感谢"], ["danke sagen", "道一声谢谢"]],
        "synonyms": [["感叹词", "礼貌表达谢意", "dankeschön"]],
    },
    "es": {
        "lang": "es", "word": "gracias", "pos": "interj", "level": "入门", "book_id": "es-starter", "seq": 1,
        "ipa": "/ˈɡɾaθjas/", "translation": "谢谢",
        "means": [["感叹词", "谢谢"], ["名词", "感谢；谢意（阴性名词）"]],
        "examples": [
            ["Gracias, ¿cómo estás hoy?", "谢谢，你今天怎么样？"],
            ["Ella siempre dice gracias por la ayuda.", "她总是为得到的帮助道谢。"],
        ],
        "phrases": [["muchas gracias", "非常感谢"], ["dar las gracias", "表示感谢"]],
        "synonyms": [["感叹词", "表达感谢的常用礼貌说法", "mil gracias / agradecido"]],
    },
}


def sample(lang: str) -> dict:
    return copy.deepcopy(VALID[lang])


def _load_import_dict():
    """按文件加载导入清洗器；只调用纯函数，不连接 ECDICT 或业务数据库。"""
    scripts_dir = str(ROOT / "scripts")
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    spec = importlib.util.spec_from_file_location("import_dict_under_test", IMPORT_DICT_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _load_seed_wordbooks():
    """加载词书种子脚本（只调用纯函数与显式连接的内存库，不打开项目数据库）。"""
    for p in (str(ROOT), str(ROOT / "scripts")):
        if p not in sys.path:
            sys.path.insert(0, p)
    spec = importlib.util.spec_from_file_location("seed_wordbooks_under_test", SEED_WORDBOOKS_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


GENERAL_READINGS = {
    "en": {"phonetic_uk": "/həˈləʊ/", "phonetic_us": "/həˈloʊ/"},
    "fr": {"ipa": "/bɔ̃ʒuʁ/"},
    "de": {"ipa": "/ˈdankə/"},
    "es": {"ipa": "/ˈɡɾaθjas/"},
}
GENERAL_LEVELS = {"en": "C1", "fr": "进阶", "de": "进阶", "es": "进阶"}


def general_record(lang: str, word: str, pos: str, label: str, example: str,
                   *, phrases: list | None = None, synonyms: list | None = None,
                   variants=None) -> dict:
    """构造一条最小合法的拉丁语种通用词条（使用固定、与词头不同的合规音标）。"""
    rec = {
        "lang": lang, "word": word, "pos": pos, "level": GENERAL_LEVELS[lang],
        "book_id": f"general-{lang}", "seq": 1, "translation": "通用词条测试释义",
        "means": [[label, "核心释义"]],
        "examples": [[example, "例句译文示例。"]],
        "phrases": phrases if phrases is not None else [[word + " example", "常用搭配示例。"]],
        "synonyms": synonyms if synonyms is not None else [],
    }
    rec.update(GENERAL_READINGS[lang])
    if variants is not None:
        rec["accepted_variants"] = variants
    return rec


class WordContentContractTest(unittest.TestCase):
    maxDiff = None

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix="word-content-test-")
        self.tmp = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def write_jsonl(self, name: str, records: list[dict], *, raw: str | None = None) -> Path:
        path = self.tmp / name
        if raw is not None:
            path.write_text(raw, encoding="utf-8")
        else:
            path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in records), encoding="utf-8")
        return path

    def run_cli(self, *argv: str) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            rc = validator.main(list(argv))
        return rc, out.getvalue(), err.getvalue()

    def run_records(self, *records: dict, lang: str = "all", name: str | None = None, expect_rc: int = 1) -> str:
        path = self.write_jsonl(name or f"{lang if lang != 'all' else 'all'}.jsonl", list(records))
        rc, out, err = self.run_cli(str(path), "--lang", lang)
        self.assertEqual(rc, expect_rc, out + err)
        return out + err

    # ------------------------------------------------------------------ 合法样例与输出
    def test_each_language_valid_jsonl_and_expected_lang(self) -> None:
        for lang in validator.LANGS:
            with self.subTest(lang=lang):
                out = self.run_records(sample(lang), lang=lang, expect_rc=0)
                self.assertIn(f"{lang}(", out)
                self.assertIn("合计", out)
                self.assertIn("问题总数：0", out)
                self.assertNotIn("field=", out)
                self.assertNotIn("[失败]", out)

    def test_all_languages_mixed_files_and_counts(self) -> None:
        args = []
        for lang in validator.LANGS:
            path = self.write_jsonl(f"{lang}.jsonl", [sample(lang)])
            args.append(str(path))
        rc, out, err = self.run_cli(*args, "--lang", "all")
        self.assertEqual(rc, 0, out + err)
        self.assertEqual(err, "")
        for lang in validator.LANGS:
            self.assertRegex(out, rf"(?m)^{lang}\([^)]+\)\s+1\s+1\s+0\s+0$")
        self.assertRegex(out, r"合计\s+6\s+6\s+0\s+0")
        self.assertIn("问题总数：0", out)

    def test_json_array_directory_and_multiple_files(self) -> None:
        one = self.tmp / "one.jsonl"
        one.write_text(json.dumps(sample("en"), ensure_ascii=False) + "\n", encoding="utf-8")
        nested = self.tmp / "more" / "nested"
        nested.mkdir(parents=True)
        arr = [sample("es"), sample("de")]
        (nested / "batch.json").write_text(json.dumps(arr, ensure_ascii=False, indent=2), encoding="utf-8")
        rc, out, err = self.run_cli(str(one), str(self.tmp / "more"), "--lang", "all")
        self.assertEqual(rc, 0, out + err)
        self.assertEqual(err, "")
        self.assertRegex(out, r"(?m)^es\([^)]+\)\s+1\s+1\s+0\s+0$")
        self.assertRegex(out, r"(?m)^de\([^)]+\)\s+1\s+1\s+0\s+0$")
        # 同一文件重复传入只校验一次。
        rc, out, _ = self.run_cli(str(nested / "batch.json"), str(nested / "batch.json"))
        self.assertEqual(rc, 0, out)
        self.assertRegex(out, r"合计\s+2\s+2\s+0\s+0")

    def test_utf8_bom_jsonl_and_blank_lines_are_accepted(self) -> None:
        path = self.tmp / "bom.jsonl"
        text = "\n" + json.dumps(sample("ja"), ensure_ascii=False) + "\n\n" + json.dumps(sample("ko"), ensure_ascii=False) + "\n"
        path.write_bytes(b"\xef\xbb\xbf" + text.encode("utf-8"))
        rc, out, err = self.run_cli(str(path), "--lang", "all")
        self.assertEqual(rc, 0, out + err)
        self.assertRegex(out, r"合计\s+2\s+2\s+0\s+0")

    def test_minimal_optional_structures(self) -> None:
        # 1 条释义、1 条例句、1 个短语、空 synonyms、韩语省略 pron 是允许的最小值。
        ko = sample("ko")
        ko["means"] = [["动词", "谢谢"]]
        ko["examples"] = [["감사합니다.", "谢谢。"]]
        ko["phrases"] = [["정말 감사합니다", "非常感谢"]]
        ko["synonyms"] = []
        out = self.run_records(ko, lang="ko", expect_rc=0)
        self.assertIn("问题总数：0", out)
        # pron 仅在需要时填写；与拼写相同或空串必须被拒绝。
        for bad_pron in ("", "감사합니다", "gamsahamnida"):
            bad = sample("ko")
            bad["pron"] = bad_pron
            out = self.run_records(bad, lang="ko")
            self.assertIn("field=pron", out)

    def test_valid_korean_optional_pron(self) -> None:
        good = sample("ko")
        good["word"] = "좋다"
        good["pos"] = "adj"
        good["roman"] = "jota"
        good["pron"] = "조타"
        good["translation"] = "好；喜欢"
        good["means"] = [["形容词", "好；令人满意的"]]
        good["examples"] = [["이곳은 경치가 정말 좋다.", "这个地方的风景真好。"]]
        good["phrases"] = [["좋다 싶다", "觉得不错"]]
        good["synonyms"] = [["形容词", "表示令人满意", "훌륭하다"]]
        out = self.run_records(good, lang="ko", expect_rc=0)
        self.assertIn("问题总数：0", out)

    # ------------------------------------------------------------------ 读音规则
    def test_reading_rules_for_six_languages(self) -> None:
        cases = [
            ("en", "phonetic_uk", "hellow", "reading_format"),
            ("en", "phonetic_us", "/hə loʊ/", "reading_format"),
            ("ja", "roman", "arigatou!", "reading_format"),
            ("ja", "kana", "有難う", "reading_format"),
            ("ko", "roman", "gamsahamnida!", "reading_format"),
            ("fr", "ipa", "bonjour", "reading_format"),
            ("de", "ipa", "/danke/", "reading_format"),
            ("es", "ipa", "gracias", "reading_format"),
        ]
        for lang, field, bad_value, code in cases:
            with self.subTest(lang=lang, field=field):
                rec = sample(lang)
                rec[field] = bad_value
                out = self.run_records(rec, lang=lang)
                self.assertIn(f"field={field}", out)
                self.assertIn(f"[{code}]", out)
                self.assertIn(f"{lang}.jsonl", out)

    def test_missing_reading_field_is_reported(self) -> None:
        for lang, field in (("en", "phonetic_uk"), ("ja", "kana"), ("ko", "roman"), ("fr", "ipa"), ("de", "ipa"), ("es", "ipa")):
            with self.subTest(lang=lang):
                rec = sample(lang)
                del rec[field]
                out = self.run_records(rec, lang=lang)
                self.assertRegex(out, rf"field={re.escape(field)}: 缺少必填字段.*\[missing\]")

    # ------------------------------------------------------------------ 字段、类型、空值
    def test_missing_required_and_unknown_fields(self) -> None:
        for field in ("translation", "means", "examples", "phrases", "synonyms", "book_id", "seq", "pos", "level"):
            with self.subTest(field=field):
                rec = sample("en")
                del rec[field]
                out = self.run_records(rec, lang="en")
                self.assertRegex(out, rf"field={field}: 缺少必填字段.*\[missing\]")
        rec = sample("en")
        rec["synonym"] = "hi"  # 拼错字段名不能被悄悄忽略
        out = self.run_records(rec, lang="en")
        self.assertRegex(out, r"field=synonym: 未知字段.*\[unknown_field\]")

    def test_empty_and_wrong_scalar_types(self) -> None:
        rec = sample("en")
        rec.update({"word": "  ", "translation": "", "seq": True, "book_id": "Primary Book", "pos": "exclamation", "level": "A0"})
        out = self.run_records(rec, lang="en")
        for marker in ("field=word", "field=translation", "field=seq", "field=book_id", "[pos_invalid]", "[level_invalid]"):
            self.assertIn(marker, out)
        self.assertIn("[type_or_empty]", out)
        self.assertIn("[seq_type]", out)
        self.assertIn("[book_id_format]", out)
        rec2 = sample("ja")
        rec2["examples"] = "ありがとう"
        rec2["phrases"] = {}
        rec2["means"] = "谢谢"
        rec2["synonyms"] = "どうも"
        out = self.run_records(rec2, lang="ja")
        for field in ("means", "examples", "phrases", "synonyms"):
            self.assertRegex(out, rf"field={field}: {field} 必须是数组.*\[{field}_type\]")

    def test_array_lengths_empty_and_item_shapes(self) -> None:
        rec = sample("fr")
        rec["means"] = []
        rec["examples"] = [["Bonjour.", "你好。"]] * 3
        rec["phrases"] = [["bonjour à tous", "大家好"], ["dire bonjour", "问好"], ["bonjour tout le monde", "大家好"], ["un bonjour", "问候"], ["bonjour chez vous", "你好"], ["bonjour à vous", "你们好"], ["encore bonjour", "又问好"]]
        rec["synonyms"] = [["感叹词", "问候", "salut"], ["感叹词", "问候", "salut"], ["感叹词", "问候", "coucou"], ["感叹词", "问候", "bonsoir"], ["感叹词", "问候", "hola"], ["感叹词", "问候", "hello"], ["感叹词", "问候", "allô"]]
        out = self.run_records(rec, lang="fr")
        for code in ("means_length", "examples_length", "phrases_length", "synonyms_length"):
            self.assertIn(f"[{code}]", out)
        rec2 = sample("de")
        rec2["means"] = [["感叹词", "谢谢"], ["动词"]]
        rec2["examples"] = [["Danke.", "谢。"], ["Danke."]]
        rec2["phrases"] = [["danke schön"], ["danke sehr", "多谢"]]
        rec2["synonyms"] = [["感叹词", "谢意"], ["感叹词", "谢意", "dankeschön", "extra"]]
        out = self.run_records(rec2, lang="de")
        for code in ("means_item_shape", "example_item_shape", "phrase_item_shape", "synonym_item_shape"):
            self.assertIn(f"[{code}]", out)

    # ------------------------------------------------------------------ 内容质量：中文、目标语、释义、例句、短语、近义词
    def test_chinese_fields_reject_foreign_or_mixed_junk(self) -> None:
        cases = [
            ("en", "translation", "hello there", "translation_not_chinese"),
            ("ja", "translation", "ありがとう", "translation_not_chinese"),
            ("ko", "translation", "감사합니다", "translation_not_chinese"),
            ("fr", "translation", "bonjour", "translation_not_chinese"),
            ("de", "translation", "Danke schön", "translation_not_chinese"),
            ("es", "translation", "gracias", "translation_not_chinese"),
            ("de", "translation", "谢谢 danke", "translation_not_chinese"),
            ("en", "translation", "谢谢 arigatou", "translation_not_chinese"),
            ("ja", "translation", "谢谢ありがとう", "translation_not_chinese"),
            ("ko", "translation", "谢谢감사합니다", "translation_not_chinese"),
        ]
        for lang, field, value, code in cases:
            with self.subTest(lang=lang, value=value):
                rec = sample(lang)
                rec[field] = value
                out = self.run_records(rec, lang=lang)
                self.assertIn(f"field={field}", out)
                self.assertIn(f"[{code}]", out)

    def test_glosses_examples_phrases_and_synonyms_must_be_chinese_or_target(self) -> None:
        rec = sample("es")
        rec["means"] = [["感叹词", "gracias"], ["名词", "gracias"]]
        rec["examples"] = [["Gracias, ¿cómo estás hoy?", "Gracias, how are you?"], ["Gracias por tu ayuda.", "谢谢你的帮助，thanks a lot!"]]
        rec["phrases"] = [["muchas gracias", "muchas gracias"], ["dar las gracias", "谢谢"]]
        rec["synonyms"] = [["感叹词", "thanks a lot", "mil gracias"], ["感叹词", "表达感谢", "agradecido / thanks"]]
        out = self.run_records(rec, lang="es")
        for code in ("means_not_chinese", "example_zh_language", "phrase_zh_language", "synonym_gloss_language", "synonym_target_language"):
            self.assertIn(f"[{code}]", out)
        self.assertIn("[duplicate_definition]", out)

    def test_label_pos_and_duplicate_definition(self) -> None:
        rec = sample("en")
        rec["means"] = [["名词", "你好"], ["感叹词", "喂！"], ["感叹词", "喂"]]
        out = self.run_records(rec, lang="en")
        self.assertIn("[means_pos_mismatch]", out)
        self.assertIn("[duplicate_definition]", out)
        rec2 = sample("ko")
        rec2["means"] = [["动词", "谢谢"], ["形容词性", "谢谢！！"]]
        out = self.run_records(rec2, lang="ko")
        self.assertIn("[means_label_invalid]", out)
        self.assertIn("[duplicate_definition]", out)

    def test_example_must_use_headword_and_only_two_real_sentences(self) -> None:
        cases = [
            ("en", "examples", [["The weather is nice today.", "今天天气很好。"]], "example_missing_headword"),
            ("ja", "examples", [["今日はとても暑いです。", "今天非常热。"]], "example_missing_headword"),
            ("ko", "examples", [["오늘 날씨가 정말 좋습니다.", "今天天气真好。"]], "example_missing_headword"),
            ("fr", "examples", [["Il fait très beau aujourd'hui.", "今天天气很好。"]], "example_missing_headword"),
            ("de", "examples", [["Das Wetter ist heute schön.", "今天天气很好。"]], "example_missing_headword"),
            ("es", "examples", [["Hoy hace muy buen tiempo.", "今天天气很好。"]], "example_missing_headword"),
            ("de", "examples", [["Danke.", "谢。"], ["Danke!", "谢谢！"]], "duplicate_example"),
        ]
        for lang, field, value, code in cases:
            with self.subTest(lang=lang, code=code):
                rec = sample(lang)
                rec[field] = value
                out = self.run_records(rec, lang=lang)
                self.assertIn(f"[{code}]", out)

    def test_example_must_be_target_language_not_mixed(self) -> None:
        cases = [
            ("en", "Hello, how are you today? 你好吗？", "example_target_language"),
            ("ja", "谢谢、ありがとう。", "example_target_language"),
            ("ja", "Hello, arigatou!", "example_target_language"),
            ("ko", "Thanks, 감사합니다.", "example_target_language"),
            ("fr", "Bonjour, how are you today?", "example_wrong_language"),
            ("de", "Danke, 谢谢。", "example_target_language"),
        ]
        for lang, sentence, code in cases:
            with self.subTest(lang=lang, sentence=sentence):
                rec = sample(lang)
                rec["examples"] = [[sentence, "谢谢。"]]
                out = self.run_records(rec, lang=lang)
                self.assertIn(f"[{code}]", out)

    def test_phrase_must_contain_headword_and_not_equal_it(self) -> None:
        for lang, phrase in (("en", "hello"), ("ja", "ありがとう"), ("ko", "감사합니다"), ("fr", "bonjour"), ("de", "danke"), ("es", "gracias")):
            with self.subTest(lang=lang, mode="headword"):
                rec = sample(lang)
                rec["phrases"] = [[phrase, "谢谢"]]
                out = self.run_records(rec, lang=lang)
                self.assertIn("[phrase_is_headword]", out)
        for lang, phrase in (("en", "good morning"), ("ja", "感謝します"), ("ko", "고맙습니다"), ("fr", "salut à tous"), ("de", "vielen Dank"), ("es", "agradecer de corazón")):
            with self.subTest(lang=lang, mode="missing"):
                rec = sample(lang)
                rec["phrases"] = [[phrase, "谢谢"]]
                out = self.run_records(rec, lang=lang)
                self.assertIn("[phrase_missing_headword]", out)

    def test_synonyms_rules_target_language_and_dedupe(self) -> None:
        rec = sample("fr")
        rec["synonyms"] = [
            ["感叹词", "问候语", "salut / bonjour"],
            ["感叹词", "问候语", "salut / coucou"],
            ["感叹词", "问候语", "salut / coucou"],
            ["感叹词", "问候语", "/ merci"],
        ]
        out = self.run_records(rec, lang="fr")
        for code in ("synonym_is_headword", "synonym_list_empty_item", "duplicate_synonym", "duplicate_synonym_group"):
            self.assertIn(f"[{code}]", out)
        rec2 = sample("de")
        rec2["synonyms"] = [["感叹词", "谢意", "danke / merci"], ["感叹词", "谢意", "谢谢"]]
        out = self.run_records(rec2, lang="de")
        self.assertIn("[synonym_target_language]", out)
        self.assertIn("[synonym_is_headword]", out)
        rec3 = sample("ja")
        rec3["synonyms"] = [["感叹词", "谢意", "arigatou / どうも"]]
        out = self.run_records(rec3, lang="ja")
        self.assertIn("[synonym_target_language]", out)

    # ------------------------------------------------------------------ 自动检测 / --lang / 整句串语种
    def test_expected_lang_mismatch_and_auto_detection(self) -> None:
        path = self.write_jsonl("fr.jsonl", [sample("fr")])
        rc, out, _ = self.run_cli(str(path), "--lang", "en")
        self.assertEqual(rc, 1)
        self.assertIn("field=lang", out)
        self.assertIn("[lang_expected_mismatch]", out)
        # 声明写成 fr，但所有目标语内容都是英语：声明/内容检测冲突。
        rec = sample("en")
        rec["lang"] = "fr"
        out = self.run_records(rec, lang="all")
        self.assertIn("[lang_detected_mismatch]", out)
        self.assertIn("自动检测语种为 en", out)
        # 拉丁句子整句是英语，却放在西班牙语词条里：单条例句应被识别。
        es = sample("es")
        es["examples"] = [["Hello, how are you today?", "你好，你今天怎么样？"]]
        out = self.run_records(es, lang="es")
        self.assertIn("[example_wrong_language]", out)
        # 日语汉字词和中文汉字词目标语证据不足时必须拒绝。
        fake = sample("ja")
        fake.update({"word": "谢谢", "roman": "xiexie", "kana": "谢谢"})
        fake["examples"] = [["谢谢。", "谢谢。"]]
        fake["phrases"] = [["谢谢", "谢谢"]]
        fake["synonyms"] = []
        out = self.run_records(fake, lang="ja")
        self.assertIn("[word_form]", out)
        self.assertIn("[lang_undetectable]", out)

    def test_reversed_language_field_order_in_json_array(self) -> None:
        # 校验结论不依赖字段顺序：lang 放最后、未知字段放最前仍应通过。
        rec = dict(reversed(list(sample("de").items())))
        path = self.tmp / "de.json"
        path.write_text(json.dumps([rec], ensure_ascii=False), encoding="utf-8")
        rc, out, err = self.run_cli(str(path), "--lang", "de")
        self.assertEqual(rc, 0, out + err)
        self.assertIn("问题总数：0", out)

    # ------------------------------------------------------------------ 跨条目：唯一性、seq
    def test_duplicate_word_normalized_and_case_insensitive(self) -> None:
        a, b = sample("en"), sample("en")
        b.update({"word": "Hello", "seq": 2})
        b["examples"] = [["Hello, my friend.", "你好，我的朋友。"], ["She said hello.", "她打了招呼。"]]
        out = self.run_records(a, b, lang="en")
        self.assertIn("[duplicate_word]", out)
        self.assertIn("field=word", out)
        # 不同语种可以同名。
        ja = sample("ja")
        ja["word"] = "hello"
        ja["kana"] = "へろー"
        ja["roman"] = "hero"
        out = self.run_records(a, ja, lang="all")
        self.assertNotIn("[duplicate_word]", out)

    def test_duplicate_seq_and_gap(self) -> None:
        a, b = sample("fr"), sample("fr")
        b["word"] = "bonsoir"
        b["ipa"] = "/bɔ̃.swaʁ/"
        b["translation"] = "晚上好"
        b["means"] = [["感叹词", "晚上好"], ["名词", "晚间问候"]]
        b["examples"] = [["Bonsoir, comment allez-vous ?", "晚上好，您过得好吗？"], ["Il m'a dit bonsoir.", "他向我道了晚安。"]]
        b["phrases"] = [["dire bonsoir", "道晚安"], ["bonsoir à tous", "大家晚上好"]]
        b["synonyms"] = [["感叹词", "晚间见面时的问候语", "bonne soirée"]]
        out = self.run_records(a, b, lang="fr")
        self.assertIn("[duplicate_seq]", out)
        self.assertNotIn("[seq_not_contiguous]", out)
        b["seq"] = 3
        out = self.run_records(a, b, lang="fr")
        self.assertIn("[seq_not_contiguous]", out)
        self.assertNotIn("[duplicate_seq]", out)
        b["seq"] = 2
        out = self.run_records(a, b, lang="fr", expect_rc=0)
        self.assertIn("问题总数：0", out)

    # ------------------------------------------------------------------ 文件解析错误
    def test_jsonl_parse_errors_keep_line_numbers(self) -> None:
        good = json.dumps(sample("en"), ensure_ascii=False)
        raw = good + "\n" + '{"lang": "en", "word": "oops",}\n' + "\n" + '{"lang":"en","lang":"ja"}\n' + '{"lang":"en","seq":NaN}\n' + '["not-an-object"]\n' + "中文不是JSON\n"
        path = self.write_jsonl("broken.jsonl", [], raw=raw)
        rc, out, err = self.run_cli(str(path), "--lang", "all")
        self.assertEqual(rc, 1, out + err)
        self.assertIn(f"{path}:2:", out)
        self.assertIn("[json_invalid]", out)
        self.assertIn(f"{path}:4:", out)
        self.assertIn("重复", out)
        self.assertIn(f"{path}:5:", out)
        self.assertIn(f"{path}:6:", out)
        self.assertIn("[record_type]", out)
        self.assertIn(f"{path}:7:", out)
        self.assertRegex(out, r"合计\s+2\s+1\s+1\s+5")
        self.assertIn("问题总数：5", out)

    def test_json_array_parse_root_and_empty_file(self) -> None:
        cases = {
            "object.json": ('{"lang":"en","word":"hello"}', "[json_root]"),
            "empty_array.json": ("[]", "[empty_file]"),
            "empty.jsonl": ("  \n\n", "[empty_file]"),
            "trailing.json": ('[{"lang":"en","word":"hello"},]', "[json_invalid]"),
            "dupkey.json": ('[{"lang":"en","lang":"en"}]', "重复"),
        }
        for name, (raw, code) in cases.items():
            with self.subTest(name=name):
                path = self.tmp / name
                path.write_text(raw, encoding="utf-8")
                rc, out, _ = self.run_cli(str(path), "--lang", "all")
                self.assertEqual(rc, 1)
                self.assertIn(code, out)
        bad = self.tmp / "gbk.jsonl"
        bad.write_bytes('{"lang":"en","word":"你好"}'.encode("gbk"))
        rc, out, _ = self.run_cli(str(bad), "--lang", "all")
        self.assertEqual(rc, 1)
        self.assertIn("[encoding]", out)
        self.assertIn("UTF-8", out)

    def test_missing_paths_and_unsupported_extensions_exit_2(self) -> None:
        rc, out, err = self.run_cli(str(self.tmp / "does-not-exist.jsonl"))
        self.assertEqual(rc, 2)
        self.assertIn("[path_error]", out)
        self.assertIn(str(self.tmp / "does-not-exist.jsonl"), out)
        txt = self.tmp / "notes.txt"
        txt.write_text("hello", encoding="utf-8")
        rc, out, err = self.run_cli(str(txt))
        self.assertEqual(rc, 2)
        self.assertIn("只接受 .jsonl 或 .json", out)
        rc, out, err = self.run_cli("--lang", "es", str(self.tmp / "missing"))
        self.assertEqual(rc, 2)
        self.assertIn("没有可校验的输入文件", err)

    # ------------------------------------------------------------------ 提示语文档中的示例本身就是合法内容
    def test_prompt_docs_exist_and_their_jsonl_examples_pass_lint(self) -> None:
        docs_dir = ROOT / "docs" / "prompts" / "word-content"
        expected_files = {"README.zh-CN.md"} | {f"{lang}.md" for lang in validator.LANGS}
        self.assertEqual({p.name for p in docs_dir.glob("*.md")}, expected_files)
        found_langs: set[str] = set()
        for doc in sorted(docs_dir.glob("*.md")):
            text = doc.read_text(encoding="utf-8")
            blocks = re.findall(r"```jsonl[ \t]*\n(.*?)```", text, flags=re.S)
            self.assertTrue(blocks, f"{doc.name} 缺少 ```jsonl 示例代码块")
            for i, block in enumerate(blocks):
                out_path = self.tmp / f"{doc.stem}-{i}.jsonl"
                out_path.write_text(block, encoding="utf-8")
                issues, results, meta = validator.load_and_validate([str(out_path)], "all")
                self.assertEqual(meta["files"], 1)
                self.assertEqual([issue.format() for issue in issues], [], f"{doc.name} 第 {i + 1} 个 jsonl 示例块不合法")
                for result in results:
                    found_langs.add(result.lang)
        self.assertEqual(found_langs, set(validator.LANGS), "六份语种提示语各自必须至少包含一个能自动识别为该语种的合法真实词条样例")

    # ------------------------------------------------------------------ 通用英语/拉丁词条（词组、缩写、专名、变体）
    def _issues_for_one(self, rec: dict) -> list:
        path = self.write_jsonl("one.jsonl", [rec])
        issues, _results, _meta = validator.load_and_validate([str(path)], "all")
        return issues

    def _codes_for_one(self, rec: dict) -> list[str]:
        return [issue.code for issue in self._issues_for_one(rec)]

    def test_general_latin_headwords_phrases_and_abbreviations_pass(self) -> None:
        cases = [
            ("en", "according to", "phrase", "短语", "According to the map, the station is near the river."),
            ("en", "well-known", "adj", "形容词", "She is a well-known writer in this city."),
            ("en", "don't", "abbr", "缩写", "I don't like cold weather."),
            ("en", "a.m.", "abbr", "缩写", "The train leaves at nine a.m. tomorrow."),
            ("en", "T-shirt", "noun", "名词", "He wears a blue T-shirt today."),
            ("en", "Alzheimer's Disease", "noun", "名词", "Alzheimer's disease is a serious illness for older people."),
            ("en", "Monday", "noun", "名词", "We have an English class on Monday morning."),
            ("en", "AI", "abbr", "缩写", "The AI tool is a great help for us."),
            ("en", "USA", "abbr", "缩写", "She is from the USA and speaks English."),
            ("fr", "chemin de fer", "phrase", "短语", "Le chemin de fer est très utile pour les voyageurs."),
            ("fr", "peut-être", "adv", "副词", "Il est peut-être malade aujourd'hui, mais il vient avec nous."),
            ("fr", "Noël", "noun", "名词", "Nous fêtons Noël en famille avec les enfants."),
            ("de", "Guten Tag", "phrase", "短语", "Guten Tag, ich heiße Anna und bin heute hier."),
            ("de", "z.B.", "abbr", "缩写", "Ich lerne Deutsch, z.B. mit diesem Buch."),
            ("es", "por favor", "phrase", "短语", "¿Puede ayudarme, por favor? Muchas gracias."),
            ("es", "EE. UU.", "abbr", "缩写", "Viajé a los EE. UU. el año pasado."),
        ]
        for lang, word, pos, label, example in cases:
            with self.subTest(lang=lang, word=word):
                issues = self._issues_for_one(general_record(lang, word, pos, label, example))
                self.assertEqual([i.format() for i in issues], [])

    def test_general_headword_forms_accept_and_reject_by_language(self) -> None:
        good = [
            ("en", "according to"), ("en", "well-known"), ("en", "don't"), ("en", "o'clock"),
            ("en", "a.m."), ("en", "U.S.A."), ("en", "Alzheimer's Disease"), ("en", "I"),
            ("fr", "chemin de fer"), ("fr", "peut-être"), ("fr", "c'est"), ("fr", "Noël"),
            ("de", "Guten Tag"), ("de", "z.B."), ("de", "Straße"),
            ("es", "por favor"), ("es", "EE. UU."), ("es", "niño"),
            ("ja", "ありがとう"), ("ja", "コンピューター"),
            ("ko", "감사합니다"), ("ko", "감사 합니다"),
        ]
        for lang, word in good:
            with self.subTest(good=word):
                self.assertIsNone(validator.word_form_error(lang, word))
        bad = [
            ("en", "hello world foo bar baz"), ("en", "hello  world"), ("en", " hello"),
            ("en", "hello."), ("en", "ice cream 123"), ("en", "http://example.com"),
            ("en", "naïve café"), ("en", "日本語"), ("en", "(hello)"), ("en", "hello-world-"),
            ("fr", "straße"), ("de", "naïve"), ("es", "straße"),
            ("ja", "ありがとう ございます"), ("ja", "hello"),
            ("ko", "color"), ("ko", "感謝"),
        ]
        for lang, word in bad:
            with self.subTest(bad=(lang, word)):
                err = validator.word_form_error(lang, word)
                self.assertIsNotNone(err)
                self.assertTrue(any(token in err for token in ("词头", "词内", "只用", "只允许")), err)

    def test_general_pos_and_means_label_rules(self) -> None:
        for lang in ("en", "fr", "de", "es"):
            self.assertIn("phrase", validator.POS[lang])
            self.assertIn("abbr", validator.POS[lang])
        for lang in ("ja", "ko"):
            self.assertNotIn("phrase", validator.POS[lang])
            self.assertNotIn("abbr", validator.POS[lang])
        phrase_rec = general_record("en", "according to", "phrase", "短语", "According to the map, the station is near the river.")
        self.assertEqual([i.code for i in self._issues_for_one(phrase_rec)], [])
        abbr_rec = general_record("en", "USA", "abbr", "缩写", "She is from the USA and speaks English.")
        self.assertEqual([i.code for i in self._issues_for_one(abbr_rec)], [])
        mismatch = general_record("en", "according to", "phrase", "名词", "According to the map, the station is near the river.")
        self.assertIn("means_pos_mismatch", self._codes_for_one(mismatch))
        bad_pos = general_record("en", "according to", "idiom", "短语", "According to the map, the station is near the river.")
        self.assertIn("pos_invalid", self._codes_for_one(bad_pos))
        # 日语/韩语词性表未扩展：abbr 仍被拒绝
        ja_rec = sample("ja")
        ja_rec["pos"] = "abbr"
        self.assertIn("pos_invalid", self._codes_for_one(ja_rec))
        # 新增中文标签只进入拉丁四语种的 LABEL_TO_POS
        self.assertIn("短语", validator.LABEL_TO_POS["en"])
        self.assertIn("缩写", validator.LABEL_TO_POS["en"])
        self.assertIn("缩写", validator.LABEL_TO_POS["de"])
        self.assertIn("缩写", validator.LABEL_TO_POS["fr"])
        self.assertIn("缩写", validator.LABEL_TO_POS["es"])
        self.assertNotIn("缩写", validator.LABEL_TO_POS["ja"])
        self.assertNotIn("缩写", validator.LABEL_TO_POS["ko"])

    def test_accepted_variants_are_validated_and_used_for_matching(self) -> None:
        rec = general_record("en", "colour", "noun", "名词", "The color blue is popular this year.", variants=["color"])
        self.assertEqual([i.format() for i in self._issues_for_one(rec)], [])
        # 去掉 accepted_variants 后，同条例句不再匹配词头
        without = general_record("en", "colour", "noun", "名词", "The color blue is popular this year.")
        self.assertIn("example_missing_headword", self._codes_for_one(without))
        # 短语只需包含词头或变体之一
        phrased = general_record("en", "colour", "noun", "名词", "Her favourite colour is blue.", variants=["color"],
                                 phrases=[["a bright color", "鲜艳的颜色"]])
        self.assertEqual([i.code for i in self._issues_for_one(phrased)], [])
        # 法语词组 + 变体（重音字母、词组均可作为变体）
        fr = general_record("fr", "chemin de fer", "phrase", "短语",
                            "Le train à grande vitesse est plus rapide que la voie ferrée.", variants=["voie ferrée"])
        self.assertEqual([i.format() for i in self._issues_for_one(fr)], [])
        # 日/韩变体沿用各自正字法规则
        ja = sample("ja")
        ja["accepted_variants"] = ["有難う"]
        self.assertEqual([i.code for i in self._issues_for_one(ja)], [])
        ko = sample("ko")
        ko["synonyms"] = []
        ko["accepted_variants"] = ["고맙습니다"]
        self.assertEqual([i.code for i in self._issues_for_one(ko)], [])
        # 英文缩写与全称互为变体：例句只写全称也能命中变体
        ai = general_record("en", "AI", "abbr", "缩写",
                            "Artificial intelligence helps students learn English with the help of computers.",
                            variants=["artificial intelligence"])
        self.assertEqual([i.format() for i in self._issues_for_one(ai)], [])

    def test_accepted_variants_reject_malformed_entries(self) -> None:
        base_example = "Her favourite colour is blue."
        color_example = "The color blue is popular this year."
        cases = [
            ("type", general_record("en", "colour", "noun", "名词", base_example, variants="color"), "variants_type"),
            ("empty", general_record("en", "colour", "noun", "名词", base_example, variants=[]), "variants_length"),
            ("too_many", general_record("en", "colour", "noun", "名词", base_example, variants=[
                "color", "hue", "shade", "tint", "tone", "complexion", "pigment", "coloration", "chroma"]), "variants_length"),
            ("item_type", general_record("en", "colour", "noun", "名词", base_example, variants=["color", 12]), "variant_type"),
            ("blank_item", general_record("en", "colour", "noun", "名词", base_example, variants=["color", "  "]), "variant_type"),
            ("same_as_word", general_record("en", "colour", "noun", "名词", base_example, variants=["Colour"]), "variant_same_as_word"),
            ("duplicate", general_record("en", "colour", "noun", "名词", color_example, variants=["color", "Color"]), "duplicate_variant"),
            ("digits", general_record("en", "colour", "noun", "名词", color_example, variants=["colour 123"]), "variant_form"),
            ("non_ascii_en", general_record("en", "colour", "noun", "名词", base_example, variants=["couleur préférée"]), "variant_form"),
            ("too_many_words", general_record("en", "colour", "noun", "名词", base_example, variants=["a very long colour phrase"]), "variant_form"),
            ("fr_wrong_alphabet", general_record("fr", "bonjour", "interj", "感叹词",
                                                  "Bonjour, je m'appelle Marie et j'habite à Paris.", variants=["straße"]), "variant_form"),
            ("ja_bad_variant", {**sample("ja"), "accepted_variants": ["カラー123"]}, "variant_form"),
            ("ko_bad_variant", {**sample("ko"), "accepted_variants": ["color"]}, "variant_form"),
        ]
        for name, rec, expected in cases:
            with self.subTest(case=name):
                self.assertIn(expected, self._codes_for_one(rec))
        # 未按契约命名的字段仍是 unknown_field，而不是被悄悄接受
        wrong_name = general_record("en", "colour", "noun", "名词", base_example)
        wrong_name["variants"] = ["color"]
        self.assertIn("unknown_field", self._codes_for_one(wrong_name))

    def test_variants_and_phrase_headwords_participate_in_uniqueness_checks(self) -> None:
        # 短语项只是重复了 accepted_variants 中的写法 → 仍视为仅重复词头
        dup_phrase = general_record("en", "colour", "noun", "名词", "Her favourite colour is blue.", variants=["color"],
                                    phrases=[["color", "颜色"]])
        self.assertIn("phrase_is_headword", self._codes_for_one(dup_phrase))
        # 近义词项等于变体 → synonym_is_headword
        dup_syn = general_record("en", "colour", "noun", "名词", "Her favourite colour is blue.", variants=["color"],
                                 synonyms=[["名词", "同义拼写", "color"]])
        self.assertIn("synonym_is_headword", self._codes_for_one(dup_syn))
        # 多词词头也进入同语种重复检测（大小写不敏感）
        first = general_record("en", "according to", "phrase", "短语", "According to the map, the station is near the river.")
        second = general_record("en", "According To", "phrase", "短语", "According to the map, the station is near the river.")
        first["book_id"], second["book_id"] = "general-a", "general-b"
        path = self.write_jsonl("multiword-dup.jsonl", [first, second])
        issues, _results, _meta = validator.load_and_validate([str(path)], "all")
        self.assertIn("duplicate_word", [issue.code for issue in issues])

    # ------------------------------------------------------------------ ECDICT 导入过滤（仅纯函数与内存假数据）
    @staticmethod
    def _import_row(word: str, translation: str = "测试释义", *, tag: str = "", collins: int = 0,
                    oxford: int = 0, frq: int = 0, bnc: int = 0, exchange: str = "",
                    phonetic: str = "", pos: str = "") -> dict:
        return {"word": word, "phonetic": phonetic, "pos": pos, "translation": translation, "tag": tag,
                "collins": collins, "oxford": oxford, "bnc": bnc, "frq": frq, "exchange": exchange}

    def test_import_dict_filter_rules(self) -> None:
        imp = _load_import_dict()
        for word, category in [
            ("hello", "word"), ("according to", "phrase"), ("well-known", "hyphen"),
            ("don't", "contraction"), ("a.m.", "abbrev"), ("Monday", "proper"), ("NASA", "abbrev"),
            ("pH", "mixed_abbrev"), ("c/o", "invalid"), ("n't", "fragment"), ("B", "single_letter"),
            ("AMERICAS", "upper_long"), ("ice cream 123", "invalid"), ("hello  world", "invalid"),
        ]:
            with self.subTest(classify=word):
                self.assertEqual(imp.classify_word(word), category)

        def decide(word, **kw):
            params = {"translation": "测试释义", "exchange": "", "tag": "", "collins": 0,
                      "oxford": 0, "frq": 0, "bnc": 0}
            params.update(kw)
            return imp.decide_keep(word, **params)

        kept = [
            ("hello", dict(frq=100), "word"),
            ("according to", dict(translation="adv. 根据", tag="toefl"), "phrase"),
            ("well-known", dict(translation="adj. 著名的", tag="cet4"), "hyphen"),
            ("don't", dict(translation="缩写 不"), "contraction"),
            ("Monday", dict(translation="n. 星期一", tag="zk gk", collins=4, oxford=1, bnc=100), "proper"),
            ("NASA", dict(translation="abbr. 美国国家航空航天局", collins=2, bnc=13017), "abbrev"),
            ("a.m.", dict(translation="abbr. 上午", collins=2), "abbrev"),
            ("ceo", dict(translation="abbr. 首席执行官", collins=3, frq=5000), "abbrev"),
            ("CD-ROM", dict(translation="abbr. 只读光盘", tag="zk", collins=1), "hyphen"),
            ("I", dict(translation="pron. 我", frq=300), "word"),
            ("pH", dict(translation="n. 酸碱度", frq=10000), "mixed_abbrev"),
        ]
        for word, kw, category in kept:
            with self.subTest(keep=word):
                d = decide(word, **kw)
                self.assertTrue(d.keep, d)
                self.assertEqual(d.category, category)

        rejected = [
            ("actions", dict(exchange="0:action/1:s", frq=0), "variant"),
            ("abandoned", dict(exchange="0:abandon/1:dp", frq=100), "infl"),
            ("Adam", dict(translation="亚当 (人名)", bnc=2439), "person"),
            ("Aberystwyth", dict(translation="阿伯里斯特威斯", bnc=18000), "proper_uncommon"),
            ("SPRs", dict(translation="abbr. 特别人员", bnc=5000), "mixed_not_allowlisted"),
            ("AMERICAS", dict(translation="n. 美洲", bnc=18000), "upper_long"),
            ("B", dict(translation="n. 字母 B", frq=100), "single_letter"),
            ("make sth up", dict(translation="phr. 编造", tag="toefl"), "placeholder"),
            ("c/o", dict(translation="abbr. 转交", tag="ielts"), "invalid_shape"),
            ("ii", dict(translation="n. 二", frq=50), "noise"),
            ("aah", dict(translation="abbr. 惊讶声", frq=100), "abbrev_not_common"),
            ("n't", dict(translation="abbr. not", tag="toefl"), "fragment"),
            ("hello world foo bar baz", dict(translation="phr. 长句", tag="toefl"), "invalid_shape"),
        ]
        for word, kw, reason in rejected:
            with self.subTest(reject=word):
                d = decide(word, **kw)
                self.assertFalse(d.keep, d)
                self.assertEqual(d.reason, reason)
        # 规则本身保留该词组；它是否进最终词库取决于 ECDICT 是否有词频/考纲等信号
        self.assertTrue(decide("take off", translation="phr. 起飞").keep)

        self.assertEqual(imp.resolve_level(0, 0, "toefl"), ("C1", "tag", 0))
        self.assertEqual(imp.resolve_level(0, 0, ""), ("C2", "default", 0))
        self.assertEqual(imp.resolve_level(2446, 0, "zk"), ("A2", "cap", 2446))
        self.assertEqual(imp.resolve_level(0, 0, "gk"), ("B1", "tag", 0))
        self.assertEqual(imp.resolve_level(0, 5000, "gk"), ("B1", "bnc", 5000))
        self.assertEqual([imp.level_by_rank(r) for r in (800, 801, 2301, 20001)], ["A1", "A2", "B1", "C2"])
        query = imp.build_candidate_query()
        self.assertIn("collins >= 1", query)
        self.assertIn("oxford = 1", query)

    def test_import_plan_levels_filtering_and_quota_priority(self) -> None:
        imp = _load_import_dict()
        rows = [
            self._import_row("according to", "adv. 根据", tag="toefl", phonetic="əˈkɔːdɪŋ tuː", pos="prep"),
            self._import_row("hello", "int. 你好", tag="zk gk", collins=5, oxford=1, bnc=100, frq=100),
            self._import_row("apple", "n. 苹果", tag="zk", collins=3, oxford=1, bnc=2446, frq=2446),
            self._import_row("Adam", "亚当 (人名)", bnc=2439),
            self._import_row("well-known", "adj. 著名的", tag="cet4", collins=3, oxford=1),
            self._import_row("NASA", "abbr. 美国国家航空航天局", collins=2, bnc=13017),
        ]
        plan = imp.build_plan(rows)
        st = plan.stats
        self.assertEqual(st["candidates"], 6)
        self.assertEqual(st["kept_before_dedupe"], 5)
        self.assertEqual(st["kept_total"], 5)
        self.assertEqual(st["rejected_by_reason"], {"person": 1})
        by_word = {r[0]: r for r in plan.records}
        self.assertEqual(set(by_word), {"according to", "hello", "apple", "well-known", "NASA"})
        self.assertEqual(by_word["according to"][4:6], ("C1", "tag"))
        self.assertEqual(by_word["hello"][4:6], ("A1", "freq"))
        self.assertEqual(by_word["apple"][4:6], ("A2", "cap"))
        self.assertEqual(by_word["well-known"][4:6], ("B2", "tag"))
        self.assertEqual(by_word["NASA"][4:6], ("C1", "bnc"))
        self.assertEqual(len(plan.records[0]), 9)

        # 配额紧张时：补充词条（词组/连字符等）优先，普通 C2 词从尾部截掉
        old_limit = imp.MAX_TOTAL
        imp.MAX_TOTAL = 3
        try:
            priority_rows = [
                self._import_row("alpha"), self._import_row("beta"), self._import_row("gamma"),
                self._import_row("according to", "adv. 根据"),
            ]
            small = imp.build_plan(priority_rows)
        finally:
            imp.MAX_TOTAL = old_limit
        names = [r[0] for r in small.records]
        self.assertEqual(len(names), 3)
        self.assertIn("according to", names)
        self.assertEqual(small.stats["truncated_by_category"], {"word": 1})
        self.assertEqual(small.stats["level_counts"]["C2"], 3)

    # ------------------------------------------------------------------ 词书种子增量补缺迁移（内存 SQLite）
    def test_seed_collect_picks_filters_and_deduplicates(self) -> None:
        seed = _load_seed_wordbooks()
        rows = [
            {"word": "Abandon", "phonetic": "ə'bændən", "pos": "v:80/n:20", "translation": "v. 放弃\n[法] 遗弃",
             "tag": "cet4 ky", "collins": 3, "oxford": 1, "bnc": 2446, "frq": 1495},
            {"word": "abandon", "phonetic": "x", "pos": "v:100", "translation": "v. 放弃",
             "tag": "cet4", "collins": 3, "oxford": 1, "bnc": 2446, "frq": 1495},
            {"word": "A", "phonetic": "", "pos": "", "translation": "art. 一",
             "tag": "cet4", "collins": 5, "oxford": 1, "bnc": 6, "frq": 5},
            {"word": "ice cream", "phonetic": "", "pos": "n:100", "translation": "n. 冰淇淋",
             "tag": "cet4", "collins": 2, "oxford": 1, "bnc": 5000, "frq": 0},
            {"word": "CD", "phonetic": "ˌsiː ˈdiː", "pos": "n:100", "translation": "abbr. 光盘",
             "tag": "zk", "collins": 1, "oxford": 0, "bnc": 3000, "frq": 0},
            {"word": "naïve", "phonetic": "", "pos": "", "translation": "adj. 天真的",
             "tag": "gre", "collins": 0, "oxford": 0, "bnc": 0, "frq": 0},
        ]
        picks = seed.collect_picks(rows)
        self.assertEqual(set(picks), {bid for bid, *_ in seed.BOOKS})
        self.assertEqual([it["word"] for it in picks["cet4"]], ["abandon", "ice cream"])
        self.assertEqual([it["word"] for it in picks["kaoyan"]], ["abandon"])
        self.assertEqual([it["word"] for it in picks["zhongkao"]], ["cd"])
        self.assertEqual(picks["gre"], [])
        # 词组按考试并入各书；旧的独立「常用词组」补充书不再由考纲种子创建。
        self.assertNotIn(seed.PHRASE_BOOK_ID, picks)
        phrase = picks["cet4"][1]
        self.assertEqual(phrase["pos"], "phrase")
        self.assertEqual(phrase["translation"], "n. 冰淇淋")
        first = picks["cet4"][0]
        self.assertEqual(first["phonetic"], "/ə'bændən/")
        self.assertEqual(first["pos"], "verb")
        self.assertEqual(first["translation"], "v. 放弃\n[法] 遗弃")
        self.assertEqual((first["collins"], first["oxford"], first["bnc"], first["frq"]), (3, 1, 2446, 1495))

    def test_seed_phrasebook_uses_dictionary_rows_and_skips_duplicates(self) -> None:
        seed = _load_seed_wordbooks()
        core = seed.load_core_phrases()
        self.assertGreaterEqual(len(core), 600)
        self.assertEqual(len(core), len({p.casefold() for p in core}))
        for required in ("give up", "take off", "in front of", "make up", "on time", "look after"):
            self.assertIn(required, core)
        plan_records = [
            ("look after", None, None, "目送, 照顾, 关心", "C2", "default", None, None, None),
            ("according to", None, None, "根据, 按照", "C2", "default", 5, None, None),
        ]
        # 模拟词典行：look after 与 plan 重复，give up 只由核心选目补入；
        # "a level" 单词少于两个，不能误收进词组书。
        core_rows = [
            {"word": "look after", "phonetic": None, "translation": "另一条重复释义", "collins": None, "oxford": 1, "bnc": None, "frq": None},
            {"word": "give up", "phonetic": None, "translation": "放弃, 停止, 献出", "collins": None, "oxford": None, "bnc": None, "frq": None},
        ]
        items = seed.build_phrase_items(plan_records, core_rows)
        self.assertEqual([it["word"] for it in items], ["look after", "according to", "give up"])
        for it in items:
            self.assertEqual(it["pos"], "phrase")
            self.assertTrue(it["translation"])
        self.assertEqual(items[0]["translation"], "目送, 照顾, 关心")  # plan 优先，不重复
        self.assertEqual(items[1]["collins"], 5)
        self.assertEqual(items[2]["translation"], "放弃, 停止, 献出")  # 释义来自词典行
        self.assertEqual(items[2]["level_source"], "phrasebook")

    def test_seed_sync_books_is_incremental_and_preserves_existing_data(self) -> None:
        seed = _load_seed_wordbooks()
        con = sqlite3.connect(":memory:")
        con.row_factory = sqlite3.Row
        con.executescript(
            """
            CREATE TABLE words (
                id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT UNIQUE NOT NULL, phonetic TEXT, pos TEXT,
                translation TEXT, level TEXT, level_source TEXT, status TEXT NOT NULL DEFAULT 'new',
                source TEXT NOT NULL DEFAULT 'ecdict', collins INTEGER, bnc INTEGER, frq INTEGER
            );
            CREATE TABLE wordbooks (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, description TEXT,
                length INTEGER NOT NULL DEFAULT 0, language TEXT NOT NULL DEFAULT 'en',
                translate_language TEXT NOT NULL DEFAULT 'zh', sort INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE wordbook_entries (
                book_id TEXT NOT NULL REFERENCES wordbooks(id) ON DELETE CASCADE,
                word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
                seq INTEGER NOT NULL, PRIMARY KEY (book_id, word_id)
            );
            CREATE UNIQUE INDEX idx_wordbook_entries_book_seq ON wordbook_entries(book_id, seq);
            CREATE TABLE word_extras (
                word_id INTEGER PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
                phonetic_uk TEXT, phonetic_us TEXT, audio_uk TEXT, audio_us TEXT,
                means_json TEXT, sentences_json TEXT, phrases_json TEXT, synos_json TEXT
            );
            CREATE TABLE word_state (user_id TEXT, book_id TEXT, word_id INTEGER, learned INTEGER);
            """
        )
        con.executemany(
            """INSERT INTO words(id, word, phonetic, pos, translation, level, level_source,
                                  status, source, collins, bnc, frq) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
            [
                (1, "abandon", "/əˈbændən/", "verb", "v. 放弃\nn. 放纵", "B2", "seed", "learning", "user", 3, 2446, 1495),
                (2, "apple", "/ˈæpl/", "noun", "n. 苹果", "A2", "seed", "new", "ecdict", 3, 2446, 2446),
                (5, "CD", "/ˌsiː ˈdiː/", "noun", "n. 光盘", "A2", "seed", "new", "ecdict", 1, 3000, 0),
                (99, "usercustom", "", "noun", "n. 用户自定义词", "C1", "seed", "new", "ecdict", None, None, None),
            ],
        )
        con.execute(
            "INSERT INTO wordbooks(id, name, category, description, length, sort) "
            "VALUES('cet4','我的四级','自定义','我改过的描述',1,9)"
        )
        con.execute(
            "INSERT INTO wordbooks(id, name, category, description, length, sort) "
            "VALUES('pep7','旧版词书','旧','已下线但保留',1,77)"
        )
        con.executemany(
            "INSERT INTO wordbook_entries(book_id, word_id, seq) VALUES(?,?,?)",
            [("cet4", 1, 5), ("cet4", 99, 7), ("pep7", 1, 1)],
        )
        con.execute(
            'INSERT INTO word_extras(word_id, phonetic_uk, means_json, sentences_json, phrases_json, synos_json) '
            'VALUES(1, \'/old/\', \'["旧释义"]\', \'["rich sentence"]\', \'["rich phrase"]\', \'["rich syn"]\')'
        )
        con.executemany(
            "INSERT INTO word_state(user_id, book_id, word_id, learned) VALUES(?,?,?,?)",
            [("u1", "cet4", 1, 1), ("u1", "pep7", 1, 1)],
        )

        def item(word: str, **kw) -> dict:
            base = {"word": word, "phonetic": "/test/", "pos": "noun", "translation": "n. 测试",
                    "collins": 2, "oxford": 1, "bnc": 3000, "frq": 2500}
            base.update(kw)
            return base

        picks: dict[str, list[dict]] = {bid: [] for bid, *_ in seed.BOOKS}
        picks["cet4"] = [
            item("abandon", translation="v. 放弃", collins=3),
            item("apple", phonetic="/ˈæpl/", translation="n. 苹果"),
            item("warrant", translation="n. 令状\nv. 保证", collins=3, oxford=1),
            item("cd", translation="abbr. 光盘"),
        ]
        picks["kaoyan"] = [item("warrant", translation="n. 令状\nv. 保证", collins=3, oxford=1)]

        existing = {r["word"].casefold(): r["id"] for r in con.execute("SELECT id, word FROM words")}
        stats = seed.sync_books(con, picks, existing, out=None)
        con.commit()
        self.assertEqual(stats["new_books"], 7)          # cet4 已存在；其余 7 本考纲书新增
        self.assertEqual(stats["new_words"], 1)          # 仅 warrant 是新词
        self.assertEqual(stats["new_entries"], 4)        # cet4 +3；kaoyan +1
        self.assertEqual(stats["kept_entries"], 1)       # cet4 已有 abandon 映射保留
        self.assertEqual(stats["books"]["cet4"], {"total": 5, "added": 3, "kept": 1})
        self.assertGreaterEqual(stats["new_extras"], 1)

        warrant_id = con.execute("SELECT id FROM words WHERE word='warrant'").fetchone()[0]
        rows = dict(con.execute("SELECT word_id, seq FROM wordbook_entries WHERE book_id='cet4'").fetchall())
        # 已有映射 seq 不变（1→5、99→7）；新映射追加在当前最大 seq（7）之后
        self.assertEqual(rows, {1: 5, 99: 7, 2: 8, warrant_id: 9, 5: 10})
        self.assertEqual(dict(con.execute("SELECT word_id, seq FROM wordbook_entries WHERE book_id='pep7'").fetchall()), {1: 1})
        self.assertEqual(
            tuple(con.execute("SELECT name, category, description, length, sort FROM wordbooks WHERE id='cet4'").fetchone()),
            ("我的四级", "自定义", "我改过的描述", 5, 9),
        )
        self.assertEqual(
            tuple(con.execute("SELECT name, length FROM wordbooks WHERE id='pep7'").fetchone()),
            ("旧版词书", 1),
        )
        self.assertEqual(
            tuple(con.execute("SELECT name, length FROM wordbooks WHERE id='cet6'").fetchone()),
            ("CET-6", 0),
        )
        # 已有单词行不被改动；小写 "cd" 复用已有的 "CD" 词行，不新建重复大小写词
        self.assertEqual(
            tuple(con.execute(
                "SELECT word, phonetic, pos, translation, level, level_source, status, source, collins FROM words WHERE id=1"
            ).fetchone()),
            ("abandon", "/əˈbændən/", "verb", "v. 放弃\nn. 放纵", "B2", "seed", "learning", "user", 3),
        )
        self.assertEqual(con.execute("SELECT COUNT(*) FROM words WHERE word='cd'").fetchone()[0], 0)
        self.assertEqual(dict(con.execute("SELECT word, id FROM words").fetchall())["CD"], 5)
        self.assertEqual(con.execute("SELECT COUNT(*) FROM words").fetchone()[0], 5)
        # 扩展：已有行不覆盖；缺失行补入（warrant 自动带上 CURATED 例句）
        old_extra = con.execute("SELECT phonetic_uk, means_json, sentences_json FROM word_extras WHERE word_id=1").fetchone()
        self.assertEqual(tuple(old_extra), ("/old/", '["旧释义"]', '["rich sentence"]'))
        extra = con.execute("SELECT means_json, sentences_json FROM word_extras WHERE word_id=?", (warrant_id,)).fetchone()
        self.assertIn("There is no warrant", extra["sentences_json"])
        self.assertTrue(extra["means_json"])
        # 用户进度表（学习状态）完全不受影响
        self.assertEqual(con.execute("SELECT COUNT(*) FROM word_state").fetchone()[0], 2)
        self.assertEqual(
            tuple(con.execute("SELECT user_id, book_id, word_id, learned FROM word_state WHERE book_id='pep7'").fetchone()),
            ("u1", "pep7", 1, 1),
        )
        # 再次同步：幂等，不新增、不重排
        before_entries = con.execute("SELECT COUNT(*) FROM wordbook_entries").fetchone()[0]
        existing = {r["word"].casefold(): r["id"] for r in con.execute("SELECT id, word FROM words")}
        again = seed.sync_books(con, picks, existing, out=None)
        con.commit()
        self.assertEqual(
            (again["new_books"], again["new_words"], again["new_entries"], again["new_extras"]),
            (0, 0, 0, 0),
        )
        self.assertEqual(again["kept_entries"], 5)
        self.assertEqual(con.execute("SELECT COUNT(*) FROM wordbook_entries").fetchone()[0], before_entries)
        self.assertEqual(dict(con.execute("SELECT word_id, seq FROM wordbook_entries WHERE book_id='cet4'").fetchall()), rows)
        con.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
