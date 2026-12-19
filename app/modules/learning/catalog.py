# -*- coding: utf-8 -*-
"""多语种学习目录：界面语言、学习语种、学习法、字母表、短句与语法文化内容。

每个语种按自身学习规律组织内容：
- 英语：四模块（单词 / 语法 / 阅读 / AI 对话）+ 句型与情境；
- 日语：假名优先（五十音）、助词与敬体；
- 韩语：谚文拼读（收音）、敬语阶；
- 法语：字母与联诵、阴阳性、礼貌表达；
- 德语：字母与变音、词性/格、框型语序；
- 西班牙语：发音规则（ñ/ll/rr）、动词变位、生活场景。
前端按 layout/theme 字段切换版式、色调与文化纹样。
"""
from __future__ import annotations

from typing import Any

UI_LANGUAGES: list[dict[str, str]] = [
    {"code": "zh", "native": "简体中文", "locale": "zh-CN"},
    {"code": "en", "native": "English", "locale": "en-US"},
    {"code": "ja", "native": "日本語", "locale": "ja-JP"},
    {"code": "ko", "native": "한국어", "locale": "ko-KR"},
    {"code": "fr", "native": "Français", "locale": "fr-FR"},
    {"code": "de", "native": "Deutsch", "locale": "de-DE"},
    {"code": "es", "native": "Español", "locale": "es-ES"},
]

GOALS: list[dict[str, str]] = [
    {"code": "daily", "key": "goalDaily"},
    {"code": "exam", "key": "goalExam"},
    {"code": "travel", "key": "goalTravel"},
    {"code": "work", "key": "goalWork"},
    {"code": "interest", "key": "goalInterest"},
]

LEVELS: list[dict[str, str]] = [
    {"code": "starter", "cefr": "A0–A1", "key": "levelStarter"},
    {"code": "elementary", "cefr": "A2", "key": "levelElementary"},
    {"code": "intermediate", "cefr": "B1–B2", "key": "levelIntermediate"},
    {"code": "advanced", "cefr": "C1+", "key": "levelAdvanced"},
]


def _alpha(items: list[tuple[str, str, str]]) -> list[dict[str, str]]:
    return [{"char": c, "name": n, "hint": h} for c, n, h in items]


def _phrases(items: list[tuple[str, str, str, str, str]]) -> list[dict[str, str]]:
    return [
        {"text": t, "roman": r, "zh": z, "en": e, "tip": tip}
        for t, r, z, e, tip in items
    ]


def _grammar(items: list[tuple[str, str, str, str]]) -> list[dict[str, str]]:
    return [
        {"title": t, "title_en": te, "desc": d, "desc_en": de}
        for t, te, d, de in items
    ]


def _method(items: list[tuple[str, str, str, str]]) -> list[dict[str, str]]:
    return [
        {"title": t, "title_en": te, "desc": d, "desc_en": de}
        for t, te, d, de in items
    ]


def _culture(items: list[tuple[str, str, str, str]]) -> list[dict[str, str]]:
    return [
        {"title": t, "title_en": te, "desc": d, "desc_en": de}
        for t, te, d, de in items
    ]


_EN_ALPHA = _alpha(
    [
        ("A", "/eɪ/", "Apple 苹果"),
        ("B", "/biː/", "Book 书"),
        ("C", "/siː/", "Cat 猫"),
        ("D", "/diː/", "Dog 狗"),
        ("E", "/iː/", "Egg 蛋"),
        ("F", "/ef/", "Fish 鱼"),
        ("G", "/dʒiː/", "Go 去"),
        ("H", "/eɪtʃ/", "Home 家"),
        ("I", "/aɪ/", "Ice 冰"),
        ("J", "/dʒeɪ/", "Joy 快乐"),
        ("K", "/keɪ/", "Key 钥匙"),
        ("L", "/el/", "Love 爱"),
        ("M", "/em/", "Moon 月亮"),
        ("N", "/en/", "Night 夜晚"),
        ("O", "/əʊ/", "Open 打开"),
        ("P", "/piː/", "Pen 笔"),
        ("Q", "/kjuː/", "Queen 女王"),
        ("R", "/ɑː/", "Rain 雨"),
        ("S", "/es/", "Sun 太阳"),
        ("T", "/tiː/", "Tea 茶"),
        ("U", "/juː/", "Up 向上"),
        ("V", "/viː/", "Voice 声音"),
        ("W", "/ˈdʌbljuː/", "Water 水"),
        ("X", "/eks/", "Box 盒子"),
        ("Y", "/waɪ/", "Yes 是"),
        ("Z", "/zed/", "Zoo 动物园"),
    ]
)

