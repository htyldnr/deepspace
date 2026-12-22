/*
 * Japanese language pack + sakura-torii theme.
 * Shared pages, state machines and runtimes are reused unchanged. This file only
 * supplies Japanese labels, input rules, licensed content and theme resources.
 * Content is decoded from the generated ja-content.js bundle (CC BY-SA 4.0).
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW || !FW.runtime) throw new Error('DSFramework runtime is not loaded');

  var TORII_BODY =
    '<path d="M3.5 6.2c3.1 1.2 5.9 1.5 8.5 1.5s5.4-.3 8.5-1.5"/>' +
    '<path d="M5 8.7h14M7.4 8.7l-.8 11.1M16.6 8.7l.8 11.1"/>' +
    '<path d="M9.4 12.4h5.2M9.6 12.4v3.1M14.4 12.4v3.1"/>';
  var SUN = '<circle cx="12" cy="13.6" r="3.4" class="ja-sun"/>';
  var PETAL = '<path d="M12 5.7c2.1-1.4 3-3.8 2.3-4.9-.5-.8-1.8-.5-2.6.7-.4-1.7-1.7-2.2-2.4-1.2-.8 1.3.4 3.5 2.7 5.4Z" class="ja-blossom"/>';

  function svg(body, extraClass) {
    return '<svg class="ja-motif ' + (extraClass || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  var ICONS = {
    default: svg(SUN + TORII_BODY),
    torii: svg(SUN + TORII_BODY),
    learning: svg(
      '<path d="M1.9 6.4c3.5 1.3 6.5 1.6 10.1 1.6s6.6-.3 10.1-1.6" stroke-width="2"/>' +
      '<path d="M4.5 9.2h15M6.8 9.2 5.9 21M17.2 9.2l.9 11.8"/>' +
      '<path d="M9.3 12.2h5.4M9.8 12.2v4.2"/>' +
      '<circle cx="12" cy="14.1" r="1.7" class="ja-sun"/>'
    ),
    today: svg(
      '<circle cx="17.9" cy="5.5" r="2.6" class="ja-sun"/>' +
      '<path d="M2.5 7.2c3.3 1.1 6.2 1.4 9.5 1.4s6.2-.3 9.5-1.4" stroke-width="1.9"/>' +
      '<path d="M5 10h14M7.2 10l-.7 10.3M16.8 10l.7 10.3"/>' +
      '<path d="M12 17.5v2.8M10.7 19.2h2.6"/>'
    ),
    pack: svg(
      '<circle cx="12" cy="12" r="10.1" stroke-width="1.1" opacity=".55"/>' +
      '<circle cx="12" cy="12" r="8.5" stroke-width=".7" stroke-dasharray="1.3 1.7" opacity=".55"/>' +
      '<path d="M5.6 7.9c4 1.1 8.8 1.1 12.8 0" stroke-width="1.7"/>' +
      '<path d="M7 10.1h10M8.8 10.1l-.5 7.6M15.2 10.1l.5 7.6"/>' +
      '<circle cx="12" cy="13.3" r="1.35" class="ja-sun"/>' +
      '<path d="M12 14.7v3.1"/>'
    ),
    review: svg(
      '<path d="M18.7 4.6a7.2 7.2 0 1 0 1.7 8.2 5.8 5.8 0 1 1-1.7-8.2Z" class="ja-sun"/>' +
      TORII_BODY
    ),
    practice: svg(
      '<path d="M15.8 3.4l4.8 4.8-8.9 8.9-5.3.5.5-5.3z"/>' +
      '<path d="M13.7 5.5l4.8 4.8M6.4 17.1l-2.9 3.2M3.5 20.3c2.3-.4 3.6-.2 5.1.3"/>'
    ),
    grammar: svg(
      '<path d="M5 4.4h10.3a3.7 3.7 0 0 1 3.7 3.7V20H8.4A3.4 3.4 0 0 1 5 16.6z"/>' +
      '<path d="M5 16.6A3.4 3.4 0 0 1 8.4 13H19M9 8h6M9 10.3h4"/>' +
      '<path d="M13.4 19.6c1-2.5 2.5-3.7 4.6-3.7" class="ja-blossom"/>'
    ),
    reading: svg(
      '<path d="M12 6.2C9.3 4.8 6 4.6 3 5.6v13.2c3-1 6.3-.8 9 .6 2.7-1.4 6-1.6 9-.6V5.6c-3-1-6.3-.8-9 .6Z"/>' +
      '<path d="M12 6.2v13.2M6 9.2c1.3-.2 2.5 0 3.7.5M14.3 9.7c1.2-.5 2.4-.7 3.7-.5"/>' +
      '<path d="M7.5 13c1.1-.1 2.1.2 2.9.7" class="ja-sun"/>'
    ),
    listening: svg(
      '<path d="M4 10v4M8 6.5v11M12 8.5v7M16 4.8v14.4M20 9v6"/>' +
      '<circle cx="12" cy="12" r="10" stroke-width=".8" opacity=".45"/>'
    ),
    ai: svg(
      '<path d="M2.2 8.1c3.4 1.2 6.5 1.5 9.8 1.5s6.4-.3 9.8-1.5" stroke-width="1.9"/>' +
      '<path d="M5 10.8h14M7.1 10.8 6.4 20.5M16.9 10.8l.7 9.7"/>' +
      '<path d="M9.5 13.6h5M12 13.6v3.4"/>' +
      '<path d="M18.6 1.9l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" class="ja-sun"/>'
    )
  };

  var BACKDROP =
    '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" fill="none" stroke="none">' +
      '<defs>' +
        '<radialGradient id="jaSun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e47262" stop-opacity=".32"/><stop offset=".72" stop-color="#ec9b8c" stop-opacity=".17"/><stop offset="1" stop-color="#ec9b8c" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="jaMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6b1a6" stop-opacity="0"/><stop offset="1" stop-color="#d2685c" stop-opacity=".18"/></linearGradient>' +
      '</defs>' +
      '<circle cx="1130" cy="205" r="240" fill="url(#jaSun)"/>' +
      '<circle cx="1130" cy="205" r="112" fill="#d96a58" fill-opacity=".11"/>' +
      '<g stroke="#a94a40" stroke-opacity=".22" stroke-width="12" stroke-linecap="round">' +
        '<path d="M866 588c92-37 183-33 278-9 97 24 182 24 269-9"/>' +
        '<path d="M904 632c91-24 167-20 245 0 90 23 174 20 266-6"/>' +
        '<path d="M985 632l-20 268M1340 628l26 272"/>' +
        '<path d="M1134 668v132M1104 670l-6 130M1164 670l6 130"/>' +
      '</g>' +
      '<g fill="#d46a5f" fill-opacity=".17">' +
        '<path d="M1350 90c-34-27-68-57-82-103 37 23 65 61 82 103Z"/><path d="M1320 80c-54 0-93-4-139-36 49 10 91 15 139 36Z"/>' +
        '<path d="M1238 155c-39-16-76-34-100-76 40 18 75 45 100 76Z"/><path d="M1230 160c-44 17-85 20-131 6 43-4 86-8 131-6Z"/>' +
        '<path d="M1385 255c-31-25-56-52-61-91 26 25 48 61 61 91Z"/><path d="M1372 250c-29 21-55 28-89 24 28-9 57-17 89-24Z"/>' +
      '</g>' +
      '<g fill="#df8378" fill-opacity=".32">' +
        '<ellipse cx="1298" cy="112" rx="10" ry="5" transform="rotate(-32 1298 112)"/><ellipse cx="1350" cy="140" rx="8" ry="4" transform="rotate(18 1350 140)"/>' +
        '<ellipse cx="1227" cy="142" rx="9" ry="4.5" transform="rotate(-55 1227 142)"/><ellipse cx="1370" cy="228" rx="8" ry="4" transform="rotate(40 1370 228)"/>' +
        '<ellipse cx="143" cy="175" rx="9" ry="4" transform="rotate(-30 143 175)"/><ellipse cx="186" cy="142" rx="7" ry="3.5" transform="rotate(20 186 142)"/>' +
      '</g>' +
      '<rect x="0" y="700" width="1440" height="200" fill="url(#jaMist)"/>' +
      '<path d="M0 812c210-45 340 15 540-12s338-52 540-21 260 21 360 5" stroke="#b25a51" stroke-opacity=".1" stroke-width="2"/>' +
    '</svg>';

  var PETAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c4.6-2 7.5-5 5.6-7.3-1.3-1.6-3.7-.2-4.3 2.3C11.9-4.6 9-3 8.4-1.3 7.5.5 9.1 2.1 12 3Z" fill="currentColor"/></svg>';

  function normalize(raw, opts) {
    var s = String(raw == null ? '' : raw).normalize('NFC');
    return (opts && opts.trim === false) ? s : s.trim();
  }
  // Shared comparison rules for Japanese answers (also documented in runtime.js
  // and tests/test_word_judge_rules.js):
  //   * NFC only: no NFKC, no full/half-width folding and no hiragana/katakana
  //     folding (テスト ≠ ﾃｽﾄ ≠ てすと);
  //   * case is kept (ABC ≠ abc); punctuation is significant (「はい」 ≠ はい);
  //   * typographic apostrophes / common hyphens are unified with ' and -;
  //   * whitespace runs (including the ideographic space U+3000) collapse to
  //     one ASCII space and are trimmed; internal space stays significant.
  var APOSTROPHES_RE = /[\u2018\u2019\u02BC\u2032]/g;
  var HYPHENS_RE = /[\u2010\u2011\u2012\u2013\u2014\u2212]/g;
  function canonTypography(s) {
    return s.replace(APOSTROPHES_RE, "'").replace(HYPHENS_RE, '-');
  }
  function foldAnswer(input) {
    return canonTypography(String(input == null ? '' : input).normalize('NFC')).replace(/\s+/g, ' ').trim();
  }
  function matches(input, target) {
    var x = foldAnswer(input), y = foldAnswer(target);
    return x !== '' && x === y;
  }
  function singleUnit(a) {
    var s = String(a == null ? '' : a);
    if (/^\s+$/.test(s)) return ' ';
    return canonTypography(s.normalize('NFC'));
  }
  function charEquals(a, b) { return singleUnit(a) === singleUnit(b); }
  function tokenize(text, headword) {
    var src = String(text == null ? '' : text), hw = String(headword || '');
    if (!hw) return [{ text: src, word: false, matched: false }];
    var out = [], last = 0, at = src.indexOf(hw);
    while (at !== -1) {
      if (at > last) out.push({ text: src.slice(last, at), word: false, matched: false });
      out.push({ text: hw, word: true, matched: true });
      last = at + hw.length;
      at = src.indexOf(hw, last);
    }
    if (last < src.length) out.push({ text: src.slice(last), word: false, matched: false });
    return out;
  }

  function build(data) {
    var groups = data.vocabulary || [];
    var books = [], words = {}, sources = [];
    var allWords = [], allLevel = [];
    groups.forEach(function (g) {
      var level = String(g.group || '').match(/N[1-5]/);
      level = level ? level[0] : '入门';
      (g.words || []).forEach(function (x) {
        var item = {
          w: x.text, uk: x.roman || '', us: '', m: x.zh || '释义未收录（待补）',
          pos: x.pos || '', lv: level,
          extra: {
            ex: x.example ? [[x.example, x.example_zh || '翻译：未收录（待补）']] : [],
            ph: Array.isArray(x.ph) ? x.ph : [], syn: Array.isArray(x.syn) ? x.syn : [],
            means: Array.isArray(x.means) && x.means.length ? x.means : null,
            kana: x.kana || '',
            posDetail: Array.isArray(x.posDetail) ? x.posDetail : [],
            exampleEn: x.en || '',
            forms: x.forms && typeof x.forms === 'object' ? x.forms : null,
            formsKind: x.formsKind || '', formsProvenance: x.formsProvenance || '',
            pitch: Array.isArray(x.pitch) ? x.pitch : [], pitchSource: x.pitchSource || '',
            synSource: x.synSource || '', phKind: x.phKind || '',
            formsNote: x.formsNote || '词性：未收录（待补）；活用：未收录（待补）；音调：未收录（待补）；短语与近义词：未收录（待补）。',
            provenance: '来源与许可见「特别鸣谢」。'
          }
        };
        allWords.push(item); allLevel.push(level);
      });
    });
    /* 原课程短语进入每本书的总词表；原「短语 / 短句」页仍使用 content.phrases。 */
    var phraseItems = [];
    var phraseKeys = {};
    allWords.forEach(function (w) { phraseKeys[String(w.w).trim().toLowerCase()] = true; });
    (Array.isArray(data.phrases) ? data.phrases : []).forEach(function (x, i) {
      var text = String(x && x.text || '').trim();
      var zh = String(x && x.zh || '').trim();
      var key = text.toLowerCase();
      if (!text || !zh || phraseKeys[key]) return;
      phraseKeys[key] = true;
      var means = [['短语', zh]];
      if (x.tip) means.push(['用法提示', String(x.tip)]);
      phraseItems[i] = {
        w: text, uk: x.roman || '', us: '', m: zh, pos: 'phrase', lv: '常用短语',
        extra: {
          ex: [], ph: [], syn: [], means: means, kana: '', posDetail: [], exampleEn: x.en || '',
          forms: null, formsKind: 'other', formsProvenance: '', pitch: [], pitchSource: '',
          synSource: '', phKind: '', formsNote: '该词性无活用', provenance: '来源：DeepSpace 日语课程短语。'
        }
      };
    });
    var allPhraseIndices = Object.keys(phraseItems).map(Number);
    (data.books || []).forEach(function (b) {
      var picked = [];
      var ids = b.filters && b.filters.vocab_groups;
      if (ids === 'all') groups.forEach(function (g) { picked = picked.concat(g.words || []); });
      else if (Array.isArray(ids)) ids.forEach(function (i) { if (groups[i]) picked = picked.concat(groups[i].words || []); });
      var phraseFilter = b.filters && b.filters.phrases;
      var phrasePicks = Array.isArray(phraseFilter) && phraseFilter.length ? phraseFilter : allPhraseIndices;
      var usedPhrases = {};
      var phrasePicked = [];
      phrasePicks.forEach(function (i) {
        if (usedPhrases[i] || !phraseItems[i]) return;
        usedPhrases[i] = true;
        phrasePicked.push(phraseItems[i]);
      });
      // Book word objects are shared by reference so progress keys stay identical across books.
      var byText = {};
      allWords.forEach(function (w) { byText[w.w] = w; });
      words[b.id] = picked.map(function (x) { return byText[x.text]; }).filter(Boolean).concat(phrasePicked);
      var shortNames = {
        'ja-starter': '日语入门', 'ja-foundation': '日语基础', 'ja-practical': '日语进阶', 'ja-all': '日语综合',
        'ja-n5-core': 'N5 核心', 'ja-n4-core': 'N4 核心', 'ja-n3-core': 'N3 核心', 'ja-n2-core': 'N2 核心', 'ja-n1-core': 'N1 核心',
        'ja-theme-basic': '起步会话', 'ja-theme-life': '生活场景'
      };
      books.push({ id: b.id, name: b.title, shortName: shortNames[b.id] || b.title, cat: b.stage || '日语分级', desc: b.desc || b.title, total: words[b.id].length });
    });
    // Grammar and reading share the same book and progress identity as vocabulary.
    // Ids are stable indices in the licensed bundle, so progress survives reloads.
    function pickIndices(all, filter, prefix) {
      var picked = [];
      if (filter === 'all') picked = all.map(function (_, i) { return i; });
      else if (Array.isArray(filter)) picked = filter.slice();
      return picked.filter(function (i) { return i >= 0 && i < all.length; }).map(function (i) {
        var src = all[i];
        var item = Object.assign({ id: prefix + '-' + i, sourceIndex: i, reviewed: false, source: 'builtin_original' }, src);
        if (prefix === 'g' && src.quiz) {
          item.quiz = Object.assign({}, src.quiz, { type: 'choice', prompt: src.quiz.question, answerNumber: src.quiz.answer });
        }
        if (prefix === 'r' && src.question) {
          item.question = Object.assign({}, src.question, { type: 'choice', answerNumber: src.question.answer });
        }
        return item;
      });
    }
    var grammarAll = pickIndices(data.grammar || [], 'all', 'g');
    var readingsAll = pickIndices(data.readings || [], 'all', 'r');
    var grammarBooks = [], readingBooks = [];
    (data.books || []).forEach(function (b) {
      if (b.vocabOnly) return;
      grammarBooks.push({ id: b.id, name: b.title, stage: b.stage || '日语分级', desc: b.desc || '', topics: pickIndices(data.grammar || [], b.filters && b.filters.grammar, 'g') });
      readingBooks.push({ id: b.id, name: b.title, stage: b.stage || '日语分级', desc: b.desc || '', articles: pickIndices(data.readings || [], b.filters && b.filters.readings, 'r') });
    });
    // Grammar focus editions. They reuse the same licensed grammar points and
    // stable topic ids, so switching focus only changes order/emphasis and never
    // forks progress or invents new explanations.
    [
      { id: 'ja-grammar-n5', name: 'JLPT N5 · 考点梳理', stage: '应试 · N5', desc: '按 N5 常见考点顺序梳理入门 12 个语法点，适合考前快速回顾。', order: [0, 4, 1, 2, 3, 5, 6, 8, 9, 10, 11, 7] },
      { id: 'ja-grammar-n4', name: 'JLPT N4 · 考点梳理', stage: '应试 · N4', desc: '按 N4 常见考点顺序梳理基础 12 个语法点，侧重句型接续与活用。', order: [13, 12, 14, 17, 16, 18, 19, 20, 21, 22, 23, 15] },
      { id: 'ja-grammar-talk', name: '生活会话 · 表达精选', stage: '会话 · 入门到基础', desc: '从见面、请求到描述与出行，按日常会话场景串联 12 个核心表达。', order: [0, 2, 5, 8, 12, 13, 15, 16, 18, 20, 22, 23] },
      { id: 'ja-grammar-reading', name: '进阶阅读 · 语法梳理', stage: '阅读 · N3', desc: '按阅读常见接续、推测与语态顺序整理进阶 12 个语法点。', order: [24, 25, 26, 29, 27, 28, 30, 31, 32, 33, 34, 35] }
    ].forEach(function (b) {
      grammarBooks.push({ id: b.id, name: b.name, stage: b.stage, desc: b.desc, focus: true, topics: pickIndices(data.grammar || [], b.order, 'g') });
    });
    /* Project-authored N2/N1 extension lessons. They are original drafts with
       a separate provenance and use their own stable topic ids; never mix
       them into the licensed-bundle picker or change progress keys. */
    var ext = (root.DSGrammarExtensions || {}).ja;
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
    // Fallback for a malformed book filter: never expose an empty unselectable book.
    if (!books.length) {
      books.push({ id: 'ja-all', name: '日语综合词库', cat: '全部', desc: '入门到进阶', total: words['ja-all'].length });
    }
    return {
      language: 'ja', displayName: '日本語', nativeName: '日本語', direction: 'ltr',
      license: data.licenses || { dataset: 'CC BY-SA 4.0' },
      labels: {
        title: '日语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
        posMissing: '词性：未收录（待补）', posShort: '待补',
        missingExt: '例句 / 短语 / 近义词请见词条卡片；未收录项已标待补。',
        missingEx: '例句：未收录（待补）', missingPh: '短语：未收录（待补）', missingSyn: '近义词：未收录（待补）',
        missingMeaning: '释义未收录（待补）', translationMissing: '翻译：未收录（待补）',
        explicitMissing: true,
        spellingInputAria: '日语拼写输入框，请用真实键盘与系统输入法输入',
        composingHint: '输入法合成中…确认转换后自动判定，合成期间不会判错',
        spellInputHint: '请用真实键盘与系统输入法输入，确认转换后自动判定',
        spellActionHint: '直接用真实键盘与系统输入法输入，确认转换后自动判定',
        spellPrompt: '中 → 日 · 用真实键盘与系统输入法输入',
        spellPromptLong: '听音 + 看中文，用真实键盘或系统输入法写出日语',
        translateBadge: '日 → 中', spellBadge: '中 → 日',
        translatePrompt: '日 → 中 · 选中后立即显示对错与答案',
        translateDesc: '看日语词条，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
        spellDesc: '看中文释义（可听读音），用真实键盘或系统输入法写出日语词条；合成期间不会判错，确认转换后自动判定。',
        translateShort: '日 → 中，4 选 1，选中即显示答案。', spellShort: '中 → 日，使用系统输入法输入。',
        spellingTarget: '日语', searchPlaceholder: '搜索日语词条、罗马字读音或中文…',
        bookLibraryNote: '词书来自开放许可日语分级词库；来源与许可见「特别鸣谢」。',
        phrasesTitle: '短语 / 短句',
        wordCardPhonTitle: '罗马字 / 假名读音 + 点读', wordCardPhonNote: '罗马字、假名与音调来自开放词典；点读使用浏览器日语语音。',
        phoneticNote: '读音与音调来自开放词典。',
        spellWrong: '下划线处有误，请按 Backspace 修改', wrongHint: '下划线处有误，请按 Backspace 修改',
        correct: '拼写正确', wrong: '拼写有误', source: '内容来源',
        autoPronounce: false,
        grammar: {
          title: '语法学习', sub: '按词书循序渐进：先读讲解与例句，再做即时巩固。', shelf: '语法书架', shelfSub: '与单词、阅读共用当前日语词书。',
          open: '进入词书', current: '当前词书', topics: '知识点', lessons: '条语法', viewed: '已看', learned: '已学', wrong: '错题', unlearned: '未学',
          lesson: '讲解', examples: '例 句', quiz: '即时巩固', answerHint: '请选择一个答案', submit: '提交答案', next: '下一题', finish: '完成练习',
          correct: '回答正确', wrongAns: '回答有误', answer: '正确答案', explain: '解析', source: '内容来源', licensed: '项目日语学习资料 · CC BY-SA 4.0',
          missingBlock: '该内容块尚未收录（待补）', unsupported: '当前版本暂不支持此题型（待补）', noOptions: '选项未收录（待补）',
          today: '今日练习', review: '到期复习', free: '自由练习', wrongBook: '错题重练', start: '开始练习', startToday: '开始今日练习', startReview: '复习到期知识点', startWrong: '重练错题', startFree: '自由练习全部',
          practice: '练习', backBook: '返回词书', exit: '退出练习', progress: '第 {a} / {b} 题', leaveTitle: '练习还在进行中', leaveText: '现在离开会保留作答进度，回来可从当前题继续。', leaveStay: '继续练习', leaveConfirm: '确认离开',
          summary: '练习小结', accuracy: '正确率', answered: '已答', correctCount: '答对', learnedTotal: '累计已学', wrongThisRound: '本轮错题', allCorrect: '全部答对', retryWrong: '重练本轮错题', backToBook: '回到词书', noWrong: '本轮没有错题。', emptyTitle: '这里暂时空着', emptyToday: '今天的语法练习已经完成。', emptyReview: '目前没有到期需要复习的语法点。', emptyWrong: '还没有错题，先去词书里看一课吧。', emptyFree: '当前词书暂无可练习内容。',
          freePick: '选择要练习的知识点', selectAll: '全选', clearAll: '清空', selected: '已选 {n} 项', startedFree: '开始自由练习', noSelect: '请至少选择一个知识点',
          todayRule: '今日新学按目录顺序取前 {n} 个未学知识点；已学完成练题后自动标记。', todayDone: '今日已完成', dueRule: '已学且到期（间隔 1 / 3 / 7 天，之后逐步拉长）的知识点。', wrongRule: '所有答错过的知识点都在这里，答对一次重练后可移出。',
          status: '状态', markLearned: '标记已学', unmark: '取消已学', markTip: '手动标记不会覆盖你的练习记录。', manual: '手动', auto: '练习',
          view: '已看', none: '未学', contentNote: '内容来源与许可见「全局设置 → 特别鸣谢」。', ariaNav: '日语语法导航', ariaShelf: '语法书架', ariaTopics: '知识点目录'
        },
        reading: {
          title: '阅读', sub: '选一篇短文，听读、点词、选句解析，再用一道理解题检查理解。', shelf: '阅读书架', shelfSub: '与单词、语法共用当前日语词书。',
          open: '开始阅读', articles: '篇阅读', article: '文章', sentences: '句', minutes: '约 {n} 分钟',
          original: '原文', bilingual: '双语', translation: '译文', fontSize: '字号', small: '小', medium: '中', large: '大',
          playAll: '朗读全文', playSelected: '朗读所选', pause: '暂停', resume: '继续', stop: '停止', listen: '朗读这句话', selectedCount: '已选 {n} 句', clearSel: '取消选择',
          parse: '解析这句话', parsing: '正在解析这句话…', parseTitle: '句子解析', parseHint: '点击任意句子，或选择多句后逐句查看译文与结构提示。', translationLabel: '译文', structure: '结构', points: '知识点', evidence: '原句定位',
          structureNote: '日语句子通常以助词标记成分、谓语置于句末；这里是规则提示，不是逐词语法标注。', pointsNote: '规则提示：结合句末谓语、助词和句意理解，具体用法请以词书和教师讲解为准。',
          ruleTipSource: '自动规则提示', builtin: '项目原创内容', unreviewed: '开放许可', translationPending: '译文未收录（待补）', noTranslation: '这一页暂无译文（待补）', missingExplain: '解析未收录（待补）',
          lookup: '点词查看', lookupLoading: '查询中…', lookupMissing: '未收录（待补）', lookupFail: '查词失败，请稍后再试', lookupHint: '点击原文中的任意词语，查看读音、词性与释义。', lookupSource: '词条来源与许可见「特别鸣谢」。', close: '关闭', lookupTitle: '词语卡片', reading: '读音', meaning: '释义', pos: '词性', forms: '词形变化', examples: '例句', lookupNoWord: '未找到对应词条（未收录）',
          comprehension: '理解题', submitAnswer: '提交答案', answerHint: '选好后提交，立即查看正误、正确答案与原句依据', correct: '回答正确', wrongAns: '回答有误', correctAnswer: '正确答案', evidenceTitle: '依据定位', explain: '解析', retryQuestion: '再答一次', nextArticle: '下一篇', prevArticle: '上一篇', backShelf: '返回阅读书架', questionMissing: '本篇理解题未收录（待补）', optionsMissing: '选项未收录（待补）',
          answeredState: '已答对', wrongState: '待复习', unreadState: '未读', reviewedState: '已读', progress: '已读 {a} / {b}', vocabBack: '{n} 个词已加入复习词本', vocabSaved: '加入生词本', vocabSavedDone: '已加入生词本', wrongBack: '理解题已回流错题，可在阅读页再次重练', 
          stopOnLeave: '离开本页会停止正在播放的朗读。', audioFallback: '系统朗读不可用时请检查声音输出与 ja-JP 语音；页面不会改用英语语音。', source: '内容来源', licensed: '项目开放许可日语阅读资料 · CC BY-SA 4.0', emptyTitle: '这篇阅读暂未收录', emptyBody: '当前词书下暂时没有可用文章（待补）。', ariaShelf: '阅读书架', ariaArticleList: '文章目录', ariaTools: '阅读工具栏', ariaText: '文章正文'
        }
      },
      pos: {
        labels: {
          noun: '名词', verb: '动词', adj: '形容词', adv: '副词', exp: '表达', interj: '感叹词',
          pron: '代词', num: '数词', conj: '接续词', aux: '助动词', particle: '助词', prefix: '前缀',
          suffix: '后缀', counter: '量词', copula: '判断词', phrase: '短语', abbr: '缩写'
        },
        colors: {
          noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)', adv: 'var(--brand)',
          exp: 'var(--brand)', interj: 'var(--brand)', pron: 'var(--brand)', num: 'var(--brand)',
          conj: 'var(--brand)', aux: 'var(--brand)', particle: 'var(--brand)', prefix: 'var(--brand)',
          suffix: 'var(--brand)', counter: 'var(--brand)', copula: 'var(--brand)', phrase: 'var(--brand)', abbr: 'var(--brand)'
        },
        order: ['noun', 'verb', 'adj', 'adv', 'exp', 'interj', 'pron', 'num', 'conj', 'aux', 'particle', 'prefix', 'suffix', 'counter', 'copula']
      },
      levels: { '入门': 1, N5: 2, N4: 3, N3: 4, N2: 5, N1: 6 },
      phonetics: {
        modes: ['uk'], variants: [{ key: 'uk', tag: 'ja-JP', short: '读', speechLabel: '日语读音' }],
        variantLabels: { uk: '读音' }, modeLabels: { uk: '罗马字读音' }, missingLabel: '未收录',
        isRomanization: true
      },
      forms: { labels: [['masu', 'ます形'], ['te', 'て形'], ['ta', 'た形'], ['nai', 'ない形'], ['ba', 'ば形'], ['potential', '可能形'], ['passive', '受身形'], ['causative', '使役形'], ['volitional', '意向形'], ['imperative', '命令形'], ['prohibitive', '禁止形'], ['adverbial', '连用形'], ['past', '过去形'], ['negative', '否定形'], ['polite', '礼貌形']], generated: function () { return []; } },
      tokens: {
        variants: function (headword) { return new Set(headword ? [String(headword)] : []); },
        phraseKey: function (text) {
          return (String(text == null ? '' : text).normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ').toLowerCase();
        },
        phraseForms: function (headword, extraForms) {
          var out = new Set(), self = this;
          [headword].concat(Array.isArray(extraForms) ? extraForms : []).forEach(function (value) {
            var key = self.phraseKey(value);
            if (key && key.indexOf(' ') > 0) out.add(key);
          });
          return Array.from(out);
        },
        tokenize: tokenize, cleanLookupWord: function (s) { return String(s || '').trim(); }
      },
      input: {
        nativeTextInput: true, overlay: true, acceptsComposition: true,
        normalize: normalize, fold: foldAnswer, matches: matches, charEquals: charEquals,
        analyze: null
      },
      speech: { defaultTag: 'ja-JP', sentenceTag: 'ja-JP', voiceHint: 'ja' },
      activity: { language: 'ja', label: '日语' },
      runtime: { standalone: true, storageKey: 'ds-word-module-ja-v1', defaultBook: 'ja-starter', perDay: 5, reviewTotal: 20 },
      content: { books: books, words: words, allWords: allWords, groups: groups, phrases: data.phrases || [], grammar: grammarAll, readings: readingsAll, grammarBooks: grammarBooks, readingBooks: readingBooks, licenses: data.licenses, stats: data.stats, provenance: data.provenance },
      theme: {
        id: 'sakura-torii', name: '樱与鸟居',
        iconLabels: {
          default: '鸟居 · 樱与鸟居主题', torii: '鸟居 · 樱与鸟居主题', learning: '基础学习 · 朱红鸟居',
          today: '今日学习 · 鸟居与朝阳', pack: '今日词卡 · 鸟居朱印', review: '复习 · 月下鸟居',
          practice: '自由练习 · 书写笔', grammar: '语法学习 · 卷轴与樱', reading: '阅读 · 樱与书页',
          ai: 'AI 助手 · 鸟居星火', listening: '听力 · 音波'
        },
        icons: ICONS,
        backdropSvg: BACKDROP,
        petals: [
          { x: 6, delay: 0, size: 11, duration: 25 }, { x: 18, delay: 9, size: 8, duration: 31 },
          { x: 34, delay: 17, size: 9, duration: 28 }, { x: 57, delay: 5, size: 7, duration: 34 },
          { x: 73, delay: 13, size: 10, duration: 29 }, { x: 91, delay: 3, size: 8, duration: 32 }
        ].map(function (p) { return { x: p.x, delay: p.delay, size: p.size, duration: p.duration, svg: PETAL_SVG }; }),
        openingTiers: {
          a: { c1: '#c84a3c', c2: '#ee9480', c3: '#ffe2c4', rim: '#ffd6b0', rgb: '200,74,60' },
          b: { c1: '#c78a32', c2: '#f2c879', c3: '#fff0ce', rim: '#ffe6b5', rgb: '199,138,50' },
          c: { c1: '#d86673', c2: '#f4a9b3', c3: '#ffe4e8', rim: '#ffd1d8', rgb: '216,102,115' }
        }
      }
    };
  }

  if (typeof root.__DS_JA_CONTENT_B64__ !== 'string') throw new Error('Japanese content bundle is not loaded');
  root.DSJaReady = FW.runtime.decodeGzipJson(root.__DS_JA_CONTENT_B64__).then(function (data) {
    var adapter = build(data);
    FW.languages.register('ja', adapter);
    return adapter;
  });
})(typeof window !== 'undefined' ? window : globalThis);
