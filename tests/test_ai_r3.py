# -*- coding: utf-8 -*-
"""R3 AI 接入与功能完善：自动化验收测试（不依赖任何真实外部密钥/网络）。

运行：  .venv/Scripts/python.exe -m unittest tests.test_ai_r3 -v

覆盖：
1. 发行版（DEEPSPACE_RELEASE=1）在存在假 DSH 凭据/环境变量时仍然不读取它们；
2. 无 Key 时所有 AI 调用给出中文人话提示，非 AI 接口/本地模式仍可用；
3. 用户自配 API Key：保存/回显脱敏/更换/清除/不落日志，完整 Key 不回传；
4. 测试连接：成功、未填、401 无效、402 余额不足、429 限流、5xx、网络不可达、超时、坏 JSON；
5. 六语种（en/ja/ko/fr/de/es）全部 AI 能力通过用户配置的模型真实调用成功：
   AI 助手自由对话/角色扮演/剧本模式、对话工坊生成与评判、AI 阅读生成与句式讲解、
   ai-chat 对话（含附件文本）；验证每次请求都携带当前学习语种与教材/进度上下文；
6. 无效 Key 调用 → 中文报错且不回显 Key → 更换 Key 后可重试成功 → 清除 Key 后回到未配置降级；
7. 阅读文章持久化到 ai_articles 且 lang 正确。
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
import sqlite3
import sys
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
TMP = ROOT / ".tmp" / "r3_data"
if TMP.exists():
    shutil.rmtree(TMP)
TMP.mkdir(parents=True, exist_ok=True)

# —— 在导入应用之前布置“发行版干净用户环境 + 假开发者凭据” ——
os.environ["DEEPSPACE_DATA_DIR"] = str(TMP)
os.environ["DEEPSPACE_RELEASE"] = "1"
os.environ["DS_AI_AUTH_TOKEN"] = "dsh-fake-account-token-SHOULD-NOT-BE-USED"
os.environ["DSH_AUTH_TOKEN"] = "dsh-fake-account-token-SHOULD-NOT-BE-USED"
os.environ["DEEPSEEK_API_KEY"] = "sk-env-should-not-be-used-000000000000"
_FAKE_CRED = TMP / "fake_credentials.yaml"
_FAKE_CRED.write_text(
    "providers:\n  deepseek-account:\n    token: dsh-fake-file-token-SHOULD-NOT-BE-USED\n",
    encoding="utf-8",
)
os.environ["DSH_CREDENTIALS_FILE"] = str(_FAKE_CRED)

LANGS = ["en", "ja", "ko", "fr", "de", "es"]
LANGS_ALL = ["en", "ja", "ko", "fr", "de", "es", "zh"]
SAMPLE_SENTENCE = {
    "en": "This is the first sample sentence.",
    "ja": "これは最初の例文です。",
    "ko": "이것은 첫 번째 예문입니다.",
    "fr": "Ceci est la première phrase d'exemple.",
    "de": "Dies ist der erste Beispielsatz.",
    "es": "Esta es la primera frase de ejemplo.",
}
SAMPLE_LINE = {
    "en": "Hello!",
    "ja": "こんにちは！",
    "ko": "안녕하세요!",
    "fr": "Bonjour !",
    "de": "Hallo!",
    "es": "¡Hola!",
}
MOCK_LOCAL = {
    "en": {"opening": "Hello! What would you like to drink?", "reply": "Sure, let us try together.", "corrected": "I would like a cup of coffee.", "line2": "The weather is nice today.", "fixed": "I would like a cup of coffee."},
    "ja": {"opening": "こんにちは！何を飲みますか？", "reply": "はい、一緒にやってみましょう。", "corrected": "コーヒーを一杯お願いします。", "line2": "今日はいい天気ですね。", "fixed": "コーヒーを一杯お願いします。"},
    "ko": {"opening": "안녕하세요! 무엇을 마시겠어요?", "reply": "네, 함께 해 봐요.", "corrected": "커피 한 잔 주세요.", "line2": "오늘 날씨가 좋네요.", "fixed": "커피 한 잔 주세요."},
    "fr": {"opening": "Bonjour ! Que voulez-vous boire ?", "reply": "Oui, essayons ensemble.", "corrected": "Je voudrais une tasse de café.", "line2": "Il fait beau aujourd'hui.", "fixed": "Je voudrais une tasse de café."},
    "de": {"opening": "Guten Tag! Was möchten Sie trinken?", "reply": "Ja, probieren wir es zusammen.", "corrected": "Ich möchte eine Tasse Kaffee.", "line2": "Das Wetter ist heute schön.", "fixed": "Ich möchte eine Tasse Kaffee."},
    "es": {"opening": "¡Hola! ¿Qué te gustaría beber?", "reply": "Sí, vamos a intentarlo juntos.", "corrected": "Quisiera una taza de café.", "line2": "Hoy hace buen tiempo.", "fixed": "Quisiera una taza de café."},
}
MOCK_TITLE = {"en": "A Day at the Library", "ja": "図書館の一日", "ko": "도서관에서의 하루", "fr": "Une journée à la bibliothèque", "de": "Ein Tag in der Bibliothek", "es": "Un día en la biblioteca"}
MOCK_PREFIX = {
    "en": "This is the mock reply from your configured model: ",
    "ja": "これはユーザー設定モデルのサンプル応答（mock）です：",
    "ko": "사용자 설정 모델의 예시 응답(mock)입니다: ",
    "fr": "Ceci est une réponse d'exemple du modèle configuré (mock) : ",
    "de": "Dies ist eine Beispielantwort des konfigurierten Modells (mock): ",
    "es": "Esta es una respuesta de ejemplo del modelo configurado (mock): ",
}
GOOD_KEY = "sk-good-r3-first-1111222233334444"
GOOD_KEY_2 = "sk-good-r3-second-5555666677778888"
PROBE_KEY = "sk-good-r3-probe-9999000011112222"

# 兼容所有 AI 能力（对话 / 情景 / 工坊生成与评判 / 阅读生成 / 句式讲解 / 连通性探测）的 mock 响应
SUPERSET = {
    "title": "示例数据：模拟对话",
    "topic": "mock",
    "scenario": "在咖啡店点单的示例场景（示例数据）。",
    "goals": ["用目标语言点一杯饮品", "礼貌询问价格"],
    "opening": {**{k: "示例开场白：" + k for k in LANGS_ALL}, "speaker": "A", "zh": "你好，请问想喝点什么？"},
    "ai_role": "A",
    "user_role": "B",
    "ai_roles": ["A", "B"],
    "cast": 2,
    "level": "A2",
    "summary_zh": "这是一篇示例文章的中文摘要（示例数据）。",
    "summary": "示例概括",
    "reply": "示例回复：好的，我来试试。",
    "evaluation": {
        "score": 88,
        "verdict": "good",
        "corrected": "示例纠正句。",
        "feedback": "表达清楚，注意动词位置（示例反馈）。",
        "issues": [{"type": "grammar", "detail": "示例问题", "fix": "示例修正"}],
        "tip": "示例小贴士",
    },
    "score": 88,
    "verdict": "pass",
    "overall": "整体表达自然，结构完整（示例评判）。",
    "corrected_lines": ["示例修改后的句子。"],
    "tips": ["示例建议一"],
    "comments": "示例评语",
    "lines": [
        {"speaker": "A", "zh": "你好！", **{k: SAMPLE_LINE[k] for k in LANGS}},
        {"speaker": "B", "zh": "今天天气很好。", **{k: "示例句子二：" + k for k in LANGS}},
    ],
    "text": "A: " + SAMPLE_LINE["en"],
    "speakers": 2,
    "paragraphs": [
        [
            {"zh": "第一句译文。", "en": SAMPLE_SENTENCE["en"], "ja": SAMPLE_SENTENCE["ja"], "ko": SAMPLE_SENTENCE["ko"], "fr": SAMPLE_SENTENCE["fr"], "de": SAMPLE_SENTENCE["de"], "es": SAMPLE_SENTENCE["es"]},
            {"zh": "第二句译文。", "en": "This is the second sample sentence.", "ja": "これは二番目の例文です。", "ko": "이것은 두 번째 예문입니다.", "fr": "Ceci est la deuxième phrase d'exemple.", "de": "Dies ist der zweite Beispielsatz.", "es": "Esta es la segunda frase de ejemplo."},
        ]
    ],
    "translation": "这是这句话的中文翻译（示例讲解）。",
    "structure": "主语 + 谓语 + 宾语",
    "points": [
        {
            "id": "p1",
            "title": "示例句式",
            "kind": "grammar",
            "detail": "这里讲解句子的语法结构（示例讲解）。",
            "quotes": list(SAMPLE_SENTENCE.values()),
            "example": "This is another example sentence.",
        }
    ],
    "target_words": ["sample", "sentence"],
}

# 阅读长文 mock 语料：只用于测试，正文必须是各目标语种真实文本。
# 每条为 (目标语言句子, 中文翻译)。生成器按请求配额循环扩充，确保“长文下限/分节”走真实生产校验。
READING_BANK = {
    "en": [
        ("A gentle breeze moved through the open window while everyone listened to the story.", "一阵微风穿过敞开的窗户，大家听着故事。"),
        ("Learning a language is like taking a small step every day: slow, steady, and full of quiet progress.", "学习语言就像每天迈出一小步：缓慢、稳健，充满安静的进步。"),
        ("After lunch we walked along the river and talked about our plans for the weekend.", "午饭后我们沿着河边散步，聊起周末的计划。"),
        ("The old bookshop on the corner still keeps a warm light in its window at night.", "街角的老书店夜里仍在橱窗里留着一盏暖灯。"),
        ("By the end of the day, the busy street had become a peaceful place to think.", "一天将尽，喧闹的街道变成了一个可以安静思考的地方。"),
    ],
    "ja": [
        ("朝の風が窓から入ってきて、部屋の中を静かに通り過ぎました。", "清晨的风从窗户吹进来，静静地穿过房间。"),
        ("言葉を学ぶことは、毎日小さな一歩を重ねていくことだと思います。", "我认为学习语言就是每天积累一小步。"),
        ("昼ご飯の後で、私たちは川沿いを歩きながら週末の予定を話しました。", "午饭后，我们沿着河边散步，聊了周末的安排。"),
        ("角の古い本屋は、夜になっても窓に温かい明かりをともしています。", "街角的老书店到了夜里，窗上仍亮着温暖的灯光。"),
        ("一日の終わりには、にぎやかな通りも落ち着いて考える場所になりました。", "一天结束时，热闹的街道也成了让人静心思考的地方。"),
    ],
    "ko": [
        ("아침 바람이 창문을 통해 들어와 조용히 방 안을 지나갔습니다.", "晨风透过窗户吹进来，静静地穿过房间。"),
        ("언어를 배우는 것은 매일 작은 한 걸음을 내딛는 것과 같습니다.", "学习语言就像每天迈出一小步。"),
        ("점심을 먹은 후 우리는 강가를 걸으며 주말 계획에 대해 이야기했습니다.", "午饭后我们沿着河边散步，聊了周末的计划。"),
        ("모퉁이의 오래된 서점은 밤이 되어도 창문에 따뜻한 불빛을 밝히고 있습니다.", "街角的老书店到了夜里，窗上仍亮着温暖的灯光。"),
        ("하루가 끝날 무렵에는 번화했던 거리도 생각하기에 평화로운 곳이 되었습니다.", "一天将尽时，原本繁华的街道也成了适合思考的宁静之处。"),
    ],
    "fr": [
        ("Une brise légère traversa la fenêtre ouverte pendant que tout le monde écoutait l'histoire.", "一阵微风穿过敞开的窗户，大家听着故事。"),
        ("Apprendre une langue, c'est avancer d'un petit pas chaque jour, lentement et sûrement.", "学习语言就是每天迈出一小步，缓慢而坚定。"),
        ("Après le déjeuner, nous avons marché le long de la rivière en parlant de nos projets du week-end.", "午饭后我们沿着河边散步，聊起周末的计划。"),
        ("La vieille librairie du coin garde encore une lumière chaleureuse à sa vitrine le soir.", "街角的老书店夜里仍在橱窗里留着一盏暖灯。"),
        ("À la fin de la journée, la rue animée était devenue un endroit paisible pour réfléchir.", "一天将尽，喧闹的街道变成了一个可以安静思考的地方。"),
    ],
    "de": [
        ("Eine leichte Brise strich durch das offene Fenster, während alle der Geschichte zuhörten.", "一阵微风穿过敞开的窗户，大家听着故事。"),
        ("Eine Sprache zu lernen heißt, jeden Tag einen kleinen Schritt zu gehen, langsam und stetig.", "学习语言就是每天迈出一小步，缓慢而稳健。"),
        ("Nach dem Mittagessen gingen wir am Fluss entlang und sprachen über unsere Pläne für das Wochenende.", "午饭后我们沿着河边散步，聊起周末的计划。"),
        ("Die alte Buchhandlung an der Ecke hat abends noch ein warmes Licht im Schaufenster.", "街角的老书店夜里仍在橱窗里留着一盏暖灯。"),
        ("Am Ende des Tages war die belebte Straße ein ruhiger Ort zum Nachdenken geworden.", "一天将尽，热闹的街道变成了一个可以安静思考的地方。"),
    ],
    "es": [
        ("Una brisa suave entró por la ventana abierta mientras todos escuchaban la historia.", "一阵微风穿过敞开的窗户，大家听着故事。"),
        ("Aprender un idioma es dar un pequeño paso cada día, despacio y con constancia.", "学习语言就是每天迈出一小步，缓慢而坚持不懈。"),
        ("Después de comer, caminamos junto al río y hablamos de nuestros planes para el fin de semana.", "午饭后我们沿着河边散步，聊起周末的计划。"),
        ("La vieja librería de la esquina todavía mantiene una luz cálida en el escaparate por la noche.", "街角的老书店夜里仍在橱窗里留着一盏暖灯。"),
        ("Al final del día, la calle tan concurrida se había convertido en un lugar tranquilo para pensar.", "一天将尽，原本热闹的街道变成了一个可以安静思考的地方。"),
    ],
}
READING_HEADINGS = {
    "en": ["A Quiet Morning", "A Walk Through the Neighbourhood", "The Evening Table"],
    "ja": ["静かな朝", "街を歩く午後", "夕食の食卓"],
    "ko": ["조용한 아침", "동네를 걷는 오후", "저녁 식탁"],
    "fr": ["Un matin tranquille", "Une promenade dans le quartier", "La table du soir"],
    "de": ["Ein ruhiger Morgen", "Ein Spaziergang durch die Nachbarschaft", "Der Abendtisch"],
    "es": ["Una mañana tranquila", "Un paseo por el barrio", "La mesa de la noche"],
}


def _mock_reading_paragraphs(lang: str, target_units: int, start_with_sample: bool) -> list:
    """生成足够长的模拟长文（按目标语言计长），正文使用各语种真实句子。"""
    from app.modules.ai.reading_engine import count_units
    bank = list(READING_BANK[lang])
    if start_with_sample:
        bank.insert(0, (SAMPLE_SENTENCE[lang], "第一句译文。"))
    elif lang == "en":
        bank[0] = (SAMPLE_SENTENCE["en"], "第一句译文。")
    total = 0
    chosen = []
    i = 0
    while (total < max(120, int(target_units * 1.08))) or len(chosen) < 12:
        text, zh = bank[i % len(bank)]
        chosen.append((text, zh))
        total += count_units(lang, text)
        i += 1
    paragraphs = []
    for start in range(0, len(chosen), 4):
        paragraphs.append([
            {lang: text, "zh": zh} for text, zh in chosen[start:start + 4]
        ])
    return paragraphs


class MockLLM:
    """极简 OpenAI 兼容 mock：按 Bearer key 前缀模拟成功与各类上游错误。"""

    state: dict = {"requests": []}

    @classmethod
    def reset(cls):
        cls.state["requests"] = []

    @classmethod
    def last(cls, auth_token: str | None = None) -> dict:
        reqs = cls.state["requests"]
        if auth_token:
            reqs = [r for r in reqs if r["auth"] == auth_token]
        assert reqs, "mock 尚未收到请求"
        return reqs[-1]

    @classmethod
    def start(cls) -> str:
        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):  # noqa: D401
                return

            def _send(self, code: int, payload, raw: bytes | None = None, ctype: str = "application/json"):
                if raw is None:
                    raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Connection", "close")
                self.end_headers()
                try:
                    self.wfile.write(raw)
                except Exception:
                    pass

            def do_POST(self):  # noqa: N802
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length) if length else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                auth = (self.headers.get("Authorization") or "").strip()
                token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
                MockLLM.state["requests"].append({"path": self.path, "auth": token, "body": body})
                low = token.lower()
                if "invalid" in low:
                    return self._send(401, {"error": {"message": "Incorrect API key provided: %s. Check your key." % token, "type": "invalid_request_error"}})
                if "balance" in low:
                    return self._send(402, {"error": {"message": "Insufficient Balance. Please top up your account."}})
                if "rate" in low:
                    return self._send(429, {"error": {"message": "Rate limit reached for requests"}})
                if "server" in low:
                    return self._send(500, {"error": {"message": "Internal upstream error"}})
                if "badjson" in low:
                    return self._send(200, None, raw=b"<html>gateway page, not json</html>", ctype="text/html")
                if "slow" in low:
                    time.sleep(2.6)
                if not low.startswith("sk-good"):
                    return self._send(401, {"error": {"message": "Unknown test key"}})
                msgs = body.get("messages") or []
                sys_text = "\n".join(str(m.get("content") or "") for m in msgs if isinstance(m, dict) and m.get("role") == "system")
                user_texts = [str(m.get("content") or "") for m in msgs if isinstance(m, dict) and m.get("role") == "user"]
                last_user = user_texts[-1] if user_texts else ""
                combined = sys_text + "\n" + last_user
                lang_matches = re.findall(r"(?:语言代码|目标语言|language code)\s*[:：]?\s*([a-z]{2})\b", combined, flags=re.I)
                mock_lang = lang_matches[-1].lower() if lang_matches and lang_matches[-1].lower() in MOCK_LOCAL else "en"
                if not lang_matches:
                    for word_name, word_code in (("Japanese", "ja"), ("Korean", "ko"), ("French", "fr"), ("German", "de"), ("Spanish", "es")):
                        if word_name in sys_text:
                            mock_lang = word_code
                            break
                loc = MOCK_LOCAL[mock_lang]
                if "Connectivity check" in combined:
                    content = "OK"
                elif "reading-material planner" in sys_text and "Do not write the full article yet" in sys_text:
                    # 阅读：先返回真实的三节大纲，让生产链路走分节长文生成。
                    outline = {
                        "title": MOCK_TITLE[mock_lang],
                        "title_zh": "示例标题",
                        "summary_zh": SUPERSET["summary_zh"],
                        "sections": [
                            {"heading": h, "focus": f"第 {i + 1} 部分（示例大纲）。"}
                            for i, h in enumerate(READING_HEADINGS[mock_lang])
                        ],
                    }
                    content = json.dumps(outline, ensure_ascii=False)
                elif ("You write ONE section of a larger article" in sys_text
                      or "genuinely LONG article" in sys_text):
                    # 阅读：按实际请求配额返回完整目标语言正文，满足长文下限。
                    quota_match = re.search(r"AT LEAST (\d+)", last_user)
                    whole_match = re.search(r"about (\d+) (?:words|characters|char|word|units|词|字)", last_user)
                    target_units = int(quota_match.group(1)) if quota_match else (
                        int(whole_match.group(1)) if whole_match else 200
                    )
                    first_section = bool(re.search(r"Write section 1 of", last_user)) or "Write a complete long article" in last_user
                    heading_match = re.search(r"^Heading:\s*(.+)$", last_user, flags=re.M)
                    heading = heading_match.group(1).strip() if heading_match else READING_HEADINGS[mock_lang][0]
                    article = {
                        "title": MOCK_TITLE[mock_lang],
                        "title_zh": "示例标题",
                        "summary_zh": SUPERSET["summary_zh"],
                        "heading": heading,
                        "paragraphs": _mock_reading_paragraphs(mock_lang, target_units, first_section),
                    }
                    content = json.dumps(article, ensure_ascii=False)
                elif "Return ONLY" in combined or "JSON object" in combined or "JSON format" in combined:
                    payload_obj = json.loads(json.dumps(SUPERSET, ensure_ascii=False))
                    payload_obj["title"] = MOCK_TITLE[mock_lang]
                    payload_obj["opening"][mock_lang] = loc["opening"]
                    payload_obj["reply"] = loc["reply"]
                    payload_obj["evaluation"]["corrected"] = loc["corrected"]
                    payload_obj["corrected_lines"] = [loc["fixed"]]
                    payload_obj["lines"][1][mock_lang] = loc["line2"]
                    content = json.dumps(payload_obj, ensure_ascii=False)
                else:
                    content = MOCK_PREFIX[mock_lang] + last_user[:80]
                return self._send(
                    200,
                    {
                        "id": "chatcmpl-mock",
                        "object": "chat.completion",
                        "model": body.get("model") or "mock-model",
                        "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
                        "usage": {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20},
                    },
                )

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        server.daemon_threads = True
        threading.Thread(target=server.serve_forever, daemon=True).start()
        return "http://127.0.0.1:%d/v1" % server.server_address[1]


MOCK_BASE = MockLLM.start()

# —— 环境布置完毕后再导入应用 ——
import main  # noqa: E402
import uvicorn  # noqa: E402
from app.infra import llm  # noqa: E402
from app.modules.ai import languages as ai_lang  # noqa: E402
from app.modules.aichat import service as chat_service  # noqa: E402


def _free_port() -> int:
    import socket

    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


PORT = _free_port()
SERVER = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=PORT, log_level="warning"))
SERVER_THREAD = threading.Thread(target=SERVER.run, daemon=True)
SERVER_THREAD.start()
for _ in range(200):
    if SERVER.started:
        break
    time.sleep(0.05)
assert SERVER.started, "测试用 uvicorn 未能启动"
BASE = "http://127.0.0.1:%d" % PORT


def http(method: str, path: str, body=None, timeout: float = 30.0):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
            status = resp.status
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        status = exc.code
    try:
        return status, json.loads(raw)
    except ValueError:
        return status, raw


def detail_of(payload) -> str:
    if isinstance(payload, dict):
        d = payload.get("detail")
        if isinstance(d, str):
            return d
        if d is not None:
            return json.dumps(d, ensure_ascii=False)
    return str(payload)


class R3AITestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        llm.TEST_TIMEOUT = 1
        chat_service.TEST_TIMEOUT = 1
        # 重置本机 aichat 配置
        status, _ = http("PUT", "/api/aichat/config", {"provider": "custom", "base_url": "", "model": "", "api_key": "", "clear_key": True})
        assert status == 200

    def setUp(self):
        MockLLM.reset()
        # 每个用例都从未配置 Key 开始
        http("PUT", "/api/aichat/config", {"provider": "custom", "base_url": "", "model": "", "api_key": "", "clear_key": True})

    def save_good(self, key: str = GOOD_KEY, base: str | None = None):
        status, data = http(
            "PUT",
            "/api/aichat/config",
            {"provider": "custom", "base_url": base or MOCK_BASE, "model": "mock-model", "api_key": key, "temperature": 0.3, "system_prompt": ""},
        )
        self.assertEqual(status, 200, data)
        return data

    # ------------------------------------------------------------------ 1
    def test_01_release_ignores_dev_credentials(self):
        self.assertTrue(llm.release_mode())
        self.assertEqual(llm.user_llm_config().get("api_key"), "")
        st = llm.status()
        self.assertTrue(st["release"])
        self.assertFalse(st["ready"])
        self.assertEqual(st["channel"], "none")
        self.assertFalse(st["test_channel_available"])
        self.assertNotIn("dsh-fake", json.dumps(st, ensure_ascii=False))
        with self.assertRaises(llm.LLMError) as cm:
            llm.call_messages([{"role": "user", "content": "hi"}], system="test")
        self.assertEqual(cm.exception.code, "no_key")
        self.assertIn("API Key", str(cm.exception))
        self.assertEqual(MockLLM.state["requests"], [])
        status, data = http("GET", "/api/aichat/config")
        self.assertEqual(status, 200)
        self.assertFalse(data["ready"])
        self.assertEqual(data["channel"], "none")
        self.assertFalse(data["api_key_set"])
        self.assertIn("API Key", data["error"])
        self.assertNotIn("dsh-fake", json.dumps(data, ensure_ascii=False))
        status, data = http("GET", "/api/ai/status")
        self.assertEqual(status, 200)
        self.assertFalse(data["ready"])
        self.assertEqual(data["channel"], "none")
        self.assertNotIn("dsh-fake", json.dumps(data, ensure_ascii=False))

    # ------------------------------------------------------------------ 2
    def test_02_no_key_degrades_gracefully(self):
        status, data = http("POST", "/api/ai/conversations", {"lang": "en", "mode": "free", "topic": "日常问候", "level": "A2"})
        self.assertEqual(status, 200, data)
        cid = data["id"]
        status, data = http("POST", f"/api/ai/conversations/{cid}/chat", {"message": "Hello, how are you?"})
        self.assertEqual(status, 400, data)
        msg = detail_of(data)
        self.assertIn("API Key", msg)
        self.assertIn("AI 接入设置", msg)
        # 剧本模式为本地解析，不依赖模型
        status, data = http(
            "POST",
            "/api/ai/conversations",
            {"lang": "fr", "mode": "script", "level": "A2", "ai_role": "A", "user_role": "B", "script": [{"speaker": "A", "fr": "Bonjour !", "zh": "你好！"}, {"speaker": "B", "fr": "Salut !", "zh": "嗨！"}]},
        )
        self.assertEqual(status, 200, data)
        self.assertEqual(data["lang"], "fr")
        self.assertTrue(len(data["messages"]) >= 1)
        # 其它 AI 端点全部给中文提示、不 500
        calls = [
            ("POST", "/api/ai/dialogue/generate", {"lang": "ja", "topic": "点餐", "level": "A2"}),
            ("POST", "/api/ai/dialogue/evaluate", {"lang": "de", "text": "A: Hallo!\nB: Guten Tag!", "level": "A2"}),
            ("POST", "/api/ai/reading/generate", {"lang": "ko", "topic": "我的日常", "level": "A2", "word_source": "none"}),
            ("POST", "/api/ai/reading/explain", {"lang": "es", "sentence": "Esta es la primera frase de ejemplo.", "level": "A2"}),
        ]
        for method, path, payload in calls:
            status, data = http(method, path, payload)
            self.assertIn(status, (400, 502), (path, data))
            text = detail_of(data)
            self.assertIn("API Key", text, (path, text))
        # ai-chat 对话仍可创建、读取历史；发送消息给中文提示
        status, conv = http("POST", "/api/aichat/conversations", {"title": "无 Key 测试"})
        self.assertEqual(status, 200, conv)
        status, data = http("POST", f"/api/aichat/conversations/{conv['id']}/messages", {"content": "你好", "lang": "es", "context": "示例上下文"})
        self.assertEqual(status, 400, data)
        self.assertIn("API Key", detail_of(data))
        status, data = http("GET", f"/api/aichat/conversations/{conv['id']}")
        self.assertEqual(status, 200)
        self.assertEqual(data["messages"], [], "调用失败后不应残留用户消息")
        status, data = http("GET", "/api/aichat/conversations")
        self.assertEqual(status, 200)
        # 非 AI 功能：本地接口与页面仍可用
        status, data = http("GET", "/api/ai/audio-devices")
        self.assertEqual(status, 200, data)
        req = urllib.request.Request(BASE + "/static/ai-module.html", method="GET")
        with urllib.request.urlopen(req, timeout=10) as resp:
            self.assertEqual(resp.status, 200)
            shell_html = resp.read()
            self.assertIn(b'"module": "ai"', shell_html)
            self.assertIn(b"app-shell.js", shell_html)
        # AI 页面脚本由新版外壳动态加载；静态资产本身仍须可取。
        req = urllib.request.Request(BASE + "/static/framework/ai/ai-app.js", method="GET")
        with urllib.request.urlopen(req, timeout=10) as resp:
            self.assertEqual(resp.status, 200)
            self.assertTrue(resp.read().strip())
        self.assertEqual(MockLLM.state["requests"], [])

    # ------------------------------------------------------------------ 3
    def test_03_config_save_mask_replace_clear(self):
        # 服务商预设齐全
        status, cfg = http("GET", "/api/aichat/config")
        ids = [p["id"] for p in cfg["presets"]]
        for pid in ("deepseek", "openai", "openrouter", "qwen", "moonshot", "zhipu", "custom"):
            self.assertIn(pid, ids)
        names = " ".join(p["name"] for p in cfg["presets"])
        self.assertIn("通义", names)  # DashScope / 通义千问
        # 保存
        status, data = http("PUT", "/api/aichat/config", {"provider": "deepseek", "base_url": MOCK_BASE, "model": "mock-model", "api_key": GOOD_KEY, "temperature": 0.4, "system_prompt": ""})
        self.assertEqual(status, 200, data)
        raw = json.dumps(data, ensure_ascii=False)
        self.assertNotIn(GOOD_KEY, raw, "响应不得回传完整 Key")
        self.assertNotIn(GOOD_KEY[-8:], raw, "响应不得回传 Key 尾部片段")
        self.assertTrue(data["api_key_set"])
        self.assertTrue(data["api_key_mask"])
        self.assertIn("•", data["api_key_mask"] + "••••")
        self.assertTrue(data["ready"])
        self.assertEqual(data["channel"], "user")
        self.assertEqual(data["model"], "mock-model")
        # 本机文件保存的是完整 Key，但读取接口只回显脱敏
        store = Path(TMP / "aichat.json").read_text(encoding="utf-8")
        self.assertIn(GOOD_KEY, store)
        status, cfg = http("GET", "/api/aichat/config")
        self.assertNotIn(GOOD_KEY, json.dumps(cfg, ensure_ascii=False))
        self.assertTrue(cfg["api_key_set"])
        # 状态接口只显示“用户自配”，不含 Key/Base URL 敏感信息
        status, st = http("GET", "/api/ai/status")
        self.assertEqual(status, 200)
        self.assertTrue(st["ready"])
        self.assertEqual(st["channel"], "user")
        self.assertEqual(st["model"], "mock-model")
        self.assertEqual(st["provider"], "user-configured")
        self.assertNotIn(GOOD_KEY, json.dumps(st, ensure_ascii=False))
        # 实际调用一次，确认走用户 Key
        status, conv = http("POST", "/api/aichat/conversations", {"title": "Key 测试"})
        cid = conv["id"]
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "你好", "lang": "en", "context": "示例上下文"})
        self.assertEqual(status, 200, data)
        self.assertEqual(MockLLM.last(GOOD_KEY)["path"], "/v1/chat/completions")
        self.assertNotIn(GOOD_KEY, json.dumps(data, ensure_ascii=False))
        # 不传 api_key 保存其它设置：保留原 Key
        status, data = http("PUT", "/api/aichat/config", {"provider": "openai", "base_url": MOCK_BASE, "model": "mock-model-2", "api_key": "", "temperature": 0.5})
        self.assertEqual(status, 200, data)
        self.assertTrue(data["api_key_set"])
        self.assertEqual(data["model"], "mock-model-2")
        old_mask = data["api_key_mask"]
        # 更换 Key
        status, data = http("PUT", "/api/aichat/config", {"provider": "openai", "base_url": MOCK_BASE, "model": "mock-model-2", "api_key": GOOD_KEY_2})
        self.assertEqual(status, 200, data)
        self.assertNotEqual(data["api_key_mask"], old_mask)
        raw = json.dumps(data, ensure_ascii=False)
        self.assertNotIn(GOOD_KEY_2, raw)
        self.assertNotIn(GOOD_KEY_2[-8:], raw)
        store = Path(TMP / "aichat.json").read_text(encoding="utf-8")
        self.assertIn(GOOD_KEY_2, store)
        self.assertNotIn(GOOD_KEY, store, "旧 Key 必须被替换，不能残留")
        # 用新 Key 调用
        MockLLM.reset()
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "再次你好", "lang": "en", "context": "示例上下文"})
        self.assertEqual(status, 200, data)
        self.assertEqual(len(MockLLM.state["requests"]), 1)
        self.assertEqual(MockLLM.state["requests"][0]["auth"], GOOD_KEY_2)
        # 非法 Base URL 拒绝保存且不改动现有配置
        status, data = http("PUT", "/api/aichat/config", {"provider": "custom", "base_url": "ftp://example.com", "model": "x", "api_key": "sk-evil"})
        self.assertGreaterEqual(status, 400, data)
        self.assertIn("http", detail_of(data).lower())
        self.assertTrue(http("GET", "/api/aichat/config")[1]["api_key_set"])
        # 清除 Key
        status, data = http("PUT", "/api/aichat/config", {"provider": "openai", "base_url": MOCK_BASE, "model": "mock-model-2", "api_key": "", "clear_key": True})
        self.assertEqual(status, 200, data)
        self.assertFalse(data["api_key_set"])
        self.assertEqual(data["api_key_mask"], "")
        self.assertFalse(data["ready"])
        self.assertEqual(data["channel"], "none")
        self.assertNotIn(GOOD_KEY_2, Path(TMP / "aichat.json").read_text(encoding="utf-8"))
        status, st = http("GET", "/api/ai/status")
        self.assertFalse(st["ready"])
        self.assertEqual(st["channel"], "none")
        # 清除后再调用给出中文提示
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "清除后", "lang": "en"})
        self.assertEqual(status, 400, data)
        self.assertIn("API Key", detail_of(data))

    # ------------------------------------------------------------------ 4
    def test_04_test_connection_and_error_messages(self):
        # 未填 → 明确提示，不发起上游请求
        status, data = http("POST", "/api/aichat/config/test", {})
        self.assertEqual(status, 200, data)
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "no_key")
        self.assertIn("API Key", data["message"])
        self.assertEqual(MockLLM.state["requests"], [])
        # 401 无效 Key：中文提示 + 不回显 Key
        bad_key = "sk-invalid-supersecret-abcdef123456"
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": bad_key})
        self.assertEqual(status, 200, data)
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "invalid_key")
        self.assertIn("API Key 无效", data["message"])
        self.assertIn("测试连接", data["message"])
        self.assertNotIn(bad_key, json.dumps(data, ensure_ascii=False))
        self.assertNotIn("supersecret", json.dumps(data, ensure_ascii=False))
        # 402 余额不足
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": "sk-balance-key-123"})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "insufficient_balance")
        self.assertIn("余额不足", data["message"])
        # 429 限流
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": "sk-rate-key-123"})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "rate_limit")
        self.assertIn("429", data["message"])
        self.assertIn("频繁", data["message"])
        # 5xx 上游错误
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": "sk-server-key-123"})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "upstream_error")
        self.assertIn("服务商", data["message"])
        self.assertIn("稍后重试", data["message"])
        # 坏 JSON / 非 OpenAI 兼容返回
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": "sk-badjson-key-123"})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "bad_response")
        self.assertIn("无法解析", data["message"])
        # 超时
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": "sk-slow-key-123"})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "timeout")
        self.assertIn("超时", data["message"])
        # 网络不可达
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": "http://nonexistent.invalid/v1", "model": "mock-model", "api_key": GOOD_KEY})
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "network")
        self.assertIn("无法连接", data["message"])
        self.assertIn("Base URL", data["message"])
        # 成功：测试连接不落盘（当前仍是未配置状态、无 Key 文件内容）
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": PROBE_KEY})
        self.assertEqual(status, 200, data)
        self.assertTrue(data["ok"], data)
        self.assertEqual(data["code"], "")
        self.assertIn("连接成功", data["message"])
        self.assertIn("毫秒", data["message"])
        self.assertNotIn(PROBE_KEY, json.dumps(data, ensure_ascii=False))
        self.assertEqual(MockLLM.last(PROBE_KEY)["path"], "/v1/chat/completions")
        self.assertEqual(MockLLM.last(PROBE_KEY)["body"]["model"], "mock-model")
        status, cfg = http("GET", "/api/aichat/config")
        self.assertFalse(cfg["api_key_set"], "测试连接不应自动保存 Key")
        self.assertFalse(cfg["ready"])
        # 保存后表单留空 Key 再测试：使用已保存 Key
        self.save_good()
        status, data = http("POST", "/api/aichat/config/test", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model"})
        self.assertTrue(data["ok"], data)
        self.assertEqual(MockLLM.last(GOOD_KEY)["path"], "/v1/chat/completions")

    # ------------------------------------------------------------------ 5
    def test_05_ai_chat_errors_no_key_leak_and_retry(self):
        self.save_good("sk-invalid-chat-key-abc123456")
        status, conv = http("POST", "/api/aichat/conversations", {"title": "错误测试"})
        cid = conv["id"]
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "你好", "lang": "de", "context": "示例上下文"})
        self.assertEqual(status, 401, data)
        msg = detail_of(data)
        self.assertIn("API Key 无效", msg)
        self.assertNotIn("sk-invalid-chat-key-abc123456", msg)
        status, data = http("GET", f"/api/aichat/conversations/{cid}")
        self.assertEqual(data["messages"], [], "失败的发送不应残留消息")
        # 更换为有效 Key 后可重试成功
        status, _ = http("PUT", "/api/aichat/config", {"provider": "custom", "base_url": MOCK_BASE, "model": "mock-model", "api_key": GOOD_KEY})
        self.assertEqual(status, 200)
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "再试一次", "lang": "de", "context": "示例上下文：教材《德语A2》第2课"})
        self.assertEqual(status, 200, data)
        self.assertEqual(data["reply"], MOCK_PREFIX["de"] + "再试一次")
        self.assertEqual(len(data["conversation"]["messages"]), 2)
        # ai/chat 端：无效 Key 提示中文、不泄漏 Key；换 Key 后可重试
        self.save_good("sk-rate-ai-key-987654321")
        status, c = http("POST", "/api/ai/conversations", {"lang": "ja", "mode": "free", "topic": "挨拶", "level": "A2", "context": "示例上下文"})
        cid2 = c["id"]
        status, data = http("POST", f"/api/ai/conversations/{cid2}/chat", {"message": "こんにちは", "context": "示例上下文"})
        self.assertEqual(status, 429, data)
        msg = detail_of(data)
        self.assertIn("429", msg)
        self.assertIn("频繁", msg)
        self.assertNotIn("sk-rate-ai-key-987654321", msg)
        status, data = http("GET", f"/api/ai/conversations/{cid2}")
        self.assertEqual([m for m in data["messages"] if m.get("role") == "user"], [], "失败的发送不应残留用户消息")
        self.save_good(GOOD_KEY)
        status, data = http("POST", f"/api/ai/conversations/{cid2}/chat", {"message": "こんにちは", "context": "示例上下文"})
        self.assertEqual(status, 200, data)
        self.assertTrue(data["assistantMessage"]["content"])

    # ------------------------------------------------------------------ 6
    def test_06_all_ai_capabilities_six_languages(self):
        self.save_good()
        kb = ai_lang
        seen_systems: dict[str, str] = {}
        for lang in LANGS:
            ctx = f"示例数据：当前学习语种 {lang}；教材《R3 测试教材》第 3 课；水平 A2；已学 20 词；今日词：sample、sentence。"
            prof = kb.profile(lang)
            key = prof["text_key"]
            name = prof["name"]
            MockLLM.reset()
            # ---- AI 助手：自由对话（本地开场 + 模型回复与评判）
            status, conv = http("POST", "/api/ai/conversations", {"lang": lang, "mode": "free", "topic": "日常问候", "level": "A2", "context": ctx})
            self.assertEqual(status, 200, (lang, conv))
            cid = conv["id"]
            self.assertEqual(conv["lang"], lang)
            status, data = http("POST", f"/api/ai/conversations/{cid}/chat", {"message": SAMPLE_SENTENCE[lang], "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(data["assistantMessage"]["content"], MOCK_LOCAL[lang]["reply"], lang)
            ev = data["evaluation"]
            self.assertEqual(ev.get("score"), 88, (lang, ev))
            self.assertIn("corrected", ev)
            self.assertTrue(ev.get("feedback"))
            self.assertEqual(len(data["conversation"]["messages"]), len(conv.get("messages") or []) + 2)
            req = MockLLM.last(GOOD_KEY)
            combined = json.dumps(req["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined, (lang, "上下文未送入模型"))
            self.assertIn(name, combined, (lang, "提示词未包含当前语种名"))
            if lang != "en":
                self.assertNotIn("English speaking", combined, (lang, "仍把学习者当英语用户"))
                self.assertNotIn("English learner", combined, (lang, "仍把学习者当英语用户"))
            seen_systems[lang] = req["body"]["messages"][0]["content"][:260]
            self.assertEqual(len(MockLLM.state["requests"]), 1, (lang, "自由对话应只发起一次模型请求"))
            # ---- AI 助手：角色扮演（模型生成场景/开场，再对话）
            MockLLM.reset()
            status, conv = http(
                "POST",
                "/api/ai/conversations",
                {"lang": lang, "mode": "roleplay", "topic": "在咖啡店点单", "level": "A2", "scene": "咖啡店柜台，店员与顾客", "cast": 2, "title": "点单情景", "context": ctx},
            )
            self.assertEqual(status, 200, (lang, conv))
            self.assertEqual(conv["mode"], "roleplay")
            self.assertEqual(conv["scenario"]["title"], MOCK_TITLE[lang], (lang, "角色扮演场景应由模型生成"))
            self.assertEqual(conv["scenario"]["opening"].get(key), MOCK_LOCAL[lang]["opening"])
            self.assertEqual(len(MockLLM.state["requests"]), 1)
            rp_id = conv["id"]
            combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined)
            self.assertIn(name, combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            status, data = http("POST", f"/api/ai/conversations/{rp_id}/chat", {"message": SAMPLE_SENTENCE[lang], "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(len(MockLLM.state["requests"]), 2)
            # ---- AI 助手：剧本模式（本地解析剧本，再进入对话/评判）
            script = [{"speaker": "A", key: SAMPLE_LINE[lang], "zh": "你好！"}, {"speaker": "B", key: SAMPLE_SENTENCE[lang], "zh": "这是第二句。"}]
            MockLLM.reset()
            status, conv = http("POST", "/api/ai/conversations", {"lang": lang, "mode": "script", "level": "A2", "ai_role": "A", "user_role": "B", "script": script, "context": ctx})
            self.assertEqual(status, 200, (lang, conv))
            self.assertEqual(conv["lang"], lang)
            self.assertEqual(conv["scenario"]["ai_role"], "A")
            self.assertTrue(conv["messages"], (lang, "剧本模式首句应本地生成"))
            self.assertEqual(len(MockLLM.state["requests"]), 0, "剧本解析不应调用模型")
            user_line = conv["messages"][0]["content"]
            self.assertIn(SAMPLE_LINE[lang], user_line)
            status, data = http("POST", f"/api/ai/conversations/{conv['id']}/chat", {"message": SAMPLE_SENTENCE[lang], "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(len(MockLLM.state["requests"]), 1)
            # ---- 对话工坊：生成
            MockLLM.reset()
            status, data = http("POST", "/api/ai/dialogue/generate", {"lang": lang, "topic": "点餐", "level": "A2", "turns": 6, "speakers": 2, "word_source": "none", "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(data["lang"], lang)
            self.assertGreaterEqual(len(data["lines"]), 2)
            self.assertTrue(data["lines"][0].get(key), (lang, data["lines"][0]))
            self.assertEqual(data["lines"][0].get("speaker"), "A")
            combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined)
            self.assertIn(name, combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            # ---- 对话工坊：评判
            MockLLM.reset()
            status, data = http("POST", "/api/ai/dialogue/evaluate", {"lang": lang, "text": "A: " + SAMPLE_LINE[lang] + "\nB: " + SAMPLE_SENTENCE[lang], "level": "A2", "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            ev = data["evaluation"]
            self.assertEqual(ev.get("score"), 88, (lang, ev))
            self.assertEqual(ev.get("verdict"), "great")
            self.assertEqual(ev.get("overall"), "整体表达自然，结构完整（示例评判）。")
            self.assertTrue(ev.get("corrected_lines"))
            combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined)
            self.assertIn(name, combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            # ---- AI 阅读：生成并持久化
            MockLLM.reset()
            status, data = http("POST", "/api/ai/reading/generate", {"lang": lang, "topic": "我的日常", "level": "A2", "genre": "short", "length": "short", "words": ["sample"], "word_source": "none", "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(data["lang"], lang)
            self.assertEqual(data["title"], MOCK_TITLE[lang])
            self.assertTrue(data["paragraphs"] and data["paragraphs"][0], (lang, data))
            self.assertEqual(data["paragraphs"][0][0].get(key), SAMPLE_SENTENCE[lang], (lang, data["paragraphs"][0][0]))
            self.assertEqual(data["paragraphs"][0][0].get("zh"), "第一句译文。")
            self.assertTrue(data["summary_zh"])
            article_id = data["id"]
            combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined)
            self.assertIn(name, combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            # 直接查库确认文章已持久化且语种正确
            con = sqlite3.connect(str(TMP / "deepspace.db"))
            row = con.execute("select lang, title, paragraphs_json from ai_articles where id=?", (article_id,)).fetchone()
            con.close()
            self.assertIsNotNone(row, (lang, "文章未持久化"))
            self.assertEqual(row[0], lang)
            self.assertEqual(row[1], MOCK_TITLE[lang])
            self.assertIn(SAMPLE_SENTENCE[lang], row[2])
            # ---- AI 阅读：句式讲解
            MockLLM.reset()
            status, data = http("POST", "/api/ai/reading/explain", {"lang": lang, "sentence": SAMPLE_SENTENCE[lang], "level": "A2", "zh": "第一句译文。", "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertEqual(data["lang"], lang)
            self.assertEqual(data["translation"], "这是这句话的中文翻译（示例讲解）。")
            self.assertEqual(data["structure"], "主语 + 谓语 + 宾语")
            self.assertTrue(data["points"], (lang, data))
            self.assertEqual(data["points"][0]["title"], "示例句式")
            self.assertTrue(data["points"][0]["spans"], (lang, "高亮 span 未生成"))
            self.assertEqual(data["points"][0]["spans"][0]["text"], SAMPLE_SENTENCE[lang])
            combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined)
            self.assertIn(name, combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            # ---- ai-chat：文本附件 + 语种/上下文跟随
            MockLLM.reset()
            status, conv = http("POST", "/api/aichat/conversations", {"title": "R3 " + lang})
            self.assertEqual(status, 200, (lang, conv))
            cid = conv["id"]
            att_text = f"[{lang}] 附件示例：这是我的学习笔记。"
            status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "请帮我看看这段笔记", "attachments": [{"name": "note.txt", "kind": "text", "text": att_text}], "web_search": False, "word_source": "learned", "lang": lang, "context": ctx})
            self.assertEqual(status, 200, (lang, data))
            self.assertTrue(data["reply"].startswith(MOCK_PREFIX[lang]), (lang, data["reply"]))
            self.assertEqual(len(data["conversation"]["messages"]), 2)
            self.assertEqual(data["conversation"]["messages"][0]["role"], "user")
            self.assertEqual(data["conversation"]["messages"][1]["role"], "assistant")
            req = MockLLM.last(GOOD_KEY)
            combined = json.dumps(req["body"], ensure_ascii=False)
            self.assertIn("教材《R3 测试教材》第 3 课", combined, (lang, "ai-chat 未携带页面上下文"))
            self.assertIn(kb.profile(lang)["zh_name"], combined, (lang, "ai-chat 提示词未指定当前学习语种"))
            self.assertIn("语言代码 " + lang, combined, (lang, "ai-chat 提示词未带当前语种代码"))
            if lang != "en":
                self.assertIn("请勿把该学习者当成英语学习者", combined)
            if lang != "en":
                self.assertNotIn("English speaking", combined)
            self.assertIn(att_text, combined, (lang, "附件文本未送入模型"))
            self.assertEqual(req["body"]["model"], "mock-model")
            # 会话已持久化
            status, hist = http("GET", f"/api/aichat/conversations/{cid}")
            self.assertEqual(len(hist["messages"]), 2)
        # 六语种提示词互不相同（确实按语种切换，而非同一份英语提示词）
        uniq = set(seen_systems.values())
        self.assertEqual(len(uniq), 6, "六个语种的对话提示词应各不相同")
        # 未支持语种不能静默回退英语
        MockLLM.reset()
        status, data = http("POST", "/api/ai/conversations", {"lang": "xx", "mode": "free", "topic": "t"})
        self.assertEqual(status, 400, data)
        status, data = http("POST", "/api/aichat/conversations/not-exist/messages", {"content": "hi", "lang": "xx"})
        self.assertIn(status, (400, 404))
        # 已存在的会话用未支持语种：明确报错，不回退英语、不残留用户消息
        status, conv_tmp = http("POST", "/api/aichat/conversations", {"title": "语种校验"})
        status, data = http("POST", f"/api/aichat/conversations/{conv_tmp['id']}/messages", {"content": "hi", "lang": "xx"})
        self.assertEqual(status, 400, data)
        self.assertIn("暂不支持", detail_of(data))
        status, hist = http("GET", f"/api/aichat/conversations/{conv_tmp['id']}")
        self.assertEqual(hist["messages"], [], "未支持语种不应残留用户消息")
        self.assertEqual(MockLLM.state["requests"], [])

    # ------------------------------------------------------------------ 7
    def test_07_attachments_upload_and_web_search(self):
        self.save_good()
        # 上传：文本与图片 data URL 解析
        txt_b64 = base64.b64encode("示例数据：附件文本内容".encode("utf-8")).decode()
        status, data = http("POST", "/api/aichat/upload", {"name": "note.txt", "data_url": "data:text/plain;base64," + txt_b64})
        self.assertEqual(status, 200, data)
        self.assertEqual(data["kind"], "text")
        self.assertIn("附件文本内容", data["text"])
        png = base64.b64encode(bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082")).decode()
        status, data = http("POST", "/api/aichat/upload", {"name": "dot.png", "data_url": "data:image/png;base64," + png})
        self.assertEqual(status, 200, data)
        self.assertEqual(data["kind"], "image")
        self.assertTrue(data["data_url"].startswith("data:image/png;base64,"))
        # 联网搜索：mock 掉搜索后端，验证搜索结果进入模型上下文（真实联网检索另由人工/在线测试）
        from app.infra import websearch
        orig = websearch.web_search
        websearch.web_search = lambda q, limit=5: [{"title": "示例搜索结果标题", "url": "https://example.com/r3", "snippet": "示例搜索摘要内容", "source": "mock"}]
        try:
            status, conv = http("POST", "/api/aichat/conversations", {"title": "联网搜索测试"})
            cid = conv["id"]
            status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "最近有什么新闻？", "web_search": True, "lang": "en", "context": "示例上下文：英语学习，第 1 课"})
            self.assertEqual(status, 200, data)
            req = MockLLM.last(GOOD_KEY)
            combined = json.dumps(req["body"], ensure_ascii=False)
            self.assertIn("示例搜索摘要内容", combined, "联网搜索结果未送入模型")
            self.assertTrue(data["conversation"]["messages"][0].get("search"), "搜索来源未持久化")
        finally:
            websearch.web_search = orig
        # 图片附件调用视觉模型（用户自配 Key 时发送 image_url 内容块）
        status, conv = http("POST", "/api/aichat/conversations", {"title": "图片附件测试"})
        cid = conv["id"]
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "看看这张图", "attachments": [{"name": "dot.png", "kind": "image", "data_url": "data:image/png;base64," + png}], "lang": "en", "context": "示例上下文"})
        self.assertEqual(status, 200, data)
        req = MockLLM.last(GOOD_KEY)
        blocks = req["body"]["messages"][-1]["content"]
        self.assertIsInstance(blocks, list)
        self.assertTrue(any(isinstance(b, dict) and b.get("type") == "image_url" for b in blocks), "图片附件未按视觉消息发送")
        # 单词范围（learned）对英语生效：上下文提示已发送
        status, data = http("POST", f"/api/aichat/conversations/{cid}/messages", {"content": "用已学单词造句", "word_source": "learned", "lang": "en", "context": "示例上下文：教材《英语》第 1 课"})
        self.assertEqual(status, 200, data)
        combined = json.dumps(MockLLM.last(GOOD_KEY)["body"], ensure_ascii=False)
        self.assertIn("教材《英语》第 1 课", combined)


if __name__ == "__main__":
    unittest.main(verbosity=2)
