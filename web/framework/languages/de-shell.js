/*
 * DeepSpace · Deutsch thin shell helpers (owned by the German language pack).
 *
 * Language/course switching uses the shared left-sidebar picker
 * (web/framework/language-switch.js), which is loaded by de-word.html and
 * knows the German route, books and storage key. This file keeps the German
 * topbar theme button's accessible name in sync with DSShared, adds German
 * accessible names to shared-rendered pronunciation buttons/rows, pauses the
 * decorative background motif while the tab is hidden, and exposes read-only
 * helpers for diagnostics. It stores no preference of its own.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var adapter = null;
  var books = [];
  var storageKey = 'ds-word-module-de-v1';
  var defaultBook = '';

  function loadBooks() {
    adapter = root.DSDeAdapter || null;
    if (!adapter) return false;
    var content = adapter.content || {};
    books = Array.isArray(content.books) ? content.books : [];
    var runtime = adapter.runtime || {};
    storageKey = runtime.storageKey || storageKey;
    defaultBook = runtime.defaultBook || (books[0] && books[0].id) || '';
    return books.length > 0;
  }
  function validBook(id) {
    return !!id && books.some(function (b) { return b.id === id; });
  }
  function queryBook() {
    try { return new URLSearchParams(root.location.search || '').get('book') || ''; } catch (e) { return ''; }
  }
  function storedBook() {
    try {
      var s = JSON.parse(root.localStorage.getItem(storageKey) || 'null');
      return (s && typeof s.book === 'string') ? s.book : '';
    } catch (e) { return ''; }
  }
  function activeBookId() {
    if (!books.length) loadBooks();
    var q = queryBook();
    if (validBook(q)) return q;
    var s = storedBook();
    if (validBook(s)) return s;
    return validBook(defaultBook) ? defaultBook : (books[0] && books[0].id) || '';
  }

  // Keep the page-level theme button's accessible name in sync with the one
  // shared DSShared preference (global-settings dialog <-> topbar button).
  // This is a read-only mirror; no German-specific theme preference is stored.
  function syncThemeButton() {
    if (!root.DSShared || typeof root.DSShared.get !== 'function') return;
    var btn = doc.getElementById('themeBtn');
    if (!btn) return;
    var dark = root.DSShared.get().theme === 'dark';
    var label = dark ? '切换到浅色模式' : '切换到深色模式';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }

  function wordOf(el) {
    if (!el) return '';
    if (el.dataset && el.dataset.text) return String(el.dataset.text).trim();
    var host = el.closest ? el.closest('.wrow,.srow,.resrow,.wcard,.pcard,.pword,.option') : null;
    if (!host) return '';
    var b = host.querySelector('.wrow__main b, .wcard__word, .pword, .pcard__word, .resrow b, .srow b, b');
    return b ? String(b.textContent || '').trim() : '';
  }

  // The shared word page renders several controls via innerHTML without German
  // accessible names. Add them from the real rendered content instead of
  // forking the shared page; never invent visible content or override state.
  function enhanceA11y(scope) {
    var rootEl = scope && scope.querySelectorAll ? scope : doc;
    rootEl.querySelectorAll('[data-act="speak"]').forEach(function (el) {
      var w = wordOf(el);
      if (!w) return;
      var isPhon = el.classList.contains('phon') || el.classList.contains('ph');
      var label = (isPhon ? '朗读德语词条：' : '朗读德语：') + w;
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      if (el.getAttribute('title') !== label) el.setAttribute('title', label);
      el.querySelectorAll('.spk').forEach(function (s) {
        if (s.getAttribute('aria-hidden') !== 'true') s.setAttribute('aria-hidden', 'true');
        if (s.hasAttribute('title')) s.removeAttribute('title');
      });
    });
    rootEl.querySelectorAll('.wrow[role="button"], .srow[role="button"]').forEach(function (row) {
      var w = row.getAttribute('data-w') || '';
      if (!w || row.getAttribute('aria-label')) return;
      var mean = row.querySelector('.wrow__mean, .rm, .smean');
      var text = mean ? String(mean.textContent || '').trim() : '';
      row.setAttribute('aria-label', '查看词条 ' + w + (text ? '，' + text : ''));
    });
    rootEl.querySelectorAll('.spk svg').forEach(function (svg) {
      if (svg.getAttribute('aria-hidden') !== 'true') svg.setAttribute('aria-hidden', 'true');
      if (svg.getAttribute('focusable') !== 'false') svg.setAttribute('focusable', 'false');
    });
  }

  function observeA11y() {
    var MO = root.MutationObserver || root.webkitMutationObserver;
    if (typeof MO !== 'function' || !doc.body) return;
    var pending = false;
    var mo = new MO(function () {
      if (pending) return;
      pending = true;
      var run = function () { pending = false; enhanceA11y(doc); };
      if (typeof root.requestAnimationFrame === 'function') root.requestAnimationFrame(run);
      else root.setTimeout(run, 0);
    });
    mo.observe(doc.body, { childList: true, subtree: true });
  }

  function syncVisibility() {
    var html = doc.documentElement;
    if (html) html.setAttribute('data-de-idle', doc.hidden ? '1' : '0');
  }

  // A page render is not a language choice. Never write the shared learning
  // profile while a page boots: hidden preloads, direct links and restores
  // would otherwise silently overwrite the learner's selected language.
  // Only the global picker persists an explicit user selection.
  function syncLearningLanguage() { /* read-only by design */ }

  function bind() {
    loadBooks();
    /* do not persist state on boot */
    var themeBtn = doc.getElementById('themeBtn');
    if (themeBtn) themeBtn.addEventListener('click', function () { root.setTimeout(syncThemeButton, 0); });
    root.addEventListener('ds-shared-change', function (ev) {
      var kind = ev && ev.detail && ev.detail.kind;
      if (kind === 'theme' || kind === 'settings') syncThemeButton();
    });
    syncThemeButton();
    syncVisibility();
    doc.addEventListener('visibilitychange', syncVisibility);
    enhanceA11y(doc);
    root.setTimeout(function () { enhanceA11y(doc); }, 0);
    observeA11y();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind);
  else bind();
  // Expose read-only helpers for diagnostics without adding any business logic.
  root.DEShell = {
    activeBookId: activeBookId,
    syncThemeButton: syncThemeButton,
    enhanceA11y: enhanceA11y,
    syncVisibility: syncVisibility,
    syncLearningLanguage: syncLearningLanguage
  };
})(typeof window !== 'undefined' ? window : globalThis);