_FR_ALPHA = _alpha(
    [
        ("A", "a", "Avion 飞机"),
        ("B", "bé", "Bonjour 你好"),
        ("C", "cé", "Café 咖啡馆"),
        ("D", "dé", "Déjà 已经"),
        ("E", "e", "École 学校"),
        ("F", "effe", "Fleur 花"),
        ("G", "gé", "Gare 车站"),
        ("H", "ache", "Hôtel 酒店"),
        ("I", "i", "Île 岛屿"),
        ("J", "ji", "Jardin 花园"),
        ("K", "ka", "Kilo 千克"),
        ("L", "elle", "Lune 月亮"),
        ("M", "emme", "Mer 海"),
        ("N", "enne", "Nuit 夜晚"),
        ("O", "o", "Oui 是"),
        ("P", "pé", "Paris 巴黎"),
        ("Q", "cu", "Quatre 四"),
        ("R", "erre", "Rue 街道"),
        ("S", "esse", "Soleil 太阳"),
        ("T", "té", "Temps 时间"),
        ("U", "u", "Univers 宇宙"),
        ("V", "vé", "Ville 城市"),
        ("W", "double vé", "Week-end 周末"),
        ("X", "ixe", "Xylophone 木琴"),
        ("Y", "i grec", "Yeux 眼睛"),
        ("Z", "zède", "Zèbre 斑马"),
        ("É", "e accent aigu", "Été 夏天"),
        ("È", "e accent grave", "Père 父亲"),
        ("Ç", "c cédille", "Garçon 男孩"),
    ]
)

_DE_ALPHA = _alpha(
    [
        ("A", "a", "Apfel 苹果"),
        ("B", "be", "Buch 书"),
        ("C", "ce", "Computer 电脑"),
        ("D", "de", "Danke 谢谢"),
        ("E", "e", "Essen 吃"),
        ("F", "ef", "Fenster 窗户"),
        ("G", "ge", "Garten 花园"),
        ("H", "ha", "Haus 房子"),
        ("I", "i", "Insel 岛"),
        ("J", "jot", "Jahr 年"),
        ("K", "ka", "Kaffee 咖啡"),
        ("L", "el", "Liebe 爱"),
        ("M", "em", "Mond 月亮"),
        ("N", "en", "Nacht 夜晚"),
        ("O", "o", "Obst 水果"),
        ("P", "pe", "Park 公园"),
        ("Q", "ku", "Quelle 源泉"),
        ("R", "er", "Regen 雨"),
        ("S", "es", "Sonne 太阳"),
        ("T", "te", "Tee 茶"),
        ("U", "u", "Uhr 钟表"),
        ("V", "vau", "Vogel 鸟"),
        ("W", "we", "Wasser 水"),
        ("X", "iks", "Xylophon 木琴"),
        ("Y", "ypsilon", "Yoga 瑜伽"),
        ("Z", "zett", "Zug 火车"),
        ("Ä", "ä", "Äpfel 苹果(复)"),
        ("Ö", "ö", "Öl 油"),
        ("Ü", "ü", "Übung 练习"),
        ("ß", "eszett", "Straße 街道"),
    ]
)

_ES_ALPHA = _alpha(
    [
        ("A", "a", "Agua 水"),
        ("B", "be", "Buenos 好的"),
        ("C", "ce", "Casa 家"),
        ("D", "de", "Día 白天"),
        ("E", "e", "Escuela 学校"),
        ("F", "efe", "Flor 花"),
        ("G", "ge", "Gracias 谢谢"),
        ("H", "hache", "Hola 你好"),
        ("I", "i", "Isla 岛"),
        ("J", "jota", "Jardín 花园"),
        ("K", "ka", "Kilo 千克"),
        ("L", "ele", "Luna 月亮"),
        ("M", "eme", "Mar 海"),
        ("N", "ene", "Noche 夜晚"),
        ("Ñ", "eñe", "Niño 孩子"),
        ("O", "o", "Ola 海浪"),
        ("P", "pe", "Playa 海滩"),
        ("Q", "cu", "Queso 奶酪"),
        ("R", "erre", "Río 河流"),
        ("S", "ese", "Sol 太阳"),
        ("T", "te", "Tarde 下午"),
        ("U", "u", "Uva 葡萄"),
        ("V", "uve", "Vida 生活"),
        ("W", "uve doble", "Wifi 无线网"),
        ("X", "equis", "Xilófono 木琴"),
        ("Y", "ye", "Yo 我"),
        ("Z", "zeta", "Zapato 鞋"),
    ]
)

