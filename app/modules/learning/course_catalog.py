# -*- coding: utf-8 -*-
"""统一课程目录（服务端权威）。

与前端 `web/framework/course-catalog.js` 保持同一组课程 ID、学科书映射和
CEFR 目标级别。AI 接口只信任这里的课程→级别映射，不采信客户端自报的
level，避免前端绕过统一课程设置。
"""
from __future__ import annotations

from copy import deepcopy
from typing import Any

LEARNING_CODES = ("en", "ja", "de", "fr", "es", "ko")

# CEFR 目标级别白名单：AI 生成、评分与难度上限只认这六档
VALID_LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")


def normalize_level(level: Any, default: str = "B1") -> str:
    """把任意来源的级别收敛到白名单内；无法识别时回退 default。"""
    value = str(level or "").strip().upper()
    return value if value in VALID_LEVELS else default


# id, 名称, 学段, 目标级别, 说明, 单词书, 语法书, 阅读书
_ROWS: dict[str, list[tuple[str, str, str, str, str, str | None, str | None, str | None]]] = {
    "en": [
        ("en-cefr-a1", "CEFR A1 · 基础英语", "入门 · CEFR A1", "A1", "中考核心词汇（1595 词）+ CEFR A1 累积语法（20 条）。AI 对话、剧本、阅读与纠错按 A1 入门要求生成。", "zhongkao", "stage-a1", None),
        ("en-junior-pep7a", "初中英语 · 人教版七年级上", "初中 · 七年级", "A2", "中考核心词汇（1595 词）+ 累积语法 A1–A2 共 32 条（含 A1 基础与 A2 进阶）。AI 按 A2 初中基础要求生成。", "zhongkao", "stage-a2", None),
        ("en-nce1", "英语入门 · 新概念 1 语法", "入门 · CEFR A1", "A1", "中考核心词汇（1595 词）+ CEFR A1 累积语法（20 条）。AI 按 A1 入门要求生成。", "zhongkao", "stage-a1", None),
        ("en-senior-gaokao", "高中英语 · 高考 3500", "高中 · 高考", "B1", "高考英语大纲词汇（3671 词），AI 按高中 B1 要求生成与评分。语法累积 A1–B1 共 44 条，覆盖基础、进阶与高中核心结构。", "gaokao", "stage-b1", None),
        ("en-cet4", "大学英语四级 · CET-4", "大学 · CET-4", "B1", "CET-4 词库（3837 词），AI 按大学英语四级水平生成。语法累积 A1–B1 共 44 条，覆盖基础、进阶与高中核心结构。", "cet4", "stage-b1", None),
        ("en-cet6", "大学英语六级 · CET-6", "大学 · CET-6", "B2", "CET-6 词库（5396 词），AI 按大学英语六级水平生成。语法累积 A1–B2 共 56 条，含长难句、复杂从句与高阶表达结构。", "cet6", "stage-b2", None),
        ("en-kaoyan", "考研英语 · 大纲词汇", "考研 · 进阶", "C1", "考研英语（一/二）大纲词（4801 词），AI 按考研英语进阶水平生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。", "kaoyan", "stage-c1", None),
        ("en-ielts", "IELTS · 雅思核心", "留学考试 · IELTS", "B2", "雅思核心词汇（5013 词），AI 按 B2 学术与生活场景要求生成。语法累积 A1–B2 共 56 条，含长难句、复杂从句与高阶表达结构。", "ielts", "stage-b2", None),
        ("en-toefl", "TOEFL · 托福核心", "留学考试 · TOEFL", "C1", "托福核心词汇（6951 词），AI 按 C1 学术英语要求生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。", "toefl", "stage-c1", None),
        ("en-gre", "GRE · 核心词汇", "研究生考试 · GRE", "C1", "GRE 核心词汇（7479 词），AI 按 C1 高阶学术词汇与表达要求生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。", "gre", "stage-c1", None),
    ],
    "ja": [
        ("ja-starter", "日语入门 · 五十音与日常起步", "入门 · N5", "A1", "五十音、发音与问候点餐；语法累积 N5 基础 12 课。", "ja-starter", "grammar-scope-ja-ja-starter", "ja-starter"),
        ("ja-foundation", "日语基础 · 生活表达", "基础 · N4", "A2", "数字时间、出行购物与常用动词；语法累积 N5 基础 + N4 基础 24 课。", "ja-foundation", "grammar-scope-ja-ja-foundation", "ja-foundation"),
        ("ja-practical", "日语进阶 · 实用沟通", "进阶 · N3–N2", "B1", "进阶表达、动词状态与实用会话；语法累积 N5–N3 基础与进阶内容。", "ja-practical", "grammar-scope-ja-ja-practical", "ja-practical"),
        ("ja-all", "日语综合 · 全部内容", "综合 · 全阶段", "B1", "涵盖入门、基础、进阶的单词、语法（累积 36 课）与阅读合集。", "ja-all", "grammar-scope-ja-ja-all", "ja-all"),
        ("ja-jlpt-n5", "JLPT N5 · 考级专项", "考级 · JLPT N5", "A1", "JLPT N5 核心词汇（429 词）与 N5 累积语法（12 课）；暂无配套 N5 阅读册，阅读页会明确提示。", "ja-n5-core", "grammar-scope-ja-ja-jlpt-n5", None),
        ("ja-jlpt-n4", "JLPT N4 · 考级专项", "考级 · JLPT N4", "A2", "JLPT N4 核心词汇（482 词）与累积语法（N4 基础上限 24 课，含 N5 前置）；暂无配套 N4 阅读册。", "ja-n4-core", "grammar-scope-ja-ja-jlpt-n4", None),
        ("ja-jlpt-n3", "JLPT N3 · 核心词汇", "考级 · JLPT N3", "B1", "JLPT N3 核心词汇（1255 词）；语法累积 N5 基础、N4 基础与 N3 进阶共 36 课（不含 N2/N1）；阅读尚未配套。", "ja-n3-core", "grammar-scope-ja-ja-jlpt-n3", None),
        ("ja-jlpt-n2", "JLPT N2 · 核心词汇", "考级 · JLPT N2", "B2", "JLPT N2 核心词汇（1153 词）；语法累积 N5–N2 基础与进阶共 48 条（含 N2 高阶句型）；阅读尚未配套。", "ja-n2-core", "grammar-scope-ja-ja-jlpt-n2", None),
        ("ja-jlpt-n1", "JLPT N1 · 核心词汇", "考级 · JLPT N1", "C1", "JLPT N1 核心词汇（1751 词）；语法累积 N5–N1 共 60 条（含 N2/N1 高阶句型与篇章表达）；阅读尚未配套。", "ja-n1-core", "grammar-scope-ja-ja-jlpt-n1", None),
    ],
    "de": [
        ("de-a1", "德语 A1", "A1", "A1", "A1 主课程：453 个高频词、12 条 A1 语法、6 篇阅读。", "de-a1", "grammar-scope-de-de-a1", "de-a1"),
        ("de-alltag", "德语 A2", "A2", "A2", "A2 主课程：506 个高频词、12 条 A2 语法；语法累积包含 A1 + A2 共 24 条，配 6 篇阅读。", "de-alltag", "grammar-scope-de-de-alltag", "de-alltag"),
        ("de-b1", "德语 B1", "B1", "B1", "B1 主课程：4183 个高频词、12 条 B1 语法；语法累积包含 A1–B1 共 36 条，配 6 篇阅读。", "de-b1", "grammar-scope-de-de-b1", "de-b1"),
        ("de-g1", "德语 A1 词汇", "A1", "A1", "A1 高频词汇专项：429 词；语法按 A1 累积学习，阅读未配套。", "de-g1", "grammar-scope-de-de-g1", None),
        ("de-g2", "德语 A2 词汇", "A2", "A2", "A2 高频词汇专项：482 词；语法累积 A1–A2 共 24 条，阅读未配套。", "de-g2", "grammar-scope-de-de-g2", None),
        ("de-g3", "德语 B1 词汇", "B1", "B1", "B1 高频词汇专项：1255 词；语法累积 A1–B1 共 36 条，阅读未配套。", "de-g3", "grammar-scope-de-de-g3", None),
        ("de-g4", "德语 B2 词汇", "B2", "B2", "B2 词汇专项：1153 词；语法累积 A1–B2 共 48 条，含虚拟式、被动替代式与复杂从句，阅读未配套。", "de-g4", "de-b2", None),
        ("de-g5", "德语 C1 词汇", "C1", "C1", "C1 词汇专项：1775 词；语法累积 A1–C1 共 60 条，含名词化、情态推测与高阶语篇结构，阅读未配套。", "de-g5", "de-c1", None),
    ],
    "fr": [
        ("fr-starter", "法语 A1", "A1", "A1", "字母、发音与 A1 基础词汇、18 条累积语法、阅读。", "fr-starter", "grammar-scope-fr-fr-starter", "fr-starter"),
        ("fr-foundation", "法语 A2", "A2", "A2", "A2 日常词汇、阅读；语法累积 A1 + A2 去重 24 条。", "fr-foundation", "grammar-scope-fr-fr-foundation", "fr-foundation"),
        ("fr-practical", "法语 B1", "B1", "B1", "B1 词汇、阅读；语法累积 A1–B1 去重 30 条。", "fr-practical", "grammar-scope-fr-fr-practical", "fr-practical"),
        ("fr-all", "法语 A1–B1", "A1–B1", "B1", "A1–B1 全部词汇、语法与阅读合集。", "fr-all", "grammar-scope-fr-fr-all", "fr-all"),
    ],
    "es": [
        ("es-starter", "西语 A1", "A1", "A1", "字母、发音、A1 基础词汇 650 词、18 条累积语法与阅读。", "es-starter", "grammar-scope-es-es-starter", "es-starter"),
        ("es-foundation", "西语 A2", "A2", "A2", "A2 日常词汇 750 词、阅读；语法累积 A1 + A2 去重 24 条。", "es-foundation", "grammar-scope-es-es-foundation", "es-foundation"),
        ("es-practical", "西语 B1", "B1", "B1", "B1 词汇 1400 词、阅读；语法累积 A1–B1 去重 30 条。", "es-practical", "grammar-scope-es-es-practical", "es-practical"),
        ("es-all", "西语 A1–B1", "A1–B1", "B1", "全部合集：6000 词、68 个短句、30 课语法与 9 篇阅读。", "es-all", "grammar-scope-es-es-all", "es-all"),
    ],
    "ko": [
        ("ko-starter", "韩语 A1–A2", "A1–A2", "A1", "入门课程：韩文字母、发音、1689 个基础词、12 条 A1 语法与 6 篇阅读。", "ko-starter", "grammar-scope-ko-ko-starter", "ko-starter"),
        ("ko-foundation", "韩语 A2–B1", "A2–B1", "A2", "基础课程：3570 个词与 6 篇阅读；语法累积入门 + 基础去重 27 条。", "ko-foundation", "grammar-scope-ko-ko-foundation", "ko-foundation"),
        ("ko-practical", "韩语 B1–B2", "B1–B2", "B2", "进阶课程：4539 个词与 6 篇阅读；语法累积入门 + 基础 + 进阶共 41 条。", "ko-practical", "grammar-scope-ko-ko-practical", "ko-practical"),
        ("ko-all", "韩语 A1–B2", "A1–B2", "B2", "全部课程合集：字母、词汇、短句、语法与阅读。", "ko-all", "grammar-scope-ko-ko-all", "ko-all"),
    ],
}


