/* Shared learning-language + course picker.
   One entry in the left sidebar opens a single dialog for both languages and
   their courses. There is deliberately no language switch in the top bar. */
(function () {
  if (window.DSLanguageSwitch) return;

  var LANG_META = {
    en: { label: 'English', native: 'English', glyph: 'EN', lang: 'en' },
    ja: { label: '日本語', native: '日本語', glyph: '日', lang: 'ja' },
    de: { label: 'Deutsch · 德语', native: 'Deutsch', glyph: 'DE', lang: 'de' },
    fr: { label: 'Français · 法语', native: 'Français', glyph: 'FR', lang: 'fr' },
    es: { label: 'Español · 西语', native: 'Español', glyph: 'ES', lang: 'es' },
    ko: { label: '한국어 · 韩语', native: '한국어', glyph: 'KO', lang: 'ko' }
  };
  var MODULE_LABEL = {
    word: '单词学习', grammar: '语法学习', reading: '阅读', ai: 'AI 助手', chat: 'AI 对话', calendar: '学习日历'
  };
  var JA_WORD_BOOKS = [
    { id: 'ja-starter', name: '日语入门 · 五十音与日常起步', desc: '五十音、发音规则和问候点餐开始，打牢假名与生活起步表达。', meta: '453 词' },
    { id: 'ja-foundation', name: '日语基础 · 生活表达', desc: '数字时间、出行购物和常用动词，能完成日常交流。', meta: '506 词' },
    { id: 'ja-practical', name: '日语进阶 · 实用沟通', desc: '综合运用购物应急、动词状态与进阶语法，练习实用会话。', meta: '4183 词' },
    { id: 'ja-all', name: '日语综合 · 全部内容', desc: '包含该语种全部字母、发音、单词、短句、语法与阅读内容。', meta: '5142 词' },
    { id: 'ja-n5-core', name: 'JLPT N5 · 核心词汇', desc: 'JLPT N5 核心词汇 429 词，适合入门阶段按考级词表复习。', meta: '429 词' },
    { id: 'ja-n4-core', name: 'JLPT N4 · 核心词汇', desc: 'JLPT N4 核心词汇 482 词，覆盖基础动词、形容词与常用表达。', meta: '482 词' },
    { id: 'ja-n3-core', name: 'JLPT N3 · 核心词汇', desc: 'JLPT N3 核心词汇 1,255 词，衔接日常交流与中级阅读。', meta: '1255 词' },
    { id: 'ja-n2-core', name: 'JLPT N2 · 核心词汇', desc: 'JLPT N2 核心词汇 1,153 词，面向进阶阅读与表达。', meta: '1153 词' },
    { id: 'ja-n1-core', name: 'JLPT N1 · 核心词汇', desc: 'JLPT N1 核心词汇 1,751 词，适合高级阶段集中复习。', meta: '1751 词' }
  ];
  var JA_GRAMMAR_BOOKS = [
    { id: 'ja-starter', name: '日语入门 · 五十音与日常起步', desc: '从五十音、发音规则和问候点餐开始，打牢假名与生活起步表达。', meta: '12 课' },
    { id: 'ja-foundation', name: '日语基础 · 生活表达', desc: '学习数字时间、出行购物和常用动词，能完成日常交流。', meta: '12 课' },
    { id: 'ja-practical', name: '日语进阶 · 实用沟通', desc: '综合运用购物应急、动词状态与进阶语法，练习实用会话。', meta: '12 课' },
    { id: 'ja-all', name: '日语综合 · 全部内容', desc: '包含该语种全部语法与阅读内容，按目录顺序学习。', meta: '36 课' },
    { id: 'ja-grammar-n5', name: 'JLPT N5 · 考点梳理', desc: '按 N5 常见考点顺序梳理入门 12 个语法点，适合考前快速回顾。', meta: '12 课' },
    { id: 'ja-grammar-n4', name: 'JLPT N4 · 考点梳理', desc: '按 N4 常见考点顺序梳理基础 12 个语法点，侧重句型接续与活用。', meta: '12 课' },
    { id: 'ja-grammar-reading', name: '进阶阅读 · 语法梳理', desc: '按阅读常见接续、推测与语态顺序整理进阶 12 个语法点。', meta: '12 课' }
  ];
  var JA_READING_BOOKS = [
    { id: 'ja-starter', name: '日语入门 · 五十音与日常起步', desc: '从生活起步短文开始，配合入门语法做逐句精读。', meta: '6 篇' },
    { id: 'ja-foundation', name: '日语基础 · 生活表达', desc: '数字时间、出行购物等生活场景短文与理解题。', meta: '6 篇' },
    { id: 'ja-practical', name: '日语进阶 · 实用沟通', desc: '进阶短文、语境理解与表达积累。', meta: '6 篇' },
    { id: 'ja-all', name: '日语综合 · 全部内容', desc: '包含当前日语词库的全部阅读内容。', meta: '全部' }
  ];
  var DE_WORD_BOOKS = [
    { id: 'de-a1', kind: 'book', name: '德语入门 · 生活起步', desc: '主教材：入门阶段高频词（453 词），覆盖居家、学习、人际与日常表达；项目课程层级，不冒称官方考级等级。', meta: '453 词' },
    { id: 'de-alltag', kind: 'book', name: '德语基础 · 日常表达', desc: '主教材：基础阶段高频词（506 词），练习办事、感受、时间与连接表达；项目课程层级，不冒称官方考级等级。', meta: '506 词' },
    { id: 'de-b1', kind: 'book', name: '德语进阶 · 实用表达', desc: '主教材：进阶阶段高频词（4183 词），衔接日常交流与进阶阅读；项目课程层级，不冒称官方考级等级。', meta: '4183 词' }
  ];
  var DE_GRAMMAR_BOOKS = [
    { id: 'de-a1', name: '德语入门 · 生活起步语法', desc: '12 个入门基础语法点：冠词、代词、现在时、格与简单问句。', meta: '12 课' },
    { id: 'de-alltag', name: '德语基础 · 日常表达语法', desc: '12 个基础语法点：可分动词、完成时、形容词词尾、比较级、从句语序。', meta: '12 课' },
    { id: 'de-b1', name: '德语进阶 · 实用表达语法', desc: '12 个进阶语法点：被动、虚拟式、关系从句、带 zu 不定式与篇章连接。', meta: '12 课' }
  ];
  var DE_READING_BOOKS = [
    { id: 'de-a1', name: '德语入门 · 生活起步阅读', desc: '6 篇入门原创短文：日常、城市、周末、家庭、咖啡馆、车站。', meta: '6 篇' },
    { id: 'de-alltag', name: '德语基础 · 日常表达阅读', desc: '6 篇基础原创短文：搬家、海边旅行、写信、朋友做饭、博物馆、实习。', meta: '6 篇' },
    { id: 'de-b1', name: '德语进阶 · 实用表达阅读', desc: '6 篇进阶原创短文：志愿服务、数字媒体、求职面试、社区环保、包豪斯、大城市生活。', meta: '6 篇' }
  ];
  /* Extensions are not textbooks. They stay out of the main book list and are
     offered in the picker's separate 拓展 section without deleting content. */
  var EXTENSION_PACKS = {
    ja: {
      word: [
        { id: 'ja-theme-basic', kind: 'extension', name: '生活会话 · 问候与数字', desc: '从问候、自我介绍到时间数字，24 个最常用的生活会话词。', meta: '24 词' },
        { id: 'ja-theme-life', kind: 'extension', name: '生活场景 · 饮食出行购物', desc: '围绕点餐、出行和购物场景，48 个高频实用词。', meta: '48 词' }
      ],
      grammar: [
        { id: 'ja-grammar-talk', kind: 'extension', name: '生活会话 · 表达精选', desc: '从见面、请求到描述与出行，按日常会话场景串联 12 个核心表达。', meta: '12 课' }
      ]
    },
    de: {
      word: [
        { id: 'de-g1', kind: 'extension', name: '德语高频词汇 · 第1组', desc: '按 @langle/de 频率顺序整理的高频词汇复习组（第 1 组，429 词），仅供自选拓展复习，不代表考级等级。', meta: '429 词' },
        { id: 'de-g2', kind: 'extension', name: '德语高频词汇 · 第2组', desc: '按 @langle/de 频率顺序整理的高频词汇复习组（第 2 组，482 词），仅供自选拓展复习，不代表考级等级。', meta: '482 词' },
        { id: 'de-g3', kind: 'extension', name: '德语高频词汇 · 第3组', desc: '按 @langle/de 频率顺序整理的高频词汇复习组（第 3 组，1255 词），仅供自选拓展复习，不代表考级等级。', meta: '1255 词' },
        { id: 'de-g4', kind: 'extension', name: '德语高频词汇 · 第4组', desc: '按 @langle/de 频率顺序整理的高频词汇复习组（第 4 组，1153 词），仅供自选拓展复习，不代表考级等级。', meta: '1153 词' },
        { id: 'de-g5', kind: 'extension', name: '德语高频词汇 · 第5组', desc: '按 @langle/de 频率顺序整理的高频词汇复习组（第 5 组，1775 词），仅供自选拓展复习，不代表考级等级。', meta: '1775 词' },
        { id: 'de-aufbau', kind: 'extension', name: '德语 · 旧版辨析补充 17 词', desc: '旧版 R2 辨析补充 17 词，仅作可选拓展保留（非教材、非原书）。', meta: '17 词' },
        { id: 'de-all', kind: 'extension', name: '德语综合词库 · 5142 词', desc: '全阶段合集（拓展，非教材）：三本主教材去重合并的完整 5142 词词库，供自选复习。', meta: '5142 词' }
      ]
    },
    fr: {
      word: [
        { id: 'fr-all', kind: 'extension', name: '法语综合 · 全部内容', desc: '三册合集：包含该语种全部核心词汇、短句、语法与阅读内容。', meta: '1872 词' }
      ],
      grammar: [
        { id: 'fr-all', kind: 'extension', name: '法语综合 · 全部内容', desc: '三册合集：包含该语种全部语法与阅读内容。', meta: '30 课' }
      ],
      reading: [
        { id: 'fr-all', kind: 'extension', name: '法语综合 · 全部内容', desc: '三册合集：包含该语种全部阅读内容。', meta: '9 篇' }
      ]
    },
    es: {
      word: [
        { id: 'es-advanced', kind: 'extension', name: '西语拓展 · 高频词汇（一）', desc: '按词频筛选的 1300 词拓展复习组（仅单词，不含语法/阅读），自选高频复习，不对应官方考级等级或考纲词表。', meta: '1300 词' },
        { id: 'es-master', kind: 'extension', name: '西语拓展 · 高频词汇（二）', desc: '按词频筛选的 1900 词拓展复习组（仅单词，不含语法/阅读），自选高频复习，不对应官方考级等级或考纲词表。', meta: '1900 词' },
        { id: 'es-all', kind: 'extension', name: '西语综合 · 全部内容', desc: '三册主教材与两册高频拓展词组的合集：全部 6000 词、68 个短句、30 课语法、9 篇阅读；不冒称官方考级等级。', meta: '6000 词 · 30 课' }
      ],
      grammar: [
        { id: 'es-all', kind: 'extension', name: '西语综合 · 全部内容', desc: '三册合集：包含该语种全部语法与阅读内容。', meta: '30 课' }
      ],
      reading: [
        { id: 'es-all', kind: 'extension', name: '西语综合 · 全部内容', desc: '三册合集：包含该语种全部阅读内容。', meta: '9 篇' }
      ]
    },
    ko: {
      word: [
        { id: 'ko-all', kind: 'extension', name: '韩语综合 · 全部内容', desc: '全阶段合集（仅词汇复习用）：包含三册全部 9798 词；语法与阅读请在语法/阅读模块的“韩语综合”中学习。', meta: '9798 词' },
        { id: 'ko-nouns', kind: 'extension', name: '韩语核心 · 名词专项', desc: '词汇专项（仅单词，不含语法/阅读）：按 Krdict 主词性筛选的名词，覆盖人物、事物与抽象概念。规则筛选，非官方考级词表。', meta: '6956 词' },
        { id: 'ko-verbs', kind: 'extension', name: '韩语核心 · 动词专项', desc: '词汇专项（仅单词，不含语法/阅读）：按 Krdict 主词性筛选的动词，可配合词典活用、发音、例句与近义词集中复习。规则筛选，非官方考级词表。', meta: '1354 词' },
        { id: 'ko-adjectives', kind: 'extension', name: '韩语核心 · 形容词专项', desc: '词汇专项（仅单词，不含语法/阅读）：按 Krdict 主词性筛选的形容词，集中复习性质、状态与描写表达。规则筛选，非官方考级词表。', meta: '732 词' },
        { id: 'ko-adverbs', kind: 'extension', name: '韩语核心 · 副词专项', desc: '词汇专项（仅单词，不含语法/阅读）：按 Krdict 主词性筛选的副词，集中复习程度、时间、频率与方式修饰语。规则筛选，非官方考级词表。', meta: '565 词' },
        { id: 'ko-function', kind: 'extension', name: '韩语核心 · 功能词与感叹', desc: '词汇专项（仅单词，不含语法/阅读）：按 Krdict 主词性筛选的数词、代词、冠形词与感叹词，覆盖数量、指代、修饰与会话语气。规则筛选，非官方考级词表。', meta: '162 词' }
      ],
      grammar: [
        { id: 'ko-all', kind: 'extension', name: '韩语综合 · 全部内容', desc: '全阶段语法合集（41 课）：入门 12 课、基础 15 课、进阶 14 课依次排列；只表示合集范围，不代表单课难度可直接跨级。', meta: '41 课' }
      ],
      reading: [
        { id: 'ko-all', kind: 'extension', name: '韩语综合 · 全部内容', desc: '全阶段阅读合集（18 篇）：入门篇 6 篇、基础篇 6 篇、进阶篇 6 篇；按原篇目阶段标注，不是官方考级教材。', meta: '18 篇' }
      ]
    }
  };
  /* French catalog mirrors the four entries in web/framework/languages/fr*.js
     (sourced from the v0.2.5 French course pack). fr-all is the union of the
     three graded books, so it lives in EXTENSION_PACKS instead of textbooks.
     Counts are derived from that payload build, not hand-entered progress. */
  var FR_BOOK_META = [
    { id: 'fr-starter', name: '法语入门 · 字母与日常起步', desc: '从字母、变音符号、联诵和问候点餐开始，建立法语语音感。', words: '624 词', grammar: '18 课', readings: '4 篇' },
    { id: 'fr-foundation', name: '法语基础 · 生活表达', desc: '在入门基础上学习数字时间、出行购物、常用动词与核心语法，完成日常交流。', words: '624 词', grammar: '6 课', readings: '2 篇' },
    { id: 'fr-practical', name: '法语进阶 · 实用沟通', desc: '综合运用进阶词汇、实用沟通、进阶语法与完整阅读，提升真实场景表达能力。', words: '624 词', grammar: '6 课', readings: '3 篇' },
    { id: 'fr-all', name: '法语综合 · 全部内容', desc: '包含该语种全部核心词汇、短句、语法与阅读内容。', words: '1872 词', grammar: '30 课', readings: '9 篇' }
  ];
  var FR_TEXTBOOKS = FR_BOOK_META.filter(function (b) { return b.id !== 'fr-all'; });
  var FR_WORD_BOOKS = FR_TEXTBOOKS.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.words }; });
  var FR_GRAMMAR_BOOKS = FR_TEXTBOOKS.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.grammar }; });
  var FR_READING_BOOKS = FR_TEXTBOOKS.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.readings }; });
  /* Spanish / Korean catalogs mirror the registered course packs
     (framework/languages/es.js, ko.js). es-all / ko-all are the union of the
     graded books, so they live in EXTENSION_PACKS instead of textbooks. */
  var ES_BOOK_META = [
    { id: 'es-starter', name: '西语入门 · 字母与日常起步', desc: '项目入门课程（入门 · 高频核心词）：从字母、ñ 与重音、问候点餐开始，650 词按词频精选编排，不冒称官方考级等级。', words: '650 词', grammar: '18 课', readings: '4 篇' },
    { id: 'es-foundation', name: '西语基础 · 生活表达', desc: '项目基础课程（基础 · 生活高频词）：数字时间、出行购物、常用动词与核心语法，750 词按词频精选编排，不冒称官方考级等级。', words: '750 词', grammar: '6 课', readings: '2 篇' },
    { id: 'es-practical', name: '西语进阶 · 实用沟通', desc: '项目进阶课程（进阶 · 实用高频词）：进阶词汇、实用沟通、语法与完整阅读，1400 词按词频精选编排，不冒称官方考级等级。', words: '1400 词', grammar: '6 课', readings: '3 篇' }
  ];
  var ES_WORD_BOOKS = ES_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.words }; });
  var ES_GRAMMAR_BOOKS = ES_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.grammar }; });
  var ES_READING_BOOKS = ES_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.readings }; });
  var KO_BOOK_META = [
    { id: 'ko-starter', stage: '入门', name: '韩语入门 · 谚文与日常起步', desc: '入门教材（项目课程阶段）：从辅音元音、收音连音和问候点餐开始，先学会拼读；按 Krdict 初级词汇编排 1689 词，配 12 条基础语法（助词、敬语现在/过去时、存在与连接）与 6 篇入门短阅读；不冒称官方考级等级。', words: '1689 词', grammar: '12 课', readings: '6 篇' },
    { id: 'ko-foundation', stage: '基础', name: '韩语基础 · 生活表达', desc: '基础教材（项目课程阶段）：先复习并深化入门语法，再学定语形、原因、条件、愿望、尝试、名词化、目的、变化、可能与义务等基础语法；按 Krdict 中级词汇编排 3570 词，配 15 条语法与 6 篇基础阅读；不冒称官方考级等级。', words: '3570 词', grammar: '15 课', readings: '6 篇' },
    { id: 'ko-practical', stage: '进阶', name: '韩语进阶 · 实用沟通', desc: '进阶教材（项目课程阶段）：学习将来时、否定、推测与委婉、间接疑问、使役与指示、经历、背景转折、让步、递进与状态保持等进阶语法；按 Krdict 高级词汇编排 4539 词，配 14 条语法与 6 篇进阶阅读；不冒称官方考级等级。', words: '4539 词', grammar: '14 课', readings: '6 篇' }
  ];
  var KO_WORD_BOOKS = KO_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.stage + ' · ' + b.words }; });
  var KO_GRAMMAR_BOOKS = KO_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.grammar }; });
  var KO_READING_BOOKS = KO_BOOK_META.map(function (b) { return { id: b.id, kind: 'book', name: b.name, desc: b.desc, meta: b.readings }; });
  var EN_WORD_FALLBACK = [
    { id: 'cet4', name: 'CET-4', desc: '大学英语四级词库', meta: '词书' },
    { id: 'cet6', name: 'CET-6', desc: '大学英语六级词库', meta: '词书' },
    { id: 'kaoyan', name: '考研', desc: '考研英语（一/二）大纲词', meta: '词书' },
    { id: 'gaokao', name: '高考 3500', desc: '高考英语大纲词汇', meta: '词书' },
    { id: 'ielts', name: 'IELTS', desc: '雅思核心词汇', meta: '词书' },
    { id: 'toefl', name: 'TOEFL', desc: '托福核心词汇', meta: '词书' },
    { id: 'gre', name: 'GRE', desc: 'GRE 核心词汇', meta: '词书' },
    { id: 'zhongkao', name: '中考核心', desc: '中考英语核心词汇', meta: '词书' }
  ];
  var EN_GRAMMAR_FALLBACK = [
    { id: 'stage-a1', name: 'CEFR A1 · 基础语法', desc: '基础句型、名词代词、形容词副词、介词连词，每讲配讲解与练习。', meta: '20 课' },
    { id: 'textbook-pep7a', name: '人教版 · 七年级上', desc: '人教版七年级上册语法点精选，按 Unit 1–5 组织。', meta: '10 课' },
    { id: 'textbook-nce1', name: '新概念英语 · 1', desc: '新概念英语第一册 A1 语法点精选，按 Lesson 1–50 分组。', meta: '10 课' }
  ];
  var SINGLE = {
    reading: {
      en: { id: '', name: 'AI 英语阅读', desc: 'AI 生成英语短文、逐句朗读、双语对照与讲解。', meta: 'AI 阅读' }
    },
    ai: {
      en: { id: '', name: 'AI 英语助手', desc: '英语对话、情景角色扮演与阅读练习。', meta: 'AI 助手' },
      ja: { id: '', name: 'AI 日语助手', desc: '日语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      de: { id: '', name: 'AI 德语助手', desc: '德语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      fr: { id: '', name: 'AI 法语助手', desc: '法语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      es: { id: '', name: 'AI 西班牙语助手', desc: '西班牙语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      ko: { id: '', name: 'AI 韩语助手', desc: '韩语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' }
    },
    chat: {
      en: { id: '', name: 'AI 英语对话', desc: '英语自由对话、情景练习与阅读。', meta: 'AI 对话' },
      ja: { id: '', name: 'AI 日语助手', desc: '日语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      de: { id: '', name: 'AI 德语助手', desc: '德语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      fr: { id: '', name: 'AI 法语助手', desc: '法语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      es: { id: '', name: 'AI 西班牙语助手', desc: '西班牙语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' },
      ko: { id: '', name: 'AI 韩语助手', desc: '韩语对话、情景练习、对话工坊与阅读讲解。', meta: 'AI 助手' }
    },
    calendar: {}
  };
  var CALENDAR_LINK = { href: '/static/study-calendar.html' };
  var CALENDAR_LINKS = { en: CALENDAR_LINK, ja: CALENDAR_LINK, de: CALENDAR_LINK, fr: CALENDAR_LINK, es: CALENDAR_LINK, ko: CALENDAR_LINK };

  /* Canonical /static/ targets are used on purpose: the desktop server also
     serves English pages from root paths, where a relative Japanese href
     would resolve outside /static. */
  var WORD_LINKS = { en: { href: '/static/word-module.html' }, ja: { href: '/static/ja-word.html' }, de: { href: '/static/de-word.html' }, fr: { href: '/static/fr-word.html' }, es: { href: '/static/es-word.html' }, ko: { href: '/static/ko-word.html' } };
  var GRAMMAR_LINKS = { en: { href: '/static/grammar-module.html' }, ja: { href: '/static/ja-grammar.html' }, de: { href: '/static/de-grammar.html' }, fr: { href: '/static/fr-grammar.html' }, es: { href: '/static/es-grammar.html' }, ko: { href: '/static/ko-grammar.html' } };
  var READING_LINKS = { en: { href: '/static/ai-module.html?view=read' }, ja: { href: '/static/ja-reading.html' }, de: { href: '/static/de-reading.html' }, fr: { href: '/static/fr-reading.html' }, es: { href: '/static/es-reading.html' }, ko: { href: '/static/ko-reading.html' } };
  /* One shared AI runtime (framework/ai/ai-app.js), six dedicated shells.
     Every language resolves to a page that declares exactly that language;
     the saved profile never converts one shell into another language. */
  var AI_LINKS = {
    en: { href: '/static/ai-module.html' },
    ja: { href: '/static/ja-ai.html' },
    de: { href: '/static/de-ai.html' },
    fr: { href: '/static/fr-ai.html' },
    es: { href: '/static/es-ai.html' },
    ko: { href: '/static/ko-ai.html' }
  };
  var ROUTES = {
    'ja-word.html': { module: 'word', current: 'ja', languages: WORD_LINKS },
    'word-module.html': { module: 'word', current: 'en', languages: WORD_LINKS },
    'de-word.html': { module: 'word', current: 'de', languages: WORD_LINKS },
    'fr-word.html': { module: 'word', current: 'fr', languages: WORD_LINKS },
    'es-word.html': { module: 'word', current: 'es', languages: WORD_LINKS },
    'ko-word.html': { module: 'word', current: 'ko', languages: WORD_LINKS },
    'ja-grammar.html': { module: 'grammar', current: 'ja', languages: GRAMMAR_LINKS },
    'grammar-module.html': { module: 'grammar', current: 'en', languages: GRAMMAR_LINKS },
    'de-grammar.html': { module: 'grammar', current: 'de', languages: GRAMMAR_LINKS },
    'fr-grammar.html': { module: 'grammar', current: 'fr', languages: GRAMMAR_LINKS },
    'es-grammar.html': { module: 'grammar', current: 'es', languages: GRAMMAR_LINKS },
    'ko-grammar.html': { module: 'grammar', current: 'ko', languages: GRAMMAR_LINKS },
    'ja-reading.html': { module: 'reading', current: 'ja', languages: READING_LINKS },
    'de-reading.html': { module: 'reading', current: 'de', languages: READING_LINKS },
    'fr-reading.html': { module: 'reading', current: 'fr', languages: READING_LINKS },
    'es-reading.html': { module: 'reading', current: 'es', languages: READING_LINKS },
    'ko-reading.html': { module: 'reading', current: 'ko', languages: READING_LINKS },
    'ai-module.html': { module: 'ai', current: 'en', languages: AI_LINKS },
    'ja-ai.html': { module: 'ai', current: 'ja', languages: AI_LINKS },
    'ai-chat.html': { module: 'ai', current: 'en', languages: AI_LINKS },
    'de-ai.html': { module: 'ai', current: 'de', languages: AI_LINKS },
    'fr-ai.html': { module: 'ai', current: 'fr', languages: AI_LINKS },
    'es-ai.html': { module: 'ai', current: 'es', languages: AI_LINKS },
    'ko-ai.html': { module: 'ai', current: 'ko', languages: AI_LINKS },
    'study-calendar.html': { module: 'calendar', current: 'en', dynamicLang: true, languages: CALENDAR_LINKS }
  };

  var liveCatalog = {};
  var loadingCatalog = {};
  var modal = null;
  var draft = null;
  var lastFocus = null;
  var saving = false;
  var BOOK_MEMORY_KEY = 'ds-picker-last-books-v1';

  function readBookMemory() {
    try { return JSON.parse(localStorage.getItem(BOOK_MEMORY_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function rememberedBook(route, lang) {
    var C = window.DSLearningCourse;
    if (C) { var c = C.get(lang); return c ? c.id : ''; }
    var id = readBookMemory()[route.module + ':' + lang];
    if (!id) return '';
    return selectableItems(route, lang).some(function (b) { return b.id === id; }) ? id : '';
  }
  function rememberBook(route, lang, bookId) {
    if (!bookId) return;
    /* Unified courses are committed on confirm (applyPicker), never by merely
       arrowing through the list or hovering a language tab. */
    if (window.DSLearningCourse) return;
    try {
      var map = readBookMemory();
      map[route.module + ':' + lang] = bookId;
      localStorage.setItem(BOOK_MEMORY_KEY, JSON.stringify(map));
    } catch (e) { /* storage may be disabled */ }
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function fileName() {
    var p = location.pathname || '';
    var last = p.substring(p.lastIndexOf('/') + 1);
    return (last || 'word-module.html').toLowerCase();
  }
  function currentRoute() {
    var route = ROUTES[fileName()] || ROUTES['word-module.html'];
    if (fileName() === 'ai-module.html') {
      try {
        if (new URLSearchParams(location.search || '').get('view') === 'read') {
          route = { module: 'reading', current: 'en', languages: READING_LINKS };
        }
      } catch (e) { /* keep the AI route */ }
    }
    if (route && route.dynamicLang) {
      var declared = '';
      if (route.module === 'calendar') {
        try { declared = new URLSearchParams(location.search || '').get('lang') || ''; } catch (e) { declared = ''; }
        declared = String(declared).toLowerCase();
      } else {
        declared = window.DSAI_PAGE && window.DSAI_PAGE.lang;
      }
      if (declared && LANG_META[declared] && route.languages[declared] && declared !== route.current) {
        var copy = {};
        for (var k in route) if (Object.prototype.hasOwnProperty.call(route, k)) copy[k] = route[k];
        copy.current = declared;
        return copy;
      }
    }
    return route;
  }
  function singleBooks(module, lang) {
    var book = SINGLE[module] && SINGLE[module][lang];
    return book ? [book] : [];
  }
  function defaultBooks(module, lang) {
    var C = window.DSLearningCourse;
    if (C) {
      /* One learner-facing catalog for every module. Each entry is a whole
         course (with subject textbooks attached), not a module-local book. */
      return C.list(lang).map(function (c) {
        return { id: c.id, name: c.name, desc: c.desc, meta: c.stage, kind: 'course', course: c };
      });
    }
    var list = [];
    if (module === 'word') list = lang === 'ja' ? JA_WORD_BOOKS : lang === 'de' ? DE_WORD_BOOKS : lang === 'fr' ? FR_WORD_BOOKS : lang === 'es' ? ES_WORD_BOOKS : lang === 'ko' ? KO_WORD_BOOKS : EN_WORD_FALLBACK;
    else if (module === 'grammar') list = lang === 'ja' ? JA_GRAMMAR_BOOKS : lang === 'de' ? DE_GRAMMAR_BOOKS : lang === 'fr' ? FR_GRAMMAR_BOOKS : lang === 'es' ? ES_GRAMMAR_BOOKS : lang === 'ko' ? KO_GRAMMAR_BOOKS : EN_GRAMMAR_FALLBACK;
    else if (module === 'reading' && lang === 'ja') list = JA_READING_BOOKS;
    else if (module === 'reading' && lang === 'de') list = DE_READING_BOOKS;
    else if (module === 'reading' && lang === 'fr') list = FR_READING_BOOKS;
    else if (module === 'reading' && lang === 'es') list = ES_READING_BOOKS;
    else if (module === 'reading' && lang === 'ko') list = KO_READING_BOOKS;
    else list = singleBooks(module, lang);
    return list.map(function (b) {
      if (b.kind === 'book') return b;
      var copy = {};
      for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) copy[k] = b[k];
      copy.kind = 'book';
      return copy;
    });
  }
  function extensionPacks(module, lang) {
    if (window.DSLearningCourse) return [];
    var packs = EXTENSION_PACKS[lang] && EXTENSION_PACKS[lang][module];
    return Array.isArray(packs) ? packs : [];
  }
  function selectableItems(route, lang) {
    return booksFor(route, lang).concat(extensionPacks(route.module, lang));
  }
  function supportsReadingExtension(lang) {
    if (window.DSLearningCourse && lang === 'en') return false;
    return !!(ROUTES[lang + '-reading.html'] && defaultBooks('reading', lang).some(function (b) { return !!b.id; }));
  }
  function booksFor(route, lang) {
    if (window.DSLearningCourse) return defaultBooks(route.module, lang);
    var key = route.module + ':' + lang;
    if (liveCatalog[key] && liveCatalog[key].length) return liveCatalog[key];
    return defaultBooks(route.module, lang);
  }
  function availableLangs(route) {
    return Object.keys(LANG_META).filter(function (code) {
      return !!(route && route.languages && route.languages[code]);
    });
  }
  function fetchEnglishBooks(module) {
    if (module !== 'word' && module !== 'grammar') return Promise.resolve(null);
    var key = module + ':en';
    if (liveCatalog[key]) return Promise.resolve(liveCatalog[key]);
    if (loadingCatalog[key]) return loadingCatalog[key];
    var endpoint = module === 'word' ? '/api/word-module/bootstrap' : '/api/grammar-module/bootstrap';
    loadingCatalog[key] = fetch(endpoint, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var list = (data && Array.isArray(data.books)) ? data.books : [];
        if (module === 'grammar') list = list.filter(function (b) { return b && b.kind !== 'phonetic'; });
        if (!list.length) return null;
        var mapped = list.map(function (b) {
          return {
            id: String(b.id || ''),
            name: String(b.name || b.title || b.id || ''),
            desc: String(b.desc || b.description || b.cat || ''),
            meta: module === 'word' ? (b.total ? b.total + ' 词' : '词书') : (b.total ? b.total + ' 课' : (b.level || '语法'))
          };
        }).filter(function (b) { return !!b.id; });
        if (mapped.length) liveCatalog[key] = mapped;
        return mapped.length ? mapped : null;
      })
      .catch(function () { return null; })
      .then(function (result) { delete loadingCatalog[key]; return result; });
    return loadingCatalog[key];
  }
  function readLocalJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  var EXT_KEY = 'ds-shared-extensions-v1';
  function readExtensions() {
    var st = readLocalJson(EXT_KEY);
    return (st && typeof st === 'object' && !Array.isArray(st)) ? st : {};
  }
  function isExtOn(lang, module) {
    var group = readExtensions()[module];
    return !!(group && typeof group === 'object' && group[lang]);
  }
  function setExtOn(lang, module, on, silent) {
    var st = readExtensions();
    if (!st[module] || typeof st[module] !== 'object') st[module] = {};
    if (on) st[module][lang] = true; else delete st[module][lang];
    try { localStorage.setItem(EXT_KEY, JSON.stringify(st)); } catch (e) { /* storage denied: keep UI usable for this render */ }
    syncRailExtensions();
    if (!silent) {
      try { window.dispatchEvent(new CustomEvent('ds-shared-extensions-change', { detail: { lang: lang, module: module, enabled: !!on } })); } catch (e) { /* older engines */ }
    }
  }
  /* Reading is an optional extension: each language page keeps a static rail
     link, hidden until the learner adds reading for that language. Entering a
     reading page is itself an explicit opt-in so the rail stays coherent. */
  function syncRailExtensions() {
    var route = currentRoute();
    var links = document.querySelectorAll('.rail a.rail__item');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      var m = href.match(/(?:^|\/)([a-z]{2})-reading\.html(?:[?#]|$)/i);
      if (!m) continue;
      var code = m[1].toLowerCase();
      if (!supportsReadingExtension(code)) continue;
      links[i].setAttribute('data-dss-extension', 'reading');
      links[i].setAttribute('data-dss-extension-lang', code);
      var on = isExtOn(code, 'reading') || (route.module === 'reading' && route.current === code);
      links[i].hidden = !on;
      if (on) links[i].removeAttribute('aria-hidden'); else links[i].setAttribute('aria-hidden', 'true');
    }
  }
  /* A reading frame is created ahead of time by the persistent shell so a
     later nav click is instant. That background load is not a learner action:
     only a standalone reading page, the visible reading frame, or an explicit
     picker choice may opt the current language into the reading extension. */
  function isVisibleReadingFrame() {
    if (!shellBridge()) return true;
    try {
      var frame = window.frameElement;
      return !!(frame && frame.classList.contains('is-active') && frame.getAttribute('aria-hidden') === 'false');
    } catch (e) { return false; }
  }
  function noteVisibleReading() {
    var route = currentRoute();
    if (route.module !== 'reading' || !supportsReadingExtension(route.current)) return;
    if (!isVisibleReadingFrame() || isExtOn(route.current, 'reading')) return;
    setExtOn(route.current, 'reading', true, true);
  }
  function guessCurrentBook(route, lang) {
    var C = window.DSLearningCourse;
    if (C) {
      var current = C.get(lang) || C.defaultCourse(lang);
      return current ? current.id : '';
    }
    try {
      var q = new URLSearchParams(location.search || '').get('book');
      var selectable = selectableItems(route, lang);
      if (q && selectable.some(function (b) { return b.id === q; })) return q;
      if (route.module === 'word') {
        var keys = lang === 'ja' ? ['ds-word-module-ja-v1']
          : lang === 'de' ? ['ds-word-module-de-v1']
          : lang === 'fr' ? ['ds-word-module-fr-v1']
          : lang === 'es' ? ['ds-word-module-es-v1']
          : lang === 'ko' ? ['ds-word-module-ko-v1']
          : ['ds-word-module-v6', 'ds-word-module-ja-v1'];
        for (var i = 0; i < keys.length; i++) {
          var ws = readLocalJson(keys[i]);
          if (ws && ws.book && selectable.some(function (b) { return b.id === ws.book; })) return ws.book;
        }
        if (lang === 'en') {
          var nav = document.querySelector('#navBook');
          var text = nav ? String(nav.textContent || '').trim() : '';
          var hit = booksFor(route, lang).filter(function (b) { return b.name === text; })[0];
          if (hit) return hit.id;
        }
      }
      if (route.module === 'grammar') {
        var grammarKey = 'ds-grammar-module-' + lang + '-v1';
        if (lang !== 'ja' && lang !== 'de' && lang !== 'fr' && lang !== 'es' && lang !== 'ko') grammarKey = 'ds-grammar-ui';
        var gs = readLocalJson(grammarKey);
        if (gs && gs.bookId && selectable.some(function (b) { return b.id === gs.bookId; })) return gs.bookId;
      }
      if (route.module === 'reading' && supportsReadingExtension(lang)) {
        var rkeys = ['ds-reading-module-' + lang + '-v1', 'ds-word-module-' + lang + '-v1'];
        for (var r = 0; r < rkeys.length; r++) {
          var rs = readLocalJson(rkeys[r]);
          var savedBook = rs && (rs.book || rs.bookId);
          if (savedBook && selectable.some(function (b) { return b.id === savedBook; })) return savedBook;
        }
      }
    } catch (e) { /* private mode / storage denied: fall through to the first book */ }
    return '';
  }
  function saveLearningLanguage(code, courseId) {
    if (!window.DSShared || typeof window.DSShared.putLearning !== 'function') return Promise.resolve(false);
    var save;
    try {
      var patch = { learning_language: code };
      if (window.DSLearningCourse && courseId) patch.course_id = courseId;
      save = window.DSShared.putLearning(patch);
    }
    catch (e) { return Promise.resolve(false); }
    /* Only a real, acknowledged persistence counts as success. Never route
       ahead of the PUT or pretend success after a short timeout. */
    return Promise.resolve(save).then(function (profile) {
      return !!(profile && profile.learning_language === code && (!courseId || !window.DSLearningCourse || profile.course_id === courseId));
    }, function () { return false; });
  }
  function buildTargetUrl(route, lang, bookId) {
    if (window.DSLearningCourse) {
      var course = window.DSLearningCourse.find(lang, bookId);
      if (!course) return '';
      return '/app/' + lang + '/' + route.module + '?course=' + encodeURIComponent(course.id);
    }
    var target = route.languages[lang];
    if (!target) return '';
    var u = new URL(target.href, location.origin);
    u.searchParams.delete('book');
    var bookable = route.module === 'word' || route.module === 'grammar' || (route.module === 'reading' && supportsReadingExtension(lang));
    if (bookable && bookId) u.searchParams.set('book', bookId);
    if (route.module === 'calendar') u.searchParams.set('lang', lang);
    return u.pathname + u.search + u.hash;
  }
  function updateEntry() {
    var entry = document.querySelector('.dss-picker-entry');
    if (!entry) return;
    var route = currentRoute();
    var books = selectableItems(route, route.current);
    var bookId = guessCurrentBook(route, route.current) || (books[0] && books[0].id) || '';
    var book = books.filter(function (b) { return b.id === bookId; })[0] || books[0] || null;
    var lang = LANG_META[route.current];
    var langEl = entry.querySelector('.dss-pe__lang');
    var bookEl = entry.querySelector('.dss-pe__book');
    var btn = entry.querySelector('.dss-pe');
    if (langEl) langEl.textContent = lang ? lang.label : route.current;
    if (bookEl) bookEl.textContent = book ? book.name : '选择课程';
    if (btn) btn.title = '当前学习：' + (lang ? lang.label : '') + (book ? ' · ' + book.name : '') + '。点击切换语言或课程';
  }
  function mount() {
    if (document.querySelector('.dss-picker-entry')) return document.querySelector('.dss-picker-entry');
    var rail = document.querySelector('.rail') || document.querySelector('nav.rail');
    var side = document.querySelector('#side') || document.querySelector('aside.side') || document.querySelector('.side');
    var host = rail || side;
    if (!host) return null;
    var route = currentRoute();
    noteVisibleReading();
    var entry = document.createElement('div');
    entry.className = 'dss-picker-entry';
    entry.setAttribute('data-dss-picker-entry', '');
    entry.setAttribute('data-current-module', route.module);
    entry.setAttribute('data-current-language', route.current);
    entry.innerHTML =
      '<button type="button" class="dss-pe" aria-haspopup="dialog" aria-expanded="false" aria-label="切换学习语言或教材">' +
        '<span class="dss-pe__ico" aria-hidden="true">文A</span>' +
        '<span class="dss-pe__text">' +
          '<span class="dss-pe__cap">学习语言 · 课程</span>' +
          '<span class="dss-pe__val"><span class="dss-pe__lang"></span><span class="dss-pe__book"></span></span>' +
        '</span>' +
        '<span class="dss-pe__chev" aria-hidden="true">▾</span>' +
      '</button>';
    // The language/course switch is a global bottom-left control: at the foot
    // of the leftmost rail, directly above the fixed 全局设置 button.
    var anchor = rail && rail.querySelector('.rail__pick');
    if (anchor && anchor.parentNode === rail) rail.insertBefore(entry, anchor);
    else host.appendChild(entry);
    entry.querySelector('.dss-pe').addEventListener('click', openPicker);
    document.documentElement.classList.add('dss-has-picker');
    syncRailExtensions();
    updateEntry();
    return entry;
  }

  function panelHtml() {
    var route = currentRoute();
    var books = booksFor(route, draft.lang);
    var extensions = extensionPacks(route.module, draft.lang);
    var selectable = books.concat(extensions);
    var selectedBook = selectable.some(function (b) { return b.id === draft.bookId; }) ? draft.bookId : (books[0] && books[0].id) || (selectable[0] && selectable[0].id) || '';
    draft.bookId = selectedBook;
    function renderCards(list, extraClass) {
      return list.map(function (b) {
        var on = b.id === selectedBook;
        return '<button type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" class="dss-bk' + (extraClass ? ' ' + extraClass : '') + (on ? ' is-on' : '') + '" data-pick-book="' + esc(b.id) + '" data-pick-course="' + esc(b.id) + '" data-book-kind="' + esc(b.kind || 'book') + '">' +
          '<span class="dss-bk__mark" aria-hidden="true"></span>' +
          '<span class="dss-bk__main"><strong>' + esc(b.name) + '</strong>' + (b.desc ? '<small>' + esc(b.desc) + '</small>' : '') + '</span>' +
          (b.meta ? '<span class="dss-bk__meta">' + esc(b.meta) + '</span>' : '') +
        '</button>';
      }).join('');
    }
    var cards = renderCards(books, '');
    if (!cards) cards = '<p class="dss-pick-empty">暂时没有可用的教材</p>';
    var extCards = renderCards(extensions, 'dss-bk--ext');
    var readingToggle = '';
    if (supportsReadingExtension(draft.lang)) {
      var readingOn = isExtOn(draft.lang, 'reading');
      readingToggle = '<button type="button" class="dss-ext dss-ext--reading' + (readingOn ? ' is-on' : '') + '" data-ext-toggle="reading" aria-pressed="' + (readingOn ? 'true' : 'false') + '">' +
        '<span class="dss-ext__mark" aria-hidden="true">' + (readingOn ? '✓' : '+') + '</span>' +
        '<span class="dss-ext__main"><strong>阅读 · 独立拓展</strong><small>' + (readingOn ? '已添加：最左侧栏显示阅读入口，可进入分级阅读并选择阅读教材。' : '默认隐藏：点击添加后，最左侧栏才显示阅读入口。') + '</small></span>' +
        '<span class="dss-ext__act">' + (readingOn ? '移除' : '添加') + '</span>' +
      '</button>';
    }
    if (window.DSLearningCourse && !readingToggle) {
      return '<div class="dss-picker__caption"><span>选择课程</span><em lang="' + esc(draft.lang) + '">' + esc(LANG_META[draft.lang].native) + '</em><small>一门课程统一驱动单词 · 语法 · 阅读 · AI</small></div>' +
        '<div class="dss-picker__books" role="radiogroup" aria-label="选择课程">' + cards + '</div>';
    }
    if (!readingToggle && !extCards) {
      extCards = '<p class="dss-pick-empty">当前语种暂无额外拓展内容</p>';
    }
    return '<div class="dss-picker__caption"><span>选择课程</span><em lang="' + esc(draft.lang) + '">' + esc(LANG_META[draft.lang].native) + '</em><small>' + (window.DSLearningCourse ? '一门课程统一驱动单词 · 语法 · 阅读 · AI' : '进度与记录按语言、教材分别保存') + '</small></div>' +
      '<div class="dss-picker__books" role="radiogroup" aria-label="选择课程">' + cards + '</div>' +
      '<div class="dss-picker__caption dss-picker__caption--ext"><span>拓展</span><em>可选</em><small>拓展与自选复习独立于教材列表，不删除任何内容</small></div>' +
      '<div class="dss-picker__exts" aria-label="拓展与自选复习">' + readingToggle + '<div class="dss-picker__books dss-picker__books--ext" role="radiogroup" aria-label="选择拓展内容">' + extCards + '</div></div>';
  }
  function modalHtml() {
    var route = currentRoute();
    var moduleName = MODULE_LABEL[route.module] || '学习';
    var avail = availableLangs(route);
    var tabs = Object.keys(LANG_META).map(function (code) {
      var meta = LANG_META[code];
      var on = code === draft.lang;
      var available = avail.indexOf(code) >= 0;
      if (!available) {
        return '<button type="button" role="tab" class="dss-pick-lang is-disabled" id="dssPickerTab-' + code + '" aria-selected="false" aria-disabled="true" disabled tabindex="-1" title="' + esc(meta.label) + ' · ' + esc(moduleName) + '暂未开放" lang="' + meta.lang + '">' +
          '<span class="dss-pick-lang__glyph" aria-hidden="true">' + esc(meta.glyph) + '</span><span>' + esc(meta.native) + '</span><span class="dss-pick-lang__soon">暂未开放</span></button>';
      }
      return '<button type="button" role="tab" id="dssPickerTab-' + code + '" class="dss-pick-lang' + (on ? ' is-on' : '') + '" data-pick-lang="' + code + '" aria-selected="' + (on ? 'true' : 'false') + '" aria-controls="dssPickerPanel" tabindex="' + (on ? '0' : '-1') + '" lang="' + meta.lang + '">' +
        '<span class="dss-pick-lang__glyph" aria-hidden="true">' + esc(meta.glyph) + '</span><span>' + esc(meta.native) + '</span><span class="dss-pick-lang__dot" aria-hidden="true"></span></button>';
    }).join('');
    var cta = ctaLabel();
    return '<div class="dss-picker__backdrop" data-pick-close></div>' +
      '<div class="dss-picker__box" role="document">' +
        '<div class="dss-picker__head"><div><span class="dss-picker__eyebrow">' + esc(moduleName) + ' · 学习设置</span><h2 id="dssPickerTitle">' + (window.DSLearningCourse ? '选择学习语言与课程' : '选择学习语言与教材') + '</h2></div>' +
        '<button type="button" class="dss-picker__x" data-pick-close aria-label="关闭语言与教材选择">×</button></div>' +
        '<div class="dss-picker__langs" role="tablist" aria-label="学习语言">' + tabs + '</div>' +
        '<div class="dss-picker__body" id="dssPickerPanel" role="tabpanel" aria-labelledby="dssPickerTab-' + draft.lang + '">' +
          panelHtml() +
        '</div>' +
        '<div class="dss-picker__foot"><p class="dss-picker__hint" role="status" aria-live="polite">选定后直接进入学习，不会再跳到书架。</p>' +
          '<div class="dss-picker__actions"><button type="button" class="dss-pick-btn" data-pick-close>取消</button><button type="button" class="dss-pick-btn dss-pick-btn--primary" data-pick-confirm data-idle-label="' + esc(cta) + '">' + esc(cta) + '</button></div>' +
        '</div>' +
      '</div>';
  }
  function focusSelected() {
    if (!modal) return;
    var target = modal.querySelector('[data-pick-book][aria-checked="true"]') || modal.querySelector('[data-pick-lang][aria-selected="true"]') || modal.querySelector('[data-pick-close]');
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  }
  function ctaLabel() {
    if (!draft) return '';
    var same = draft.lang === currentRoute().current;
    var sameBook = same && draft.bookId === draft.initialBookId;
    return sameBook ? '返回当前学习' : (same ? (window.DSLearningCourse ? '切换课程' : '切换教材') : '切换并进入');
  }
  /* Choosing a book only moves the radio state inside the existing dialog.
     The dialog, its scroll container and its buttons are never recreated. */
  function syncPickerSelection() {
    if (!modal || !draft) return;
    var options = modal.querySelectorAll('[data-pick-book]');
    for (var i = 0; i < options.length; i++) {
      var on = options[i].getAttribute('data-pick-book') === draft.bookId;
      options[i].classList.toggle('is-on', on);
      options[i].setAttribute('aria-checked', on ? 'true' : 'false');
      options[i].setAttribute('tabindex', on ? '0' : '-1');
    }
    var cta = ctaLabel();
    var confirm = modal.querySelector('[data-pick-confirm]');
    if (confirm) {
      confirm.setAttribute('data-idle-label', cta);
      if (!saving) confirm.textContent = cta;
    }
  }
  function selectBook(id, focus) {
    if (!draft) return;
    draft.bookId = String(id || '');
    rememberBook(currentRoute(), draft.lang, draft.bookId);
    syncPickerSelection();
    if (focus) {
      var target = null;
      var options = modal ? modal.querySelectorAll('[data-pick-book]') : [];
      for (var i = 0; i < options.length; i++) if (options[i].getAttribute('data-pick-book') === draft.bookId) target = options[i];
      if (target && target.focus) target.focus({ preventScroll: true });
    }
  }
  function renderPicker(focus) {
    if (!modal) return;
    var active = document.activeElement;
    var hadFocus = !!(active && modal.contains(active));
    var booksEl = modal.querySelector('.dss-picker__books');
    var scrollTop = booksEl ? booksEl.scrollTop : 0;
    modal.innerHTML = modalHtml();
    var nextBooks = modal.querySelector('.dss-picker__books');
    if (nextBooks) nextBooks.scrollTop = scrollTop;
    if (focus || hadFocus) focusSelected();
  }
  /* Switching language tabs updates classes and the course panel in place.
     The dialog, backdrop, footer and animation state stay untouched. */
  function refreshPickerView() {
    if (!modal || !draft) return;
    var tabs = modal.querySelectorAll('[data-pick-lang]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-pick-lang') === draft.lang;
      tabs[i].classList.toggle('is-on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', on ? '0' : '-1');
    }
    var panel = modal.querySelector('#dssPickerPanel');
    if (panel) {
      panel.innerHTML = panelHtml();
      panel.setAttribute('aria-labelledby', 'dssPickerTab-' + draft.lang);
    }
    syncPickerSelection();
  }
  function closePicker(restoreFocus) {
    if (!modal) return;
    if (modal.parentNode) modal.parentNode.removeChild(modal);
    modal = null;
    draft = null;
    document.documentElement.classList.remove('dss-picker-lock');
    var entryBtn = document.querySelector('.dss-pe');
    if (entryBtn) entryBtn.setAttribute('aria-expanded', 'false');
    updateEntry();
    if (restoreFocus && entryBtn && typeof entryBtn.focus === 'function') entryBtn.focus({ preventScroll: true });
    else if (lastFocus && lastFocus.focus && document.body.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  function setPickerBusy(busy) {
    if (!modal) return;
    var buttons = modal.querySelectorAll('button');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = !!busy;
    modal.setAttribute('aria-busy', busy ? 'true' : 'false');
    var confirm = modal.querySelector('[data-pick-confirm]');
    if (confirm) {
      if (busy) confirm.textContent = '正在保存…';
      else confirm.textContent = confirm.getAttribute('data-idle-label') || confirm.textContent;
    }
  }
  function selectLanguage(code) {
    if (!modal || !LANG_META[code] || availableLangs(currentRoute()).indexOf(code) < 0 || draft.lang === code) return;
    var route = currentRoute();
    draft.lang = code;
    var C = window.DSLearningCourse;
    if (C) {
      var current = C.get(code) || C.defaultCourse(code);
      draft.bookId = current ? current.id : '';
    } else {
      var books = booksFor(route, code);
      draft.bookId = rememberedBook(route, code) || (books[0] && books[0].id) || '';
      rememberBook(route, code, draft.bookId);
    }
    refreshPickerView();
    var shell = shellBridge();
    if (shell && typeof shell.warm === 'function' && code !== route.current) {
      try { shell.warm(code, route.module, draft.bookId); } catch (e) { /* optional optimisation */ }
    }
  }
  function shellBridge() {
    try {
      if (window.parent && window.parent !== window && window.parent.DSLangShell) return window.parent.DSLangShell;
    } catch (e) { /* cross-origin parent: run as a normal page */ }
    return null;
  }
  function applyCoursePicker(route) {
    var C = window.DSLearningCourse;
    var lang = draft.lang;
    var courseId = draft.bookId || '';
    var course = C.find(lang, courseId);
    if (!course) return;
    var samePageLanguage = lang === route.current;
    if (route.module === 'reading' && supportsReadingExtension(lang)) setExtOn(lang, 'reading', true, true);
    if (samePageLanguage) {
      /* Persist the course even when the language is unchanged. Switching
         from CET-4 to 高考 within English is still a learning-profile change;
         another tab or a later visit must reopen the same course. */
      if (saving) return;
      saving = true;
      setPickerBusy(true);
      var sameHint = modal.querySelector('.dss-picker__hint');
      if (sameHint) {
        sameHint.textContent = '正在保存课程…';
        sameHint.classList.remove('is-error');
      }
      saveLearningLanguage(lang, courseId).then(function (ok) {
        if (!ok) {
          saving = false;
          if (modal) {
            setPickerBusy(false);
            var hint = modal.querySelector('.dss-picker__hint');
            if (hint) {
              hint.textContent = '课程保存失败，请检查连接后重试。当前课程没有改变。';
              hint.classList.add('is-error');
            }
          }
          return;
        }
        saving = false;
        var sameShell = shellBridge();
        closePicker(true);
        if (sameShell && typeof sameShell.applyCourse === 'function') {
          sameShell.applyCourse(lang, courseId);
        } else {
          C.set(lang, courseId, { silent: true, active: true });
          var book = C.bookFor(lang, route.module, course);
          window.dispatchEvent(new CustomEvent('ds-course-change', {
            detail: {
              lang: lang, module: route.module, courseId: courseId, course: course,
              bookId: book || '', available: !!(book || route.module === 'ai' || route.module === 'chat' || route.module === 'calendar')
            }
          }));
        }
        setTimeout(updateEntry, 0);
      });
      return;
    }
    if (saving) return;
    saving = true;
    var pendingHint = modal.querySelector('.dss-picker__hint');
    if (pendingHint) {
      pendingHint.textContent = '选定后直接进入学习，不会再跳到书架。';
      pendingHint.classList.remove('is-error');
    }
    setPickerBusy(true);
    saveLearningLanguage(lang, courseId).then(function (ok) {
      if (!ok) {
        saving = false;
        if (modal) {
          setPickerBusy(false);
          var hint = modal.querySelector('.dss-picker__hint');
          if (hint) {
            hint.textContent = '学习语言或课程保存失败，请检查连接后重试。当前仍停留在本页。';
            hint.classList.add('is-error');
          }
        }
        return;
      }
      var shell = shellBridge();
      var targetUrl = buildTargetUrl(route, lang, courseId);
      if (shell && typeof shell.applyCourse === 'function') shell.applyCourse(lang, courseId);
      else C.set(lang, courseId, { silent: true, active: true });
      var finish = function () {
        saving = false;
        closePicker(false);
        if (shell && typeof shell.activate === 'function') {
          shell.activate({ lang: lang, module: route.module, courseId: courseId, targetUrl: targetUrl });
        } else if (targetUrl) {
          location.href = targetUrl;
        }
      };
      if (shell && typeof shell.whenReady === 'function') {
        var busyHint = modal && modal.querySelector('.dss-picker__hint');
        if (busyHint) busyHint.textContent = '正在准备目标语种与课程…';
        var confirmBusy = modal && modal.querySelector('[data-pick-confirm]');
        if (confirmBusy) confirmBusy.textContent = '正在准备…';
        Promise.resolve(shell.whenReady(lang, route.module, courseId)).then(finish, finish);
      } else {
        finish();
      }
    });
  }
  function applyPicker() {
    if (!modal || !draft || saving) return;
    var route = currentRoute();
    if (window.DSLearningCourse) { applyCoursePicker(route); return; }
    var lang = draft.lang;
    var bookId = draft.bookId || '';
    if (!route.languages[lang]) { closePicker(true); return; }
    var samePageLanguage = lang === route.current;
    rememberBook(route, lang, bookId);
    /* Entering an actual reading page is an explicit opt-in; merely switching
       to a language from word/grammar must not auto-reveal its reading rail. */
    if (route.module === 'reading' && supportsReadingExtension(lang)) setExtOn(lang, 'reading', true, true);
    if (samePageLanguage) {
      var canInPage = route.module === 'word' || route.module === 'grammar' || (route.module === 'reading' && supportsReadingExtension(lang));
      var unchanged = bookId === draft.initialBookId;
      closePicker(true);
      if (canInPage) {
        var sameShell = shellBridge();
        if (sameShell && typeof sameShell.noteBook === 'function') sameShell.noteBook(lang, route.module, bookId || '');
        if (bookId && !unchanged) {
          document.dispatchEvent(new CustomEvent('ds-learning-book', { bubbles: true, detail: { module: route.module, bookId: bookId, language: lang } }));
          setTimeout(updateEntry, 60);
        }
      }
      return;
    }
    var targetUrl = buildTargetUrl(route, lang, bookId);
    if (!targetUrl) return;
    saving = true;
    var pendingHint = modal.querySelector('.dss-picker__hint');
    if (pendingHint) {
      pendingHint.textContent = '选定后直接进入学习，不会再跳到书架。';
      pendingHint.classList.remove('is-error');
    }
    setPickerBusy(true);
    saveLearningLanguage(lang).then(function (ok) {
      if (!ok) {
        saving = false;
        if (modal) {
          setPickerBusy(false);
          var hint = modal.querySelector('.dss-picker__hint');
          if (hint) {
            hint.textContent = '学习语言保存失败，请检查连接后重试。当前仍停留在本页。';
            hint.classList.add('is-error');
          }
        }
        return;
      }
      var shell = shellBridge();
      var finish = function () {
        saving = false;
        closePicker(false);
        if (shell && typeof shell.activate === 'function') {
          shell.activate({ lang: lang, module: route.module, bookId: bookId, targetUrl: targetUrl });
        } else {
          location.href = targetUrl;
        }
      };
      /* Stay on the current page while the destination finishes rendering.
         The confirm button shows honest progress instead of flashing an
         opaque loader, an English shell or a half-initialised language. */
      if (shell && typeof shell.whenReady === 'function') {
        var busyHint = modal && modal.querySelector('.dss-picker__hint');
        if (busyHint) busyHint.textContent = '正在准备目标语种…';
        var confirmBusy = modal && modal.querySelector('[data-pick-confirm]');
        if (confirmBusy) confirmBusy.textContent = '正在准备…';
        Promise.resolve(shell.whenReady(lang, route.module, bookId)).then(finish, finish);
      } else {
        finish();
      }
    });
  }
  /* In-page shelf/shortcut controls delegate here instead of writing a local
     subject book behind the shell's back. Persist first: the visible course
     must never report success while the learning profile still holds another
     course. On failure the current course stays intact and the picker shows
     the real error. */
  function applyCourseFromPage(lang, courseId) {
    var C = window.DSLearningCourse;
    var route = currentRoute();
    var course = C && C.find(lang, courseId);
    if (!course || lang !== route.current) return Promise.resolve(false);
    return saveLearningLanguage(lang, courseId).then(function (ok) {
      if (!ok) {
        openPicker();
        var hint = modal && modal.querySelector('.dss-picker__hint');
        if (hint) {
          hint.textContent = '课程保存失败，请检查连接后重试。当前课程没有改变。';
          hint.classList.add('is-error');
        }
        return false;
      }
      var sameShell = shellBridge();
      if (sameShell && typeof sameShell.applyCourse === 'function') {
        sameShell.applyCourse(lang, courseId);
      } else {
        C.set(lang, courseId, { silent: true, active: true });
        var book = C.bookFor(lang, route.module, course);
        window.dispatchEvent(new CustomEvent('ds-course-change', {
          detail: {
            lang: lang, module: route.module, courseId: courseId, course: course,
            bookId: book || '', available: !!(book || route.module === 'ai' || route.module === 'chat' || route.module === 'calendar')
          }
        }));
      }
      setTimeout(updateEntry, 0);
      return true;
    });
  }
  function openPicker() {
    if (modal) return;
    var route = currentRoute();
    var lang = route.current;
    var books = booksFor(route, lang);
    var selectable = selectableItems(route, lang);
    var guessed = guessCurrentBook(route, lang);
    var remembered = rememberedBook(route, lang);
    var initialBook = (guessed && selectable.some(function (b) { return b.id === guessed; })) ? guessed : (remembered || ((selectable[0] && selectable[0].id) || ''));
    draft = { lang: lang, bookId: initialBook, initialBookId: initialBook };
    lastFocus = document.activeElement;
    modal = document.createElement('div');
    modal.className = 'dss-picker';
    modal.id = 'dssPicker';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'dssPickerTitle');
    modal.addEventListener('click', function (ev) {
      var close = ev.target.closest && ev.target.closest('[data-pick-close]');
      if (close) { closePicker(true); return; }
      var langBtn = ev.target.closest && ev.target.closest('[data-pick-lang]');
      if (langBtn) { selectLanguage(langBtn.getAttribute('data-pick-lang')); return; }
      var extBtn = ev.target.closest && ev.target.closest('[data-ext-toggle]');
      if (extBtn) {
        var extName = extBtn.getAttribute('data-ext-toggle');
        if (extName === 'reading') {
          var next = !isExtOn(draft.lang, 'reading');
          setExtOn(draft.lang, 'reading', next);
          extBtn.classList.toggle('is-on', next);
          extBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
          var extMark = extBtn.querySelector('.dss-ext__mark');
          var extSmall = extBtn.querySelector('.dss-ext__main small');
          var extAct = extBtn.querySelector('.dss-ext__act');
          if (extMark) extMark.textContent = next ? '✓' : '+';
          if (extSmall) extSmall.textContent = next ? '已添加：最左侧栏显示阅读入口，可进入分级阅读并选择阅读教材。' : '默认隐藏：点击添加后，最左侧栏才显示阅读入口。';
          if (extAct) extAct.textContent = next ? '移除' : '添加';
          extBtn.focus({ preventScroll: true });
        }
        return;
      }
      var bookBtn = ev.target.closest && ev.target.closest('[data-pick-book]');
      if (bookBtn) {
        selectBook(bookBtn.getAttribute('data-pick-book') || '', true);
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-pick-confirm]')) applyPicker();
    });
    modal.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); closePicker(true); return; }
      if (ev.key === 'Tab') {
        var items = Array.prototype.slice.call(modal.querySelectorAll('button:not([disabled]):not([tabindex="-1"])'));
        if (!items.length) return;
        var first = items[0], last = items[items.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
        return;
      }
      if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && ev.target && ev.target.closest && ev.target.closest('[data-pick-lang]')) {
        ev.preventDefault();
        var langs = availableLangs(currentRoute());
        var at = langs.indexOf(draft.lang);
        var step = ev.key === 'ArrowRight' ? 1 : -1;
        selectLanguage(langs[(at + step + langs.length) % langs.length]);
        return;
      }
      if (ev.target && ev.target.closest && ev.target.closest('[data-pick-book]')) {
        var options = Array.prototype.slice.call(modal.querySelectorAll('[data-pick-book]'));
        var current = options.indexOf(ev.target.closest('[data-pick-book]'));
        var nextIndex = current;
        if (ev.key === 'ArrowDown') nextIndex = (current + 1) % options.length;
        else if (ev.key === 'ArrowUp') nextIndex = (current - 1 + options.length) % options.length;
        else if (ev.key === 'Home') nextIndex = 0;
        else if (ev.key === 'End') nextIndex = options.length - 1;
        if (nextIndex !== current && options[nextIndex]) {
          ev.preventDefault();
          selectBook(options[nextIndex].getAttribute('data-pick-book') || '', true);
        }
      }
    });
    document.body.appendChild(modal);
    document.documentElement.classList.add('dss-picker-lock');
    var entryBtn = document.querySelector('.dss-pe');
    if (entryBtn) entryBtn.setAttribute('aria-expanded', 'true');
    renderPicker(true);
    var enKey = route.module + ':en';
    if (!window.DSLearningCourse && (route.module === 'word' || route.module === 'grammar') && (!liveCatalog[enKey] || !liveCatalog[enKey].length)) {
      fetchEnglishBooks(route.module).then(function (list) {
        if (!list || !modal) return;
        if (!booksFor(route, 'en').some(function (b) { return b.id === draft.bookId; }) && draft.lang === 'en') draft.bookId = list[0] && list[0].id || '';
        if (draft && draft.lang === 'en' && modal) refreshPickerView();
        updateEntry();
      });
    }
    setTimeout(updateEntry, 50);
  }

  window.DSLanguageSwitch = {
    mount: mount,
    routes: ROUTES,
    languages: LANG_META,
    extensions: {
      isEnabled: isExtOn,
      setEnabled: function (lang, module, on) { setExtOn(lang, module, !!on); },
      packs: function (module, lang) { return extensionPacks(module, lang).slice(); },
      storageKey: EXT_KEY,
      eventName: 'ds-shared-extensions-change'
    },
    catalog: {
      books: function (module, lang) { return defaultBooks(module, lang); },
      selectable: function (module, lang) { return defaultBooks(module, lang).concat(extensionPacks(module, lang)); }
    },
    open: openPicker,
    applyCourse: applyCourseFromPage,
    close: function () { closePicker(true); },
    refreshEntry: function () { updateEntry(); },
    refresh: function () {
      var old = document.querySelector('.dss-picker-entry');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      if (modal) closePicker(false);
      return mount();
    }
  };
  document.addEventListener('ds-learning-book', function () { setTimeout(function () { syncRailExtensions(); updateEntry(); }, 0); });
  window.addEventListener('ds-course-change', function () { setTimeout(function () { syncRailExtensions(); updateEntry(); }, 0); });
  /* When hosted by the persistent app shell, every known page link changes the
     shell's visible frame instead of navigating this document. */
  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.origin !== location.origin) return;
    var file = (u.pathname.split('/').pop() || '').toLowerCase();
    /* The unified document renderer emits /app/{lang}/{module} links. The
       legacy file-name table above only covers old pages, which made every
       nav click reload the whole module inside its own iframe. */
    var appRoute = /^\/app\/(en|ja|de|fr|es|ko)\/(word|grammar|phonetic|reading|ai|chat|calendar)\/?$/.test(u.pathname);
    if (!ROUTES[file] && !appRoute) return;
    var shell = shellBridge();
    if (!shell || typeof shell.openUrl !== 'function') return;
    ev.preventDefault();
    shell.openUrl(u.pathname + u.search + u.hash);
  }, true);
  window.addEventListener('ds-shared-extensions-change', function () { setTimeout(function () { syncRailExtensions(); updateEntry(); }, 0); });
  window.addEventListener('storage', function (ev) { if (ev && (ev.key === EXT_KEY || ev.key === 'ds-unified-course-v1')) { syncRailExtensions(); updateEntry(); } });
  window.addEventListener('ds-frame-show', noteVisibleReading);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
