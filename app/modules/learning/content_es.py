# -*- coding: utf-8 -*-
"""西班牙语学习内容扩展：字母组合、发音规则、核心词汇、短句、语法、文化与学习方法。"""

CODE = "es"

ALPHABET_EXTRA = [
    ("CH", "che", "chico 男孩"), ("LL", "elle", "llave 钥匙"), ("RR", "erre doble", "perro 狗"),
]

PRONUNCIATION = [
    (
        "五个元音",
        "Five pure vowels",
        "a e i o u 发音短而稳定，不弱化也不拖长；每个元音在任何位置都保持清晰。",
        "The five vowels stay short, clear and unchanged in every position.",
        [("casa", "ka-sa", "房子"), ("mesa", "me-sa", "桌子"), ("uva", "u-ba", "葡萄")],
    ),
    (
        "r 与 rr",
        "r vs rr",
        "词首或 rr 发颤音，单个 r 在词中轻弹：pero（但是）和 perro（狗）、caro（贵）和 carro（车）要区分。",
        "Initial r and rr are trilled; single r between vowels is a light tap. Pero/perro differ.",
        [("pero / perro", "pe-ro / pe-rro", "但是 / 狗"), ("caro / carro", "ka-ro / ka-rro", "贵的 / 车")],
    ),
    (
        "ñ",
        "ñ",
        "ñ 读 [ɲ]，像中文「尼」的鼻音加元音：niño、español、mañana。",
        "ñ is [ɲ], a palatal nasal as in niño, español, mañana.",
        [("niño", "ni-ño", "男孩"), ("español", "es-pa-ñol", "西班牙语"), ("mañana", "ma-ña-na", "明天 / 早上")],
    ),
    (
        "h 不发音与 b/v",
        "Silent h & b/v",
        "h 永远不发音（hola [o-la]）；b 与 v 发音相同（vaca 和 baca），不要试图按英语区分。",
        "h is always silent, and b and v sound the same.",
        [("hola", "o-la", "你好"), ("hablar", "a-blar", "说"), ("vaca / baca", "ba-ka", "母牛 / 车顶架")],
    ),
    (
        "c / z 与 s",
        "c, z and s",
        "西班牙北部 c（在 e/i 前）与 z 读 [θ]，拉丁美洲普遍读 [s]；ca/co/cu 读 [k]。",
        "In northern Spain c before e/i and z are [θ]; in Latin America they are [s].",
        [("cena", "se-na / the-na", "晚餐"), ("zapato", "sa-pa-to / tha-pa-to", "鞋"), ("casa", "ka-sa", "房子")],
    ),
    (
        "ll / y 与 j / g",
        "ll/y & j/g",
        "ll 常读 [ʝ]（llave），y 也类似（yo）；j 读送气音 [x]，g 在 e/i 前同 j（gente）。",
        "ll and y are similar [ʝ]; j and g before e/i sound like [x].",
        [("llave", "ya-be", "钥匙"), ("yo", "yo", "我"), ("jamón / gente", "ha-mon / hen-te", "火腿 / 人们")],
    ),
]