_JA_KANA = _alpha(
    [
        ("あ", "a", "朝 asa"),
        ("い", "i", "家 ie"),
        ("う", "u", "上 ue"),
        ("え", "e", "絵 e"),
        ("お", "o", "音 oto"),
        ("か", "ka", "傘 kasa"),
        ("き", "ki", "木 ki"),
        ("く", "ku", "口 kuchi"),
        ("け", "ke", "毛 ke"),
        ("こ", "ko", "声 koe"),
        ("さ", "sa", "桜 sakura"),
        ("し", "shi", "空 sora"),
        ("す", "su", "水 mizu"),
        ("せ", "se", "世界 sekai"),
        ("そ", "so", "空 sora"),
        ("た", "ta", "太陽 taiyou"),
        ("ち", "chi", "茶 cha"),
        ("つ", "tsu", "月 tsuki"),
        ("て", "te", "手 te"),
        ("と", "to", "友 tomo"),
        ("な", "na", "夏 natsu"),
        ("に", "ni", "日本 nihon"),
        ("ぬ", "nu", "布 nuno"),
        ("ね", "ne", "猫 neko"),
        ("の", "no", "野原 nohara"),
        ("は", "ha", "花 hana"),
        ("ひ", "hi", "光 hikari"),
        ("ふ", "fu", "富士 Fuji"),
        ("へ", "he", "部屋 heya"),
        ("ほ", "ho", "星 hoshi"),
        ("ま", "ma", "町 machi"),
        ("み", "mi", "道 michi"),
        ("む", "mu", "夢 yume"),
        ("め", "me", "目 me"),
        ("も", "mo", "森 mori"),
        ("や", "ya", "山 yama"),
        ("ゆ", "yu", "雪 yuki"),
        ("よ", "yo", "夜 yoru"),
        ("ら", "ra", "空 sora"),
        ("り", "ri", "りんご ringo"),
        ("る", "ru", "桜 sakura"),
        ("れ", "re", "列車 ressha"),
        ("ろ", "ro", "路 roji"),
        ("わ", "wa", "私 watashi"),
        ("を", "o", "本を読む hon o yomu"),
        ("ん", "n", "日本 nihon"),
    ]
)

_KO_JAMO = _alpha(
    [
        ("ㄱ", "g/k", "가방 书包"),
        ("ㄴ", "n", "나무 树"),
        ("ㄷ", "d/t", "다리 腿/桥"),
        ("ㄹ", "r/l", "라면 拉面"),
        ("ㅁ", "m", "마음 心"),
        ("ㅂ", "b/p", "바다 海"),
        ("ㅅ", "s", "사람 人"),
        ("ㅇ", "ng/无声", "아이 孩子"),
        ("ㅈ", "j", "집 家"),
        ("ㅊ", "ch", "차 茶"),
        ("ㅋ", "k", "커피 咖啡"),
        ("ㅌ", "t", "토끼 兔子"),
        ("ㅍ", "p", "피자 披萨"),
        ("ㅎ", "h", "하늘 天空"),
        ("ㅏ", "a", "아침 早晨"),
        ("ㅑ", "ya", "약 药"),
        ("ㅓ", "eo", "어머니 母亲"),
        ("ㅕ", "yeo", "여행 旅行"),
        ("ㅗ", "o", "오늘 今天"),
        ("ㅛ", "yo", "요리 料理"),
        ("ㅜ", "u", "우리 我们"),
        ("ㅠ", "yu", "유학 留学"),
        ("ㅡ", "eu", "음악 音乐"),
        ("ㅣ", "i", "이름 名字"),
    ]
)

