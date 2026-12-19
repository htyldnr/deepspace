/* Single document builder for the shared word/grammar/reading module shell.
 * Language entries below declare only resources and labels. Layout, script
 * boot order, readiness waiting, failure state and chrome live once. */
(function () {
  'use strict';
  var current = document.currentScript;
  var code = String(current && current.getAttribute('data-lang') || '').toLowerCase();
  var kind = String(current && current.getAttribute('data-module') || '').toLowerCase();
  var CONFIG = {
    en: { label: '英语', title: 'English', pack: '', plain: true, sync: true, sideTitle: '单词', badge: '本地词库 · 已连接',
      css: ['theme/tokens.css', 'styles/word.css', 'styles/language-switch.css'],
      scripts: ['core/deepspace-core.js', 'runtime.js', 'languages/en.js', 'language-switch.js'] },
    de: { label: '德语', title: 'Deutsch', pack: 'bauhaus-berlin', emblem: 'emblem', badge: '包豪斯 · 柏林几何', calendarThemed: true,
      css: ['theme/tokens.css', 'styles/word.css', 'styles/pages.css', 'styles/language-switch.css', 'theme/de-bauhaus.css'],
      scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/de-content.js', 'languages/de.js', 'pages/module-shell.js', 'language-switch.js', 'languages/de-shell.js'] },
    es: { label: '西班牙语', title: 'Español', pack: 'flamenco-fan', emblem: 'emblem', badge: '弗拉门戈',
      css: ['theme/tokens.css', 'styles/word.css', 'styles/pages.css', 'theme/es-flamenco-fan.css', 'styles/language-switch.css'],
      scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/es-content.js', 'languages/es.js', 'language-switch.js', 'pages/module-shell.js'], ready: 'DSEsReady' },
    fr: { label: '法语', title: 'Français', pack: 'fleur-tricolore', emblem: 'default', badge: '鸢尾与三色',
      css: ['theme/tokens.css', 'styles/word.css', 'styles/pages.css', 'styles/language-switch.css', 'theme/fr-fleur-tricolore.css'],
      scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/fr-content.js', 'languages/fr-r4-content.js', 'languages/fr.js', 'language-switch.js', 'pages/module-shell.js'], ready: 'DSFrReady' },
    ja: { label: '日语', title: '日本語', pack: 'sakura-torii', emblem: 'torii', badge: '樱与鸟居',
      css: ['theme/tokens.css', 'styles/word.css', 'styles/pages.css', 'styles/language-switch.css', 'languages/ja-theme-polish.css', 'theme/ja-sakura-torii.css'],
      scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/ja-content.js', 'languages/ja.js', 'pages/module-shell.js', 'language-switch.js'], ready: 'DSJaReady' },
    ko: { label: '韩语', title: '한국어', pack: 'dancheong-changho', emblem: 'dancheong', badge: '丹青与花窗',
      css: ['theme/tokens.css', 'styles/word.css', 'styles/pages.css', 'styles/language-switch.css', 'theme/ko-dancheong.css'],
      scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/ko-content.js', 'languages/ko.js', 'language-switch.js', 'pages/module-shell.js'], ready: 'DSKoReady' }
  };
  var WORD = {
    en: { sealClass: 'en-seal', seal: '', noSeal: true, book: 'CET-4', badge: '本地词库 · 已连接',
      note: '<span class="en-side-note">数据来自本地离线词库<br>学习进度已保存在本机</span>' },
    de: { sealClass: 'de-seal', seal: 'DEUTSCH', book: '德语 A1', badge: '包豪斯 · 柏林几何 · 德语词库',
      note: '<p class="de-side-note"><b>德语 A1 / A2 / B1 主课程 · A1–C1 高频词汇拓展</b><br>词头、频率、IPA 与词性来自 @langle/de，中文释义来自 @langle/de-zh（CC BY-SA 4.0），例句来自 Tatoeba（CC BY 2.0 FR），短语与近义词来自 OpenThesaurus（CC BY-SA 4.0）。开放许可数据与规则编译，未经逐条人工核验；只展示已收录的扩展内容。<br>学习进度保存在本机；学习活动通过共享接口记入账本。</p>' },
    es: { sealClass: 'es-seal', seal: 'ESPAÑOL', book: '西语 A1', badge: '弗拉门戈 · 折扇与橙花',
      note: '<p class="es-side-note"><b>开放许可词库 · 6,000 词</b> · 派生内容未逐条人工核验<br>旧版词库（CC BY 4.0，1,872 词）与 R4 新增词条（Kaikki.org / Wiktionary，CC BY-SA 3.0，4,128 词）；例句来自 Tatoeba（CC BY 2.0 FR）；中文释义为 ECDICT 英汉映射自动推导或西语侧课程词表整理。IPA、词形变化与近义词仅在 Kaikki 有来源时显示；无来源的板块不显示。<br>单词进度保存在本机，学习活动写入共享学习账本（/api/study/activity）。</p>' },
    fr: { sealClass: 'fr-seal', seal: 'Français', book: '法语 A1', badge: '鸢尾与三色 · 法语词库', rule: true,
      note: '<p class="fr-side-note"><b>法语 · 开放许可语料</b><br>课程词表 v0.2.5（CC BY 4.0）、FreeDict 中文（CC BY-SA 3.0）、Kaikki 词典（CC BY-SA 4.0）、Tatoeba 配对例句（CC BY 2.0 FR）；自动抽取匹配，未逐条人工核验。点读为浏览器 fr-FR 语音，进度存本机，活动进共享日历。</p>' },
    ja: { sealClass: 'ja-seal', seal: '日本語', book: '日语入门', badge: '樱与鸟居 · 离线词库',
      note: '<p class="ja-side-note"><b>开放许可词库</b> · 派生内容待核验<br>词性、假名与英文义项来自 JMdict；活用按规则推导，音调来自 Kanjium，近义词来自 Sudachi，短句来自原课程与 Tatoeba；只展示已收录来源的扩展内容。<br>学习进度仅保存在本机浏览器。</p>' },
    ko: { sealClass: 'ko-seal', seal: '한국어', book: '韩语 A1–A2', badge: '丹青与花窗 · 离线词库',
      note: '<p class="ko-side-note"><b>Krdict 开放许可词库 · 丹青与花窗</b><br>词性、多义项、活用与近义词来自 Krdict；罗马字为原词表自动转写（未逐条人工核验），例句中文译文缺失处如实标注；只展示有来源的扩展内容。<br>语言与教材在左侧栏选择，进度按语言 / 教材隔离保存在本机，学习活动上报共享账本。</p>' }
  };
  var m = CONFIG[code];
  var moduleLabel = { word: '单词', grammar: '语法', reading: '阅读' }[kind];
  if (!m || !moduleLabel) return;
  var isWord = kind === 'word';
  var wcfg = isWord ? WORD[code] : null;
  var root = document.documentElement;
  /* Every frame shares the same persisted unified course. The query may carry
     a new course id (or a legacy subject book during migration). */
  var queryCourse = '';
  try {
    var qp = new URLSearchParams(location.search);
    queryCourse = qp.get('course') || qp.get('book') || '';
  } catch (e) { /* ignore */ }
  if (window.DSLearningCourse) {
    var initialCourse = window.DSLearningCourse.resolve(code, kind, queryCourse);
    if (initialCourse) window.DSLearningCourse.set(code, initialCourse.id, { silent: true, active: false });
  }
  root.setAttribute('data-lang', code);
  root.setAttribute('data-theme', 'light');
  root.setAttribute('data-theme-pack', m.pack);
  document.title = '深空 DeepSpace · ' + m.title + ' / ' + moduleLabel;
  ['/static/ds-shared.css?v=20261218-r25'].concat(m.css.map(function (p) { return '/static/framework/' + p; })).forEach(function (href) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  });
  var pageHref = function (mod) {
    if (code === 'en' && mod === 'grammar') return '/app/en/grammar';
    if (code === 'en' && mod === 'phonetic') return '/app/en/phonetic';
    if (code === 'en' && mod === 'ai') return '/app/en/ai';
    return mod === 'calendar' ? '/static/study-calendar.html?lang=' + code : '/static/' + code + '-' + mod + '.html';
  };
  var calendarSvg = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17.5h2"/></svg>';
  var calendarIcon = m.calendarThemed ? '<span class="rail__ico" data-theme-icon="calendar"></span>'
    : '<span class="rail__ico" aria-hidden="true">' + calendarSvg + '</span>';
  var rail = function (mod, title, main, sub, icon) {
    var active = mod === kind;
    return '<a class="rail__item' + (active ? ' rail__item--active' : '') + '" href="' + pageHref(mod) + '"' + (active ? ' aria-current="page"' : '') + ' title="' + title + '">' +
      (mod === 'calendar' ? calendarIcon
        : m.plain ? '<span class="rail__ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + PLAIN_ICONS[icon] + '</svg></span>'
        : '<span class="rail__ico" data-theme-icon="' + icon + '"></span>') +
      '<span class="rail__t">' + main + '</span><span class="rail__s">' + sub + '</span></a>';
  };
  var PLAIN_ICONS = {
    learning: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15"/><path d="M8 7h8M8 10.5h6"/>',
    grammar: '<path d="M4 6h16M4 12h16M4 18h8"/><circle cx="17" cy="18" r="2.2"/><path d="M17 15.8v-1"/>',
    reading: '<path d="M4 9v6M8 5v14M12 8v8M16 5v14M20 9v6"/>',
    ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'
  };
  /* Long licence / review disclaimers now live in 全局设置 → 特别鸣谢.
     The workspace keeps only a short provenance line. */
  var CLEAN_WORD_NOTES = {
    en: '<span class="en-side-note">本地离线词库<br>学习进度保存在本机</span>',
    de: '<span class="de-side-note">开放许可德语词库<br>来源与许可见「特别鸣谢」</span>',
    es: '<span class="es-side-note">开放许可西语词库<br>来源与许可见「特别鸣谢」</span>',
    fr: '<span class="fr-side-note">开放许可法语词库<br>来源与许可见「特别鸣谢」</span>',
    ja: '<span class="ja-side-note">开放许可日语词库<br>来源与许可见「特别鸣谢」</span>',
    ko: '<span class="ko-side-note">开放许可韩语词库<br>来源与许可见「特别鸣谢」</span>'
  };
  var foot = '';
  var asideInner = '<div id="sideNav"></div>';
  if (isWord) {
    asideInner = '<nav class="nav" aria-label="学习视图"><div class="nav__title"><span>学习 · 单词</span>' +
      (wcfg.noSeal ? '' : '<span class="' + wcfg.sealClass + '">' + wcfg.seal + '</span>') + '</div>' +
      '<div class="nav__sub">' +
      '<button class="nav__item" data-nav="wordlist">总词表 <span class="b" id="navBook">' + wcfg.book + '</span></button>' +
      '<button class="nav__item" data-nav="pool">已学词 <span class="b" id="navPool">0</span></button>' +
      '<div class="nav__divider"></div>' +
      '<button class="nav__item" data-nav="today" id="navToday">今日学习</button>' +
      '<button class="nav__item" data-nav="review">复习</button>' +
      '<button class="nav__item" data-nav="random">随机复习</button>' +
      '<button class="nav__item" data-nav="free">自由练习</button>' +
      '<div class="nav__divider"></div>' +
      '<button class="nav__item" data-nav="recent">近期复习</button></div>' +
      '<div class="nav__divider"></div>' +
      '<button class="nav__item" data-nav="settings">学习计划</button></nav>' +
      '<div class="side__foot">' + (wcfg.rule ? '<div class="fr-tricolor-rule" aria-hidden="true"></div>' : '') +
      (CLEAN_WORD_NOTES[code] || wcfg.note) + '<span id="sideHint" hidden></span></div>';
  }
  var badge = isWord ? wcfg.badge : (m.badge + ' · 共享' + moduleLabel + '页');
  var brandHtml = m.plain
    ? '<div class="brand">深空<small>DEEPSPACE · ' + m.sideTitle + '</small></div>'
    : '<div class="brand"><span class="brand-emblem" data-theme-icon="' + m.emblem + '"></span><span>深空<small>DEEPSPACE · ' + m.title.toUpperCase() + '</small></span></div>';
  var secondary = code === 'en' ? { mod: 'phonetic', main: '音标学习', sub: '48 个音标', icon: 'reading' }
    : { mod: 'reading', main: '阅读', sub: '阅读', icon: 'reading' };
  document.body.insertAdjacentHTML('afterbegin',
    '<div class="app' + (isWord ? ' word-app' : '') + '" id="app"><nav class="rail" aria-label="学习模块"><div class="rail__brand">深空<em>DEEPSPACE</em></div>' +
      rail('calendar', '学习日历 · 共享账本', '学习日历', '共享日历') + '<div class="rail__sep" aria-hidden="true"></div>' +
      rail('word', '基础学习 · ' + m.label + '单词', '基础学习', '单词', 'learning') +
      rail('grammar', '语法学习', '语法学习', '语法', 'grammar') +
      rail(secondary.mod, secondary.main + ' · ' + m.label, secondary.main, secondary.sub, secondary.icon) +
      rail('ai', 'AI 助手 · ' + m.label + '对话与学习', 'AI 助手', m.label + ' · 对话 · 阅读', 'ai') +
    '</nav><aside class="side" id="side" aria-label="' + m.label + moduleLabel + '导航"><div class="brandrow">' + brandHtml +
      '<button class="iconbtn" id="sideClose" title="收起侧栏" aria-label="收起侧栏">✕</button></div>' + asideInner + foot + '</aside>' +
      '<button class="side-open" id="sideOpen" title="展开侧栏" aria-label="展开侧栏" hidden>☰</button>' +
      '<main class="main"><header class="top">' + (isWord ? '<button class="iconbtn" id="backBtn" title="返回" aria-label="返回">←</button>' : '') +
      '<button class="iconbtn" id="menuBtn" title="收起侧栏" aria-label="收起侧栏">☰</button><div class="crumb" id="crumb"></div>' +
      '<div class="top__r"><button class="iconbtn" id="themeBtn" title="切换浅色 / 深色" aria-label="切换浅色或深色主题">☀</button>' +
      '<span class="badge">' + badge + '</span></div></header>' +
      '<div class="content" id="content" role="main"><div class="page"><div class="panel sidebox" role="status">正在载入' + m.label + moduleLabel + '库…</div></div></div></main></div>' +
      (isWord ? '<div class="pop" id="pop" hidden></div>' : '') +
      '<div class="modalwrap" id="modalWrap" hidden></div><div class="toast" id="toast" role="status" aria-live="polite"></div>' +
      (isWord ? '<div class="wpop" id="wordPop" hidden></div>' : '')
  );
  var failed = false;
  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function notifyShell(error) {
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'ds-page-ready', lang: code, module: kind, error: error ? String(error.message || error) : null }, location.origin); } catch (e) { /* ignore */ }
  }
  function currentCourse() {
    var C = window.DSLearningCourse;
    return C ? (C.get(code) || C.defaultCourse(code)) : null;
  }
  /* A course without matching material must never fall through to another
     grade's textbook. Render an explicit state instead of booting the old
     page's "fallback to books[0]" path. */
  function showUnavailableIfNeeded() {
    var C = window.DSLearningCourse;
    if (!C) return false;
    var c = currentCourse();
    if (!c) return false;
    var subject = C.bookFor(code, kind, c);
    if (subject) return false;
    var el = document.getElementById('content');
    if (el) {
      el.innerHTML = '<div class="page"><div class="panel sidebox course-unavailable" role="status" id="courseUnavailable">' +
        '<div class="eyebrow" style="font-size:12px;letter-spacing:.08em;opacity:.7;margin-bottom:6px">统一课程 · ' + escHtml(c.stage) + '</div>' +
        '<h2 style="margin:0 0 10px;font-size:24px">当前课程暂未配置配套' + moduleLabel + '教材</h2>' +
        '<p style="margin:0 0 14px;line-height:1.8">' + escHtml(C.unavailableText(code, kind, c)) + '</p>' +
        '<p style="margin:0 0 14px;line-height:1.8;opacity:.82">当前课程：<b>' + escHtml(c.name) + '</b>（AI 目标级别 ' + escHtml(c.aiLevel) + '）。' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn--primary" type="button" data-open-course-picker>切换课程</button>' +
        '<a class="btn" href="/app/' + code + '/word">去学当前课程的单词</a></div>' +
        '</div></div>';
      var b = el.querySelector('[data-open-course-picker]');
      if (b) b.addEventListener('click', function () { try { if (window.DSLanguageSwitch && window.DSLanguageSwitch.open) window.DSLanguageSwitch.open(); else { var pe = document.querySelector('.dss-pe'); if (pe) pe.click(); } } catch (x) { /* ignore */ } });
    }
    var badge = document.querySelector('.top .badge');
    if (badge) badge.textContent = c.name + ' · ' + moduleLabel + '未配置';
    notifyShell(null);
    return true;
  }
  function fail(err) {
    if (failed) return;
    failed = true;
    var el = document.getElementById('content');
    if (el) el.innerHTML = '<div class="page"><div class="panel sidebox" role="alert"><b>' + m.label + moduleLabel + '库未能加载</b><br>' + escHtml(err && err.message || err) + '</div></div>';
    notifyShell(err);
  }
  function addScript(path, ok) {
    var s = document.createElement('script');
    var url = path.indexOf('/') === 0 ? path : '/static/framework/' + path;
    s.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=20261219-r55';
    s.onload = function () { ok(); };
    s.onerror = function () { fail('脚本加载失败：' + path); };
    document.body.appendChild(s);
  }
  function loadPage() {
    if (showUnavailableIfNeeded()) return;
    pageLoaded = true;
    addScript('/static/framework/pages/' + kind + '-page.js', function () {});
  }
  function start() {
    if (m.sync) {
      try {
        if (!window.DSFramework || !window.DSFramework.languages || !window.DSFramework.languages.get(code)) {
          fail('缺少' + m.label + '语言包或 adapter 未注册');
          return;
        }
        loadPage();
      } catch (e) { fail(e); }
      return;
    }
    if (code === 'de') {
      try {
        if (!window.DSFramework || !window.DSFramework.languages || !window.DSFramework.languages.get('de') || !window.DSDeAdapter) {
          fail('缺少德语语言包或 adapter 未注册');
          return;
        }
        loadPage();
      } catch (e) { fail(e); }
      return;
    }
    try {
      var ready = window[m.ready];
      if (!ready || typeof ready.then !== 'function') { fail('缺少' + m.label + '语言包'); return; }
      ready.then(loadPage).catch(fail);
    } catch (e) { fail(e); }
  }
  var scripts = isWord ? m.scripts.filter(function (p) {
    return p !== 'core/learning-engines.js' && p !== 'pages/module-shell.js';
  }) : m.scripts;
  var pageBooted = false;
  var pageLoaded = false;
  function bootStart() {
    if (failed) return;
    if (pageBooted) return;
    pageBooted = true;
    start();
  }
  /* async=false on dynamically inserted scripts preserves execution order
     while the browser downloads all of them in parallel. Previously every
     next request waited for the previous one's onload, multiplying latency. */
  var loadList = ['/static/framework/course-catalog.js?v=20261219-r29', '/static/framework/grammar-scope.js?v=20261219-r2', '/static/framework/grammar-extensions.js?v=20261219-r1'].concat(scripts);
  var left = loadList.length;
  loadList.forEach(function (path) {
    var s = document.createElement('script');
    var url = path.indexOf('/') === 0 ? path : '/static/framework/' + path;
    s.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=20261219-r27';
    s.async = false;
    s.onload = function () { if (--left === 0) bootStart(); };
    s.onerror = function () { fail('脚本加载失败：' + path); };
    document.body.appendChild(s);
  });
  window.addEventListener('ds-course-change', function (ev) {
    var d = ev && ev.detail || {};
    if (window.DSLearningCourse && d.courseId) window.DSLearningCourse.set(code, d.courseId, { silent: true, active: false });
    if (pageBooted && failed) return;
    /* The page script was skipped because the previous course had no matching
       textbook. Now that a compatible course arrived, boot it once. */
    if (document.getElementById('courseUnavailable')) {
      if (showUnavailableIfNeeded()) return;
      if (pageLoaded) return; /* the already-loaded page handles recovery itself */
      pageBooted = false;
      bootStart();
    }
  });
})();
