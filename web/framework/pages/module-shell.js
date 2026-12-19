/*
 * Shared page chrome for grammar / reading pages.
 * Consumes language-neutral labels and the theme supplied by the adapter.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework, RT = FW.runtime, U = FW.util;
  function create(adapter, options) {
    options = options || {};
    var LANG = adapter, EXPERIENCE = RT.createExperience(LANG);
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    function esc(v) { return U.esc(v == null ? '' : v); }
    function today() { return U.dateKey(new Date()); }
    function dayShift(k, n) { return U.dayShift(k, n); }
    function toast(msg, isErr) {
      var el = $('#toast'); if (!el) return;
      el.textContent = msg; el.className = 'toast' + (isErr ? ' toast--err' : '') + ' toast--show';
      clearTimeout(toast.timer); toast.timer = setTimeout(function () { el.className = 'toast'; }, 3400);
    }
    function setThemeAttr() {
      var sh = root.DSShared && root.DSShared.get ? root.DSShared.get() : null;
      var th = sh && sh.theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', th);
      var b = $('#themeBtn');
      if (b) {
        b.setAttribute('aria-label', th === 'dark' ? '切换到浅色主题' : '切换到深色主题');
        b.setAttribute('title', th === 'dark' ? '切换到浅色模式' : '切换到深色模式');
        b.innerHTML = th === 'dark'
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/></svg>'
          : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z"/></svg>';
      }
      try { localStorage.setItem('ds-word-theme', th); } catch (e) {}
    }
    function toggleTheme() {
      var cur = (root.DSShared && root.DSShared.get) ? root.DSShared.get().theme : 'light';
      var next = cur === 'dark' ? 'light' : 'dark';
      if (root.DSShared && root.DSShared.save) root.DSShared.save({ theme: next });
      setThemeAttr();
      if (options.onTheme) options.onTheme(next);
    }
    function setSide(closed) {
      var app = $('#app'); if (!app) return;
      app.classList.toggle('side-off', !!closed);
      var open = $('#sideOpen'), menu = $('#menuBtn');
      if (open) open.hidden = !closed;
      if (menu) menu.hidden = !!closed;
      if (options.onSide) options.onSide(!!closed);
    }
    function setCrumb(parts) {
      var el = $('#crumb'); if (!el) return;
      el.innerHTML = parts.map(function (p, i) {
        var label = p && typeof p === 'object' ? p.label : p;
        var href = p && typeof p === 'object' ? p.href : '';
        if (i === parts.length - 1) return '<b aria-current="page">' + esc(label) + '</b>';
        return href ? '<a href="' + esc(href) + '">' + esc(label) + '</a><i> / </i>' : '<span>' + esc(label) + '</span><i> / </i>';
      }).join('');
    }
    function setHeading(title, sub) {
      var h = $('#pageTitle'), s = $('#pageSub');
      if (h) h.textContent = title; if (s) s.textContent = sub || '';
      document.title = '深空 DeepSpace · ' + (LANG.labels.title || LANG.displayName) + ' · ' + title;
    }
    function modal(html, className) {
      var wrap = $('#modalWrap'); if (!wrap) return null;
      wrap.innerHTML = '<div class="msheet ' + (className || '') + '" role="dialog" aria-modal="true" tabindex="-1">' + html + '</div>';
      wrap.hidden = false;
      var sheet = wrap.firstChild; try { sheet.focus(); } catch (e) {}
      return sheet;
    }
    function closeModal() { var wrap = $('#modalWrap'); if (wrap) { wrap.hidden = true; wrap.innerHTML = ''; } }
    function confirm(title, text, stay, leave, onLeave) {
      var sheet = modal('<h3 class="msheet__title">' + esc(title) + '</h3><p class="msheet__text">' + esc(text) + '</p><div class="msheet__actions"><button type="button" class="btn btn--primary" data-act="stay">' + esc(stay) + '</button><button type="button" class="btn" data-act="leave">' + esc(leave) + '</button></div>', 'confirm');
      if (!sheet) return;
      $('[data-act="stay"]', sheet).onclick = closeModal;
      $('[data-act="leave"]', sheet).onclick = function () { closeModal(); if (onLeave) onLeave(); };
      $('[data-act="stay"]', sheet).focus();
    }
    function fallbackSpeak(text, lang) {
      try {
        if (!('speechSynthesis' in root)) return;
        root.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(String(text || '')); u.lang = lang || LANG.speech.defaultTag; u.rate = .92;
        root.speechSynthesis.speak(u);
      } catch (e) {}
    }
    function stopSpeak() {
      if (root.DSVoice && root.DSVoice.stop) root.DSVoice.stop();
      try { if (root.speechSynthesis) root.speechSynthesis.cancel(); } catch (e) {}
    }
    function speakOne(text) {
      var lang = LANG.speech.sentenceTag || LANG.speech.defaultTag;
      if (root.DSVoice) {
        root.DSVoice.speak(text, { lang: lang, role: 'narrator', engine: 'local', hideText: true,
          onError: function () { fallbackSpeak(text, lang); } });
      } else fallbackSpeak(text, lang);
    }
    function init() {
      setThemeAttr();
      var fab = $('#dsSharedFab');
      if (fab && !fab.getAttribute('aria-label')) fab.setAttribute('aria-label', fab.getAttribute('title') || '全局设置');
      if (options.mountExperience !== false && EXPERIENCE.theme) EXPERIENCE.mount();
      if (EXPERIENCE.theme) EXPERIENCE.hydrateIcons(document);
      var tb = $('#themeBtn'); if (tb) tb.onclick = toggleTheme;
      var sc = $('#sideClose'); if (sc) sc.onclick = function () { setSide(true); };
      var so = $('#sideOpen'); if (so) so.onclick = function () { setSide(false); };
      var mb = $('#menuBtn'); if (mb) mb.onclick = function () { setSide(true); };
      if (root.innerWidth <= 860) setSide(true);
      root.addEventListener('resize', function () {
        var app = $('#app'); if (!app) return;
        if (root.innerWidth <= 860 && !app.classList.contains('side-off')) setSide(true);
      });
      root.addEventListener('ds-shared-change', function (ev) {
        if (ev && ev.detail && ev.detail.kind === 'theme') setThemeAttr();
      });
      var mw = $('#modalWrap'); if (mw) mw.addEventListener('click', function (e) { if (e.target === mw && !mw.querySelector('.confirm')) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!$('#modalWrap').hidden) closeModal(); } });
    }
    return { adapter: adapter, EXPERIENCE: EXPERIENCE, $: $, $$: $$, esc: esc, today: today, dayShift: dayShift, toast: toast,
      setThemeAttr: setThemeAttr, toggleTheme: toggleTheme, setSide: setSide, setCrumb: setCrumb, setHeading: setHeading,
      modal: modal, closeModal: closeModal, confirm: confirm, speakOne: speakOne, stopSpeak: stopSpeak, init: init };
  }
  root.DSModuleShell = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
