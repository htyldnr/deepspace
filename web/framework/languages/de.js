/*
 * DeepSpace · Deutsch (de) language pack + bauhaus-berlin theme.
 * Shared pages, state machines, storage, audio and effects stay in the framework.
 * This file only supplies German labels, input/spelling rules, sample content
 * and Bauhaus-geometry theme assets. All content is declared sample data.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW || !FW.runtime) throw new Error('DSFramework runtime is not loaded');

  function svg(body) {
    return '<svg class="de-motif" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  var P = 'de-f-paper';
  var R = 'de-f-red';
  var B = 'de-f-blue';
  var Y = 'de-f-yellow';
  var S = 'de-stroke';

  var ICONS = {
    default: svg('<circle cx="11" cy="11" r="7" class="' + B + '"/><rect x="4" y="17" width="11" height="11" class="' + R + '"/><path d="M25 5 31 25H19Z" class="' + Y + '"/><path d="M3 29h26" class="' + S + '"/>'),
    emblem: svg('<circle cx="11" cy="11" r="7" class="' + B + '"/><rect x="4" y="17" width="11" height="11" class="' + R + '"/><path d="M25 5 31 25H19Z" class="' + Y + '"/><path d="M3 29h26" class="' + S + '"/>'),
    learning: svg('<path d="M3 9h11v16H3z" class="' + P + ' ' + S + '"/><path d="M16 9h11v16H16z" class="' + P + ' ' + S + '"/><path d="M14 8h4" class="' + S + '"/><rect x="6" y="12" width="5" height="2" class="' + R + '"/><circle cx="21.5" cy="18" r="3" class="' + B + '"/><path d="M3.5 28h25" class="' + S + '"/>'),
    wordlist: svg('<circle cx="7" cy="7" r="3" class="' + B + '"/><path d="M13 7h14M3 15h24M3 23h24" class="' + S + '"/><rect x="4" y="19" width="7" height="7" class="' + R + '"/><path d="M17 27l4-8 4 8Z" class="' + Y + '"/><path d="M13 27h1" class="' + S + '"/>'),
    pool: svg('<rect x="3" y="16" width="26" height="11" class="' + P + ' ' + S + '"/><rect x="6" y="6" width="8" height="8" class="' + R + '"/><circle cx="19.5" cy="10" r="4" class="' + B + '"/><path d="M6 21h20M6 24h9" class="' + S + '"/>'),
    today: svg('<rect x="4" y="6" width="24" height="22" rx="1" class="' + P + ' ' + S + '"/><path d="M4 12h24M9 3v6M23 3v6" class="' + S + '"/><circle cx="12.5" cy="20" r="3.5" class="' + Y + '"/><path d="M18.5 18h5M18.5 23h5" class="' + S + '"/>'),
    pack: svg('<rect x="3" y="6" width="26" height="20" rx="1" class="' + P + ' ' + S + '"/><path d="M3 7l13 10L29 7" class="' + S + '"/><circle cx="9" cy="21" r="2.2" class="' + B + '"/><rect x="14" y="19" width="4.5" height="4.5" class="' + R + '"/><path d="M21 24l3-5 3 5Z" class="' + Y + '"/>'),
    review: svg('<path d="M25 8A10.5 10.5 0 1 0 27 19" class="' + S + '" stroke-width="2"/><path d="M25 3v6h-6" class="' + S + '" stroke-width="2"/><rect x="12" y="12" width="8" height="8" class="' + R + '"/><circle cx="12" cy="12" r="1.8" class="' + B + '"/>'),
    practice: svg('<path d="M5 27l3-9L24 3l5 5-15 16Z" class="' + P + ' ' + S + '"/><path d="M8 18l5 5M19 8l5 5" class="' + S + '"/><path d="M5 27l6-2-4-4Z" class="' + R + '"/><path d="M3 30h26" class="' + S + '"/>'),
    random: svg('<rect x="5" y="5" width="22" height="22" rx="3" class="' + P + ' ' + S + '"/><circle cx="11" cy="11" r="2" class="' + B + '"/><circle cx="21" cy="11" r="2" class="' + R + '"/><circle cx="16" cy="16" r="2" class="' + Y + '"/><circle cx="11" cy="21" r="2" class="' + R + '"/><circle cx="21" cy="21" r="2" class="' + B + '"/>'),
    free: svg('<path d="M16 4l12 22H4Z" class="' + P + ' ' + S + '"/><path d="M16 11v7" class="' + S + '"/><circle cx="16" cy="21" r="1.3" class="' + R + '"/><path d="M11 9l5-5 5 5" class="' + B + '"/>'),
    settings: svg('<path d="M4 9h24M4 16h24M4 23h24" class="' + S + '"/><rect x="8" y="6" width="6" height="6" class="' + R + '"/><circle cx="20" cy="16" r="3.4" class="' + B + '"/><rect x="12" y="20" width="6" height="6" class="' + Y + '"/>'),
    calendar: svg('<rect x="4" y="6" width="24" height="22" rx="1" class="' + P + ' ' + S + '"/><path d="M4 12h24M9 3v6M23 3v6M9 18h3M15 18h3M21 18h3M9 23h3M15 23h3" class="' + S + '"/><rect x="15" y="17" width="3" height="3" class="' + R + '"/>'),
    grammar: svg('<path d="M4 28h24M6 28V13M12 28V13M20 28V13M26 28V13M3 13h26L16 4Z" class="' + S + '"/><circle cx="16" cy="17" r="3.2" class="' + Y + '"/><rect x="8.5" y="20" width="3" height="5" class="' + B + '"/>'),
    reading: svg('<path d="M4 8c4-2 8-2 11 1v18c-3-3-7-3-11-1Z" class="' + P + ' ' + S + '"/><path d="M28 8c-4-2-8-2-11 1v18c3-3 7-3 11-1Z" class="' + P + ' ' + S + '"/><circle cx="23" cy="16" r="3" class="' + B + '"/><path d="M7 13h5M7 17h5M7 21h4" class="' + S + '"/>'),
    ai: svg('<path d="M16 3l4 9 9 4-9 4-4 9-4-9-9-4 9-4Z" class="' + P + ' ' + S + '"/><circle cx="16" cy="16" r="3.2" class="' + R + '"/><circle cx="6" cy="6" r="2" class="' + B + '"/><circle cx="26" cy="26" r="2" class="' + Y + '"/>'),
    listening: svg('<path d="M4 12h6l7-6v20l-7-6H4Z" class="' + P + ' ' + S + '"/><path d="M22 10a8 8 0 0 1 0 12M26 6a13 13 0 0 1 0 20" class="' + S + '"/><circle cx="22" cy="16" r="2" class="' + R + '"/>'),
    recent: svg('<rect x="5" y="5" width="22" height="22" rx="2" class="' + P + ' ' + S + '"/><circle cx="16" cy="16" r="8" class="' + S + '"/><path d="M16 10v6l4 3" class="' + S + '"/><circle cx="16" cy="16" r="1.7" class="' + R + '"/>'),
    books: svg('<rect x="3" y="7" width="7" height="21" class="' + R + '"/><rect x="12" y="4" width="7" height="24" class="' + B + '"/><path d="M21 9l7 2-5 17-7-2Z" class="' + Y + '"/><path d="M3 29h26" class="' + S + '"/>')
  };

  var BACKDROP_SVG =
    '<svg class="de-backdrop-geo" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.5">' +
        '<path d="M0 150h1440M0 300h1440M0 450h1440M0 600h1440M0 750h1440M120 0v900M240 0v900M360 0v900M480 0v900M600 0v900M720 0v900M840 0v900M960 0v900M1080 0v900M1200 0v900M1320 0v900" class="de-bg-grid"/>' +
        '<circle cx="1180" cy="180" r="190" class="de-bg-circle"/>' +
        '<circle cx="1180" cy="180" r="110" class="de-bg-circle de-bg-thin"/>' +
        '<rect x="60" y="630" width="220" height="220" class="de-bg-square"/>' +
        '<path d="M720 680L860 900H580Z" class="de-bg-triangle"/>' +
        '<path d="M0 900L520 380M990 900L1440 450" class="de-bg-bar"/>' +
        '<circle cx="180" cy="250" r="34" class="de-bg-dot de-bg-fill-blue"/>' +
        '<rect x="760" y="90" width="64" height="64" class="de-bg-fill-red de-bg-square-fill"/>' +
        '<path d="M1040 680h120v120Z" class="de-bg-fill-yellow de-bg-triangle-fill"/>' +
      '</g>' +
    '</svg>';
  var SQUARE_MOTIF = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="3.2" fill="currentColor"/></svg>';
  var BAR_MOTIF = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7h16v2H2zM2 12h10v2H2z" fill="currentColor"/></svg>';
  var TRI_MOTIF = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7 14H3Z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

  /* 每本德语词书共用的常用短语。只展示经项目整理的中文，并核对其短语
     形式确实出现在 @langle/de 的原短语数据中；不把机器提取的全部搭配
     直接当成可靠释义。 */
  var COMMON_PHRASES = [
    ['Guten Morgen', '早上好'],
    ['Guten Tag', '你好（白天问候）'],
    ['Guten Abend', '晚上好'],
    ['Gute Nacht', '晚安'],
    ['Wie geht es dir?', '你好吗？（对熟人、朋友）'],
    ['Wie geht es Ihnen?', '您好吗？（礼貌称呼）'],
    ['Wie heißen Sie?', '您叫什么名字？'],
    ['Ich heiße …', '我叫……'],
    ['Ich habe Hunger.', '我饿了。'],
    ['Ich liebe dich.', '我爱你。'],
    ['Ich verstehe nicht.', '我不明白。'],
    ['Ich habe eine Frage.', '我有一个问题。'],
    ['Ich spreche kein Deutsch.', '我不会说德语。'],
    ['Wie spät ist es?', '现在几点了？'],
    ['Ich habe mich verlaufen.', '我迷路了。'],
    ['Wie bitte?', '请再说一遍？'],
    ['Danke schön.', '非常感谢。'],
    ['Vielen Dank.', '非常感谢。'],
    ['Vielen lieben Dank.', '非常感谢。'],
    ['Bitte schön.', '不客气。'],
    ['Keine Ursache.', '不客气。'],
    ['Kein Problem.', '没问题。'],
    ['Es tut mir leid.', '很抱歉。'],
    ['Gern geschehen.', '不客气，乐意效劳。'],
    ['Auf Wiedersehen.', '再见。'],
    ['Guten Appetit!', '祝您胃口好！'],
    ['Zum Wohl!', '干杯！'],
    ['Alles klar.', '好的，明白了。'],
    ['Auf jeden Fall.', '当然；无论如何。'],
    ['Auf keinen Fall.', '绝不；绝对不行。'],
    ['Ich möchte …', '我想要……']
  ];

  function buildPhraseEntries(entries) {
    var sources = {}, existing = {}, out = {};
    Object.keys(entries || {}).forEach(function (head) {
      var e = entries[head] || {};
      if (e.w) existing[foldAnswer(e.w)] = true;
      (e.ph || []).forEach(function (pair) {
        if (pair && pair[0]) sources[foldAnswer(pair[0])] = true;
      });
    });
    COMMON_PHRASES.forEach(function (pair, index) {
      var text = pair[0], zh = pair[1];
      var sourceKey = foldAnswer(text.replace(/[.!?…]+$/g, ''));
      if (!zh || !sources[sourceKey] || existing[foldAnswer(text)]) return;
      existing[foldAnswer(text)] = true;
      out['@common-phrase/' + index] = {
        w: text, ipa: '', pos: 'phrase', lv: '日常短语', m: zh, means: [['短语', zh]],
        ex: [], ph: [], syn: [], forms: {}, formsKind: 'other', formsNote: '该词性无活用',
        formsProvenance: '', reviewStatus: 'project-authored',
        provenance: '来源：DeepSpace 常用短语补充；短语形式与 @langle/de 原短语数据核对，中文为项目整理。'
      };
    });
    return out;
  }

  function compileWords(data) {
    var entries = data.entries || {};
    var phraseEntries = buildPhraseEntries(entries);
    var phraseHeads = Object.keys(phraseEntries);
    var words = {};
    var allWords = [];
    var allSet = {};
    (data.books || []).forEach(function (book) {
      var list = [];
      (book.words || []).concat(phraseHeads).forEach(function (head) {
        var src = entries[head] || phraseEntries[head];
        if (!src) throw new Error('German content: missing entry ' + head);
        var extra = {
          uk: src.ipa || '',
          us: src.ipa || '',
          means: src.means || [],
          ex: src.ex || [],
          ph: src.ph || [],
          forms: src.forms || {},
          formsKind: src.formsKind || '',
          formsProvenance: src.formsProvenance || '',
          provenance: src.provenance || '',
          license: src.license || (data.license && data.license.dataset) || '',
          reviewStatus: src.reviewStatus || 'unreviewed',
          fieldProvenance: src.fieldProvenance || null
        };
        if (src.syn && src.syn.length) extra.syn = src.syn;
        var item = { w: src.w, ipa: src.ipa || '', uk: src.ipa || '', us: src.ipa || '', m: src.m || '', pos: src.pos || '', lv: src.lv || '', extra: extra };
        list.push(item);
        if (!allSet[src.w]) { allSet[src.w] = true; allWords.push(item); }
      });
      words[book.id] = list;
    });
    return { words: words, allWords: allWords };
  }

  function normalize(s, opts) {
    var out = String(s == null ? '' : s).normalize('NFC').replace(/\u00A0/g, ' ');
    if (!opts || opts.trim !== false) out = out.replace(/^\s+|\s+$/g, '');
    return out;
  }
  // Shared comparison rules for German answers (also documented in runtime.js
  // and tests/test_word_judge_rules.js):
  //   * case is ignored (Haus = haus = HAUS);
  //   * ä ö ü ß are distinct letters: umlauts are NOT stripped (über ≠ uber) and
  //     ß is NOT folded to ss (Straße ≠ Strasse), while ẞ folds to ß like any
  //     uppercase letter (STRAẞE = Straße);
  //   * typographic apostrophes / common hyphens are unified with ' and -;
  //   * NBSP becomes a space, whitespace runs collapse to one ASCII space and
  //     are trimmed. Optional spellings (e.g. Swiss "Strasse") are passed as
  //     accepted variants rather than hard-coded here.
  var APOSTROPHES_RE = /[\u2018\u2019\u02BC\u2032]/g;
  var HYPHENS_RE = /[\u2010\u2011\u2012\u2013\u2014\u2212]/g;
  function canonTypography(s) {
    return s.replace(APOSTROPHES_RE, "'").replace(HYPHENS_RE, '-');
  }
  function foldAnswer(input) {
    var s = String(input == null ? '' : input).normalize('NFC').replace(/\u00A0/g, ' ');
    return canonTypography(s).toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function singleUnit(a) {
    var s = String(a == null ? '' : a);
    if (/^\s+$/.test(s)) return ' ';
    return canonTypography(s.normalize('NFC').replace(/\u00A0/g, ' ')).toLowerCase();
  }
  function charEquals(a, b) { return singleUnit(a) === singleUnit(b); }
  function matches(a, b) {
    var x = foldAnswer(a), y = foldAnswer(b);
    return x !== '' && x === y;
  }
  var WORD_RE = /[A-Za-zÄÖÜäöüßẞ]+(?:[-’'][A-Za-zÄÖÜäöüßẞ]+)*/g;
  var LETTER_RE = /[^A-Za-zÄÖÜäöüßẞ]+/g;

  function tokenize(text, headword) {
    var s = String(text == null ? '' : text);
    var target = normalize(headword).toLowerCase();
    var out = [];
    var last = 0;
    var m;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(s))) {
      if (m.index > last) out.push({ text: s.slice(last, m.index), word: false, matched: false });
      var w = m[0];
      out.push({ text: w, word: true, matched: !!target && w.toLowerCase() === target });
      last = m.index + w.length;
    }
    if (last < s.length) out.push({ text: s.slice(last), word: false, matched: false });
    return out;
  }

  function build(data) {
    var compiled = compileWords(data);
    var books = (data.books || []).map(function (b) {
      var isExtension = b.kind === 'extension';
      return {
        id: b.id, name: b.name, cat: b.cat || '', desc: b.desc || '', total: compiled.words[b.id].length,
        kind: isExtension ? 'extension' : 'book',
        kindLabel: b.kindLabel || (isExtension ? '拓展' : '教材'),
        isBook: !isExtension,
        isExtension: isExtension,
        source: b.source || ''
      };
    });
    var license = data.license || {};
    var grammarBooks = (data.grammarBooks || []).map(function (b) {
      return { id: b.id, name: b.name, stage: b.stage || '', desc: b.desc || '', topics: b.topics || [] };
    });
    var readingBooks = (data.readingBooks || []).map(function (b) {
      return { id: b.id, name: b.name, stage: b.stage || '', desc: b.desc || '', articles: b.articles || [] };
    });
    var grammarAll = [];
    var readingsAll = [];
    grammarBooks.forEach(function (b) { b.topics.forEach(function (t) { grammarAll.push(t); }); });
    /* Original B2/C1 extension books (project drafts, separate provenance). */
    var ext = (root.DSGrammarExtensions || {}).de;
    if (ext && Array.isArray(ext.topics) && ext.topics.length) {
      var extraGrammar = ext.topics.map(function (t) {
        var item = Object.assign({ reviewed: false, kind: 'grammar' }, t);
        if (t.quiz) {
          item.quiz = Object.assign({}, t.quiz, { type: 'choice',
            prompt: t.quiz.question || t.quiz.prompt || '', answerNumber: t.quiz.answerNumber });
        }
        return item;
      });
      extraGrammar.forEach(function (t) { grammarAll.push(t); });
      (ext.books || []).forEach(function (b) {
        grammarBooks.push({ id: b.id, name: b.name, stage: b.stage || '', desc: b.desc || '',
          level: b.level || '', extended: true, originalDraft: true,
          topics: extraGrammar.filter(function (t) { return t.book === b.id; }) });
      });
    }
    readingBooks.forEach(function (b) { b.articles.forEach(function (a) { readingsAll.push(a); }); });
    /* Shared reading-page builds its click-lookup dictionary from C.groups[].words.
       Reuse the compiled records so IPA, senses, examples, forms, phrases and
       synonyms shown in the word card match the word module exactly. */
    var lookupWords = [];
    Object.keys(data.entries || {}).forEach(function (head) {
      var e = data.entries[head];
      var firstEx = (e.ex && e.ex[0]) || [];
      var zh = (e.means || []).map(function (m) { return m[1]; }).filter(Boolean).join('；');
      lookupWords.push({
        text: e.w || (head ? head.charAt(0).toUpperCase() + head.slice(1) : ''),
        roman: e.ipa || '', zh: zh, means: e.means || [], pos: e.pos || '', posDetail: e.posDetail || [],
        forms: e.forms || {}, formsKind: e.formsKind || '', formsNote: e.formsNote || '',
        formsProvenance: e.formsProvenance || '',
        ph: e.ph || [], syn: e.syn || [],
        example: firstEx[0] || '', example_zh: firstEx[1] || '',
        source: '来源与许可见「特别鸣谢」。'
      });
    });
    var readGroups = [{ id: 'all', name: '德语词库', words: lookupWords }];
    return {
      language: 'de',
      displayName: 'Deutsch',
      nativeName: 'Deutsch',
      direction: 'ltr',
      license: license,
      labels: {
        title: '德语',
        bookPicker: '选择德语词书',
        today: '今日学习',
        practice: '练习',
        posMissing: '词性：未收录（待补）',
        posShort: '词性待补',
        missingExt: '',
        missingEx: '',
        missingPh: '',
        missingSyn: '',
        missingMeaning: '释义未收录（待补）',
        translationMissing: '翻译：未收录（待补）',
        explicitMissing: false,
        spellingInputAria: '德语拼写输入框，请用真实键盘与系统输入法输入',
        composingHint: '输入法合成中…确认上屏后自动判定，合成期间不会判错',
        spellInputHint: '请输入德语词条，注意 ä ö ü ß 等字母（大小写不区分）；输入法合成期间不判错',
        spellActionHint: '用真实键盘或系统输入法输入，注意变音字母 ä ö ü ß；确认上屏后自动判定',
        spellPrompt: '中 → 德 · 输入德语词条，注意 ä ö ü ß（大小写不区分）',
        spellPromptLong: '看中文释义（可听读音），用真实键盘或系统输入法写出德语词条',
        translateBadge: '德 → 中',
        spellBadge: '中 → 德',
        translatePrompt: '德 → 中 · 选中后立即显示对错与答案',
        translateDesc: '看德语词条，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
        spellDesc: '看中文释义（可听读音），用真实键盘或系统输入法写出德语词条；合成期间不判错，确认上屏后自动判定，大小写不区分，变音字母 ä ö ü ß 须准确。',
        translateShort: '德 → 中，4 选 1，选中即显示答案。',
        spellShort: '中 → 德，使用真实键盘或系统输入法输入。',
        spellingTarget: '德语',
        searchPlaceholder: '搜索德语词条、音标或中文…',
        bookLibraryNote: '德语词库：来源与许可见「特别鸣谢」。',
        phrasesTitle: '短语 / 搭配',
        wordCardPhonTitle: '标准德语 IPA + 点读',
        wordCardPhonNote: '标准德语 IPA · 点读使用浏览器德语语音（de-DE）。',
        phoneticNote: '标准德语 IPA · 开放许可德语词库。',
        spellWrong: '下划线处有误（注意 ä ö ü ß，大小写不区分），请按 Backspace 修改',
        wrongHint: '下划线处有误（注意 ä ö ü ß，大小写不区分），请按 Backspace 修改',
        correct: '拼写正确',
        wrong: '拼写有误',
        source: '内容来源',
        audioUnavailable: '发音服务暂不可用，请稍后再试',
        audioUnsupported: '当前浏览器不支持语音播放',
        audioBrowserTts: '浏览器语音（德语 de-DE，实际音色取决于系统语音）',
        bookNote: '来源与许可见「特别鸣谢」；学习进度保存在本机。',
        grammar: {
          title: '语法学习', sub: '按教材循序渐进：先读讲解与例句，再做即时巩固。', shelf: '语法书架', shelfSub: '与单词、阅读共用当前德语教材。',
          open: '进入教材', current: '当前教材', topics: '知识点', lessons: '条语法', viewed: '已看', learned: '已学', wrong: '错题', unlearned: '未学',
          lesson: '讲解', examples: '例 句', quiz: '即时巩固', answerHint: '请选择一个答案', submit: '提交答案', next: '下一题', finish: '完成练习',
          correct: '回答正确', wrongAns: '回答有误', answer: '正确答案', explain: '解析', source: '内容来源', licensed: '项目原创德语语法草稿 · CC BY 4.0',
          missingBlock: '该内容块尚未收录（待补）', unsupported: '当前版本暂不支持此题型（待补）', noOptions: '选项未收录（待补）',
          today: '今日练习', review: '到期复习', free: '自由练习', wrongBook: '错题重练', start: '开始练习', startToday: '开始今日练习', startReview: '复习到期知识点', startWrong: '重练错题', startFree: '自由练习全部',
          practice: '练习', backBook: '返回教材', exit: '退出练习', progress: '第 {a} / {b} 题', leaveTitle: '练习还在进行中', leaveText: '现在离开会保留作答进度，回来可从当前题继续。', leaveStay: '继续练习', leaveConfirm: '确认离开',
          summary: '练习小结', accuracy: '正确率', answered: '已答', correctCount: '答对', learnedTotal: '累计已学', wrongThisRound: '本轮错题', allCorrect: '全部答对', retryWrong: '重练本轮错题', backToBook: '回到教材', noWrong: '本轮没有错题。', emptyTitle: '这里暂时空着', emptyToday: '今天的语法练习已经完成。', emptyReview: '目前没有到期需要复习的语法点。', emptyWrong: '还没有错题，先去教材里看一课吧。', emptyFree: '当前教材暂无可练习内容。',
          freePick: '选择要练习的知识点', selectAll: '全选', clearAll: '清空', selected: '已选 {n} 项', startedFree: '开始自由练习', noSelect: '请至少选择一个知识点',
          todayRule: '今日新学按目录顺序取前 {n} 个未学知识点；完成练题后自动标记。', todayDone: '今日已完成', dueRule: '已学且到期（间隔 1 / 3 / 7 天，之后逐步拉长）的知识点。', wrongRule: '所有答错过的知识点都在这里，答对一次重练后可移出。',
          status: '状态', markLearned: '标记已学', unmark: '取消已学', markTip: '手动标记不会覆盖你的练习记录。', manual: '手动', auto: '练习',
          view: '已看', none: '未学', contentNote: '来源与许可请看「全局设置 → 特别鸣谢」。', ariaNav: '德语语法导航', ariaShelf: '语法书架', ariaTopics: '知识点目录'
        },
        reading: {
          title: '阅读', sub: '选一篇短文，听读、点词、选句解析，再用一道理解题检查理解。', shelf: '阅读书架', shelfSub: '与单词、语法共用当前德语教材。',
          open: '开始阅读', articles: '篇阅读', article: '文章', sentences: '句', minutes: '约 {n} 分钟',
          original: '原文', bilingual: '双语', translation: '译文', fontSize: '字号', small: '小', medium: '中', large: '大',
          playAll: '朗读全文', playSelected: '朗读所选', pause: '暂停', resume: '继续', stop: '停止', listen: '朗读这句话', selectedCount: '已选 {n} 句', clearSel: '取消选择',
          parse: '解析这句话', parsing: '正在解析这句话…', parseTitle: '句子解析', parseHint: '点击任意句子，或选择多句后逐句查看译文与结构提示。', translationLabel: '译文', structure: '结构', points: '知识点', evidence: '原句定位',
          structureNote: '德语句子中变位动词通常位于第二位，从句中位于句末；这里是规则提示，不是逐词语法标注。', pointsNote: '规则提示：结合变位动词位置、格与句意理解，具体用法请以语法页和教师讲解为准。',
          ruleTipSource: '自动规则提示', builtin: '项目原创内容', unreviewed: '开放许可', translationPending: '译文未收录（待补）', noTranslation: '这一页暂无译文（待补）', missingExplain: '解析未收录（待补）',
          lookup: '点词查看', lookupLoading: '查询中…', lookupMissing: '未收录（待补）', lookupFail: '查词失败，请稍后再试', lookupHint: '点击原文中的德语词语，查看读音、词性与释义。', lookupSource: '词条来源与许可见「特别鸣谢」。', close: '关闭', lookupTitle: '词语卡片', reading: '读音', meaning: '释义', pos: '词性', forms: '词形变化', examples: '例句', lookupNoWord: '未找到对应词条（未收录）',
          comprehension: '理解题', submitAnswer: '提交答案', answerHint: '选好后提交，立即查看正误、正确答案与原句依据', correct: '回答正确', wrongAns: '回答有误', correctAnswer: '正确答案', evidenceTitle: '依据定位', explain: '解析', retryQuestion: '再答一次', nextArticle: '下一篇', prevArticle: '上一篇', backShelf: '返回阅读书架', questionMissing: '本篇理解题未收录（待补）', optionsMissing: '选项未收录（待补）',
          answeredState: '已答对', wrongState: '待复习', unreadState: '未读', reviewedState: '已读', progress: '已读 {a} / {b}', vocabBack: '{n} 个词已加入复习词本', vocabSaved: '加入生词本', vocabSavedDone: '已加入生词本', wrongBack: '理解题已回流错题，可在阅读页再次重练',
          stopOnLeave: '离开本页会停止正在播放的朗读。', audioFallback: '系统朗读不可用时请检查声音输出与 de-DE 语音；页面不会改用英语语音。', source: '内容来源', licensed: '项目原创德语阅读草稿 · CC BY 4.0', emptyTitle: '这篇阅读暂未收录', emptyBody: '当前教材下暂时没有可用文章（待补）。', ariaShelf: '阅读书架', ariaArticleList: '文章目录', ariaTools: '阅读工具栏', ariaText: '文章正文'
        },
        autoPronounce: false
      },
      pos: {
        labels: {
          noun: '名词', verb: '动词', adj: '形容词', adv: '副词',
          conj: '连词', prep: '介词', pron: '代词', num: '数词', interj: '感叹词', part: '语气词',
          phrase: '短语', abbr: '缩写'
        },
        colors: {
          noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)',
          adv: 'var(--pos-adv)', conj: 'var(--pos-other)', prep: 'var(--pos-other)',
          pron: 'var(--pos-other)', num: 'var(--pos-other)', interj: 'var(--pos-other)', part: 'var(--pos-other)'
        },
        order: ['noun', 'verb', 'adj', 'adv', 'prep', 'conj', 'pron', 'num', 'part', 'interj', 'phrase', 'abbr']
      },
      levels: { '入门': 1, '基础': 2, '进阶': 3 },
      phonetics: {
        modes: ['ipa'],
        variants: [{ key: 'ipa', tag: 'de-DE', short: 'IPA', speechLabel: '标准德语读音' }],
        variantLabels: { ipa: '标准德语 IPA' },
        modeLabels: { ipa: '标准德语' },
        missingLabel: '音标未收录',
        isRomanization: false
      },
      forms: {
        labels: [
          ['plural', '复数（Plural）'],
          ['genitive', '第二格（Genitiv）'],
          ['dative', '第三格（Dativ）'],
          ['accusative', '第四格（Akkusativ）'],
          ['thirdPerson', '现在时第三人称单数'],
          ['past', '过去时（Präteritum）'],
          ['perfect', '完成时（Perfekt）'],
          ['imperative', '命令式（Imperativ）'],
          ['comparative', '比较级（Komparativ）'],
          ['superlative', '最高级（Superlativ）']
        ],
        generated: function () { return []; }
      },
      tokens: {
        variants: function (headword) {
          var s = normalize(headword);
          return new Set(s ? [s] : []);
        },
        phraseKey: function (text) {
          return (foldAnswer(text).match(/[a-z\u00e4\u00f6\u00fc\u00df]+(?:-[a-z\u00e4\u00f6\u00fc\u00df]+)*/g) || []).join(' ');
        },
        phraseForms: function (headword, extraForms) {
          var out = new Set(), self = this;
          [headword].concat(Array.isArray(extraForms) ? extraForms : []).forEach(function (value) {
            var key = self.phraseKey(value);
            if (key && key.indexOf(' ') > 0) out.add(key);
          });
          return Array.from(out);
        },
        tokenize: tokenize,
        cleanLookupWord: function (s) { return String(s == null ? '' : s).replace(LETTER_RE, ''); }
      },
      input: {
        nativeTextInput: true,
        overlay: true,
        acceptsComposition: true,
        normalize: normalize,
        fold: foldAnswer,
        matches: matches,
        charEquals: charEquals,
        analyze: null
      },
      speech: { defaultTag: 'de-DE', sentenceTag: 'de-DE', voiceHint: 'de-DE' },
      activity: { language: 'de', label: '德语' },
      runtime: {
        standalone: true,
        storageKey: 'ds-word-module-de-v1',
        defaultBook: 'de-a1',
        books: (data.books || []).filter(function (b) { return b.kind !== 'extension'; }).map(function (b) { return b.id; }),
        extensions: (data.books || []).filter(function (b) { return b.kind === 'extension'; }).map(function (b) { return b.id; }),
        perDay: 5,
        reviewTotal: 20
      },
      content: {
        books: books,
        words: compiled.words,
        allWords: compiled.allWords,
        groups: readGroups,
        grammar: grammarAll,
        readings: readingsAll,
        grammarBooks: grammarBooks,
        readingBooks: readingBooks,
        licenses: license,
        provenance: license.provenance || '',
        catalog: {
          textbooks: books.filter(function (b) { return b.isBook; }).map(function (b) { return b.id; }),
          extensions: books.filter(function (b) { return b.isExtension; }).map(function (b) { return b.id; }),
          defaultBook: 'de-a1'
        }
      },
      theme: {
        id: 'bauhaus-berlin',
        name: '包豪斯 · 柏林几何',
        iconLabels: {
          default: '包豪斯几何徽记（圆、方、三角）',
          emblem: '包豪斯几何徽记（圆、方、三角）',
          learning: '单词学习 · 几何书页',
          wordlist: '词表 · 圆、方与横线',
          pool: '词池 · 收纳盒与几何块',
          today: '今日学习 · 日历与太阳',
          pack: '今日词卡 · 几何信封',
          review: '复习 · 环形箭头与方块',
          practice: '练习 · 铅笔与三角',
          random: '随机练习 · 几何骰子',
          free: '自由练习 · 三角与火花',
          settings: '学习设置 · 滑块与方块',
          calendar: '学习日历 · 网格日历',
          grammar: '语法 · 柱式与圆',
          reading: '阅读 · 书页与圆',
          ai: 'AI 助手 · 星形与圆点',
          listening: '听力 · 三角形声波',
          recent: '最近学习 · 时钟与网格',
          books: '词书 · 三本几何书脊'
        },
        icons: ICONS,
        backdropSvg: BACKDROP_SVG,
        petals: [
          { x: 5, delay: 0, size: 10, duration: 27, svg: SQUARE_MOTIF },
          { x: 19, delay: 8, size: 8, duration: 32, svg: BAR_MOTIF },
          { x: 37, delay: 15, size: 9, duration: 29, svg: TRI_MOTIF },
          { x: 58, delay: 5, size: 7, duration: 35, svg: SQUARE_MOTIF },
          { x: 76, delay: 12, size: 9, duration: 30, svg: BAR_MOTIF },
          { x: 93, delay: 3, size: 8, duration: 33, svg: TRI_MOTIF }
        ],
        openingTiers: {
          a: { c1: '#b8402e', c2: '#e08a6a', c3: '#f7e6c8', rim: '#f1cf9f', rgb: '184,64,46' },
          b: { c1: '#2e6089', c2: '#7fa8c4', c3: '#eef2e8', rim: '#cfe0ea', rgb: '46,96,137' },
          c: { c1: '#c4902a', c2: '#e8c477', c3: '#fbf1d3', rim: '#f3dfae', rgb: '196,144,42' }
        }
      }
    };
  }

  if (typeof root.__DS_DE_CONTENT__ !== 'object' || !root.__DS_DE_CONTENT__) {
    throw new Error('German content bundle is not loaded');
  }
  var adapter = build(root.__DS_DE_CONTENT__);
  FW.languages.register('de', adapter);
  root.DSDeAdapter = adapter;
})(typeof window !== 'undefined' ? window : globalThis);