VOCAB = [
    ("基础与问候", "Basics & greetings", [
        ("hola", "", "你好", "hello"),
        ("buenos días", "", "早上好", "good morning"),
        ("buenas tardes", "", "下午好", "good afternoon"),
        ("buenas noches", "", "晚上好 / 晚安", "good evening / night"),
        ("adiós", "", "再见", "goodbye"),
        ("gracias", "", "谢谢", "thank you"),
        ("por favor", "", "请", "please"),
        ("perdón", "", "对不起 / 打扰", "sorry / excuse me"),
        ("sí", "", "是", "yes"),
        ("no", "", "不", "no"),
        ("mucho gusto", "", "很高兴认识你", "nice to meet you"),
        ("bienvenido", "", "欢迎", "welcome"),
    ]),
    ("数字与时间", "Numbers & time", [
        ("uno", "", "一", "one"),
        ("dos", "", "二", "two"),
        ("tres", "", "三", "three"),
        ("cuatro", "", "四", "four"),
        ("cinco", "", "五", "five"),
        ("seis", "", "六", "six"),
        ("siete", "", "七", "seven"),
        ("ocho", "", "八", "eight"),
        ("nueve", "", "九", "nine"),
        ("diez", "", "十", "ten"),
        ("ahora", "", "现在", "now"),
        ("hoy", "", "今天", "today"),
    ]),
    ("饮食与点单", "Food & ordering", [
        ("agua", "el agua", "水", "water"),
        ("té", "el té", "茶", "tea"),
        ("café", "el café", "咖啡", "coffee"),
        ("pan", "el pan", "面包", "bread"),
        ("arroz", "el arroz", "米饭", "rice"),
        ("pescado", "el pescado", "鱼", "fish"),
        ("carne", "la carne", "肉", "meat"),
        ("verduras", "las verduras", "蔬菜", "vegetables"),
        ("frutas", "las frutas", "水果", "fruit"),
        ("menú", "el menú", "菜单", "menu"),
        ("delicioso", "", "美味的", "delicious"),
        ("cuenta", "la cuenta", "账单", "bill"),
    ]),
    ("出行与方向", "Travel & directions", [
        ("estación", "la estación", "车站", "station"),
        ("tren", "el tren", "火车", "train"),
        ("autobús", "el autobús", "公交车", "bus"),
        ("taxi", "el taxi", "出租车", "taxi"),
        ("aeropuerto", "el aeropuerto", "机场", "airport"),
        ("hotel", "el hotel", "酒店", "hotel"),
        ("derecha", "la derecha", "右边", "right"),
        ("izquierda", "la izquierda", "左边", "left"),
        ("todo recto", "", "一直走", "straight ahead"),
        ("cerca", "", "近", "near"),
        ("lejos", "", "远", "far"),
        ("dónde", "", "哪里", "where"),
    ]),
    ("购物与应急", "Shopping & emergency", [
        ("cuánto", "", "多少", "how much"),
        ("esto", "", "这个", "this"),
        ("eso", "", "那个", "that"),
        ("dinero", "el dinero", "钱", "money"),
        ("tarjeta", "la tarjeta", "卡", "card"),
        ("tienda", "la tienda", "商店", "shop"),
        ("caro", "", "贵", "expensive"),
        ("barato", "", "便宜", "cheap"),
        ("baño", "el baño", "洗手间", "restroom"),
        ("ayuda", "la ayuda", "帮助", "help"),
        ("hospital", "el hospital", "医院", "hospital"),
        ("farmacia", "la farmacia", "药店", "pharmacy"),
    ]),
    ("常用动词与状态", "Verbs & states", [
        ("comer", "", "吃", "to eat"),
        ("beber", "", "喝", "to drink"),
        ("ir", "", "去", "to go"),
        ("venir", "", "来", "to come"),
        ("mirar", "", "看", "to look"),
        ("escuchar", "", "听", "to listen"),
        ("hablar", "", "说", "to speak"),
        ("leer", "", "读", "to read"),
        ("escribir", "", "写", "to write"),
        ("comprar", "", "买", "to buy"),
        ("gustar", "", "喜欢", "to like"),
        ("entender", "", "明白", "to understand"),
    ]),
]

PHRASES_EXTRA = [
    ("¿Cómo estás?", "", "你好吗？", "How are you? (informal)", "tú 形式的问候。"),
    ("¿Cómo está usted?", "", "您好吗？", "How are you? (formal)", "usted 形式更礼貌。"),
    ("Muy bien, gracias.", "", "很好，谢谢。", "Very well, thank you.", "回答近况。"),
    ("¿Cómo te llamas?", "", "你叫什么名字？", "What is your name?", "llamarse 自反动词。"),
    ("Me llamo...", "", "我叫……", "My name is...", "介绍自己。"),
    ("Soy de China.", "", "我来自中国。", "I am from China.", "ser + de 表示来源。"),
    ("Hablo un poco de español.", "", "我会说一点西班牙语。", "I speak a little Spanish.", "un poco 一点。"),
    ("¿Hablas inglés?", "", "你会说英语吗？", "Do you speak English?", "口语疑问用升调。"),
    ("¿Puedes hablar más despacio?", "", "你能说慢一点吗？", "Can you speak more slowly?", "poder + 不定式。"),
    ("¿Puedes repetir?", "", "你能重复一遍吗？", "Can you repeat that?", "请求重复。"),
    ("¿Cuánto cuesta esto?", "", "这个多少钱？", "How much does this cost?", "costar 花费。"),
    ("La cuenta, por favor.", "", "请结账。", "The bill, please.", "餐厅结账。"),
    ("¿Qué recomienda?", "", "您推荐什么？", "What do you recommend?", "推荐菜或商品。"),
    ("¿Dónde está la estación de metro?", "", "地铁站在哪里？", "Where is the metro station?", "estar 表位置。"),
    ("¿Dónde está el baño?", "", "洗手间在哪里？", "Where is the restroom?", "问路常用。"),
    ("Quisiera un café, por favor.", "", "我想要一杯咖啡。", "I would like a coffee, please.", "quisiera 更礼貌。"),
    ("¿Me puede dar agua?", "", "可以给我水吗？", "Can you give me water?", "poder + dar。"),
    ("Lo siento.", "", "很抱歉。", "I am sorry.", "道歉。"),
    ("No pasa nada.", "", "没关系。", "It's all right.", "回应道歉。"),
    ("¡Buen provecho!", "", "祝你好胃口！", "Enjoy your meal!", "饭前祝福。"),
    ("¡Bienvenido!", "", "欢迎！", "Welcome!", "迎接客人。"),
    ("¡Hasta pronto!", "", "回头见！", "See you soon!", "道别。"),
    ("Tengo una reserva.", "", "我有预约。", "I have a reservation.", "tener 有。"),
    ("¡Está delicioso!", "", "很好吃！", "It's delicious!", "赞美食物。"),
    ("¡Feliz cumpleaños!", "", "生日快乐！", "Happy birthday!", "生日祝福。"),
]

