/* DeepSpace persistent application shell.
 *
 * One document owns the window. Each (language, module) page is loaded once
 * as a same-origin frame and kept alive when hidden. Language / textbook /
 * module switches only change which frame is visible and update the address
 * bar with history.pushState. No page is reloaded for an in-app switch.
 */
(function () {
  'use strict';
  var LANGS = { en: '英语', ja: '日语', de: '德语', fr: '法语', es: '西班牙语', ko: '韩语' };
  var MODULES = { word: 1, grammar: 1, phonetic: 1, reading: 1, ai: 1, chat: 1, calendar: 1 };
  var FRAME_FLAG = '__ds_frame';
  /* Bump when a raw module document changes shape: bypasses a stale browser
     cache entry that may still hold the old full-page copy. */
  var ASSET_VERSION = '20261219-r61';
  /* Explicit opt-in for the original assistant pages. It is carried in the
     normal /app URL so reload, bookmarks and the frame's own history agree. */
  var legacyAi = new URLSearchParams(location.search || '').get('legacy') === '1';
  function legacyMode(module) { return legacyAi && (module === 'ai' || module === 'chat'); }
  /* Keep the current language's core modules and the other languages' active
     module warm at the same time. */
  var MAX_FRAMES = 18;
  var useTick = 0;
  var stage = document.getElementById('shellStage');
  var loader = document.getElementById('shellLoader');
  var frames = Object.create(null);
  var activeKey = '';
  var boot = window.__DS_SHELL_BOOT__ || {};
  /* Hydrate the shared course catalog from the server profile before any
     frame is created. Browser localStorage is per origin/port; packaged
     desktop builds may reopen on a different port, and only the last active
     course lives in the legacy profile.course_id field. */
  (function hydrateCoursesFromBoot() {
    var C = window.DSLearningCourse;
    if (!C) return;
    var map = (boot && boot.coursesByLang && typeof boot.coursesByLang === 'object') ? boot.coursesByLang : {};
    Object.keys(map).forEach(function (code) {
      var id = map[code];
      if (id && C.find(code, id)) C.set(code, id, { silent: true, active: false });
    });
    if (boot && boot.lang && boot.course && C.find(boot.lang, boot.course)) {
      C.set(boot.lang, boot.course, { silent: true, active: false });
    }
  })();
  var loaderTimer = 0;
  var warmTimer = 0;
  var warmQueue = [];

  /* The loader must already match the saved light/dark theme on first paint,
     so a dark-mode learner never sees a white flash between frames. It must
     also follow the one shared preference while frames stay alive: toggling
     theme in any module (or another tab) updates the owned document shell
     immediately instead of waiting for a full reload. */
  function syncShellTheme() {
    try {
      var shellSettings = JSON.parse(localStorage.getItem('ds-shared-settings-v1') || '{}') || {};
      document.documentElement.classList.toggle('shell-dark', shellSettings.theme === 'dark');
    } catch (e) { /* storage may be disabled */ }
  }
  syncShellTheme();
  window.addEventListener('storage', function (ev) {
    if (!ev.key || ev.key === 'ds-shared-settings-v1') syncShellTheme();
  });
  window.addEventListener('focus', syncShellTheme);

  function isLang(code) { return !!LANGS[code]; }
  function normalizeModule(code) {
    /* The old standalone English chat entry is retired: it bypassed the
       unified course-aware AI workspace. Keep the URL as an alias only. */
    if (code === 'chat') return 'ai';
    return MODULES[code] ? code : 'word';
  }
  function moduleForLang(lang, module) {
    if (module === 'chat') return 'ai';
    return module;
  }

  /* The single source of truth for the raw document of a (language, module). */
  function pageFor(lang, module) {
    if (module === 'word') {
      return { file: lang + '-word.html', params: {} };
    }
    if (module === 'grammar') {
      if (lang === 'en') return { file: 'grammar-module.html', params: { kind: 'grammar' } };
      return { file: lang + '-grammar.html', params: {} };
    }
    if (module === 'phonetic') {
      if (lang === 'en') return { file: 'grammar-module.html', params: { kind: 'phonetic' } };
      return null;
    }
    if (module === 'reading') {
      if (lang === 'en') return { file: 'ai-module.html', params: { view: 'read' } };
      return { file: lang + '-reading.html', params: {} };
    }
    if (module === 'ai') {
      return { file: lang === 'en' ? 'ai-module.html' : lang + '-ai.html', params: {} };
    }
    if (module === 'chat') {
      return { file: lang === 'en' ? 'ai-module.html' : lang + '-ai.html', params: {} };
    }
    if (module === 'calendar') {
      return { file: 'study-calendar.html', params: { lang: lang, ui: 'zh' } };
    }
    return null;
  }

  function catalog() { return window.DSLearningCourse || null; }

  function courseFor(lang, module, input) {
    var C = catalog();
    if (!C) return null;
    return C.resolve(lang, module || 'word', input || '');
  }

  function subjectBook(lang, module, c) {
    var C = catalog();
    return c && C ? (C.bookFor(lang, module, c) || '') : '';
  }

  function rawUrl(lang, module, book) {
    var page = pageFor(lang, module);
    if (!page) return '';
    var c = courseFor(lang, module, book);
    var subject = c ? subjectBook(lang, module, c) : String(book || '');
    var params = new URLSearchParams();
    Object.keys(page.params).forEach(function (k) { params.set(k, page.params[k]); });
    params.set(FRAME_FLAG, '1');
    params.set('__v', ASSET_VERSION);
    if (c) params.set('course', c.id);
    if (subject && (module === 'word' || module === 'grammar' || (module === 'reading' && lang !== 'en'))) {
      params.set('book', subject);
    }
    if (legacyMode(module)) params.set('legacy', '1');
    return '/static/' + page.file + '?' + params.toString();
  }

  function browserUrl(lang, module, book) {
    var path = '/app/' + lang + '/' + module;
    var c = courseFor(lang, module, book);
    var query = [];
    if (c) query.push('course=' + encodeURIComponent(c.id));
    else if (book && (module === 'word' || module === 'grammar' || (module === 'reading' && lang !== 'en'))) query.push('book=' + encodeURIComponent(book));
    if (legacyMode(module)) query.push('legacy=1');
    return path + (query.length ? '?' + query.join('&') : '');
  }

  function showLoader() {
    clearTimeout(loaderTimer);
    if (loader) loader.hidden = false;
  }
  function hideLoader() {
    clearTimeout(loaderTimer);
    if (loader) loader.hidden = true;
  }

  function stopMedia(entry) {
    if (!entry || !entry.loaded) return;
    try {
      var win = entry.iframe.contentWindow;
      if (!win) return;
      if (win.speechSynthesis && typeof win.speechSynthesis.cancel === 'function') win.speechSynthesis.cancel();
      var doc = win.document;
      if (doc) {
        var media = doc.querySelectorAll('audio,video');
        for (var i = 0; i < media.length; i++) {
          try { if (!media[i].paused) media[i].pause(); } catch (e) { /* ignore */ }
        }
      }
      try { win.dispatchEvent(new CustomEvent('ds-shell-hide')); } catch (e2) { /* older engines */ }
    } catch (e) { /* frame navigating or unavailable */ }
  }

  function syncTitle(entry) {
    if (!entry || !entry.loaded) return;
    try {
      var title = entry.iframe.contentDocument && entry.iframe.contentDocument.title;
      if (title) document.title = title;
    } catch (e) { /* ignore */ }
  }

  function sendCourse(entry, c) {
    if (!entry || !c) return;
    if (!entry.loaded || !entry.pageReady) { entry.pendingCourse = c.id; return; }
    var subject = subjectBook(entry.lang, entry.module, c);
    entry.courseId = c.id;
    entry.currentCourse = c.id;
    entry.course = c;
    entry.book = subject;
    entry.appliedBook = subject;
    entry.currentBook = subject;
    try {
      var win = entry.iframe.contentWindow;
      win.dispatchEvent(new win.CustomEvent('ds-course-change', {
        bubbles: true,
        detail: {
          lang: entry.lang, module: entry.module, courseId: c.id, course: c,
          bookId: subject, available: !!(subject || entry.module === 'ai' || entry.module === 'chat' || entry.module === 'calendar')
        }
      }));
      /* Keep each same-origin module's own history in step with the course
         that was just applied. This does not reload it; it only prevents a
         frame-level refresh from reopening the previous course URL. */
      var nextRaw = rawUrl(entry.lang, entry.module, c.id);
      if (nextRaw && (win.location.pathname + win.location.search) !== nextRaw) {
        win.history.replaceState(win.history.state, '', nextRaw);
      }
    } catch (e) { /* frame navigating */ }
  }

  function deliverCourse(entry) {
    var id = entry.pendingCourse;
    if (!id) return;
    if (!entry.loaded || !entry.pageReady) return;
    entry.pendingCourse = '';
    var C = catalog();
    var c = C && C.find(entry.lang, id);
    if (c) sendCourse(entry, c);
  }

  function deliverBook(entry) {
    if (entry.pendingCourse) return deliverCourse(entry);
    var book = entry.pendingBook;
    if (!book) return;
    entry.pendingBook = '';
    if (entry.module !== 'word' && entry.module !== 'grammar' && entry.module !== 'reading') return;
    if (entry.module === 'reading' && entry.lang === 'en') return;
    if (entry.book === book) return;
    if (!entry.loaded || !entry.pageReady) {
      entry.pendingBook = book;
      return;
    }
    var C = catalog();
    if (C) {
      var c = C.resolve(entry.lang, entry.module, book);
      if (c) { sendCourse(entry, c); return; }
    }
    try {
      var win = entry.iframe.contentWindow;
      win.dispatchEvent(new win.CustomEvent('ds-learning-book', {
        bubbles: true,
        detail: { module: entry.module, bookId: book, language: entry.lang }
      }));
      entry.book = book;
      entry.appliedBook = book;
    } catch (e) { /* ignore */ }
  }

  function queueCourse(entry, c) {
    if (!entry || !c) return;
    if (entry.courseId === c.id && entry.loaded && entry.pageReady) { entry.currentCourse = c.id; return; }
    entry.currentCourse = c.id;
    entry.currentBook = subjectBook(entry.lang, entry.module, c);
    entry.pendingCourse = c.id;
    if (entry.loaded && entry.pageReady) deliverCourse(entry);
  }

  function queueBook(entry, book) {
    book = String(book || '');
    if (!book) return;
    var C = catalog();
    if (C) {
      var c = C.resolve(entry.lang, entry.module, book);
      if (c) { queueCourse(entry, c); return; }
    }
    entry.currentBook = book;
    if (entry.book === book) { entry.pendingBook = ''; return; }
    entry.pendingBook = book;
    if (entry.loaded && entry.pageReady) deliverBook(entry);
  }

  /* Apply one user-facing course to every loaded module of that language.
     The course catalog is the shared source of truth; each module derives its
     own subject textbook (or an explicit "not configured" state) from it. */
  function applyCourse(lang, courseId, opts) {
    opts = opts || {};
    var C = catalog();
    if (!C || !isLang(lang)) return null;
    var c = C.find(lang, courseId);
    if (!c) return null;
    C.set(lang, c.id, { silent: true, active: opts.active !== false });
    broadcastCourse(lang, c, '');
    var now = describeActive();
    if (now && now.lang === lang) {
      var url = browserUrl(lang, now.module, c.id);
      /* The address bar and history entry belong to the course that is
         actually applied. Without this the page could show the new course
         while the URL still pointed at the old one. */
      history.replaceState({ lang: lang, module: now.module, book: c.id }, '', url);
    }
    return c;
  }

  function broadcastCourse(lang, c, exceptKey) {
    for (var k in frames) {
      var entry = frames[k];
      if (!entry || entry.lang !== lang || k === exceptKey) continue;
      if (entry.courseId === c.id && entry.pendingCourse === '') continue;
      queueCourse(entry, c);
    }
  }

  /* A frame is visible-ready only after its own application has reported its
     first real render (or a legacy page's generous fallback expires). Document
     load alone is not enough: async bootstraps still show an empty template. */
  function markEntryReady(entry, error) {
    if (!entry || entry.pageReady) return;
    clearTimeout(entry.fallbackTimer);
    entry.fallbackTimer = 0;
    entry.loaded = true;
    entry.pageReady = true;
    entry.readyAt = Math.round(performance.now());
    entry.readyError = error || null;
    entry.readyResolve(entry);
    if (entry.pendingCourse) deliverCourse(entry);
    else if (entry.currentBook && entry.book !== entry.currentBook) entry.pendingBook = entry.currentBook;
    if (entry.pendingBook && !entry.pendingCourse) deliverBook(entry);
    if (activeKey === entry.key) {
      hideLoader();
      syncTitle(entry);
    }
  }

  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin) return;
    var data = ev.data || {};
    if (data.type !== 'ds-page-ready') return;
    for (var k in frames) {
      var entry = frames[k];
      if (entry && entry.iframe.contentWindow === ev.source) {
        markEntryReady(entry, data.error || null);
        break;
      }
    }
  });

  function describeActive() {
    var sep = activeKey.indexOf(':');
    if (sep < 0) return null;
    return { lang: activeKey.slice(0, sep), module: activeKey.slice(sep + 1) };
  }

  function createFrame(lang, module, options) {
    options = options || {};
    var key = lang + ':' + module;
    if (frames[key]) return frames[key];
    var iframe = document.createElement('iframe');
    iframe.className = 'ds-frame';
    iframe.setAttribute('title', '深空学习空间');
    iframe.setAttribute('tabindex', '-1');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('inert', '');
    iframe.setAttribute('allow', 'autoplay; fullscreen; microphone');
    iframe.setAttribute('data-lang', lang);
    iframe.setAttribute('data-module', module);
    var readyResolve;
    var initialCourse = courseFor(lang, module, options.withBook ? options.book : '');
    var initialBook = initialCourse ? subjectBook(lang, module, initialCourse) : (options.withBook ? String(options.book || '') : '');
    var entry = {
      key: key,
      lang: lang,
      module: module,
      iframe: iframe,
      loaded: false,
      pageReady: false,
      readyError: null,
      fallbackTimer: 0,
      ready: new Promise(function (resolve) { readyResolve = resolve; }),
      readyResolve: function (value) { readyResolve(value); },
      book: initialBook,
      pendingBook: '',
      currentBook: initialBook,
      appliedBook: initialBook,
      courseId: initialCourse ? initialCourse.id : '',
      currentCourse: initialCourse ? initialCourse.id : '',
      course: initialCourse,
      pendingCourse: '',
      requestedAt: Math.round(performance.now()),
      readyAt: 0,
      lastUsed: ++useTick
    };
    iframe.addEventListener('load', function () {
      entry.loaded = true;
      if (entry.pageReady) {
        if (entry.pendingCourse) deliverCourse(entry);
        else if (entry.currentBook && entry.book !== entry.currentBook) entry.pendingBook = entry.currentBook;
        if (entry.pendingBook && !entry.pendingCourse) deliverBook(entry);
        if (activeKey === key) { hideLoader(); syncTitle(entry); }
        return;
      }
      if (activeKey === key) showLoader();
      clearTimeout(entry.fallbackTimer);
      /* Legacy pages that do not speak the ready protocol still have to be
         able to open; every refactored learning page reports explicitly. */
      entry.fallbackTimer = setTimeout(function () { markEntryReady(entry); }, entry.module === 'chat' ? 1200 : 5000);
    });
    var src = rawUrl(lang, module, options.withBook ? options.book : '');
    iframe.src = src;
    stage.appendChild(iframe);
    frames[key] = entry;
    return entry;
  }

  function deactivate(entry) {
    if (!entry) return;
    entry.iframe.classList.remove('is-active');
    entry.iframe.setAttribute('aria-hidden', 'true');
    entry.iframe.setAttribute('tabindex', '-1');
    entry.iframe.setAttribute('inert', '');
    stopMedia(entry);
  }

  function activateFrame(entry, book) {
    activeKey = entry.key;
    entry.lastUsed = ++useTick;
    for (var k in frames) {
      if (k !== entry.key && frames[k].iframe.classList.contains('is-active')) deactivate(frames[k]);
    }
    if (book) queueBook(entry, book);
    if (!entry.loaded || !entry.pageReady) showLoader();
    else hideLoader();
    entry.iframe.classList.add('is-active');
    entry.iframe.removeAttribute('inert');
    entry.iframe.setAttribute('tabindex', '0');
    entry.iframe.setAttribute('aria-hidden', 'false');
    try {
      entry.iframe.contentWindow.dispatchEvent(new Event('ds-frame-show'));
    } catch (e) { /* frame still loading */ }
    if (entry.pageReady) syncTitle(entry);
  }

  function navigate(lang, module, book, opts) {
    opts = opts || {};
    if (!isLang(lang)) lang = 'en';
    module = normalizeModule(module || 'word');
    module = moduleForLang(lang, module);
    book = book ? String(book) : '';
    var C = catalog();
    var c = C ? C.resolve(lang, module, book) : null;
    if (C && c) {
      C.set(lang, c.id, { silent: true, active: true });
      broadcastCourse(lang, c, lang + ':' + module);
    }
    var key = lang + ':' + module;
    if (key === activeKey && !opts.force) {
      var current = frames[key];
      if (current) current.lastUsed = ++useTick;
      if (current && c) queueCourse(current, c);
      else if (current && book) queueBook(current, book);
      if (!opts.noHistory) {
        var keepUrl = browserUrl(lang, module, (c && c.id) || book || (current && current.book) || '');
        if (keepUrl !== location.pathname + location.search) history.replaceState({ lang: lang, module: module, book: book }, '', keepUrl);
      }
      return current;
    }
    var entry = frames[key];
    if (entry) {
      activateFrame(entry, '');
      if (c) queueCourse(entry, c);
      else if (book) queueBook(entry, book);
    } else {
      entry = createFrame(lang, module, { withBook: !!(c || book), book: c ? c.id : book });
      activateFrame(entry, '');
    }
    if (!opts.noHistory) {
      var url = browserUrl(lang, module, (c && c.id) || book);
      if (opts.replace) history.replaceState({ lang: lang, module: module, book: book }, '', url);
      else history.pushState({ lang: lang, module: module, book: book }, '', url);
    }
    trimFrames();
    /* Warm what this learner is likely to open next for whichever language
       is now active. The initial call used to happen only once for the boot
       language, so a cross-language switch landed in a cold module set. */
    if (entry.pageReady) {
      scheduleWarm(lang, module);
    } else {
      entry.ready.then(function () {
        if (activeKey === entry.key) scheduleWarm(lang, module);
      });
    }
    return entry;
  }

  /* Hidden pages stay alive for instant back-switching, but a long session
     across six languages and several modules must not keep every document in
     memory. Release only the least-recently-used hidden frame beyond budget. */
  function trimFrames() {
    var keys = Object.keys(frames);
    if (keys.length <= MAX_FRAMES) return;
    keys.sort(function (a, b) { return frames[a].lastUsed - frames[b].lastUsed; });
    var excess = keys.length - MAX_FRAMES;
    for (var i = 0; i < keys.length && excess > 0; i++) {
      var key = keys[i];
      var entry = frames[key];
      if (!entry || key === activeKey) continue;
      stopMedia(entry);
      clearTimeout(entry.fallbackTimer);
      entry.fallbackTimer = 0;
      try { entry.iframe.src = 'about:blank'; } catch (e) { /* ignore */ }
      if (entry.iframe.parentNode) entry.iframe.parentNode.removeChild(entry.iframe);
      delete frames[key];
      excess--;
    }
  }

  function warm(lang, module, book) {
    if (!isLang(lang)) return;
    module = normalizeModule(module || 'word');
    module = moduleForLang(lang, module);
    if (!pageFor(lang, module)) return;
    var key = lang + ':' + module;
    book = String(book || '');
    var existing = frames[key];
    if (existing) {
      if (book) queueBook(existing, book);
      return;
    }
    if (key === activeKey) return;
    createFrame(lang, module, { withBook: !!book, book: book, appliedAtSrc: !!book });
    trimFrames();
  }

  /* Resolve only when the requested language/module document has actually
     finished its first render. The picker waits on this while keeping the
     current page visible, so a language switch never swaps to a loading
     screen or to another language's document. */
  function whenReady(lang, module, book) {
    if (!isLang(lang)) return Promise.resolve(null);
    module = normalizeModule(module || 'word');
    module = moduleForLang(lang, module);
    book = String(book || '');
    var key = lang + ':' + module;
    var entry = frames[key];
    var c = courseFor(lang, module, book);
    if (!entry) {
      entry = createFrame(lang, module, { withBook: !!(c || book), book: c ? c.id : book });
      trimFrames();
    } else if (c && entry.courseId !== c.id) {
      queueCourse(entry, c);
    } else if (book && !c) {
      queueBook(entry, book);
    }
    if (entry.pageReady) return Promise.resolve(entry);
    return entry.ready.then(function () { return frames[key] === entry ? entry : whenReady(lang, module, book); });
  }

  /* After the first real render, use idle time to warm what the learner is
     most likely to open next:
       1) the active language's core modules (so the rail is instant);
       2) the active module in the other languages (so language switching is
          instant). Frames are real, already-parsed documents — not just a
          speculative network prefetch. Cache size is bounded by MAX_FRAMES. */
  function scheduleWarm(lang, module) {
    clearTimeout(warmTimer);
    warmQueue = [];
    function add(code, mod, input) {
      mod = moduleForLang(code, normalizeModule(mod));
      if (code === lang && mod === module) return;
      if (!pageFor(code, mod)) return;
      var key = code + ':' + mod;
      if (frames[key] || warmQueue.some(function (x) { return x.lang === code && x.module === mod; })) return;
      warmQueue.push({ lang: code, module: mod, input: input || '' });
    }
    var core = ['word', 'grammar', 'reading', 'phonetic', 'ai', 'calendar'];
    if (lang === 'en') core.push('chat');
    core.forEach(function (mod) { add(lang, mod, ''); });
    Object.keys(LANGS).forEach(function (code) {
      if (code !== lang) add(code, module, '');
    });
    if (!warmQueue.length) return;
    var last = 0;
    var pump = function () {
      var item = warmQueue.shift();
      if (!item) return;
      var now = Date.now();
      if (now - last < 90) { warmQueue.unshift(item); warmTimer = setTimeout(pump, 70); return; }
      last = now;
      warm(item.lang, item.module, item.input);
      warmTimer = setTimeout(function () {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(pump, { timeout: 700 });
        else pump();
      }, 80);
    };
    warmTimer = setTimeout(function () {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(pump, { timeout: 700 });
      else pump();
    }, 260);
  }

  /* Address used inside a frame (old /static link or new /app link). */
  function parseHref(href) {
    var u;
    try { u = new URL(href, location.origin); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    var parts = u.pathname.split('/');
    var name = (parts[parts.length - 1] || '').toLowerCase();
    var q = u.searchParams;
    var book = q.get('course') || q.get('book') || '';
    var lang = '';
    var module = '';
    if (u.pathname.indexOf('/app/') === 0 && parts.length >= 4) {
      lang = parts[2] || '';
      module = parts[3] || 'word';
      return isLang(lang) ? { lang: lang, module: normalizeModule(module), book: book } : null;
    }
    if (name === 'study-calendar.html') {
      lang = (q.get('lang') || (describeActive() && describeActive().lang) || 'en').toLowerCase();
      if (!isLang(lang)) lang = 'en';
      return { lang: lang, module: 'calendar', book: '' };
    }
    if (name === 'word-module.html') return { lang: 'en', module: 'word', book: book };
    if (name === 'grammar-module.html') return { lang: 'en', module: q.get('kind') === 'phonetic' ? 'phonetic' : 'grammar', book: book };
    if (name === 'ai-module.html') return { lang: 'en', module: q.get('view') === 'read' ? 'reading' : 'ai', book: book };
    if (name === 'ai-chat.html') return { lang: 'en', module: 'chat', book: '' };
    var m = name.match(/^([a-z]{2})-(word|grammar|reading|ai|chat)\.html$/);
    if (m && isLang(m[1]) && m[2] !== 'chat') {
      return { lang: m[1], module: m[2], book: book };
    }
    return null;
  }

  function openUrl(href) {
    var target = parseHref(href);
    if (!target) { location.href = href; return; }
    navigate(target.lang, target.module, target.book, { push: true });
  }

  function activate(info) {
    if (!info) return;
    var target = info.targetUrl ? parseHref(info.targetUrl) : null;
    var lang = (target && target.lang) || info.lang || 'en';
    var module = (target && target.module) || info.module || 'word';
    if (target && target.module === 'chat' && info.module !== 'chat') module = info.module;
    if (!target && info.module === 'calendar') module = 'calendar';
    navigate(lang, module, info.courseId || info.bookId || info.book || '', { push: true });
  }

  function noteBook(lang, module, book) {
    var C = catalog();
    var c = C ? (C.find(lang, book) || C.findByBook(lang, module, book)) : null;
    if (c) {
      C.set(lang, c.id, { silent: true, active: true });
      broadcastCourse(lang, c, '');
      var activeNow = describeActive();
      if (activeNow && activeNow.lang === lang) history.replaceState({ lang: lang, module: activeNow.module, book: c.id }, '', browserUrl(lang, activeNow.module, c.id));
      return c;
    }
    var entry = frames[lang + ':' + module];
    if (entry && book) {
      entry.book = String(book);
      entry.appliedBook = String(book);
      var active = describeActive();
      if (active && active.lang === lang && active.module === module) {
        history.replaceState({ lang: lang, module: module, book: entry.book }, '', browserUrl(lang, module, entry.book));
      }
    }
  }

  function onPopState() {
    var target = parseHref(location.pathname + location.search);
    if (!target) {
      var current = describeActive();
      if (current) target = { lang: current.lang, module: current.module, book: '' };
      else return;
    }
    navigate(target.lang, target.module, target.book, { noHistory: true });
  }

  window.DSLangShell = {
    version: 1,
    languages: LANGS,
    navigate: navigate,
    warm: warm,
    openUrl: openUrl,
    activate: activate,
    applyCourse: applyCourse,
    courseFor: courseFor,
    noteBook: noteBook,
    frames: frames,
    whenReady: whenReady,
    current: function () { return describeActive(); },
    isLoaded: function (lang, module) { var e = frames[lang + ':' + module]; return !!(e && e.pageReady); },
    rawUrl: rawUrl
  };
  window.addEventListener('popstate', onPopState);

  function enterLearningSpace() {
    var initial = null;
    var pathMatch = location.pathname.match(/^\/app\/([a-z]{2})\/([a-z]+)\/?$/);
    if (pathMatch && isLang(pathMatch[1])) {
      var pathQuery = new URLSearchParams(location.search);
      var explicitBook = pathQuery.get('course') || pathQuery.get('book') || '';
      /* The server boot embeds the learner's persisted language + course from
         the learning profile. It must win over a missing URL/cache value, but
         never override an explicit deep-link course/book. */
      var savedCourse = (boot && boot.lang === pathMatch[1] && boot.course) ? String(boot.course) : '';
      initial = { lang: pathMatch[1], module: normalizeModule(pathMatch[2]), book: explicitBook || savedCourse };
    } else if (boot && isLang(boot.lang)) {
      initial = { lang: boot.lang, module: normalizeModule(boot.module || 'word'), book: boot.book || boot.course || '' };
    } else {
      initial = { lang: 'en', module: 'word', book: '' };
    }
    return navigate(initial.lang, initial.module, initial.book, { replace: true });
  }

  /* Brand-new installs choose their language and first course before any
     learning frame is created. Existing or restored data has
     boot.needs_welcome=false and enters immediately. */
  var skippedWelcome = false;
  try { skippedWelcome = sessionStorage.getItem('ds-welcome-skipped') === '1'; } catch (e) { /* ignore */ }
  if (boot && boot.needs_welcome && !skippedWelcome && window.DSWelcome) {
    hideLoader();
    window.DSWelcome.open({ lang: boot.lang }).then(function (choice) {
      if (!choice || choice.skip) {
        enterLearningSpace();
        return;
      }
      if (choice.lang && isLang(choice.lang)) {
        boot.lang = choice.lang;
        boot.module = 'word';
        boot.course = choice.courseId || '';
        boot.book = '';
        boot.needs_welcome = false;
        /* A fresh install may have been opened through a default-language
           URL such as /app/en/word. The learner's just-saved choice wins over
           that placeholder path, exactly like boot.course does on reboot. */
        try { history.replaceState(null, '', '/app/' + choice.lang + '/word'); } catch (e) { /* ignore */ }
      }
      enterLearningSpace();
    }).catch(function () {
      enterLearningSpace();
    });
  } else {
    enterLearningSpace();
  }
})();
