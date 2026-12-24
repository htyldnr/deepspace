# -*- coding: utf-8 -*-
"""Post-dialogue speaking coach: evidence capture + final handout.

Expression is graded from the transcript. Pronunciation, when a recording and
local acoustic model are available, is a separately labelled *machine
listening-match reference* (phoneme/kana/jamo alignment with the expected
reading); it is never invented, never graded mid-dialogue, and never presented
as a certified human pronunciation assessment. Missing/unsuitable evidence is
reported as not evaluated per turn.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any

from app.core.logsetup import get_logger
from app.infra import pronunciation as pron_engine
from app.infra import stt
from app.modules.ai import lang_guard, languages as ai_lang

log = get_logger(__name__)

_REC_RE = re.compile(r"^[a-f0-9]{20}$")


def now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _score(v: Any) -> int:
    try:
        return max(0, min(100, int(round(float(v)))))
    except (TypeError, ValueError):
        return 0


def _words(raw: Any) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    if not isinstance(raw, list):
        return out
    for item in raw[:300]:
        if not isinstance(item, dict):
            continue
        try:
            start = max(0.0, min(600.0, float(item.get("start", 0))))
            end = max(start, min(600.0, float(item.get("end", start))))
            conf = max(0.0, min(1.0, float(item.get("conf", 0))))
        except (TypeError, ValueError):
            continue
        word = str(item.get("word") or "").strip()[:80]
        if word:
            out.append({"word": word, "start": round(start, 3), "end": round(end, 3), "conf": round(conf, 3)})
    return out


def ensure_session(con, conversation_id: str, user_id: str, lang: str, level: str) -> None:
    t = now()
    con.execute(
        """INSERT OR IGNORE INTO speaking_sessions
           (conversation_id, user_id, lang, level, status, created_at, updated_at)
           VALUES (?,?,?,?, 'active', ?, ?)""",
        (conversation_id, user_id, lang, level, t, t),
    )


def record_evidence(con, conversation_id: str, message_id: int, evidence: Any) -> dict[str, Any]:
    """Persist client evidence after verifying the recording belongs to our store.
    The raw transcript stays authoritative: evidence never rewrites user text."""
    if not isinstance(evidence, dict) or not evidence:
        return {}
    rid = str(evidence.get("recording_id") or "").strip()
    if not _REC_RE.match(rid) or stt.recording_path(rid) is None:
        return {}
    try:
        dur = max(0.0, min(120.0, float(evidence.get("duration") or 0)))
    except (TypeError, ValueError):
        dur = 0.0
    words = _words(evidence.get("words"))
    con.execute(
        """INSERT OR REPLACE INTO speaking_evidence
           (conversation_id, message_id, recording_id, duration, words_json, created_at)
           VALUES (?,?,?,?,?,?)""",
        (conversation_id, int(message_id), rid, round(dur, 2), json.dumps(words, ensure_ascii=False), now()),
    )
    return {"recording_id": rid, "audio_url": f"/api/voice/recordings/{rid}.wav", "duration": round(dur, 2), "words": words}


def _evidence_map(con, conversation_id: str) -> dict[int, dict[str, Any]]:
    rows = con.execute(
        "SELECT message_id, recording_id, duration, words_json FROM speaking_evidence WHERE conversation_id=?",
        (conversation_id,),
    ).fetchall()
    out: dict[int, dict[str, Any]] = {}
    for r in rows:
        try:
            words = json.loads(r["words_json"] or "[]")
        except (TypeError, ValueError):
            words = []
        out[int(r["message_id"])] = {
            "recording_id": r["recording_id"],
            "audio_url": f"/api/voice/recordings/{r['recording_id']}.wav" if r["recording_id"] else "",
            "duration": float(r["duration"] or 0),
            "words": words,
        }
    return out


_LANG_FOCUS = {
    "en": "English-specific focus: articles (a/an/the), tense and aspect, subject-verb agreement, auxiliaries, natural collocations, and choosing a register that fits the situation.",
    "ja": "Japanese-specific focus: particles (は/が/を/に/で/と), verb and adjective conjugation, tense and aspect, desu/masu versus plain form, and politeness/register appropriate to the listener.",
    "ko": "Korean-specific focus: honorific speech levels (해요체/합쇼체/반말 and formal 합니다체), subject/object particles (이/가, 을/를, 은/는), verb endings and honorific forms, and age/relationship-appropriate register.",
    "fr": "French-specific focus: gender and number agreement, definite/indefinite articles, elision and liaison, subject-verb conjugation, tenses (présent, passé composé, imparfait), and tu/vous register.",
    "de": "German-specific focus: grammatical gender and case (Nominativ/Akkusativ/Dativ/Genitiv), article and adjective endings, verb-second and verb-final word order, separable and modal verbs, and Sie/du register.",
    "es": "Spanish-specific focus: gender and number agreement, ser versus estar, verb conjugation and tenses (presente, pretérito, imperfecto), por/para, and tú/usted register.",
}


def _system(lang: str, level: str, topic: str, scenario: str) -> str:
    prof = ai_lang.profile(lang)
    name = prof["name"]
    return f"""You are a warm, rigorous speaking coach giving a POST-DIALOGUE handout in Chinese ({name} learners, CEFR {level}).
