# -*- coding: utf-8 -*-
"""统一 AI 工作台后端离线回归。

运行（必须用隔离数据目录与发行模式，绝不碰真实 data/ 或真实模型）：
  DEEPSPACE_DATA_DIR=<workspace>/.pm-qa/wb-backend-test DEEPSPACE_RELEASE=1 \
  PYTHONDONTWRITEBYTECODE=1 .venv/Scripts/python.exe scripts/framework/test_ai_workbench_backend.py

真实模型调用被确定性 fake 替换，只验证：数据库/迁移、会话与书架 CRUD、工具编排、
严格双语校验、版本更新、失败不污染数据、旧文章只读兼容。fake 内容不代表真实模型质量。
"""
from __future__ import annotations

import json
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core import database  # noqa: E402
from app.infra import llm  # noqa: E402
from app.modules.ai import workbench_repo as repo  # noqa: E402
from app.modules.ai import workbench_service as svc  # noqa: E402
from app.modules.ai.workbench_schemas import WbMessageIn, WbProfileIn  # noqa: E402
from app.modules.ai import repository as old_repo  # noqa: E402


def _reading_payload(revise: bool = False) -> dict:
    second = (
        "There she buys bread and coffee."
        if revise else
        "There she buys fresh bread, drinks a cup of coffee and talks with the friendly shopkeeper."
    )
    second_zh = (
        "在那里，她买了面包和咖啡。"
        if revise else
        "在那里，她买了新鲜面包，喝了一杯咖啡，还和友好的店主聊了天。"
    )
    return {
        "title": "A Morning at the Market",
        "title_zh": "集市里的清晨",
        "summary_zh": "一段简单的生活小记，适合练习一般现在时。",
        "level": "A1",
        "estimated_minutes": 2,
        "paragraphs": [
            {
                "sentences": [
                    {
                        "text": "Mia visits a small market every Saturday morning.",
                        "zh": "米娅每个星期六早上都会去一个小集市。",
                        "vocab": [{"word": "market", "pos": "n.", "meaning": "集市；市场"}],
                        "grammar": "一般现在时表示经常发生的动作。",
                    },
                    {
                        "text": "She likes the fresh fruit and the warm smile of the old baker.",
                        "zh": "她喜欢新鲜的水果，也喜欢老面包师温暖的笑容。",
                        "vocab": [{"word": "fresh", "pos": "adj.", "meaning": "新鲜的"}],
                        "grammar": "like 后接名词或动名词作宾语。",
                    },
                ]
            },
            {
                "sentences": [
                    {"text": second, "zh": second_zh,
                     "vocab": [{"word": "bread", "pos": "n.", "meaning": "面包"}],
                     "grammar": "and 连接并列的动作。"}
                ]
            },
        ],
        "suggested_questions": ["米娅星期六早上去了哪里？"],
    }


def _dialogue_payload(revise: bool = False) -> dict:
    anna = (
        "Good evening, sir. Welcome to Harbor Hotel. How may I help you today?"
        if revise else
        "Good evening. Welcome to Harbor Hotel. What can I do for you?"
    )
    return {
        "title": "Checking In at Harbor Hotel",
        "title_zh": "海港酒店入住",
        "summary_zh": "旅客到达酒店，四名员工互相配合完成入住接待。",
        "level": "A2",
        "characters": [
            {"name": "Anna", "role_zh": "前台接待，礼貌细心"},
            {"name": "Leo", "role_zh": "行李员，热情开朗"},
            {"name": "Mr. Green", "role_zh": "刚刚到达的旅客"},
            {"name": "Manager Wu", "role_zh": "值班经理，负责处理特殊要求"},
        ],
        "lines": [
            {"speaker": "Anna", "text": anna, "zh": "晚上好，先生。欢迎来到海港酒店，今天我能为您做什么？"},
            {"speaker": "Mr. Green", "text": "Good evening. I have a reservation for two nights.", "zh": "晚上好，我预订了两晚的房间。"},
            {"speaker": "Leo", "text": "Good evening, Mr. Green. May I help you with your bags?", "zh": "晚上好，格林先生。需要我帮您拿行李吗？"},
            {"speaker": "Manager Wu", "text": "Welcome back. We have prepared a quiet room for you.", "zh": "欢迎回来。我们为您准备了一间安静的房间。"},
            {"speaker": "Mr. Green", "text": "Thank you all. That sounds wonderful.", "zh": "谢谢大家，听起来太好了。"},
        ],
        "suggested_questions": ["谁帮格林先生拿行李？"],
    }


