# -*- coding: utf-8 -*-
"""德语学习内容扩展：变音字母、发音规则、核心词汇、短句、语法、文化与学习方法。"""

CODE = "de"

ALPHABET_EXTRA = [
    ("Ä", "a Umlaut", "Äpfel 苹果"), ("Ö", "o Umlaut", "Öl 油"), ("Ü", "u Umlaut", "Übung 练习"),
    ("ß", "scharfes S", "Straße 街道"),
]

PRONUNCIATION = [
    (
        "元音长短",
        "Long vs short vowels",
        "元音后跟一个辅音常读长音（Tag [ta:k]），后跟两个辅音常读短音（Stadt [ʃtat]）；长短会区分词义。",
        "A vowel before one consonant is often long; before two consonants it is short.",
        [("Staat / Stadt", "shtaat / shtat", "国家 / 城市"), ("Beet / Bett", "beet / bet", "花坛 / 床")],
    ),
    (
        "ch 的两种发音",
        "Two sounds of ch",
        "在 i/e 后多读软音 [ç]（ich），在 a/o/u 后读硬音 [x]（Buch、auch）；sch 读 [ʃ]。",
        "ch is soft [ç] after i/e (ich) and hard [x] after a/o/u (Buch, auch); sch is [ʃ].",
        [("ich", "iç", "我"), ("Buch", "bu:x", "书"), ("Schule", "shu:le", "学校")],
    ),
    (
        "ä ö ü",
        "Umlauts",
        "ä 接近 [ɛ]，ö 是噘嘴的 [ø]，ü 是噘嘴的 [y]；发 ö/ü 时嘴唇保持圆形。",
        "ä sounds like [ɛ]; ö and ü need rounded lips like [ø] and [y].",
        [("Käse", "kä-ze", "奶酪"), ("schön", "shön", "漂亮"), ("über", "ü-ber", "超过 / 关于")],
    ),
    (
        "词尾清化",
        "Final devoicing",
        "词或音节末尾的 b/d/g 读成对应的清音 p/t/k：Tag [ta:k]、Hund [hunt]、lieb [li:p]。",
        "Final b/d/g devoice to p/t/k: Tag, Hund, lieb.",
        [("Tag", "ta:k", "天"), ("Hund", "hunt", "狗"), ("lieb", "li:p", "亲爱的")],
    ),
    (
        "ei / ie / eu / äu / au",
        "Vowel combinations",
        "ei 读 [aɪ]（mein），ie 读长 [i:]（Liebe），eu/äu 读 [ɔʏ]（Freund），au 读 [aʊ]（Haus）。",
        "ei [aɪ], ie [i:], eu/äu [ɔʏ], au [aʊ].",
        [("mein", "main", "我的"), ("Liebe", "li:be", "爱"), ("Haus", "haus", "房子")],
    ),
    (
        "辅音组合",
        "Consonant clusters",
        "sp/st 在词首读 [ʃp]/[ʃt]（Sport、Stadt），z 读 [ts]（Zeit），v 常读 [f]，w 读 [v]。",
        "Initial sp/st are [ʃp]/[ʃt]; z is [ts], v often [f], w is [v].",
        [("Sport", "shport", "运动"), ("Zeit", "tsait", "时间"), ("Wasser", "vasser", "水")],
    ),
]

