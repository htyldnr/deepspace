# -*- coding: utf-8 -*-
"""英语学习内容扩展：发音规则、核心词汇、短句、语法、文化与学习方法。"""

CODE = "en"

ALPHABET_EXTRA = []

PRONUNCIATION = [
    (
        "单元音与长短音",
        "Short vs long vowels",
        "ship /ʃɪp/ 与 sheep /ʃiːp/、bad /bæd/ 与 bed /bed/ 只差一个元音，长短和口型会区分词义。",
        "Minimal pairs like ship/sheep and bad/bed differ only in vowel length or quality.",
        [("ship / sheep", "", "船 / 羊"), ("bad / bed", "", "坏的 / 床")],
    ),
    (
        "th 的两种发音",
        "Two th sounds",
        "think /θɪŋk/ 舌尖轻触上齿、气流不经声带；this /ðɪs/ 要振动声带。",
        "θ in think is voiceless; ð in this is voiced.",
        [("think", "", "想"), ("this", "", "这个"), ("three", "", "三")],
    ),
    (
        "连读与弱读",
        "Linking & weak forms",
        "辅音结尾接元音开头常连读：take it easy；冠词、介词、助动词在句中常弱读，如 can、to、of。",
        "Link final consonants to initial vowels and weaken unstressed function words.",
        [("take it easy", "", "放轻松"), ("a cup of tea", "", "一杯茶")],
    ),
    (
        "重音与词义",
        "Word stress",
        "名词和动词常因重音位移区分：ˈpresent（礼物）与 preˈsent（呈现），ˈrecord 与 reˈcord。",
        "Stress shift can separate nouns from verbs: RE-cord vs re-CORD.",
        [("present", "", "礼物 / 呈现"), ("record", "", "记录 / 录制")],
    ),
    (
        "词尾 -ed 与 -s",
        "Ed and plural endings",
        "-ed 可读 /t/（worked）、/d/（played）、/ɪd/（wanted）；复数 -s 可读 /s/、/z/、/ɪz/。",
        "Past -ed sounds like /t/, /d/ or /ɪd/ depending on the final sound.",
        [("worked / played / wanted", "", "工作 / 玩 / 想要（过去式）")],
    ),
]

VOCAB = [
    ("基础与问候", "Basics & greetings", [
        ("hello", "/həˈləʊ/", "你好", "hello"),
        ("good morning", "", "早上好", "good morning"),
        ("good evening", "", "晚上好", "good evening"),
        ("goodbye", "", "再见", "goodbye"),
        ("thank you", "", "谢谢", "thank you"),
        ("excuse me", "", "打扰一下 / 对不起", "excuse me"),
        ("yes", "", "是", "yes"),
        ("no", "", "不", "no"),
        ("please", "", "请", "please"),
        ("nice to meet you", "", "很高兴认识你", "nice to meet you"),
        ("welcome", "", "欢迎", "welcome"),
        ("see you soon", "", "回头见", "see you soon"),
    ]),
    ("数字与时间", "Numbers & time", [
        ("one", "", "一", "one"),
        ("two", "", "二", "two"),
        ("three", "", "三", "three"),
        ("four", "", "四", "four"),
        ("five", "", "五", "five"),
        ("six", "", "六", "six"),
        ("seven", "", "七", "seven"),
        ("eight", "", "八", "eight"),
        ("nine", "", "九", "nine"),
        ("ten", "", "十", "ten"),
        ("now", "", "现在", "now"),
        ("today", "", "今天", "today"),
    ]),
    ("饮食与点单", "Food & ordering", [
        ("water", "", "水", "water"),
        ("tea", "", "茶", "tea"),
        ("coffee", "", "咖啡", "coffee"),
        ("bread", "", "面包", "bread"),
        ("rice", "", "米饭", "rice"),
        ("fish", "", "鱼", "fish"),
        ("meat", "", "肉", "meat"),
        ("vegetables", "", "蔬菜", "vegetables"),
        ("fruit", "", "水果", "fruit"),
        ("menu", "", "菜单", "menu"),
        ("delicious", "", "美味的", "delicious"),
        ("bill", "", "账单", "bill"),
    ]),
    ("出行与方向", "Travel & directions", [
        ("station", "", "车站", "station"),
        ("train", "", "火车", "train"),
        ("bus", "", "公交车", "bus"),
        ("taxi", "", "出租车", "taxi"),
        ("airport", "", "机场", "airport"),
        ("hotel", "", "酒店", "hotel"),
        ("right", "", "右边", "right"),
        ("left", "", "左边", "left"),
        ("straight ahead", "", "一直走", "straight ahead"),
        ("near", "", "近", "near"),
        ("far", "", "远", "far"),
        ("where", "", "哪里", "where"),
    ]),
    ("购物与应急", "Shopping & emergency", [
        ("how much", "", "多少钱", "how much"),
        ("this", "", "这个", "this"),
        ("that", "", "那个", "that"),
        ("money", "", "钱", "money"),
        ("card", "", "卡", "card"),
        ("shop", "", "商店", "shop"),
        ("expensive", "", "贵", "expensive"),
        ("cheap", "", "便宜", "cheap"),
        ("restroom", "", "洗手间", "restroom"),
        ("help", "", "帮助", "help"),
        ("hospital", "", "医院", "hospital"),
        ("pharmacy", "", "药店", "pharmacy"),
    ]),
]

