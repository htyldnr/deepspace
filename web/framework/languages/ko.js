/*
 * Korean language pack + dancheong-changho (丹青花窗) theme.
 * Shared pages, state machines and runtimes are reused unchanged. This file only
 * supplies Korean labels, input rules, licensed content mapping and theme resources.
 * Content is decoded from the generated ko-content.js bundle.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW || !FW.runtime) throw new Error('DSFramework runtime is not loaded');

  var EAVES =
    '<path d="M1.9 6.3c3.6 1.6 6.8 2 10.1 2s6.5-.4 10.1-2"/>' +
    '<path d="M4.3 8.8h15.4"/>' +
    '<path d="M6.6 8.8v2.3M9.3 8.8v2.3M12 8.8v2.3M14.7 8.8v2.3M17.4 8.8v2.3"/>';
  var TAEGEUK = '<circle cx="12" cy="12" r="4.1"/><path d="M12 7.9a2.05 2.05 0 0 1 0 4.1 2.05 2.05 0 0 0 0 4.1"/>';
  var NORIGAE = '<path d="M12 3.8c1.8 1.1 2.7 2.3 2.7 3.5a2.7 2.7 0 0 1-5.4 0c0-1.2.9-2.4 2.7-3.5Z"/><path d="M12 10v2.2M9.5 12.2h5"/><path d="M10.2 13.6h3.6l-.7 3.2h-2.2z"/><path d="M10.8 16.8v3.4M12 16.8v4.4M13.2 16.8v3.4"/>';

  function motif(body, extraClass) {
    return '<svg class="ko-motif ' + (extraClass || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  var ICONS = {
    default: motif(EAVES + '<circle cx="12" cy="15.6" r="3.5"/><path d="M12 12.1a1.75 1.75 0 0 1 0 3.5 1.75 1.75 0 0 0 0 3.5"/>'),
    dancheong: motif(EAVES + '<circle cx="12" cy="15.4" r="3.2" class="ko-tae-red"/><path d="M12 12.2a1.6 1.6 0 0 1 0 3.2 1.6 1.6 0 0 0 0 3.2" class="ko-tae-jade"/>'),
    learning: motif(
      '<path d="M4.2 4.6h11.4a3.4 3.4 0 0 1 3.4 3.4v12.4H7.6a3.4 3.4 0 0 1-3.4-3.4z"/>' +
      '<path d="M4.2 17a3.4 3.4 0 0 1 3.4-3.4h11.4M8 8.2h6.6M8 11h4"/>' +
      '<path d="M15.3 5.3 19 2.8v3.1l-3.7 2.5" class="ko-tae-red"/>'
    ),
    today: motif(
      '<circle cx="17.6" cy="5.6" r="2.9" class="ko-tae-gold"/>' +
      '<path d="M2.3 8.4c3.3 1.2 6.3 1.5 9.7 1.5s6.4-.3 9.7-1.5" stroke-width="1.9"/>' +
      '<path d="M4.8 11.1h14.4M7.3 11.1v8.3M16.7 11.1v8.3M10.2 11.1v8.3M13.8 11.1v8.3"/>' +
      '<path d="M6.2 19.4h11.6" class="ko-tae-red"/>'
    ),
    pack: motif(
      '<rect x="4.2" y="2.9" width="15.6" height="18.2" rx="2.4"/>' +
      '<path d="M7.6 2.9v18.2M16.4 2.9v18.2" opacity=".55"/>' +
      NORIGAE +
      '<circle cx="12" cy="7.3" r=".9" class="ko-tae-gold"/>'
    ),
    review: motif(
      '<path d="M18.8 4.7a7.3 7.3 0 1 0 1.6 8.2 5.8 5.8 0 1 1-1.6-8.2Z" class="ko-tae-jade"/>' +
      '<path d="M5.2 9.4c2.1.8 4 1 6.8 1s4.7-.2 6.8-1M7.6 11.6h8.8M9.3 11.6v5.9M14.7 11.6v5.9M7.3 17.5h9.4"/>'
    ),
    practice: motif(
      '<path d="M16.2 3.1l4.7 4.7-9.2 9.2-5.3.6.6-5.3z"/>' +
      '<path d="M14 5.3l4.7 4.7M7 17l-3 2.9M14.6 20.8c2.2-1.3 4-1.3 6 0"/>' +
      '<circle cx="16.8" cy="18.7" r="1" class="ko-tae-red"/>'
    ),
    grammar: motif(
      '<rect x="3.8" y="3.3" width="16.4" height="17.4" rx="2.2"/>' +
      '<path d="M7.1 7.1h7.8v4.2M7.1 14.5h5.2v3"/>' +
      '<path d="M17.4 3.3v17.4" opacity=".5"/>' +
      '<circle cx="15.9" cy="12" r="1.2" class="ko-tae-red"/>'
    ),
    reading: motif(
      '<path d="M12 6.2C9.3 4.8 6 4.6 3 5.6v13.2c3-1 6.3-.8 9 .6 2.7-1.4 6-1.6 9-.6V5.6c-3-1-6.3-.8-9 .6Z"/>' +
      '<path d="M12 6.2v13.2M6 9.2c1.3-.2 2.5 0 3.7.5M14.3 9.7c1.2-.5 2.4-.7 3.7-.5"/>' +
      '<path d="M7.4 13.1c1.1-.1 2.1.2 2.9.7" class="ko-tae-red"/>' +
      '<circle cx="18.3" cy="3.2" r="1.7" class="ko-tae-gold"/>'
    ),
    listening: motif(
      '<path d="M3.6 10v4M7.6 6.5v11M11.6 8.5v7M15.6 4.8v14.4M19.6 9v6"/>' +
      '<circle cx="11.6" cy="12" r="10" stroke-width=".8" opacity=".45"/>'
    ),
    ai: motif(
      '<path d="M2.2 8.1c3.4 1.2 6.5 1.5 9.8 1.5s6.4-.3 9.8-1.5" stroke-width="1.9"/>' +
      '<path d="M5 10.8h14M7.1 10.8 6.4 20.5M16.9 10.8l.7 9.7"/>' +
      '<circle cx="12" cy="15.4" r="2.7" class="ko-tae-red"/><path d="M12 12.7a1.35 1.35 0 0 1 0 2.7 1.35 1.35 0 0 0 0 2.7" class="ko-tae-jade"/>' +
      '<path d="M18.6 1.9l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" class="ko-tae-gold"/>'
    )
  };

  var BACKDROP =
    '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" fill="none" stroke="none">' +
      '<defs>' +
        '<radialGradient id="koMoon" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d5a24a" stop-opacity=".24"/><stop offset=".7" stop-color="#e0b86a" stop-opacity=".1"/><stop offset="1" stop-color="#e0b86a" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="koMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8c88" stop-opacity="0"/><stop offset="1" stop-color="#3f8581" stop-opacity=".16"/></linearGradient>' +
        '<pattern id="koLattice" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M0 19h38M19 0v38M0 0l38 38M38 0 0 38" stroke="#3f8581" stroke-opacity=".11" stroke-width="1.2"/></pattern>' +
      '</defs>' +
      /* taegeuk-inspired sun, very low opacity behind content */
      '<circle cx="1142" cy="210" r="250" fill="url(#koMoon)"/>' +
      '<circle cx="1142" cy="210" r="126" fill="#cf5b4b" fill-opacity=".07"/>' +
      '<path d="M1016 210a126 126 0 0 1 252 0 63 63 0 0 1-126 0 63 63 0 0 0-126 0Z" fill="#3d7f80" fill-opacity=".09"/>' +
      '<circle cx="1079" cy="210" r="21" fill="#3d7f80" fill-opacity=".09"/><circle cx="1205" cy="210" r="21" fill="#cf5b4b" fill-opacity=".07"/>' +
      /* lattice screen on the upper-left */
      '<rect x="54" y="112" width="190" height="244" rx="8" fill="url(#koLattice)" opacity=".7"/>' +
      '<rect x="54" y="112" width="190" height="244" rx="8" stroke="#3f8581" stroke-opacity=".17" stroke-width="5"/>' +
      /* hanok eaves and dancheong bracket bands */
      '<g stroke-linecap="round">' +
        '<path d="M742 618c122-56 236-55 356-24 119 31 236 30 352-20" stroke="#356f70" stroke-opacity=".24" stroke-width="16"/>' +
        '<path d="M782 668c126-32 218-29 318-3 115 30 216 27 334-7" stroke="#356f70" stroke-opacity=".19" stroke-width="11"/>' +
        '<path d="M700 600c133-58 268-54 392-22 124 32 249 31 378-18" stroke="#c1923e" stroke-opacity=".22" stroke-width="4"/>' +
        '<path d="M860 700l-26 232M1288 690l40 232" stroke="#356f70" stroke-opacity=".22" stroke-width="13"/>' +
        '<path d="M1082 706v208M1048 710l-8 204M1118 710l10 204" stroke="#356f70" stroke-opacity=".18" stroke-width="11"/>' +
      '</g>' +
      /* dancheong coloured bracket blocks on the main beam */
      '<g fill-opacity=".25">' +
        '<rect x="754" y="628" width="40" height="13" rx="3" fill="#cf5b4b"/><rect x="802" y="627" width="40" height="13" rx="3" fill="#3d8a84"/>' +
        '<rect x="850" y="628" width="40" height="13" rx="3" fill="#c99a3f"/><rect x="898" y="627" width="40" height="13" rx="3" fill="#cf5b4b"/>' +
        '<rect x="946" y="627" width="40" height="13" rx="3" fill="#3d8a84"/><rect x="1216" y="627" width="40" height="13" rx="3" fill="#c99a3f"/>' +
        '<rect x="1264" y="624" width="40" height="13" rx="3" fill="#cf5b4b"/><rect x="1312" y="620" width="40" height="13" rx="3" fill="#3d8a84"/>' +
        '<rect x="1360" y="614" width="40" height="13" rx="3" fill="#c99a3f"/>' +
      '</g>' +
      /* hand-drawn mugunghwa (rose of Sharon) silhouettes */
      '<g fill="#cf5b4b" fill-opacity=".16">' +
        '<circle cx="1332" cy="98" r="24"/><circle cx="1358" cy="116" r="24"/><circle cx="1348" cy="146" r="24"/><circle cx="1316" cy="146" r="24"/><circle cx="1306" cy="116" r="24"/>' +
        '<circle cx="177" cy="470" r="16"/><circle cx="195" cy="482" r="16"/><circle cx="188" cy="503" r="16"/><circle cx="166" cy="503" r="16"/><circle cx="159" cy="482" r="16"/>' +
      '</g>' +
      '<g fill="#c99a3f" fill-opacity=".3"><circle cx="1332" cy="122" r="11"/><circle cx="177" cy="486" r="7"/></g>' +
      '<rect x="0" y="720" width="1440" height="180" fill="url(#koMist)"/>' +
      '<path d="M0 816c210-38 350 12 548-10s340-48 542-19 240 18 350 2" stroke="#356f70" stroke-opacity=".11" stroke-width="2"/>' +
    '</svg>';

  var PETAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><ellipse cx="12" cy="6.3" rx="3.1" ry="4.7"/><ellipse cx="12" cy="6.3" rx="3.1" ry="4.7" transform="rotate(72 12 12)"/><ellipse cx="12" cy="6.3" rx="3.1" ry="4.7" transform="rotate(144 12 12)"/><ellipse cx="12" cy="6.3" rx="3.1" ry="4.7" transform="rotate(216 12 12)"/><ellipse cx="12" cy="6.3" rx="3.1" ry="4.7" transform="rotate(288 12 12)"/></g><circle cx="12" cy="12" r="2" fill="#f2cd7c"/></svg>';

  function normalize(raw, opts) {
    var s = String(raw == null ? '' : raw).normalize('NFC');
    return (opts && opts.trim === false) ? s : s.trim();
  }
  // Shared comparison rules for Korean answers (also documented in runtime.js
  // and tests/test_word_judge_rules.js):
  //   * NFC only: canonical conjoining jamo are recomposed by NFC
  //     ("한국어".normalize('NFD') = 한국어), but compatibility jamo and
  //     half-width forms do NOT fold (한 ≠ ㅎㅏㄴ, 한국어 ≠ ﾡ...), and no NFKC;
  //   * case is kept (ABC ≠ abc); punctuation and spaces are significant
  //     (감사 합니다 needs its space, 감사합니다 ≠ 감사 합니다);
  //   * typographic apostrophes / common hyphens are unified with ' and -;
  //   * whitespace runs (including U+3000) collapse to one ASCII space and are
  //     trimmed; internal space stays significant.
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
    var books = [], words = {}, allWords = [];
    groups.forEach(function (g, gi) {
      var level = gi < 6 ? '入门' : /中级/.test(g.group || '') ? '中级' : /高级/.test(g.group || '') ? '高级' : '初级';
      (g.words || []).forEach(function (x) {
        var hasKrdict = !!(x.pos && Array.isArray(x.means) && x.means.length);
        var roman = x.roman || '';
        var pron = x.pron || '';
        var reading = roman + (pron && pron !== x.text ? ' · [' + pron + ']' : '');
        var syn = Array.isArray(x.syn) ? x.syn.map(function (s) { return [s[0], '（Krdict 유의어 · 近义词）', s[2]]; }) : [];
        var ex = Array.isArray(x.ex) ? x.ex.map(function (e) { return [e[0], e[1] || '']; }) : [];
        // Verbs/adjectives do inflect. If the Krdict 활용 field is absent for one
        // of them, that is missing source data, not “该词性无活用”; keep the gap
        // explicit and never fall back to generated forms.
        var hasForms = hasKrdict && x.forms && typeof x.forms === 'object' && Object.keys(x.forms).some(function (k) { return !!x.forms[k]; });
        var pendingInflection = hasKrdict && !hasForms && (x.pos === 'verb' || x.pos === 'adj');
        var item = {
          w: x.text, uk: reading, us: '', m: x.zh || '',
          pos: hasKrdict ? x.pos : '', lv: level,
          extra: {
            ex: ex,
            ph: [],
            syn: syn,
            means: hasKrdict ? x.means.map(function (m) { return [m[0], m[1]]; }) : null,
            posDetail: Array.isArray(x.posDetail) ? x.posDetail : [],
            forms: hasForms ? x.forms : null,
            // Optional fields without a licensed value are omitted, not shown
            // as “pending” placeholders. Source coverage is stated once in the
            // provenance note below.
            formsKind: hasKrdict ? (pendingInflection ? '' : (x.formsKind || '')) : '',
            formsNote: hasKrdict ? (pendingInflection ? '' : (x.formsNote || '')) : '',
            formsProvenance: hasForms ? (x.formsProvenance || '来源：Krdict「활용」（국립국어원）') : '',
            pitch: [],
            synSource: x.synSource || '',
            provenance: hasKrdict
              ? '来源：Krdict 한국어기초사전（국립국어원）；来源与许可见「特别鸣谢」。'
              : '来源：DeepSpace 韩语课程资料；来源与许可见「特别鸣谢」。'
          }
        };
        allWords.push(item);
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
          ex: [], ph: [], syn: [], means: means, posDetail: [], forms: null, formsKind: 'other',
          formsNote: '该词性无活用', formsProvenance: '', pitch: [], synSource: '', exampleEn: x.en || '',
          provenance: '来源：DeepSpace 韩语课程短语。'
        }
      };
    });
    var allPhraseIndices = Object.keys(phraseItems).map(Number);
    var shortNames = {
      'ko-starter': '韩语 A1–A2', 'ko-foundation': '韩语 A2–B1', 'ko-practical': '韩语 B1–B2', 'ko-all': '韩语 A1–B2',
      'ko-nouns': '名词专项', 'ko-verbs': '动词专项', 'ko-adjectives': '形容词专项', 'ko-adverbs': '副词专项', 'ko-function': '功能词与感叹'
    };
    (data.books || []).forEach(function (b) {
      var picked = [];
      var ids = b.filters && b.filters.vocab_groups;
      if (ids === 'all') groups.forEach(function (g) { picked = picked.concat(g.words || []); });
      else if (Array.isArray(ids)) ids.forEach(function (i) { if (groups[i]) picked = picked.concat(groups[i].words || []); });
      // Optional primary-POS selection (Krdict word-class collections). Keep
      // original group order and never invent entries: legacy phrases without
      // a Krdict POS are simply not part of a POS-specific book.
      var posFilter = b.filters && b.filters.vocab_pos;
      if (Array.isArray(posFilter) && posFilter.length) {
        var allowedPos = {};
        posFilter.forEach(function (p) { allowedPos[p] = true; });
        picked = groups.reduce(function (acc, g) {
          return acc.concat((g.words || []).filter(function (x) { return !!allowedPos[x.pos]; }));
        }, []);
      }
      var phraseFilter = b.filters && b.filters.phrases;
      var phrasePicks = Array.isArray(phraseFilter) && phraseFilter.length ? phraseFilter : allPhraseIndices;
      var usedPhrases = {};
      var phrasePicked = [];
      phrasePicks.forEach(function (i) {
        if (usedPhrases[i] || !phraseItems[i]) return;
        usedPhrases[i] = true;
        phrasePicked.push(phraseItems[i]);
      });
      var byText = {};
      allWords.forEach(function (w) { byText[w.w] = w; });
      words[b.id] = picked.map(function (x) { return byText[x.text]; }).filter(Boolean).concat(phrasePicked);
      var isExtension = !(b.id === 'ko-starter' || b.id === 'ko-foundation' || b.id === 'ko-practical');
      books.push({
        id: b.id, name: b.title, shortName: shortNames[b.id] || b.title, cat: b.stage || '韩语课程', desc: b.desc || b.title, total: words[b.id].length,
        kind: isExtension ? 'extension' : 'book', kindLabel: isExtension ? '拓展' : '教材',
        isBook: !isExtension, isExtension: isExtension, vocabOnly: isExtension
      });
    });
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
      grammarBooks.push({ id: b.id, name: b.title, stage: b.stage || '韩语课程', desc: b.desc || '', topics: pickIndices(data.grammar || [], b.filters && b.filters.grammar, 'g') });
      readingBooks.push({ id: b.id, name: b.title, stage: b.stage || '韩语课程', desc: b.desc || '', articles: pickIndices(data.readings || [], b.filters && b.filters.readings, 'r') });
    });
    if (!books.length) {
      books.push({ id: 'ko-all', name: '韩语 A1–B2', shortName: '韩语 A1–B2', cat: 'A1–B2', desc: '韩语全部课程合集', total: words['ko-all'] ? words['ko-all'].length : 0, kind: 'extension', kindLabel: '拓展', isBook: false, isExtension: true });
    }
    return {
      language: 'ko', displayName: '한국어', nativeName: '한국어', direction: 'ltr',
      license: data.licenses || { dataset: 'CC BY-SA 2.0 대한민국 (Krdict) / CC BY-SA 4.0 (compilation)' },
      labels: {
        title: '韩语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
        posMissing: '词性未收录', posShort: '词性未收录',
        missingExt: '暂无可展示的扩展内容。',
        missingEx: '', missingPh: '', missingSyn: '',
        missingMeaning: '词典未提供中文释义',
        // The shared word page substitutes this label whenever an example's
        // translation is empty. A zero-width non-placeholder value keeps the
        // source sentence visible without inventing or flagging a translation.
        translationMissing: '\u200B',
        explicitMissing: false,
        spellingInputAria: '韩语拼写输入框，请用真实韩语键盘与系统输入法输入',
        composingHint: '输入法合成中…确认组合后自动判定，合成期间不会判错',
        spellInputHint: '请用真实键盘与系统输入法输入韩文，确认组合后自动判定',
        spellActionHint: '直接用真实键盘与系统输入法输入，确认组合后自动判定',
        spellPrompt: '中 → 韩 · 用真实键盘与系统输入法输入',
        spellPromptLong: '听音 + 看中文，用真实键盘或系统输入法写出韩语',
        translateBadge: '韩 → 中', spellBadge: '中 → 韩',
        translatePrompt: '韩 → 中 · 选中后立即显示对错与答案',
        translateDesc: '看韩语词条，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
        spellDesc: '看中文释义（可听读音），用真实键盘或系统输入法写出韩语词条；合成期间不会判错，确认组合后自动判定。',
        translateShort: '韩 → 中，4 选 1，选中即显示答案。', spellShort: '中 → 韩，使用系统输入法输入。',
        spellingTarget: '韩语', searchPlaceholder: '搜索韩语词条、罗马字读音或中文…',
        bookLibraryNote: '词书来自开放词典与项目内容；来源与许可见「特别鸣谢」。',
        phrasesTitle: '短语 / 短句',
        wordCardPhonTitle: '罗马字读音 · 谚文发音 + 点读', wordCardPhonNote: '罗马字为读音提示，谚文发音以词典为准；方括号内为词典发音。点读使用浏览器 ko-KR 语音。',
        phoneticNote: '罗马字为读音提示；方括号内为词典发音。',
        spellWrong: '下划线处有误，请按 Backspace 修改', wrongHint: '下划线处有误，请按 Backspace 修改',
        correct: '拼写正确', wrong: '拼写有误', source: '内容来源',
        autoPronounce: false,
        grammar: {
          title: '语法学习', sub: '按词书循序渐进：先读讲解与例句，再做即时巩固。', shelf: '语法书架', shelfSub: '与单词、阅读共用当前韩语词书。',
          open: '进入词书', current: '当前词书', topics: '知识点', lessons: '条语法', viewed: '已看', learned: '已学', wrong: '错题', unlearned: '未学',
          lesson: '讲解', examples: '例 句', quiz: '即时巩固', answerHint: '请选择一个答案', submit: '提交答案', next: '下一题', finish: '完成练习',
          correct: '回答正确', wrongAns: '回答有误', answer: '正确答案', explain: '解析', source: '内容来源', licensed: '项目韩语学习资料 · CC BY-SA 4.0',
          missingBlock: '本课未提供此内容块', unsupported: '当前版本暂不支持此题型', noOptions: '本题暂无选项',
          today: '今日练习', review: '到期复习', free: '自由练习', wrongBook: '错题重练', start: '开始练习', startToday: '开始今日练习', startReview: '复习到期知识点', startWrong: '重练错题', startFree: '自由练习全部',
          practice: '练习', backBook: '返回词书', exit: '退出练习', progress: '第 {a} / {b} 题', leaveTitle: '练习还在进行中', leaveText: '现在离开会保留作答进度，回来可从当前题继续。', leaveStay: '继续练习', leaveConfirm: '确认离开',
          summary: '练习小结', accuracy: '正确率', answered: '已答', correctCount: '答对', learnedTotal: '累计已学', wrongThisRound: '本轮错题', allCorrect: '全部答对', retryWrong: '重练本轮错题', backToBook: '回到词书', noWrong: '本轮没有错题。', emptyTitle: '这里暂时空着', emptyToday: '今天的语法练习已经完成。', emptyReview: '目前没有到期需要复习的语法点。', emptyWrong: '还没有错题，先去词书里看一课吧。', emptyFree: '当前词书暂无可练习内容。',
          freePick: '选择要练习的知识点', selectAll: '全选', clearAll: '清空', selected: '已选 {n} 项', startedFree: '开始自由练习', noSelect: '请至少选择一个知识点',
          todayRule: '今日新学按目录顺序取前 {n} 个未学知识点；已学完成练题后自动标记。', todayDone: '今日已完成', dueRule: '已学且到期（间隔 1 / 3 / 7 天，之后逐步拉长）的知识点。', wrongRule: '所有答错过的知识点都在这里，答对一次重练后可移出。',
          status: '状态', markLearned: '标记已学', unmark: '取消已学', markTip: '手动标记不会覆盖你的练习记录。', manual: '手动', auto: '练习',
          view: '已看', none: '未学', contentNote: '来源与许可请看「全局设置 → 特别鸣谢」。', ariaNav: '韩语语法导航', ariaShelf: '语法书架', ariaTopics: '知识点目录'
        },
        reading: {
          title: '阅读', sub: '选一篇短文，听读、点词、查看句意解析，再用一道理解题检查理解。', shelf: '阅读书架', shelfSub: '与单词、语法共用当前韩语词书。',
          open: '开始阅读', articles: '篇阅读', article: '文章', sentences: '句', minutes: '约 {n} 分钟',
          original: '原文', bilingual: '双语', translation: '译文', fontSize: '字号', small: '小', medium: '中', large: '大',
          playAll: '朗读全文', playSelected: '朗读所选', pause: '暂停', resume: '继续', stop: '停止', listen: '朗读这句话', selectedCount: '已选 {n} 句', clearSel: '取消选择',
          parse: '解析这句话', parsing: '正在解析这句话…', parseTitle: '句子解析', parseHint: '点击任意句子，或选择多句后逐句查看译文与结构提示。', translationLabel: '译文', structure: '结构', points: '知识点', evidence: '原句定位',
          structureNote: '韩语句子通常以助词标记成分、谓语置于句末；这里是规则提示，不是逐词语法标注。', pointsNote: '规则提示：结合句末谓语、助词和句意理解，具体用法请以词书和教师讲解为准。',
          ruleTipSource: '自动规则提示', builtin: '项目原创内容', unreviewed: '开放许可', translationPending: '暂无此句译文', noTranslation: '该页暂无译文', missingExplain: '暂无解析',
          lookup: '点词查看', lookupLoading: '查询中…', lookupMissing: '词典未提供该字段', lookupFail: '查词失败，请稍后再试', lookupHint: '点击原文中的任意词语，查看读音、词性与释义。', lookupSource: '词条来源与许可见「特别鸣谢」。', close: '关闭', lookupTitle: '词语卡片', reading: '读音', meaning: '释义', pos: '词性', forms: '活用', examples: '例句', lookupNoWord: '词典未收录该词条',
          comprehension: '理解题', submitAnswer: '提交答案', answerHint: '选好后提交，立即查看正误、正确答案与原句依据', correct: '回答正确', wrongAns: '回答有误', correctAnswer: '正确答案', evidenceTitle: '依据定位', explain: '解析', retryQuestion: '再答一次', nextArticle: '下一篇', prevArticle: '上一篇', backShelf: '返回阅读书架', questionMissing: '本篇暂无理解题', optionsMissing: '本题暂无选项',
          answeredState: '已答对', wrongState: '待复习', unreadState: '未读', reviewedState: '已读', progress: '已读 {a} / {b}', vocabBack: '{n} 个词已加入复习词本', vocabSaved: '加入生词本', vocabSavedDone: '已加入生词本', wrongBack: '理解题已回流错题，可在阅读页再次重练',
          stopOnLeave: '离开本页会停止正在播放的朗读。', audioFallback: '系统朗读不可用时请检查声音输出与 ko-KR 韩语语音；页面不会改用英语语音。', source: '内容来源', licensed: '项目开放许可韩语阅读资料 · CC BY-SA 4.0', emptyTitle: '这篇阅读暂无内容', emptyBody: '当前词书下没有可用文章。', ariaShelf: '阅读书架', ariaArticleList: '文章目录', ariaTools: '阅读工具栏', ariaText: '文章正文'
        }
      },
      pos: {
        labels: {
          /* 共享单词页用 POS_CN[o.pos] || 空来判断“词性未收录”。韩语 v0.2.5
             口语词条没有 Krdict 词性，用空键让列表与详情都显示同一客观说明，
             而不必打开 explicitMissing（那会连带输出例句/短语等可选板块占位）。 */
          '': '词性未收录',
          noun: '名词', verb: '动词', adj: '形容词', adv: '副词', pron: '代词', num: '数词', interj: '感叹词', det: '冠形词',
          phrase: '短语', abbr: '缩写'
        },
        colors: {
          noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)', adv: 'var(--brand)',
          pron: 'var(--brand)', num: 'var(--brand)', interj: 'var(--brand)', det: 'var(--brand)', phrase: 'var(--brand)', abbr: 'var(--brand)'
        },
        order: ['noun', 'verb', 'adj', 'adv', 'pron', 'num', 'interj', 'det']
      },
      levels: { '入门': 1, '初级': 2, '中级': 3, '高级': 4 },
      phonetics: {
        modes: ['uk'], variants: [{ key: 'uk', tag: 'ko-KR', short: '读', speechLabel: '韩语读音' }],
        variantLabels: { uk: '罗马字 / 发音' }, modeLabels: { uk: '罗马字 / 谚文读音' }, missingLabel: '读音未收录',
        isRomanization: true
      },
      forms: {
        labels: [['ko_forms', 'Krdict 活用形']],
        generated: function () { return []; }
      },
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
      speech: { defaultTag: 'ko-KR', sentenceTag: 'ko-KR', voiceHint: 'ko' },
      activity: { language: 'ko', label: '韩语' },
      runtime: { standalone: true, storageKey: 'ds-word-module-ko-v1', defaultBook: 'ko-starter', perDay: 5, reviewTotal: 20 },
      content: { books: books, words: words, allWords: allWords, groups: groups, phrases: data.phrases || [], grammar: grammarAll, readings: readingsAll, grammarBooks: grammarBooks, readingBooks: readingBooks, licenses: data.licenses, stats: data.stats, provenance: data.provenance },
      theme: {
        id: 'dancheong-changho', name: '丹青与花窗',
        iconLabels: {
          default: '丹青飞檐 · 丹青与花窗主题', dancheong: '丹青飞檐与太极纹 · 丹青与花窗主题', learning: '基础学习 · 谚文书卷与丹青檐',
          today: '今日学习 · 宫檐与暖日', pack: '今日词卡 · 花窗与流苏结', review: '复习 · 太极回声与飞檐',
          practice: '自由练习 · 毛笔与墨线', grammar: '语法学习 · 谚文格窗', reading: '阅读 · 花窗书页与木槿', listening: '听力 · 声波与窗影',
          ai: 'AI 助手 · 飞檐与太极星火'
        },
        icons: ICONS,
        backdropSvg: BACKDROP,
        petals: [
          { x: 5, delay: 0, size: 12, duration: 27 }, { x: 19, delay: 10, size: 9, duration: 32 },
          { x: 36, delay: 18, size: 10, duration: 29 }, { x: 56, delay: 6, size: 8, duration: 35 },
          { x: 74, delay: 14, size: 11, duration: 30 }, { x: 91, delay: 4, size: 9, duration: 33 }
        ].map(function (p) { return { x: p.x, delay: p.delay, size: p.size, duration: p.duration, svg: PETAL_SVG }; }),
        openingTiers: {
          a: { c1: '#c0453f', c2: '#ef9a7e', c3: '#ffe4c9', rim: '#ffd6b2', rgb: '192,69,63' },
          b: { c1: '#2f8580', c2: '#8fcac0', c3: '#e8fbf4', rim: '#c8f0e4', rgb: '47,133,128' },
          c: { c1: '#c79435', c2: '#f3cf80', c3: '#fff3d2', rim: '#ffe7b0', rgb: '199,148,53' }
        }
      }
    };
  }

  if (typeof root.__DS_KO_CONTENT_B64__ !== 'string') throw new Error('Korean content bundle is not loaded');
  root.DSKoReady = FW.runtime.decodeGzipJson(root.__DS_KO_CONTENT_B64__).then(function (data) {
    var adapter = build(data);
    FW.languages.register('ko', adapter);
    return adapter;
  });
})(typeof window !== 'undefined' ? window : globalThis);