def _build() -> dict[str, list[dict[str, Any]]]:
    out: dict[str, list[dict[str, Any]]] = {}
    for lang, rows in _ROWS.items():
        items: list[dict[str, Any]] = []
        for cid, name, stage, level, desc, word, grammar, reading in rows:
            books = {"word": word, "grammar": grammar, "reading": reading}
            items.append({
                "id": cid, "name": name, "stage": stage, "level": level,
                "desc": desc, "aiLevel": level, "books": books,
            })
        out[lang] = items
    return out


CATALOG: dict[str, list[dict[str, Any]]] = _build()


def list_courses(lang: str) -> list[dict[str, Any]]:
    return deepcopy(CATALOG.get(str(lang or "").strip().lower(), []))


def find_course(lang: str, course_id: str) -> dict[str, Any] | None:
    lang = str(lang or "").strip().lower()
    cid = str(course_id or "").strip()
    for c in CATALOG.get(lang, []):
        if c["id"] == cid:
            return deepcopy(c)
    return None


def findByBook(lang: str, module: str, book_id: str) -> dict[str, Any] | None:
    if not book_id:
        return None
    for c in CATALOG.get(str(lang or "").strip().lower(), []):
        if c["books"].get(module) == book_id:
            return deepcopy(c)
    return None


def default_course(lang: str) -> dict[str, Any] | None:
    arr = CATALOG.get(str(lang or "").strip().lower(), [])
    return deepcopy(arr[0]) if arr else None


