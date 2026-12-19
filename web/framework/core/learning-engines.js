/*
 * DeepSpace shared grammar & reading state engines.
 * Language-agnostic: no language codes, book ids or DOM access live here.
 * Adapters provide licensed content; pages provide presentation.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW) throw new Error('DeepSpace core must load before learning engines');
  var U = FW.util, storage = FW.storage;

  function normalizeGrammar(raw, cfg) {
    raw = raw && typeof raw === 'object' ? raw : {};
    raw.learner = raw.learner && typeof raw.learner === 'object' ? raw.learner : {};
    raw.learner.viewed = raw.learner.viewed || {};
    raw.learner.learned = raw.learner.learned || {};
    raw.learner.wrong = raw.learner.wrong || {};
    raw.learner.fsrs = raw.learner.fsrs || {};
    raw.ui = raw.ui || {};
    raw.ui.perDay = U.clamp(Number(raw.ui.perDay) || cfg.perDay || 5, 1, 50);
    return raw;
  }
  function createGrammarEngine(cfg) {
    cfg = cfg || {};
    var key = cfg.storageKey, today = cfg.today, dayShift = cfg.dayShift;
    var state = normalizeGrammar(storage.readJson(key, {}), cfg);
    if (!state.view) state.view = 'shelf';
    function save() { storage.writeJson(key, state); }
    function bookTopics(book) { return (book && Array.isArray(book.topics)) ? book.topics : []; }
    function topicById(book, id) { return bookTopics(book).filter(function (t) { return t.id === id; })[0] || null; }
    function dueTopics(book) {
      var t = today();
      return bookTopics(book).filter(function (x) {
        var f = state.learner.fsrs[x.id];
        return state.learner.learned[x.id] && f && f.due <= t;
      });
    }
    function wrongTopics(book) {
      return bookTopics(book).filter(function (x) { return (state.learner.wrong[x.id] || 0) > 0; });
    }
    function todayTopics(book) {
      var learnedToday = Object.keys(state.learner.learned).filter(function (id) {
        return state.learner.learned[id] && state.learner.learned[id].date === today() && topicById(book, id);
      }).length;
      var quota = Math.max(0, state.ui.perDay - learnedToday);
      return bookTopics(book).filter(function (x) { return !state.learner.learned[x.id]; }).slice(0, quota);
    }
    function status(book, id) {
      if (state.learner.learned[id]) return 'learned';
      if ((state.learner.wrong[id] || 0) > 0) return 'wrong';
      if (state.learner.viewed[id]) return 'viewed';
      return 'new';
    }
    function markLearned(id, by, quietSave) {
      if (state.learner.learned[id]) return false;
      state.learner.learned[id] = { date: today(), by: by || 'manual' };
      state.learner.fsrs[id] = { due: dayShift(today(), 1), stability: 1 };
      if (!quietSave) save();
      return true;
    }
    function unmarkLearned(id) {
      delete state.learner.learned[id];
      delete state.learner.fsrs[id];
      save();
    }
    function intervalFor(stability) {
      if (stability <= 1) return 1;
      if (stability === 2) return 3;
      if (stability === 3) return 7;
      return U.clamp(Math.round(3 * Math.pow(2.5, stability - 3)), 7, 365);
    }
    function openTopic(book, id) {
      var topic = topicById(book, id);
      if (!topic) return null;
      state.view = 'book'; state.bookId = book.id; state.topicId = id;
      if (!state.learner.viewed[id]) state.learner.viewed[id] = today();
      save();
      return topic;
    }
    function startSession(kind, topics, options) {
      options = options || {};
      topics = (topics || []).filter(Boolean);
      if (!topics.length) return null;
      var ids = [];
      topics.forEach(function (t) { if (ids.indexOf(t.id) === -1) ids.push(t.id); });
      state.lastConfig = { kind: kind, topicIds: ids, mode: options.mode || 'choice', bookId: options.bookId || state.bookId || '' };
      state.view = 'practice';
      state.session = { kind: kind, topicIds: ids, mode: 'choice', index: 0, answers: [], current: null, startedAt: new Date().toISOString() };
      state.lastResult = null;
      save();
      return state.session;
    }
    function currentTopic(book) {
      if (!state.session) return null;
      return topicById(book, state.session.topicIds[state.session.index]);
    }
    function answer(book, picked) {
      var s = state.session, topic = s && currentTopic(book);
      if (!topic || !topic.quiz) return { error: 'unsupported' };
      if (s.current) return { error: 'answered', current: s.current };
      var q = topic.quiz;
      if (q.type !== 'choice' || !Array.isArray(q.options) || !q.options.length) return { error: 'unsupported' };
      if (!Number.isInteger(picked) || picked < 0 || picked >= q.options.length) return { error: 'invalid' };
      var correct = picked === q.answerNumber, id = topic.id;
      if (!correct) {
        var prev = state.learner.wrong[id];
        state.learner.wrong[id] = { count: (prev && prev.count || 0) + 1, last: today() };
        state.learner.fsrs[id] = { due: dayShift(today(), 1), stability: 1 };
        if (state.learner.learned[id]) state.learner.learned[id].date = state.learner.learned[id].date || today();
      } else if (s.kind === 'review' && state.learner.learned[id]) {
        var stability = Math.min(365, ((state.learner.fsrs[id] && state.learner.fsrs[id].stability) || 1) + 1);
        state.learner.fsrs[id] = { due: dayShift(today(), intervalFor(stability)), stability: stability };
      }
      s.current = { topicId: id, picked: picked, correct: correct, answerNumber: q.answerNumber, explain: q.explain || '' };
      s.answers.push({ topicId: id, picked: picked, correct: correct });
      save();
      return Object.assign({}, s.current, { error: null });
    }
    function resultSummary(s) {
      var total = s.topicIds.length, ans = s.answers || [], ok = ans.filter(function (a) { return a.correct; }).length;
      var wrong = []; ans.forEach(function (a) { if (!a.correct && wrong.indexOf(a.topicId) === -1) wrong.push(a.topicId); });
      return {
        kind: s.kind, total: total, answered: ans.length, correctCount: ok,
        accuracy: ans.length ? Math.round(ok / ans.length * 100) : 0, wrongTopicIds: wrong,
        learnedTopicIds: Object.keys(state.learner.learned), completed: ans.length >= total,
        at: new Date().toISOString()
      };
    }
    function advance(book) {
      var s = state.session;
      if (!s || !s.current) return { error: 'pending' };
      if (s.index + 1 < s.topicIds.length) { s.index += 1; s.current = null; save(); return { done: false, index: s.index }; }
      return finish(book);
    }
    function finish(book) {
      var s = state.session;
      if (!s) return state.lastResult ? { done: true, result: state.lastResult } : { error: 'no-session' };
      var result = resultSummary(s), ids = s.topicIds;
      if (result.completed && result.wrongTopicIds.length === 0) {
        if (s.kind === 'learn') ids.forEach(function (id) { markLearned(id, 'auto', true); });
        if (s.kind === 'wrong' && result.answered === result.total) ids.forEach(function (id) { delete state.learner.wrong[id]; });
      }
      // Recompute learned list after automatic updates.
      result.learnedTopicIds = Object.keys(state.learner.learned);
      state.lastResult = result; state.lastConfig = state.lastConfig || { kind: s.kind, topicIds: ids, mode: s.mode, bookId: book && book.id };
      state.session = null; state.view = 'practice'; save();
      return { done: true, result: result };
    }
    function abandon() { state.session = null; state.view = 'book'; save(); }
    return {
      get state() { return state; }, save: save, bookTopics: bookTopics, topicById: topicById, status: status,
      dueTopics: dueTopics, wrongTopics: wrongTopics, todayTopics: todayTopics,
      markLearned: markLearned, unmarkLearned: unmarkLearned, openTopic: openTopic,
      startSession: startSession, currentTopic: currentTopic, answer: answer, advance: advance, finish: finish, abandon: abandon,
      intervalFor: intervalFor,
      setPerDay: function (n) { state.ui.perDay = U.clamp(Number(n) || 1, 1, 50); save(); }
    };
  }

  function normalizeReading(raw, cfg) {
    raw = raw && typeof raw === 'object' ? raw : {};
    raw.view = raw.view || 'shelf'; raw.mode = ['original', 'bilingual', 'translation'].indexOf(raw.mode) >= 0 ? raw.mode : 'bilingual';
    raw.font = ['small', 'medium', 'large'].indexOf(raw.font) >= 0 ? raw.font : 'medium';
    raw.sel = Array.isArray(raw.sel) ? raw.sel.map(Number).filter(Number.isInteger) : [];
    raw.learned = raw.learned || {}; raw.viewed = raw.viewed || {}; raw.answers = raw.answers || {}; raw.wrong = raw.wrong || {}; raw.savedWords = Array.isArray(raw.savedWords) ? raw.savedWords : [];
    return raw;
  }
  function createReadingEngine(cfg) {
    cfg = cfg || {};
    var key = cfg.storageKey, today = cfg.today, dayShift = cfg.dayShift;
    var state = normalizeReading(storage.readJson(key, {}), cfg);
    function save() { storage.writeJson(key, state); }
    function findArticle(book, id) { return ((book && book.articles) || []).filter(function (a) { return a.id === id; })[0] || null; }
    function openArticle(book, id) {
      var a = findArticle(book, id); if (!a) return null;
      state.articleId = id; state.view = 'reader'; state.sel = []; state.bookId = book.id;
      if (!state.viewed[id]) state.viewed[id] = today();
      save(); return a;
    }
    function setMode(mode) { if (['original', 'bilingual', 'translation'].indexOf(mode) >= 0) { state.mode = mode; save(); } }
    function setFont(font) { if (['small', 'medium', 'large'].indexOf(font) >= 0) { state.font = font; save(); } }
    function toggleSelect(i, total) {
      i = Number(i); if (!Number.isInteger(i) || i < 0 || i >= total) return state.sel;
      var at = state.sel.indexOf(i); if (at >= 0) state.sel.splice(at, 1); else { state.sel.push(i); state.sel.sort(function (a, b) { return a - b; }); }
      save(); return state.sel;
    }
    function clearSelect() { state.sel = []; save(); }
    function answer(id, picked, correct) {
      var prev = state.answers[id];
      if (prev) return prev;
      var rec = { picked: picked, correct: !!correct, at: today() };
      state.answers[id] = rec;
      if (correct) { state.learned[id] = today(); delete state.wrong[id]; }
      else { state.wrong[id] = (state.wrong[id] || 0) + 1; }
      save(); return rec;
    }
    function resetAnswer(id) { delete state.answers[id]; save(); }
    function addWord(word) { if (word && state.savedWords.indexOf(word) === -1) { state.savedWords.push(word); save(); return true; } return false; }
    return {
      get state() { return state; }, save: save, findArticle: findArticle, openArticle: openArticle,
      setMode: setMode, setFont: setFont, toggleSelect: toggleSelect, clearSelect: clearSelect,
      answer: answer, resetAnswer: resetAnswer, addWord: addWord,
      setView: function (v) { state.view = v; save(); }
    };
  }
  FW.grammarEngine = { create: createGrammarEngine };
  FW.readingEngine = { create: createReadingEngine };
})(typeof window !== 'undefined' ? window : globalThis);
