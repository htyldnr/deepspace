/*
 * Shared grammar learning page.
 * All text comes from adapter.labels.grammar and licensed adapter.content.grammarBooks.
 * No language code appears in this file.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework, U = FW.util;
  var LANG = FW.languages.get(document.documentElement.getAttribute('data-lang'));
  var T = LANG.labels.grammar, C = LANG.content, RUNTIME = LANG.runtime || {};
  var shell = root.DSModuleShell.create(LANG, { onTheme: function () {} });
  var $s = shell.$, esc = shell.esc;
  function notifyShellReady(error) {
    try {
      if (root.parent && root.parent !== root) root.parent.postMessage({ type: 'ds-page-ready', lang: LANG.code, module: 'grammar', error: error ? String(error.message || error) : null }, root.location.origin);
    } catch (e) { /* top-level page */ }
  }
  var storageKey = RUNTIME.grammarStorageKey || ('ds-grammar-module-' + LANG.language + '-v1');
  var wordKey = RUNTIME.storageKey;
  function sharedBook() {
    if (!wordKey) return '';
    var ws = FW.storage.readJson(wordKey, null);
    return ws && ws.book ? ws.book : '';
  }
  function writeSharedBook(id) {
    if (!wordKey) return;
    var ws = FW.storage.readJson(wordKey, {}) || {};
    ws.book = id; FW.storage.writeJson(wordKey, ws);
  }
  var engine = FW.grammarEngine.create({ storageKey: storageKey, today: shell.today, dayShift: shell.dayShift, perDay: RUNTIME.grammarPerDay || 5 });
  var S = engine.state;
  var rawBooks = (C && C.grammarBooks) || [];
  var Scope = root.DSGrammarScope;
  var Catalog = root.DSLearningCourse;
  var courses = Catalog && typeof Catalog.list === 'function' ? Catalog.list(LANG.code) : [];
  /* One virtual, cumulative grammar book per unified course. Raw books remain
     the source of licensed material; never mutate them or mix course states. */
  var books = Scope && courses.length ? courses.map(function (c) {
    return Scope.build(LANG.code, rawBooks, c);
  }).filter(function (b) { return b && b.topics.length; }) : rawBooks;
  if (!books.length) {
    $s('#content').innerHTML = '<div class="page"><div class="panel sidebox" role="status">' + esc(T.emptyFree) + '</div></div>';
    shell.init(); setTimeout(notifyShellReady, 0); return;
  }
  function findBook(id) { return books.filter(function (b) { return b.id === id; })[0] || null; }
  function bookOf(id) { return findBook(id) || books[0]; }
  function currentCatalogCourse() {
    var C = root.DSLearningCourse;
    return C ? (C.get(LANG.code) || C.defaultCourse(LANG.code)) : null;
  }
  function missingCourse() {
    var C = root.DSLearningCourse, c = currentCatalogCourse();
    if (!C || !c) return null;
    var subject = C.bookFor(LANG.code, 'grammar', c);
    if (subject && books.some(function (b) { return b.id === subject; })) return null;
    return c;
  }
  function renderUnavailable(c) {
    var C = root.DSLearningCourse, side = $s('#sideNav');
    if (side) side.innerHTML = '<div class="nav__title"><span>' + esc(T.title) + '</span><span>' + esc(c.stage) + '</span></div><div class="nav__hint">' + esc(C.unavailableText(LANG.code, 'grammar', c)) + '</div>';
    $s('#content').innerHTML = '<div class="gpage"><div class="page"><div class="panel sidebox course-unavailable" role="status" id="courseUnavailable">' +
      '<div class="eyebrow" style="font-size:12px;letter-spacing:.08em;opacity:.7;margin-bottom:6px">统一课程 · ' + esc(c.stage) + '</div>' +
      '<h2 style="margin:0 0 10px;font-size:24px">当前课程暂未配置配套语法教材</h2>' +
      '<p style="margin:0 0 14px;line-height:1.8">' + esc(C.unavailableText(LANG.code, 'grammar', c)) + '</p>' +
      (LANG.code === 'en' ? '<p style="margin:0 0 14px;line-height:1.8;opacity:.82">现有英语资源库只有《人教版七年级上册》《新概念英语 1》与 CEFR A1 语法，没有高中语法教材；此处不会拿初中教材冒充高中内容。</p>' : '') +
      '<p style="margin:0 0 14px;line-height:1.8;opacity:.82">当前课程：<b>' + esc(c.name) + '</b>（AI 目标级别 ' + esc(c.aiLevel) + '）。</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn--primary" type="button" data-open-course-picker>切换课程</button><a class="btn" href="/app/' + esc(LANG.code) + '/word">去学当前课程的单词</a></div></div></div></div>';
    var b = $s('[data-open-course-picker]');
    if (b) b.onclick = function () { try { if (root.DSLanguageSwitch && root.DSLanguageSwitch.open) root.DSLanguageSwitch.open(); else { var pe = document.querySelector('.dss-pe'); if (pe) pe.click(); } } catch (x) {} };
    var badge = document.querySelector('.top .badge');
    if (badge) badge.textContent = c.name + ' · 语法未配置';
  }
  function courseScope(c) {
    if (!c) return '';
    if (Scope && Catalog) return Scope.scopeId(LANG.code, c);
    return c.books && c.books.grammar ? c.books.grammar : '';
  }
  if (!findBook(S.bookId)) {
    var initialCourse = currentCatalogCourse();
    var initialScope = courseScope(initialCourse);
    S.bookId = findBook(initialScope) ? initialScope : books[0].id;
  }
  // Knowledge first: a saved "shelf" view from older builds lands on the current
  // grammar book instead of the catalogue. The shelf stays reachable as an extra.
  if (S.view === 'shelf') S.view = 'book';
  try {
    var queryBook = new URLSearchParams(root.location ? root.location.search : '').get('book');
    if (queryBook) {
      var queryCourse = Catalog ? Catalog.findByBook(LANG.code, 'grammar', queryBook) : null;
      var queryScope = queryCourse ? courseScope(queryCourse) : queryBook;
      if (queryBook === S.bookId || findBook(queryBook)) { /* already on the right scoped book */ }
      else if (findBook(queryScope)) S.bookId = queryScope;
    }
  } catch (e) { /* query parsing is optional */ }
  var freePicked = {};
  function curBook() { return bookOf(S.bookId); }
  function reportGrammarActivity(kind, ref, title, detail, extra) {
    if (!LANG.activity || !FW.runtime || typeof FW.runtime.reportActivity !== 'function') return;
    FW.runtime.reportActivity(Object.assign({ language: LANG.activity.language, module: 'grammar', kind: kind, ref: ref, title: title || '', detail: detail || '', amount: 1 }, extra || {}));
  }
  function reportGrammarDone(b, before, started, kind, res) {
    if (!res || !res.done || !started) return;
    Object.keys(engine.state.learner.learned).forEach(function (id) {
      if (before.indexOf(id) === -1) {
        var topic = engine.topicById(b, id);
        reportGrammarActivity('grammar_learned', 'grammar:' + b.id + ':' + id, topic ? topic.title : id, b.name);
      }
    });
    var label = { learn: '今日语法学习', review: '语法到期复习', wrong: '语法错题重练', free: '语法自由练习' }[kind] || '语法练习';
    reportGrammarActivity('practice_session', 'grammar-session:' + started, label, b.name + ' · ' + Object.keys(engine.state.learner.learned).length + ' 条已学', { duration_ms: Math.max(0, Date.now() - Date.parse(started) || 0) });
  }
  function finishGrammar(b) {
    var before = Object.keys(engine.state.learner.learned);
    var started = S.session && S.session.startedAt, kind = S.session && S.session.kind;
    var res = engine.finish(b);
    reportGrammarDone(b, before, started, kind, res);
    return res;
  }
  function finishCheckAdvance(b) {
    var before = Object.keys(engine.state.learner.learned);
    var started = S.session && S.session.startedAt, kind = S.session && S.session.kind;
    var res = engine.advance(b);
    reportGrammarDone(b, before, started, kind, res);
    return res;
  }
  function fmt(s, map) { return String(s || '').replace(/\{(\w+)\}/g, function (_, k) { return map && map[k] != null ? map[k] : ''; }); }
  function statusLabel(st) { return { learned: T.learned, wrong: T.wrong, viewed: T.viewed, new: T.unlearned }[st] || T.unlearned; }
  function statLine(b) { return b.topics.length + ' ' + T.lessons + ' · ' + T.today + ' ' + engine.todayTopics(b).length; }
  function syncBookQuery(id) {
    try {
      if (!root.history || !root.history.replaceState) return;
      var u = new URL(root.location.href);
      if (id) u.searchParams.set('book', id); else u.searchParams.delete('book');
      root.history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { /* URL reflection is optional */ }
  }
  // Grammar shelf cards are shortcuts into the unified course, not a way to
  // silently change grammar while word/reading/AI keep another course.
  function routeUnifiedBook(id) {
    var C = root.DSLearningCourse; if (!C || !id) return false;
    var current = C.get(LANG.code);
    if (current && (C.bookFor(LANG.code, 'grammar', current) === id || current.id === (findBook(id) || {}).courseId)) return false;
    var matches = C.list(LANG.code).filter(function (c) { return C.bookFor(LANG.code, 'grammar', c) === id; });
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
  function setBook(id, rerender, fromCourse) {
    if (!bookOf(id)) return;
    if (!fromCourse && routeUnifiedBook(id)) return;
    S.bookId = bookOf(id).id; writeSharedBook(S.bookId); S.topicId = null; S.session = null; S.view = 'book';
    syncBookQuery(S.bookId);
    if (root.DSLanguageSwitch && root.DSLanguageSwitch.refreshEntry) root.DSLanguageSwitch.refreshEntry();
    if (rerender !== false) { engine.save(); render(); $s('#content').scrollTop = 0; }
  }
  function guard(fn) {
    if (S.session) { shell.confirm(T.leaveTitle, T.leaveText, T.leaveStay, T.leaveConfirm, function () { finishGrammar(curBook()); fn(); }); return; }
    fn();
  }
  function start(kind, topics, opts) {
    var s = engine.startSession(kind, topics, Object.assign({ bookId: curBook().id }, opts || {}));
    if (!s) { shell.toast(T.emptyFree, true); return; }
    render();
    $s('#content').scrollTop = 0;
  }
  function renderSide() {
    var b = curBook();
    var nav = [
      ['today', T.today], ['review', T.review], ['wrongBook', T.wrongBook], ['free', T.free]
    ];
    var html = '<div class="nav__title"><span>' + esc(T.title) + '</span><span class="ja-seal">' + esc(LANG.displayName) + '</span></div><div class="nav__sub">';
    nav.forEach(function (n) { html += '<button type="button" class="nav__item" data-nav="' + n[0] + '"><span>' + esc(n[1]) + '</span>' + (n[0] === 'wrongBook' ? '<span class="b">' + engine.wrongTopics(b).length + '</span>' : '') + '</button>'; });
    html += '</div><div class="nav__divider"></div><div class="nav__title"><span>' + esc(T.topics) + '</span><span>' + b.topics.length + '</span></div><div class="gside__topics" role="list" aria-label="' + esc(T.ariaTopics) + '">';
    b.topics.forEach(function (t) {
      var st = engine.status(b, t.id);
      html += '<button type="button" role="listitem" class="gside__topic' + (S.topicId === t.id && S.view === 'book' ? ' is-on' : '') + '" data-act="topic" data-id="' + esc(t.id) + '"><span class="gdot gdot--' + st + '" aria-hidden="true"></span><span class="gside__name">' + esc(t.title) + '</span><span class="gstatus gstatus--' + st + '">' + esc(statusLabel(st)) + '</span></button>';
    });
    html += '</div><div class="gmore"><button type="button" class="gmore__btn" data-nav="shelf" title="拓展：查看全部语法书架"><span class="gmore__label">拓展</span>' + esc(T.shelf) + '<span class="gmore__chev" aria-hidden="true">→</span></button></div>';
    var side = $s('#sideNav'); if (side) { side.innerHTML = html; side.classList.remove('g-nav'); }
  }
  function renderShelf() {
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: T.shelf }]);
    var h = '<section class="ghead"><div><h2 class="gh1">' + esc(T.shelf) + '</h2><p class="gsub">' + esc(T.shelfSub) + '</p></div></section>';
    h += '<div class="gshelf">';
    books.forEach(function (b, i) {
      var learned = b.topics.filter(function (t) { return !!S.learner.learned[t.id]; }).length;
      var pct = b.topics.length ? Math.round(learned / b.topics.length * 100) : 0;
      h += '<article class="gbook" data-book="' + esc(b.id) + '"><div class="gbook__no">' + String(i + 1).padStart(2, '0') + '</div><div class="gbook__stamp">文法</div><span class="gbook__stage">' + esc(b.stage) + '</span><h3 class="gbook__title">' + esc(b.name) + '</h3><p class="gbook__desc">' + esc(b.desc) + '</p><div class="gbook__meta"><span>' + esc(b.topics.length + ' ' + T.lessons) + '</span><span>' + esc(T.learned + ' ' + learned + ' / ' + b.topics.length) + '</span></div><div class="gbar" aria-hidden="true"><i style="width:' + pct + '%"></i></div><button type="button" class="btn btn--primary gbook__open" data-act="openBook" data-id="' + esc(b.id) + '">' + esc(b.id === S.bookId ? T.current + ' · ' + T.open : T.open) + ' →</button></article>';
    });
    h += '</div>';
    return h;
  }
  function renderLesson(t, b) {
    if (!t) return '<div class="glesson glesson--empty"><p>' + esc(T.emptyFree) + '</p></div>';
    var st = engine.status(b, t.id);
    var idx = b.topics.indexOf(t);
    var h = '<article class="glesson" data-topic="' + esc(t.id) + '">';
    h += '<header class="glesson__head"><div class="gmeta"><span class="pill pill--brand">' + esc(b.stage) + '</span><span class="pill gstatus--' + st + '">' + esc(statusLabel(st)) + '</span></div><h2 class="glesson__title">' + esc(t.title) + '</h2>' + (t.title_en ? '<p class="glesson__alt">' + esc(t.title_en) + '</p>' : '') + '</header>';
    h += '<section class="gblock"><div class="gnum">01</div><div class="gblock__body"><h3 class="gblock__title">' + esc(T.lesson) + '</h3><p class="gdesc">' + esc(t.desc || T.missingBlock) + '</p>' + (t.desc_en ? '<p class="gdesc__en">' + esc(t.desc_en) + '</p>' : '') + '</div></section>';
    h += '<section class="gblock"><div class="gnum">02</div><div class="gblock__body"><h3 class="gblock__title">' + esc(T.examples) + '</h3>';
    (t.examples || []).forEach(function (ex) {
      h += '<div class="gex"><div class="gex__txt"><p lang="' + esc(LANG.language) + '">' + esc(ex.text) + '</p><p class="gex__zh">' + esc(ex.zh || LANG.labels.translationMissing || T.missingBlock) + '</p></div><button type="button" class="spk" data-act="speak" data-text="' + esc(ex.text) + '" aria-label="' + esc(T.examples + '：' + ex.text) + '" title="朗读">' + SPK + '</button></div>';
    });
    if (!(t.examples || []).length) h += '<p class="gmissing">' + esc(T.missingBlock) + '</p>';
    h += '</div></section>';
    h += '<section class="gblock"><div class="gnum">03</div><div class="gblock__body"><h3 class="gblock__title">' + esc(T.quiz) + '</h3><p class="gdesc">' + esc(t.quiz ? t.quiz.question : T.missingBlock) + '</p></div></section>';
    h += '<footer class="glesson__foot"><button type="button" class="btn" data-act="prevTopic"' + (idx <= 0 ? ' disabled' : '') + '>← 上一课</button><div class="glesson__cta"><button type="button" class="btn" data-act="' + (st === 'learned' ? 'unmark' : 'mark') + '" data-id="' + esc(t.id) + '">' + esc(st === 'learned' ? T.unmark : T.markLearned) + '</button><button type="button" class="btn btn--primary" data-act="practiceOne" data-id="' + esc(t.id) + '">' + esc(T.quiz) + ' →</button></div><button type="button" class="btn" data-act="nextTopic"' + (idx >= b.topics.length - 1 ? ' disabled' : '') + '>下一课 →</button></footer>';
    h += '</article>';
    return h;
  }
  function renderBook() {
    var b = curBook();
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }]);
    if (!S.topicId || !engine.topicById(b, S.topicId)) S.topicId = b.topics.length ? b.topics[0].id : null;
    var h = '<section class="ghead"><div><h2 class="gh1">' + esc(T.title) + '</h2><p class="gsub">' + esc(T.sub) + '</p></div><div class="gactions"><button type="button" class="btn btn--primary" data-act="goToday">' + esc(T.startToday) + ' →</button></div></section>';
    h += '<div class="glay"><aside class="gtopics" aria-label="' + esc(T.ariaTopics) + '"><h3 class="gtopics__title">' + esc(T.topics) + ' <span>' + b.topics.length + '</span></h3><div class="gtopics__list">';
    b.topics.forEach(function (t, i) {
      var st = engine.status(b, t.id);
      h += '<button type="button" class="gtopic' + (t.id === S.topicId ? ' is-on' : '') + '" data-act="topic" data-id="' + esc(t.id) + '"' + (t.id === S.topicId ? ' aria-current="true"' : '') + '><span class="gtopic__no">' + String(i + 1).padStart(2, '0') + '</span><span class="gtopic__body"><span class="gtopic__name">' + esc(t.title) + '</span><span class="gtopic__meta"><i class="gdot gdot--' + st + '"></i>' + esc(statusLabel(st)) + '</span></span></button>';
    });
    h += '</div></aside><div class="glesson-wrap">' + renderLesson(engine.topicById(b, S.topicId), b) + '</div></div>';
    return h;
  }
  function topicRows(b, topics, emptyText) {
    if (!topics.length) return '<div class="gempty"><div class="gempty__mark">空</div><p>' + esc(emptyText) + '</p></div>';
    var h = '<div class="grows">';
    topics.forEach(function (t) {
      var st = engine.status(b, t.id);
      h += '<button type="button" class="grow" data-act="topic" data-id="' + esc(t.id) + '"><span class="gdot gdot--' + st + '"></span><span class="grow__title">' + esc(t.title) + '</span><span class="grow__desc">' + esc(t.desc || '') + '</span><span class="gstatus gstatus--' + st + '">' + esc(statusLabel(st)) + '</span></button>';
    });
    return h + '</div>';
  }
  function renderList(view) {
    var b = curBook(), h = '', title = '', sub = '', topics = [], empty = '', cta = '', rule = '';
    if (view === 'today') { title = T.today; sub = T.sub; topics = engine.todayTopics(b); empty = T.emptyToday; cta = topics.length ? '<button type="button" class="btn btn--primary" data-act="startToday">' + esc(T.startToday) + ' →</button>' : ''; rule = fmt(T.todayRule, { n: S.ui.perDay }); }
    if (view === 'review') { title = T.review; sub = T.review; topics = engine.dueTopics(b); empty = T.emptyReview; cta = topics.length ? '<button type="button" class="btn btn--primary" data-act="startReview">' + esc(T.startReview) + ' →</button>' : ''; rule = T.dueRule; }
    if (view === 'wrongBook') { title = T.wrongBook; sub = T.wrongBook; topics = engine.wrongTopics(b); empty = T.emptyWrong; cta = topics.length ? '<button type="button" class="btn btn--primary" data-act="startWrong">' + esc(T.startWrong) + ' →</button>' : ''; rule = T.wrongRule; }
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: title }]);
    h += '<section class="ghead"><div><h2 class="gh1">' + esc(title) + '</h2><p class="gsub">' + esc(rule) + '</p></div><div class="gactions"><button type="button" class="btn" data-act="openBook" data-id="' + esc(b.id) + '">' + esc(T.backBook) + '</button>' + cta + '</div></section>';
    h += '<div class="gpanel">' + topicRows(b, topics, empty) + '</div>';
    return h;
  }
  function renderFree() {
    var b = curBook();
    shell.setHeading(T.title, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: T.free }]);
    // Default to all topics selected the first time this book is opened.
    var key = b.id;
    var picked = freePicked[key] || (freePicked[key] = b.topics.map(function (t) { return t.id; }));
    var n = picked.length;
    var h = '<section class="ghead"><div><h2 class="gh1">' + esc(T.free) + '</h2><p class="gsub">' + esc(T.freePick) + '</p></div><div class="gactions"><button type="button" class="btn" data-act="freeAll">' + esc(T.selectAll) + '</button><button type="button" class="btn" data-act="freeClear">' + esc(T.clearAll) + '</button><button type="button" class="btn btn--primary" data-act="startFree"' + (n ? '' : ' disabled') + '>' + esc(T.startedFree) + ' · ' + n + ' →</button></div></section>';
    h += '<div class="gpanel">';
    b.topics.forEach(function (t) {
      var on = picked.indexOf(t.id) !== -1;
      h += '<label class="gcheck' + (on ? ' is-on' : '') + '"><input type="checkbox" data-act="freeToggle" data-id="' + esc(t.id) + '"' + (on ? ' checked' : '') + '><span class="gcheck__box" aria-hidden="true">' + (on ? '✓' : '') + '</span><span class="gcheck__body"><b>' + esc(t.title) + '</b><small>' + esc(t.desc || '') + '</small></span><span class="gstatus gstatus--' + engine.status(b, t.id) + '">' + esc(statusLabel(engine.status(b, t.id))) + '</span></label>';
    });
    h += '</div>';
    return h;
  }
  function renderPractice() {
    var b = curBook();
    shell.setHeading(T.title + ' · ' + T.practice, T.sub);
    shell.setCrumb([{ label: '学习' }, { label: T.title }, { label: T.practice }]);
    if (!S.session) return renderSummary(b);
    var s = S.session, topic = engine.currentTopic(b), n = s.topicIds.length, idx = s.index;
    var h = '<section class="ghead"><div><h2 class="gh1">' + esc(T.practice) + ' <small>' + esc({ learn: T.today, review: T.review, wrong: T.wrongBook, free: T.free }[s.kind] || T.free) + '</small></h2><p class="gsub">' + esc(fmt(T.progress, { a: idx + 1, b: n })) + '</p></div><button type="button" class="btn" data-act="exitPractice">' + esc(T.exit) + '</button></section>';
    h += '<div class="gbar gbar--lg" role="progressbar" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + (idx + 1) + '"><i style="width:' + Math.round((idx + 1) / n * 100) + '%"></i></div>';
    h += '<div class="gpractice"><article class="gq" data-topic="' + esc(topic ? topic.id : '') + '">';
    if (!topic) { h += '<p>' + esc(T.emptyFree) + '</p>'; }
    else if (!topic.quiz || topic.quiz.type !== 'choice') { h += '<h3 class="gq__title">' + esc(topic.title) + '</h3><p class="gmissing">' + esc(T.unsupported) + '</p>'; }
    else {
      var q = topic.quiz, cur = s.current;
      h += '<div class="gmeta"><span class="pill pill--brand">' + esc(b.stage) + '</span><span class="pill">' + esc(topic.title) + '</span><span class="pill">' + esc(T.quiz) + '</span></div>';
      h += '<h3 class="gq__prompt" lang="' + esc(LANG.language) + '">' + esc(q.question || q.prompt || T.missingBlock) + '</h3><p class="gq__hint">' + esc(cur ? (cur.correct ? T.correct : T.wrongAns) : T.answerHint) + '</p>';
      if (!Array.isArray(q.options) || !q.options.length) h += '<p class="gmissing">' + esc(T.noOptions) + '</p>';
      else {
        h += '<div class="gopts" role="group" aria-label="' + esc(T.quiz) + '">';
        q.options.forEach(function (o, i) {
          var cls = 'gopt';
          if (cur) { cls += ' is-locked'; if (i === cur.answerNumber) cls += ' is-correct'; else if (i === cur.picked) cls += ' is-wrong'; }
          h += '<button type="button" class="' + cls + '" data-act="pick" data-i="' + i + '"' + (cur ? ' disabled' : '') + ' aria-pressed="' + (cur && i === cur.picked ? 'true' : 'false') + '"><span class="gopt__key">' + 'ABCD'[i] + '</span><span class="gopt__text" lang="' + esc(LANG.language) + '">' + esc(o) + '</span><span class="gopt__mark" aria-hidden="true">' + (cur && i === cur.answerNumber ? '✓' : (cur && i === cur.picked ? '×' : '')) + '</span></button>';
        });
        h += '</div>';
      }
      if (cur) {
        h += '<div class="gfb ' + (cur.correct ? 'gfb--ok' : 'gfb--bad') + '" role="status" aria-live="polite"><b>' + esc(cur.correct ? T.correct : T.wrongAns) + '</b>' + (cur.correct ? '' : ' · ' + esc(T.answer) + '：' + esc(q.options[cur.answerNumber] || '')) + (cur.explain ? '<p><span>' + esc(T.explain) + '</span>' + esc(cur.explain) + '</p>' : '') + '<button type="button" class="btn btn--primary" data-act="nextQ">' + esc(idx + 1 >= n ? T.finish : T.next) + ' →</button></div>';
      }
    }
    h += '</article>' + renderSideLesson(b, topic) + '</div>';
    return h;
  }
  function renderSideLesson(b, topic) {
    if (!topic) return '';
    return '<aside class="gsidecard"><h3>' + esc(T.lesson) + '</h3><p class="gsidecard__title">' + esc(topic.title) + '</p><p>' + esc(topic.desc || T.missingBlock) + '</p>' + (topic.examples || []).map(function (ex) { return '<div class="gsidecard__ex"><p lang="' + esc(LANG.language) + '">' + esc(ex.text) + '</p><small>' + esc(ex.zh || LANG.labels.translationMissing || T.missingBlock) + '</small></div>'; }).join('') + '</aside>';
  }
  function renderSummary(b) {
    var r = S.lastResult;
    if (!r) return renderBook();
    var learnedCount = b.topics.filter(function (t) { return !!S.learner.learned[t.id]; }).length;
    var h = '<section class="gsummary panel"><div class="gmeta"><span class="pill pill--brand">' + esc(T.summary) + '</span><span class="pill">' + esc({ learn: T.today, review: T.review, wrong: T.wrongBook, free: T.free }[r.kind] || T.free) + '</span></div><h2 class="gsummary__title">' + esc(r.completed && r.wrongTopicIds.length === 0 ? T.allCorrect : T.summary) + '</h2><div class="gstats"><div class="gstat"><b>' + r.answered + '</b><span>' + esc(T.answered) + '</span></div><div class="gstat"><b>' + r.correctCount + '</b><span>' + esc(T.correctCount) + '</span></div><div class="gstat"><b>' + r.accuracy + '%</b><span>' + esc(T.accuracy) + '</span></div><div class="gstat"><b>' + learnedCount + '</b><span>' + esc(T.learnedTotal) + '</span></div></div>';
    h += '<h3 class="gsubhead">' + esc(T.wrongThisRound) + '</h3>';
    if (r.wrongTopicIds.length) {
      h += '<ul class="gwronglist">' + r.wrongTopicIds.map(function (id) { var t = engine.topicById(b, id); return '<li><button type="button" class="grow" data-act="topicLeave" data-id="' + esc(id) + '"><span class="gdot gdot--wrong"></span><span class="grow__title">' + esc(t ? t.title : id) + '</span><span class="gstatus gstatus--wrong">' + esc(T.wrong) + '</span></button></li>'; }).join('') + '</ul>';
    } else h += '<p class="gsub">' + esc(T.noWrong) + '</p>';
    h += '<div class="gsummary__actions">' + (r.wrongTopicIds.length ? '<button type="button" class="btn btn--primary" data-act="retryWrong">' + esc(T.retryWrong) + ' →</button>' : '') + '<button type="button" class="btn" data-act="backBook">' + esc(T.backToBook) + '</button></div></section>';
    return h;
  }
  var SPK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  function scopeNotice(b) {
    if (!b || !b.scope) return '';
    var boundary = ' 高于 ' + b.targetLevel + ' 的语法不纳入当前课程。';
    return '<section class="panel gscope-note" role="note" aria-label="累积语法范围" style="margin:0 0 18px;padding:16px 20px;line-height:1.8">' +
      '<b>累积语法范围 · 课程上限 ' + esc(b.targetLevel) + '</b>' +
      '<p style="margin:6px 0 0">' + esc((b.notice || '') + (b.notice ? ' ' : '') + '共 ' + b.topics.length + ' 条语法，已按知识点去重；已收录并纳入：' + (b.includedBooks || []).map(function (x) { return x.name + '（' + x.level + ' · ' + x.count + ' 条）'; }).join('、') + '。' + boundary) + '</p>' +
      '</section>';
  }
  /* 重绘保位：非英语语法页的整页正文重绘时，目录列表 .gtopics__list、
     侧栏目录 .gside__topics 与 #content 都按当前身份保存滚动位置。
     同一知识点/同一题揭晓反馈保留位置；换知识点、下一题、换书从顶部开始。 */
  var scrollMemo = { page: {}, topics: {}, side: {} };
  var renderedScrollIds = null;
  function scrollIdentities() {
    var b = curBook(), book = b ? b.id : '', view = S.view || '', sess = S.session;
    var page = view + '|' + book;
    if (view === 'book') page += '|' + (S.topicId || '');
    else if (view === 'practice') page += '|' + (sess ? (sess.kind || '') + '|' + sess.index : 'summary');
    return { page: page, topics: 'book|' + book, side: 'side|' + book };
  }
  function captureRenderedScroll() {
    var ids = renderedScrollIds; if (!ids) return;
    if (ids.page) scrollMemo.page[ids.page] = $s('#content').scrollTop;
    var top = $s('.gtopics__list'); if (ids.topics && top) scrollMemo.topics[ids.topics] = top.scrollTop;
    var side = $s('.gside__topics'); if (ids.side && side) scrollMemo.side[ids.side] = side.scrollTop;
  }
  function restoreRenderedScroll(ids) {
    $s('#content').scrollTop = Math.max(0, Number(scrollMemo.page[ids.page]) || 0);
    var top = $s('.gtopics__list'); if (top) top.scrollTop = Math.max(0, Number(scrollMemo.topics[ids.topics]) || 0);
    var side = $s('.gside__topics'); if (side) side.scrollTop = Math.max(0, Number(scrollMemo.side[ids.side]) || 0);
  }
  function render() {
    var blocked = missingCourse();
    captureRenderedScroll();
    if (blocked) { renderedScrollIds = null; renderUnavailable(blocked); return; }
    var b = curBook(), view = S.view, h = '';
    if (view === 'practice') h = renderPractice();
    else if (view === 'shelf') h = renderShelf();
    else if (view === 'free') h = renderFree();
    else if (view === 'today' || view === 'review' || view === 'wrongBook') h = renderList(view);
    else h = renderBook();
    h = scopeNotice(b) + h;
    $s('#content').innerHTML = '<div class="gpage" data-view="' + esc(view) + '">' + h + '</div>';
    renderSide();
    shell.$$('#sideNav .nav__item').forEach(function (el) { el.classList.toggle('nav__item--active', el.getAttribute('data-nav') === view); });
    shell.$$('#sideNav .gmore__btn').forEach(function (el) { el.classList.toggle('is-on', view === 'shelf'); });
    if (shell.EXPERIENCE.theme) shell.EXPERIENCE.hydrateIcons($s('#side') || document);
    if (root.innerWidth <= 860) shell.setSide(true);
    var ids = scrollIdentities();
    restoreRenderedScroll(ids);
    renderedScrollIds = ids;
  }
  function navTo(view) {
    guard(function () {
      S.session = S.session || null;
      if (view === 'shelf') S.view = 'shelf';
      else if (view === 'book') S.view = 'book';
      else if (view === 'free') { S.view = 'free'; }
      else { S.view = view; }
      engine.save(); render();
      $s('#content').scrollTop = 0;
    });
  }
  function onClick(e) {
    if (e.type === 'click' && e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'freeToggle') return;
    var nav = e.target.closest('[data-nav]');
    if (nav && nav.getAttribute('data-nav')) { navTo(nav.getAttribute('data-nav')); return; }
    var t = e.target.closest('[data-act]'); if (!t) {
      var bk = e.target.closest('.gbook'); if (bk) { setBook(bk.getAttribute('data-book')); }
      return;
    }
    var act = t.getAttribute('data-act'), id = t.getAttribute('data-id'), b = curBook();
    if (act === 'openBook' || act === 'goShelf') { setBook(id || b.id); return; }
    if (act === 'goToday') { navTo('today'); return; }
    if (act === 'topic' || act === 'topicLeave') {
      guard(function () {
        if (S.session) S.session = null;
        if (act === 'topic' && (S.view === 'wrongBook' || S.view === 'review' || S.view === 'today')) { S.view = 'book'; }
        engine.openTopic(b, id); S.view = 'book'; render(); $s('#content').scrollTop = 0;
      }); return;
    }
    if (act === 'prevTopic' || act === 'nextTopic') {
      var at = b.topics.indexOf(engine.topicById(b, S.topicId));
      var nt = b.topics[at + (act === 'nextTopic' ? 1 : -1)]; if (nt) { engine.openTopic(b, nt.id); render(); } return;
    }
    if (act === 'mark') {
      var markedTopic = engine.topicById(b, id);
      if (engine.markLearned(id, 'manual') && markedTopic) reportGrammarActivity('grammar_learned', 'grammar:' + b.id + ':' + id, markedTopic.title, b.name + ' · 手动已学');
      render(); return;
    }
    if (act === 'unmark') { engine.unmarkLearned(id); render(); return; }
    if (act === 'practiceOne') {
      var topic = engine.topicById(b, id); if (!topic) return;
      var stBefore = engine.status(b, id);
      start(stBefore === 'learned' ? 'review' : 'learn', [topic]);
      return;
    }
    if (act === 'startToday') { start('learn', engine.todayTopics(b)); return; }
    if (act === 'startReview') { start('review', engine.dueTopics(b)); return; }
    if (act === 'startWrong') { start('wrong', engine.wrongTopics(b)); return; }
    if (act === 'startFree') {
      var picked = (freePicked[b.id] || []).map(function (x) { return engine.topicById(b, x); }).filter(Boolean);
      if (!picked.length) { shell.toast(T.noSelect, true); return; }
      start('free', picked); return;
    }
    if (act === 'freeAll') { freePicked[b.id] = b.topics.map(function (x) { return x.id; }); render(); return; }
    if (act === 'freeClear') { freePicked[b.id] = []; render(); return; }
    if (act === 'freeToggle') {
      var arr = freePicked[b.id] || (freePicked[b.id] = []);
      if (t.checked) { if (arr.indexOf(id) === -1) arr.push(id); } else arr = arr.filter(function (x) { return x !== id; });
      freePicked[b.id] = arr; engine.save(); render(); return;
    }
    if (act === 'pick') {
      var answerTopic = engine.currentTopic(b);
      var r = engine.answer(b, Number(t.getAttribute('data-i')));
      if (r && r.error === 'unsupported') shell.toast(T.unsupported, true);
      if (r && !r.error && answerTopic) reportGrammarActivity(r.correct ? 'grammar_reviewed' : 'grammar_wrong', 'grammar-answer:' + b.id + ':' + answerTopic.id + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 7), answerTopic.title, b.name + ' · 即时巩固');
      render(); return;
    }
    if (act === 'nextQ') { finishCheckAdvance(b); render(); return; }
    if (act === 'exitPractice') {
      shell.confirm(T.leaveTitle, T.leaveText, T.leaveStay, T.leaveConfirm, function () { finishGrammar(b); S.view = 'book'; engine.save(); render(); }); return;
    }
    if (act === 'retryWrong') {
      var ws = (S.lastResult.wrongTopicIds || []).map(function (x) { return engine.topicById(b, x); }).filter(Boolean);
      start('wrong', ws); return;
    }
    if (act === 'backBook') { S.view = 'book'; S.session = null; engine.save(); render(); $s('#content').scrollTop = 0; return; }
    if (act === 'speak') { shell.speakOne(t.getAttribute('data-text')); return; }
  }
  shell.init();
  $s('#content').addEventListener('click', onClick);
  $s('#content').addEventListener('change', onClick);
  $s('#sideNav').addEventListener('click', onClick);
  root.addEventListener('ds-learning-book', function (ev) {
    var d = ev && ev.detail || {};
    if (d.module && d.module !== 'grammar') return;
    var id = d.bookId || d.id;
    if (!findBook(id) && Catalog) {
      var rawCourse = Catalog.findByBook(LANG.code, 'grammar', id);
      if (rawCourse) id = courseScope(rawCourse);
    }
    if (!id || !findBook(id)) return;
    guard(function () { setBook(id, undefined, true); });
  });
  root.addEventListener('ds-course-change', function (ev) {
    var d = ev && ev.detail || {};
    if (d.lang && LANG.code && d.lang !== LANG.code) return;
    var C = root.DSLearningCourse;
    if (!C) return;
    if (d.courseId) C.set(LANG.code, d.courseId, { silent: true, active: false });
    var c = currentCatalogCourse(), subject = C.bookFor(LANG.code, 'grammar', c);
    if (!subject || !books.some(function (b) { return b.id === subject; })) { render(); return; }
    if (S.bookId !== subject || $s('#courseUnavailable')) {
      guard(function () { setBook(subject, true, true); });
    }
  });
  render();
  setTimeout(notifyShellReady, 0);
})(typeof window !== 'undefined' ? window : globalThis);
