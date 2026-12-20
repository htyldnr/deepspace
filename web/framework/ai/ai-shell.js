/* Single document builder for the shared AI module.
 * Language entries only declare metadata; layout, navigation and boot order
 * live here once. ai-profile.js remains the authority for language behaviour.
 */
(function () {
  'use strict';
  var current = document.currentScript;
  var code = String(current && current.getAttribute('data-lang') || 'en').toLowerCase();
  var META = {
    en: { title: '深空 DeepSpace · AI 辅助', native: 'DEEPSPACE · AI', study: '英语', railSub: '英语 · 对话 · 阅读', pack: '',
      hint: 'AI 对话与阅读 · 音色与设备可在「全局设置」调整',
      css: ['language-switch', 'ai-base'] },
    de: { title: '深空 DeepSpace · Deutsch · AI 助手', native: 'DEUTSCH · KI', study: '德语', railSub: '德语', pack: 'bauhaus-berlin',
      hint: 'AI 对话与阅读 · 朗读沿用「全局设置」的音色与设备',
      css: ['tokens', 'language-switch', 'de-bauhaus', 'ai-base', 'ai-de'] },
    es: { title: '深空 DeepSpace · Español · AI 助手', native: 'ESPAÑOL · IA', study: '西班牙语', railSub: '西班牙语', pack: 'flamenco-fan',
      hint: 'AI 对话与阅读 · 朗读沿用「全局设置」的音色与设备',
      css: ['language-switch', 'ai-base', 'es-flamenco-fan', 'ai-es'] },
    fr: { title: '深空 DeepSpace · Français · AI 助手', native: 'FRANÇAIS · IA', study: '法语', railSub: '法语', pack: 'fleur-tricolore',
      hint: 'AI 对话与阅读 · 朗读沿用「全局设置」的音色与设备',
      css: ['language-switch', 'ai-base', 'fr-fleur-tricolore', 'ai-fr'] },
    ja: { title: '深空 DeepSpace · 日本語 / AI 助手', native: 'DEEPSPACE · 日本語 AI', study: '日语', railSub: '日语 · 对话 · 阅读', pack: 'sakura-torii',
      /* The slim AI document does not load the framework runtime that hydrates
         theme icon placeholders, so use the built-in rail SVGs here. */
      emblem: '<span class="brand-emblem" aria-hidden="true">日</span>',
      note: '<p class="ja-ai-note">AI 对话与阅读<br>音色与设备沿用「全局设置」</p>',
      css: ['tokens', 'language-switch', 'ja-theme-polish', 'ai-base', 'ja-sakura-torii', 'ai-ja'] },
    ko: { title: '深空 DeepSpace · 한국어 / AI 韩语', native: 'DEEPSPACE · 한국어 AI', study: '韩语', railSub: '韩语对话', pack: 'dancheong-changho',
      emblem: '<span class="brand-emblem" aria-hidden="true">한</span>', statusOutside: true,
      note: '<p class="ko-side-note">AI 对话与阅读<br><span id="sideHint">音色与设备沿用「全局设置」</span></p>',
      css: ['tokens', 'language-switch', 'ko-dancheong', 'ai-base', 'ai-ko'] }
  };
  var meta = META[code];
  if (!meta) return;
  var root = document.documentElement;
  root.setAttribute('data-lang', code);
  root.setAttribute('data-theme', 'light');
  if (meta.pack) root.setAttribute('data-theme-pack', meta.pack);
  document.title = meta.title;
  meta.css.forEach(function (name) {
    var href = name === 'language-switch' ? '/static/framework/styles/language-switch.css'
      : name === 'ai-base' ? '/static/framework/ai/ai-base.css?v=20261219-r60'
      : name === 'ja-theme-polish' ? '/static/framework/languages/ja-theme-polish.css'
      : name === 'tokens' ? '/static/framework/theme/tokens.css'
      : name.indexOf('ai-') === 0 ? '/static/framework/ai/' + name + '.css'
      : '/static/framework/theme/' + name + '.css';
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  });
  // Unified final palette pass across every AI language.
  var harmonyLink = document.createElement('link');
  harmonyLink.rel = 'stylesheet';
  harmonyLink.href = '/static/framework/theme/color-harmony.css?v=20261219-r60';
  document.head.appendChild(harmonyLink);
  var page = (code === 'en'
      ? { word: '/static/word-module.html', grammar: '/static/grammar-module.html?kind=grammar', reading: '/static/grammar-module.html?kind=phonetic', ai: '/static/ai-module.html' }
      : { word: '/static/' + code + '-word.html', grammar: '/static/' + code + '-grammar.html', reading: '/static/' + code + '-reading.html', ai: '/static/' + code + '-ai.html' });
  var calendar = code === 'en' ? '/static/study-calendar.html' : '/static/study-calendar.html?lang=' + code;
  var ico = {
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17.5h2"/>',
    word: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15"/><path d="M8 7h8M8 10.5h6"/>',
    grammar: '<path d="M4 6h16M4 12h16M4 18h8"/><circle cx="17" cy="18" r="2.2"/><path d="M17 15.8v-1"/>',
    reading: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2z"/>',
    ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'
  };
  function railItem(href, icon, title, sub, active) {
    var iconHtml = meta.themeIcons && icon !== 'calendar'
      ? '<span class="rail__ico" data-theme-icon="' + (icon === 'word' ? 'learning' : icon) + '"></span>'
      : '<span class="rail__ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + ico[icon] + '</svg></span>';
    return '<a class="rail__item' + (active ? ' rail__item--active' : '') + '" href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' +
      iconHtml +
      '<span class="rail__t">' + title + '</span><span class="rail__s">' + sub + '</span></a>';
  }
  var readingLabel = code === 'en' ? ['音标学习', '48 个音标'] : ['阅读', '独立拓展'];
  var brandHtml = '<div class="brand">' + (meta.emblem || '') +
    (meta.emblem ? '<span>深空<small>' + meta.native + '</small></span>' : '深空<small>' + meta.native + '</small>') + '</div>';
  var statusHtml = '<div class="statusbox" id="statusBox"><span class="dot"></span><span><b>正在连接模型…</b><small>准备就绪后可开始对话</small></span></div>';
  var footHtml = meta.statusOutside
    ? statusHtml + '<div class="side__foot">' + meta.note + '</div>'
    : '<div class="side__foot">' + statusHtml + (meta.note || '<div id="sideHint">' + meta.hint + '</div>') + '</div>';
  document.body.insertAdjacentHTML('afterbegin',
    '<div class="app" id="app">' +
      '<nav class="rail" aria-label="学习模块"><div class="rail__brand">深空<em>DEEPSPACE</em></div>' +
        railItem(calendar, 'calendar', '学习日历', '共享日历', false) +
        '<div class="rail__sep" aria-hidden="true"></div>' +
        railItem(page.word, 'word', '基础学习', '单词', false) +
        railItem(page.grammar, 'grammar', '语法学习', '句型 · 讲解', false) +
        railItem(page.reading, 'reading', readingLabel[0], readingLabel[1], false) +
        railItem(page.ai, 'ai', 'AI 助手', meta.railSub, true) +
      '</nav>' +
      '<aside class="side" id="side" aria-label="AI 辅助导航"><div class="brandrow">' + brandHtml +
        '<button class="iconbtn" id="sideClose" title="收起侧栏" aria-label="收起侧栏">×</button></div>' +
        '<div class="nav" id="nav" aria-label="功能导航"></div>' +
        footHtml + '</aside>' +
      '<div class="main"><header class="top"><button class="iconbtn" id="menuBtn" title="收起 / 展开侧栏" aria-label="收起或展开侧栏">≡</button>' +
        '<div class="crumb" id="crumb"></div><div class="top__r"><button class="iconbtn" id="themeBtn" title="切换浅色 / 深色" aria-label="切换浅色或深色主题">☾</button>' +
        '<span class="badge" id="badge">AI · 连接中</span></div></header>' +
        '<main class="content" id="content"><div class="loading"><span class="spinner"></span>正在加载…</div></main></div>' +
    '</div><div class="modalwrap" id="modalRoot" hidden></div><div class="toast" id="toast" role="status" aria-live="polite"></div>'
  );
  window.DSAI_PAGE = { lang: code };
})();
