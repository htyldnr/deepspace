/*
 * DeepSpace learning framework — shared, language-agnostic core.
 *
 * This file must not mention a concrete language, book, speech locale or DOM node.
 * Language packs register an adapter (see /static/framework/languages/en.js).
 * Page controllers own DOM rendering; this core owns reusable state and rules.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DSFramework = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var VERSION = '1.0.0';

  /* ---------- small DOM-free helpers ---------- */
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function dayShift(key, n) {
    var p = String(key).split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  }
  function shuffle(items, rng) {
    rng = rng || Math.random;
    var a = items.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function stripTags(html) { return String(html == null ? '' : html).replace(/<[^>]*>/g, ''); }

  var storage = {
    readJson: function (key, fallback) {
      try {
        var raw = root.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    writeJson: function (key, value) {
      try { root.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try { root.localStorage.removeItem(key); } catch (e) {}
    }
  };

  /* ---------- language registry ---------- */
  var registry = Object.create(null);
  var languages = {
    register: function (code, adapter) {
      if (!code || !adapter || typeof adapter !== 'object') throw new Error('Invalid language adapter');
      if (registry[code]) throw new Error('Language already registered: ' + code);
      adapter.code = code;
      registry[code] = Object.freeze(adapter);
      return registry[code];
    },
    get: function (code) {
      if (!registry[code]) throw new Error('Unknown language adapter: ' + code);
      return registry[code];
    },
    has: function (code) { return !!registry[code]; },
    list: function () { return Object.keys(registry); }
  };

  /* ---------- tiny event bus ---------- */
  function createEmitter() {
    var listeners = Object.create(null);
    return {
      on: function (name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); return function () { this.off(name, fn); }.bind(this); },
      off: function (name, fn) { listeners[name] = (listeners[name] || []).filter(function (x) { return x !== fn; }); },
      emit: function (name, payload) { (listeners[name] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) {} }); }
    };
  }

  /* ---------- word learning state machine (pure, per language/book) ---------- */
  function defaultUi() {
    // These are UI capabilities shared by current English pages. Language-specific
    // values (speech tag, phonetics, tokenizer…) belong in the language adapter.
    return {
      display: 'all', sort: 'level', groupSize: 20, bigGroups: 10, layout: 'single',
      phonetic: 'both', spellPhon: true, packAnim: true, sideCollapsed: false,
      search: '', listTab: 0, freeGroups: [0], freeMode: 'spell', popOpen: false,
      poolSearch: '', poolSort: 'book', poolTime: 'all', poolType: 'all', poolWrong: 'all', poolTab: 0,
      theme: 'light', audioOutput: ''
    };
  }
  function defaultProg() {
    return { startIndex: 0, perDay: 10, reviewTotal: 30, learned: {}, learnedAt: {}, learnedBy: {}, wrong: {}, wrongAt: {}, fsrs: {}, daily: null };
  }
  function defaultStore() {
    return {
      book: 'cet4', view: 'wordlist', ui: defaultUi(), books: {},
      session: null, detailWord: null, returnView: 'wordlist'
    };
  }
  function mergeStore(saved) {
    var out = Object.assign(defaultStore(), saved || {});
    out.ui = Object.assign(defaultUi(), (saved && saved.ui) || {});
    out.books = (saved && saved.books) || {};
    return out;
  }
  function normalizeProg(p) {
    p = p || defaultProg();
    p.learned = p.learned || {}; p.learnedAt = p.learnedAt || {}; p.learnedBy = p.learnedBy || {};
    p.wrong = p.wrong || {}; p.wrongAt = p.wrongAt || {}; p.fsrs = p.fsrs || {};
    if (typeof p.perDay !== 'number') p.perDay = 10;
    if (typeof p.reviewTotal !== 'number') p.reviewTotal = 30;
    if (typeof p.startIndex !== 'number') p.startIndex = 0;
    return p;
  }
  function newDaily(date, words) {
    return {
      date: date, words: words || [], viewed: {}, transOk: {}, spellOk: {},
      phase: words && words.length ? 'new' : 'done',
      reviewWords: null, randomWords: null, torn: false, i: 0
    };
  }
  function createSessionRecord(overrides) {
    return Object.assign({
      id: null, _server: false, localOnly: false, groups: null, group_size: null, _answered: {},
      kind: 'today', mode: 'translate', words: [], label: '练习', back: 'wordlist',
      i: 0, answers: {}, sel: null, revealed: false, typed: '', wrongThis: 0,
      skipped: false, done: false, startedAt: Date.now(), elapsedMs: 0, _optWord: null, _opts: null
    }, overrides || {});
  }
  function recordAnswer(session, word, ok) {
    if (session.answers[word]) return;
    session.answers[word] = { ok: !!ok, wrong: session.wrongThis || 0 };
  }

  function createWordEngine(deps) {
    if (!deps || typeof deps.words !== 'function') throw new Error('wordEngine needs words(bookId)');
    var words = deps.words;
    var today = deps.today || function () { return dateKey(new Date()); };
    var shift = deps.dayShift || dayShift;

    function pickNew(id, p) {
      var list = words(id) || [];
      var out = [];
      for (var i = Math.max(0, p.startIndex || 0); i < list.length; i++) {
        var w = list[i].w;
        if (!p.learned[w]) { out.push(w); if (out.length >= p.perDay) break; }
      }
      return out;
    }
    function ensureDaily(id, p) {
      var t = today();
      if (!p.daily || p.daily.date !== t) {
        p.daily = newDaily(t, pickNew(id, p));
      }
      var d = p.daily;
      d.viewed = d.viewed || {}; d.transOk = d.transOk || {}; d.spellOk = d.spellOk || {};
      // Vocabulary can arrive after the daily record was created (async book load).
      if (!Array.isArray(d.words) || (!d.words.length && (words(id) || []).length)) {
        var fresh = pickNew(id, p);
        if (fresh.length) { d.words = fresh; d.phase = 'new'; }
        else if (!Array.isArray(d.words)) d.words = [];
      }
      if (typeof d.i !== 'number') d.i = 0;
      if (typeof d.torn !== 'boolean') d.torn = false;
      if (d.phase !== 'done' && d.phase !== 'learned' && d.words.length === 0) d.phase = 'done';
      return d;
    }
    function reconcileToday(p) {
      var d = p.daily; if (!d || !d.words.length) return;
      if (d.words.every(function (w) { return p.learned[w]; })) { d.phase = 'done'; return; }
      if (d.phase === 'done') d.phase = d.words.every(function (w) { return d.viewed[w]; }) ? 'learned' : 'new';
      else if (d.phase !== 'learned' && d.words.every(function (w) { return d.viewed[w]; })) d.phase = 'learned';
    }
    function markLearned(p, w, by) {
      if (p.learned[w] && by === 'auto') return;
      p.learned[w] = true; p.learnedAt[w] = today(); p.learnedBy[w] = by;
      if (!p.fsrs[w]) p.fsrs[w] = { due: shift(today(), 1), stability: 1 };
    }
    function markWrong(p, w) {
      p.wrong[w] = (p.wrong[w] || 0) + 1;
      p.wrongAt[w] = today();
    }
    function autoLearnToday(p, d, w) {
      if (d.transOk[w] && d.spellOk[w] && !p.learned[w]) markLearned(p, w, 'auto');
    }
    function stateOf(p, w) {
      if (p.learned[w]) return ['已学', 'st--ok'];
      if ((p.wrong[w] || 0) > 0) return ['错词', 'st--wrong'];
      return ['未学', 'st--none'];
    }
    function todayLabel(p) {
      if (!p.daily.words.length) return '今日学习完成';
      var d = p.daily;
      if (d.phase === 'done') return '今日学习完成';
      if (d.phase === 'learned') return '继续学习';
      return '今日学习';
    }
    return {
      pickNew: pickNew, ensureDaily: ensureDaily, reconcileToday: reconcileToday,
      markLearned: markLearned, markWrong: markWrong, autoLearnToday: autoLearnToday,
      stateOf: stateOf, todayLabel: todayLabel
    };
  }

  return {
    VERSION: VERSION,
    util: { esc: esc, pad2: pad2, dateKey: dateKey, dayShift: dayShift, shuffle: shuffle, clamp: clamp, clone: clone, stripTags: stripTags },
    storage: storage,
    languages: languages,
    createEmitter: createEmitter,
    wordEngine: {
      defaultUi: defaultUi, defaultProg: defaultProg, defaultStore: defaultStore,
      mergeStore: mergeStore, normalizeProg: normalizeProg, newDaily: newDaily,
      createSessionRecord: createSessionRecord, recordAnswer: recordAnswer,
      create: createWordEngine
    }
  };
});
