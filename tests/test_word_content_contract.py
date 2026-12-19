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
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VALIDATOR_PATH = ROOT / "scripts" / "content_pipeline" / "validate_word_content.py"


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


if __name__ == "__main__":
    unittest.main(verbosity=2)
