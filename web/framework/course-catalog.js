/* DeepSpace unified course catalog.
 *
 * One course = one learner-facing choice shared by word, grammar, reading
 * and AI. Subject books are an implementation detail of a course. A subject
 * that has no matching material is deliberately null: pages must show an
 * honest "not configured" state instead of silently using another course.
 *
 * This file is dependency-free and is loaded by the persistent shell and by
 * every module document (including standalone/raw pages).
 */
(function (root) {
  'use strict';
  var STORE_KEY = 'ds-unified-course-v1';
  var VERSION = 3;

  function course(id, name, stage, level, desc, word, grammar, reading) {
    var parts = [];
    if (word) parts.push('单词');
    /* Every course has a cumulative grammar scope up to its target level. */
    parts.push('语法');
    if (reading) parts.push('阅读');
    return {
      id: id, name: name, stage: stage, level: level, desc: desc,
      aiLevel: level, books: { word: word || null, grammar: grammar || null, reading: reading || null },
      meta: parts.join(' · ')
    };
  }

  var CATALOG = {
    en: [
      course('en-cefr-a1', 'CEFR A1 · 基础英语', '入门 · CEFR A1', 'A1',
        '中考核心词汇（1595 词）+ CEFR A1 累积语法（20 条）。AI 对话、剧本、阅读与纠错按 A1 入门要求生成。', 'zhongkao', 'stage-a1', null),
      course('en-junior-pep7a', '初中英语 · 人教版七年级上', '初中 · 七年级', 'A2',
        '中考核心词汇（1595 词）+ 累积语法 A1–A2 共 32 条（含 A1 基础与 A2 进阶）。AI 按 A2 初中基础要求生成。', 'zhongkao', 'stage-a2', null),
      course('en-nce1', '英语入门 · 新概念 1 语法', '入门 · CEFR A1', 'A1',
        '中考核心词汇（1595 词）+ CEFR A1 累积语法（20 条）。AI 按 A1 入门要求生成。', 'zhongkao', 'stage-a1', null),
      course('en-senior-gaokao', '高中英语 · 高考 3500', '高中 · 高考', 'B1',
        '高考英语大纲词汇（3671 词），AI 按高中 B1 要求生成与评分。语法累积 A1–B1 共 44 条，覆盖基础、进阶与高中核心结构。', 'gaokao', null, null),
      course('en-cet4', '大学英语四级 · CET-4', '大学 · CET-4', 'B1',
        'CET-4 词库（3837 词），AI 按大学英语四级水平生成。语法累积 A1–B1 共 44 条，覆盖基础、进阶与高中核心结构。', 'cet4', null, null),
      course('en-cet6', '大学英语六级 · CET-6', '大学 · CET-6', 'B2',
        'CET-6 词库（5396 词），AI 按大学英语六级水平生成。语法累积 A1–B2 共 56 条，含长难句、复杂从句与高阶表达结构。', 'cet6', null, null),
      course('en-kaoyan', '考研英语 · 大纲词汇', '考研 · 进阶', 'C1',
        '考研英语（一/二）大纲词（4801 词），AI 按考研英语进阶水平生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。', 'kaoyan', null, null),
      course('en-ielts', 'IELTS · 雅思核心', '留学考试 · IELTS', 'B2',
        '雅思核心词汇（5013 词），AI 按 B2 学术与生活场景要求生成。语法累积 A1–B2 共 56 条，含长难句、复杂从句与高阶表达结构。', 'ielts', null, null),
      course('en-toefl', 'TOEFL · 托福核心', '留学考试 · TOEFL', 'C1',
        '托福核心词汇（6951 词），AI 按 C1 学术英语要求生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。', 'toefl', null, null),
      course('en-gre', 'GRE · 核心词汇', '研究生考试 · GRE', 'C1',
        'GRE 核心词汇（7479 词），AI 按 C1 高阶学术词汇与表达要求生成。语法累积 A1–C1 共 68 条，含外刊与学术语篇的复杂结构。', 'gre', null, null)
    ],
    ja: [
      course('ja-starter', '日语入门 · 五十音与日常起步', '入门 · N5', 'A1', '五十音、发音与问候点餐；语法累积 N5 基础 12 课。', 'ja-starter', 'ja-starter', 'ja-starter'),
      course('ja-foundation', '日语基础 · 生活表达', '基础 · N4', 'A2', '数字时间、出行购物与常用动词；语法累积 N5 基础 + N4 基础 24 课。', 'ja-foundation', 'ja-foundation', 'ja-foundation'),
      course('ja-practical', '日语进阶 · 实用沟通', '进阶 · N3–N2', 'B1', '进阶表达、动词状态与实用会话；语法累积 N5–N3 基础与进阶内容。', 'ja-practical', 'ja-practical', 'ja-practical'),
      course('ja-all', '日语综合 · 全部内容', '综合 · 全阶段', 'B1', '涵盖入门、基础、进阶的单词、语法（累积 36 课）与阅读合集。', 'ja-all', 'ja-all', 'ja-all'),
      course('ja-jlpt-n5', 'JLPT N5 · 考级专项', '考级 · JLPT N5', 'A1', 'JLPT N5 核心词汇（429 词）与 N5 累积语法（12 课）；暂无配套 N5 阅读册，阅读页会明确提示。', 'ja-n5-core', 'ja-grammar-n5', null),
      course('ja-jlpt-n4', 'JLPT N4 · 考级专项', '考级 · JLPT N4', 'A2', 'JLPT N4 核心词汇（482 词）与累积语法（N4 基础上限 24 课，含 N5 前置）；暂无配套 N4 阅读册。', 'ja-n4-core', 'ja-grammar-n4', null),
      course('ja-jlpt-n3', 'JLPT N3 · 核心词汇', '考级 · JLPT N3', 'B1', 'JLPT N3 核心词汇（1255 词）；语法累积 N5 基础、N4 基础与 N3 进阶共 36 课（不含 N2/N1）；阅读尚未配套。', 'ja-n3-core', null, null),
      course('ja-jlpt-n2', 'JLPT N2 · 核心词汇', '考级 · JLPT N2', 'B2', 'JLPT N2 核心词汇（1153 词）；语法累积 N5–N2 基础与进阶共 48 条（含 N2 高阶句型）；阅读尚未配套。', 'ja-n2-core', null, null),
      course('ja-jlpt-n1', 'JLPT N1 · 核心词汇', '考级 · JLPT N1', 'C1', 'JLPT N1 核心词汇（1751 词）；语法累积 N5–N1 共 60 条（含 N2/N1 高阶句型与篇章表达）；阅读尚未配套。', 'ja-n1-core', null, null)
    ],
    de: [
      course('de-a1', '德语 A1', 'A1', 'A1', 'A1 主课程：453 个高频词、12 条 A1 语法、6 篇阅读。', 'de-a1', 'de-a1', 'de-a1'),
      course('de-alltag', '德语 A2', 'A2', 'A2', 'A2 主课程：506 个高频词、12 条 A2 语法；语法累积包含 A1 + A2 共 24 条，配 6 篇阅读。', 'de-alltag', 'de-alltag', 'de-alltag'),
      course('de-b1', '德语 B1', 'B1', 'B1', 'B1 主课程：4183 个高频词、12 条 B1 语法；语法累积包含 A1–B1 共 36 条，配 6 篇阅读。', 'de-b1', 'de-b1', 'de-b1'),
      course('de-g1', '德语 A1 词汇', 'A1', 'A1', 'A1 高频词汇专项：429 词；语法按 A1 累积学习，阅读未配套。', 'de-g1', null, null),
      course('de-g2', '德语 A2 词汇', 'A2', 'A2', 'A2 高频词汇专项：482 词；语法累积 A1–A2 共 24 条，阅读未配套。', 'de-g2', null, null),
      course('de-g3', '德语 B1 词汇', 'B1', 'B1', 'B1 高频词汇专项：1255 词；语法累积 A1–B1 共 36 条，阅读未配套。', 'de-g3', null, null),
      course('de-g4', '德语 B2 词汇', 'B2', 'B2', 'B2 词汇专项：1153 词；语法累积 A1–B2 共 48 条，含虚拟式、被动替代式与复杂从句，阅读未配套。', 'de-g4', 'de-b2', null),
      course('de-g5', '德语 C1 词汇', 'C1', 'C1', 'C1 词汇专项：1775 词；语法累积 A1–C1 共 60 条，含名词化、情态推测与高阶语篇结构，阅读未配套。', 'de-g5', 'de-c1', null)
    ],
    fr: [
      course('fr-starter', '法语 A1', 'A1', 'A1', '字母、发音与 A1 基础词汇、18 条累积语法、阅读。', 'fr-starter', 'fr-starter', 'fr-starter'),
      course('fr-foundation', '法语 A2', 'A2', 'A2', 'A2 日常词汇、阅读；语法累积 A1 + A2 去重 24 条。', 'fr-foundation', 'fr-foundation', 'fr-foundation'),
      course('fr-practical', '法语 B1', 'B1', 'B1', 'B1 词汇、阅读；语法累积 A1–B1 去重 30 条。', 'fr-practical', 'fr-practical', 'fr-practical'),
      course('fr-all', '法语 A1–B1', 'A1–B1', 'B1', 'A1–B1 全部词汇、语法与阅读合集。', 'fr-all', 'fr-all', 'fr-all')
    ],
    es: [
      course('es-starter', '西语 A1', 'A1', 'A1', '字母、发音、A1 基础词汇 650 词、18 条累积语法与阅读。', 'es-starter', 'es-starter', 'es-starter'),
      course('es-foundation', '西语 A2', 'A2', 'A2', 'A2 日常词汇 750 词、阅读；语法累积 A1 + A2 去重 24 条。', 'es-foundation', 'es-foundation', 'es-foundation'),
      course('es-practical', '西语 B1', 'B1', 'B1', 'B1 词汇 1400 词、阅读；语法累积 A1–B1 去重 30 条。', 'es-practical', 'es-practical', 'es-practical'),
      course('es-all', '西语 A1–B1', 'A1–B1', 'B1', '全部合集：6000 词、68 个短句、30 课语法与 9 篇阅读。', 'es-all', 'es-all', 'es-all')
    ],
    ko: [
      course('ko-starter', '韩语 A1–A2', 'A1–A2', 'A1', '入门课程：韩文字母、发音、1689 个基础词、12 条 A1 语法与 6 篇阅读。', 'ko-starter', 'ko-starter', 'ko-starter'),
      course('ko-foundation', '韩语 A2–B1', 'A2–B1', 'A2', '基础课程：3570 个词与 6 篇阅读；语法累积入门 + 基础去重 27 条。', 'ko-foundation', 'ko-foundation', 'ko-foundation'),
      course('ko-practical', '韩语 B1–B2', 'B1–B2', 'B2', '进阶课程：4539 个词与 6 篇阅读；语法累积入门 + 基础 + 进阶共 41 条。', 'ko-practical', 'ko-practical', 'ko-practical'),
      course('ko-all', '韩语 A1–B2', 'A1–B2', 'B2', '全部课程合集：字母、词汇、短句、语法与阅读。', 'ko-all', 'ko-all', 'ko-all')
    ]
  };

  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function list(lang) { return copy(CATALOG[lang] || []); }
  function find(lang, id) {
    var arr = CATALOG[lang] || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return copy(arr[i]);
    return null;
  }
  function findByBook(lang, module, bookId) {
    if (!bookId) return null;
    var arr = CATALOG[lang] || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].books && arr[i].books[module] === bookId) return copy(arr[i]);
      if (module === 'grammar' && bookId === grammarScopeId(lang, arr[i])) return copy(arr[i]);
    }
    return null;
  }
  function grammarScopeId(lang, course) {
    /* English's legacy grammar page resolves a cumulative virtual book on the
       server (stage-a1 … stage-c1). The other five languages materialise a
       scoped book in the shared page from the target course level. */
    if (lang === 'en') {
      var target = String((course && (course.aiLevel || course.level)) || 'A1').toUpperCase();
      return 'stage-' + (/^C[12]$/.test(target) ? 'c1' : target.toLowerCase());
    }
    return 'grammar-scope-' + lang + '-' + course.id;
  }
  function readStore() {
    try {
      var raw = JSON.parse(root.localStorage.getItem(STORE_KEY) || 'null');
      if (raw && typeof raw === 'object' && raw.byLang && typeof raw.byLang === 'object') return raw;
    } catch (e) { /* storage may be denied */ }
    return { version: VERSION, byLang: {}, active: '' };
  }
  function writeStore(st) {
    st.version = VERSION;
    try { root.localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) { /* keep in-memory usable */ }
    MEMORY = st;
  }
  var MEMORY = readStore();
  function syncMemory() {
    try {
      var raw = root.localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.byLang) MEMORY = parsed;
      }
    } catch (e) { /* ignore */ }
    return MEMORY;
  }
  function get(lang) {
    var st = syncMemory();
    var id = st.byLang && st.byLang[lang];
    return find(lang, id) || null;
  }
  function currentId(lang) { var c = get(lang); return c ? c.id : ''; }
  function defaultCourse(lang) {
    var arr = CATALOG[lang] || [];
    return arr.length ? copy(arr[0]) : null;
  }
  /* Resolve an incoming URL/message value. It may be a course id (new URLs),
   * a legacy subject book id, or empty. A legacy saved book is migrated to
   * the course that owns it; otherwise the saved course wins, then default. */
  function resolve(lang, module, input) {
    var val = String(input || '').trim();
    if (val && find(lang, val)) return find(lang, val);
    if (val) {
      var byBook = findByBook(lang, module || 'word', val);
      if (byBook) return byBook;
    }
    var saved = get(lang);
    if (saved) return saved;
    return defaultCourse(lang);
  }
  function bookFor(lang, module, courseOrId) {
    var c = courseOrId && typeof courseOrId === 'object' ? courseOrId : find(lang, courseOrId || currentId(lang));
    if (!c) return null;
    var key = module === 'chat' ? 'ai' : module;
    if (key === 'phonetic') return lang === 'en' ? 'ipa-uk' : null;
    if (key === 'ai' || key === 'calendar') return null;
    if (key === 'grammar') return grammarScopeId(lang, c);
    return c.books && c.books[key] != null ? c.books[key] : null;
  }
  function set(lang, id, opts) {
    opts = opts || {};
    var c = find(lang, id);
    if (!c) return null;
    var st = syncMemory();
    if (!st.byLang) st.byLang = {};
    var changed = st.byLang[lang] !== c.id;
    st.byLang[lang] = c.id;
    if (opts.active !== false) st.active = c.id;
    writeStore(st);
    if (changed && !opts.silent) {
      try { root.dispatchEvent(new root.CustomEvent('ds-course-changed-local', { detail: { lang: lang, courseId: c.id, course: c } })); } catch (e) { /* ignore */ }
    }
    return c;
  }
  function activeLang() {
    var st = syncMemory();
    var live = (root.DSAI_PAGE && root.DSAI_PAGE.lang) || '';
    if (live && CATALOG[live]) return live;
    var cur = '';
    try { cur = String(root.location && root.location.pathname || ''); } catch (e) { cur = ''; }
    for (var code in CATALOG) {
      if (cur.indexOf('/' + code + '-') >= 0 || cur.indexOf('/app/' + code + '/') >= 0) return code;
    }
    if (st.active) {
      for (var l in CATALOG) {
        var arr = CATALOG[l];
        for (var i = 0; i < arr.length; i++) if (arr[i].id === st.active) return l;
      }
    }
    return 'en';
  }
  function context(lang) {
    var c = get(lang) || defaultCourse(lang);
    if (!c) return '';
    var missing = [];
    if (!c.books.reading) missing.push('配套静态阅读册暂未配置');
    var scopeNote = '语法按目标级别累积学习：包含所有低于或等于目标级别的内容（六语种已覆盖现有课程的全部目标级别），排除高于目标的内容；若后续新增超出资源范围的课程目标，只展示已收录部分并如实提示。';
    return [
      '【统一课程约束｜必须遵守】',
      '当前课程：' + c.name + '（course_id=' + c.id + '；学段：' + c.stage + '；能力目标：' + c.level + '）。',
      '本课程由学习者在统一课程选择器中选定，适用于单词、语法、阅读与 AI 助手。',
      '所有对话回复、剧本生成、阅读生成、纠错评分、题目讲解与例句必须严格匹配该课程的学段、教材范围和目标难度：不得引入更高或更低学段的内容，不得用其他教材/考试的要求替代。',
      c.books.word ? ('课程词汇范围：' + c.name + ' 的绑定词书。') : '',
      scopeNote,
      missing.length ? ('资料边界：' + missing.join('；') + '。请如实说明，不编造已收录教材。') : ''
    ].filter(Boolean).join('\n');
  }
  function aiLevel(lang) {
    var c = get(lang) || defaultCourse(lang);
    return c && c.aiLevel ? c.aiLevel : '';
  }
  function unavailableText(lang, module, course) {
    var subject = { word: '单词', grammar: '语法', reading: '阅读', phonetic: '音标' }[module] || '该科目';
    var c = course || get(lang) || defaultCourse(lang);
    return '当前课程「' + (c ? c.name : lang) + '」暂未配置配套' + subject + '教材。系统不会回退到其他课程或年级，以免学练不一致。请切换包含该科目的课程。';
  }

  root.DSLearningCourse = {
    version: VERSION, storageKey: STORE_KEY, catalog: CATALOG,
    list: list, find: find, findByBook: findByBook, get: get, currentId: currentId,
    defaultCourse: defaultCourse, resolve: resolve, bookFor: bookFor, set: set,
    activeLang: activeLang, context: context, aiLevel: aiLevel, unavailableText: unavailableText
  };
})(typeof window !== 'undefined' ? window : globalThis);
