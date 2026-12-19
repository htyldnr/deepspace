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

# id, 名称, 学段, 目标级别, 说明, 单词书, 语法书, 阅读书
_ROWS: dict[str, list[tuple[str, str, str, str, str, str | None, str | None, str | None]]] = {
    "en": [
        ("en-cefr-a1", "CEFR A1 · 基础英语", "入门 · CEFR A1", "A1", "中考核心词汇（1595 词）+ CEFR A1 基础语法（20 课）。AI 对话、剧本、阅读与纠错按 A1 入门要求生成。", "zhongkao", "stage-a1", None),
        ("en-junior-pep7a", "初中英语 · 人教版七年级上", "初中 · 七年级", "A2", "中考核心词汇（1595 词）+ 人教版七年级上册语法（10 课）。AI 按 A2 初中基础要求生成，不引入高中或大学内容。", "zhongkao", "textbook-pep7a", None),
        ("en-nce1", "英语入门 · 新概念 1 语法", "入门 · CEFR A1", "A1", "中考核心词汇（1595 词）+ 新概念英语第一册语法精选（10 课）。AI 按 A1 入门要求生成。", "zhongkao", "textbook-nce1", None),
        ("en-senior-gaokao", "高中英语 · 高考 3500", "高中 · 高考", "B1", "高考英语大纲词汇（3671 词），AI 按高中 B1 要求生成与评分。当前资源库没有高中语法教材：语法页会明确提示暂未配置，不会用初中语法顶替。", "gaokao", None, None),
        ("en-cet4", "大学英语四级 · CET-4", "大学 · CET-4", "B1", "CET-4 词库（3837 词），AI 按大学英语四级水平生成。当前暂无配套四级语法教材，语法页会明确提示。", "cet4", None, None),
        ("en-cet6", "大学英语六级 · CET-6", "大学 · CET-6", "B2", "CET-6 词库（5396 词），AI 按大学英语六级水平生成。当前暂无配套六级语法教材，语法页会明确提示。", "cet6", None, None),
        ("en-kaoyan", "考研英语 · 大纲词汇", "考研 · 进阶", "C1", "考研英语（一/二）大纲词（4801 词），AI 按考研英语进阶水平生成。当前暂无配套考研语法教材，语法页会明确提示。", "kaoyan", None, None),
        ("en-ielts", "IELTS · 雅思核心", "留学考试 · IELTS", "B2", "雅思核心词汇（5013 词），AI 按 B2 学术与生活场景要求生成。当前暂无配套雅思语法教材，语法页会明确提示。", "ielts", None, None),
        ("en-toefl", "TOEFL · 托福核心", "留学考试 · TOEFL", "C1", "托福核心词汇（6951 词），AI 按 C1 学术英语要求生成。当前暂无配套托福语法教材，语法页会明确提示。", "toefl", None, None),
        ("en-gre", "GRE · 核心词汇", "研究生考试 · GRE", "C1", "GRE 核心词汇（7479 词），AI 按 C1 高阶学术词汇与表达要求生成。当前暂无配套 GRE 语法教材，语法页会明确提示。", "gre", None, None),
    ],
    "ja": [
        ("ja-starter", "日语入门 · 五十音与日常起步", "入门 · N5", "A1", "五十音、发音与问候点餐；单词、语法、阅读共用入门教材。", "ja-starter", "ja-starter", "ja-starter"),
        ("ja-foundation", "日语基础 · 生活表达", "基础 · N4", "A2", "数字时间、出行购物与常用动词；单词、语法、阅读共用基础教材。", "ja-foundation", "ja-foundation", "ja-foundation"),
        ("ja-practical", "日语进阶 · 实用沟通", "进阶 · N3–N2", "B1", "进阶表达、动词状态与实用会话；单词、语法、阅读共用进阶教材。", "ja-practical", "ja-practical", "ja-practical"),
        ("ja-all", "日语综合 · 全部内容", "综合 · 全阶段", "B1", "涵盖入门、基础、进阶的单词、语法与阅读合集。", "ja-all", "ja-all", "ja-all"),
        ("ja-jlpt-n5", "JLPT N5 · 考级专项", "考级 · JLPT N5", "A1", "JLPT N5 核心词汇（429 词）与 N5 考点语法（12 课）；暂无配套 N5 阅读册，阅读页会明确提示。", "ja-n5-core", "ja-grammar-n5", None),
        ("ja-jlpt-n4", "JLPT N4 · 考级专项", "考级 · JLPT N4", "A2", "JLPT N4 核心词汇（482 词）与 N4 考点语法（12 课）；暂无配套 N4 阅读册，阅读页会明确提示。", "ja-n4-core", "ja-grammar-n4", None),
        ("ja-jlpt-n3", "JLPT N3 · 核心词汇", "考级 · JLPT N3", "B1", "JLPT N3 核心词汇（1255 词）；当前暂无配套 N3 语法与阅读册，对应页面会明确提示。", "ja-n3-core", None, None),
        ("ja-jlpt-n2", "JLPT N2 · 核心词汇", "考级 · JLPT N2", "B2", "JLPT N2 核心词汇（1153 词）；当前暂无配套 N2 语法与阅读册，对应页面会明确提示。", "ja-n2-core", None, None),
        ("ja-jlpt-n1", "JLPT N1 · 核心词汇", "考级 · JLPT N1", "C1", "JLPT N1 核心词汇（1751 词）；当前暂无配套 N1 语法与阅读册，对应页面会明确提示。", "ja-n1-core", None, None),
    ],
    "de": [
        ("de-a1", "德语 A1 · 生活起步", "入门 · A1", "A1", "A1 生活高频词、12 个基础语法点与 6 篇 A1 阅读共用同一课程。", "de-a1", "de-a1", "de-a1"),
        ("de-alltag", "德语 A2 · 日常表达", "基础 · A2", "A2", "A2 日常高频词、12 个基础语法点与 6 篇 A2 阅读共用同一课程。", "de-alltag", "de-alltag", "de-alltag"),
        ("de-b1", "德语 B1 · 进阶表达", "进阶 · B1", "B1", "B1 高频词、12 个进阶语法点与 6 篇 B1 阅读共用同一课程。", "de-b1", "de-b1", "de-b1"),
        ("de-g1", "德语分级词书 · A1", "分级词书 · A1", "A1", "独立分级词书（429 词），仅作为 A1 词汇专项；当前无配套语法与阅读。", "de-g1", None, None),
        ("de-g2", "德语分级词书 · A1+", "分级词书 · A1+", "A2", "A1 向 A2 过渡词汇（482 词），仅作为词汇专项；当前无配套语法与阅读。", "de-g2", None, None),
        ("de-g3", "德语分级词书 · B1", "分级词书 · B1", "B1", "B1 高频进阶词汇（1255 词），仅作为词汇专项；当前无配套语法与阅读。", "de-g3", None, None),
        ("de-g4", "德语分级词书 · B2", "分级词书 · B2", "B2", "B2 拓展阅读词汇（1153 词），仅作为词汇专项；当前无配套语法与阅读。", "de-g4", None, None),
        ("de-g5", "德语分级词书 · C1", "分级词书 · C1", "C1", "C1 高级词汇（1775 词），仅作为词汇专项；当前无配套语法与阅读。", "de-g5", None, None),
    ],
    "fr": [
        ("fr-starter", "法语入门 · 字母与日常起步", "入门 · A1", "A1", "字母、变音、联诵与问候点餐；单词、语法、阅读共用入门教材。", "fr-starter", "fr-starter", "fr-starter"),
        ("fr-foundation", "法语基础 · 生活表达", "基础 · A2", "A2", "数字时间、出行购物与常用动词；单词、语法、阅读共用基础教材。", "fr-foundation", "fr-foundation", "fr-foundation"),
        ("fr-practical", "法语进阶 · 实用沟通", "进阶 · B1", "B1", "进阶词汇、实用沟通与完整阅读；单词、语法、阅读共用进阶教材。", "fr-practical", "fr-practical", "fr-practical"),
        ("fr-all", "法语综合 · 全部内容", "综合 · 全阶段", "B1", "入门、基础、进阶三册合集，包含全部核心词汇、语法与阅读。", "fr-all", "fr-all", "fr-all"),
    ],
    "es": [
        ("es-starter", "西语入门 · 字母与日常起步", "入门 · A1", "A1", "字母、ñ 与重音、问候点餐；单词、语法、阅读共用入门教材。", "es-starter", "es-starter", "es-starter"),
        ("es-foundation", "西语基础 · 生活表达", "基础 · A2", "A2", "数字时间、出行购物与核心语法；单词、语法、阅读共用基础教材。", "es-foundation", "es-foundation", "es-foundation"),
        ("es-practical", "西语进阶 · 实用沟通", "进阶 · B1", "B1", "进阶词汇、实用沟通与完整阅读；单词、语法、阅读共用进阶教材。", "es-practical", "es-practical", "es-practical"),
        ("es-all", "西语综合 · 全部内容", "综合 · 全阶段", "B1", "入门、基础、进阶三册合集，包含全部核心词汇、语法与阅读。", "es-all", "es-all", "es-all"),
    ],
    "ko": [
        ("ko-starter", "韩语入门 · 谚文与日常起步", "入门 · A1–A2", "A1", "谚文拼读、初级词汇、12 条基础语法与 6 篇短阅读共用入门教材。", "ko-starter", "ko-starter", "ko-starter"),
        ("ko-foundation", "韩语基础 · 生活表达", "基础 · A2–B1", "A2", "中级词汇、15 条语法与 6 篇 B1 阅读共用基础教材。", "ko-foundation", "ko-foundation", "ko-foundation"),
        ("ko-practical", "韩语进阶 · 实用沟通", "进阶 · B1–B2", "B2", "高级词汇、14 条语法与 6 篇 B2 阅读共用进阶教材。", "ko-practical", "ko-practical", "ko-practical"),
        ("ko-all", "韩语综合 · 全部内容", "综合 · 全阶段", "B2", "入门、基础、进阶三册的词汇、语法与阅读合集。", "ko-all", "ko-all", "ko-all"),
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
        lines.append("课程绑定语法教材：讲解与例句须出自该教材范围。")
    else:
        lines.append("本课程没有绑定语法教材；不得自行改用其他年级/考试语法，如被问到应明确说明当前课程暂无配套语法内容。")
    if missing:
        lines.append("资料边界：" + "；".join(missing) + "。请如实说明，不编造已收录教材。")
    return "\n".join(lines)