LANGUAGES: list[dict[str, Any]] = [
    {
        "code": "en",
        "native": "English",
        "zh": "英语",
        "locale": "en-US",
        "dir": "ltr",
        "layout": "cards",
        "motif": "en",
        "emblem": "EN",
        "accent": "#2563eb",
        "accent2": "#38bdf8",
        "soft": "#dbeafe",
        "ink": "#0f2a5c",
        "voice": "en-US-AriaNeural",
        "voice_alt": "en-US-GuyNeural",
        "greeting": "Hello!",
        "greeting_zh": "你好！",
        "writing": "Latin alphabet · 26 个字母，先掌握自然拼读与高频词。",
        "writing_en": "Latin alphabet · 26 letters; start with phonics and high-frequency words.",
        "alphabet": _EN_ALPHA,
        "phrases": _phrases(
            [
                ("Hello! How are you?", "Hello! How are you?", "你好！你怎么样？", "Hello! How are you?", "最常用的开场问候。"),
                ("Thank you so much.", "Thank you so much.", "非常感谢。", "Thank you so much.", "so much 加强感谢语气。"),
                ("Excuse me, could you help me?", "Excuse me, could you help me?", "打扰一下，你能帮我吗？", "Excuse me, could you help me?", "礼貌求助的万能句。"),
                ("How much is this?", "How much is this?", "这个多少钱？", "How much is this?", "购物必备。"),
                ("I would like a cup of coffee.", "I would like a cup of coffee.", "我想要一杯咖啡。", "I would like a cup of coffee.", "would like 比 want 更礼貌。"),
                ("Nice to meet you.", "Nice to meet you.", "很高兴认识你。", "Nice to meet you.", "初次见面。"),
                ("Could you say that again?", "Could you say that again?", "你能再说一遍吗？", "Could you say that again?", "没听清时的自然表达。"),
                ("See you later!", "See you later!", "回头见！", "See you later!", "轻松道别。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("一般现在时", "Present Simple", "描述习惯与事实；第三人称单数动词加 -s/-es。", "Habits and facts; add -s/-es with he/she/it."),
                ("名词单复数", "Plural Nouns", "规则加 -s/-es，注意 child→children、foot→feet 等不规则变化。", "Regular -s/-es plus irregular forms like child→children."),
                ("冠词 a / an / the", "Articles", "首次提到用 a/an，双方已知或唯一事物用 the。", "Use a/an for first mention, the for known or unique things."),
                ("现在进行时", "Present Continuous", "be + doing 表示此刻正在发生或近期安排。", "be + -ing for actions happening now or near-future plans."),
                ("一般过去时", "Past Simple", "规则动词加 -ed，常见不规则动词单独记忆（go→went）。", "Regular -ed and common irregulars such as go→went."),
            ]
        ),
        "method": _method(
            [
                ("单词卡片 + 例句语境", "Word cards in context", "先看例句再记词义，点词即查词与听发音。", "Learn words through example sentences, with instant lookup and audio."),
                ("语法句型拆解", "Sentence pattern breakdown", "把句子拆成「主干 / 时态 / 修饰」，理解比背规则更有效。", "Break sentences into core, tense and modifiers instead of rote rules."),
                ("AI 情景对话", "AI role-play dialogue", "在咖啡馆、问路等场景中开口说，每句都有评分与改写。", "Speak in real scenarios such as cafés or asking directions with feedback."),
                ("双语阅读 + 点词/选句", "Bilingual reading", "按段落读原版短文，悬停中英对照，选中句子听读音和详细解析。", "Read paragraphs bilingually; select sentences for audio and detailed analysis."),
            ]
        ),
        "culture": _culture(
            [
                ("英美差异", "UK vs US", "同一个词在英美可能有不同说法和拼写：lift/elevator、colour/color。", "Different words and spellings: lift/elevator, colour/color."),
                ("咖啡与寒暄", "Coffee & small talk", "英美人常以天气、周末计划开启闲聊，不用急着进入正题。", "Weather and weekend plans are classic small talk openers."),
                ("节日与表达", "Festivals", "感恩节、圣诞节、感恩与祝福是常见文化话题，也是听力高频场景。", "Thanksgiving and Christmas are common cultural and listening topics."),
            ]
        ),
    },
    {
        "code": "ja",
        "native": "日本語",
        "zh": "日语",
        "locale": "ja-JP",
        "dir": "ltr",
        "layout": "kana",
        "motif": "sakura",
        "emblem": "あ",
        "accent": "#e11d48",
        "accent2": "#fb7185",
        "soft": "#ffe4e6",
        "ink": "#5b1024",
        "voice": "ja-JP-NanamiNeural",
        "voice_alt": "ja-JP-KeitaNeural",
        "greeting": "こんにちは",
        "greeting_zh": "你好",
        "writing": "平假名 / 片假名 / 汉字三层文字：先熟五十音，再逐步积累常用汉字。",
        "writing_en": "Hiragana, katakana and kanji: master the 50 kana first, then build kanji.",
        "alphabet": _JA_KANA,
        "phrases": _phrases(
            [
                ("こんにちは", "konnichiwa", "你好（白天问候）", "Hello (daytime)", "白天最常用问候。"),
                ("ありがとうございます", "arigatou gozaimasu", "非常感谢", "Thank you very much", "ます形比「ありがとう」更礼貌。"),
                ("すみません", "sumimasen", "不好意思 / 打扰一下", "Excuse me / sorry", "万能礼貌词，可用于呼唤店员。"),
                ("お願いします", "onegai shimasu", "拜托了 / 请给我这个", "Please", "点单或请求时常用。"),
                ("いくらですか", "ikura desu ka", "多少钱？", "How much is it?", "购物必背句型。"),
                ("これは何ですか", "kore wa nan desu ka", "这是什么？", "What is this?", "は 提示主题。"),
                ("はじめまして", "hajimemashite", "初次见面", "Nice to meet you", "初次见面开头，接「よろしくお願いします」。"),
                ("またね", "mata ne", "回头见", "See you later", "朋友间的轻松道别。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("助词 は / が / を", "Particles wa / ga / o", "は 提示主题，が 标记主语，を 标记动作对象；语序是「主语 + 目的地 + 宾语 + 动词」。", "wa marks topic, ga subject, o object; word order is subject–object–verb."),
                ("です / ます 敬体", "Desu / masu polite forms", "对不熟悉的人用敬体；句末「です」「ます」让表达更礼貌。", "Use desu/masu with strangers and in formal situations."),
                ("动词ます形", "Masu verb forms", "先掌握礼貌形 ます 形：食べます、行きます、見ます，再背辞书形。", "Start with polite masu forms, then learn dictionary forms."),
                ("形容词 い / な", "I- and na-adjectives", "い形容词修饰名词直接接；な形容词需要加 な。", "I-adjectives attach directly; na-adjectives need na before nouns."),
                ("疑问助词 か", "Question particle ka", "句末加「か」读升调即可提问；回答问题用「はい／いいえ」。", "Add ka at the end to make a question."),
            ]
        ),
        "method": _method(
            [
                ("五十音先过关", "Kana first", "把假名的形、音、笔顺一起记，看到就能读再进入单词。", "Learn shape, sound and stroke order together before vocabulary."),
                ("影子跟读", "Shadowing", "听一句停顿跟读一句，模仿高低音与节奏。", "Repeat each sentence after listening to copy pitch and rhythm."),
                ("短句优先", "Phrases first", "先学完整可用的场景短句，再拆语法；店里、车站最实用。", "Learn usable phrases first, then break down grammar."),
                ("敬语分层", "Politeness layers", "先掌握敬体，再在熟人和朋友场景中学习简体。", "Master polite forms first, then casual forms with friends."),
            ]
        ),
        "culture": _culture(
            [
                ("敬语与场合", "Keigo & context", "对长辈、店员的礼貌程度不同；说话场合比语法正确更先被在意。", "Politeness depends on the listener and setting."),
                ("花见与季节感", "Hanami & seasons", "樱花季、梅雨、红叶是日常问候与节令表达的重要主题。", "Seasons and festivals shape daily conversation and seasonal words."),
                ("便利店与生活", "Daily convenience life", "便利店、自动贩卖机、电车站场景是听力与生活词汇的高频来源。", "Convenience stores, vending machines and stations dominate everyday vocabulary."),
            ]
        ),
    },
    {
        "code": "ko",
        "native": "한국어",
        "zh": "韩语",
        "locale": "ko-KR",
        "dir": "ltr",
        "layout": "hangul",
        "motif": "dancheong",
        "emblem": "한",
        "accent": "#4338ca",
        "accent2": "#818cf8",
        "soft": "#e0e7ff",
        "ink": "#1e1b4b",
        "voice": "ko-KR-SunHiNeural",
        "voice_alt": "ko-KR-InJoonNeural",
        "greeting": "안녕하세요",
        "greeting_zh": "你好",
        "writing": "谚文是表音文字：由辅音 + 元音拼成音节块，先学基本拼读再记收音。",
        "writing_en": "Hangul is phonetic: consonants and vowels combine into syllable blocks; learn batchim later.",
        "alphabet": _KO_JAMO,
        "phrases": _phrases(
            [
                ("안녕하세요", "annyeonghaseyo", "你好", "Hello", "最常用的敬语问候。"),
                ("감사합니다", "gamsahamnida", "谢谢", "Thank you", "正式场合用。"),
                ("죄송합니다", "joesonghamnida", "对不起", "I'm sorry", "正式道歉。"),
                ("주세요", "juseyo", "请给我", "Please give me", "点单、购物时直接接名词。"),
                ("얼마예요?", "eolmayeyo?", "多少钱？", "How much is it?", "얼마 + 예요。"),
                ("이게 뭐예요?", "ige mwoyeyo?", "这是什么？", "What is this?", "이게 = 这个东西。"),
                ("처음 뵙겠습니다", "cheoeum boepgetseumnida", "初次见面", "Nice to meet you", "正式初次见面。"),
                ("안녕히 가세요", "annyeonghi gaseyo", "再见（对离开的人）", "Goodbye (to someone leaving)", "注意与「안녕히 계세요」区分。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("은/는 vs 이/가", "Topic vs subject markers", "은/는 谈主题和对比，이/가 强调主语；有收音用 은/이，无收音用 는/가。", "eun/neun mark topic; i/ga mark subject; choose by whether the noun ends in batchim."),
                ("을/를 宾格助词", "Object particle eul/reul", "有收音加 을，无收音加 를，放在宾语后、动词前。", "Add eul after batchim, reul without batchim, before the verb."),
                ("입니다 / 이에요", "Polite copula", "名词 + 입니다（正式）/ 이에요·예요（口语敬语）。", "Noun + imnida (formal) or ieyo/yeyo (polite spoken)."),
                ("动词敬语形 -아요/-어요", "Polite verb endings", "根据词干元音选 아요 或 어요，하 变为 해요。", "Choose -ayo or -eoyo by vowel harmony; ha- becomes haeyo."),
                ("过去时 았/었", "Past tense", "词干 + 았/었 + 어요；敬语过去常用 -았어요/-었어요。", "Stem + ass/eoss + eoyo for polite past tense."),
            ]
        ),
        "method": _method(
            [
                ("先拼读，再背词", "Decode Hangul first", "把辅音、元音和音节块拼出来，能读就能记。", "Combine consonants and vowels into syllable blocks; reading unlocks memory."),
                ("敬语体起步", "Start with polite speech", "先学 -아요/어요 与습니다，避免在陌生场合失礼。", "Begin with polite endings to communicate safely."),
                ("影视跟读", "K-drama shadowing", "选生活化对话，慢速跟读语音和语调。", "Shadow everyday dialogue slowly to copy intonation."),
                ("汉字词联想", "Hanja word links", "韩语大量汉字词与中文相近：학교/学校、도서관/图书馆。", "Many Korean words are Sino-Korean and resemble Chinese."),
            ]
        ),
        "culture": _culture(
            [
                ("敬语与年龄", "Honorifics & age", "初次见面常问年龄以确定称呼与语体，回答时可礼貌带过。", "Age and hierarchy influence speech levels and forms of address."),
                ("韩服与韩屋", "Hanbok & Hanok", "传统服饰与建筑线条、丹青彩绘构成韩国视觉文化符号。", "Hanbok, Hanok and dancheong colors are iconic visual symbols."),
                ("咖啡与韩流", "Café & K-culture", "咖啡店、音乐、综艺是当代韩国日常话题的高频来源。", "Cafés, music and TV shows drive everyday conversation topics."),
            ]
        ),
    },
    {
        "code": "fr",
        "native": "Français",
        "zh": "法语",
        "locale": "fr-FR",
        "dir": "ltr",
        "layout": "fleur",
        "motif": "fleur",
        "emblem": "FR",
        "accent": "#1e40af",
        "accent2": "#f59e0b",
        "soft": "#e0e7ff",
        "ink": "#172554",
        "voice": "fr-FR-DeniseNeural",
        "voice_alt": "fr-FR-HenriNeural",
        "greeting": "Bonjour !",
        "greeting_zh": "你好！",
        "writing": "拉丁字母 + 变音符号（é è ê ç）：先学字母音与常见组合，再练联诵与哑音。",
        "writing_en": "Latin alphabet with accents (é è ê ç); learn letter sounds, then liaison and silent letters.",
        "alphabet": _FR_ALPHA,
        "phrases": _phrases(
            [
                ("Bonjour !", "Bonjour !", "你好！（白天）", "Hello!", "进入商店、办公室都先问好。"),
                ("Merci beaucoup.", "Merci beaucoup.", "非常感谢。", "Thank you very much.", "beaucoup 加重感谢。"),
                ("Excusez-moi.", "Excusez-moi.", "打扰一下。", "Excuse me.", "问路、叫人时用。"),
                ("Combien ça coûte ?", "Combien ça coûte ?", "这个多少钱？", "How much is it?", "ça = 这个/那个。"),
                ("Je voudrais un café, s'il vous plaît.", "Je voudrais un café, s'il vous plaît.", "我想要一杯咖啡。", "I would like a coffee, please.", "voudrais 是 vouloir 的条件式，更礼貌。"),
                ("Parlez-vous anglais ?", "Parlez-vous anglais ?", "您说英语吗？", "Do you speak English?", "倒装疑问；口语也说 Vous parlez anglais ?"),
                ("Enchanté(e).", "Enchanté(e).", "很高兴认识你。", "Nice to meet you.", "男士写 enchanté，女士写 enchantée。"),
                ("À bientôt !", "À bientôt !", "回头见！", "See you soon!", "常用轻松道别。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("名词阴阳性与冠词", "Gender & articles", "le 阳性、la 阴性、les 复数；记单词时连同冠词一起记。", "Learn nouns with le/la/les; gender changes articles and adjectives."),
                ("动词变位 présent", "Present conjugation", "先掌握 être、avoir、aller、faire 和 -er 规则动词。", "Start with être, avoir, aller, faire and regular -er verbs."),
                ("否定 ne…pas", "Negation ne…pas", "ne 放在变位动词前，pas 放在后：Je ne parle pas anglais.", "Wrap the conjugated verb with ne … pas."),
                ("疑问 est-ce que", "Questions with est-ce que", "在陈述句前加 est-ce que 即可提问，不必改变语序。", "Add est-ce que before a statement to ask a question."),
                ("形容词位置与配合", "Adjective order & agreement", "大多形容词在名词后，并与名词阴阳性、单复数配合。", "Most adjectives follow the noun and agree in gender and number."),
            ]
        ),
        "method": _method(
            [
                ("听联诵与节奏", "Liaison & rhythm", "法语词尾常不发音，连读才有节奏；先听整句再模仿。", "Final letters often stay silent; listen to whole sentences and liaise."),
                ("阴阳性词卡", "Gender-tagged cards", "把 le/la、un/une 与名词绑定记忆，避免单独背词。", "Bind le/la or un/une to every noun when memorizing."),
                ("礼貌表达优先", "Politeness first", "Bonjour、Excusez-moi、s'il vous plaît 是日常交往的钥匙。", "Bonjour, excusez-moi, s'il vous plaît open daily interactions."),
                ("从 -er 动词开始", "Start with -er verbs", "先练规则变位，再补齐高频不规则动词。", "Practice regular -er verbs, then high-frequency irregulars."),
            ]
        ),
        "culture": _culture(
            [
                ("咖啡馆与礼仪", "Café culture", "进店先问 Bonjour，点单说 Je voudrais…；法国人重视礼貌开场。", "Greet first, order with je voudrais; politeness openers matter."),
                ("节日与节奏", "Festivals", "国庆节、音乐节与长桌聚餐是法国人日常聊天的常见话题。", "Bastille Day, music festivals and shared meals are common topics."),
                ("法兰西的视觉", "French visual motifs", "蓝白红、鸢尾花、街角咖啡馆和书报亭构成鲜明法式视觉。", "Tricolore, fleur-de-lis, cafés and kiosks shape French imagery."),
            ]
        ),
    },
    {
        "code": "de",
        "native": "Deutsch",
        "zh": "德语",
        "locale": "de-DE",
        "dir": "ltr",
        "layout": "rules",
        "motif": "bauhaus",
        "emblem": "DE",
        "accent": "#111827",
        "accent2": "#f59e0b",
        "soft": "#fef3c7",
        "ink": "#111827",
        "voice": "de-DE-KatjaNeural",
        "voice_alt": "de-DE-ConradNeural",
        "greeting": "Guten Tag!",
        "greeting_zh": "你好！（白天）",
        "writing": "拉丁字母 + ä ö ü ß：发音较规则，重点在元音长短、ch 与词尾清化。",
        "writing_en": "Latin alphabet plus ä ö ü ß; pronunciation is regular—watch vowel length, ch and final devoicing.",
        "alphabet": _DE_ALPHA,
        "phrases": _phrases(
            [
                ("Hallo!", "Hallo!", "你好！", "Hello!", "朋友或熟人间的轻松问候。"),
                ("Guten Tag!", "Guten Tag!", "你好！（白天）", "Good day!", "正式、通用的白天问候。"),
                ("Danke schön!", "Danke schön!", "非常感谢！", "Thank you!", "也可说 Vielen Dank。"),
                ("Entschuldigung.", "Entschuldigung.", "不好意思 / 打扰一下。", "Excuse me / sorry.", "问路或道歉通用。"),
                ("Wie viel kostet das?", "Wie viel kostet das?", "这个多少钱？", "How much does it cost?", "das = 这个。"),
                ("Ich hätte gern einen Kaffee.", "Ich hätte gern einen Kaffee.", "我想要一杯咖啡。", "I would like a coffee.", "hätte gern 更礼貌。"),
                ("Sprechen Sie Englisch?", "Sprechen Sie Englisch?", "您说英语吗？", "Do you speak English?", "Sie 是尊称。"),
                ("Bis bald!", "Bis bald!", "回头见！", "See you soon!", "轻松道别。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("名词性别 der/die/das", "Noun gender", "每个名词都有性别，记词时连同冠词一起背；复数冠词统一 die。", "Memorize nouns with der/die/das; all plural articles are die."),
                ("格与冠词", "Cases & articles", "主语 Nominativ、直接宾语 Akkusativ、与格 Dativ；先掌握前三格。", "Nominative for subject, accusative for direct object, dative for indirect."),
                ("动词第二位", "Verb in second position", "陈述句变位动词固定放第二位，主语不一定最前。", "In main clauses the conjugated verb sits in second position."),
                ("可分动词", "Separable verbs", "aufstehen → Ich stehe um 7 Uhr auf：前缀常放句末。", "Prefixes like auf- separate and move to the end in main clauses."),
                ("情态动词", "Modal verbs", "können/müssen/wollen 等：情态动词第二位，实义动词原形放句末。", "Modal verb second; infinitive at the end."),
            ]
        ),
        "method": _method(
            [
                ("磁贴式语序", "Sentence-slot method", "把句子拆成位置 1/2/3，用颜色标记动词第二位和句末动词。", "Split sentences into slots to visualize verb-second and final verbs."),
                ("词性与格一起记", "Gender + case", "用 der/die/das 和 ein/kein 变化表练习，不孤立记词。", "Practice articles together with nouns and cases."),
                ("复合词拆解", "Compound words", "Handschuh = Hand + Schuh，长词拆开就不可怕。", "Break long compounds into meaningful parts."),
                ("听写与跟读", "Dictation & shadowing", "德语拼写规律强，听写能同时练听力与拼写。", "Regular spelling makes dictation a strong listening and writing drill."),
            ]
        ),
        "culture": _culture(
            [
                ("守时与秩序", "Punctuality & order", "德语区重视约定、守时与明确表达，直接但礼貌。", "Punctuality, planning and directness are valued."),
                ("面包与咖啡时间", "Bread & Kaffeezeit", "面包、咖啡与下午茶时间（Kaffee und Kuchen）是日常话题。", "Bread, coffee and afternoon cake are everyday rituals."),
                ("包豪斯与森林", "Bauhaus & forests", "包豪斯几何、黑红金、森林与木筋房是德国视觉文化元素。", "Bauhaus geometry, black-red-gold and forests shape German visual identity."),
            ]
        ),
    },
    {
        "code": "es",
        "native": "Español",
        "zh": "西班牙语",
        "locale": "es-ES",
        "dir": "ltr",
        "layout": "warm",
        "motif": "talavera",
        "emblem": "ES",
        "accent": "#c2410c",
        "accent2": "#fbbf24",
        "soft": "#ffedd5",
        "ink": "#431407",
        "voice": "es-ES-ElviraNeural",
        "voice_alt": "es-ES-AlvaroNeural",
        "greeting": "¡Hola!",
        "greeting_zh": "你好！",
        "writing": "拉丁字母 + ñ；发音接近拼写，重点掌握 r/rr、ñ、ll 与重音符号。",
        "writing_en": "Latin alphabet plus ñ; spelling is close to pronunciation—focus on r/rr, ñ, ll and accents.",
        "alphabet": _ES_ALPHA,
        "phrases": _phrases(
            [
                ("¡Hola!", "¡Hola!", "你好！", "Hello!", "不区分早晚的通用问候。"),
                ("Gracias.", "Gracias.", "谢谢。", "Thank you.", "更热情可说 Muchas gracias。"),
                ("Perdón.", "Perdón.", "对不起 / 借过。", "Sorry / excuse me.", "也可说 Disculpe。"),
                ("¿Cuánto cuesta?", "¿Cuánto cuesta?", "多少钱？", "How much is it?", "西班牙常说 ¿Cuánto vale?。"),
                ("Quisiera un café, por favor.", "Quisiera un café, por favor.", "我想要一杯咖啡。", "I would like a coffee, please.", "quisiera 礼貌地表达想要。"),
                ("¿Habla inglés?", "¿Habla inglés?", "您说英语吗？", "Do you speak English?", "正式称呼 usted 的变位。"),
                ("Mucho gusto.", "Mucho gusto.", "很高兴认识你。", "Nice to meet you.", "也可说 Encantado/a。"),
                ("Hasta luego.", "Hasta luego.", "回头见。", "See you later.", "日常道别。"),
            ]
        ),
        "grammar": _grammar(
            [
                ("名词阴阳性", "Gender & articles", "el 阳性、la 阴性、los/las 复数；形容词通常与名词一致。", "el/la/los/las mark gender and number; adjectives agree."),
                ("动词变位 presente", "Present tense", "按 -ar / -er / -ir 三组变化；先掌握 yo/tú/él/usted。", "Three verb groups; start with yo, tú, él, usted."),
                ("ser vs estar", "Ser vs estar", "ser 表示身份、本质；estar 表示状态、位置。", "ser for identity and essence; estar for state and location."),
                ("疑问与感叹符号", "¿ ¡ punctuation", "疑问句首尾用 ¿…?，感叹句用 ¡…!。", "Open questions with ¿ and exclamations with ¡."),
                ("简单过去时", "Pretérito indefinido", "叙述过去完成的事：hablé、comí、viví。", "Completed past actions: hablé, comí, viví."),
            ]
        ),
        "method": _method(
            [
                ("先攻发音规则", "Pronunciation first", "西班牙语基本按字母读；把 ñ、r/rr、ll 和重音练顺，拼读就能上口。", "Spelling maps to sound; master ñ, r/rr, ll and stress first."),
                ("动词变位卡片", "Conjugation cards", "按人称把变位做成卡片，先练现在时六个常用人称。", "Drill person-ending pairs with cards, starting with present tense."),
                ("节奏跟读", "Rhythm shadowing", "西语语速快、音节均匀，跟着节拍读比慢速拆读更自然。", "Shadow at natural speed; Spanish rhythm is syllable-timed."),
                ("生活场景短句", "Everyday phrases", "从问候、点餐、问路、道别四个场景入手，先能开口再补语法。", "Start with greetings, ordering, directions and goodbyes."),
            ]
        ),
        "culture": _culture(
            [
                ("聚餐与节奏", "Meals & lifestyle", "西班牙晚餐较晚、社交时间长；咖啡馆与 tapas 是社交中心。", "Late dinners and long social meals; cafés and tapas are social hubs."),
                ("节日与色彩", "Festivals & color", "圣周、番茄节、亡灵节展现热烈的节庆文化与高饱和色彩。", "Holy Week, La Tomatina and Día de los Muertos bring vivid color."),
                ("西语世界的差异", "Spain & Latin America", "西班牙与拉美在发音、词汇上有差异：coche/auto、ordenador/computadora。", "Spain and Latin America differ in sounds and words."),
            ]
        ),
    },
]


# 扩展内容：片假名/紧音/变音字母、发音规则、词汇表、更多短句与语法文化
from .content_ext import merge_into as _merge_content_ext  # noqa: E402

_merge_content_ext(LANGUAGES)


def get_catalog() -> dict[str, Any]:
    return {
        "ui_languages": UI_LANGUAGES,
        "goals": GOALS,
        "levels": LEVELS,
        "languages": LANGUAGES,
    }


# 常用默认语种（首次进入时按浏览器语言自动推荐）
DEFAULT_LEARNING_BY_UI: dict[str, str] = {
    "zh": "en",
    "en": "en",
    "ja": "ja",
    "ko": "ko",
    "fr": "fr",
    "de": "de",
    "es": "es",
}
