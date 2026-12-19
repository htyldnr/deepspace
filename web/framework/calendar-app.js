/* DeepSpace 学习日历 — shared page for all six languages.
 * All interface copy comes from calendar-i18n.js; all records are requested
 * with the language that opened this frame. The page keeps its state inside
 * the persistent shell when it is hidden.
 */
(function () {
  'use strict';
  var T = window.DSPCalendar;
  var LANG = T.lang;
  function t(key, vars) { return T.t(key, vars); }
  function langName(code) { return T.langName(code); }
  var API = '/api/study';
  var LS_THEME = 'ds-word-theme';
  var S = { year: 0, month: 0, selected: '', monthData: null, dayData: null, loading: false, loadingPromise: null, readySent: false, syncedAt: 0, noteDirty: false };
  var ICON = {
    calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17.5h2"/></svg>',
    word: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15"/><path d="M8 7h8M8 10.5h6"/></svg>',
    grammar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h8"/><circle cx="17" cy="18" r="2.2"/><path d="M17 15.8v-1"/></svg>',
    phonetic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6M8 5v14M12 8v8M16 5v14M20 9v6"/></svg>',
    reading: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 4.8 7 4.5 4 5.5v13c3-1 6-.7 8 1 2-1.7 5-2 8-1v-13c-3-1-6-.7-8 1z"/><path d="M12 6.5v13"/></svg>',
    ai: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>'
  };

  function notifyShellReady(error) {
    if (!error) S.readySent = true;
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({
          type: 'ds-page-ready', lang: LANG, module: 'calendar',
          error: error ? String(error.message || error) : null
        }, location.origin);
      } catch (e) { /* ignore */ }
    }
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function escAttr(s) { return esc(s).replace(/\n/g, ' '); }
  function langLine(list) { return (list || []).map(langName).filter(Boolean).join(' · '); }

  function activityLabel(a) {
    var map = {
      word_learned: 'actWordLearned', word_reviewed: 'actWordReviewed', word_wrong: 'actWordWrong',
      grammar_learned: 'actGrammarLearned', grammar_reviewed: 'actGrammarReviewed', grammar_wrong: 'actGrammarWrong',
      practice_session: 'actPractice', reading: 'actReading', extension_reviewed: 'actExtensionReviewed',
      extension_wrong: 'actExtensionWrong'
    };
    return t(map[a && a.kind] || 'actStudy');
  }
  function activityExtra(a) {
    var bits = [];
    if (a.kind === 'practice_session') {
      bits.push(t('practiceDone'));
      if (Number(a.duration_ms) > 0) bits.push(t('minutesCount', { n: Math.max(1, Math.round(Number(a.duration_ms) / 60000)) }));
    } else if (Number(a.amount) > 1) bits.push(t('timesCount', { n: Number(a.amount) }));
    return bits.join(' · ');
  }
  function toast(msg, bad) {
    var el = $('#toast'); if (!el) return;
    el.textContent = String(msg || '');
    el.classList.toggle('bad', !!bad);
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function ymd(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function todayStr() { var n = new Date(); return ymd(n.getFullYear(), n.getMonth() + 1, n.getDate()); }
  async function api(path, opts) {
    var init = Object.assign({}, opts || {});
    init.headers = Object.assign({}, init.headers || {});
    if (init.body && typeof init.body !== 'string') {
      init.body = JSON.stringify(init.body);
      init.headers['Content-Type'] = 'application/json';
    }
    var r = await fetch(API + path, init);
    var d = null; try { d = await r.json(); } catch (e) { /* not json */ }
    if (!r.ok) throw new Error((d && (d.detail || d.error)) || t('failedReq', { s: r.status }));
    return d;
  }
  function applyTheme() {
    var dark = localStorage.getItem(LS_THEME) === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var b = $('#themeBtn');
    if (b) {
      b.textContent = dark ? '☀' : '☾';
      b.setAttribute('aria-label', t('themeToggle'));
      b.title = t('themeToggle');
    }
    if (T.theme) document.documentElement.setAttribute('data-theme-pack', T.theme);
  }
  function localeMonth(y, m) {
    try {
      return new Intl.DateTimeFormat(T.locale, { year: 'numeric', month: 'long' }).format(new Date(y, m - 1, 1));
    } catch (e) { return y + '-' + pad2(m); }
  }
  function weekdayLabel(dateStr) {
    try {
      var d = new Date(dateStr + 'T00:00:00');
      return T.dict.weekdaysShort[(d.getDay() + 6) % 7] || '';
    } catch (e) { return ''; }
  }

  function railItems() {
    var items = [{ id: 'calendar', label: 'railCalendar', sub: 'railCalendarSub', href: 'study-calendar.html?lang=' + encodeURIComponent(LANG), active: true }];
    items.push({ id: 'word', label: 'railWord', sub: 'railWordSub', href: LANG === 'en' ? 'word-module.html' : LANG + '-word.html' });
    items.push({ id: 'grammar', label: 'railGrammar', sub: 'railGrammarSub', href: LANG === 'en' ? 'grammar-module.html' : LANG + '-grammar.html' });
    if (LANG === 'en') {
      items.push({ id: 'phonetic', label: 'railPhonetic', sub: 'railPhoneticSub', href: 'grammar-module.html?kind=phonetic' });
    } else {
      items.push({ id: 'reading', label: 'railReading', sub: 'railReadingSub', href: LANG + '-reading.html' });
    }
    items.push({ id: 'ai', label: 'railAi', sub: 'railAiSub', href: LANG === 'en' ? 'ai-module.html' : LANG + '-ai.html' });
    return items;
  }
  function renderRail() {
    var rail = $('.rail'); if (!rail) return;
    var h = '<div class="rail__brand">深空<em>DEEPSPACE</em></div>';
    railItems().forEach(function (it) {
      h += '<a class="rail__item' + (it.active ? ' rail__item--active' : '') + '" href="' + escAttr(it.href) + '"' +
        (it.active ? ' aria-current="page"' : '') + '><span class="rail__ico">' + ICON[it.id] + '</span>' +
        '<span class="rail__t">' + esc(t(it.label)) + '</span><span class="rail__s">' + esc(t(it.sub)) + '</span></a>';
      if (it.id === 'calendar') h += '<div class="rail__sep" aria-hidden="true"></div>';
    });
    rail.innerHTML = h;
    rail.setAttribute('aria-label', t('railCalendar'));
  }
  function renderSideRail() { renderRail(); }

  function localizeStatic() {
    document.title = t('docTitle');
    document.documentElement.lang = T.locale;
    renderSideRail();
    var side = $('.side');
    if (side) {
      side.setAttribute('aria-label', t('railCalendar'));
      var brand = $('.brand', side);
      if (brand) brand.innerHTML = '深空<small>DEEPSPACE · ' + esc(t('railCalendar')) + '</small>';
      var titles = side.querySelectorAll('.side__title');
      if (titles[0]) titles[0].textContent = t('sideMonth');
      if (titles[1]) titles[1].textContent = t('sideWhat');
      var summary = $('#sideSummary');
      if (summary) summary.textContent = t('sideLoading');
      var notes = side.querySelectorAll('.side__note:not(#sideSummary)');
      if (notes[0]) notes[0].textContent = t('sideWhatText');
      var foot = $('.side__foot', side); if (foot) foot.textContent = t('sideFoot');
    }
    var menuBtn = $('#menuBtn'), sideClose = $('#sideClose'), themeBtn = $('#themeBtn');
    if (menuBtn) { menuBtn.title = t('menuToggle'); menuBtn.setAttribute('aria-label', t('menuToggle')); }
    if (sideClose) { sideClose.title = t('menuToggle'); sideClose.setAttribute('aria-label', t('menuToggle')); }
    if (themeBtn) { themeBtn.title = t('themeToggle'); themeBtn.setAttribute('aria-label', t('themeToggle')); }
    var crumb = $('.crumb');
    if (crumb) crumb.innerHTML = '<span>' + esc(t('crumbStudy')) + '</span><span class="csep">/</span><b>' + esc(t('crumbCalendar')) + '</b>';
    var h1 = $('.headrow h1');
    if (h1) h1.innerHTML = esc(t('pageTitle')) + ' <span style="font-size:13px;font-weight:600;color:var(--ink-3)">' + esc(t('pageTagline')) + '</span>';
    var desc = $('.headrow p'); if (desc) desc.textContent = t('pageDesc');
    var prev = $('#prevMonth'), next = $('#nextMonth'), today = $('#todayBtn');
    if (prev) { prev.title = t('prevTitle'); prev.setAttribute('aria-label', t('prevTitle')); prev.textContent = t('prevLabel'); }
    if (next) { next.title = t('nextTitle'); next.setAttribute('aria-label', t('nextTitle')); next.textContent = t('nextLabel'); }
    if (today) today.textContent = t('todayLabel');
    var week = document.querySelectorAll('.week span');
    for (var i = 0; i < week.length; i++) week[i].textContent = T.dict.weekdays[i] || '';
    var panel = $('.calwrap .panel'); if (panel) panel.setAttribute('aria-label', t('calAria'));
    var detail = $('#detail'); if (detail) detail.setAttribute('aria-label', t('detailAria'));
    var empty = $('#detail .empty'); if (empty) empty.textContent = t('selectDay');
  }

  function renderStats() {
    var m = S.monthData; if (!m) return;
    $('#stats').innerHTML =
      '<div class="stat"><b>' + esc(m.active_days) + '</b><span>' + esc(t('statActive')) + '</span></div>' +
      '<div class="stat"><b>' + esc(m.learned_words) + '</b><span>' + esc(t('statLearned')) + '</span></div>' +
      '<div class="stat"><b>' + esc(m.reviewed) + '</b><span>' + esc(t('statReviewed')) + '</span></div>' +
      '<div class="stat"><b>' + esc(m.grammar_learned) + '</b><span>' + esc(t('statGrammar')) + '</span></div>' +
      '<div class="stat"><b>' + esc(m.study_minutes) + '<small style="font-size:11px;font-weight:600;color:var(--ink-4)"> ' + esc(t('unitMinutes')) + '</small></b><span>' +
        esc(t('statStreak', { current: m.streak, longest: m.longest_streak })) + '</span></div>';
    var side = '<b>' + esc(localeMonth(m.year, m.month)) + '</b><br>' +
      esc(t('sideLearn', { days: m.active_days, learned: m.learned_words, reviewed: m.reviewed })) + '<br>' +
      esc(t('sideTotal', { minutes: m.study_minutes, streak: m.streak }));
    if (m.languages && m.languages.length) side += '<br>' + esc(t('sideLangs')) + esc(langLine(m.languages));
    $('#sideSummary').innerHTML = side;
  }
  function cellHtml(d, isToday) {
    var sel = d.date === S.selected ? ' cell--sel' : '';
    var today = isToday ? ' cell--today' : '';
    var active = d.active ? ' cell--active' : '';
    var badges = '';
    if (d.words_learned) badges += '<span class="b b--w">' + esc(t('badgeNew', { n: d.words_learned })) + '</span>';
    if (d.words_reviewed) badges += '<span class="b b--r">' + esc(t('badgeReview', { n: d.words_reviewed })) + '</span>';
    if (d.grammar_learned) badges += '<span class="b b--g">' + esc(t('badgeGrammar', { n: d.grammar_learned })) + '</span>';
    if (d.has_note) badges += '<span class="b b--n">' + esc(t('badgeNote')) + '</span>';
    return '<button type="button" class="cell' + sel + today + active + '" data-date="' + escAttr(d.date) + '" aria-label="' + escAttr(d.date) + '">' +
      '<div class="cell__d"><span class="cell__n">' + Number(d.date.slice(8, 10)) + '</span><span class="cell__dot"></span></div>' +
      '<div class="cell__badges">' + badges + '</div>' +
      '<div class="cell__note">' + (d.note_preview ? esc(d.note_preview) : '') + '</div>' +
      (d.study_minutes ? '<div class="cell__min">' + esc(t('badgeMinutes', { n: d.study_minutes })) + '</div>' : '') +
      '</button>';
  }
  function renderCal(animate) {
    var m = S.monthData; if (!m) return;
    $('#monthTitle').textContent = localeMonth(m.year, m.month);
    var first = new Date(m.year, m.month - 1, 1);
    var offset = (first.getDay() + 6) % 7;
    var h = '';
    for (var i = 0; i < offset; i++) h += '<div class="cell cell--empty" aria-hidden="true"></div>';
    var today = m.today || todayStr();
    m.days.forEach(function (d) { h += cellHtml(d, d.date === today); });
    var cal = $('#cal');
    cal.innerHTML = h;
    cal.setAttribute('role', 'grid');
    cal.setAttribute('aria-label', t('calAria'));
    cal.classList.remove('anim');
    if (animate) {
      void cal.offsetWidth;
      cal.classList.add('anim');
      setTimeout(function () { cal.classList.remove('anim'); }, 420);
    }
  }
  function loadMonth(keepDay) {
    /* Return the in-flight promise instead of undefined. Rapid clicks on the
       month buttons used to call .then() on undefined and caused a visible
       pause/error while the first month was still loading. */
    if (S.loadingPromise) return S.loadingPromise;
    S.loading = true;
    S.loadingPromise = (async function () {
      var ok = false;
      try {
        var m = await api('/calendar?year=' + S.year + '&month=' + S.month + '&language=' + encodeURIComponent(LANG));
        S.monthData = m;
        if (!keepDay || !S.selected) {
          S.selected = (m.today && m.today.slice(0, 7) === m.year + '-' + pad2(m.month)) ? m.today : ymd(m.year, m.month, 1);
        }
        if (!S.selected || S.selected.slice(0, 7) !== m.year + '-' + pad2(m.month)) {
          S.selected = (m.today && m.today.slice(0, 7) === m.year + '-' + pad2(m.month)) ? m.today : ymd(m.year, m.month, 1);
        }
        renderStats();
        await openDay(S.selected, true, true);
        ok = true;
      } catch (e) {
        toast(e.message || t('loadCalendarFailed'), true);
        $('#cal').innerHTML = '<div class="empty">' + esc(e.message || t('loadFailed')) + '</div>';
      } finally {
        S.syncedAt = Date.now();
      }
      return ok;
    })();
    S.loadingPromise = S.loadingPromise.then(function (ok) {
      S.loading = false; S.loadingPromise = null; return ok;
    }, function (err) {
      S.loading = false; S.loadingPromise = null; throw err;
    });
    return S.loadingPromise;
  }

  /* Returning to a warmed calendar should feel instant: refresh in the
     background in parallel for the month and the selected day, and patch the
     DOM only when data actually changed. This also avoids re-playing the
     month entrance animation on every visit. A dirty note draft is never
     touched. If the learner switched month mid-request, the stale response is
     discarded. */
  function refreshVisibleMonth() {
    if (!S.monthData || S.noteDirty || S.loadingPromise) return Promise.resolve(false);
    var y = S.year, m = S.month, selected = S.selected;
    if (!selected) return Promise.resolve(false);
    var monthReq = api('/calendar?year=' + y + '&month=' + m + '&language=' + encodeURIComponent(LANG));
    var dayReq = api('/day?date=' + encodeURIComponent(selected) + '&language=' + encodeURIComponent(LANG));
    return Promise.all([monthReq, dayReq]).then(function (res) {
      if (y !== S.year || m !== S.month || selected !== S.selected || S.noteDirty) return false;
      var nextMonth = res[0], nextDay = res[1];
      var changed = JSON.stringify(nextMonth) !== JSON.stringify(S.monthData) || JSON.stringify(nextDay) !== JSON.stringify(S.dayData);
      S.monthData = nextMonth; S.dayData = nextDay; S.syncedAt = Date.now();
      if (changed) { renderStats(); renderCal(false); renderDetail(); }
      return changed;
    }).catch(function () { return false; });
  }
  function wordTag(w, wrong) {
    var tr = w.translation ? String(w.translation).split(/\s*\/\s*/).slice(0, 2).join('; ') : '';
    return '<span class="wtag' + (wrong ? ' wtag--wrong' : '') + '" title="' + escAttr(tr) + '">' + esc(w.word || '') +
      (tr ? '<small>' + esc(tr.slice(0, 26)) + '</small>' : '') + '</span>';
  }
  function renderDetail() {
    var box = $('#detail'), d = S.dayData;
    if (!d) { box.innerHTML = '<div class="empty">' + esc(t('selectDay')) + '</div>'; return; }
    var totals = d.totals || {};
    var acts = d.activities || [];
    var wl = (d.word_learned || []).slice(), wr = (d.word_reviewed || []).slice();
    var gl = (d.grammar_learned || []).slice(), gs = (d.grammar_sessions || []).slice(), ws = (d.word_sessions || []).slice();
    acts.forEach(function (a) {
      if (a.kind === 'word_learned') wl.push({ word: a.title, translation: langName(a.language) + ' · ' + (a.detail || t('wordLearnFallback')), learned_at: a.created_at });
      else if (a.kind === 'word_reviewed' || a.kind === 'word_wrong') wr.push({ word: a.title, result: a.kind === 'word_wrong' ? 'wrong' : 'good', translation: langName(a.language) + ' · ' + (a.detail || t('wordReviewFallback')), created_at: a.created_at });
      else if (a.kind === 'grammar_learned') gl.push({ title: a.title, book_name: langName(a.language) + ' · ' + (a.detail || t('grammarLearnFallback')), category: a.module, learned_at: a.created_at });
      else if (a.kind === 'practice_session') gs.push({ total: 1, correct_cnt: 1, _label: activityLabel(a), _lang: langName(a.language), _detail: (a.detail || '') + (a.duration_ms ? ' · ' + t('minutesCount', { n: Math.max(1, Math.round(Number(a.duration_ms) / 60000)) }) : '') });
    });
    var extraActs = acts.filter(function (a) { return !/^(word_|grammar_|practice_session)/.test(a.kind); });
    var langBadges = (d.languages || []).map(function (c) {
      return '<span class="b b--g" style="margin-left:6px" title="' + escAttr(t('dayLangsTitle')) + '">' + esc(langName(c)) + '</span>';
    }).join('');
    var isToday = d.date === (S.monthData ? S.monthData.today : todayStr());
    var h = '<div class="detail__head"><div><h2>' + esc(d.date) +
      ' <span style="font-size:12px;font-weight:600;color:var(--ink-4)">' + esc(weekdayLabel(d.date)) + '</span></h2><span>' +
      esc(isToday ? t('todayWord') : t('naturalDay')) + langBadges + '</span></div></div>';
    h += '<div class="dgrid">' +
      '<div class="dstat"><b>' + Number(totals.words_learned || 0) + '</b><span>' + esc(t('detailNewWords')) + '</span></div>' +
      '<div class="dstat"><b>' + Number(totals.words_reviewed || 0) + '</b><span>' + esc(t('detailWordReview', { n: Number(totals.words_wrong || 0) })) + '</span></div>' +
      '<div class="dstat"><b>' + Number(totals.grammar_learned || 0) + '</b><span>' + esc(t('detailGrammar')) + '</span></div>' +
      '<div class="dstat"><b>' + Number(totals.sessions || 0) + '</b><span>' + esc(t('detailSessions')) +
        (totals.study_minutes ? esc(t('detailWithMinutes', { n: totals.study_minutes })) : '') + '</span></div>' +
      '</div>';
    h += '<div class="sect"><h3>' + esc(t('sectionNewWords')) + ' <span>' + esc(t('countItems', { n: wl.length })) + '</span></h3>' +
      (wl.length ? '<div class="wlist">' + wl.map(function (w) { return wordTag(w, false); }).join('') + '</div>' : '<div class="empty">' + esc(t('noNewWords')) + '</div>') + '</div>';
    if (wr.length) h += '<div class="sect"><h3>' + esc(t('sectionWordReview')) + ' <span>' + esc(t('countEntries', { n: wr.length })) + '</span></h3><div class="wlist">' +
      wr.map(function (w) { return wordTag(w, String(w.result || '') === 'wrong'); }).join('') + '</div></div>';
    if (gl.length) h += '<div class="sect"><h3>' + esc(t('sectionGrammar')) + ' <span>' + esc(t('countItems', { n: gl.length })) + '</span></h3><div class="wlist">' +
      gl.map(function (g) { return '<span class="wtag">' + esc(g.title || '') + '<small>' + esc(g.book_name || g.category || '') + '</small></span>'; }).join('') + '</div></div>';
    if (ws.length || gs.length) {
      h += '<div class="sect"><h3>' + esc(t('sectionSessions')) + ' <span>' + esc(t('countSessions', { n: ws.length + gs.length })) + '</span></h3><div class="wlist">';
      ws.forEach(function (s) {
        h += '<span class="wtag">' + esc(s.label || s.kind || t('sectionSessions')) + '<small>' + esc(t('wrongCount', { n: Number(s.total || 0), m: Number(s.wrong || 0) })) + '</small></span>';
      });
      gs.forEach(function (s) {
        h += '<span class="wtag">' + esc(s._lang ? s._lang + ' · ' + s._label : t('grammarPractice')) + '<small>' +
          esc(s._detail || t('wrongCount', { n: Number(s.total || 0), m: Math.max(0, Number(s.total || 0) - Number(s.correct_cnt || 0)) })) + '</small></span>';
      });
      h += '</div></div>';
    }
    if (extraActs.length) {
      h += '<div class="sect"><h3>' + esc(t('sectionExtra')) + ' <span>' + esc(t('sectionExtraTag')) + '</span></h3><div class="wlist">';
      extraActs.forEach(function (a) {
        var extra = activityExtra(a), detail = a.detail || '';
        h += '<span class="wtag"><small style="margin-right:6px">' + esc(langName(a.language) + ' · ' + activityLabel(a)) + '</small>' + esc(a.title || '') +
          (detail ? '<small>' + esc(detail) + (extra ? ' · ' + esc(extra) : '') + '</small>' : (extra ? '<small>' + esc(extra) + '</small>' : '')) + '</span>';
      });
      h += '</div></div>';
    }
    var saved = d.note && d.note.updated_at ? t('noteLastSaved', { t: String(d.note.updated_at).slice(5, 16) }) : '';
    h += '<div class="sect"><h3>' + esc(t('noteTitle')) + ' <span>' + esc(t('noteHint')) + '</span></h3>' +
      '<textarea class="notearea" id="noteArea" maxlength="2000" placeholder="' + escAttr(t('notePlaceholder')) + '">' + esc((d.note && d.note.content) || '') + '</textarea>' +
      '<div class="noteacts"><span class="notehint">' + esc(t('noteMax') + saved) + '</span><button type="button" class="savebtn" id="saveNoteBtn">' + esc(t('saveNote')) + '</button></div></div>';
    box.innerHTML = h;
    box.classList.remove('anim');
    void box.offsetWidth;
    box.classList.add('anim');
    var ta = $('#noteArea');
    if (ta) ta.addEventListener('input', function () { S.noteDirty = true; });
  }
  async function openDay(dateStr, force, animateCal) {
    if (!force && S.noteDirty) { if (!window.confirm(t('confirmLeaveDate'))) return; }
    S.selected = dateStr; S.noteDirty = false;
    renderCal(animateCal);
    try {
      var d = await api('/day?date=' + encodeURIComponent(dateStr) + '&language=' + encodeURIComponent(LANG));
      S.dayData = d;
      renderDetail();
    } catch (e) { toast(e.message || t('loadDayFailed'), true); }
  }
  async function saveNote() {
    var ta = $('#noteArea'); if (!ta || !S.selected) return;
    var btn = $('#saveNoteBtn'); if (btn) { btn.disabled = true; btn.textContent = t('savingNote'); }
    try {
      var r = await api('/note', { method: 'PUT', body: { date: S.selected, content: ta.value } });
      S.noteDirty = false;
      if (S.dayData && S.dayData.note) { S.dayData.note = (r && r.note) || S.dayData.note; }
      toast(t('noteSaved'));
      if (S.monthData) {
        var dd = (S.monthData.days || []).find(function (x) { return x.date === S.selected; });
        if (dd) { dd.has_note = !!(ta.value || '').trim(); dd.note_preview = (ta.value || '').trim().replace(/\n/g, ' ').slice(0, 48); }
        renderCal();
      }
      renderDetail();
    } catch (e) { toast(e.message || t('saveFailed'), true); }
    finally { if (btn) { btn.disabled = false; btn.textContent = t('saveNote'); } }
  }
  function shiftMonth(delta) {
    /* Month requests are cheap but asynchronous. Ignore a second click while
       one is in flight so the displayed month can never disagree with the
       request that is being drawn. */
    if (S.loading) return;
    if (S.noteDirty && !window.confirm(t('confirmLeaveMonth'))) return;
    S.noteDirty = false;
    var m = S.month + delta, y = S.year;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    S.year = y; S.month = m; S.selected = '';
    loadMonth(false).then(function () { notifyShellReady(); }, function (e) { notifyShellReady(e); });
  }
  function boot() {
    localizeStatic();
    applyTheme();
    var p = todayStr().split('-');
    S.year = Number(p[0]); S.month = Number(p[1]);
    $('#prevMonth').addEventListener('click', function () { shiftMonth(-1); });
    $('#nextMonth').addEventListener('click', function () { shiftMonth(1); });
    $('#todayBtn').addEventListener('click', function () {
      if (S.loading) return;
      if (S.noteDirty && !window.confirm(t('confirmLeaveToday'))) return;
      var now = todayStr().split('-');
      S.year = Number(now[0]); S.month = Number(now[1]); S.selected = todayStr(); S.noteDirty = false; loadMonth(true);
    });
    $('#cal').addEventListener('click', function (ev) {
      var c = ev.target.closest('.cell[data-date]'); if (!c) return; openDay(c.dataset.date, false);
    });
    $('#detail').addEventListener('click', function (ev) {
      if (ev.target.closest('#saveNoteBtn')) saveNote();
    });
    $('#themeBtn').addEventListener('click', function () {
      var cur;
      if (window.DSShared && typeof window.DSShared.get === 'function') cur = window.DSShared.get().theme === 'dark' ? 'light' : 'dark';
      else cur = localStorage.getItem(LS_THEME) === 'dark' ? 'light' : 'dark';
      if (window.DSShared && typeof window.DSShared.save === 'function') window.DSShared.save({ theme: cur });
      else { try { localStorage.setItem(LS_THEME, cur); } catch (e) { /* ignore */ } }
      applyTheme();
    });
    window.addEventListener('ds-shared-change', function (ev) {
      if (ev && ev.detail && ev.detail.kind === 'theme') applyTheme();
    });
    /* The frame is persistent: refresh records whenever the learner returns to
     * the calendar after studying in another module, without touching a draft. */
    window.addEventListener('ds-frame-show', function () {
      if (S.loading || S.noteDirty) return;
      if (S.readySent) refreshVisibleMonth();
      else loadMonth(true);
    });
    $('#menuBtn').addEventListener('click', function () { $('#app').classList.toggle('side-off'); });
    $('#sideClose').addEventListener('click', function () { $('#app').classList.add('side-off'); });
    loadMonth(false).then(function () { notifyShellReady(); }, function (e) { notifyShellReady(e); });
  }
  boot();
})();