VOCAB = [
    ("基础与问候", "Basics & greetings", [
        ("Hallo", "", "你好", "hello"),
        ("Guten Morgen", "", "早上好", "good morning"),
        ("Guten Tag", "", "你好（白天）", "good day"),
        ("Guten Abend", "", "晚上好", "good evening"),
        ("Tschüss", "", "再见（随意）", "bye"),
        ("Danke", "", "谢谢", "thank you"),
        ("Bitte", "", "请 / 不客气", "please / you're welcome"),
        ("Entschuldigung", "", "对不起 / 打扰一下", "excuse me / sorry"),
        ("Ja", "", "是", "yes"),
        ("Nein", "", "不", "no"),
        ("Willkommen", "", "欢迎", "welcome"),
        ("Freut mich", "", "很高兴认识你", "nice to meet you"),
    ]),
    ("数字与时间", "Numbers & time", [
        ("eins", "", "一", "one"),
        ("zwei", "", "二", "two"),
        ("drei", "", "三", "three"),
        ("vier", "", "四", "four"),
        ("fünf", "", "五", "five"),
        ("sechs", "", "六", "six"),
        ("sieben", "", "七", "seven"),
        ("acht", "", "八", "eight"),
        ("neun", "", "九", "nine"),
        ("zehn", "", "十", "ten"),
        ("jetzt", "", "现在", "now"),
        ("heute", "", "今天", "today"),
    ]),
    ("饮食与点单", "Food & ordering", [
        ("Wasser", "das", "水", "water"),
        ("Tee", "der", "茶", "tea"),
        ("Kaffee", "der", "咖啡", "coffee"),
        ("Brot", "das", "面包", "bread"),
        ("Reis", "der", "米饭", "rice"),
        ("Fisch", "der", "鱼", "fish"),
        ("Fleisch", "das", "肉", "meat"),
        ("Gemüse", "das", "蔬菜", "vegetables"),
        ("Obst", "das", "水果", "fruit"),
        ("Speisekarte", "die", "菜单", "menu"),
        ("lecker", "", "好吃的", "delicious"),
        ("Rechnung", "die", "账单", "bill"),
    ]),
    ("出行与方向", "Travel & directions", [
        ("Bahnhof", "der", "火车站", "train station"),
        ("Zug", "der", "火车", "train"),
        ("Bus", "der", "公交车", "bus"),
        ("Taxi", "das", "出租车", "taxi"),
        ("Flughafen", "der", "机场", "airport"),
        ("Hotel", "das", "酒店", "hotel"),
        ("rechts", "", "右边", "right"),
        ("links", "", "左边", "left"),
        ("geradeaus", "", "一直走", "straight ahead"),
        ("nah", "", "近", "near"),
        ("weit", "", "远", "far"),
        ("wo", "", "哪里", "where"),
    ]),
    ("购物与应急", "Shopping & emergency", [
        ("wie viel", "", "多少", "how much"),
        ("dies", "", "这个", "this"),
        ("das", "", "那个 / 这个", "that"),
        ("Geld", "das", "钱", "money"),
        ("Karte", "die", "卡 / 地图", "card / map"),
        ("Laden", "der", "商店", "shop"),
        ("teuer", "", "贵", "expensive"),
        ("billig", "", "便宜", "cheap"),
        ("Toilette", "die", "洗手间", "restroom"),
        ("Hilfe", "die", "帮助", "help"),
        ("Krankenhaus", "das", "医院", "hospital"),
        ("Apotheke", "die", "药店", "pharmacy"),
    ]),
    ("常用动词与状态", "Verbs & states", [
        ("essen", "", "吃", "to eat"),
        ("trinken", "", "喝", "to drink"),
        ("gehen", "", "去 / 走", "to go"),
        ("kommen", "", "来", "to come"),
        ("sehen", "", "看", "to see"),
        ("hören", "", "听", "to listen / hear"),
        ("sprechen", "", "说", "to speak"),
        ("lesen", "", "读", "to read"),
        ("schreiben", "", "写", "to write"),
        ("kaufen", "", "买", "to buy"),
        ("mögen", "", "喜欢", "to like"),
        ("verstehen", "", "明白", "to understand"),
    ]),
]

PHRASES_EXTRA = [
    ("Wie geht es Ihnen?", "", "您好吗？", "How are you? (formal)", "Ihnen 是 Sie 的第三格。"),
    ("Mir geht es gut, danke.", "", "我很好，谢谢。", "I'm fine, thank you.", "回答近况。"),
    ("Wie heißen Sie?", "", "您叫什么名字？", "What is your name?", "heißen 叫。"),
    ("Ich heiße ...", "", "我叫……", "My name is ...", "介绍自己。"),
    ("Ich komme aus China.", "", "我来自中国。", "I come from China.", "kommen aus 来自。"),
    ("Ich spreche ein wenig Deutsch.", "", "我会说一点德语。", "I speak a little German.", "ein wenig 一点。"),
    ("Sprechen Sie Englisch?", "", "您会说英语吗？", "Do you speak English?", "动词放句首构成疑问。"),
    ("Können Sie langsamer sprechen?", "", "您能说慢一点吗？", "Can you speak more slowly?", "情态动词 können。"),
    ("Können Sie das wiederholen?", "", "您能重复一遍吗？", "Can you repeat that?", "wiederholen 重复。"),
    ("Was kostet das?", "", "这个多少钱？", "How much does that cost?", "kosten 花费。"),
    ("Die Rechnung, bitte.", "", "请结账。", "The bill, please.", "餐厅结账。"),
    ("Was empfehlen Sie?", "", "您推荐什么？", "What do you recommend?", "empfehlen 推荐。"),
    ("Wo ist die U-Bahn-Station?", "", "地铁站在哪里？", "Where is the subway station?", "wo ist 问位置。"),
    ("Wo sind die Toiletten?", "", "洗手间在哪里？", "Where are the toilets?", "复数用 sind。"),
    ("Ich möchte einen Kaffee, bitte.", "", "我想要一杯咖啡。", "I would like a coffee, please.", "möchte 更礼貌。"),
    ("Kann ich Wasser haben?", "", "可以给我水吗？", "May I have water?", "kann ich... 请求。"),
    ("Es tut mir leid.", "", "很抱歉。", "I am sorry.", "正式道歉。"),
    ("Kein Problem.", "", "没问题。", "No problem.", "轻松回应。"),
    ("Guten Appetit!", "", "祝你好胃口！", "Enjoy your meal!", "饭前祝福。"),
    ("Willkommen!", "", "欢迎！", "Welcome!", "迎接客人。"),
    ("Bis bald!", "", "回头见！", "See you soon!", "道别。"),
    ("Ich habe eine Reservierung.", "", "我有预约。", "I have a reservation.", "haben 有。"),
    ("Das ist lecker!", "", "很好吃！", "That is delicious!", "赞美食物。"),
    ("Herzlichen Glückwunsch zum Geburtstag!", "", "生日快乐！", "Happy birthday!", "正式祝福。"),
]