PHRASES_EXTRA = [
    ("How are you?", "", "你好吗？", "How are you?", "日常问候。"),
    ("I'm fine, thank you.", "", "我很好，谢谢。", "I'm fine, thank you.", "回答近况。"),
    ("What is your name?", "", "你叫什么名字？", "What is your name?", "询问姓名。"),
    ("My name is ...", "", "我叫……", "My name is ...", "介绍自己。"),
    ("I'm from China.", "", "我来自中国。", "I'm from China.", "介绍来源。"),
    ("I speak a little English.", "", "我会说一点英语。", "I speak a little English.", "说明水平。"),
    ("Could you speak more slowly?", "", "您能说慢一点吗？", "Could you speak more slowly?", "礼貌请求。"),
    ("Could you repeat that?", "", "您能重复一遍吗？", "Could you repeat that?", "没听清时。"),
    ("How much is this?", "", "这个多少钱？", "How much is this?", "购物问价。"),
    ("The bill, please.", "", "请结账。", "The bill, please.", "餐厅结账。"),
    ("What do you recommend?", "", "您推荐什么？", "What do you recommend?", "点餐或购物。"),
    ("Where is the metro station?", "", "地铁站在哪里？", "Where is the metro station?", "问路。"),
    ("Where is the restroom?", "", "洗手间在哪里？", "Where is the restroom?", "求助。"),
    ("I would like a coffee, please.", "", "我想要一杯咖啡。", "I would like a coffee, please.", "礼貌点单。"),
    ("Could I have some water?", "", "可以给我点水吗？", "Could I have some water?", "请求。"),
    ("I'm sorry.", "", "很抱歉。", "I'm sorry.", "道歉。"),
    ("No problem.", "", "没问题。", "No problem.", "回应道歉或请求。"),
    ("Enjoy your meal!", "", "祝你好胃口！", "Enjoy your meal!", "饭前祝福。"),
    ("I have a reservation.", "", "我有预约。", "I have a reservation.", "到店登记。"),
    ("Happy birthday!", "", "生日快乐！", "Happy birthday!", "生日祝福。"),
]

GRAMMAR_EXTRA = [
    ("一般现在时与第三人称单数", "Present simple", "习惯和事实用一般现在时；he/she/it 动词加 -s/-es：She works in a hospital、He goes to school。", "Use present simple for habits and facts; add -s/-es with he/she/it."),
    ("现在进行时", "Present continuous", "be + 动词-ing 表正在发生：I am reading、They are playing football；与 always 连用可表抱怨。", "be + -ing describes actions happening now."),
    ("一般过去时", "Past simple", "规则动词加 -ed，不规则动词需记：went、saw、had、took；疑问和否定用 did + 原形：Did you go? I didn't go。", "Regular verbs add -ed; irregular verbs must be memorized; questions use did + base form."),
    ("现在完成时", "Present perfect", "have/has + 过去分词表经历或已完成：I have been to London、She has finished her homework。", "have/has + past participle expresses experience or completed actions."),
    ("比较级与最高级", "Comparatives & superlatives", "短形容词加 -er/-est，多音节用 more/most：bigger、more beautiful；good → better → best。", "Short adjectives take -er/-est; longer ones use more/most."),
    ("情态动词 can / could / should / must", "Modal verbs", "情态动词后接原形，第三人称不加 -s：She can swim、You should rest、You must wear a seatbelt。", "Modals are followed by the base form and don't take -s."),
    ("被动语态", "Passive voice", "be + 过去分词：The book was written in 1990；强调动作承受者时使用。", "be + past participle focuses on the receiver of the action."),
]

CULTURE_EXTRA = [
    ("英式与美式差异", "UK vs US", "拼写（colour/color）、词汇（lift/elevator、football/soccer）和发音都有差异，听力中要能适应两种。", "Spelling, vocabulary and pronunciation differ between British and American English."),
    ("礼貌与闲聊", "Politeness & small talk", "英语文化中天气、交通、周末计划是安全的闲聊话题；请求多用 Could you... / Would you mind...。", "Weather and weekend plans are safe small talk; polite requests use Could you...?"),
    ("影视、播客与阅读", "Media & reading", "美剧、英剧、播客和新闻是常见输入来源；配合影子跟读和复述能同步提升听说。", "Series, podcasts and news are common input sources; shadow and retell to build speaking."),
]

METHOD_EXTRA = [
    ("音标与跟读", "Sounds & shadowing", "先掌握 48 个音标和最小对立对，再用短音频做影子跟读，模仿重音与连读。", "Learn the phonemic chart and minimal pairs, then shadow short audio."),
    ("场景输出", "Scenario output", "按点餐、问路、自我介绍等场景反复练，结合 AI 对话获得即时纠错。", "Practice scenarios like ordering and directions with AI feedback."),
]