def normalize_course_id(lang: str, course_id: Any, *, fallback_default: bool = True) -> str:
    """Validate a stored course id for a language; legacy/empty → default."""
    raw = str(course_id or "").strip()
    if raw and find_course(lang, raw):
        return raw
    if fallback_default:
        c = default_course(lang)
        return c["id"] if c else ""
    return ""


def context_for(course: dict[str, Any]) -> str:
    books = course.get("books") or {}
    missing: list[str] = []
    if not books.get("grammar"):
        missing.append("语法教材暂未配置")
    if not books.get("reading"):
        missing.append("配套阅读册暂未配置")
    lines = [
        "【统一课程约束｜服务端权威，必须遵守】",
        f"当前课程：{course['name']}（course_id={course['id']}；学段：{course['stage']}；目标级别：{course['level']}）。",
        "本课程由学习者在统一课程选择器中选定，适用于单词、语法、阅读与 AI 助手。",
        "所有对话、剧本、阅读、纠错评分、题目讲解与例句必须严格匹配该课程的学段、教材范围和目标难度：不得引入高一级或低一级学段的内容，不得用其他教材/考试的要求替代。",
        "对话/剧本/阅读难度上限与评分基准固定为课程目标级别；即使页面或用户要求更高级别，也不得越过本课程范围。",
    ]
    if books.get("word"):
        lines.append(f"课程绑定词书：{course['name']}。英语课程请优先使用词表中的课程词汇；非英语只使用当前语种资源。")
    if books.get("grammar"):
        lines.append(
            "课程绑定语法范围：按当前课程目标级别使用对应语法范围；"
            "凡属累积编排的语法册，包含该目标级别及以下已收录的知识点，"
            "不纳入高于目标级别的内容；讲解与例句须匹配该学段与目标难度。"
        )
    else:
        lines.append("本课程没有绑定语法教材；不得自行改用其他年级/考试语法，如被问到应明确说明当前课程暂无配套语法内容。")
    if missing:
        lines.append("资料边界：" + "；".join(missing) + "。请如实说明，不编造已收录教材。")
    return "\n".join(lines)
