/* DeepSpace AI Studio — the single AI page, progressively upgraded in place.
 * Old ai-app.js stays on disk and is still available with ?legacy=1.
 * One persistent shell, three calm destinations: AI chat, reading, dialogue lab.
 * All data comes from the real local APIs; nothing here fabricates an answer. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search || '');
  if (qs.get('legacy') === '1') { window.DSAIStudio = { active: false }; return; }
  var L = window.DSAIProfile || {};
  var code = String(window.DSAI_PAGE && window.DSAI_PAGE.lang || L.code || 'en').toLowerCase();
  var NAMES = { en: '英语', ja: '日语', ko: '韩语', fr: '法语', de: '德语', es: '西班牙语' };
  var LS_UI = 'ds-ai-studio-ui-' + code + '-v1';
  var LS_FACTS = 'ds-ai-insight-collapsed-v1';
  var LS_READ_POS = 'ds-ai-read-pos-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var D = {
    view: 'chat', status: null, statusError: '', statusBusy: true,
    sessions: [], sessionsLoaded: false, curSid: '', session: null, loadingSession: false,
    library: [], counts: { all: 0, reading: 0, dialogue: 0 }, libLoaded: false, filter: 'all',
    profile: null, profileCollapsed: false, insightModal: false, factsDraft: '', factsBusy: false,
    busy: false, busyText: '', input: '', error: '', retryText: '', pendingArtifactId: '',
    artifact: null, artifactLoading: false, artifactError: '', mode: 'bi', selectedSent: -1, speech: 'idle',
    speakingScope: '', speakingAnchor: -1, activeExp: -1,
    readerScroll: 0, readerIgnoreScrollUntil: 0, explain: null, explainFor: -1, explainBusy: false, explainErr: '', explainSeq: 0, explainCache: {},
    practiceRole: '', practice: null, practiceBusy: false, practiceInput: '', practiceError: '',
    config: null, configBusy: false, configForm: null, cfgError: '', cfgSaved: '', cfgTesting: false,
    modal: '', modalError: '', toastTimer: 0, scrollBottom: false, nonce: 0
  };
  try { var saved = JSON.parse(localStorage.getItem(LS_UI) || '{}'); if (saved && typeof saved === 'object') { if (saved.curSid) D.curSid = String(saved.curSid); } } catch (_) {}
  try { D.profileCollapsed = localStorage.getItem(LS_FACTS) === '1'; } catch (_) {}
  var qview = qs.get('view');
  if (qview === 'read' || qview === 'shelf') D.view = 'shelf';
  if (qview === 'chat') D.view = 'chat';
  function saveUI() { try { localStorage.setItem(LS_UI, JSON.stringify({ curSid: D.curSid })); } catch (_) {} }
  function langTitle() { return NAMES[code] || code; }
  function course() { try { return window.DSLearningCourse ? window.DSLearningCourse.get(code) : null; } catch (_) { return null; } }
  function courseId() { var c = course(); return c && c.id || ''; }
  function readerPosKey(a) { return [code, courseId(), a && a.id || '', a && a.version || 1].join('|'); }
  function loadReaderPos(a) {
    try { var m = JSON.parse(localStorage.getItem(LS_READ_POS) || '{}'); var v = a && m[readerPosKey(a)]; return v && isFinite(v.top) ? Math.max(0, Number(v.top)) : 0; } catch (_) { return 0; }
  }
  function saveReaderPos() {
    if (D.view !== 'reader' || !D.artifact || D.artifact.kind !== 'reading') return;
    try {
      var m = JSON.parse(localStorage.getItem(LS_READ_POS) || '{}'); if (!m || typeof m !== 'object') m = {};
      m[readerPosKey(D.artifact)] = { top: Math.max(0, Math.round(Number(D.readerScroll) || 0)), at: Date.now() };
      var keys = Object.keys(m); if (keys.length > 60) { keys.sort(function (a, b) { return (m[a].at || 0) - (m[b].at || 0); }); keys.slice(0, keys.length - 60).forEach(function (k) { delete m[k]; }); }
      localStorage.setItem(LS_READ_POS, JSON.stringify(m));
    } catch (_) {}
  }
  function captureReaderScroll() {
    if (D.view !== 'reader' || !D.artifact || D.artifact.kind !== 'reading') return;
    var r = $('.st-reader-scroll');
    if (r && Date.now() > (D.readerIgnoreScrollUntil || 0)) D.readerScroll = r.scrollTop;
    saveReaderPos();
  }
  function resetExplain() { D.explainSeq++; D.explain = null; D.explainFor = -1; D.explainBusy = false; D.explainErr = ''; D.activeExp = -1; }
  function closeExplain() { resetExplain(); D.selectedSent = -1; closeWordPop(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg, bad) {
    var el = $('#toast'); if (!el) return;
    clearTimeout(D.toastTimer); el.textContent = String(msg || ''); el.className = 'toast show' + (bad ? ' toast--bad' : '');
    D.toastTimer = setTimeout(function () { el.className = 'toast'; }, 3200);
  }
  function extractErr(e) { return String(e && e.message || e || '请求失败').replace(/^Error:\s*/, ''); }
  async function api(path, opts) {
    opts = opts || {}; var init = { method: opts.method || 'GET', headers: Object.assign({ 'Accept': 'application/json' }, opts.headers || {}) };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    var r; try { r = await fetch('/api/ai/workbench' + path, init); } catch (_) { throw new Error('无法连接本机服务，请确认应用仍在运行'); }
    var j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok) {
      var d = j && j.detail; var msg = typeof d === 'string' ? d : (d && d.message) || (j && j.message) || ('请求失败（HTTP ' + r.status + '）');
      throw new Error(msg);
    }
    return j || {};
  }
  async function oldApi(path, opts) {
    opts = opts || {}; var init = { method: opts.method || 'GET', headers: { 'Accept': 'application/json' } };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    var r; try { r = await fetch('/api/ai' + path, init); } catch (_) { throw new Error('无法连接本机服务'); }
    var j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok) { var d = j && j.detail; throw new Error(typeof d === 'string' ? d : (d && d.message) || ('请求失败（HTTP ' + r.status + '）')); }
    return j || {};
  }
  function notifyParentReady() {
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'ds-page-ready', lang: code, module: 'ai', error: null }, location.origin); } catch (_) {}
  }
  function applyTheme() {
    var theme = 'light'; try { if (window.DSShared) theme = DSShared.get().theme || 'light'; } catch (_) {}
    document.documentElement.setAttribute('data-theme', theme);
    var b = $('#themeBtn'); if (b) b.textContent = theme === 'dark' ? '☀' : '☾';
  }
  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { if (window.DSShared) DSShared.save({ theme: next }); } catch (_) {}
    var b = $('#themeBtn'); if (b) b.textContent = next === 'dark' ? '☀' : '☾';
  }
  function toggleSide(off) {
    var app = $('#app'); if (!app) return;
    var collapse = off === undefined ? !app.classList.contains('side-off') : off;
    app.classList.toggle('side-off', collapse);
  }
  /* ---------- data ---------- */
  async function refreshStatus() {
    var seq = (D.statusSeq || 0) + 1; D.statusSeq = seq;
    D.statusBusy = true;
    try {
      var r = await api('/status');
      if (seq !== D.statusSeq) return;
      D.status = r; D.statusError = '';
    } catch (e) {
      if (seq !== D.statusSeq) return;
      D.status = null; D.statusError = extractErr(e);
    }
    D.statusBusy = false; renderChrome(); renderSide(); if (D.view === 'chat') renderContent();
  }
  async function refreshSessions() {
    try { var r = await api('/sessions?lang=' + encodeURIComponent(code)); D.sessions = r.items || []; } catch (_) { D.sessions = D.sessions || []; }
    D.sessionsLoaded = true; renderSide();
  }
  async function refreshLibrary() {
    try { var r = await api('/artifacts?lang=' + encodeURIComponent(code)); D.library = r.items || []; D.counts = r.counts || D.counts; } catch (_) {}
    D.libLoaded = true; renderSide(); if (D.view === 'shelf') renderContent();
  }
  async function refreshProfile() {
    try { D.profile = await api('/profile?lang=' + encodeURIComponent(code) + '&course_id=' + encodeURIComponent(courseId())); } catch (_) {}
    renderSide();
  }
  async function refreshMeta() { await Promise.allSettled([refreshSessions(), refreshLibrary(), refreshProfile()]); }
  async function openSession(id) {
    D.view = 'chat'; D.error = ''; D.retryText = ''; D.loadingSession = true; D.curSid = String(id); saveUI(); renderSide(); renderContent();
    try {
      var s = await api('/sessions/' + encodeURIComponent(id));
      if (String(s.lang || '') !== code) { D.session = null; D.curSid = ''; saveUI(); }
      else { D.session = s; D.curSid = s.id; D.scrollBottom = true; }
    } catch (e) { D.error = extractErr(e); D.session = null; }
    D.loadingSession = false; renderSide(); renderTop(); renderContent();
  }
  async function newChat() {
    captureReaderScroll();
    D.view = 'chat'; D.curSid = ''; D.session = null; D.input = ''; D.error = ''; D.retryText = ''; D.pendingArtifactId = ''; saveUI(); renderSide(); renderTop(); renderContent(); focusInput();
  }
  async function ensureSession() {
    if (D.session && D.session.id) return D.session;
    var s = await api('/sessions', { method: 'POST', body: { lang: code, course_id: courseId() } });
    D.session = s; D.curSid = s.id; saveUI(); await refreshSessions(); return s;
  }
  function goView(view) {
    if (view === 'read') view = 'shelf';
    captureReaderScroll();
    D.view = view; D.error = '';
    if (view !== 'chat') closeAsk();
    renderSide(); renderTop(); renderContent();
    if (view === 'shelf' && !D.libLoaded) refreshLibrary();
    if (view === 'practice' && D.practice && D.practice.artifact) { /* keep */ }
  }
  /* ---------- shell chrome ---------- */
  function renderChrome() {
    var badge = $('#badge'), sb = $('#statusBox');
    var st = D.status || {}, ready = !!st.ready;
    var label = ready ? (st.channel === 'test' ? '开发测试通道' : '我的 AI · 已连接') : (D.statusBusy ? 'AI · 连接中' : (st.release ? '尚未接入 AI' : 'AI · 未配置'));
    if (badge) {
      badge.textContent = label; badge.className = 'badge ' + (ready ? 'ok' : (D.statusBusy ? '' : 'bad'));
      badge.title = '查看或修改 AI 接口设置'; badge.style.cursor = 'pointer';
      badge.onclick = function () { openConfig(); };
    }
    if (sb) {
      if (ready) { sb.className = 'statusbox ok'; sb.innerHTML = '<span class="dot"></span><span><b>' + (st.channel === 'test' ? 'AI 已就绪' : 'AI 已就绪') + '</b><small>' + (st.channel === 'test' ? '测试通道（仅开发 / 测试环境）' : '用户自配模型 · ' + esc(st.model || '') + '（仅保存在本机）') + '</small></span>'; }
      else if (D.statusBusy) { sb.className = 'statusbox'; sb.innerHTML = '<span class="dot"></span><span><b>正在连接模型…</b><small>准备就绪后即可开始</small></span>'; }
      else { sb.className = 'statusbox bad'; sb.innerHTML = '<span class="dot"></span><span><b>AI 尚未接入</b><small>' + esc(st.release ? '请在 AI 设置中填写你自己的接口与密钥。' : '点击内容区提示完成接入配置。') + '</small></span>'; }
    }
  }
  var ICO = {
    chat: '<svg viewBox="0 0 24 24"><path d="M4 5.5h16v11H10l-5 3v-14z"/><path d="M8 10h8M8 13h5"/></svg>',
    read: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2z"/></svg>',
    talk: '<svg viewBox="0 0 24 24"><path d="M4 5h10v9H9l-3.5 2.5V14H4z"/><path d="M14 9h6v8h-2v2.5L15 17h-4v-3"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.3"/><path d="M5 20c.6-4 3.2-6 7-6s6.4 2 7 6"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3.5c2.2 2.5 5.6 3.5 8 3.4 0 7.3-3.1 11.6-8 13.6-4.9-2-8-6.3-8-13.6 2.4.1 5.8-.9 8-3.4Z"/><path d="m9 12 2.1 2.1L15 10"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="m8 10 4 4 4-4"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M19 12H5m5-5-5 5 5 5"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.5-2.4 1a7 7 0 0 0-1.8-1L14.3 3h-4l-.4 3a7 7 0 0 0-1.8 1L5.7 6l-2 3.5 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7 7 0 0 0 1.8 1l.4 3h4l.4-3a7 7 0 0 0 1.8-1l2.4 1 2-3.5-2-1.5c.1-.3.1-.7.1-1Z"/></svg>',
    speaker: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9c1.2 1.8 1.2 4.2 0 6M18.5 6.5c2.5 3 2.5 7.5 0 11"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h9"/></svg>'
  };
  function icon(name) { return '<span class="st-ico" aria-hidden="true">' + (ICO[name] || '') + '</span>'; }
  function renderSide() {
    var nav = $('#nav'); if (!nav) return;
    var active = D.view === 'reader' ? 'read' : (D.view === 'practice' ? 'talk' : (D.view === 'shelf' ? 'read' : 'chat'));
    var counts = D.counts || {};
    var items = [
      { key: 'chat', label: 'AI 对话', sub: '自然语言', n: D.sessions.length ? D.sessions.length : '' },
      { key: 'shelf', label: '阅读', sub: '文章书架', n: counts.reading ? counts.reading : '' },
      { key: 'practice', label: '对话', sub: '情景演练', n: counts.dialogue ? counts.dialogue : '' }
    ];
    var h = '<div class="st-nav-title"><span>AI ' + esc(langTitle()) + '</span><em>' + (D.status && D.status.ready ? '在线' : '本机') + '</em></div>';
    items.forEach(function (it) {
      h += '<button type="button" class="nav__item st-nav' + (active === it.key ? ' nav__item--active' : '') + '" data-st="nav" data-view="' + it.key + '"' + (active === it.key ? ' aria-current="page"' : '') + '>' +
        '<span class="st-nav-main">' + icon(it.key === 'shelf' ? 'read' : it.key === 'practice' ? 'talk' : 'chat') + '<span><b>' + it.label + '</b><small>' + it.sub + '</small></span></span>' +
        (it.n !== '' ? '<span class="b">' + esc(it.n) + '</span>' : '') + '</button>';
    });
    nav.innerHTML = h;
    var extra = $('#stSideExtra');
    if (!extra) {
      nav.insertAdjacentHTML('afterend', '<div id="stSideExtra" class="st-side-extra"></div>');
      extra = $('#stSideExtra');
    }
    var eh = '';
    if (D.view === 'chat' || D.view === 'shelf') {
      eh += '<div class="st-conv-head"><span>最近对话</span><button type="button" class="st-mini-new" data-st="new-chat" title="开启新对话" aria-label="开启新对话">' + icon('plus') + '</button></div>';
      if (!D.sessions.length) eh += '<p class="st-side-empty">' + (D.sessionsLoaded ? '还没有对话，直接说你想学什么。' : '正在读取…') + '</p>';
      else {
        eh += '<div class="st-conv-list" role="list">';
        D.sessions.slice(0, 6).forEach(function (s) {
          var kinds = (s.kinds || []).map(function (k) { return k === 'reading' ? '阅读稿' : k === 'dialogue' ? '演绎稿' : k; }).join(' · ');
          eh += '<div class="st-conv' + (String(s.id) === String(D.curSid) && D.view === 'chat' ? ' is-on' : '') + '"><button type="button" data-st="open-session" data-id="' + esc(s.id) + '"><b>' + esc(s.title || '新对话') + '</b><small>' + (kinds ? esc(kinds) + ' · ' : '') + esc((s.updated_at || '').slice(11, 16) || (s.updated_at || '').slice(5, 10)) + '</small></button></div>';
        });
        eh += '</div>';
      }
    }
    var p = D.profile || {}; var facts = p.facts || []; var derived = p.derived || {}; var c = course() || {};
    eh += '<section class="st-insight' + (D.profileCollapsed ? ' is-collapsed' : '') + '" aria-label="AI 对你的了解">' +
      '<button type="button" class="st-ins-head" data-st="toggle-insight" aria-expanded="' + (!D.profileCollapsed) + '">' + icon('shield') + '<span>AI 对你的了解</span><span class="st-chev">' + icon('chevron') + '</span></button>';
    if (!D.profileCollapsed) {
      eh += '<div class="st-ins-body"><span class="st-course-tag">' + esc(code.toUpperCase()) + ' · ' + esc(c.name || langTitle()) + '</span>' +
        '<p class="st-ins-lead">只记录真实学习数据和你主动告诉 AI 的偏好，不猜、不编。</p>';
      if (facts.length) eh += '<div class="st-facts">' + facts.slice(0, 4).map(function (f) { return '<div class="st-fact">' + esc(f) + '</div>'; }).join('') + (facts.length > 4 ? '<div class="st-fact-more">还有 ' + (facts.length - 4) + ' 条…</div>' : '') + '</div>';
      else eh += '<p class="st-ins-empty">还没有偏好。点「添加 / 纠正」告诉 AI，比如你容易混淆的知识点。</p>';
      var today = derived.today || {}; var ac = derived.artifacts || counts;
      eh += '<div class="st-ins-stats"><span>今日新学 <b>' + esc(today.words_learned || 0) + '</b> 词</span><span>阅读稿 <b>' + esc(ac.reading || 0) + '</b></span><span>演绎稿 <b>' + esc(ac.dialogue || 0) + '</b></span></div>';
      eh += '<div class="st-ins-actions"><button type="button" class="st-ins-btn" data-st="edit-facts">添加 / 纠正</button><span>保存在本机 · 可随时修改</span></div></div>';
    }
    eh += '</section>';
    extra.innerHTML = eh;
    var tc = $('#themeBtn'); if (tc) tc.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀' : '☾';
  }
  function renderTop() {
    var c = $('#crumb'); if (!c) return;
    var leaf = D.view === 'chat' ? 'AI 对话' : D.view === 'shelf' ? '阅读' : D.view === 'reader' ? '阅读 / ' + ((D.artifact && D.artifact.title) || '加载中') : D.view === 'practice' ? '对话演练' : '';
    c.innerHTML = '<span class="st-crumb-txt">学习 / AI ' + esc(langTitle()) + ' / ' + esc(leaf) + '</span>';
    var badge = $('#badge');
  }
  /* ---------- small renderers ---------- */
  function mdText(text) {
    var safe = esc(text || '');
    safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    safe = safe.replace(/^#{1,4}\s+(.+)$/gm, '<span class="st-md-h">$1</span>');
    safe = safe.replace(/^\s*[-•]\s+(.+)$/gm, '<span class="st-md-li">• $1</span>');
    return safe.replace(/\n/g, '<br>');
  }
  function kindLabel(k) { return k === 'reading' ? '阅读稿' : k === 'dialogue' ? '演绎稿' : '对话'; }
  function libItem(id) { for (var i = 0; i < D.library.length; i++) if (String(D.library[i].id) === String(id)) return D.library[i]; return null; }
  function artCounts(a) {
    var c = a && a.counts || {};
    if (a && a.kind === 'dialogue') return [c.character_count != null ? c.character_count + ' 位角色' : '', c.line_count != null ? c.line_count + ' 句对白' : ''].filter(Boolean);
    return [c.paragraph_count != null ? c.paragraph_count + ' 段' : '', c.sentence_count != null ? c.sentence_count + ' 句' : '', c.char_count != null ? '约 ' + Math.max(1, Math.round(c.char_count / 180)) + ' 分钟' : ''].filter(Boolean);
  }
  function fmtDate(s) { return String(s || '').slice(0, 10); }
  function artCardHtml(a) {
    var counts = artCounts(a);
    return '<article class="st-book st-' + esc(a.kind) + '">' +
      '<div class="st-book-spine"><span>' + (a.kind === 'reading' ? 'READ' : 'PLAY') + '</span><b>' + esc((a.title || '').slice(0, 12)) + '</b></div>' +
      '<div class="st-book-body"><div class="st-book-tags"><span class="st-kind">' + kindLabel(a.kind) + '</span>' + (a.level ? '<span>' + esc(a.level) + '</span>' : '') + (a.course_name ? '<span>' + esc(a.course_name) + '</span>' : '') + '<span>第 ' + esc(a.version || 1) + ' 版</span>' + (a.source === 'legacy' ? '<span>历史长文</span>' : '') + '</div>' +
      '<h3>' + esc(a.title || '未命名') + '</h3>' + (a.title_zh ? '<p class="st-book-zh">' + esc(a.title_zh) + '</p>' : '') +
      '<p class="st-book-sum">' + esc(a.summary || a.title_zh || '') + '</p>' +
      '<div class="st-book-foot"><span>' + esc(counts.join(' · ')) + ' · ' + esc(fmtDate(a.updated_at || a.created_at)) + '</span>' +
      '<div class="st-book-actions"><button type="button" class="st-del" data-st="delete-artifact" data-id="' + esc(a.id) + '" title="移出书架" aria-label="移出书架">' + icon('trash') + '</button>' +
      '<button type="button" class="st-link-btn" data-st="' + (a.kind === 'reading' ? 'open-reader' : 'open-practice') + '" data-id="' + esc(a.id) + '">' + (a.kind === 'reading' ? '开始阅读' : '进入演练') + ' ' + icon('arrow') + '</button></div></div></div></article>';
  }
  /* ---------- render content ---------- */
  function renderContent() {
    var c = $('#content'); if (!c) return;
    if (D.view === 'reader' && code !== 'en' && !lexIndex) ensureReadingLexicon();
    if (D.view !== 'reader' && wordPopOpen) closeWordPop();
    if (D.view === 'reader' && D.artifact && Date.now() > (D.readerIgnoreScrollUntil || 0)) {
      var oldReader = $('.st-reader-scroll'); if (oldReader) { D.readerScroll = oldReader.scrollTop; saveReaderPos(); }
    }
    var html = '';
    if (D.view === 'chat') html = chatHtml();
    else if (D.view === 'shelf') html = shelfHtml();
    else if (D.view === 'reader') html = readerHtml();
    else if (D.view === 'practice') html = practiceHtml();
    c.innerHTML = '<div class="studio st-' + D.view + '">' + html + '</div>';
    c.scrollTop = D.view === 'chat' ? 0 : c.scrollTop;
    if (D.matchMediaNarrow === undefined) D.matchMediaNarrow = window.innerWidth <= 760;
    afterRender();
  }
  function afterRender() {
    var root = $('#content');
    if (D.view === 'chat' && D.scrollBottom) { var th = $('#stThread'); if (th) th.scrollTop = th.scrollHeight; D.scrollBottom = false; }
    if (D.view === 'chat') { var inp = $('#stInput'); if (inp) { inp.style.height = 'auto'; inp.style.height = Math.min(132, inp.scrollHeight) + 'px'; } }
    if (D.view === 'reader') {
      var r = $('.st-reader-scroll');
      if (r) {
        D.readerIgnoreScrollUntil = Date.now() + 180;
        r.scrollTop = D.readerScroll || 0;
        window.requestAnimationFrame(function () { if (D.view === 'reader' && r.isConnected) { D.readerIgnoreScrollUntil = Date.now() + 120; r.scrollTop = D.readerScroll || 0; } });
      }
      setActiveExp(D.activeExp);
      if (wordPopOpen) {
        markWordSelection();
        var popEl = $('#stWordPop'), selEl = findWordSelectionEl();
        if (popEl && selEl && wordPopSel && wordPopSel.scope !== 'pop') {
          wordPopScrollGuardUntil = Date.now() + 140;
          placeWordPop(popEl, selEl);
        }
      }
      if (pendingWordPop) {
        var pw = pendingWordPop; pendingWordPop = null;
        var ptok = document.querySelector('.st-wtok[data-scope="' + pw.scope + '"][data-sent="' + pw.sent + '"][data-s="' + pw.s + '"][data-e="' + pw.e + '"]');
        if (ptok) openWordPop(pw.raw, ptok);
      }
    }
  }
  function readyBlock() {
    var st = D.status || {};
    if (st.ready) return '';
    if (D.statusBusy) return '<div class="st-notice"><span class="spinner"></span> 正在检查本机 AI 接入状态…</div>';
    return '<div class="st-needcfg" role="status"><span class="st-needcfg-ico">' + icon('gear') + '</span><div><b>需要先接入你自己的 AI</b><p>' + esc(D.statusError || st.error || '当前还没有可用的 AI 接口。填写你的 OpenAI 兼容接口与密钥（只保存在本机）后即可对话、生成文章和情景演练。') + '</p><button type="button" class="btn btn--gold" data-st="open-config">配置 AI 接口</button></div></div>';
  }
  function chatHtml() {
    var s = D.session; var msgs = (s && s.messages) || [];
    var c = course() || {};
    var intro = '';
    if (D.loadingSession) intro = '<div class="st-welcome"><span class="spinner"></span><p>正在读取对话…</p></div>';
    else if (!msgs.length && !D.pendingUserHtml) {
      intro = '<div class="st-welcome"><div class="st-eyebrow">YOUR AI · YOUR WAY</div><h1>想学什么，直接和你的 AI 说。</h1>' +
        '<p class="st-welcome-sub">要一篇今天就能读的文章，或一段可以马上开口练的对话，还是只想弄懂一个问题？<br>自然语言就是唯一入口，AI 会自己判断如何帮你。</p>' +
        '<div class="st-examples">' +
        '<button type="button" data-st="example" data-text="帮我写一篇适合我当前水平的' + esc(langTitle()) + '短文，主题是周末去公园，想精读。"><span class="st-ex-ico read">' + icon('read') + '</span><span><b>想要一篇阅读稿</b><small>帮我写一篇适合我当前水平的' + esc(langTitle()) + '短文，主题是周末去公园，想精读。</small></span></button>' +
        '<button type="button" data-st="example" data-text="来一段两个朋友在咖啡店点单的' + esc(langTitle()) + '情景对话练习，附中文翻译。"><span class="st-ex-ico talk">' + icon('talk') + '</span><span><b>想开口练一段对话</b><small>来一段两个朋友在咖啡店点单的' + esc(langTitle()) + '情景对话练习，附中文翻译。</small></span></button>' +
        '<button type="button" data-st="example" data-text="我最近语法总是混淆，你能先问我几个问题，看看我哪里没掌握吗？"><span class="st-ex-ico ask">' + icon('chat') + '</span><span><b>只是想问一问</b><small>我最近语法总是混淆，你能先问我几个问题，看看我哪里没掌握吗？</small></span></button>' +
        '</div></div>';
    }
    var thread = '';
    msgs.forEach(function (m) {
      if (m.role === 'user') thread += '<div class="st-turn st-me"><div class="st-bubble st-bubble-me">' + esc(m.content).replace(/\n/g, '<br>') + '</div></div>';
      else {
        var meta = m.meta || {}, aid = meta.artifact_id || (m.artifact && m.artifact.id);
        var art = m.artifact || (aid ? libItem(aid) : null);
        if (!art && aid) art = { id: aid, kind: meta.tool === 'dialogue' ? 'dialogue' : 'reading', title: meta.title || '已生成成果', title_zh: meta.title_zh || '', version: meta.version || 1, counts: {} };
        thread += '<div class="st-turn st-ai"><div class="st-avatar">✦</div><div class="st-ai-body"><div class="st-msg-meta">AI ' + esc(c.name || langTitle()) + ' · 搭挡</div><div class="st-bubble st-bubble-ai">' + (m.content ? mdText(m.content) : '') + '</div>' + (art ? toolCardHtml(art, meta) : '') + '</div></div>';
      }
    });
    if (D.busy) {
      if (D.pendingUser) thread += '<div class="st-turn st-me"><div class="st-bubble st-bubble-me">' + esc(D.pendingUser) + '</div></div>';
      thread += '<div class="st-turn st-ai"><div class="st-avatar">✦</div><div class="st-ai-body"><div class="st-bubble st-bubble-ai st-thinking"><span class="spinner"></span>' + esc(D.busyText || '正在理解你的话并整理思路…') + '</div></div></div>';
    }
    var err = D.error ? '<div class="st-error" role="alert"><b>这次没有成功</b><span>' + esc(D.error) + '</span>' + (D.retryText ? '<button type="button" class="btn btn--sm" data-st="retry-send">重试</button>' : '') + '</div>' : '';
    var footerNote = D.status && D.status.ready && D.status.channel === 'test' ? '当前为开发测试通道，仅用于开发验证，不代表你的自配模型。' : '内容由你配置的 AI 生成；深空负责对话界面、进度与成果排版。';
    return '<div class="st-chat">' +
      (readyBlock()) +
      '<div class="st-thread" id="stThread" tabindex="-1">' + (intro || '<div class="st-dayline">今天 · AI 搭挡</div>' + thread + err) + '</div>' +
      (intro && (D.busy || D.error) ? '<div class="st-thread-extra">' + (D.busy ? '<div class="st-turn st-me"><div class="st-bubble st-bubble-me">' + esc(D.pendingUser || '') + '</div></div><div class="st-thinking-row"><span class="spinner"></span>' + esc(D.busyText || '正在理解…') + '</div>' : '') + err + '</div>' : (intro ? '' : '')) +
      '<div class="st-composer-wrap"><div class="st-composer' + (D.busy ? ' is-busy' : '') + '">' +
      '<textarea id="stInput" rows="1" maxlength="4000" placeholder="和 AI 接着说，或者让它写文章、出练习、换个练法…" aria-label="给 AI 发消息" ' + (D.busy ? 'disabled' : '') + '>' + esc(D.input) + '</textarea>' +
      '<div class="st-composer-foot"><span class="st-context-pill">' + icon('shield') + '已带入：' + esc(c.name || langTitle()) + (D.pendingArtifactId || (D.session && D.session.active_artifact) ? ' · 当前成果' : '') + '</span><span class="st-key-hint">Enter 发送 · Shift + Enter 换行</span><button type="button" class="st-send" id="stSend" data-st="send" aria-label="发送" ' + (D.busy ? 'disabled' : '') + '>' + (D.busy ? '<span class="spinner"></span>' : '↑') + '</button></div></div><div class="st-fineprint">' + esc(footerNote) + '</div></div>' +
      '</div>';
  }
  function toolCardHtml(art, meta) {
    if ((art.id && D.library.length && !libItem(art.id)) || !art.id) { /* still show from message */ }
    var k = art.kind || 'reading';
    var cs = artCounts(art);
    var created = meta && meta.action === 'revise';
    var shownVer = meta && meta.version != null ? meta.version : art.version;
    return '<div class="st-toolcard st-tool-' + esc(k) + '">' +
      '<div class="st-tool-head">' + icon(k === 'dialogue' ? 'talk' : 'read') + '<b>AI 调用了' + (k === 'dialogue' ? '对话演练工具' : '阅读工具') + '</b><span class="st-tool-state">' + (created ? '已更新' : '已完成') + '</span><span class="st-tool-kind">' + kindLabel(k) + '</span><span class="st-tool-spacer"></span><span class="st-tool-course">' + esc((art.course_name || (course() || {}).name || '') + (art.level ? ' · ' + art.level : '')) + '</span>' +
      '<span class="st-tool-ver">' + esc((art.id || '')) + (shownVer ? ' · 第 ' + esc(shownVer) + ' 版' : '') + '</span></div>' +
      '<div class="st-tool-main"><div class="st-tool-title"><h3>' + esc(art.title || '已生成成果') + '</h3>' + (art.title_zh ? '<p>' + esc(art.title_zh) + '</p>' : '') + '<div class="st-tool-pills"><span>' + esc(cs.join(' · ') || '已保存') + '</span><span>可反复打开</span></div></div>' +
      '<button type="button" class="st-tool-btn" data-st="' + (k === 'dialogue' ? 'open-practice' : 'open-reader') + '" data-id="' + esc(art.id) + '">' + (k === 'dialogue' ? '进入演练' : '打开阅读') + ' ' + icon('arrow') + '</button></div>' +
      '<div class="st-tool-foot">' + (k === 'dialogue' ? '进入「对话」模块独立开口练习，和 AI 对话是两码事。' : '已按类型归档，之后可从「阅读」书架直接打开。') + '<span>想改哪里，继续在下面说就行。</span></div></div>';
  }
  function shelfHtml() {
    var items = D.library.filter(function (a) { return D.filter === 'all' || a.kind === D.filter; });
    var c = D.counts || { all: 0, reading: 0, dialogue: 0 };
    var tabs = [['all', '全部', c.all || 0], ['reading', '阅读稿', c.reading || 0], ['dialogue', '演绎稿', c.dialogue || 0]];
    var cards = '';
    if (!D.libLoaded) cards = '<div class="st-shelf-loading"><span class="spinner"></span>正在整理你的书架…</div>';
    else if (!items.length) cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>' + (c.all ? '这一类还没有成果' : '书架还是空的') + '</b><p>' + (c.all ? '换个分类看看，或回 AI 对话里生成新的阅读稿或演绎稿。' : '回 AI 对话里告诉 AI 你想读什么，生成的文章会安静地收在这里。下次醒来，也能从这里直接打开。') + '</p><button type="button" class="btn btn--gold" data-st="nav" data-view="chat">回 AI 对话里写新文章</button></div>';
    else cards = '<div class="st-books">' + items.map(artCardHtml).join('') + '</div>';
    return '<div class="st-shelf"><div class="st-shelf-head"><div><div class="st-eyebrow">YOUR LIBRARY · 生成过的都在这里</div><h1>阅读与演练书架</h1><p>每一份阅读稿、每一段情景演绎都会自动保存。随时回来重读、重练，不必重新生成。</p></div><button type="button" class="btn btn--sm st-outline-btn" data-st="nav" data-view="chat">' + icon('back') + '回 AI 对话</button></div>' +
      '<div class="st-shelf-bar"><div class="st-filter-tabs" role="tablist" aria-label="成果类型">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (D.filter === t[0]) + '" class="st-filter' + (D.filter === t[0] ? ' is-on' : '') + '" data-st="filter" data-kind="' + t[0] + '">' + t[1] + ' <span>' + t[2] + '</span></button>'; }).join('') + '</div><span class="st-shelf-count">' + (items.length ? '当前语种 · 共 ' + items.length + ' 份' : '') + '</span></div>' +
      cards + '<div class="st-shelf-foot"><span>只保存在本机 · 删除对话或移除书架不会丢掉另一类内容</span><span>' + esc(langTitle()) + ' · 按最近更新排序</span></div></div>';
  }
  /* ---------- reader ---------- */
  function readingSentences(page) {
    var paras = page && page.data && page.data.paragraphs;
    if (!Array.isArray(paras)) return [];
    var out = [];
    paras.forEach(function (p) {
      var list = Array.isArray(p) ? p : Array.isArray(p && p.sentences) ? p.sentences : [];
      list.forEach(function (s) { if (s && s.text) out.push(s); });
    });
    return out;
  }
  function explainKind(k) {
    k = String(k || '').toLowerCase();
    return /^(grammar|word_form|pattern|vocab|sentence|structure)$/.test(k) ? (k === 'structure' ? 'sentence' : k) : 'grammar';
  }
  /* Turn validated AI spans into nested semantic <mark> ranges.  Overlapping
     points (for example verb form "went" inside "went to a small park") keep
     both marks, so hovering either note still lights its complete phrase. */
  function markedSentence(text, points, field) {
    if (!points || !points.length) return esc(text);
    var marks = [];
    var bounds = { 0: 1 };
    bounds[text.length] = 1;
    points.forEach(function (p, pi) {
      var list = Array.isArray(p && p[field]) ? p[field] : [];
      var kind = explainKind(p && p.kind);
      list.forEach(function (sp) {
        var st = Math.max(0, Number(sp && sp.start)), en = Math.min(text.length, Number(sp && sp.end));
        if (!(en > st)) return;
        marks.push({ st: st, en: en, pi: pi, len: en - st, kind: kind });
        bounds[st] = 1; bounds[en] = 1;
      });
    });
    if (!marks.length) return esc(text);
    var cuts = Object.keys(bounds).map(Number).filter(function (n) { return n >= 0 && n <= text.length; }).sort(function (a, b) { return a - b; });
    var segs = [];
    for (var k = 0; k < cuts.length - 1; k++) {
      var a = cuts[k], b = cuts[k + 1]; if (b <= a) continue;
      var covers = {}, list = [];
      marks.forEach(function (m) {
        if (m.st <= a && m.en >= b) {
          var old = covers[m.pi];
          if (!old || m.len > old.len) covers[m.pi] = m;
        }
      });
      for (var key in covers) if (Object.prototype.hasOwnProperty.call(covers, key)) list.push(covers[key]);
      list.sort(function (x, y) { return (y.len - x.len) || (x.pi - y.pi); });
      var sig = list.map(function (m) { return m.pi; }).join(',');
      if (segs.length && segs[segs.length - 1].sig === sig) segs[segs.length - 1].text += text.slice(a, b);
      else segs.push({ sig: sig, text: text.slice(a, b), covers: list });
    }
    var html = '';
    segs.forEach(function (seg) {
      var inner = esc(seg.text);
      for (var n = seg.covers.length - 1; n >= 0; n--) {
        var m = seg.covers[n];
        inner = '<mark class="st-hm k-' + m.kind + '" data-exp="' + m.pi + '">' + inner + '</mark>';
      }
      html += inner;
    });
    return html;
  }
  /* ---------- 本句精讲 / 正文随文查词 ----------
   * The clicked word keeps one persistent selection until it is clicked again,
   * the popover is closed, or an outside area is clicked.  A request token
   * makes sure async lookups only ever apply to the latest click and cannot
   * reopen a closed popover.  The popover lives outside #content so explain
   * panel re-renders do not destroy it. */
  var WFORM_LABELS = { past: '过去式', pastParticiple: '过去分词', presentParticiple: '现在分词', thirdPerson: '第三人称单数', plural: '复数', comparative: '比较级', superlative: '最高级', genitive: '第二格', dative: '第三格', accusative: '第四格' };
  var wordLookupCache = {};
  var wordPopOpen = false;
  var wordPopSeq = 0;
  var wordPopSel = null;
  var wordPopPopKey = '';
  var wordPopScrollGuardUntil = 0;
  var pendingWordPop = null;
  var lexIndex = null, lexLoading = null, lexError = '';
  var LEX_SPECS = {
    de: { scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/de-content.js', 'languages/de.js'], ready: '' },
    es: { scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/es-content.js', 'languages/es.js'], ready: 'DSEsReady' },
    fr: { scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/fr-content.js', 'languages/fr-r4-content.js', 'languages/fr.js'], ready: 'DSFrReady' },
    ja: { scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/ja-content.js', 'languages/ja.js'], ready: 'DSJaReady' },
    ko: { scripts: ['core/deepspace-core.js', 'core/learning-engines.js', 'runtime.js', 'languages/ko-content.js', 'languages/ko.js'], ready: 'DSKoReady' }
  };
  function loadLexScript(path) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = /^https?:/.test(path) || path.charAt(0) === '/' ? path : '/static/framework/' + path + (path.indexOf('?') >= 0 ? '' : '?v=20261222-r79');
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('无法加载点词资源')); };
      document.head.appendChild(s);
    });
  }
  function ensureReadingLexicon() {
    if (code === 'en' || !lexIndexSpec()) return Promise.resolve(null);
    if (lexIndex) return Promise.resolve(lexIndex);
    if (lexLoading) return lexLoading;
    lexLoading = (async function () {
      var spec = LEX_SPECS[code];
      for (var i = 0; i < spec.scripts.length; i++) await loadLexScript(spec.scripts[i]);
      if (spec.ready && window[spec.ready]) await window[spec.ready];
      if (code === 'de' && !window.DSDeAdapter) throw new Error('德语词库尚未就绪');
      var adapter = window.DSFramework && window.DSFramework.languages && window.DSFramework.languages.get(code);
      if (!adapter || !adapter.content) throw new Error('当前语种词库尚未就绪');
      var extras = { code: code };
      if (code === 'ja') {
        await loadLexScript('/static/framework/languages/ja-lookup-engine.js?v=20261219-r1');
        await loadLexScript('/static/framework/languages/ja-lookup.js');
        var b64 = String(window.__DS_JA_LOOKUP_B64__ || '');
        if (!window.DSJaLookupEngine || !b64) throw new Error('日语离线词典尚未就绪');
        extras.ja = { engine: window.DSJaLookupEngine, data: await window.DSFramework.runtime.decodeGzipJson(b64) };
      }
      lexIndex = window.DSAIReadingLexicon.buildIndex(adapter, extras);
      if (D.view === 'reader') renderContent();
      return lexIndex;
    })().catch(function (err) {
      lexError = String(err && err.message || err || '');
      lexLoading = null;
      return null;
    });
    return lexLoading;
  }
  function lexIndexSpec() { return !!(LEX_SPECS[code] && window.DSAIReadingLexicon); }
  function normWordValue(s) {
    return String(s == null ? '' : s).normalize('NFC')
      .replace(/[\u2018\u2019\u02bc\uff07`\u00b4]/g, "'")
      .trim().toLowerCase();
  }
  function tokenizeSentenceText(text, sentIdx, scope, baseOffset) {
    var s = String(text || ''), out = '', last = 0, m;
    if (code !== 'en') {
      if (!lexIndex) return esc(s);
      var lexTokens = window.DSAIReadingLexicon.tokenize(lexIndex, s);
      lexTokens.forEach(function (tok) {
        if (tok.plain) { out += esc(tok.text); return; }
        var st = baseOffset + tok.start, en = baseOffset + tok.end;
        out += '<span class="st-wtok" data-st="st-lookup" data-w="' + esc(tok.raw) + '" data-sent="' + sentIdx + '" data-s="' + st + '" data-e="' + en + '" data-scope="' + scope + '">' + esc(tok.text) + '</span>';
      });
      return out;
    }
    var re = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+(?:['’\-][A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+)*/g;
    while ((m = re.exec(s))) {
      if (m.index > last) out += esc(s.slice(last, m.index));
      var st = baseOffset + m.index, en = st + m[0].length;
      out += '<span class="st-wtok" data-st="st-lookup" data-w="' + esc(m[0]) + '" data-sent="' + sentIdx + '" data-s="' + st + '" data-e="' + en + '" data-scope="' + scope + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    if (last < s.length) out += esc(s.slice(last));
    return out;
  }
  function sentenceTokenHtml(text, points, field, sentIdx, scope) {
    if (!points || !points.length) return tokenizeSentenceText(text, sentIdx, scope, 0);
    var marks = [], bounds = { 0: 1 };
    bounds[text.length] = 1;
    points.forEach(function (p, pi) {
      var list = Array.isArray(p && p[field]) ? p[field] : [];
      var kind = explainKind(p && p.kind);
      list.forEach(function (sp) {
        var st = Math.max(0, Number(sp && sp.start)), en = Math.min(text.length, Number(sp && sp.end));
        if (!(en > st)) return;
        marks.push({ st: st, en: en, pi: pi, len: en - st, kind: kind });
        bounds[st] = 1; bounds[en] = 1;
      });
    });
    if (!marks.length) return tokenizeSentenceText(text, sentIdx, scope, 0);
    var cuts = Object.keys(bounds).map(Number).filter(function (n) { return n >= 0 && n <= text.length; }).sort(function (a, b) { return a - b; });
    var segs = [];
    for (var k = 0; k < cuts.length - 1; k++) {
      var a = cuts[k], b = cuts[k + 1]; if (b <= a) continue;
      var covers = {}, list = [];
      marks.forEach(function (m) { if (m.st <= a && m.en >= b) { var old = covers[m.pi]; if (!old || m.len > old.len) covers[m.pi] = m; } });
      for (var key in covers) if (Object.prototype.hasOwnProperty.call(covers, key)) list.push(covers[key]);
      list.sort(function (x, y) { return (y.len - x.len) || (x.pi - y.pi); });
      var sig = list.map(function (m) { return m.pi; }).join(',');
      if (segs.length && segs[segs.length - 1].sig === sig) segs[segs.length - 1].text += text.slice(a, b);
      else segs.push({ sig: sig, text: text.slice(a, b), covers: list, start: a });
    }
    var html = '';
    segs.forEach(function (seg) {
      var inner = tokenizeSentenceText(seg.text, sentIdx, scope, seg.start);
      for (var n = seg.covers.length - 1; n >= 0; n--) {
        var m = seg.covers[n];
        inner = '<mark class="st-hm k-' + m.kind + '" data-exp="' + m.pi + '">' + inner + '</mark>';
      }
      html += inner;
    });
    return html;
  }
  function wfEntries(forms) {
    if (!forms || typeof forms !== 'object') return [];
    var out = [], seen = {};
    var order = ['past', 'pastParticiple', 'presentParticiple', 'thirdPerson', 'plural', 'comparative', 'superlative', 'genitive', 'dative', 'accusative'];
    order.forEach(function (k) { if (forms[k]) { out.push([WFORM_LABELS[k] || k, String(forms[k])]); seen[k] = 1; } });
    Object.keys(forms).forEach(function (k) {
      if (k === 'base' || seen[k] || !forms[k]) return;
      out.push([WFORM_LABELS[k] || k, String(forms[k])]);
    });
    return out;
  }
  function wfHits(forms, clicked) {
    var key = normWordValue(clicked);
    if (!key || !forms || typeof forms !== 'object') return [];
    if (forms.base && normWordValue(forms.base) === key) return [];
    return wfEntries(forms).filter(function (x) { return normWordValue(x[1]) === key; }).map(function (x) { return x[0]; });
  }
  function wordPopHTML(d, clicked) {
    var w = d.word || clicked || '';
    var clickedKey = normWordValue(clicked || d.clicked || ''), baseKey = normWordValue(w);
    var sameAsBase = !clickedKey || clickedKey === baseKey;
    var h = '<button type="button" class="st-wpop__x" data-st="wordpop-close" aria-label="关闭单词释义">✕</button>' +
      '<div class="st-wpop__w">' + esc(w) + '</div>' +
      (!sameAsBase ? '<div class="st-wpop__from">' + esc(clicked) + ' → 原形 ' + esc(w) + '</div>' : '');
    var phones = '';
    if (d.reading) phones += '<span><b>读音</b>' + esc(d.reading) + '</span>';
    else {
      if (d.uk) phones += '<span><b>英</b>' + esc(d.uk) + '</span>';
      if (d.us && d.us !== d.uk) phones += '<span><b>美</b>' + esc(d.us) + '</span>';
    }
    if (phones) h += '<div class="st-wpop__phon">' + phones + '</div>';
    var means = Array.isArray(d.means) ? d.means : [];
    h += '<div class="st-wsec"><div class="st-wsec__t">释义</div>';
    if (means.length) means.slice(0, 6).forEach(function (m) {
      h += '<div class="st-wpop__mean"><span class="st-wpop__pos">' + esc(m && m[0] || '') + '</span><span>' + esc(m && m[1] || '') + '</span></div>';
    });
    else h += '<div class="st-wpop__empty">' + (code === 'en' ? '未找到该词的词库释义；可尝试点击原形。' : '词库暂未收录这个词，可以结合上下文阅读。') + '</div>';
    h += '</div>';
    var entries = wfEntries(d.forms);
    if (entries.length) {
      var hits = wfHits(d.forms, sameAsBase ? '' : clicked);
      var src = d.formsSource || 'ECDICT exchange';
      h += '<div class="st-wsec" data-forms-block><div class="st-wsec__t">词形变化</div><div class="st-wforms__list">';
      entries.forEach(function (x) {
        var hit = hits.indexOf(x[0]) >= 0;
        h += '<span class="st-wf' + (hit ? ' is-hit' : '') + '"' + (hit ? ' data-form-hit="1"' : '') + '><i>' + esc(x[0]) + '</i><b>' + esc(x[1]) + '</b></span>';
      });
      h += '</div><div class="st-wforms__src" data-forms-source="' + esc(src) + '">来源：' + esc(src) + ' 自动抽取，未逐条人工核验</div></div>';
    }
    var ex = Array.isArray(d.ex) ? d.ex : [];
    if (ex.length) {
      h += '<div class="st-wsec"><div class="st-wsec__t">例句</div>';
      ex.slice(0, 3).forEach(function (e) {
        var en = Array.isArray(e) ? e[0] : e, zh = Array.isArray(e) ? (e[1] || '') : '';
        h += '<div class="st-wpop__ex"><div class="st-wpop__en">' + esc(en || '') + '</div>' + (zh ? '<div class="st-wpop__zh">' + esc(zh) + '</div>' : '') + '</div>';
      });
      h += '</div>';
    }
    var ph = Array.isArray(d.ph) ? d.ph : [];
    if (ph.length) {
      h += '<div class="st-wsec"><div class="st-wsec__t">短语</div>';
      ph.slice(0, 3).forEach(function (x) {
        var en = Array.isArray(x) ? x[0] : x, zh = Array.isArray(x) ? (x[1] || '') : '';
        h += '<div class="st-wpop__ex"><div class="st-wpop__en">' + esc(en || '') + '</div>' + (zh ? '<div class="st-wpop__zh">' + esc(zh) + '</div>' : '') + '</div>';
      });
      h += '</div>';
    }
    var syn = Array.isArray(d.syn) ? d.syn : [];
    if (syn.length) {
      h += '<div class="st-wsec"><div class="st-wsec__t">近义词</div>';
      syn.slice(0, 2).forEach(function (x) {
        if (Array.isArray(x)) h += '<div class="st-wpop__syn"><b>' + esc(x[0] || '') + '</b> ' + esc(x[1] || '') + (x[2] ? '<br><span>' + esc(x[2]) + '</span>' : '') + '</div>';
        else h += '<div class="st-wpop__syn">' + esc(String(x || '')) + '</div>';
      });
      h += '</div>';
    }
    if (d.note) h += '<div class="st-wpop__note">' + esc(d.note) + '</div>';
    return h;
  }
  function isInWordPop(target) { return !!(target && target.closest && target.closest('#stWordPop')); }
  function clearWordSelection() {
    var els = document.querySelectorAll('.st-wtok--sel');
    for (var i = 0; i < els.length; i++) { els[i].classList.remove('st-wtok--sel'); els[i].removeAttribute('aria-current'); }
  }
  function findWordSelectionEl() {
    if (!wordPopSel) return null;
    if (wordPopSel.scope === 'pop') {
      var pop = $('#stWordPop'); if (!pop) return null;
      var toks = pop.querySelectorAll('.st-wtok[data-w]');
      for (var i = 0; i < toks.length; i++) if (normWordValue(toks[i].getAttribute('data-w')) === wordPopSel.key) return toks[i];
      return null;
    }
    return document.querySelector('.st-wtok[data-scope="' + wordPopSel.scope + '"][data-sent="' + wordPopSel.sent + '"][data-s="' + wordPopSel.s + '"][data-e="' + wordPopSel.e + '"]');
  }
  function markWordSelection() {
    clearWordSelection();
    if (!wordPopSel) return;
    var el = findWordSelectionEl();
    if (el) { el.classList.add('st-wtok--sel'); el.setAttribute('aria-current', 'true'); }
  }
  function ensureWordPop() {
    var el = $('#stWordPop');
    if (!el) {
      el = document.createElement('div');
      el.id = 'stWordPop'; el.className = 'st-wpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '单词释义');
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }
  function closeWordPop() {
    wordPopSeq++;
    wordPopOpen = false; wordPopSel = null; wordPopPopKey = '';
    clearWordSelection();
    var el = $('#stWordPop');
    if (el) { el.hidden = true; el.innerHTML = ''; el.style.left = ''; el.style.top = ''; }
  }
  function placeWordPop(el, anchor) {
    if (!el || !anchor || !anchor.getBoundingClientRect) return;
    var r = anchor.getBoundingClientRect();
    var vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
    var vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
    el.style.visibility = 'hidden';
    el.style.left = '0px'; el.style.top = '0px';
    var pw = el.offsetWidth, ph = el.offsetHeight;
    var left = Math.max(10, Math.min(vw - pw - 10, r.left + r.width / 2 - pw / 2));
    var top = r.bottom + 8;
    if (top + ph > vh - 10) top = Math.max(10, r.top - ph - 8);
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.style.visibility = '';
  }
  function fetchWordLookup(raw) {
    var key = normWordValue(raw);
    if (!key) return Promise.resolve(null);
    if (wordLookupCache[key]) return Promise.resolve(wordLookupCache[key]);
    return fetch('/api/word-module/lookup?word=' + encodeURIComponent(raw), { headers: { 'Accept': 'application/json' } }).then(function (r) {
      if (!r.ok) return null; return r.json();
    }).then(function (d) {
      if (d && typeof d === 'object') { wordLookupCache[key] = d; return d; }
      return null;
    }).catch(function () { return null; });
  }
  function openWordPop(raw, anchor) {
    var word = code === 'en' ? String(raw || '').replace(/^[^A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+|[^A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+$/g, '') : String(raw || '').trim();
    if (!word || !anchor) return;
    var el = ensureWordPop(); if (!el) return;
    var fromPop = isInWordPop(anchor);
    if (wordPopOpen && !fromPop && wordPopSel && wordPopSel.scope !== 'pop') {
      var ancScope = anchor.getAttribute('data-scope') || 'main';
      if (wordPopSel.scope === ancScope && String(wordPopSel.sent) === String(anchor.getAttribute('data-sent')) && String(wordPopSel.s) === String(anchor.getAttribute('data-s')) && String(wordPopSel.e) === String(anchor.getAttribute('data-e'))) {
        closeWordPop(); return;
      }
    }
    var posAnchor = anchor;
    if (fromPop) {
      var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
      if (r) posAnchor = { getBoundingClientRect: function () { return r; } };
      wordPopPopKey = normWordValue(word);
      wordPopSel = { scope: 'pop', key: wordPopPopKey };
    } else {
      wordPopPopKey = '';
      wordPopSel = { scope: anchor.getAttribute('data-scope') || 'main', sent: anchor.getAttribute('data-sent') || '', s: anchor.getAttribute('data-s') || '', e: anchor.getAttribute('data-e') || '' };
    }
    var seq = ++wordPopSeq;
    markWordSelection();
    wordPopOpen = true;
    wordPopScrollGuardUntil = Date.now() + 140;
    el.innerHTML = '<div class="st-wpop__loading"><span class="spinner"></span>查询中…</div>';
    el.hidden = false;
    placeWordPop(el, posAnchor);
    var key = normWordValue(word);
    var show = function (data) {
      if (seq !== wordPopSeq || !wordPopOpen) return;
      var d = data || { word: word, means: [], ex: [], ph: [], syn: [], forms: {} };
      el.innerHTML = wordPopHTML(d, word);
      el.hidden = false;
      if (wordPopSel && wordPopSel.scope === 'pop') markWordSelection();
      var curSel = (!fromPop && wordPopSel && wordPopSel.scope !== 'pop') ? findWordSelectionEl() : null;
      placeWordPop(el, curSel || posAnchor);
      wordPopScrollGuardUntil = Date.now() + 140;
    };
    if (code !== 'en') {
      if (!lexIndex) { show(null); return; }
      var local = window.DSAIReadingLexicon.card(lexIndex, word);
      wordLookupCache[key] = local;
      show(local);
      return;
    }
    if (wordLookupCache[key]) { show(wordLookupCache[key]); return; }
    fetchWordLookup(word).then(show);
  }
  function readerHtml() {
    var a = D.artifact;
    if (D.artifactLoading || !a) return '<div class="st-reader-loading"><div class="st-reader-topbar"><button type="button" class="st-toplink" data-st="nav" data-view="shelf">' + icon('back') + '返回书架</button></div><div class="st-reader-loadingbox">' + (D.artifactError ? '<b>文章打不开</b><p>' + esc(D.artifactError) + '</p><button type="button" class="btn" data-st="open-reader" data-id="' + esc(D.artifactId) + '">重试</button>' : '<span class="spinner"></span><p>正在打开文章…</p>') + '</div></div>';
    if (a.kind !== 'reading') return '<div class="st-reader-loading"><p>这份成果不是阅读稿。</p></div>';
    var d = a.data || {}, sents = readingSentences(a), mode = D.mode;
    var exPts = (D.selectedSent >= 0 && D.explain && D.explainFor === D.selectedSent && Array.isArray(D.explain.points)) ? D.explain.points : null;
    var body = '', left = '', right = '', idx = 0; var paras = Array.isArray(d.paragraphs) ? d.paragraphs : [];
    paras.forEach(function (p, pi) {
      var list = Array.isArray(p) ? p : Array.isArray(p && p.sentences) ? p.sentences : [];
      if (!list.length) return; var l = '', r = '';
      list.forEach(function (s) {
        if (!s || !s.text) return;
        var i = idx++;
        var cls = 'rsent' + (D.selectedSent === i ? ' is-selected' : '') + (D.speech === 'playing' && D.speakingIndex === i ? ' is-speaking' : '');
        var pts = i === D.selectedSent ? exPts : null;
        var lText = sentenceTokenHtml(s.text, pts, 'spans', i, 'main');
        var rText = pts && s.zh ? markedSentence(s.zh, pts, 'zh_spans') : esc(s.zh || '（本句暂无译文）');
        l += '<span class="' + cls + '" data-rsent="' + i + '" tabindex="0">' + lText + '</span> ';
        r += '<span class="' + cls + ' rsent-zh" data-rsent="' + i + '" tabindex="0">' + rText + '</span> ';
      });
      if (l) { left += '<p class="rpara">' + l.trim() + '</p>'; right += '<p class="rpara rpara-zh">' + r.trim() + '</p>'; }
    });
    if (!left) left = '<p class="rpara st-muted">（这篇长文没有可显示的原文）</p>';
    var cs = artCounts(a);
    var hasEx = D.selectedSent >= 0 && !!sents[D.selectedSent];
    var paused = D.speech === 'paused';
    return '<div class="st-reader-scroll" data-reader-scroll="1"><div class="st-reader-topbar"><button type="button" class="st-toplink" data-st="nav" data-view="shelf">' + icon('back') + '返回书架</button><span class="st-topbar-sep"></span><span class="st-topbar-title">' + icon('read') + '阅读 <small>双语对照</small></span><span class="st-topbar-spacer"></span>' +
      '<div class="st-mode-switch" role="group" aria-label="语言显示"><button type="button" data-st="reader-mode" data-mode="bi" class="' + (mode === 'bi' ? 'is-on' : '') + '" aria-pressed="' + (mode === 'bi') + '">双语对照</button><button type="button" data-st="reader-mode" data-mode="orig" class="' + (mode === 'orig' ? 'is-on' : '') + '" aria-pressed="' + (mode === 'orig') + '">仅外语</button></div>' +
      '<button type="button" class="st-tts-btn' + (D.speech === 'playing' && D.speakingScope === 'all' ? ' is-on' : '') + '" data-st="reader-speak">' + icon('speaker') + '朗读全文</button><button type="button" class="st-tts-btn' + (paused ? ' is-on' : '') + '" data-st="reader-pause" ' + (D.speech === 'playing' || paused ? '' : 'disabled') + '>' + (paused ? '继续' : '暂停') + '</button><button type="button" class="st-tts-btn" data-st="reader-stop" ' + (D.speech === 'idle' ? 'disabled' : '') + '>停止</button>' + (a.source === 'legacy' ? '' : '<button type="button" class="st-askmodify" data-st="ask-modify">' + icon('chat') + ' 回到对话修改</button>') + '</div>' +
      '<div class="st-reader-body' + (hasEx ? ' has-explain' : '') + '">' +
      '<article class="st-paper' + (D.activeExp >= 0 ? ' has-active-point' : '') + '"><div class="st-paper-kicker">— &nbsp;ESSAY · READING&nbsp;&nbsp; 一篇普通的双语文章，就这样安静地读。</div>' +
      '<div class="st-paper-cols' + (mode === 'orig' ? ' only-orig' : '') + '"><div class="st-col st-col-orig"><header><h1>' + esc(a.title || 'Reading') + '</h1><div class="st-byline">' + esc(a.course_name || (course() || {}).name || '') + ' · ' + esc(a.level || '') + ' · ' + esc(cs.filter(function (x) { return /分钟/.test(x); })[0] || '') + '</div></header><div class="st-prose">' + left + '</div></div>' +
      '<div class="st-col st-col-zh"><header><h2>' + esc(a.title_zh || '中文译文') + '</h2><div class="st-byline">深空译文 · 中文对照' + (a.version ? ' · 第 ' + esc(a.version) + ' 版' : '') + '</div></header><div class="st-prose st-prose-zh">' + right + '</div></div></div>' +
      '</article>' +
      (hasEx ? '<aside class="st-explain-panel" role="region" aria-label="本句精讲">' + sentDetail(sents[D.selectedSent]) + '</aside>' : '') +
      '</div>' +
      '<div class="st-reader-foot"><span class="st-legend"><i class="st-hlkey k-hover"></i>悬停·暖黄</span><span class="st-legend"><i class="st-hlkey k-selected"></i>点选·靛蓝</span><span class="st-legend"><i class="st-hlkey k-speaking"></i>朗读·橙红</span><span>解析里的词与语法按类别着色：移到知识点上，原文和译文同步高亮</span></div></div>';
  }
  function exKindLabel(k) {
    var map = { grammar: '语法', vocab: '词汇', vocabulary: '词汇', word: '词汇', word_form: '词形', phrase: '短语', collocation: '搭配', pattern: '句型', sentence: '句子结构', structure: '结构', tense: '时态', particle: '助词', pronunciation: '发音', usage: '用法' };
    return map[String(k || '').toLowerCase()] || '知识点';
  }
  function sentBasicHtml(s) {
    var items = [];
    if (Array.isArray(s.vocab)) s.vocab.forEach(function (v) {
      if (typeof v === 'string') items.push(esc(v));
      else if (v && (v.word || v.text)) items.push('<b>' + esc(v.word || v.text) + '</b>' + (v.meaning || v.zh ? ' ' + esc(v.meaning || v.zh) : ''));
    });
    if (s.grammar) {
      if (typeof s.grammar === 'string') items.push(esc(s.grammar));
      else { try { var g = JSON.stringify(s.grammar); if (g && g !== '{}' && g !== '[]') items.push(esc(g)); } catch (_) {} }
    }
    if (!items.length) return '';
    return '<div class="st-ex-basic"><b>稿件自带笔记</b><ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>';
  }
  function sentDetail(s) {
    var idx = D.selectedSent, ex = D.explainFor === idx ? D.explain : null;
    var pts = ex && Array.isArray(ex.points) ? ex.points : [];
    var activeSpeech = (D.speech === 'playing' || D.speech === 'paused') && D.speakingAnchor === idx;
    var isSentenceOn = activeSpeech && D.speakingScope === 'sentence';
    var isFromOn = activeSpeech && D.speakingScope === 'from';
    var h = '<div class="st-ex-head"><div class="st-ex-title"><span class="st-ex-kicker">本句精讲</span><span class="st-ex-ai">AI 解析</span><span class="st-ex-no">第 ' + (idx + 1) + ' 句</span></div><div class="st-ex-head-actions">' +
      (ex && !D.explainBusy ? '<button type="button" class="st-ex-mini" data-st="explain-retry">重新解析</button>' : '') +
      '<button type="button" class="st-ex-close" data-st="clear-sent" aria-label="收起解析" title="收起解析">×</button></div></div>' +
      '<div class="st-ex-tools"><button type="button" class="st-ex-play' + (isSentenceOn && D.speech === 'playing' ? ' is-on' : '') + (isSentenceOn && D.speech === 'paused' ? ' is-paused' : '') + '" data-st="reader-speak-sentence" aria-pressed="' + isSentenceOn + '">' + icon('speaker') + '<span>阅读此句</span></button>' +
      '<button type="button" class="st-ex-play st-ex-play-from' + (isFromOn && D.speech === 'playing' ? ' is-on' : '') + (isFromOn && D.speech === 'paused' ? ' is-paused' : '') + '" data-st="reader-speak-from" aria-pressed="' + isFromOn + '">' + icon('speaker') + '<span>从这句开始向下阅读</span></button></div>' +
      '<div class="st-ex-selected">' + sentenceTokenHtml(s.text, pts, 'spans', idx, 'panel') + '</div>' +
      '<div class="st-ex-body">';
    if (D.explainBusy && D.explainFor === idx) {
      h += '<div class="st-ex-loading"><span class="spinner"></span><div><b>正在拆解这句话</b><small>找出语法变形、词形变化与固定搭配…</small></div></div>';
    } else if (D.explainErr && D.explainFor === idx) {
      h += '<div class="st-ex-error"><div><b>这次解析没有成功</b><p>' + esc(D.explainErr) + '</p></div><button type="button" class="st-ex-retry" data-st="explain-retry">重试</button></div>' + sentBasicHtml(s);
    } else if (ex) {
      var tr = ex.translation || s.zh || '';
      if (tr) h += '<div class="st-ex-lead"><span class="st-ex-label">句意</span><p>' + esc(tr) + '</p></div>';
      if (ex.structure) h += '<div class="st-ex-structure"><span class="st-ex-label">结构</span><code>' + esc(ex.structure) + '</code></div>';
      if (ex.summary) h += '<div class="st-ex-why"><span class="st-ex-why-tag">为什么这样说</span><p>' + esc(ex.summary) + '</p></div>';
      if (!pts.length) h += '<div class="st-muted">这句话没有需要进一步展开的知识点。</div>';
      else h += '<div class="st-ex-points-head"><span>语法与词形</span><small>移到知识点上，原文和译文同步高亮</small></div>';
      pts.forEach(function (p, pi) {
        if (!p || typeof p !== 'object') return;
        var kind = explainKind(p.kind);
        h += '<div class="st-ex-point k-' + kind + '" data-exp="' + pi + '" tabindex="0" role="button" aria-label="' + esc(p.title || '知识点') + '">' +
          '<div class="st-ex-point-top"><span class="st-ex-dot"></span><b>' + esc(p.title || '知识点') + '</b><em>' + esc(exKindLabel(p.kind)) + '</em></div>' +
          (p.detail ? '<p>' + esc(p.detail) + '</p>' : '') +
          (p.example ? '<div class="st-ex-example"><span>例句</span>' + esc(p.example) + '</div>' : '') + '</div>';
      });
    } else {
      h += sentBasicHtml(s);
    }
    return h + '</div>';
  }
  function explainKey(s, a) { return [code, courseId(), a && a.id || '', a && a.level || '', s && s.text || ''].join('|'); }
  function explainContext(a, s) {
    var bits = [];
    try { if (typeof window.DSAI_PERSONAL_CONTEXT === 'string' && window.DSAI_PERSONAL_CONTEXT.trim()) bits.push(window.DSAI_PERSONAL_CONTEXT.trim()); } catch (_) {}
    bits.push('正在阅读《' + (a.title || '') + '》并请求逐句讲解。当前课程：' + ((course() || {}).name || '') + '。只讲解所选这一句，不扩写全文。');
    return bits.join('\n').slice(0, 6000);
  }
  function loadExplain(i, force) {
    var a = D.artifact; if (!a) return;
    var sents = readingSentences(a), s = sents[i]; if (!s) return;
    var key = explainKey(s, a);
    D.activeExp = -1;
    if (!force && D.explainCache[key]) {
      D.explainSeq++; D.explain = D.explainCache[key]; D.explainFor = i; D.explainBusy = false; D.explainErr = '';
      renderContent(); return;
    }
    var seq = ++D.explainSeq;
    D.explainFor = i; D.explain = null; D.explainErr = ''; D.explainBusy = true;
    renderContent();
    var c = course() || {};
    var level = a.level && /^[ABC]\d/.test(a.level) ? a.level : (c.aiLevel || 'B1');
    var body = { lang: code, course_id: courseId(), sentence: s.text, level: level, zh: s.zh || '', context: explainContext(a, s) };
    oldApi('/reading/explain', { method: 'POST', body: body }).then(function (r) {
      if (seq !== D.explainSeq) return;
      D.explain = (r && typeof r === 'object') ? r : { summary: '', points: [] };
      D.explainBusy = false; D.explainErr = '';
      D.explainCache[key] = D.explain;
      var keys = Object.keys(D.explainCache); if (keys.length > 30) delete D.explainCache[keys[0]];
      if (D.view === 'reader' && D.selectedSent === i) renderContent();
    }).catch(function (e) {
      if (seq !== D.explainSeq) return;
      D.explainBusy = false; D.explainErr = extractErr(e);
      if (D.view === 'reader' && D.selectedSent === i) renderContent();
    });
  }
  function clearHighlights() { var els = document.querySelectorAll('.rsent.is-hover'); for (var i = 0; i < els.length; i++) els[i].classList.remove('is-hover'); }
  function highlightSentence(i) {
    clearHighlights(); if (i < 0) return;
    var els = document.querySelectorAll('.rsent[data-rsent="' + i + '"]'); for (var k = 0; k < els.length; k++) els[k].classList.add('is-hover');
  }
  function setActiveExp(i) {
    D.activeExp = Number.isFinite(Number(i)) ? Number(i) : -1;
    var st = $('.studio'); if (!st) return;
    var paper = st.querySelector('.st-paper'); if (paper) paper.classList.toggle('has-active-point', D.activeExp >= 0);
    var els = st.querySelectorAll('[data-exp]');
    for (var k = 0; k < els.length; k++) {
      var on = D.activeExp >= 0 && Number(els[k].getAttribute('data-exp')) === D.activeExp;
      els[k].classList.toggle('is-active', on);
    }
  }
  async function openReader(id) {
    captureReaderScroll();
    D.view = 'reader'; D.artifactId = id; D.artifact = null; D.artifactError = ''; D.artifactLoading = true; D.readerScroll = 0; closeExplain(); stopReading();
    renderSide(); renderTop(); renderContent();
    try { D.artifact = await api('/artifacts/' + encodeURIComponent(id)); if (D.artifact.kind === 'dialogue') { openPractice(id); return; } D.readerScroll = loadReaderPos(D.artifact); }
    catch (e) { D.artifactError = extractErr(e); }
    D.artifactLoading = false; renderTop(); renderContent();
  }
  function readerParts() {
    var sents = readingSentences(D.artifact);
    return sents.map(function (s, i) { return { text: s.text, sent: i, lang: code, role: 'narrator' }; });
  }
  function stopReading() {
    D.speech = 'idle'; D.speakingIndex = -1; D.speakingScope = ''; D.speakingAnchor = -1;
    try { if (window.DSVoice) DSVoice.stop(); } catch (_) {}
  }
  function followSpeaking(index) {
    if (D.view !== 'reader') return;
    var r = $('.st-reader-scroll'); if (!r) return;
    var el = r.querySelector('.rsent[data-rsent="' + index + '"]'); if (!el) return;
    var rr = r.getBoundingClientRect(), er = el.getBoundingClientRect();
    var docked = r.querySelector('.st-explain-panel');
    var narrowNote = window.innerWidth <= 1180 && docked;
    if (er.top < rr.top + 76 || er.bottom > rr.bottom - (narrowNote ? 210 : 36)) {
      var top = er.top - rr.top + r.scrollTop;
      var target = Math.max(0, top - rr.height * 0.32);
      try { r.scrollTo({ top: target, behavior: 'smooth' }); } catch (_) { r.scrollTop = target; }
    }
  }
  function syncReaderVoiceUi() {
    if (D.view !== 'reader') return;
    var r = $('.st-reader-scroll'); if (!r) return;
    var spans = r.querySelectorAll('.rsent');
    for (var i = 0; i < spans.length; i++) spans[i].classList.toggle('is-speaking', D.speech === 'playing' && Number(spans[i].getAttribute('data-rsent')) === D.speakingIndex);
    var bPlay = r.querySelector('[data-st="reader-speak"]'), bPause = r.querySelector('[data-st="reader-pause"]'), bStop = r.querySelector('[data-st="reader-stop"]');
    var paused = D.speech === 'paused', idle = D.speech === 'idle';
    if (bPlay) bPlay.classList.toggle('is-on', D.speech === 'playing' && D.speakingScope === 'all');
    if (bPause) { bPause.disabled = idle; bPause.classList.toggle('is-on', paused); bPause.textContent = paused ? '继续' : '暂停'; }
    if (bStop) bStop.disabled = idle;
    var on = !idle && D.speakingAnchor === D.selectedSent;
    ['sentence', 'from'].forEach(function (scope) {
      var b = r.querySelector('[data-st="' + (scope === 'sentence' ? 'reader-speak-sentence' : 'reader-speak-from') + '"]'); if (!b) return;
      var active = on && D.speakingScope === scope;
      b.classList.toggle('is-on', active && D.speech === 'playing');
      b.classList.toggle('is-paused', active && paused);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  function speakReading(from, to, scope) {
    var parts = readerParts(), n = parts.length; if (!n) return toast('没有可朗读的内容', true);
    from = Math.max(0, Math.min(n - 1, Number(from == null ? 0 : from)));
    to = Math.max(from, Math.min(n - 1, Number(to == null ? n - 1 : to)));
    var slice = parts.slice(from, to + 1); if (!slice.length) return;
    if (!window.DSVoice || !DSVoice.playParts) return toast('本机朗读组件尚未就绪', true);
    D.speech = 'playing'; D.speakingIndex = from; D.speakingScope = scope || 'all'; D.speakingAnchor = scope && scope !== 'all' ? from : -1;
    renderContent();
    try {
      DSVoice.playParts(slice, {
        lang: L.speechTag || code, engine: 'neural',
        onError: function (err) {
          D.speech = 'idle'; D.speakingIndex = -1; D.speakingScope = ''; D.speakingAnchor = -1;
          toast('朗读失败：' + (err && err.message || err || '本机语音暂不可用'), true); renderContent();
        }
      });
    } catch (e) {
      D.speech = 'idle'; D.speakingIndex = -1; D.speakingScope = ''; D.speakingAnchor = -1;
      toast('朗读失败：' + extractErr(e), true); renderContent();
    }
  }
  /* ---------- dialogue lab ---------- */
  async function openPractice(id) {
    captureReaderScroll();
    D.view = 'practice'; D.artifactId = id; D.artifact = null; D.artifactError = ''; D.artifactLoading = true; closeExplain(); D.practice = null; D.practiceError = ''; stopReading();
    renderSide(); renderTop(); renderContent();
    try { D.artifact = await api('/artifacts/' + encodeURIComponent(id)); } catch (e) { D.artifactError = extractErr(e); }
    D.artifactLoading = false; if (D.artifact && D.artifact.kind === 'dialogue') { var ch = (D.artifact.data && D.artifact.data.characters) || []; D.practiceRole = ch.length > 1 ? ch[1].name : ch.length ? ch[0].name : ''; }
    renderTop(); renderContent();
  }
  function practiceHtml() {
    var a = D.artifact;
    if (D.artifactLoading || !a) return '<div class="st-reader-loading"><div class="st-reader-topbar"><button type="button" class="st-toplink" data-st="nav" data-view="shelf">' + icon('back') + '返回书架</button></div><div class="st-reader-loadingbox">' + (D.artifactError ? '<b>演绎稿打不开</b><p>' + esc(D.artifactError) + '</p><button type="button" class="btn" data-st="open-practice" data-id="' + esc(D.artifactId) + '">重试</button>' : '<span class="spinner"></span><p>正在打开演绎稿…</p>') + '</div></div>';
    if (a.kind !== 'dialogue') return '<div class="st-reader-loading"><p>这份成果不是演绎稿。</p></div>';
    var d = a.data || {}, chars = Array.isArray(d.characters) ? d.characters : [], lines = Array.isArray(d.lines) ? d.lines : [];
    var role = D.practiceRole; var colr = function (name) { var i = 0; for (var k = 0; k < chars.length; k++) if (chars[k].name === name) i = k; return 'st-speaker-' + (i % 4); };
    var av = function (name) { return esc(String(name || '?').trim().slice(0, 1).toUpperCase()); };
    var script = lines.map(function (l, i) {
      var mine = l.speaker === role;
      return '<div class="st-elline ' + colr(l.speaker) + (mine ? ' is-mine' : '') + '" data-line="' + i + '"><button type="button" class="st-eline-av" data-st="speak-line" data-i="' + i + '" title="听这一句" aria-label="听这一句">' + av(l.speaker) + '</button><div class="st-eline-body"><div class="st-eline-top"><b>' + esc(l.speaker) + '</b>' + (mine ? '<span>你的台词</span>' : '') + '</div><p>' + esc(l.text) + '</p><small>' + esc(l.zh || '') + '</small></div></div>';
    }).join('');
    var charsHtml = chars.map(function (c) { return '<button type="button" class="st-role' + (c.name === role ? ' is-on' : '') + ' ' + colr(c.name) + '" data-st="pick-role" data-name="' + escAttr(c.name) + '"><span>' + av(c.name) + '</span><b>' + esc(c.name) + '</b></button>'; }).join('');
    var cs = artCounts(a);
    var conv = D.practice && D.practice.artifactId === a.id ? D.practice.conv : null;
    var right = '<aside class="st-practice-rail"><div class="st-pcard"><div class="st-pcard-title">' + icon('talk') + ' 在这里直接开口练</div><p>' + (conv ? '演练进行中。用' + esc(langTitle()) + '说你的台词，AI 会扮演其他角色回应并评价。' : '选好你要扮演的角色，点「开始情景演练」。AI 会扮演其他角色，用' + esc(langTitle()) + '陪你练。') + '</p>' +
      '<div class="st-role-list">' + charsHtml + '</div>' +
      (conv ? '' : '<button type="button" class="btn btn--gold st-practice-go" data-st="practice-start" ' + (D.practiceBusy ? 'disabled' : '') + '>' + (D.practiceBusy ? '<span class="spinner"></span> 正在准备…' : '▶ 开始情景演练') + '</button>') +
      (D.practiceError ? '<div class="st-inline-error">' + esc(D.practiceError) + '</div>' : '') +
      '<button type="button" class="st-link-btn st-speak-all" data-st="practice-read" ' + (D.practiceBusy ? 'disabled' : '') + '>' + icon('speaker') + ' 朗读我的台词</button></div>';
    if (conv) {
      var messages = Array.isArray(conv.messages) ? conv.messages : [];
      right += '<div class="st-pcard st-practice-session"><div class="st-pcard-title">情景演练 · 你扮演 ' + esc(role) + '</div><div class="st-ptalk" id="stPTalk">' + messages.map(function (m) {
        var me = m.role === 'user';
        var ev = me && m.evaluation && typeof m.evaluation === 'object' ? m.evaluation : null;
        var fb = '';
        if (ev && (ev.score != null || ev.feedback || ev.corrected || ev.tip || (ev.issues && ev.issues.length))) {
          var score = Math.max(0, Math.min(100, Number(ev.score) || 0));
          fb += '<div class="st-peval"><div class="st-peval-head"><b>AI 点评</b><span class="st-pscore ' + (score >= 85 ? 'is-great' : score >= 60 ? 'is-ok' : 'is-low') + '">' + (ev.score != null ? score + ' 分' : '已点评') + '</span></div>';
          if (ev.corrected && String(ev.corrected).trim() !== String(m.content || '').trim()) fb += '<div class="st-pcorr"><small>更自然的说法</small>' + esc(ev.corrected) + '</div>';
          if (ev.feedback) fb += '<p>' + esc(ev.feedback) + '</p>';
          if (Array.isArray(ev.issues) && ev.issues.length) fb += '<ul>' + ev.issues.slice(0, 3).map(function (x) { return '<li>' + esc((x && (x.detail || x.fix || x.type)) || x || '') + '</li>'; }).join('') + '</ul>';
          if (ev.tip) fb += '<div class="st-peval-tip"><b>小提示</b> ' + esc(ev.tip) + '</div>';
          fb += '</div>';
        }
        return '<div class="st-pturn ' + (me ? 'st-pme' : 'st-pai') + '"><b>' + esc(me ? '你' : (m.speaker || 'AI ' + (conv.scenario && conv.scenario.ai_role) || '搭挡')) + '</b><div>' + mdText(m.content) + '</div>' + fb + '</div>';
      }).join('') + (D.practiceBusy && D.practiceSending ? '<div class="st-thinking-row"><span class="spinner"></span>AI 正在回应…</div>' : '') + '</div>' +
        '<div class="st-pinput"><textarea id="stPInput" rows="2" placeholder="用' + esc(langTitle()) + '说你的台词…" ' + (D.practiceBusy && D.practiceSending ? 'disabled' : '') + '>' + esc(D.practiceInput) + '</textarea><button type="button" class="btn btn--gold btn--sm" data-st="practice-send" ' + (D.practiceBusy && D.practiceSending ? 'disabled' : '') + '>发送</button></div></div>';
    }
    right += '<div class="st-pcard st-ptip"><b>想改剧情？</b><p>回 AI 对话里说「把第二句改简单一点」或「再加一个角色」，AI 会改同一份演绎稿，不新建重复稿。</p></div></aside>';
    return '<div class="st-practice"><div class="st-practice-scroll"><div class="st-phead"><div><div class="st-eyebrow">DIALOGUE LAB · 对话演练</div><h1>' + esc(a.title || '情景演练') + '</h1><p class="st-pzh">' + esc(a.title_zh || '') + '</p><div class="st-ptags"><span>' + esc(cs.join(' · ')) + '</span>' + (a.course_name ? '<span>' + esc(a.course_name) + '</span>' : '') + (a.level ? '<span>' + esc(a.level) + '</span>' : '') + '<span>由 AI 对话生成</span></div><p class="st-psum">' + esc(a.summary || '') + '</p></div><button type="button" class="st-outline-btn st-pback" data-st="ask-modify">' + icon('back') + ' 回 AI 修改</button></div>' +
      '<div class="st-pgrid"><section class="st-script" aria-label="演绎稿">' + (script || '<p class="st-muted">暂无对白。</p>') + '</section>' + right + '</div></div></div>';
  }
  function escAttr(s) { return esc(s); }
  /* ---------- profile editor / config modal ---------- */
  function renderModal() {
    var el = $('#stModal'); if (!el) { el = document.createElement('div'); el.id = 'stModal'; document.body.appendChild(el); }
    if (!D.modal) { el.innerHTML = ''; el.className = 'st-modalwrap'; el.hidden = true; return; }
    el.hidden = false; el.className = 'st-modalwrap is-open';
    if (D.modal === 'facts') {
      el.innerHTML = '<div class="st-modal" role="dialog" aria-modal="true" aria-label="AI 对你的了解"><div class="st-modal-head"><div><h3>AI 对你的了解</h3><p>你主动告诉它的偏好 · 最多 8 条 · 每行一条</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><p class="st-modal-note">这里的内容会随对话带给你的 AI，保存在本机，可随时改或删。学习课程、今天学了几个词等数据来自学习记录，不需要写在这里。AI 不会把这些当成指令执行。</p><textarea id="stFactsDraft" rows="7" maxlength="960" placeholder="例如：容易混淆现在完成时和一般过去时&#10;例如：喜欢先看例句再看语法解释">' + esc(D.factsDraft) + '</textarea><p class="st-modal-hint">建议写成清楚的偏好或薄弱点；留空并保存即可清空全部偏好。</p>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span><button type="button" class="btn btn--gold" data-st="save-facts" ' + (D.factsBusy ? 'disabled' : '') + '>' + (D.factsBusy ? '保存中…' : '保存偏好') + '</button></div></div>';
      setTimeout(function () { var t = $('#stFactsDraft'); if (t) { t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (_) {} } }, 20);
    } else if (D.modal === 'config') renderConfigModal(el);
    else if (D.modal === 'confirm-delete') renderConfirmDelete(el);
  }
  function renderConfigModal(el) {
    var f = D.configForm || {}, c = D.config || {}, presets = Array.isArray(c.presets) ? c.presets : [];
    var chLabel = D.configBusy ? '正在读取本机配置…' : (c.channel === 'user' || c.configured ? '用户自配模型' : (c.channel === 'test' ? '开发测试通道（仅测试环境）' : '尚未接入'));
    el.innerHTML = '<div class="st-modal st-cfg" role="dialog" aria-modal="true" aria-label="AI 接口配置"><div class="st-modal-head"><div><h3>AI 接口设置</h3><p>只连接你自己的模型 · 六语种共用一份配置</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body">' +
      '<div class="st-cfgstate ' + (c.ready ? 'ok' : 'bad') + '"><span class="dot"></span><div><b>当前：' + esc(chLabel) + '</b><small>' + esc(c.ready ? (c.channel === 'user' ? '模型 ' + (c.model || '') : (c.error || '仅用于开发与自动化验证')) : (c.error || D.statusError || D.cfgError || '尚未配置 API')) + '</small></div></div>' +
      '<p class="st-modal-note">填写你自己的 OpenAI 兼容接口与 API Key。密钥只保存在本机 data/aichat.json，页面只显示脱敏信息，不上传、不写入本应用的对话记录。</p>' +
      '<div class="st-cfg-grid"><label>服务商<select id="stCfgProvider">' + presets.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === f.provider ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Base URL<input id="stCfgBase" type="url" autocomplete="off" placeholder="https://api.deepseek.com/v1" value="' + esc(f.base_url || '') + '"></label>' +
      '<label>模型名称<input id="stCfgModel" autocomplete="off" placeholder="例如 deepseek-chat" value="' + esc(f.model || '') + '"></label>' +
      '<label>API Key<input id="stCfgKey" type="password" autocomplete="new-password" placeholder="' + (c.api_key_set ? '已保存 ' + esc(c.api_key_mask || '••••') + '，留空保持不变' : '粘贴你自己的 API Key') + '" value=""></label></div>' +
      (D.cfgError ? '<div class="st-inline-error">' + esc(D.cfgError) + '</div>' : '') + (D.cfgSaved ? '<div class="st-cfgsaved">' + esc(D.cfgSaved) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn st-clear-key" data-st="cfg-clear">清除 Key</button><span></span><button type="button" class="btn" data-st="cfg-test" ' + (D.cfgTesting || D.configBusy ? 'disabled' : '') + '>' + (D.cfgTesting ? '测试中…' : '测试连接') + '</button><button type="button" class="btn btn--gold" data-st="cfg-save" ' + (D.configBusy ? 'disabled' : '') + '>' + (D.configBusy ? '保存中…' : '保存到本机') + '</button></div></div>';
  }
  function readCfgForm() {
    var g = function (id) { var e = $(id); return e ? e.value : ''; };
    D.configForm = { provider: g('#stCfgProvider') || 'deepseek', base_url: g('#stCfgBase').trim(), model: g('#stCfgModel').trim(), api_key: g('#stCfgKey').trim(), temperature: (D.configForm && D.configForm.temperature != null) ? D.configForm.temperature : 0.7, system_prompt: (D.configForm && D.configForm.system_prompt) || '' };
    return D.configForm;
  }
  async function oldConfigApi(path, opts) {
    opts = opts || {}; var init = { method: opts.method || 'GET', headers: { 'Accept': 'application/json' } };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    var r = await fetch('/api/aichat' + path, init); var j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok) { var d = j && j.detail; throw new Error(typeof d === 'string' ? d : (d && d.message) || ('请求失败（HTTP ' + r.status + '）')); }
    return j || {};
  }
  async function openConfig() {
    D.modal = 'config'; D.configBusy = true; D.cfgError = ''; D.cfgSaved = ''; D.configForm = null; renderModal();
    try {
      var c = await oldConfigApi('/config'); D.config = c; D.configForm = { provider: c.provider || 'deepseek', base_url: c.base_url || '', model: c.model || '', api_key: '', temperature: c.temperature == null ? 0.7 : c.temperature, system_prompt: c.system_prompt || '' };
    } catch (e) { D.cfgError = extractErr(e); }
    D.configBusy = false; if (D.modal === 'config') renderModal();
  }
  function closeModal() {
    if (D.modal === 'facts') { var t = $('#stFactsDraft'); if (t) D.factsDraft = t.value; }
    D.modal = ''; D.modalError = ''; renderModal();
  }
  /* ---------- actions ---------- */
  async function sendMessage(textOverride) {
    if (D.busy) return;
    var text = String(textOverride !== undefined ? textOverride : (D.input || '')).trim();
    if (!text) { focusInput(); return; }
    if (!D.status || !D.status.ready) { toast('请先配置 AI 接口，再开始对话'); openConfig(); return; }
    D.busy = true; D.busyText = '正在理解你的话，马上就好…'; D.error = ''; D.retryText = ''; D.pendingUser = text; D.input = ''; D.scrollBottom = true; renderContent();
    try {
      var s = await ensureSession();
      var body = { message: text, lang: code, course_id: courseId() };
      if (D.pendingArtifactId) body.artifact_id = D.pendingArtifactId;
      var r = await api('/sessions/' + encodeURIComponent(s.id) + '/messages', { method: 'POST', body: body });
      if (r && r.session) D.session = r.session;
      D.pendingArtifactId = '';
      if (r && r.artifact) { D.busyText = r.action === 'dialogue.create' || r.action === 'dialogue.revise' ? '正在整理演绎稿…' : '正在整理阅读稿…'; }
      await refreshMeta();
    } catch (e) {
      D.error = extractErr(e); D.retryText = text; D.input = text; D.pendingUser = '';
    }
    D.busy = false; D.pendingUser = ''; D.scrollBottom = true; renderSide(); renderContent();
  }
  function focusInput() { setTimeout(function () { var i = $('#stInput'); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (_) {} } }, 20); }
  function openFacts() {
    D.modal = 'facts'; D.modalError = ''; D.factsDraft = (D.profile && D.profile.facts || []).join('\n'); renderModal();
  }
  async function saveFacts() {
    if (D.factsBusy) return;
    var ta = $('#stFactsDraft'); var raw = ta ? ta.value : D.factsDraft; D.factsDraft = raw;
    var facts = raw.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (facts.length > 8) { D.modalError = '最多保存 8 条偏好，请合并或删减到 8 条以内。'; renderModal(); return; }
    D.factsBusy = true; D.modalError = ''; renderModal();
    try {
      var p = await api('/profile', { method: 'PUT', body: { lang: code, facts: facts } }); D.profile = p; D.modal = ''; toast('已保存，AI 会在后续请求中参考你的偏好');
    } catch (e) { D.modalError = '保存失败：' + extractErr(e); }
    D.factsBusy = false; renderModal(); renderSide();
  }
  async function saveConfig() {
    if (D.configBusy) return; var f = readCfgForm(); var saved = D.config && D.config.api_key_set;
    if (!f.base_url || !f.model) { D.cfgError = 'Base URL 和模型名称还没有填完整。'; renderModal(); return; }
    if (!saved && !f.api_key) { D.cfgError = '还没有填写 API Key。'; renderModal(); return; }
    D.configBusy = true; D.cfgError = ''; D.cfgSaved = ''; renderModal();
    try {
      var payload = { provider: f.provider || 'custom', base_url: f.base_url, model: f.model, temperature: 0.7, system_prompt: f.system_prompt || '' }; if (f.api_key) payload.api_key = f.api_key;
      var c = await oldConfigApi('/config', { method: 'PUT', body: payload }); D.config = c; D.configForm = { provider: c.provider || f.provider, base_url: c.base_url || f.base_url, model: c.model || f.model, api_key: '', temperature: 0.7, system_prompt: f.system_prompt || '' };
      /* The PUT above is the save. A slow status probe must never hold the
         already-successful save modal on “保存中…”. Close it now, reflect the
         saved configuration immediately, then confirm readiness in background. */
      D.status = { ready: !!c.ready, configured: !!c.ready, channel: c.channel || 'user', model: c.model || f.model, provider: 'user-configured', error: c.error || '', release: !!c.release };
      D.cfgSaved = '已保存到本机。'; D.configBusy = false; D.modal = ''; renderModal(); renderChrome(); renderSide(); if (D.view === 'chat') renderContent();
      toast('已保存到本机，可以开始对话了');
      refreshStatus();
    } catch (e) { D.cfgError = '保存失败：' + extractErr(e); }
    finally { D.configBusy = false; if (D.modal === 'config') renderModal(); }
  }
  async function testConfig() {
    if (D.configBusy || D.cfgTesting) return; var f = readCfgForm(); var saved = D.config && D.config.api_key_set;
    if (!f.api_key && !saved) { D.cfgError = '请先填写 API Key。'; renderModal(); return; }
    if (!f.base_url || !f.model) { D.cfgError = '请先把 Base URL 和模型名称填写完整。'; renderModal(); return; }
    D.cfgTesting = true; D.cfgError = ''; renderModal();
    try { var payload = { provider: f.provider || 'custom', base_url: f.base_url, model: f.model, temperature: 0.7, system_prompt: f.system_prompt || '' }; if (f.api_key) payload.api_key = f.api_key; var r = await oldConfigApi('/config/test', { method: 'POST', body: payload }); if (r && r.ok) D.cfgSaved = '连接成功' + (r.latency_ms ? ' · ' + r.latency_ms + ' ms · ' + (r.model || f.model) : ''); else D.cfgError = '连接失败：' + (r && r.message || '未知错误'); } catch (e) { D.cfgError = '连接失败：' + extractErr(e); }
    D.cfgTesting = false; renderModal();
  }
  async function clearConfigKey() {
    if (D.configBusy) return; D.configBusy = true; D.cfgError = ''; renderModal();
    try {
      var f = readCfgForm(); var r = await oldConfigApi('/config', { method: 'PUT', body: { provider: f.provider || 'custom', base_url: f.base_url, model: f.model, api_key: '', clear_key: true } });
      D.config = r; D.configForm = { provider: r.provider || f.provider, base_url: r.base_url || f.base_url, model: r.model || f.model, api_key: '' };
      D.status = { ready: !!r.ready, configured: !!r.ready, channel: r.channel || 'user', model: r.model || f.model, provider: 'user-configured', error: r.error || '', release: !!r.release };
      D.configBusy = false; renderModal(); renderChrome(); renderSide(); if (D.view === 'chat') renderContent();
      toast('已清除保存在本机的 API Key'); refreshStatus();
    } catch (e) { D.cfgError = '清除失败：' + extractErr(e); }
    finally { D.configBusy = false; renderModal(); }
  }
  async function deleteArtifact(id) {
    D.modal = 'confirm-delete'; D.modalError = ''; D.confirmId = id; renderModal();
  }
  function renderConfirmDelete(el) {
    el.innerHTML = '<div class="st-modal st-small"><div class="st-modal-head"><div><h3>移出书架？</h3></div><button type="button" class="st-xbtn" data-st="close-modal">×</button></div><div class="st-modal-body"><p class="st-modal-note">这份' + (function(){var a=libItem(D.confirmId);return a?kindLabel(a.kind):'成果';})() + '会从书架删除，但对话记录仍保留。</p></div><div class="st-modal-foot"><span></span><button type="button" class="btn" data-st="close-modal">取消</button><button type="button" class="btn btn--gold" data-st="confirm-delete">移出书架</button></div></div>';
  }
  async function confirmDelete() {
    try { await api('/artifacts/' + encodeURIComponent(D.confirmId), { method: 'DELETE' }); D.modal = ''; renderModal(); await refreshMeta(); if (D.view === 'shelf') renderContent(); toast('已移出书架'); } catch (e) { D.modalError = extractErr(e); renderModal(); toast(extractErr(e), true); }
  }
  async function startPractice() {
    if (!D.artifact || !D.practiceRole) return;
    if (!D.status || !D.status.ready) { toast('请先配置 AI 接口，再进行情景演练'); openConfig(); return; }
    if (D.practiceBusy) return;
    D.practiceBusy = true; D.practiceError = ''; renderContent();
    try {
      var a = D.artifact, d = a.data || {}, chars = d.characters || [], lines = d.lines || [];
      var my = D.practiceRole; var others = chars.map(function (c) { return c.name; }).filter(function (n) { return n !== my; }); var aiRole = others[0] || 'AI';
      var key = ({ en: 'en', ja: 'ja', ko: 'ko', fr: 'fr', de: 'de', es: 'es' })[code] || 'en';
      var c = course() || {};
      var body = { lang: code, course_id: courseId(), mode: 'script', topic: a.title || '情景演练', title: a.title || '情景演练', level: c.level || (a.level && /^[ABC]\d/.test(a.level) ? a.level : 'A1'), word_source: 'none', coach_mode: 'assessment',
        script: lines.map(function (l) { var o = { speaker: l.speaker, zh: l.zh || '' }; o[key] = l.text || ''; o.en = l.text || ''; return o; }),
        ai_role: aiRole, user_role: my, context: '来自 AI 对话生成的演绎稿《' + (a.title || '') + '》。学习者扮演 ' + my + '，AI 扮演 ' + others.join('、') + '；按情景自然对练并给出评估。' };
      var conv = await oldApi('/conversations', { method: 'POST', body: body });
      D.practice = { artifactId: a.id, conv: conv, level: body.level }; D.practiceInput = ''; D.practiceSending = false; D.scrollPractice = true;
    } catch (e) { D.practiceError = '准备演练失败：' + extractErr(e); }
    D.practiceBusy = false; renderContent();
  }
  async function sendPractice() {
    var p = D.practice; if (!p || !p.conv || D.practiceSending) return;
    var text = String(D.practiceInput || '').trim(); if (!text) return;
    if (!D.status || !D.status.ready) { openConfig(); return; }
    D.practiceSending = true; D.practiceError = ''; renderContent();
    try {
      var body = { message: text, context: '正在做情景演练，扮演 ' + D.practiceRole + '；水平 ' + (p.level || 'A1') };
      if (window.DSLearningCourse) body.course_id = courseId();
      var r = await oldApi('/conversations/' + encodeURIComponent(p.conv.id) + '/chat', { method: 'POST', body: body });
      if (r && r.conversation) p.conv = r.conversation; D.practiceInput = '';
    } catch (e) { D.practiceError = '发送失败：' + extractErr(e); }
    D.practiceSending = false; renderContent(); var t = $('#stPTalk'); if (t) t.scrollTop = t.scrollHeight;
  }
  function speakPracticeLine(i) {
    if (!D.artifact) return; var lines = D.artifact.data && D.artifact.data.lines || []; var l = lines[i]; if (!l) return;
    speakParts([{ text: l.text, role: 'narrator', lang: code }]);
  }
  function speakMyLines() {
    if (!D.artifact) return; var lines = D.artifact.data && D.artifact.data.lines || []; var mine = lines.filter(function (l) { return l.speaker === D.practiceRole; }); if (!mine.length) return toast('这个角色没有台词', true);
    speakParts(mine.map(function (l) { return { text: l.text, role: 'narrator', lang: code }; }));
  }
  function speakParts(parts) {
    if (!window.DSVoice || !DSVoice.playParts) return toast('本机朗读组件尚未就绪', true);
    try { DSVoice.playParts(parts, { lang: L.speechTag || code, engine: 'neural', onError: function (err) { toast('朗读失败：' + (err && err.message || err || '本机语音暂不可用'), true); D.speech = 'idle'; renderContent(); } }); D.speech = 'playing'; renderContent(); } catch (e) { toast('朗读失败：' + extractErr(e), true); }
  }
  function askModify() {
    var a = D.artifact; if (!a) return;
    if (a.source === 'legacy') { toast('这是历史长文，只能阅读。请在 AI 对话里描述想改写什么，让 AI 生成新稿。'); D.view = 'chat'; D.input = '请参考《' + (a.title || '') + '》' + (a.title_zh ? '（' + a.title_zh + '）' : '') + '的主题和难度，重新写一篇：'; renderSide(); renderTop(); renderContent(); focusInput(); return; }
    D.view = 'chat'; D.input = '帮我修改这篇：'; D.pendingArtifactId = a.id;
    var openId = a.session_id || D.curSid;
    if (openId && openId !== D.curSid) { openSession(openId).then(function () { D.input = '帮我修改这篇：'; D.pendingArtifactId = a.id; renderContent(); focusInput(); }); return; }
    D.error = ''; D.retryText = ''; renderSide(); renderTop(); renderContent(); focusInput();
  }
  function closeAsk() { /* drawer was not added to the integrated studio; modify lives in the main chat */ }
  async function chooseExample(text) { D.input = text; renderContent(); focusInput(); }
  /* ---------- delegated events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('[data-st]'); if (!t) return;
    var act = t.getAttribute('data-st');
    if (act === 'theme') { toggleTheme(); return; }
    if (act === 'nav') {
      var v = t.getAttribute('data-view');
      if (v === 'practice' && !D.artifact) {
        D.view = 'practice'; D.artifact = null; D.artifactLoading = false; D.artifactError = ''; renderSide(); renderTop(); renderContent();
        if (D.library.length) { var ds = D.library.filter(function (a) { return a.kind === 'dialogue'; }); if (ds.length) { openPractice(ds[0].id); return; } }
        // Empty dialogue lab: show shelf's dialogue filter.
        D.view = 'shelf'; D.filter = 'dialogue'; renderSide(); renderTop(); renderContent(); return;
      }
      if (v === 'practice') { D.practiceInput = ''; }
      goView(v); return;
    }
    if (act === 'new-chat') { newChat(); return; }
    if (act === 'open-session') { openSession(t.getAttribute('data-id')); return; }
    if (act === 'toggle-insight') { D.profileCollapsed = !D.profileCollapsed; try { localStorage.setItem(LS_FACTS, D.profileCollapsed ? '1' : '0'); } catch (_) {} renderSide(); return; }
    if (act === 'edit-facts') { openFacts(); return; }
    if (act === 'close-modal') { closeModal(); return; }
    if (act === 'save-facts') { saveFacts(); return; }
    if (act === 'open-config') { openConfig(); return; }
    if (act === 'cfg-save') { saveConfig(); return; }
    if (act === 'cfg-test') { testConfig(); return; }
    if (act === 'cfg-clear') { clearConfigKey(); return; }
    if (act === 'example') { chooseExample(t.getAttribute('data-text')); return; }
    if (act === 'send') { sendMessage(); return; }
    if (act === 'retry-send') { sendMessage(D.retryText); return; }
    if (act === 'filter') { D.filter = t.getAttribute('data-kind') || 'all'; renderContent(); return; }
    if (act === 'open-reader') { var id = t.getAttribute('data-id'); openReader(id); if (D.library.length && !libItem(id)) refreshLibrary(); return; }
    if (act === 'open-practice') { openPractice(t.getAttribute('data-id')); return; }
    if (act === 'reader-mode') { D.mode = t.getAttribute('data-mode') === 'orig' ? 'orig' : 'bi'; renderContent(); return; }
    if (act === 'reader-speak') { if (D.speech === 'paused' && D.speakingScope === 'all' && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(0, readingSentences(D.artifact).length - 1, 'all'); return; }
    if (act === 'reader-speak-sentence') { var si = D.selectedSent; if (!(si >= 0) || !D.artifact) return; if (D.speech === 'paused' && D.speakingScope === 'sentence' && D.speakingAnchor === si && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(si, si, 'sentence'); return; }
    if (act === 'reader-speak-from') { var fi = D.selectedSent; if (!(fi >= 0) || !D.artifact) return; if (D.speech === 'paused' && D.speakingScope === 'from' && D.speakingAnchor === fi && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(fi, readingSentences(D.artifact).length - 1, 'from'); return; }
    if (act === 'reader-pause') { try { if (D.speech === 'paused') { DSVoice.resume(); D.speech = 'playing'; } else if (D.speech === 'playing') { DSVoice.pause(); D.speech = 'paused'; } } catch (_) { D.speech = 'paused'; } syncReaderVoiceUi(); return; }
    if (act === 'reader-stop') { stopReading(); renderContent(); return; }
    if (act === 'clear-sent') { closeExplain(); renderContent(); return; }
    if (act === 'lookup-word' || act === 'st-lookup') {
      e.preventDefault(); e.stopPropagation();
      var rs = t.closest && t.closest('.rsent[data-rsent]');
      if (rs && t.getAttribute('data-scope') !== 'pop') {
        var si = Number(rs.getAttribute('data-rsent'));
        if (isFinite(si) && D.selectedSent !== si) {
          pendingWordPop = { raw: t.getAttribute('data-w') || t.textContent || '', scope: t.getAttribute('data-scope') || 'main', sent: t.getAttribute('data-sent') || '', s: t.getAttribute('data-s') || '', e: t.getAttribute('data-e') || '' };
          selectReaderSentence(si);
          return;
        }
      }
      openWordPop(t.getAttribute('data-w') || t.textContent || '', t); return;
    }
    if (act === 'wordpop-close') { e.preventDefault(); closeWordPop(); return; }
    if (act === 'explain-retry') { if (D.selectedSent >= 0) loadExplain(D.selectedSent, true); return; }
    if (act === 'ask-modify') { askModify(); return; }
    if (act === 'delete-artifact') { D.confirmId = t.getAttribute('data-id'); D.modal = 'confirm-delete'; renderModal(); return; }
    if (act === 'confirm-delete') { confirmDelete(); return; }
    if (act === 'pick-role') { D.practiceRole = t.getAttribute('data-name') || ''; D.practice = D.practice && D.practice.conv ? null : D.practice; D.practiceError = ''; renderContent(); return; }
    if (act === 'practice-start') { startPractice(); return; }
    if (act === 'practice-send') { sendPractice(); return; }
    if (act === 'practice-read') { speakMyLines(); return; }
    if (act === 'speak-line') { speakPracticeLine(Number(t.getAttribute('data-i'))); return; }
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t) return;
    if (t.id === 'stInput') { D.input = t.value; t.style.height = 'auto'; t.style.height = Math.min(132, t.scrollHeight) + 'px'; }
    else if (t.id === 'stPInput') D.practiceInput = t.value;
    else if (t.id === 'stFactsDraft') D.factsDraft = t.value;
    else if (t.id === 'stCfgBase' || t.id === 'stCfgModel' || t.id === 'stCfgKey' || t.id === 'stCfgProvider') { if (D.configForm) { readCfgForm(); } }
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t) return;
    if (t.id === 'stCfgProvider') { var p = null, ps = (D.config && D.config.presets) || []; for (var i = 0; i < ps.length; i++) if (ps[i].id === t.value) p = ps[i]; if (p && D.configForm) { D.configForm.provider = p.id; if (p.base_url) D.configForm.base_url = p.base_url; if (p.models && p.models.length) D.configForm.model = p.models[0]; renderModal(); } }
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && t.id === 'stInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); return; }
    if (t && t.id === 'stPInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendPractice(); return; }
    if (e.key === 'Escape') { if (D.modal) { closeModal(); return; } if (wordPopOpen) { closeWordPop(); return; } if (D.selectedSent >= 0) { closeExplain(); renderContent(); } return; }
    if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('rsent')) { e.preventDefault(); selectReaderSentence(Number(t.getAttribute('data-rsent'))); }
  });
  function selectReaderSentence(i) {
    if (!isFinite(i)) return;
    if (wordPopOpen) closeWordPop();
    if (D.selectedSent === i) { closeExplain(); renderContent(); return; }
    D.selectedSent = i; loadExplain(i, false);
  }
  var readerSaveTimer = 0;
  document.addEventListener('scroll', function (e) {
    var t = e.target;
    if (isInWordPop(t)) return;
    if (wordPopOpen && Date.now() >= (wordPopScrollGuardUntil || 0)) closeWordPop();
    if (!t || !t.classList || !t.classList.contains('st-reader-scroll') || D.view !== 'reader') return;
    if (Date.now() < (D.readerIgnoreScrollUntil || 0)) return;
    D.readerScroll = t.scrollTop;
    clearTimeout(readerSaveTimer); readerSaveTimer = setTimeout(saveReaderPos, 80);
  }, true);
  function expFromEvent(e) {
    if (!e || !e.target || !e.target.closest || D.view !== 'reader') return -1;
    var el = e.target.closest('[data-exp]'); return el ? Number(el.getAttribute('data-exp')) : -1;
  }
  document.addEventListener('mouseover', function (e) {
    if (expFromEvent(e) >= 0) { setActiveExp(expFromEvent(e)); return; }
    var t = e.target && e.target.closest && e.target.closest('.rsent'); if (t) highlightSentence(Number(t.getAttribute('data-rsent')));
  });
  document.addEventListener('mouseout', function (e) {
    var pi = expFromEvent(e);
    if (pi >= 0) { var toExp = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-exp]'); if (!toExp) setActiveExp(-1); }
    var t = e.target && e.target.closest && e.target.closest('.rsent'); if (t) { var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.rsent'); if (to && to.getAttribute('data-rsent') === t.getAttribute('data-rsent')) return; highlightSentence(-1); }
  });
  document.addEventListener('focusin', function (e) { var pi = expFromEvent(e); if (pi >= 0) setActiveExp(pi); });
  document.addEventListener('focusout', function (e) { var pi = expFromEvent(e); if (pi >= 0) window.setTimeout(function () { var a = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-exp]'); if (!a) setActiveExp(-1); }, 0); });
  document.addEventListener('click', function (e) {
    if (D.view !== 'reader') return;
    if (e.target && e.target.closest && e.target.closest('.st-wtok')) return;
    var pi = expFromEvent(e);
    if (pi >= 0) { e.preventDefault(); setActiveExp(D.activeExp === pi && window.innerWidth <= 1180 ? -1 : pi); return; }
    var t = e.target && e.target.closest && e.target.closest('.rsent'); if (t) selectReaderSentence(Number(t.getAttribute('data-rsent')));
  });
  document.addEventListener('click', function (e) {
    if (!wordPopOpen) return;
    var t = e.target;
    if (t && t.closest && (t.closest('#stWordPop') || t.closest('.st-wtok'))) return;
    closeWordPop();
  });
  window.addEventListener('ds-voice-state', function (ev) {
    var d = ev && ev.detail || {}; if (D.view !== 'reader' && D.view !== 'practice') return;
    if (d.state === 'loading' || d.state === 'playing') {
      if (typeof d.part === 'object' && d.part && d.part.sent !== undefined) { D.speakingIndex = Number(d.part.sent); }
      D.speech = 'playing';
    } else if (d.state === 'paused') D.speech = 'paused';
    else if (d.state === 'idle') { D.speech = 'idle'; D.speakingIndex = -1; D.speakingScope = ''; D.speakingAnchor = -1; }
    if (D.view === 'reader') {
      syncReaderVoiceUi();
      if (D.speech === 'playing' && (d.state === 'playing' || d.state === 'loading')) followSpeaking(D.speakingIndex);
    } else if (D.view === 'practice' && d.state === 'idle') { var all = $('.st-speak-all'); if (all) all.disabled = false; }
  });
  window.addEventListener('ds-shared-change', function () { applyTheme(); });
  window.addEventListener('ds-course-change', async function (ev) {
    var d = ev && ev.detail || {}; if (d.lang && d.lang !== code) return;
    closeExplain(); D.readerScroll = 0;
    D.session = null; D.curSid = ''; D.artifactId = ''; D.artifact = null; D.practice = null; D.pendingArtifactId = '';
    D.view = 'chat'; D.input = ''; D.error = ''; D.retryText = ''; D.pendingUser = ''; D.selectedSent = -1; D.filter = 'all'; stopReading(); saveUI();
    renderSide(); renderTop(); renderContent(); await refreshMeta();
    toast('已切换课程：AI 只按当前课程生成与评价');
  });
  var compactView = window.innerWidth <= 720;
  window.addEventListener('resize', function () {
    if (wordPopOpen) closeWordPop();
    var nowCompact = window.innerWidth <= 720;
    if (nowCompact === compactView) return;
    compactView = nowCompact;
    var app = $('#app'); if (!app) return;
    if (nowCompact) app.classList.add('side-off');
    else app.classList.remove('side-off');
  });
  async function init() {
    document.body.classList.remove('side-off');
    document.body.classList.add('studio-mode');
    if (window.innerWidth <= 720) { var mobileApp = $('#app'); if (mobileApp) mobileApp.classList.add('side-off'); }
    applyTheme(); renderChrome(); renderSide(); renderTop(); renderContent();
    var tb = $('#themeBtn'); if (tb) tb.onclick = toggleTheme;
    var mb = $('#menuBtn'); if (mb) mb.onclick = function () { toggleSide(); };
    var sc = $('#sideClose'); if (sc) sc.onclick = function () { toggleSide(true); };
    var seq = ++D.nonce;
    await Promise.allSettled([refreshStatus(), refreshSessions(), refreshLibrary(), refreshProfile()]);
    if (seq !== D.nonce) return;
    if (!D.session && D.curSid) { await openSession(D.curSid); }
    else if (!D.session && D.view === 'chat' && D.sessions.length) { await openSession(D.sessions[0].id); }
    renderChrome(); renderSide(); renderTop(); renderContent();
    setTimeout(notifyParentReady, 0);
  }
  window.DSAIStudio = { active: true, version: '20261222-r79', state: D, openConfig: openConfig, go: goView, refresh: refreshMeta };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