FAKE = {"mode": "ok", "plans": []}


def _plan_from_user(user: str) -> str:
    tail = user.split("用户最新输入：", 1)[-1].split("\n", 1)[0]
    if "意图调度器" not in user and not tail:
        return "chat"
    if any(w in tail for w in ("拟一篇", "写一篇", "生成一篇")) and "阅读" in user:
        # 可能是写新文章，也可能当前是演绎；由调用方进一步用上下文判断
        pass
    if "解释一下" in tail or "你好" in tail:
        return "chat"
    if any(w in tail for w in ("演绎", "扮演", "四人")):
        if any(w in tail for w in ("改", "调整")) and "当前打开的成果类型：dialogue" in user:
            return "dialogue.revise"
        return "dialogue.create"
    if any(w in tail for w in ("拟一篇", "写一篇", "写的")) and any(w in tail for w in ("文章", "阅读", "故事", "短文", "材料")):
        if "当前打开的成果类型：reading" in user and not any(w in tail for w in ("帮我拟", "写一篇新")):
            return "reading.revise"
        return "reading.create"
    if any(w in tail for w in ("第二段", "简单点", "生词", "改得")) and "当前打开的成果类型：reading" in user:
        return "reading.revise"
    if any(w in tail for w in ("台词", "改得")) and "当前打开的成果类型：dialogue" in user:
        return "dialogue.revise"
    return "chat"


def fake_complete_json(system: str, user: str, **kwargs):
    if "意图调度器" in system:
        action = _plan_from_user(user)
        FAKE["plans"].append(action)
        return {"action": action, "reason": "test"}
    if "阅读工具" in system:
        if FAKE["mode"] == "bad_schema":
            return {"title": "Broken", "title_zh": "缺译文", "paragraphs": [{"sentences": [{"text": "Only English."}]}]}
        return _reading_payload(revise=("当前阅读稿" in user))
    if "演绎工具" in system:
        if FAKE["mode"] == "bad_schema":
            return {"title": "Broken", "title_zh": "坏对白", "characters": [{"name": "Anna", "role_zh": "前台"}],
                    "lines": [{"speaker": "Ghost", "text": "Hello there.", "zh": "你好。"}]}
        return _dialogue_payload(revise=("当前演绎稿" in user))
    raise AssertionError("unexpected complete_json call")


def fake_call_messages(messages, **kwargs):
    last = messages[-1]["content"] if messages else ""
    return "这是离线测试的普通回复，没有调用真实模型。" + ("（已收到你的问题）" if last else "")