GRAMMAR_EXTRA = [
    ("名词性别与冠词", "Gender & articles", "名词分阳/阴/中：der Tisch、die Frau、das Kind；复数冠词多为 die（die Bücher）。名词首字母大写。", "German nouns have three genders and capitalize nouns; plural article is usually die."),
    ("规则动词现在时变位", "Regular present tense", "ich lerne、du lernst、er/sie/es lernt、wir lernen、ihr lernt、sie/Sie lernen；sein 和 haben 需单独记。", "Regular verbs add -e/-st/-t/-en/-t/-en; memorize sein and haben separately."),
    ("格与定冠词", "Cases & articles", "主格 der、第四格 den、第三格 dem：Der Mann liest das Buch；in der Schule（第三格）。", "Nominative der, accusative den, dative dem; prepositions like in can take dative."),
    ("否定 nicht / kein", "Negation", "nicht 否定动作或形容词：Ich bin nicht müde；kein 否定带不定冠词或无限定的名词：Ich habe kein Geld。", "Use nicht for verbs/adjectives and kein for nouns without definite articles."),
    ("框型语序", "Sentence bracket", "第二位放变位动词，句末放第二动词或可分前缀：Ich gehe heute ins Kino；Ich möchte einen Kaffee trinken。", "The conjugated verb takes position two and the second verb or prefix goes at the end."),
    ("情态动词", "Modal verbs", "können、müssen、dürfen、wollen 后用动词原形放句末：Ich kann schwimmen；Du musst warten。", "Modal verbs send the infinitive to the end."),
    ("完成时 Perfekt", "Perfect tense", "haben/sein + 过去分词：Ich habe gegessen；Ich bin nach Berlin gefahren；口语中最常用。", "Use haben or sein plus past participle, common in spoken German."),
]

CULTURE_EXTRA = [
    ("守时与 Sie / du", "Punctuality & Sie/du", "德国人重视守时，约会迟到应提前告知；对陌生人、长辈和职场先用 Sie，关系亲近后才用 du。", "Punctuality matters; use Sie with strangers and elders until invited to use du."),
    ("面包与啤酒文化", "Bread & beer culture", "德国有数百种面包和 regional 啤酒；早餐 Brotzeit、下午咖啡蛋糕是常见生活节奏。", "Germany has hundreds of breads and regional beers; Brotzeit and afternoon coffee are traditions."),
    ("垃圾分类与周日休息", "Recycling & Sunday rest", "德国垃圾分类细致（纸张、包装、玻璃、生物垃圾等），周日商店普遍关门，要提前采购。", "Recycling is detailed and most shops close on Sundays, so plan ahead."),
]

METHOD_EXTRA = [
    ("按格记词块", "Learn case chunks", "把动词与介词搭配和格一起记：warten auf + 第四格、fahren mit + 第三格，比孤立背名词更有效。", "Learn verb-preposition-case chunks instead of isolated nouns."),
    ("听写与影子跟读", "Dictation & shadowing", "德语发音规则稳定，适合听写训练；短音频影子跟读能同步练重音和框型语序。", "German spelling is regular; dictation and shadowing build rhythm and word order."),
]