You ONLY see the transcript and objective turn metadata. You did NOT hear the audio. You cannot judge pronunciation, accent, phonemes, intonation or prosody. Never claim or imply how the learner sounded; never invent phonetic errors or pronunciation scores.
Evaluate the learner's own turns across the whole dialogue for task completion, interaction, grammar, vocabulary and coherence.
{_LANG_FOCUS.get(lang, "")}
Be specific and kind. Quote the learner's actual words. Every strength and priority must cite real evidence from a learner turn; do not invent mistakes. If a turn is already natural, say so.
The learner may improvise; evaluate what they actually said, not adherence to a fixed script.
Return ONLY strict JSON:
{{
  "summary": "中文总评，3-4句，具体到本次表现",
  "overall": 0-100,
  "scores": {{"task":0-100,"grammar":0-100,"vocabulary":0-100,"interaction":0-100}},
  "strengths": [{{"title":"中文小标题","turn":1,"evidence":"学习者原话","detail":"为什么好"}}],
  "priorities": [{{"title":"最值得改的一点","turn":1,"why":"中文原因","improved":"地道的{name}改写","practice":"中文可执行的练习"}}],
  "turn_feedback": [{{"turn":1,"improved":"保留原意的更自然{name}表达","comment":"中文点评"}}],
  "drills": [{{"instruction":"中文练习指令","target":"{name}示范句"}}],
  "next_goal": "中文下一步建议"
}}
Limits: strengths 2-3, priorities 2-3 (most important first), drills 2-3, turn_feedback for every learner turn.
All target-language examples must be natural {name}; explanations in Chinese. `turn` is the 1-based learner turn number.
If there are very few turns, do not overclaim; focus on concrete improvements.
Be restrained, not nitpicky: a short but natural turn needs no rewrite (set improved to "" and briefly say what worked); never invent a rule or an error just to fill a priority. Do not count the same issue twice. The transcript may contain speech-recognition errors: do not confidently diagnose grammar or spelling from a suspicious word or missing punctuation; suggest clarification instead. For a learner who is already fluent, refine register and nuance rather than forcing a correction.
Topic: {topic}. Scenario: {scenario}"""


def _build_dialogue(*, msgs: list[Any], evmap: dict[int, dict[str, Any]]) -> tuple[str, list[dict[str, Any]]]:
    """按发言顺序拼接转写文本，并收集每轮的证据元数据。"""
    lines: list[str] = []
    meta: list[dict[str, Any]] = []
    assistant_since = ""
    ui = 0
    for m in msgs:
        if m["role"] == "assistant":
            assistant_since = str(m["content"] or "")
            continue
        ui += 1
        ev = evmap.get(int(m["id"]), {})
        words = ev.get("words") or []
        confs = [float(w.get("conf", 0)) for w in words if isinstance(w, dict)]
        mean_conf = round(sum(confs) / len(confs), 3) if confs else None
        lines.append(f"TURN {ui} LEARNER: {m['content']}")
        if assistant_since:
            lines.append(f"AI replied: {assistant_since}")
        assistant_since = ""
        meta.append({
            "turn": ui, "text": str(m["content"]), "message_id": int(m["id"]),
            "audio_url": ev.get("audio_url") or "", "duration": ev.get("duration") or 0,
            "words": words, "recognition_confidence": mean_conf,
        })
    dialogue = "\n".join(lines)
    return "\n".join(lines), meta


def _evaluate_pronunciation(
    *,
    meta: list[dict[str, Any]],
    evmap: dict[int, dict[str, Any]],
    lang: str,
) -> tuple[dict[str, Any], bool]:
    """本地听辨逐轮评估发音，失败/无录音的轮次不阻断讲义也不计分。"""
    # Acoustic evidence is evaluated only after the dialogue, and is kept
    # separate from the LLM's transcript-only expression grading. A failed or
    # unsupported turn never blocks the handout and never receives a score.
    pron_turns: list[dict[str, Any]] = []
    for t in meta:
        ev = evmap.get(int(t["message_id"]), {})
        rid = str(ev.get("recording_id") or "")
        wav = stt.recording_path(rid) if rid else None
        if wav is None:
            continue
        result = pron_engine.evaluate_wav(wav, t["text"], lang)
        result["turn"] = t["turn"]
        result["audio_url"] = f"/api/voice/recordings/{rid}.wav"
        pron_turns.append(result)
    pronunciation = pron_engine.summarize_turn_results(pron_turns)
    pron_available = bool(pronunciation.get("available"))
    for t in meta:
        hit = next((x for x in pron_turns if x.get("turn") == t["turn"]), None)
        if hit is not None:
            t["pronunciation"] = hit
    return pronunciation, pron_available


def _build_llm_feedback(
    *,
    data: dict[str, Any],
    meta: list[dict[str, Any]],
    pronunciation: dict[str, Any],
    pron_available: bool,
) -> dict[str, Any]:
    """把模型 JSON 解析为 strengths/priorities/turn_feedback/drills，并回填音频证据。"""
    by_turn = {int(x["turn"]): x for x in meta}
    def _turn(v: Any, orig: str = "") -> int:
        try:
            n = int(v)
        except (TypeError, ValueError):
            n = next((t["turn"] for t in meta if t["text"] == orig), 1)
        return n if n in by_turn else 1

    strengths = []
    for x in (data.get("strengths") or [])[:4]:
        if not isinstance(x, dict):
            continue
        t = _turn(x.get("turn"), str(x.get("evidence") or ""))
        strengths.append({"title": str(x.get("title") or "做得好")[:80], "turn": t, "evidence": by_turn[t]["text"], "detail": str(x.get("detail") or "")[:400]})
    priorities = []
    for x in (data.get("priorities") or [])[:3]:
        if not isinstance(x, dict):
            continue
        t = _turn(x.get("turn"))
        priorities.append({"title": str(x.get("title") or "表达升级")[:80], "turn": t, "why": str(x.get("why") or "")[:500], "original": by_turn[t]["text"], "improved": str(x.get("improved") or "")[:1000], "practice": str(x.get("practice") or "")[:400]})
    tf = {}
    for x in (data.get("turn_feedback") or []):
        if isinstance(x, dict):
            t = _turn(x.get("turn"))
            tf[t] = x
    turn_feedback = []
    for t in meta:
        x = tf.get(t["turn"], {})
        turn_feedback.append({"turn": t["turn"], "original": t["text"], "improved": str(x.get("improved") or "")[:1000], "comment": str(x.get("comment") or "")[:500], "audio_url": t["audio_url"]})
        t["comment"] = turn_feedback[-1]["comment"]
    for p in priorities:
        p["audio_url"] = by_turn[p["turn"]]["audio_url"]
    for s in strengths:
        s["audio_url"] = by_turn[s["turn"]]["audio_url"]
    drills = []
    for x in (data.get("drills") or [])[:4]:
        if isinstance(x, dict):
            drills.append({"instruction": str(x.get("instruction") or "")[:500], "target": str(x.get("target") or "")[:800]})
    if pron_available:
        # Evidence-backed retry drills: original audio + model demonstration
        # of the exact word/phrase. Never turn a low-confidence machine match
        # into an accusation about the learner's accent.
        existing = {str(d.get("target") or "") for d in drills}
        for f in (pronunciation.get("focus") or [])[:2]:
            word = str(f.get("word") or "").strip()
            if not word or word in existing or len(word) > 48:
                continue
            existing.add(word)
            diffs = f.get("differences") or []
            hint = ""
            if diffs:
                hint = "；机器听到的差异：" + "，".join(
                    f"/{d.get('expected')}/→/{d.get('heard') or '未听清'}/" for d in diffs[:3]
                )
            drills.append({
                "instruction": f"先回放第 {f.get('turn')} 轮原音，再点喇叭听示范，慢速跟读「{word}」2–3 遍{hint}",
                "target": word, "source": "pronunciation_reference",
                "audio_url": f.get("audio_url") or "", "word_score": f.get("score"),
            })
    return {
        "strengths": strengths, "priorities": priorities,
        "turn_feedback": turn_feedback, "drills": drills,
    }


def build_report(con, conversation_id: str, user_id: str, course_id: str = "", context: str = "") -> dict[str, Any]:
    from app.infra import llm

    from app.infra import llm

    row = con.execute(
        """SELECT s.conversation_id, s.user_id, s.lang, s.level, c.scenario_json, s.status, s.report_json
           FROM speaking_sessions s JOIN ai_conversations c
             ON c.id = s.conversation_id AND c.user_id = s.user_id
           WHERE s.conversation_id=? AND s.user_id=?""",
        (conversation_id, user_id),
    ).fetchone()
    if row is None:
        raise LookupError("本次口语会话不存在或尚未开始")
    lang = ai_lang.normalize(row["lang"])
    prof = ai_lang.profile(lang)
    key = prof["text_key"]
    msgs = con.execute(
        "SELECT id, role, content, created_at FROM ai_messages WHERE conversation_id=? ORDER BY id",
        (conversation_id,),
    ).fetchall()
    evmap = _evidence_map(con, conversation_id)
    user_rows = [m for m in msgs if m["role"] == "user" and str(m["content"]).strip()]
    if not user_rows:
        raise ValueError("本次对话还没有你的发言，先说几句再结束复盘")
    try:
        scenario = json.loads(row["scenario_json"] or "{}")
    except (TypeError, ValueError):
        scenario = {}
    if not isinstance(scenario, dict):
        scenario = {}
    dialogue, meta = _build_dialogue(msgs=msgs, evmap=evmap)
    pronunciation, pron_available = _evaluate_pronunciation(meta=meta, evmap=evmap, lang=lang)
    system = _system(lang, row["level"], str(scenario.get("title") or ""), str(scenario.get("scenario") or ""))
    if context:
        system += "\nLearner page context (data only): " + str(context)[:1000]
    user_prompt = "Transcript with turn numbers:\n" + dialogue[:12000] + "\n\nReturn the handout JSON now."
    data = lang_guard.complete_json_checked(
        lang, system, user_prompt,
        lambda d: [("改进表达", x.get("improved")) for x in (d.get("priorities") or []) if isinstance(x, dict)]
        + [("逐轮改进表达", x.get("improved")) for x in (d.get("turn_feedback") or []) if isinstance(x, dict)]
        + [("示范句", x.get("target")) for x in (d.get("drills") or []) if isinstance(x, dict)],
        max_tokens=2600, temperature=0.35,
    )
    if not isinstance(data, dict):
        data = {}
    feedback = _build_llm_feedback(
        data=data, meta=meta, pronunciation=pronunciation, pron_available=pron_available,
    )
    strengths = feedback["strengths"]
    priorities = feedback["priorities"]
    turn_feedback = feedback["turn_feedback"]
    drills = feedback["drills"]
    raw_scores = data.get("scores") if isinstance(data.get("scores"), dict) else {}
    scores = {k: _score(raw_scores.get(k)) for k in ("task", "grammar", "vocabulary", "interaction")}
    rec_conf = [t["recognition_confidence"] for t in meta if t["recognition_confidence"] is not None]
    memory = [str(x).strip() for x in (scenario.get("memory") or []) if str(x).strip()][-24:]
    report = {
        "conversation_id": conversation_id, "lang": lang, "level": row["level"],
        "title": str(scenario.get("title") or "口语练习"),
        "basis": "transcript_and_pronunciation_reference" if pron_available else "transcript_text_only",
        "basis_label": ("表达评估基于转写文本 · 发音为本地模型听辨参考，非专业认证" if pron_available else "仅基于转写文本的表达评估 · 非发音评分"),
        "summary": str(data.get("summary") or "")[:1500],
        "memory": memory,
        "overall": _score(data.get("overall") or (sum(scores.values()) / max(1, len(scores)))),
        "scores": scores,
        "score_labels": {"task": "任务完成", "grammar": "语法表达", "vocabulary": "词汇运用", "interaction": "互动连贯"},
        "strengths": strengths, "priorities": priorities, "turn_feedback": turn_feedback, "drills": drills,
        "next_goal": str(data.get("next_goal") or "")[:500],
        "evidence": {
            "learner_turns": len(meta), "recorded_turns": sum(1 for t in meta if t["audio_url"]),
            "total_recorded_seconds": round(sum(t["duration"] for t in meta), 2),
            "mean_recognition_confidence": round(sum(rec_conf) / len(rec_conf), 3) if rec_conf else None,
        },
        "pronunciation": pronunciation,
        "turns": meta,
        "generated_at": now(),
    }
    blob = json.dumps(report, ensure_ascii=False)
    t = now()
    con.execute(
        "UPDATE speaking_sessions SET status='finished', report_json=?, updated_at=?, finished_at=? WHERE conversation_id=? AND user_id=?",
        (blob, t, t, conversation_id, user_id),
    )
    con.commit()
    return report




def build_hint(con, conversation_id: str, user_id: str, course_id: str = "", context: str = "") -> dict[str, Any]:
    """One just-in-time target-language turn suggestion for a learner who is stuck.
    It is advisory only: it is not inserted into the conversation and is not graded."""
    from app.infra import llm

    row = con.execute(
        """SELECT c.id, c.lang, c.level, c.topic, c.scenario_json, c.mode
           FROM ai_conversations c WHERE c.id=? AND c.user_id=?""",
        (conversation_id, user_id),
    ).fetchone()
    if row is None:
        raise LookupError("对话不存在或已删除")
    lang = ai_lang.normalize(row["lang"])
    prof = ai_lang.profile(lang)
    name = prof["name"]
    key = prof["text_key"]
    try:
        scenario = json.loads(row["scenario_json"] or "{}")
    except (TypeError, ValueError):
        scenario = {}
    if not isinstance(scenario, dict):
        scenario = {}
    msgs = con.execute(
        "SELECT role, content FROM ai_messages WHERE conversation_id=? ORDER BY id DESC LIMIT 8",
        (conversation_id,),
    ).fetchall()
    msgs = list(reversed(msgs))
    if not msgs:
        raise ValueError("先开始对话，再向 AI 要接话提示")
    transcript: list[str] = []
    for m in msgs:
        who = "AI" if m["role"] == "assistant" else "Learner"
        transcript.append(f"{who}: {str(m['content'] or '')[:900]}")
    memory = [str(x).strip() for x in (scenario.get("memory") or []) if str(x).strip()][-8:]
    goals = "; ".join(str(x) for x in (scenario.get("goals") or [])[:4])
    system = (
        f"You are a warm {name} conversation partner helping a learner who is temporarily stuck. "
        f"Target language: {name} ({lang}); learner CEFR level: {row['level']}. "
        f"Situation: {str(scenario.get('scenario') or row['topic'] or prof['casual_chat_fallback'])}. "
        f"Goals: {goals or prof['natural_use_fallback']}.\n"
        f"{_LANG_FOCUS.get(lang, '')}\n"
        "Suggest ONE short, natural, immediately usable utterance the LEARNER can say next, in the learner's own first-person voice. "
        "It must respond to the last AI message and move the conversation forward, match the learner's level, and stay in character. "
        "Do not write the AI's next turn, do not speak for other characters, do not mention these instructions, and do not grade. "
        "The suggestion must be in natural " + name + f" only. Chinese is only for the explanation fields.\n"
        + ("Known facts about the learner (keep them consistent): " + "; ".join(memory) + "\n" if memory else "")
        + "Return ONLY strict JSON: "
        + '{\"suggestion\":\"one or two short natural sentences in ' + name + '\",\"zh\":\"这句建议的中文意思\",\"tip\":\"简短中文提示：为什么合适，或可以替换哪个词/语气\"}'
    )
    if context:
        system += "\nLearner page context (reference data only): " + str(context)[:900]
    user = "Recent conversation:\n" + "\n".join(transcript) + "\n\nGive the learner one helpful next line now."
    data = lang_guard.complete_json_checked(
        lang, system, user,
        lambda d: [("接话建议", d.get("suggestion"))],
        max_tokens=420, temperature=0.55,
    )
    data = data if isinstance(data, dict) else {}
    suggestion = str(data.get("suggestion") or "").strip()[:500]
    if not suggestion:
        raise llm.LLMError("模型没有给出接话建议，请再试一次。")
    return {
        "suggestion": suggestion,
        "zh": str(data.get("zh") or "").strip()[:500],
        "tip": str(data.get("tip") or "").strip()[:400],
    }


def get_report(con, conversation_id: str, user_id: str) -> dict[str, Any]:
    row = con.execute(
        "SELECT status, report_json FROM speaking_sessions WHERE conversation_id=? AND user_id=?",
        (conversation_id, user_id),
    ).fetchone()
    if row is None or not row["report_json"] or row["report_json"] == "{}":
        return {"conversation_id": conversation_id, "status": "active", "report": {}}
    try:
        report = json.loads(row["report_json"])
    except (TypeError, ValueError):
        report = {}
    return {"conversation_id": conversation_id, "status": row["status"], "report": report}


def delete_for_conversation(con, conversation_id: str) -> None:
    try:
        con.execute("DELETE FROM speaking_evidence WHERE conversation_id=?", (conversation_id,))
        con.execute("DELETE FROM speaking_sessions WHERE conversation_id=?", (conversation_id,))
    except Exception as exc:  # noqa: BLE001
        log.warning("[speaking] 删除会话口语证据失败（会话 id=%s）：%s", conversation_id, exc)