def main() -> int:
    assert str(__import__("os").environ.get("DEEPSPACE_DATA_DIR") or ""), "必须显式设置隔离 DEEPSPACE_DATA_DIR"
    con = database.connect()
    version = database.migrate(con)
    assert version >= 13, version
    tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    for t in ("ai_workbench_sessions", "ai_workbench_messages", "ai_workbench_artifacts", "ai_workbench_memory"):
        assert t in tables, t

    # 1) 无 Key 状态：发行模式 -> 中性未配置
    st = svc.status()
    assert st.get("ready") is False and st.get("channel") != "user", st
    # profile 默认 + 用户显式偏好
    prof = svc.get_profile(con, lang="en", course_id="en-cet4")
    assert prof["course"]["id"] == "en-cet4" and prof["facts"] == [] and prof["derived"]["artifacts"] == {"reading": 0, "dialogue": 0}
    saved = svc.save_profile_facts(con, WbProfileIn(lang="en", facts=[
        "喜欢先读双语再做题", "  喜欢先读双语再做题 ", "希望多解释定语从句", "a", "b", "c", "d", "e"]))
    assert len(saved["facts"]) == 7 and saved["facts"][0] == "喜欢先读双语再做题", saved["facts"]
    assert len(saved["facts"]) == len(set(saved["facts"]))
    # 语种隔离
    assert svc.get_profile(con, lang="de", course_id="de-a1")["facts"] == []

    # 2) 会话基础 + 无 Key 真错误不生成假成果
    session = svc.create_session(con, lang="en", course_id="en-cet4")
    sid = session["id"]
    assert session["title"] == "新对话" and session["messages"] == []
    try:
        svc.send_message(con, sid, WbMessageIn(message="帮我写一篇关于习惯的英语文章", lang="en", course_id="en-cet4"))
        raise AssertionError("release 无 Key 应失败")
    except llm.LLMError as exc:
        assert exc.code == "no_key", exc.code
    after_fail = svc.get_session(con, sid)
    assert len(after_fail["messages"]) == 1 and after_fail["messages"][0]["role"] == "user"
    assert svc.list_artifacts(con, lang="en")["counts"] == {"all": 0, "reading": 0, "dialogue": 0}

    old_complete, old_call = llm.complete_json, llm.call_messages
    llm.complete_json = fake_complete_json
    llm.call_messages = fake_call_messages
    try:
        # 3) reading.create
        FAKE["mode"] = "ok"
        res = svc.send_message(con, sid, WbMessageIn(message="帮我拟一篇英语阅读文章：A Morning at the Market，简单一点。", lang="en", course_id="en-cet4"))
        assert res["action"] == "reading.create" and res["tool"] == "reading", res["action"]
        art = res["artifact"]
        aid = art["id"]
        assert aid.startswith("a") and art["kind"] == "reading" and art["version"] == 1
        assert art["title"] == "A Morning at the Market" and art["title_zh"] == "集市里的清晨"
        assert art["counts"]["paragraph_count"] == 2 and art["counts"]["sentence_count"] == 3
        sents = [s for p in art["data"]["paragraphs"] for s in p["sentences"]]
        assert all(s["text"] and s["zh"] and __import__("re").search(r"[\u4e00-\u9fff]", s["zh"]) for s in sents)
        assert res["assistant_message"]["artifact"]["id"] == aid
        # 4) reading.revise -> same id, version+1, library count unchanged
        res2 = svc.send_message(con, sid, WbMessageIn(message="第二段再简单些，把生词加上中文注释。", lang="en", course_id="en-cet4"))
        assert res2["action"] == "reading.revise" and res2["tool"] == "reading" and res2["artifact"]["id"] == aid
        assert res2["artifact"]["version"] == 2
        assert res2["artifact"]["data"]["paragraphs"][1]["sentences"][0]["text"] == "There she buys bread and coffee."
        counts = svc.list_artifacts(con, lang="en")["counts"]
        assert counts == {"all": 1, "reading": 1, "dialogue": 0}, counts
        # 5) dialogue.create from reading active (four roles)
        res3 = svc.send_message(con, sid, WbMessageIn(message="把这段改成四人酒店前台入住演绎。", lang="en", course_id="en-cet4"))
        assert res3["action"] == "dialogue.create" and res3["tool"] == "dialogue", res3["action"]
        d = res3["artifact"]
        assert d["kind"] == "dialogue" and d["version"] == 1 and d["id"] != aid
        assert len(d["data"]["characters"]) == 4 and len(d["data"]["lines"]) == 5
        names = {c["name"] for c in d["data"]["characters"]}
        assert all(line["speaker"] in names and line["text"] and line["zh"] for line in d["data"]["lines"])
        did = d["id"]
        # 6) dialogue.revise -> same id version 2
        res4 = svc.send_message(con, sid, WbMessageIn(message="把前台 Anna 的台词改得更礼貌些。", lang="en", course_id="en-cet4"))
        assert res4["action"] == "dialogue.revise" and res4["tool"] == "dialogue" and res4["artifact"]["id"] == did
        assert res4["artifact"]["version"] == 2
        assert "How may I help you" in res4["artifact"]["data"]["lines"][0]["text"]
        # 7) chat -> no tool, natural reply
        res5 = svc.send_message(con, sid, WbMessageIn(message="请用简单英语解释一下一般现在时。", lang="en", course_id="en-cet4"))
        assert res5["action"] == "chat" and res5["tool"] is None and res5["artifact"] is None
        assert "离线测试" in res5["assistant_message"]["content"]
        detail = svc.get_session(con, sid)
        assert detail["active_artifact"]["id"] == did
        roles = [m["role"] for m in detail["messages"]]
        assert roles.count("assistant") == 5, roles

        # 8) schema validation failure: no artifact update/save, no assistant message
        before_msgs = len(repo.list_message_rows(con, sid))
        before_rows = len(repo.list_artifact_rows(con, "local", "en"))
        FAKE["mode"] = "bad_schema"
        try:
            svc.send_message(con, sid, WbMessageIn(message="请帮我写一篇新文章《A New Day》。", lang="en", course_id="en-cet4"))
            raise AssertionError("坏结构应被拦截")
        except llm.LLMError as exc:
            assert exc.code == "bad_schema", exc.code
        assert len(repo.list_artifact_rows(con, "local", "en")) == before_rows
        assert len(repo.list_message_rows(con, sid)) == before_msgs + 1  # 只增加用户消息
        assert repo.list_message_rows(con, sid)[-1]["role"] == "user"
        # direct normalizer checks
        try:
            svc._normalize_reading({"title": "X", "title_zh": "标题", "paragraphs": [{"sentences": [{"text": "Hello."}]}]}, "en", {"level": "A1"})
            raise AssertionError("缺译文应失败")
        except ValueError:
            pass
        try:
            svc._normalize_dialogue({"title": "A", "title_zh": "甲", "characters": [{"name": "ANNA"}],
                                     "lines": [{"speaker": "BOB", "text": "Hi.", "zh": "你好。"}]}, "en", {"level": "A1"})
            raise AssertionError("未登记说话人应失败")
        except ValueError:
            pass
    finally:
        llm.complete_json, llm.call_messages = old_complete, old_call
        FAKE["mode"] = "ok"

    # 9) 旧 ai_articles 兼容上架，只读不可编辑；不影响旧表
    legacy = old_repo.insert_article(
        con, user_id="local", title="Old Story", topic="life", level="A1", genre="story",
        paragraphs_json=json.dumps([[{"en": "This is an old sentence.", "zh": "这是一句旧句子。"}]], ensure_ascii=False),
        summary_zh="旧稿摘要。", target_words_json="[]", created_at="2024-01-01 08:00:00",
        lang="en", meta_json=json.dumps({"title_zh": "旧故事"}, ensure_ascii=False),
    )
    lib = svc.list_artifacts(con, lang="en")
    assert lib["counts"] == {"all": 3, "reading": 2, "dialogue": 1}, lib["counts"]
    legacy_item = next(x for x in lib["items"] if x["id"] == f"legacy-{legacy}")
    assert legacy_item["source"] == "legacy" and legacy_item["editable"] is False and legacy_item["title_zh"] == "旧故事"
    old_full = svc.get_artifact(con, f"legacy-{legacy}")
    assert old_full["data"]["paragraphs"][0]["sentences"][0]["zh"] == "这是一句旧句子。"
    # 类型筛选 + counts 仍是全量分布
    only_reading = svc.list_artifacts(con, lang="en", kind="reading")
    assert len(only_reading["items"]) == 2 and only_reading["counts"] == {"all": 3, "reading": 2, "dialogue": 1}
    # 10) 删除会话保留成果；删除旧/新成果仅删除目标
    svc.delete_session(con, sid)
    try:
        svc.get_session(con, sid)
        raise AssertionError("删除后不应存在")
    except LookupError:
        pass
    lib2 = svc.list_artifacts(con, lang="en")
    assert lib2["counts"] == {"all": 3, "reading": 2, "dialogue": 1}
    assert all(x["session_id"] is None for x in lib2["items"] if x["source"] == "workbench")
    svc.delete_artifact(con, aid)
    assert svc.get_artifact(con, did)["kind"] == "dialogue"
    assert svc.get_artifact(con, f"legacy-{legacy}")["title"] == "Old Story"
    svc.delete_artifact(con, f"legacy-{legacy}")
    try:
        svc.get_artifact(con, f"legacy-{legacy}")
        raise AssertionError("旧文章删除后不应存在")
    except LookupError:
        pass
    # 11) 新会话、列表按语种隔离
    s_de = svc.create_session(con, lang="de", course_id="de-a1")
    assert svc.get_session(con, s_de["id"])["course_id"] == "de-a1"
    assert len(svc.list_sessions(con, lang="en")["items"]) == 0
    assert len(svc.list_sessions(con, lang="de")["items"]) == 1
    con.close()
    print("AI_WORKBENCH_BACKEND_OK: migration, no-key truth, profile, create/revise reading+dialogue, chat, schema guard, legacy library, deletion persistence")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception:
        traceback.print_exc()
        raise SystemExit(1)
