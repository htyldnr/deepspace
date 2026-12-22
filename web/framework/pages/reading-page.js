/*
 * Shared reading page.
 * All copy comes from adapter.labels.reading, content from adapter.content.readingBooks.
 * No language code appears here; punctuation heuristics are presentation-only rule hints.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework, LANG = FW.languages.get(document.documentElement.getAttribute('data-lang'));
  var T = LANG.labels.reading, C = LANG.content, RUNTIME = LANG.runtime || {};
  var shell = root.DSModuleShell.create(LANG, {});
  var $s = shell.$, esc = shell.esc;
  function notifyShellReady(error) {
    try {
      if (root.parent && root.parent !== root) root.parent.postMessage({ type: 'ds-page-ready', lang: LANG.code, module: 'reading', error: error ? String(error.message || error) : null }, root.location.origin);
    } catch (e) { /* top-level page */ }
  }
  var storageKey = RUNTIME.readingStorageKey || ('ds-reading-module-' + LANG.language + '-v1');
  var wordKey = RUNTIME.storageKey;
  function sharedBook() { if (!wordKey) return ''; var ws = FW.storage.readJson(wordKey, null); return ws && ws.book ? ws.book : ''; }
  function writeSharedBook(id) { if (!wordKey) return; var ws = FW.storage.readJson(wordKey, {}) || {}; ws.book = id; FW.storage.writeJson(wordKey, ws); }
  var engine = FW.readingEngine.create({ storageKey: storageKey, today: shell.today, dayShift: shell.dayShift });
  var S = engine.state;
  var books = (C && C.readingBooks) || [];
  var contentRoot = $s('#content');
  if (!books.length) { contentRoot.innerHTML = '<div class="page"><div class="panel sidebox">' + esc(T.emptyTitle) + '</div></div>'; shell.init(); setTimeout(notifyShellReady, 0); return; }
  function bookOf(id) { return books.filter(function (b) { return b.id === id; })[0] || books[0]; }
  function currentCatalogCourse() {
    var C = root.DSLearningCourse;
    return C ? (C.get(LANG.code) || C.defaultCourse(LANG.code)) : null;
  }
  function missingCourse() {
    var C = root.DSLearningCourse, c = currentCatalogCourse();
    if (!C || !c) return null;
    var subject = C.bookFor(LANG.code, 'reading', c);
    if (subject && books.some(function (b) { return b.id === subject; })) return null;
    return c;
  }
  function renderUnavailable(c) {
    var C = root.DSLearningCourse, side = $s('#sideNav');
    if (side) side.innerHTML = '<div class="nav__title"><span>' + esc(T.title) + '</span><span>' + esc(c.stage) + '</span></div><div class="nav__hint">' + esc(C.unavailableText(LANG.code, 'reading', c)) + '</div>';
    contentRoot.innerHTML = '<div class="rpage"><div class="page"><div class="panel sidebox course-unavailable" role="status" id="courseUnavailable">' +
      '<div class="eyebrow" style="font-size:12px;letter-spacing:.08em;opacity:.7;margin-bottom:6px">统一课程 · ' + esc(c.stage) + '</div>' +
      '<h2 style="margin:0 0 10px;font-size:24px">当前课程暂未配置配套阅读教材</h2>' +
      '<p style="margin:0 0 14px;line-height:1.8">' + esc(C.unavailableText(LANG.code, 'reading', c)) + '</p>' +
      '<p style="margin:0 0 14px;line-height:1.8;opacity:.82">当前课程：<b>' + esc(c.name) + '</b>（AI 目标级别 ' + esc(c.aiLevel) + '）。</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn--primary" type="button" data-open-course-picker>切换课程</button><a class="btn" href="/app/' + esc(LANG.code) + '/word">去学当前课程的单词</a></div></div></div></div>';
    var b = $s('[data-open-course-picker]');
    if (b) b.onclick = function () { try { if (root.DSLanguageSwitch && root.DSLanguageSwitch.open) root.DSLanguageSwitch.open(); else { var pe = document.querySelector('.dss-pe'); if (pe) pe.click(); } } catch (x) {} };
    var badge = document.querySelector('.top .badge');
    if (badge) badge.textContent = c.name + ' · 阅读未配置';
  }
  if (!S.bookId || !books.some(function (b) { return b.id === S.bookId; })) S.bookId = bookOf(sharedBook()).id;
  if (!S.bookId) S.bookId = books[0].id;
  try {
    var queryBook = new URLSearchParams(root.location ? root.location.search : '').get('book');
    if (queryBook && books.some(function (b) { return b.id === queryBook; })) { S.bookId = queryBook; writeSharedBook(S.bookId); }
  } catch (e) { /* query parsing is optional */ }
  function curBook() { return bookOf(S.bookId); }
  function reportReadingActivity(a) {
    if (!a || !LANG.activity || !FW.runtime || typeof FW.runtime.reportActivity !== 'function') return;
    var b = curBook();
    FW.runtime.reportActivity({ language: LANG.activity.language, module: 'reading', kind: 'reading', ref: 'reading:' + b.id + ':' + a.id, title: a.title || '', detail: (b.name || b.id || '') + (a.level ? ' · ' + a.level : ''), amount: 1 });
  }
  function fmt(s, map) { return String(s || '').replace(/\{(\w+)\}/g, function (_, k) { return map && map[k] != null ? map[k] : ''; }); }
  var ui = { pendingPick: null, parseIndex: -1, lookupWord: null, lookupToken: null, activeWord: null, extraRec: null, lookupPending: false, lookupSeq: 0 };
  var audio = { active: false, paused: false, activeIndex: -1, token: 0, indices: [] };
  function reduceMotion() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* ---------- dictionary for click lookup ---------- */
  var PHRASE_DICT = {};
  var DICT = {};
  var DICT_LOWER = {};
  function registerWord(key, rec) {
    if (!key || DICT[key]) return;
    DICT[key] = rec;
    var lower = String(key).normalize('NFC').toLowerCase();
    if (!DICT_LOWER[lower]) DICT_LOWER[lower] = rec;
  }
  // groups 是阅读页的精简词卡；总词表 C.words 更全，尤其日韩的常用词与活用形。
  (C.groups || []).forEach(function (g) { (g.words || []).forEach(function (w) { if (w && w.text) registerWord(w.text, w); }); });
  // 总词表的单词和词组与点读共用同一张详情卡片。
  function readingPhraseKey(value) {
    if (typeof LANG.tokens.phraseKey === 'function') return LANG.tokens.phraseKey(value);
    return (String(value == null ? '' : value).normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ').toLowerCase();
  }
  Object.keys(C.words || {}).forEach(function (id) {
    (C.words[id] || []).forEach(function (w) {
      if (!w || !w.w) return;
      var key = readingPhraseKey(w.w);
      if (!key) return;
      var extra = Object.assign({}, w.extra || {});
      var first = Array.isArray(extra.ex) && extra.ex.length ? extra.ex[0] : null;
      var rec = {
        text: w.w, roman: w.uk || w.us || '', zh: w.m || '', pos: w.pos || '', extra: extra,
        example: first ? first[0] : (w.example || ''), example_zh: first ? first[1] : (w.example_zh || '')
      };
      if (w.pos === 'phrase') {
        if (!PHRASE_DICT[key]) PHRASE_DICT[key] = Object.assign(rec, { normalizedPhrase: true });
      } else {
        registerWord(w.w, rec);
      }
    });
  });
  var PHRASE_KEYS = Object.keys(PHRASE_DICT).sort(function (a, b) {
    return b.split(' ').length - a.split(' ').length || b.length - a.length;
  });
  var PHRASE_MAX_PARTS = PHRASE_KEYS.length ? PHRASE_KEYS[0].split(' ').length : 0;
  var DICT_KEYS = Object.keys(DICT).concat(Object.keys(PHRASE_DICT).map(function (k) { return PHRASE_DICT[k].text; }))
    .filter(function (k, i, arr) { return arr.indexOf(k) === i; })
    .sort(function (a, b) { return b.length - a.length; });
  function lookupRec(w) {
    if (w == null) return null;
    return PHRASE_DICT[readingPhraseKey(w)] || DICT[w] || DICT_LOWER[String(w).normalize('NFC').toLowerCase()] || null;
  }
  // 韩语原文是“词干 + 助词/词尾”的连写词块；整块未收录时回退到最长的基础词。
  function koreanBaseRecord(raw) {
    var token = String(raw || '').normalize('NFC');
    function hit(key) { return key && key !== token ? lookupRec(key) : null; }
    function undoPast(stem) {
      if (/[었았였]$/.test(stem)) stem = stem.slice(0, -1);
      var nfd = stem.normalize('NFD');
      if (nfd.slice(-1) === '\u11BB') stem = nfd.slice(0, -1).normalize('NFC');
      return stem;
    }
    // 先还原常见礼貌体/连接尾，找到完整词干原形；只接受词书里确有依据的结果。
    var tails = [
      ['습니다', '다'], ['합니다', '하다'], ['입니다', '이다'], ['으세요', '다'], ['세요', '다'],
      ['으려고', '다'], ['려고', '다'], ['으러', '다'], ['으러', '다'], ['어요', '다'], ['아요', '다'], ['여요', '다'],
      ['으시', '다'], ['으니', '다'], ['으려면', '다'], ['어서', '다'], ['아서', '다'], ['해서', '하다'], ['어야', '다'],
      ['아야', '다'], ['으면', '다'], ['으면서', '다'], ['으려', '다'], ['어', '다'], ['아', '다'], ['여', '다'],
      ['거나', '다'], ['는데', '다'], ['지만', '다'], ['면서', '다'], ['도록', '다'], ['겠어요', '다'], ['겠다', '다'],
      ['는', '다'], ['은', '다'], ['을', '다'], ['던', '다'], ['면', '다'], ['고', '다'], ['지', '다'], ['게', '다']
    ];
    for (var ti = 0; ti < tails.length; ti++) {
      var suffix = tails[ti][0];
      if (token.length <= suffix.length || token.slice(-suffix.length) !== suffix) continue;
      var stem = token.slice(0, -suffix.length);
      if (/^[어아여]요$|^[었았였]/.test(suffix)) stem = undoPast(stem);
      if (stem && (stem.charCodeAt(stem.length - 1) - 0xAC00) % 28 !== 8) {
        var found = hit(stem + tails[ti][1]);
        if (found) return found;
      }
    }
    // 名词 + 助词：去掉尾助词后查完整基础名词。
    var particles = ['에서부터', '으로부터', '에게서', '한테서', '까지', '부터', '에게', '한테', '으로', '에서', '보다', '처럼', '마다', '이나', '라도', '이랑', '와', '과', '을', '를', '은', '는', '이', '가', '에', '의', '도', '만', '로'];
    for (var pi = 0; pi < particles.length; pi++) {
      var p = particles[pi];
      if (token.length > p.length && token.slice(-p.length) === p) {
        var recPart = hit(token.slice(0, -p.length));
        if (recPart) return recPart;
      }
    }
    for (var n = token.length; n >= 2; n--) {
      var rec = hit(token.slice(0, n));
      if (rec) return rec;
    }
    return null;
  }
  function cardRecordFor(raw) {
    var hit = lookupRec(raw);
    if (!hit && ui.extraRec && ui.extraRec.text === raw) hit = ui.extraRec;
    if (!hit && LANG.code === 'ko') hit = koreanBaseRecord(raw);
    return hit;
  }
  // 日语复用产品已有 JMdict + 去活用规则；仅在词书未收录且用户点词时懒加载。
  var jaFallbackData = null, jaFallbackLoading = null;
  function loadReadingScript(src) {
    return new Promise(function (resolve, reject) {
      var s = root.document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('lookup resource unavailable')); };
      root.document.head.appendChild(s);
    });
  }
  function ensureJapaneseFallback() {
    if (jaFallbackData) return Promise.resolve(jaFallbackData);
    if (jaFallbackLoading) return jaFallbackLoading;
    jaFallbackLoading = (async function () {
      if (!root.DSJaLookupEngine) await loadReadingScript('/static/framework/languages/ja-lookup-engine.js?v=20261219-r1');
      if (!root.DSJaLookupEngine) throw new Error('Japanese lookup engine unavailable');
      if (!root.__DS_JA_LOOKUP_B64__) await loadReadingScript('/static/framework/languages/ja-lookup.js');
      var b64 = String(root.__DS_JA_LOOKUP_B64__ || '');
      if (!b64 || typeof root.atob !== 'function' || typeof root.DecompressionStream !== 'function') throw new Error('Japanese lookup data unavailable');
      var bin = root.atob(b64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var text = await new Response(new Blob([bytes]).stream().pipeThrough(new root.DecompressionStream('gzip'))).text();
      var parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.entries) || !parsed.map) throw new Error('Invalid Japanese lookup data');
      jaFallbackData = parsed;
      return parsed;
    })().catch(function (err) { jaFallbackLoading = null; throw err; });
    return jaFallbackLoading;
  }
  function jaCardRecord(raw, found) {
    if (!found) return null;
    if (found.source === 'grammar') {
      var g = found.grammar || {};
      return { text: raw, roman: '', zh: String(g.text || ''), pos: '', extra: { posDetail: [String(g.kind || '用法提示')] }, normalizedFallback: true, lookupNote: '语法用法提示：按词形规则生成，并非词典释义。' };
    }
    var zh = String(found.zh || ''), en = String(found.en || '');
    if (!zh && !en) return null;
    var means = [];
    if (zh) means.push([String(found.pos || '释义'), zh]);
    if (en) means.push([zh ? '英（JMdict）' : String(found.pos || '释义'), en]);
    return {
      text: raw, roman: String(found.reading || found.key || ''), zh: zh || en, pos: '', extra: { means: means, posDetail: found.pos ? [String(found.pos)] : [] },
      normalizedFallback: true, lookupOriginal: String(found.word || found.key || raw), lookupNote: '释义来自离线词典自动查询，未逐条人工核验。'
    };
  }
  function lookupJapaneseLater(raw, tokenEl) {
    var seq = ++ui.lookupSeq;
    // 原句的相邻词块可补全被误切开的复合词（如「電」+「車」→「電車」）。
    var candidates = [raw], joined = raw, sib = tokenEl && tokenEl.nextElementSibling;
    while (sib && sib.classList && sib.classList.contains('rword') && joined.length < 12) {
      var part = sib.getAttribute('data-word') || sib.textContent || '';
      if (!part) break;
      joined += part; candidates.push(joined); sib = sib.nextElementSibling;
    }
    ui.extraRec = null; ui.lookupPending = true; render();
    ensureJapaneseFallback().then(function (data) {
      if (seq !== ui.lookupSeq || ui.lookupWord !== raw || !root.DSJaLookupEngine) return;
      var found = null, matched = raw;
      for (var i = candidates.length - 1; i >= 0; i--) {
        found = root.DSJaLookupEngine.lookup(data, candidates[i]);
        if (found) { matched = candidates[i]; break; }
      }
      ui.extraRec = jaCardRecord(raw, found);
      if (ui.extraRec && matched !== raw) ui.extraRec.lookupCompound = String(found.word || found.key || matched);
      ui.lookupPending = false;
      render();
    }).catch(function () {
      if (seq !== ui.lookupSeq) return;
      ui.lookupPending = false;
      render();
    });
  }
  function isPlain(ch) { return /[\s。、，．！？!?「」『』（）()…—\-：:；;・]/.test(ch); }
  function tokenizeCJK(text) {
    var src = String(text || ''), out = [], i = 0, raw = '';
    function flushRaw() { if (raw) { out.push({ text: raw, word: true, found: false }); raw = ''; } }
    while (i < src.length) {
      var hit = null;
      for (var k = 0; k < DICT_KEYS.length; k++) { var key = DICT_KEYS[k]; if (src.substr(i, key.length) === key) { hit = key; break; } }
      if (hit) { flushRaw(); out.push({ text: hit, word: true, found: true }); i += hit.length; }
      else if (isPlain(src[i])) { flushRaw(); out.push({ text: src[i], word: false }); i += 1; }
      else { raw += src[i]; i += 1; }
    }
    flushRaw(); return out;
  }
  var WORD_RE = null;
  try { WORD_RE = new RegExp("[\\p{L}\\p{M}\\p{N}]+(?:['’][\\p{L}\\p{M}]+)*", 'gu'); } catch (e) { WORD_RE = null; }
  var WORD_FALLBACK_RE = /[A-Za-zÀ-ÖØ-öø-ÿĀ-žЀ-ӿ]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿĀ-žЀ-ӿ]+)*/g;
  var CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
  function tokenizeWords(text) {
    var src = String(text || ''), basic = [], out = [], last = 0, m;
    var re = WORD_RE || WORD_FALLBACK_RE;
    re.lastIndex = 0;
    while ((m = re.exec(src))) {
      if (m.index > last) basic.push({ text: src.slice(last, m.index), word: false });
      var tok = m[0], rec = lookupRec(tok);
      basic.push({ text: tok, word: true, found: !!rec });
      last = re.lastIndex;
    }
    if (last < src.length) basic.push({ text: src.slice(last), word: false });
    for (var i = 0; i < basic.length;) {
      if (!basic[i].word || !PHRASE_MAX_PARTS) { out.push(basic[i]); i += 1; continue; }
      var parts = [], end = i, hit = null;
      for (var j = i; j < basic.length && parts.length < PHRASE_MAX_PARTS; j++) {
        if (!basic[j].word) continue;
        parts = parts.concat(readingPhraseKey(basic[j].text).split(' ').filter(Boolean));
        end = j;
        if (PHRASE_DICT[parts.join(' ')]) { hit = parts.join(' '); break; }
      }
      if (hit) {
        out.push({ text: basic.slice(i, end + 1).map(function (t) { return t.text; }).join(''), word: true, found: true, phrase: hit });
        i = end + 1;
      } else { out.push(basic[i]); i += 1; }
    }
    return out;
  }
  function tokenize(text) {
    var src = String(text || '');
    return CJK_RE.test(src) ? tokenizeCJK(src) : tokenizeWords(src);
  }
  /* ---------- audio ---------- */
  function clearSpeakingClass() { shell.$$('[data-sent]').forEach(function (el) { el.classList.remove('is-speaking'); }); }
  function syncAudioUI() {
    var bar = $s('#audioBar'); if (!bar) return;
    bar.setAttribute('data-state', audio.active ? (audio.paused ? 'paused' : 'playing') : 'idle');
    var pb = $s('#pauseBtn', bar); if (pb) { pb.textContent = audio.paused ? T.resume : T.pause; pb.setAttribute('aria-label', audio.paused ? T.resume : T.pause); pb.disabled = !audio.active; }
    var sb = $s('#stopBtn', bar); if (sb) sb.disabled = !audio.active;
    clearSpeakingClass();
    if (audio.active && audio.activeIndex >= 0) {
      var el = contentRoot.querySelector('[data-sent="' + audio.activeIndex + '"]');
      if (el) { el.classList.add('is-speaking'); if (!audio.paused) { try { el.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); } catch (e) {} } }
    }
  }
  function stopAudio(rerender) {
    audio.token += 1; audio.active = false; audio.paused = false; audio.activeIndex = -1; audio.indices = [];
    shell.stopSpeak();
    if (rerender) render(); else syncAudioUI();
  }
  function playIndices(indices) {
    if (!indices.length) return;
    var st = (LANG.speech && (LANG.speech.sentenceTag || LANG.speech.defaultTag)) || 'en-US';
    stopAudio(false);
    var article = currentArticle(); if (!article) return;
    var token = audio.token; audio.active = true; audio.paused = false; audio.activeIndex = -1; audio.indices = indices.slice();
    if (root.DSVoice && root.DSVoice.playParts) {
      // 长篇文章优先高质量在线神经音色；网络/服务失败时 DSVoice 自动回退到
      // 本机 Supertonic 快档，逐句预取，不会因原文语种变化而切成英语。
      var parts = indices.map(function (i) { return { text: article.sentences[i].text, sent: i, role: 'narrator', lang: st, engine: 'neural' }; });
      root.DSVoice.playParts(parts, { lang: st, role: 'narrator', engine: 'neural', mini: false,
        onPartStart: function (part, i) { if (token !== audio.token) return; audio.activeIndex = part.sent != null ? part.sent : indices[i]; syncAudioUI(); },
        onFinish: function (err) { if (token !== audio.token) return; audio.active = false; audio.paused = false; audio.activeIndex = -1; syncAudioUI(); if (err) shell.toast(T.audioFallback, true); },
        onStop: function () { if (token !== audio.token) return; audio.active = false; audio.paused = false; audio.activeIndex = -1; syncAudioUI(); },
        onError: function () { if (token !== audio.token) return; audio.active = false; audio.activeIndex = -1; syncAudioUI(); shell.toast(T.audioFallback, true); }
      });
    } else if (root.speechSynthesis) {
      try {
        root.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(indices.map(function (i) { return article.sentences[i].text; }).join(' '));
        u.lang = st; u.rate = .92; u.onend = function () { if (token !== audio.token) return; audio.active = false; audio.activeIndex = -1; syncAudioUI(); };
        root.speechSynthesis.speak(u);
      } catch (e) { audio.active = false; shell.toast(T.audioFallback, true); }
    } else { audio.active = false; shell.toast(T.audioFallback, true); }
    syncAudioUI();
  }
  function togglePause() {
    if (!audio.active) return;
    if (audio.paused) { if (root.DSVoice && root.DSVoice.resume) root.DSVoice.resume(); audio.paused = false; }
    else { if (root.DSVoice && root.DSVoice.pause) root.DSVoice.pause(); audio.paused = true; }
    syncAudioUI();
  }
  /* ---------- helpers ---------- */
  function currentArticle() { return engine.findArticle(curBook(), S.articleId); }
  function statusOf(id) {
    if (S.learned[id]) return 'done'; if (S.wrong[id]) return 'wrong'; if (S.viewed[id]) return 'viewed'; return 'new';
  }
  function statusText(st) { return { done: T.answeredState, wrong: T.wrongState, viewed: T.reviewedState, new: T.unreadState }[st] || T.unreadState; }
  function fontPx() { return { small: 16, medium: 18, large: 21 }[S.font] || 18; }
  function evidenceIndex(article) {
    if (!article || !article.question) return -1;
    var ex = String(article.question.explain || '');
    var m = ex.match(/「([^」]+)」/); if (!m) return -1;
    var quote = m[1].replace(/[。！？!?]+$/, '');
    for (var i = 0; i < article.sentences.length; i++) { if (article.sentences[i].text.replace(/[。！？!?]+$/, '').indexOf(quote) !== -1 || quote.indexOf(article.sentences[i].text.replace(/[。！？!?]+$/, '')) !== -1) return i; }
    return -1;
  }
  /* ---------- render sidebar ---------- */
  function renderSide() {
    var b = curBook();
    var h = '<div class="nav__title"><span>' + esc(T.title) + '</span><span class="ja-seal">' + esc(LANG.displayName) + '</span></div><div class="nav__sub"><button type="button" class="nav__item' + (S.view === 'shelf' ? ' nav__item--active' : '') + '" data-act="shelf"><span>' + esc(T.shelf) + '</span><span class="b">' + b.articles.length + '</span></button></div><div class="nav__divider"></div><div class="nav__title"><span>' + esc(b.name) + '</span></div><div class="rside__list">';
    b.articles.forEach(function (a, i) {
      var st = statusOf(a.id);
      h += '<button type="button" class="rnav' + (S.view === 'reader' && S.articleId === a.id ? ' is-on' : '') + '" data-act="open" data-id="' + esc(a.id) + '"' + (S.view === 'reader' && S.articleId === a.id ? ' aria-current="true"' : '') + '><span class="rnav__no">' + String(i + 1).padStart(2, '0') + '</span><span class="rnav__body"><b>' + esc(a.title) + '</b><small>' + esc((a.title_zh || T.translationPending) + ' · ' + a.level) + '</small></span><span class="gdot gdot--' + st + '" title="' + esc(statusText(st)) + '"></span></button>';
    });
    h += '</div>';
    var side = $s('#sideNav'); if (side) side.innerHTML = h;
  }
  /* ---------- shelf ---------- */
  function renderShelf() {
    var b = curBook();
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: T.shelf }]);
    var h = '<section class="ghead"><div><h2 class="gh1">' + esc(T.shelf) + '</h2><p class="gsub">' + esc(T.shelfSub) + '</p></div><div class="rbooks" role="group" aria-label="' + esc(LANG.labels.bookPicker || '') + '">';
    books.forEach(function (x) { h += '<button type="button" class="rbook' + (x.id === b.id ? ' is-on' : '') + '" data-act="book" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === b.id ? 'true' : 'false') + '">' + esc(x.name) + '</button>'; });
    h += '</div></section><div class="rshelf">';
    b.articles.forEach(function (a, i) {
      var st = statusOf(a.id), ans = S.answers[a.id];
      h += '<article class="rcard" data-article="' + esc(a.id) + '"><div class="rcard__top"><span class="rcard__no">' + String(i + 1).padStart(2, '0') + '</span><span class="pill">' + esc(a.level) + '</span><span class="pill gstatus--' + st + '">' + esc(statusText(st)) + '</span></div><h3 class="rcard__title" lang="' + esc(LANG.language) + '">' + esc(a.title) + '</h3><p class="rcard__zh">' + esc(a.title_zh || T.translationPending) + '</p><p class="rcard__ex" lang="' + esc(LANG.language) + '">' + esc(a.sentences[0] ? a.sentences[0].text : '') + '</p><div class="rcard__meta"><span>' + esc(a.sentences.length + ' ' + T.sentences) + '</span><span>' + esc(fmt(T.minutes, { n: Math.max(1, Math.round(a.sentences.length * 0.35)) })) + '</span>' + (ans ? '<span>' + (ans.correct ? '✓ ' : '· ') + esc(T.comprehension) + '</span>' : '') + '</div><button type="button" class="btn btn--primary rcard__open" data-act="open" data-id="' + esc(a.id) + '">' + esc(T.open) + ' →</button></article>';
    });
    if (!b.articles.length) h += '<div class="gempty"><div class="gempty__mark">空</div><p>' + esc(T.emptyBody) + '</p></div>';
    h += '</div>';
    return h;
  }
  /* ---------- reader ---------- */
  function sentenceText(a, i) {
    var s = a.sentences[i], words = tokenize(s.text), h = '';
    words.forEach(function (w) {
      if (!w.word) h += esc(w.text);
      else h += '<button type="button" class="rword' + (w.found ? '' : ' rword--raw') + '" data-act="word" data-word="' + esc(w.text) + '">' + esc(w.text) + '</button>';
    });
    return h;
  }
  function renderSentences(a) {
    var ev = evidenceIndex(a), h = '', selected = S.sel, mode = S.mode;
    if (mode === 'translation') {
      h += '<p class="rtr-only-note">' + esc(T.translation) + '</p>';
      a.sentences.forEach(function (s, i) {
        var sel = selected.indexOf(i) >= 0;
        h += '<div class="rsent rsent--zh' + (sel ? ' is-selected' : '') + (i === ev ? ' is-evidence' : '') + '" data-sent="' + i + '" role="button" tabindex="0" aria-pressed="' + sel + '"><span class="rsent__no">' + String(i + 1).padStart(2, '0') + '</span><p class="rsent__zh">' + esc(s.zh || T.translationPending) + '</p></div>';
      });
      return h;
    }
    a.sentences.forEach(function (s, i) {
      var sel = selected.indexOf(i) >= 0;
      h += '<div class="rsent' + (sel ? ' is-selected' : '') + (i === ev ? ' is-evidence' : '') + '" data-sent="' + i + '" role="button" tabindex="0" aria-pressed="' + sel + '"><span class="rsent__no">' + String(i + 1).padStart(2, '0') + '</span><div class="rsent__main"><p class="rsent__txt" lang="' + esc(LANG.language) + '">' + sentenceText(a, i) + '</p>' + (mode === 'bilingual' ? '<p class="rsent__zh">' + esc(s.zh || T.translationPending) + '</p>' : '') + '</div><span class="rsent__tick" aria-hidden="true">' + (sel ? '✓' : '+') + '</span></div>';
    });
    return h;
  }
  function parsePoints(text, idx) {
    var pts = [];
    /* Built-in grammar hints below are Japanese-specific (kana/kanji). For
       other writing systems return an honest generic hint instead of applying
       Japanese particle rules to unrelated languages. */
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(String(text || ''))) return ['本句暂无自动语法提示；可结合译文与下方结构拆分理解。'];
    if (/(ます|です|ました|でした|ません|ください|ましょう)[。！？!?]?$/.test(text)) pts.push('句末使用敬体表达（ます / です 等），语气礼貌。');
    if (/(から|まで|より|ながら|ので|のに|ために|ように|ても|けど|が、)/.test(text)) pts.push('包含连接或范围表达，先找连接词，再分别理解前后成分。');
    var ps = ['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'から', 'まで', 'より']; var found = [];
    ps.forEach(function (p) { if (text.indexOf(p) !== -1) found.push(p); });
    if (found.length) pts.push('出现助词：' + found.join('・') + '。助词标记词语在句中的成分，需结合句意判断。');
    if (/[か]$/.test(text.replace(/[。！？!?]+$/, ''))) pts.push('句末有「か」，通常表示疑问。');
    if (!pts.length) pts.push('本句未匹配到内置规则；可结合译文与句末谓语理解。');
    return pts;
  }
  function renderParse(a) {
    if (ui.parseIndex < 0 || ui.parseIndex >= a.sentences.length || S.sel.indexOf(ui.parseIndex) === -1) return '<div class="rparse rparse--empty"><div class="rparse__ico">文</div><h3>' + esc(T.parseTitle) + '</h3><p>' + esc(T.parseHint) + '</p><p class="gnote">' + esc(T.ruleTipSource) + '</p></div>';
    var s = a.sentences[ui.parseIndex], parts = String(s.text).split(/[、。，]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var h = '<div class="rparse"><div class="rparse__head"><h3>' + esc(T.parseTitle) + ' · ' + String(ui.parseIndex + 1).padStart(2, '0') + '</h3><span class="pill">' + esc(T.ruleTipSource) + '</span></div><p class="rparse__src" lang="' + esc(LANG.language) + '">' + esc(s.text) + '</p><div class="rparse__block"><h4>' + esc(T.translationLabel) + '</h4><p>' + esc(s.zh || T.translationPending) + '</p></div><div class="rparse__block"><h4>' + esc(T.structure) + '</h4><p>' + esc(T.structureNote) + '</p><div class="rclauses">' + parts.map(function (p, i) { return '<span><i>' + (i + 1) + '</i>' + esc(p) + '</span>'; }).join('') + '</div></div><div class="rparse__block"><h4>' + esc(T.points) + '</h4><ul>' + parsePoints(s.text, ui.parseIndex).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul><p class="gnote">' + esc(T.pointsNote) + '</p></div></div>';
    return h;
  }
  function renderWordCard() {
    if (!ui.lookupWord) return '';
    var w = ui.lookupWord, rec = cardRecordFor(w), saved = S.savedWords.indexOf(w) !== -1;
    var h = '<div class="rwordcard" role="region" aria-label="' + esc(T.lookupTitle) + '"><div class="rparse__head"><h3>' + esc(T.lookupTitle) + '</h3><button type="button" class="iconbtn" data-act="closeWord" aria-label="' + esc(T.close) + '">✕</button></div>';
    if (!rec && ui.lookupPending) return h + '<p class="rlookup-missing" lang="' + esc(LANG.language) + '">' + esc(w) + '<br>' + (LANG.code === 'ja' ? '查询中…' : esc(T.lookupNoWord)) + '</p></div>';
    if (!rec) return h + '<p class="rlookup-missing"><b lang="' + esc(LANG.language) + '">' + esc(w) + '</b><br>' + esc(T.lookupNoWord) + '</p></div>';
    h += '<div class="rwordcard__head"><strong lang="' + esc(LANG.language) + '">' + esc(rec.text) + '</strong><span class="rwordcard__badge"><button type="button" class="btn rsave' + (saved ? ' is-saved' : '') + '" data-act="saveWord" data-word="' + esc(w) + '"' + (saved ? ' disabled' : '') + '>' + esc(saved ? T.vocabSavedDone : T.vocabSaved) + '</button></span></div>';
    var extra = rec.extra || rec;
    var readingText = rec.roman || '';
    if (extra.kana) readingText += (readingText ? ' · ' : '') + '假名 ' + extra.kana;
    var meansHtml = esc(rec.zh || LANG.labels.missingMeaning || T.lookupMissing);
    if (Array.isArray(extra.means) && extra.means.length > 1) {
      meansHtml += '<span class="rwordcard__senses">' + extra.means.slice(1).map(function (m) { return '<span>' + esc(m[0] || '') + ' ' + esc(m[1] || '') + '</span>'; }).join('') + '</span>';
    }
    var posLabel = Array.isArray(extra.posDetail) && extra.posDetail.length ? extra.posDetail.join('、') : ((LANG.pos && LANG.pos.labels && LANG.pos.labels[rec.pos]) || '');
    var formPairs = ((LANG.forms && LANG.forms.labels) || []).map(function (p) { return extra.forms && extra.forms[p[0]] ? [p[1], extra.forms[p[0]]] : null; }).filter(Boolean);
    var formsText;
    if (formPairs.length) {
      formsText = formPairs.map(function (p) { return p[0] + '：' + p[1]; }).join('；');
    } else {
      var formsKind = extra.formsKind || '';
      var formsNote = extra.formsNote || '';
      if (formsKind === 'noun' || /名词无活用/.test(formsNote)) formsText = '名词无活用（不作词形变化）';
      else if (formsKind === 'other' || /该词性无活用/.test(formsNote)) formsText = '该词性无活用';
      else if (formsKind === 'pending' || /规则未覆盖|活用：未收录/.test(formsNote)) formsText = '活用：未收录（待补）';
      else formsText = T.lookupMissing;
    }
    var formsRow = '';
    if (formPairs.length || formsKind === 'noun' || /名词无活用/.test(extra.formsNote || '') || formsKind === 'other' || /该词性无活用/.test(extra.formsNote || '')) formsRow = '<dt>' + esc(T.forms) + '</dt><dd>' + esc(formsText) + '</dd>';
    h += '<dl class="rwordcard__dl">' + (readingText ? '<dt>' + esc(T.reading) + '</dt><dd>' + esc(readingText) + '</dd>' : '') + '<dt>' + esc(T.meaning) + '</dt><dd>' + meansHtml + '</dd>' + (posLabel ? '<dt>' + esc(T.pos) + '</dt><dd>' + esc(posLabel) + '</dd>' : '') + formsRow;
    if (Array.isArray(extra.pitch) && extra.pitch.length) h += '<dt>' + esc(LANG.labels.pitch || '音调') + '</dt><dd>' + esc(extra.pitch.join(' / ')) + (extra.pitchSource ? ' <span class="gnote">' + esc(extra.pitchSource) + '</span>' : '') + '</dd>';
    h += '</dl>';
    if (rec.example) h += '<div class="rparse__block"><h4>' + esc(T.examples) + '</h4><p lang="' + esc(LANG.language) + '">' + esc(rec.example) + '</p><p class="gnote">' + esc(rec.example_zh || LANG.labels.translationMissing || T.lookupMissing) + '</p></div>';
    if (Array.isArray(extra.ph) && extra.ph.length) h += '<div class="rparse__block"><h4>' + esc(LANG.labels.phrasesTitle || '短语') + '</h4>' + extra.ph.slice(0, 2).map(function (x) { return '<p lang="' + esc(LANG.language) + '">' + esc(x[0]) + '</p><p class="gnote">' + esc(x[1] || '') + '</p>'; }).join('') + '</div>';
    if (Array.isArray(extra.syn) && extra.syn.length) h += '<div class="rparse__block"><h4>' + esc((LANG.labels.synonyms || '近义词')) + '</h4>' + extra.syn.map(function (x) { return '<p>' + esc(x[1] || '') + '</p><p class="gnote">' + esc(x[2] || '') + '</p>'; }).join('') + '</div>';
    if (rec.normalizedFallback) {
      var note = rec.lookupCompound ? '词条：' + rec.lookupCompound + '。' : '';
      if (rec.lookupOriginal && rec.lookupOriginal !== rec.text && rec.lookupOriginal !== rec.lookupCompound) note += '原形：' + rec.lookupOriginal + '。';
      h += '<p class="gnote rlookup-note">' + esc(note + (rec.lookupNote || '')) + '</p>';
    }
    h += '</div>';
    return h;
  }
  function renderComprehension(a) {
    var q = a.question, ans = S.answers[a.id];
    if (!q) return '<section class="rcomp"><div class="gmeta"><span class="pill pill--brand">' + esc(T.comprehension) + '</span></div><p class="gmissing">' + esc(T.questionMissing) + '</p></section>';
    var picked = ans ? ans.picked : ui.pendingPick;
    var h = '<section class="rcomp" id="rComp"><div class="gmeta"><span class="pill pill--brand">' + esc(T.comprehension) + '</span><span class="pill">' + esc(T.ruleTipSource) + '</span></div><h3 class="rcomp__q">' + esc(q.question) + '</h3><p class="gsub">' + esc(ans ? (ans.correct ? T.correct : T.wrongAns) : T.answerHint) + '</p><div class="gopts" role="group" aria-label="' + esc(T.comprehension) + '">';
    (q.options || []).forEach(function (o, i) {
      var cls = 'gopt';
      if (ans) { cls += ' is-locked'; if (i === q.answerNumber) cls += ' is-correct'; else if (i === ans.picked) cls += ' is-wrong'; }
      else if (picked === i) cls += ' is-picked';
      h += '<button type="button" class="' + cls + '" data-act="rpick" data-i="' + i + '"' + (ans ? ' disabled' : '') + ' aria-pressed="' + (picked === i ? 'true' : 'false') + '"><span class="gopt__key">' + 'ABCD'[i] + '</span><span class="gopt__text">' + esc(o) + '</span><span class="gopt__mark" aria-hidden="true">' + (ans && i === q.answerNumber ? '✓' : (ans && i === ans.picked ? '×' : '')) + '</span></button>';
    });
    h += '</div>';
    if (!ans) {
      if (!(q.options || []).length) h += '<p class="gmissing">' + esc(T.optionsMissing) + '</p>';
      h += '<div class="rcomp__actions"><button type="button" class="btn btn--primary" data-act="rsubmit"' + (ui.pendingPick == null ? ' disabled' : '') + '>' + esc(T.submitAnswer) + '</button></div>';
    }
    if (ans) {
      var ev = evidenceIndex(a);
      h += '<div class="gfb ' + (ans.correct ? 'gfb--ok' : 'gfb--bad') + '" role="status"><b>' + esc(ans.correct ? T.correct : T.wrongAns) + '</b>' + (ans.correct ? '' : ' · ' + esc(T.correctAnswer) + '：' + esc(q.options[ans.answerNumber] || '') ) + (q.explain ? '<p><span>' + esc(T.explain) + '</span>' + esc(q.explain) + '</p>' : '') + (ev >= 0 ? '<p class="revidence"><span>' + esc(T.evidenceTitle) + '</span>' + esc(a.sentences[ev].text) + '</p>' : '') + '</div>';
      h += '<div class="rcomp__actions">' + (ans.correct ? '' : '<button type="button" class="btn" data-act="rretry">' + esc(T.retryQuestion) + '</button>') + '</div>';
    }
    h += '</section>';
    return h;
  }
  function renderReader() {
    var a = currentArticle(), b = curBook();
    if (!a) { S.view = 'shelf'; return renderShelf(); }
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: T.shelf, href: '#shelf' }, { label: a.title }]);
    var idx = b.articles.indexOf(a);
    var sel = S.sel, h = '<section class="ghead rhead"><div><div class="gmeta"><span class="pill pill--brand">' + esc(a.level) + '</span><span class="pill">' + esc(T.sentences + ' ' + a.sentences.length) + '</span></div><h2 class="gh1" lang="' + esc(LANG.language) + '">' + esc(a.title) + '</h2><p class="gsub">' + esc(a.title_zh || T.translationPending) + ' · ' + esc(b.name) + '</p></div><button type="button" class="btn" data-act="shelf">' + esc(T.backShelf) + '</button></section>';
    h += '<div class="rtoolbar" id="audioBar" role="toolbar" aria-label="' + esc(T.ariaTools) + '"><div class="rtoolbar__group"><button type="button" class="btn btn--primary" data-act="playAll">▶ ' + esc(T.playAll) + '</button><button type="button" class="btn" data-act="playSel">' + esc(T.playSelected) + ' · ' + sel.length + '</button><button type="button" class="btn" id="pauseBtn" data-act="pause">' + esc(T.pause) + '</button><button type="button" class="btn" id="stopBtn" data-act="stop">' + esc(T.stop) + '</button></div><div class="rtoolbar__group"><span class="rtool__label">' + esc(T.modeLabel || '显示方式') + '</span>';
    ['original', 'bilingual', 'translation'].forEach(function (m) { h += '<button type="button" class="seg' + (S.mode === m ? ' is-on' : '') + '" data-act="mode" data-mode="' + m + '" aria-pressed="' + (S.mode === m ? 'true' : 'false') + '">' + esc(T[m]) + '</button>'; });
    h += '<span class="rtool__label">' + esc(T.fontSize) + '</span>';
    ['small', 'medium', 'large'].forEach(function (f) { h += '<button type="button" class="seg' + (S.font === f ? ' is-on' : '') + '" data-act="font" data-font="' + f + '" aria-pressed="' + (S.font === f ? 'true' : 'false') + '">' + esc(T[f]) + '</button>'; });
    h += '</div></div>';
    h += '<div class="rlay"><div class="rmain"><article class="rpaper rpaper--' + esc(S.font) + '" style="--r-font:' + fontPx() + 'px" aria-label="' + esc(T.ariaText) + '">' + renderSentences(a) + '</article>';
    h += '<div class="rselbar"><span>' + esc(fmt(T.selectedCount, { n: sel.length })) + '</span>' + (sel.length ? '<button type="button" class="btn btn--sm" data-act="clearSel">' + esc(T.clearSel) + '</button>' : '') + '<span class="gnote">' + esc(T.parseHint) + '</span></div>' + renderComprehension(a);
    var footer = '<div class="rfoot"><button type="button" class="btn" data-act="prevArticle"' + (idx <= 0 ? ' disabled' : '') + '>← ' + esc(T.prevArticle) + '</button><button type="button" class="btn" data-act="shelf">' + esc(T.backShelf) + '</button><button type="button" class="btn" data-act="nextArticle"' + (idx >= b.articles.length - 1 ? ' disabled' : '') + '>' + esc(T.nextArticle) + ' →</button></div>';
    h += '</div><aside class="rrail">' + renderWordCard() + renderParse(a) + '</aside></div>' + footer;
    return h;
  }
  function render() {
    var blocked = missingCourse();
    if (blocked) { renderUnavailable(blocked); return; }
    if (S.view === 'reader' && !currentArticle()) S.view = 'shelf';
    // 阅读页的正文列与右侧词卡/句析栏各有独立滚动位置。选句、切显示模式、
    // 查词/收词、提交理解题都会局部重绘，不能把正在阅读的位置重置为顶部。
    var keepTop = contentRoot.scrollTop;
    var oldSideList = $s('.rside__list');
    var keepSide = oldSideList ? oldSideList.scrollTop : 0;
    var h = S.view === 'reader' ? renderReader() : renderShelf();
    contentRoot.innerHTML = '<div class="rpage" data-view="' + esc(S.view) + '">' + h + '</div>';
    renderSide();
    var newSideList = $s('.rside__list');
    if (newSideList) newSideList.scrollTop = keepSide;
    contentRoot.scrollTop = keepTop;
    syncAudioUI();
    if (shell.EXPERIENCE.theme) shell.EXPERIENCE.hydrateIcons($s('#side') || document);
    if (root.innerWidth <= 860) shell.setSide(true);
  }
  function openArticle(id) {
    stopAudio(false);
    var a = engine.openArticle(curBook(), id); if (!a) return;
    reportReadingActivity(a);
    ui.parseIndex = -1; ui.pendingPick = null; ui.lookupWord = null; ui.activeWord = null;
    render();
    contentRoot.scrollTop = 0;
    var sl = $s('.rside__list'); if (sl) sl.scrollTop = 0;
  }
  // A book rail is a view of the unified course, never an independent
  // "reading only" choice. Clicking another shelf delegates to the same
  // course picker/app-shell path used by every other module. Parent-driven
  // updates pass fromCourse=true so course broadcasts do not echo back.
  function routeUnifiedBook(id) {
    var C = root.DSLearningCourse; if (!C || !id) return false;
    var current = C.get(LANG.code);
    if (current && current.books && current.books.reading === id) return false;
    var matches = C.list(LANG.code).filter(function (c) { return c.books && c.books.reading === id; });
    if (!matches.length) return false;
    if (matches.length > 1) {
      if (root.DSLanguageSwitch && typeof root.DSLanguageSwitch.open === 'function') root.DSLanguageSwitch.open();
      return true;
    }
    var c = matches[0];
    if (root.DSLanguageSwitch && typeof root.DSLanguageSwitch.applyCourse === 'function') {
      root.DSLanguageSwitch.applyCourse(LANG.code, c.id);
      return true;
    }
    C.set(LANG.code, c.id, { silent: true, active: true });
    var shell = null;
    try { if (root.parent && root.parent !== root && root.parent.DSLangShell) shell = root.parent.DSLangShell; } catch (e) { /* standalone */ }
    if (shell && typeof shell.applyCourse === 'function') { shell.applyCourse(LANG.code, c.id); return true; }
    root.dispatchEvent(new root.CustomEvent('ds-course-change', { detail: { lang: LANG.code, courseId: c.id, course: c, available: true } }));
    return true;
  }
  function switchBook(id, fromCourse) {
    if (!fromCourse && routeUnifiedBook(id)) return;
    stopAudio(false); S.bookId = bookOf(id).id; writeSharedBook(S.bookId); S.articleId = null; S.view = 'shelf'; engine.save();
    try {
      if (root.history && root.history.replaceState) {
        var u = new URL(root.location.href);
        if (S.bookId) u.searchParams.set('book', S.bookId); else u.searchParams.delete('book');
        root.history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (e) { /* URL reflection is optional */ }
    if (root.DSLanguageSwitch && root.DSLanguageSwitch.refreshEntry) root.DSLanguageSwitch.refreshEntry();
    render();
    contentRoot.scrollTop = 0;
  }
  function toggleSelect(i) {
    var a = currentArticle(); if (!a) return;
    var was = S.sel.indexOf(i) >= 0;
    engine.toggleSelect(i, a.sentences.length);
    if (!was) ui.parseIndex = i; else if (ui.parseIndex === i) ui.parseIndex = S.sel.length ? S.sel[S.sel.length - 1] : -1;
    render();
  }
  function onAct(t, act) {
    var a = currentArticle(), id = t.getAttribute('data-id');
    if (act === 'shelf') { stopAudio(false); engine.setView('shelf'); ui.parseIndex = -1; ui.lookupWord = null; render(); contentRoot.scrollTop = 0; return; }
    if (act === 'book') { switchBook(id); return; }
    if (act === 'open') { openArticle(id); return; }
    if (act === 'prevArticle' || act === 'nextArticle') { var b = curBook(), at = b.articles.indexOf(a), nt = b.articles[at + (act === 'nextArticle' ? 1 : -1)]; if (nt) openArticle(nt.id); return; }
    if (act === 'mode') { engine.setMode(t.getAttribute('data-mode')); render(); return; }
    if (act === 'font') { engine.setFont(t.getAttribute('data-font')); render(); return; }
    if (act === 'clearSel') { engine.clearSelect(); ui.parseIndex = -1; render(); return; }
    if (act === 'playAll') { playIndices(a.sentences.map(function (_, i) { return i; })); return; }
    if (act === 'playSel') { if (!S.sel.length) { shell.toast(fmt(T.selectedCount, { n: 0 }), true); return; } playIndices(S.sel.slice()); return; }
    if (act === 'pause') { togglePause(); return; }
    if (act === 'stop') { stopAudio(true); return; }
    if (act === 'rretry') { engine.resetAnswer(a.id); ui.pendingPick = null; render(); return; }
    if (act === 'rpick') { if (S.answers[a.id]) return; ui.pendingPick = Number(t.getAttribute('data-i')); render(); return; }
    if (act === 'rsubmit') {
      if (ui.pendingPick == null || !a.question) return;
      var correct = ui.pendingPick === a.question.answerNumber;
      engine.answer(a.id, ui.pendingPick, correct); ui.pendingPick = null;
      if (!correct) shell.toast(T.wrongBack, true);
      render();
      var comp = $s('#rComp'); if (comp && comp.scrollIntoView) { try { comp.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
      return;
    }
    if (act === 'word') {
      var rawWord = t.getAttribute('data-word') || '', hitRec = lookupRec(rawWord);
      ui.extraRec = null; ui.lookupWord = hitRec && hitRec.text ? hitRec.text : rawWord; ui.activeWord = ui.lookupWord;
      if (!hitRec && LANG.code === 'ja') { lookupJapaneseLater(rawWord, t); }
      else { ui.lookupPending = false; ui.lookupSeq += 1; render(); }
      var card = $s('.rwordcard'); if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'nearest' }); } catch (e) {} } return;
    }
    if (act === 'closeWord') { ui.lookupWord = null; ui.activeWord = null; ui.lookupPending = false; ui.lookupSeq += 1; render(); return; }
    if (act === 'saveWord') { var saved = engine.addWord(t.getAttribute('data-word')); if (saved) shell.toast(fmt(T.vocabBack, { n: S.savedWords.length })); render(); return; }
  }
  function onClick(e) {
    var t = e.target.closest('[data-act]');
    if (t) { onAct(t, t.getAttribute('data-act')); return; }
    var s = e.target.closest('[data-sent][role="button"]'); if (s) toggleSelect(Number(s.getAttribute('data-sent')));
  }
  contentRoot.addEventListener('click', onClick);
  $s('#sideNav').addEventListener('click', onClick);
  contentRoot.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var s = e.target.closest('[data-sent][role="button"]'); if (s) { e.preventDefault(); toggleSelect(Number(s.getAttribute('data-sent'))); }
  });
  root.addEventListener('beforeunload', function () { audio.token += 1; shell.stopSpeak(); });
  root.addEventListener('ds-learning-book', function (ev) {
    var d = ev && ev.detail || {};
    if (d.module && d.module !== 'reading') return;
    var id = d.bookId || d.id;
    if (id && books.some(function (b) { return b.id === id; })) { switchBook(id, true); $s('#content').scrollTop = 0; }
  });
  root.addEventListener('ds-course-change', function (ev) {
    var d = ev && ev.detail || {};
    if (d.lang && LANG.code && d.lang !== LANG.code) return;
    var C = root.DSLearningCourse;
    if (!C) return;
    if (d.courseId) C.set(LANG.code, d.courseId, { silent: true, active: false });
    var c = currentCatalogCourse(), subject = C.bookFor(LANG.code, 'reading', c);
    if (!subject || !books.some(function (b) { return b.id === subject; })) { render(); return; }
    if (S.bookId !== subject || $s('#courseUnavailable')) { switchBook(subject, true); $s('#content').scrollTop = 0; }
  });
  shell.init(); render();
  setTimeout(notifyShellReady, 0);
})(typeof window !== 'undefined' ? window : globalThis);
