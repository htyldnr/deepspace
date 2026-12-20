/* First-run welcome: pick one learning language and its first course.
 * Only shown when the server says this is a brand-new data directory.
 * Saving here writes the normal learning profile; it never bypasses backups,
 * migration or the shared course catalog. */
(function (root) {
  'use strict';

  var LANGS = [
    { code: 'en', mark: 'EN', native: 'English', zh: '英语' },
    { code: 'ja', mark: '日', native: '日本語', zh: '日语' },
    { code: 'de', mark: 'DE', native: 'Deutsch', zh: '德语' },
    { code: 'fr', mark: 'FR', native: 'Français', zh: '法语' },
    { code: 'es', mark: 'ES', native: 'Español', zh: '西班牙语' },
    { code: 'ko', mark: '한', native: '한국어', zh: '韩语' }
  ];
  var rootEl = null;
  var resolvePending = null;
  var state = { lang: 'en', byLang: {}, busy: false };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function catalog() { return root.DSLearningCourse || null; }
  function langMeta(code) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === code) return LANGS[i];
    return null;
  }
  function courses(lang) {
    var C = catalog();
    try { return C && typeof C.list === 'function' ? C.list(lang) : []; } catch (e) { return []; }
  }
  function chosenCourse(lang) {
    var list = courses(lang);
    var id = state.byLang[lang];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || null;
  }
  function ensureSelection(lang) {
    if (!langMeta(lang)) lang = 'en';
    state.lang = lang;
    var list = courses(lang);
    var first = list[0] ? list[0].id : '';
    if (!state.byLang[lang] || !list.some(function (c) { return c.id === state.byLang[lang]; })) {
      state.byLang[lang] = first;
    }
  }

  function markup() {
    var langHtml = LANGS.map(function (l) {
      return '<button type="button" class="wl-lang" role="radio" aria-checked="false" data-lang="' + l.code + '" style="--c:' + color(l.code) + '">' +
        '<span class="wl-lang-mark" aria-hidden="true">' + esc(l.mark) + '</span>' +
        '<span class="wl-lang-copy"><b>' + esc(l.native) + '</b><small>' + esc(l.zh) + '</small></span>' +
        '<span class="wl-lang-dot" aria-hidden="true"></span></button>';
    }).join('');
    return '<div class="wl-shell">' +
      '<section class="wl-hero" aria-label="欢迎来到深空">' +
        '<div class="wl-orbit" aria-hidden="true"><i></i></div>' +
        '<div class="wl-brand"><span class="wl-seal" aria-hidden="true">深</span><div class="wl-brand-name">深空<small>DEEPSPACE</small></div></div>' +
        '<div class="wl-hero-copy">' +
          '<p class="wl-kicker">WELCOME · 初次见面</p>' +
          '<h1>从你<em>真正想学</em><br>的那一门开始。</h1>' +
          '<p class="wl-lede">选一门语言，定一门课程。深空会把词、句、读和 AI 搭挡，都按你的起点放到同一张书桌上。</p>' +
        '</div>' +
        '<ul class="wl-promises">' +
          '<li><b>01</b><div><strong>一次选择，四处一致</strong><small>单词、语法、阅读与 AI，都跟着你选的课程走。</small></div></li>' +
          '<li><b>02</b><div><strong>按自己的节奏，随时可换</strong><small>之后在左下角「学习语言 · 课程」也能切换，不同课程进度分开保存。</small></div></li>' +
          '<li><b>03</b><div><strong>进步留在自己的电脑里</strong><small>学习记录默认只保存在本机，也可以备份后带到新设备。</small></div></li>' +
        '</ul>' +
        '<div class="wl-hero-foot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>本机保存 · 不上传学习记录 · 可随时备份迁移</span></div>' +
      '</section>' +
      '<section class="wl-stage" aria-label="选择学习语言与课程">' +
        '<div class="wl-topline"><div class="wl-steps" aria-hidden="true"><span><i>01</i> 选语言与课程</span><span>进入学习空间</span></div><button type="button" class="wl-skip" data-action="skip">已有旧数据？先进入恢复备份 →</button></div>' +
        '<div class="wl-head"><h2 id="wlTitle">先选一门语言，再定下你的第一本教材。</h2><p>不用纠结，选一个现在最想开始的就好。以后随时能在学习空间里换语言或课程。</p></div>' +
        '<div class="wl-step"><p class="wl-step-title"><span>我想学</span><small>LANGUAGE</small><em>六种语言 · 任选其一</em></p><div class="wl-langs" id="wlLangs" role="radiogroup" aria-label="选择学习语言">' + langHtml + '</div></div>' +
        '<div class="wl-step wl-course-step"><p class="wl-step-title"><span id="wlCourseTitle">选择课程</span><small>STARTING COURSE</small><em id="wlCount"></em></p><div class="wl-courses" id="wlCourses" role="radiogroup" aria-labelledby="wlCourseTitle"></div></div>' +
        '<p class="wl-error" id="wlError" role="alert" hidden></p>' +
        '<div class="wl-bottom"><div class="wl-picked"><span>你的起点</span><strong id="wlPicked" aria-live="polite"></strong></div>' +
          '<button type="button" class="wl-start" id="wlStart"><span>就从这里开始</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>' +
      '</section></div>';
  }
  function color(code) {
    return { en: '#2f6fa8', ja: '#a94d46', de: '#7d612f', fr: '#4c62a8', es: '#a86427', ko: '#167f75' }[code] || '#2f6fa8';
  }
  function renderLanguages() {
    var buttons = rootEl.querySelectorAll('.wl-lang');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-lang') === state.lang;
      buttons[i].classList.toggle('is-on', on);
      buttons[i].setAttribute('aria-checked', on ? 'true' : 'false');
      buttons[i].tabIndex = on ? 0 : -1;
    }
  }
  function renderCourses() {
    ensureSelection(state.lang);
    var list = courses(state.lang);
    var meta = langMeta(state.lang) || LANGS[0];
    var title = rootEl.querySelector('#wlCourseTitle');
    var count = rootEl.querySelector('#wlCount');
    var box = rootEl.querySelector('#wlCourses');
    if (title) title.textContent = '选择' + meta.zh + '课程';
    if (count) count.textContent = list.length ? meta.zh + ' · 共 ' + list.length + ' 门' : meta.zh;
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<div class="wl-skeleton">课程目录暂时没有加载出来。请关闭欢迎页后重新打开深空。</div>';
    } else {
      box.innerHTML = list.map(function (c) {
        var on = c.id === state.byLang[state.lang];
        return '<button type="button" class="wl-course' + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" data-course="' + esc(c.id) + '">' +
          '<span class="wl-radio" aria-hidden="true"></span>' +
          '<span class="wl-course-body"><span class="wl-course-top"><strong>' + esc(c.name) + '</strong>' +
          (c.stage ? '<span class="wl-stage-tag">' + esc(c.stage) + '</span>' : '') + '</span>' +
          '<p>' + esc(c.desc || '') + '</p></span></button>';
      }).join('');
    }
    box.scrollTop = 0;
    updatePicked();
  }
  function updatePicked() {
    var c = chosenCourse(state.lang);
    var meta = langMeta(state.lang) || LANGS[0];
    var picked = rootEl.querySelector('#wlPicked');
    if (picked) picked.textContent = c ? meta.native + ' · ' + c.name : '请选择一门课程';
    var start = rootEl.querySelector('#wlStart');
    if (start) start.disabled = state.busy || !c;
  }
  function clearError() {
    var el = rootEl && rootEl.querySelector('#wlError');
    if (!el) return;
    el.hidden = true;
    el.textContent = '';
  }
  function showError(text) {
    var el = rootEl && rootEl.querySelector('#wlError');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
  }
  function setBusy(on) {
    state.busy = !!on;
    var start = rootEl && rootEl.querySelector('#wlStart');
    if (!start) return;
    start.disabled = !!on;
    start.innerHTML = on ? '<span>正在准备学习空间…</span>' : '<span>就从这里开始</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    if (!on) updatePicked();
  }
  function chooseLang(code) {
    if (state.busy || !langMeta(code)) return;
    clearError();
    state.lang = code;
    renderLanguages();
    renderCourses();
  }
  function chooseCourse(id) {
    if (state.busy || !id) return;
    var exists = courses(state.lang).some(function (c) { return c.id === id; });
    if (!exists) return;
    clearError();
    state.byLang[state.lang] = id;
    var all = rootEl.querySelectorAll('.wl-course');
    for (var i = 0; i < all.length; i++) {
      var on = all[i].getAttribute('data-course') === id;
      all[i].classList.toggle('is-on', on);
      all[i].setAttribute('aria-checked', on ? 'true' : 'false');
      all[i].tabIndex = on ? 0 : -1;
    }
    updatePicked();
  }
  function finish(result) {
    if (!rootEl) return;
    rootEl.hidden = true;
    var done = resolvePending;
    resolvePending = null;
    if (done) done(result);
  }
  function skipForRestore() {
    if (state.busy) return;
    try { root.sessionStorage.setItem('ds-welcome-skipped', '1'); } catch (e) { /* ignore */ }
    finish({ skip: true });
  }
  function submit() {
    if (state.busy) return;
    var c = chosenCourse(state.lang);
    if (!c) { showError('还没有可用的课程，请稍后重试。'); return; }
    var meta = langMeta(state.lang) || LANGS[0];
    clearError();
    setBusy(true);
    fetch('/api/learning/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ learning_language: state.lang, course_id: c.id, onboarding_done: true })
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (data) {
        if (!response.ok) throw new Error((data && (data.detail || data.message)) || ('保存失败（HTTP ' + response.status + '）'));
        return data;
      });
    }).then(function (profile) {
      if (!profile || profile.onboarding_done !== true || profile.learning_language !== state.lang || profile.course_id !== c.id) {
        throw new Error('学习档案没有完整保存，请重试');
      }
      var C = catalog();
      if (C && typeof C.set === 'function') C.set(state.lang, c.id, { active: true, silent: true });
      try { root.sessionStorage.removeItem('ds-welcome-skipped'); } catch (e) { /* ignore */ }
      setBusy(false);
      finish({ lang: state.lang, courseId: c.id, courseName: c.name, languageName: meta.zh, profile: profile });
    }).catch(function (err) {
      setBusy(false);
      var reason = (err && err.message) || '无法连接本机服务';
      if (/Failed to fetch|NetworkError|Load failed/i.test(reason)) reason = '无法连接本机服务，请确认深空仍在运行';
      showError('还没有保存成功：' + reason + '。你的选择还在，可以直接重试。');
      var start = rootEl && rootEl.querySelector('#wlStart');
      if (start) start.focus();
    });
  }

  function bind() {
    rootEl.addEventListener('click', function (event) {
      var target = event.target && event.target.closest ? event.target : null;
      if (!target) return;
      var langBtn = target.closest('.wl-lang');
      if (langBtn) { chooseLang(langBtn.getAttribute('data-lang')); return; }
      var courseBtn = target.closest('.wl-course');
      if (courseBtn) { chooseCourse(courseBtn.getAttribute('data-course')); return; }
      if (target.closest('#wlStart')) { submit(); return; }
      if (target.closest('[data-action="skip"]')) skipForRestore();
    });
    rootEl.addEventListener('keydown', function (event) {
      var key = event.key;
      if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'ArrowDown' && key !== 'ArrowUp') return;
      var group = event.target.closest ? event.target.closest('.wl-lang,.wl-course') : null;
      if (!group) return;
      var parent = group.parentNode;
      var items = parent ? Array.prototype.slice.call(parent.querySelectorAll('.wl-lang,.wl-course')) : [];
      var index = items.indexOf(group);
      if (index < 0 || items.length < 2) return;
      event.preventDefault();
      var cols = group.classList.contains('wl-lang') ? 3 : 2;
      var delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : key === 'ArrowDown' ? cols : -cols;
      var next = (index + delta + items.length) % items.length;
      items[next].focus();
      items[next].click();
    });
  }

  function open(options) {
    options = options || {};
    return new Promise(function (resolve) {
      var host = rootEl || root.document.getElementById('welcomeRoot');
      if (!host) { resolve({ skip: false, fallback: true }); return; }
      rootEl = host;
      resolvePending = resolve;
      state = { lang: 'en', byLang: {}, busy: false };
      if (options.lang && langMeta(options.lang)) state.lang = options.lang;
      rootEl.innerHTML = markup();
      bind();
      rootEl.hidden = false;
      renderLanguages();
      renderCourses();
      clearError();
      var selected = rootEl.querySelector('.wl-lang.is-on') || rootEl.querySelector('.wl-lang');
      if (selected) selected.focus({ preventScroll: true });
    });
  }

  root.DSWelcome = { version: 1, open: open };
})(window);