GRAMMAR_EXTRA = [
    ("名词阴阳性与冠词", "Gender & articles", "名词分阴阳：el libro（阳）、la mesa（阴）；复数 los/las，不定冠词 un/una/unos/unas；形容词要配合性数。", "Nouns are masculine or feminine; articles and adjectives agree in gender and number."),
    ("主语代词与 ser / estar", "ser vs estar", "ser 表身份、来源、本质：Soy estudiante、Es de China；estar 表位置和临时状态：Estoy cansado、Está en casa。", "Use ser for identity and origin, estar for location and temporary states."),
    ("现在时 -ar / -er / -ir", "Present tense", "hablar：hablo、hablas、habla、hablamos、habláis、hablan；comer：como、comes、come、comemos；vivir：vivo、vives、vive。", "Regular present endings depend on -ar, -er or -ir."),
    ("否定 no + 动词", "Negation", "否定词 no 放在变位动词前：No hablo inglés、No tengo dinero、No me gusta el café。", "Place no before the conjugated verb."),
    ("疑问词", "Question words", "qué 什么、cómo 怎样、dónde 哪里、cuándo 何时、quién 谁、cuánto 多少；疑问词带重音符号。", "Question words carry accents: qué, cómo, dónde, cuándo, quién, cuánto."),
    ("物主代词", "Possessives", "mi/tu/su/nuestro 放在名词前并与名词数一致：mi libro、tus libros、nuestra casa。", "Possessives precede nouns and agree in number: mi libro, tus libros."),
    ("最近将来 ir a + 不定式", "Near future", "ir 变位 + a + 动词原形：Voy a viajar、Vamos a comer；否定 No voy a salir。", "Use ir + a + infinitive for near future plans."),
]

CULTURE_EXTRA = [
    ("午休与社交节奏", "Sobremesa & meals", "西班牙和拉美午餐常伴长时间聊天（sobremesa），晚餐时间偏晚；约见要留出弹性。", "Lunch often includes long conversation (sobremesa) and dinners run late."),
    ("家庭、称谓与双姓", "Family & names", "西班牙语国家重视家庭，常用 abuelo/abuela 等亲属称呼；很多国家姓名包含父姓和母姓。", "Family is central; many Spanish-speaking countries use two surnames."),
    ("节庆与活力", "Festivals", "西红柿节 La Tomatina、亡灵节 Día de los Muertos、狂欢节和足球都是常见文化入口。", "La Tomatina, Día de los Muertos, carnival and football are lively cultural entry points."),
]

METHOD_EXTRA = [
    ("动词变位歌", "Verb chant", "用节奏朗读 yo/tú/él/nosotros 变位表，先形成肌肉记忆，再放进完整句子。", "Chant present-tense endings until they feel automatic, then use them in sentences."),
    ("影子跟读与口音适应", "Shadowing & accents", "同一段音频可对比西班牙和拉美口音；先跟读句子节奏，再练连读和颤音。", "Compare Spain and Latin American accents, shadow rhythm first, then trills and linking."),
]
