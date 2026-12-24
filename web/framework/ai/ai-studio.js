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
  var LS_FACTS = 'ds-ai-insight-collapsed-v2';
  var LS_READ_POS = 'ds-ai-read-pos-v1';
  var LS_READ_PREFS = 'ds-ai-reader-prefs-' + code;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var D = {
    view: 'chat', status: null, statusError: '', statusBusy: true,
    sessions: [], sessionsLoaded: false, curSid: '', session: null, loadingSession: false,
    library: [], counts: { all: 0, reading: 0, dialogue: 0 }, libLoaded: false, filter: 'all', bookBusy: false,
    chatUploadBusy: false, chatUploadName: '', promptCopied: '',
    chatFiles: [], chatAttachBusy: false, pendingAttachments: [],
    folders: [], books: [], folder: 0, shelfBusy: false, moveTarget: null, folderDraft: '', editFolderId: 0, libError: false, confirmKind: 'artifact', menuId: '',
    sessionMenuId: '', sessionDraft: '', sessionBusy: false,
    profile: null, profileCollapsed: true, insightModal: false, factsDraft: '', factsBusy: false,
    busy: false, busyText: '', input: '', error: '', retryText: '', pendingArtifactId: '',
    artifact: null, artifactLoading: false, artifactError: '', mode: 'bi', selectedSent: -1, speech: 'idle',
    speakingScope: '', speakingAnchor: -1, activeExp: -1,
    readerScroll: 0, readerIgnoreScrollUntil: 0, readerMode: 'paged', fontLevel: 1, lineLevel: 1, densityLevel: 2, readerPanel: '', pagerOpen: false, restorePage: null,
    immersive: false,
    pagesFor: '', pages: null, pageIndex: 0, pageCount: 0, restoreSection: null, pagedWarn: '', translating: false, translateErr: '',
    explain: null, explainFor: -1, explainBusy: false, explainErr: '', explainSeq: 0, explainCache: {},
    practiceRole: '', practice: null, practiceBusy: false, practiceInput: '', practiceError: '',
    config: null, configBusy: false, configForm: null, cfgError: '', cfgSaved: '', cfgTesting: false,
    wantImage: false, imageCfg: null, imageForm: null, imageBusy: false, imgError: '', imgSaved: '', coverSaving: false, mediaBusy: '', coverBusy: false, coverError: '', coverNote: '', coverUploading: false, mediaPickId: '', coverBookTitle: '',
    visionCfg: null, visionForm: null, visionBusy: false, visionError: '', visionSaved: '',
    modal: '', modalError: '', toastTimer: 0, scrollBottom: false, nonce: 0
  };
  try { var saved = JSON.parse(localStorage.getItem(LS_UI) || '{}'); if (saved && typeof saved === 'object') { if (saved.curSid) D.curSid = String(saved.curSid); } } catch (_) {}
  try { D.profileCollapsed = localStorage.getItem(LS_FACTS) !== '0'; } catch (_) { D.profileCollapsed = true; }
  loadReaderPrefs();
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
  function loadReaderPosData(a) {
    try { var m = JSON.parse(localStorage.getItem(LS_READ_POS) || '{}'); var v = a && m[readerPosKey(a)]; return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; }
  }
  function saveReaderPos() {
    if (D.view !== 'reader' || !D.artifact || !isReadArt(D.artifact)) return;
    if (isBookArt(D.artifact)) return;
    try {
      var m = JSON.parse(localStorage.getItem(LS_READ_POS) || '{}'); if (!m || typeof m !== 'object') m = {};
      var posEntry = { top: Math.max(0, Math.round(Number(D.readerScroll) || 0)), at: Date.now() };
      if (D.pages && D.pages[D.pageIndex]) { var itsP = pageItemsOf(D.pages[D.pageIndex]); if (itsP.length) { posEntry.block = Number(itsP[0].pi) || 0; posEntry.page = Number(D.pageIndex) || 0; } }
      m[readerPosKey(D.artifact)] = posEntry;
      var keys = Object.keys(m); if (keys.length > 60) { keys.sort(function (a, b) { return (m[a].at || 0) - (m[b].at || 0); }); keys.slice(0, keys.length - 60).forEach(function (k) { delete m[k]; }); }
      localStorage.setItem(LS_READ_POS, JSON.stringify(m));
      syncReaderProgress(false);
    } catch (_) {}
  }
  function captureReaderScroll() {
    if (D.view !== 'reader' || !D.artifact || !isReadArt(D.artifact)) return;
    if (isBookArt(D.artifact)) { flushBookProgress(true); return; }
    var r = $('.st-reader-scroll');
    if (D.readerMode !== 'paged' && r && Date.now() > (D.readerIgnoreScrollUntil || 0)) D.readerScroll = r.scrollTop;
    saveReaderPos();
  }
  function resetExplain() { D.explainSeq++; D.explain = null; D.explainFor = -1; D.explainBusy = false; D.explainErr = ''; D.activeExp = -1; }
  function closeExplain() { resetExplain(); D.selectedSent = -1; closeWordPop(); }
  function closeReaderPanelsState() { D.readerPanel = ''; D.pagerOpen = false; closeExplain(); }
  function closeReaderDock() {
    closeReaderPanelsState();
    if (D.view === 'reader' && D.artifact && isReadArt(D.artifact)) { updateReaderDock(); ensurePagedLayout(); }
  }
  /* 阅读器 v4：全屏/沉浸阅读（整个窗口只看文章，Esc 退出）；精讲原句点击回正文定位 */
  function toggleImmersive() {
    if (D.view !== 'reader') return;
    var on = !D.immersive;
    D.immersive = on;
    var sh = $('.st-reader-shell');
    if (sh) sh.classList.toggle('is-immersive', on);
    try {
      if (on) {
        var el = sh || document.documentElement;
        if (!document.fullscreenElement && el && el.requestFullscreen) {
          var pr = el.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {});
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        var pr2 = document.exitFullscreen(); if (pr2 && pr2.catch) pr2.catch(function () {});
      }
    } catch (_) {}
    var btn = $('[data-st="reader-immersive"]');
    if (btn) { btn.textContent = on ? '退出全屏' : '全屏'; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.classList.toggle('is-on', on); }
    setTimeout(function () { if (D.view === 'reader') ensurePagedLayout(); }, 100);
  }
  function exitImmersive(silent) {
    var had = D.immersive || !!document.fullscreenElement;
    D.immersive = false;
    try { if (document.fullscreenElement && document.exitFullscreen) { var pr = document.exitFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } } catch (_) {}
    var sh = $('.st-reader-shell'); if (sh) sh.classList.remove('is-immersive');
  }
  document.addEventListener('fullscreenchange', function () {
    if (!document.fullscreenElement && D.immersive) {
      D.immersive = false;
      var sh = $('.st-reader-shell'); if (sh) sh.classList.remove('is-immersive');
      var btn = $('[data-st="reader-immersive"]');
      if (btn) { btn.textContent = '全屏'; btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('is-on'); }
      if (D.view === 'reader') setTimeout(function () { if (D.view === 'reader') ensurePagedLayout(); }, 60);
    }
  });
  function scrollToSelectedSentence() {
    if (D.view !== 'reader' || D.selectedSent < 0 || !D.artifact) return;
    var idx = D.selectedSent, blocks = readerBlocks(D.artifact).blocks || [], bi = -1;
    for (var k = 0; k < blocks.length; k++) { if (idx >= blocks[k].firstSent && idx < blocks[k].firstSent + blocks[k].sentCount) { bi = k; break; } }
    var r = $('.st-reader-scroll'); if (!r) return;
    var here = r.querySelector('.rsent.is-selected[data-rsent="' + idx + '"]');
    if (!here && bi >= 0 && D.pages) {
      var found = -1;
      for (var p = 0; p < D.pages.length; p++) { if (pageHasBlock(D.pages[p], bi)) { found = p; break; } }
      if (found >= 0) { D.pagerOpen = false; D.pageIndex = found; paintPagedReader(); here = r.querySelector('.rsent.is-selected[data-rsent="' + idx + '"]'); }
    }
    if (!here) { toast('当前页没有找到这一句的原文', true); return; }
    D.readerIgnoreScrollUntil = Date.now() + 80;
    try { here.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (_) { try { here.scrollIntoView(); } catch (_) {} }
  }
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
    D.libError = false;
    try { var r = await api('/artifacts?lang=' + encodeURIComponent(code)); D.library = r.items || []; D.counts = r.counts || D.counts; } catch (_) { D.libError = true; }
    try { var fr = await api('/folders'); D.folders = fr.folders || []; } catch (_) { D.folders = D.folders || []; }
    try { var br = await api('/books?lang=' + encodeURIComponent(code)); D.books = br.books || []; } catch (_) { D.books = D.books || []; }
    D.libLoaded = true; renderSide(); if (D.view === 'shelf') renderContent();
  }
  function pickBookFile() { var inp = document.getElementById('stBookFile'); if (inp) inp.click(); }
  async function importBook(file) {
    if (!file || D.bookBusy) return;
    D.bookBusy = true; renderContent();
    try {
      var fd = new FormData();
      fd.append('file', file);
      var r;
      try { r = await fetch('/api/ai/reading/upload?lang=' + encodeURIComponent(code), { method: 'POST', body: fd }); }
      catch (_) { throw new Error('无法连接本机服务，请确认应用仍在运行'); }
      var j = null; try { j = await r.json(); } catch (_) {}
      if (!r.ok) {
        var d = j && j.detail;
        throw new Error(typeof d === 'string' ? d : (d && d.message) || (j && j.message) || ('导入失败（HTTP ' + r.status + '）'));
      }
      toast('已导入《' + (j.title || file.name) + '》共 ' + (j.chapter_count || 0) + ' 章');
      D.filter = 'book';
      await refreshLibrary();
    } catch (e) { toast(extractErr(e), true); }
    D.bookBusy = false; renderContent();
  }
  /* 对话式电子书上传：上传到当前会话 → 只解析出待确认草稿，AI 在对话里汇报并与用户商量。 */
  function pickChatBookFile() { var inp = document.getElementById('stChatBookFile'); if (inp) inp.click(); }
  async function uploadChatBook(file) {
    if (!file || D.chatUploadBusy) return;
    if (!D.status || !D.status.ready) { toast('请先配置 AI 接口，再上传电子书'); openConfig(); return; }
    D.chatUploadBusy = true; D.chatUploadName = file.name || '文件'; D.error = ''; D.retryText = ''; D.promptCopied = ''; D.scrollBottom = true; renderContent();
    try {
      var s = await ensureSession();
      var fd = new FormData();
      fd.append('file', file);
      var r;
      try { r = await fetch('/api/ai/workbench/sessions/' + encodeURIComponent(s.id) + '/uploads?lang=' + encodeURIComponent(code), { method: 'POST', body: fd }); }
      catch (_) { throw new Error('无法连接本机服务，请确认应用仍在运行'); }
      var j = null; try { j = await r.json(); } catch (_) {}
      if (!r.ok) {
        var d = j && j.detail;
        throw new Error(typeof d === 'string' ? d : (d && d.message) || (j && j.message) || ('上传失败（HTTP ' + r.status + '）'));
      }
      if (j && j.session) { D.session = j.session; D.curSid = j.session.id; saveUI(); }
      await refreshMeta();
    } catch (e) {
      D.error = extractErr(e); toast(D.error, true);
    }
    D.chatUploadBusy = false; D.chatUploadName = ''; D.scrollBottom = true; renderSide(); renderContent();
  }
  async function refreshProfile() {
    try { D.profile = await api('/profile?lang=' + encodeURIComponent(code) + '&course_id=' + encodeURIComponent(courseId())); } catch (_) {}
    renderSide();
  }
  async function refreshImageConfig() {
    try { var r = await api('/image-config'); D.imageCfg = r || { configured: false }; } catch (_) { D.imageCfg = D.imageCfg || { configured: false }; }
  }
  async function refreshMedia() {
    try { var r = await api('/media?filter=all'); D.mediaList = r.items || []; D.mediaCounts = { total: r.total || 0, used: r.used || 0, unused: r.unused || 0 }; } catch (_) {}
  }
  async function refreshMeta() { await Promise.allSettled([refreshSessions(), refreshLibrary(), refreshProfile(), refreshImageConfig(), refreshMedia()]); }
  async function openSession(id) {
    if (D.immersive) exitImmersive(true);
    D.view = 'chat'; D.error = ''; D.scrollBottom = true; D.retryText = ''; D.loadingSession = true; D.curSid = String(id); saveUI(); renderSide(); renderContent();
    try {
      var s = await api('/sessions/' + encodeURIComponent(id));
      if (String(s.lang || '') !== code) { D.session = null; D.curSid = ''; saveUI(); }
      else { D.session = s; D.curSid = s.id; D.scrollBottom = true; }
    } catch (e) { D.error = extractErr(e); D.session = null; }
    D.loadingSession = false; renderSide(); renderTop(); renderContent();
  }
  async function newChat() {
    captureReaderScroll();
    if (D.immersive) exitImmersive(true);
    D.view = 'chat'; D.curSid = ''; D.session = null; D.input = ''; D.error = ''; D.retryText = ''; D.pendingArtifactId = ''; D.scrollBottom = true; saveUI(); renderSide(); renderTop(); renderContent(); focusInput();
  }
  async function ensureSession() {
    if (D.session && D.session.id) return D.session;
    var s = await api('/sessions', { method: 'POST', body: { lang: code, course_id: courseId() } });
    D.session = s; D.curSid = s.id; saveUI(); await refreshSessions(); return s;
  }
  function goView(view) {
    if (view === 'read') view = 'shelf';
    captureReaderScroll();
    if (D.view === 'reader') syncReaderProgress(true);
    D.view = view; D.error = '';
    if (view !== 'chat') closeAsk();
    if (view === 'chat') D.scrollBottom = true;
    if (view !== 'reader') { D.readerPanel = ''; D.pagerOpen = false; if (D.immersive) exitImmersive(true); }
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
    upload: '<svg viewBox="0 0 24 24"><path d="M12 16V5m-4 4 4-4 4 4"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>',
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
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h9"/></svg>',
    picture: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-4.5L9 19"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13 7 4 4"/></svg>'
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
          eh += '<div class="st-conv' + (String(s.id) === String(D.curSid) && D.view === 'chat' ? ' is-on' : '') + '"><button type="button" class="st-conv-open" data-st="open-session" data-id="' + esc(s.id) + '"><b>' + esc(s.title || '新对话') + '</b><small>' + (kinds ? esc(kinds) + ' · ' : '') + esc((s.updated_at || '').slice(11, 16) || (s.updated_at || '').slice(5, 10)) + '</small></button><button type="button" class="st-conv-more" data-st="session-menu" data-id="' + esc(s.id) + '" title="重命名 / 删除对话" aria-label="对话操作">⋯</button></div>';
        });
        eh += '</div>';
      }
    }
    var p = D.profile || {}; var facts = p.facts || []; var derived = p.derived || {}; var c = course() || {};
    var insHtml = '<section class="st-insight' + (D.profileCollapsed ? ' is-collapsed' : '') + '" aria-label="AI 对你的了解">' +
      '<button type="button" class="st-ins-head" data-st="toggle-insight" aria-expanded="' + (!D.profileCollapsed) + '">' + icon('shield') + '<span>AI 对你的了解</span><span class="st-chev">' + icon('chevron') + '</span></button>';
    if (!D.profileCollapsed) {
      insHtml += '<div class="st-ins-body"><span class="st-course-tag">' + esc(code.toUpperCase()) + ' · ' + esc(c.name || langTitle()) + '</span>' +
        '<p class="st-ins-lead">只记录真实学习数据和你主动告诉 AI 的偏好，不猜、不编。</p>';
      if (facts.length) insHtml += '<div class="st-facts">' + facts.slice(0, 4).map(function (f) { return '<div class="st-fact">' + esc(f) + '</div>'; }).join('') + (facts.length > 4 ? '<div class="st-fact-more">还有 ' + (facts.length - 4) + ' 条…</div>' : '') + '</div>';
      else insHtml += '<p class="st-ins-empty">还没有偏好。点「添加 / 纠正」告诉 AI，比如你容易混淆的知识点。</p>';
      var today = derived.today || {}; var ac = derived.artifacts || counts;
      insHtml += '<div class="st-ins-stats"><span>今日新学 <b>' + esc(today.words_learned || 0) + '</b> 词</span><span>阅读稿 <b>' + esc(ac.reading || 0) + '</b></span><span>演绎稿 <b>' + esc(ac.dialogue || 0) + '</b></span></div>';
      insHtml += '<div class="st-ins-actions"><button type="button" class="st-ins-btn" data-st="edit-facts">添加 / 纠正</button><span>保存在本机 · 可随时修改</span></div></div>';
    }
    insHtml += '</section>';
    extra.innerHTML = eh;
    var sideEl = (nav && nav.closest) ? (nav.closest('.side') || nav.parentNode) : (extra.parentNode || document.body);
    var oldIns = document.getElementById('stInsightCard'); if (oldIns && oldIns.parentNode) oldIns.parentNode.removeChild(oldIns);
    var insWrap = document.createElement('div'); insWrap.id = 'stInsightCard'; insWrap.innerHTML = insHtml;
    sideEl.appendChild(insWrap);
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
  function kindLabel(k) { return k === 'reading' ? '阅读稿' : k === 'dialogue' ? '演绎稿' : k === 'book' ? '电子书' : '对话'; }
  function libItem(id) { for (var i = 0; i < D.library.length; i++) if (String(D.library[i].id) === String(id)) return D.library[i]; return null; }
  function artCounts(a) {
    var c = a && a.counts || {};
    if (a && a.kind === 'dialogue') return [c.character_count != null ? c.character_count + ' 位角色' : '', c.line_count != null ? c.line_count + ' 句对白' : ''].filter(Boolean);
    return [c.paragraph_count != null ? c.paragraph_count + ' 段' : '', c.sentence_count != null ? c.sentence_count + ' 句' : '', c.char_count != null ? '约 ' + Math.max(1, Math.round(c.char_count / 180)) + ' 分钟' : ''].filter(Boolean);
  }
  function fmtDate(s) { return String(s || '').slice(0, 10); }
  function artCardHtml(a) {
    var counts = artCounts(a);
    var isTalk = a.kind === 'dialogue';
    return '<article class="v5-book v5-book-art">' +
      '<div class="v5-cover-wrap">' + v5ArtCoverHtml(a) + '</div>' +
      '<div class="v5-book-body"><div class="v5-tags"><span class="v5-kind">' + kindLabel(a.kind) + '</span>' + (a.level ? '<span>' + esc(a.level) + '</span>' : '') + (a.course_name ? '<span>' + esc(a.course_name) + '</span>' : '') + '<span class="v5-tag-soft">第 ' + esc(a.version || 1) + ' 版</span></div>' +
      '<h3>' + esc(a.title || '未命名') + '</h3>' + (a.title_zh ? '<p class="v5-book-zh">' + esc(a.title_zh) + '</p>' : '') +
      '<p class="v5-book-sum">' + esc(a.summary || a.title_zh || '还没有摘要，打开读读看') + '</p>' +
      '<div class="v5-book-foot"><span class="v5-date">' + esc(counts.join(' · ')) + ' · ' + esc(fmtDate(a.updated_at || a.created_at)) + '</span>' +
      '<div class="v5-book-actions"><button type="button" class="st-more v5-more" data-st="artifact-menu" data-id="' + esc(a.id) + '" title="更多操作" aria-label="更多操作">⋯</button>' +
      '<button type="button" class="v5-del" data-st="delete-artifact" data-id="' + esc(a.id) + '" title="移出书架" aria-label="移出书架">' + icon('trash') + '</button>' +
      '<button type="button" class="v5-link" data-st="' + (isTalk ? 'open-practice' : 'open-reader') + '" data-id="' + esc(a.id) + '">' + (isTalk ? '进入演练' : '开始阅读') + ' ' + icon('arrow') + '</button></div></div></div></article>';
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
        if (D.readerPanel) updateReaderDock();
        ensurePagedLayout();
        // 阅读器 v3.1：纸变长后可上下滚动阅读整页；重新渲染时回到上次的页内位置（翻页/跳页会显式归零）。
        if (D.readerScroll > 0) { D.readerIgnoreScrollUntil = Date.now() + 200; r.scrollTop = D.readerScroll; }
        else { r.scrollTop = 0; }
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

  /* ---------- reader upgrades: 字号行距 / 目录 / 翻页 / 进度 / 懒翻译 ---------- */
  var FONT_STEPS = [15, 17, 19, 22], FONT_NAMES = ['小', '中', '大', '特大'];
  var LINE_STEPS = [1.65, 1.95, 2.25], LINE_NAMES = ['紧凑', '标准', '宽松'];
  // 每页内容量（阅读器 v3.1）：字号、行距、段距、版心宽度完全不变；只决定这一页「纸」有多长。
  // len 是纸长系数（相对阅读区高度）：选得越多纸越长，一页装下的行与段落越多，页数越少。
  var DENSITY = [
    { name: '少', tip: '纸短一点，每页内容少一点', len: 0.72 },
    { name: '适中', tip: '约一屏高', len: 1.00 },
    { name: '多', tip: '纸长一些，每页多装一点（2000 词约 15 页）', len: 1.20 },
    { name: '很多', tip: '纸更长，每页装很多', len: 1.90 },
    { name: '极多', tip: '最长的一页，装下最多内容', len: 2.50 },
  ];
  function loadReaderPrefs() {
    try {
      var p = JSON.parse(localStorage.getItem(LS_READ_PREFS) || '{}') || {};
      D.readerMode = 'paged';
      var f = Number(p.font); D.fontLevel = (p.font !== undefined && p.font !== null && isFinite(f)) ? Math.max(0, Math.min(3, Math.round(f))) : 1;
      var l = Number(p.line); D.lineLevel = (p.line !== undefined && p.line !== null && isFinite(l)) ? Math.max(0, Math.min(2, Math.round(l))) : 1;
      var dz = Number(p.density); D.densityLevel = (p.density !== undefined && p.density !== null && isFinite(dz)) ? Math.max(0, Math.min(4, Math.round(dz))) : 2;
    } catch (_) { D.readerMode = 'paged'; D.fontLevel = 1; D.lineLevel = 1; D.densityLevel = 2; }
  }
  function persistReaderPrefsLocal() { try { localStorage.setItem(LS_READ_PREFS, JSON.stringify({ mode: D.readerMode, font: D.fontLevel, line: D.lineLevel, density: D.densityLevel })); } catch (_) {} }
  var readerPrefsTimer = 0, readerSyncTimer = 0;
  function applyReaderPrefs(p) {
    if (!p || typeof p !== 'object') return false;
    var changed = false;
    if (p.font !== undefined && p.font !== null && isFinite(Number(p.font))) { var f = Math.max(0, Math.min(3, Math.round(Number(p.font)))); if (D.fontLevel !== f) { D.fontLevel = f; changed = true; } }
    if (p.line !== undefined && p.line !== null && isFinite(Number(p.line))) { var l = Math.max(0, Math.min(2, Math.round(Number(p.line)))); if (D.lineLevel !== l) { D.lineLevel = l; changed = true; } }
    if (p.density !== undefined && p.density !== null && isFinite(Number(p.density))) { var dz = Math.max(0, Math.min(4, Math.round(Number(p.density)))); if (D.densityLevel !== dz) { D.densityLevel = dz; changed = true; } }
    return changed;
  }
  async function refreshReaderPrefs() {
    try {
      var r = await api('/reader/state');
      if (r && r.prefs && applyReaderPrefs(r.prefs)) {
        persistReaderPrefsLocal();
        D.pagesFor = '';
        if (D.view === 'reader') renderContent();
      }
    } catch (_) {}
  }
  function saveReaderPrefs() {
    // 本机留一份兜底；同时写入后端数据库 —— 重启程序、换语种都还在。
    persistReaderPrefsLocal();
    if (readerPrefsTimer) clearTimeout(readerPrefsTimer);
    readerPrefsTimer = setTimeout(function () {
      readerPrefsTimer = 0;
      api('/reader/prefs', { method: 'PUT', body: { font: D.fontLevel, line: D.lineLevel, density: D.densityLevel } }).catch(function () {});
    }, 240);
  }
  function currentReaderProgressPayload() {
    var a = D.artifact; if (!a || !isReadArt(a)) return null;
    var its = (D.pages && D.pages[D.pageIndex]) ? pageItemsOf(D.pages[D.pageIndex]) : [];
    var block = its.length ? Number(its[0].pi) || 0 : (Number(D.restoreSection) || 0);
    return { artifact_id: String(a.id), lang: code, version: Number(a.version) || 1, page_index: Math.max(0, Number(D.pageIndex) || 0), block_index: Math.max(0, block), scroll_top: Math.max(0, Math.round(Number(D.readerScroll) || 0)) };
  }
  function syncReaderProgress(immediate, keepalive) {
    if (readerSyncTimer) { clearTimeout(readerSyncTimer); readerSyncTimer = 0; }
    var send = function () {
      var body = currentReaderProgressPayload(); if (!body) return;
      if (keepalive && window.fetch) {
        try { fetch('/api/ai/workbench/reader/progress', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(function () {}); } catch (_) {}
        return;
      }
      api('/reader/progress', { method: 'PUT', body: body }).catch(function () {});
    };
    if (immediate) send(); else readerSyncTimer = setTimeout(function () { readerSyncTimer = 0; send(); }, 320);
  }
  function isReadArt(a) { return !!(a && (a.kind === 'reading' || a.kind === 'book')); }
  function isBookArt(a) { return !!(a && a.book_id && Number(a.chapter_no) > 0); }
  function articleNum(id) { var m = /^legacy-(\d+)$/.exec(String(id || '')); return m ? Number(m[1]) : 0; }
  function bookChaptersOf(a) {
    var out = [];
    (D.library || []).forEach(function (x) { if (x && (x.kind === 'reading' || x.kind === 'book') && x.book_id && a && a.book_id && String(x.book_id) === String(a.book_id) && Number(x.chapter_no) > 0) out.push(x); });
    out.sort(function (x, y) { return Number(x.chapter_no) - Number(y.chapter_no); });
    return out;
  }
  function bookChapterTotal(a) {
    var mx = Math.max(1, Number(a && a.chapter_no) || 1, Number(a && a.total_chapters) || 0);
    bookChaptersOf(a).forEach(function (x) { mx = Math.max(mx, Number(x.chapter_no) || 0); });
    return mx;
  }
  function readerStyleAttr() {
    // 阅读器 v3.1：字号、行距只由字号档与行距档决定；每页内容量档位不再参与字体、行距或间距计算。
    var size = FONT_STEPS[D.fontLevel] || 17, line = LINE_STEPS[D.lineLevel] || 1.95;
    return ' data-density="' + D.densityLevel + '" style="--rd-size:' + size + 'px;--rd-line:' + line + ';"';
  }
  function currentExPts() {
    if (D.selectedSent >= 0 && D.explain && D.explainFor === D.selectedSent && Array.isArray(D.explain.points)) return D.explain.points;
    return null;
  }
  function readerBlocks(a) {
    var d = (a && a.data) || {}, exPts = currentExPts(), idx = 0, blocks = [];
    var paras = Array.isArray(d.paragraphs) ? d.paragraphs : [];
    paras.forEach(function (p) {
      var list = Array.isArray(p) ? p : Array.isArray(p && p.sentences) ? p.sentences : [];
      if (!list.length) return;
      var l = '', r = '', zhN = 0, sentN = 0, firstSent = idx, atoms = [];
      list.forEach(function (s) {
        if (!s || !s.text) return;
        var i = idx++; sentN++;
        var cls = 'rsent' + (D.selectedSent === i ? ' is-selected' : '') + (D.speech === 'playing' && D.speakingIndex === i ? ' is-speaking' : '');
        var pts = i === D.selectedSent ? exPts : null;
        var lText = sentenceTokenHtml(s.text, pts, 'spans', i, 'main');
        var zhRaw = s && s.zh ? String(s.zh).trim() : '';
        if (zhRaw) zhN++;
        var rText = zhRaw ? (pts ? markedSentence(s.zh, pts, 'zh_spans') : esc(s.zh)) : '<span class="st-notrans">暂无译文</span>';
        var atomL = '<span class="' + cls + '" data-rsent="' + i + '" tabindex="0">' + lText + '</span> ';
        var atomR = '<span class="' + cls + ' rsent-zh" data-rsent="' + i + '" tabindex="0">' + rText + '</span> ';
        atoms.push({ l: atomL, r: atomR });
        l += atomL; r += atomR;
      });
      if (!l.trim()) return;
      var partial = zhN > 0 && zhN < sentN;
      var pi = blocks.length;
      blocks.push({
        pi: pi, left: '<p class="rpara" data-pi="' + pi + '">' + l.trim() + '</p>',
        right: '<p class="rpara rpara-zh' + (partial ? ' is-misalign' : '') + '" data-pi="' + pi + '">' + r.trim() + (partial ? ' <span class="st-misalign-tag">待校对</span>' : '') + '</p>',
        sentN: sentN, zhN: zhN, firstSent: firstSent, sentCount: idx - firstSent, partial: partial, atoms: atoms, pending: zhN === 0
      });
    });
    var withZh = 0, totalSent = 0, partialCount = 0;
    blocks.forEach(function (b) { withZh += b.zhN; totalSent += b.sentN; if (b.partial) partialCount++; });
    return { blocks: blocks, totalSent: totalSent, withZh: withZh, partialCount: partialCount, untranslated: totalSent > 0 && withZh === 0 };
  }
  function readerProgress(a) {
    var isBook = isBookArt(a);
    var total = isBook ? bookChapterTotal(a) : 1;
    var ch = isBook ? Math.max(1, Number(a.chapter_no) || 1) : 1;
    var ratio = 0, section = 0;
    if (D.readerMode === 'paged' && D.pages && D.pages.length) {
      ratio = D.pages.length <= 1 ? 1 : Math.min(1, Math.max(0, D.pageIndex / (D.pages.length - 1)));
      var pg0 = D.pages[Math.min(D.pageIndex, D.pages.length - 1)];
      var its0 = (pg0 && pg0.items) || [];
      section = (its0.length && its0[0].pi) || 0;
    } else {
      var r = $('.st-reader-scroll');
      var max = r ? Math.max(1, r.scrollHeight - r.clientHeight) : 1;
      ratio = r ? Math.min(1, Math.max(0, r.scrollTop / max)) : 0;
      var bl = readerBlocks(a).blocks.length;
      section = Math.round(ratio * Math.max(0, bl - 1));
    }
    var pct = Math.max(0, Math.min(100, Math.round(((ch - 1) + ratio) / Math.max(1, total) * 100)));
    if (ch >= total && ratio >= 0.999) pct = 100;
    return { chapter: ch, total: total, ratio: ratio, pct: pct, section: section, isBook: isBook };
  }
  var bookProgressTimer = 0, lastBookSaved = '';
  function flushBookProgress(immediate) {
    if (bookProgressTimer) { clearTimeout(bookProgressTimer); bookProgressTimer = 0; }
    var a = D.artifact;
    if (D.view !== 'reader' || !isBookArt(a)) return;
    var p = readerProgress(a);
    var lastId = articleNum(a.id);
    if (!lastId) lastId = Number(a.last_article_id) || 0;
    var body = { chapter: p.chapter, section: p.section, pct: p.pct, last_article_id: lastId };
    syncReaderProgress(!!immediate);
    var sig = String(a.book_id) + '|' + JSON.stringify(body);
    var bk = bookById(a.book_id);
    if (bk) { bk.progress = { chapter: p.chapter, section: p.section, pct: p.pct }; if (lastId) bk.last_article_id = lastId; }
    if (sig === lastBookSaved) return;
    lastBookSaved = sig;
    api('/books/' + encodeURIComponent(a.book_id) + '/progress', { method: 'PUT', body: body }).catch(function () { lastBookSaved = ''; });
  }
  function scheduleBookProgress() {
    if (!isBookArt(D.artifact) || D.view !== 'reader') return;
    if (bookProgressTimer) clearTimeout(bookProgressTimer);
    bookProgressTimer = setTimeout(function () { bookProgressTimer = 0; flushBookProgress(false); }, 900);
  }
  function pagedKey(a) { var dz = DENSITY[D.densityLevel] || DENSITY[2]; return [a.id, a.version || 1, D.mode, D.fontLevel, D.lineLevel, D.densityLevel, dz.len].join('|'); }
  function pageItemsOf(page) { return (page && page.items) || []; }
  function pageHasBlock(page, pi) { var its = pageItemsOf(page); for (var i = 0; i < its.length; i++) { if (Number(its[i].pi) === Number(pi)) return true; } return false; }
  function readerPageTitleHtml(a) {
    var isBook = isBookArt(a);
    var tag = isBook ? ('CHAPTER ' + esc(String(a.chapter_no || 1).padStart(2, '0')) + ' / ' + esc(String(bookChapterTotal(a)).padStart(2, '0'))) : 'READING';
    var title = isBook ? (a.chapter_title || a.title || '') : (a.title || 'Reading');
    return '<span class="st-paged-tag">' + tag + '</span><b class="st-paged-title">' + esc(title) + '</b>';
  }
  function ensurePagedLayout() {
    if (D.view !== 'reader') return;
    var a = D.artifact; if (!a || !isReadArt(a)) return;
    var orig = $('#stPagedOrig'), paper = $('#stPagedPaper'), r = $('.st-reader-scroll'), cols = $('#stPagedCols');
    if (!orig || !paper || !r || !cols) return;
    var info = readerBlocks(a);
    var blocks = info.blocks;
    if (!blocks.length) { var fe0 = $('#stPagedFoot'); if (fe0) fe0.innerHTML = ''; return; }
    r.classList.add('is-paged-scroll');
    // 阅读器 v4：每页一张固定排版的「纸」，纸的长短由每页内容量档位决定；字号/行距/段距/版心宽度完全不变。
    // 分页单位是「段落对」：同一段的中文与英文作为一个整体（同段首行对齐），一页装若干整段，不拆散、不逐句硬对齐。
    // 基准高度取整个阅读器的可用高度（.studio 不受右侧精讲/设置面板开合影响）。
    var stRoot = $('.studio');
    var baseH = (stRoot && stRoot.clientHeight) ? stRoot.clientHeight : (window.innerHeight || 720);
    var dzNow = DENSITY[D.densityLevel] || DENSITY[2];
    var paperH = Math.max(300, Math.round(baseH * (Number(dzNow.len) || 1)));
    paper.style.height = paperH + 'px';
    var avail = Math.floor(cols.clientHeight);
    if (avail < 80) avail = Math.max(160, paperH - 160);
    var wCols = Math.floor(cols.clientWidth || 0);
    var origOnly = D.mode === 'orig';
    var key = pagedKey(a) + '|' + wCols + '|' + avail + '|' + paperH + '|' + (origOnly ? 'o' : 'p');
    if (D.pagesFor !== key || !D.pages || !D.pages.length) {
      var probe = null;
      try {
        if (wCols < 160) { D.pagesFor = ''; return; }
        var pairHtml = function (pi) {
          var b = blocks[pi], at = b.atoms || [], lo = '', ro = '';
          for (var k = 0; k < at.length; k++) { lo += at[k].l; ro += at[k].r; }
          var left = '<p class="rpara rpara-src" data-pi="' + pi + '">' + lo.trim() + '</p>';
          var right = origOnly ? '' : '<p class="rpara rpara-zh' + (b.partial ? ' is-misalign' : '') + '" data-pi="' + pi + '">' + ro.trim() + (b.partial ? ' <span class="st-misalign-tag">待校对</span>' : '') + '</p>';
          return '<div class="st-pair" data-pi="' + pi + '">' + left + right + '</div>';
        };
        probe = document.createElement('div');
        probe.className = 'st-paged-probe';
        probe.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;z-index:-1;width:' + wCols + 'px;';
        var probePairs = document.createElement('div');
        probePairs.className = 'st-pairs st-prose' + (origOnly ? ' only-orig' : '');
        probe.appendChild(probePairs);
        r.appendChild(probe);
        var heights = [];
        for (var pi0 = 0; pi0 < blocks.length; pi0++) {
          probePairs.innerHTML = pairHtml(pi0);
          heights.push(Math.ceil(probePairs.getBoundingClientRect().height || 0));
        }
        if (probe.parentNode) probe.parentNode.removeChild(probe);
        probe = null;
        var pages = [], cur = [], used = 0;
        var flushPage = function () { if (cur.length) { pages.push({ items: cur }); cur = []; used = 0; } };
        for (var pi = 0; pi < blocks.length; pi++) {
          var h = heights[pi] || 0, to = (blocks[pi].atoms || []).length;
          if (!cur.length) {
            if (h > avail - 2) { pages.push({ items: [{ pi: pi, from: 0, to: to }], tall: true }); continue; }
            cur.push({ pi: pi, from: 0, to: to }); used = h;
          } else if (used + h <= avail - 2) {
            cur.push({ pi: pi, from: 0, to: to }); used += h;
          } else { flushPage(); pi--; }
        }
        flushPage();
        if (!pages.length) throw new Error('empty pages');
        var prevPos = null;
        if (D.pagesFor && D.pages && D.pages.length && D.pageIndex < D.pages.length) {
          var pa = pageItemsOf(D.pages[D.pageIndex]);
          if (pa.length) prevPos = { pi: pa[0].pi };
        }
        var target = D.restoreSection != null ? Number(D.restoreSection) : null;
        if (D.restoreSection != null) D.restoreSection = null;
        var targetPage = D.restorePage != null ? Number(D.restorePage) : null;
        if (D.restorePage != null) D.restorePage = null;
        D.pages = pages; D.pageCount = pages.length; D.pagesFor = key; D.pageIndex = 0; D.pagedWarn = '';
        // 精讲打开：定位到选中句所在段落的那一页（并保持后续页内滚动可见）
        var expBlock = -1;
        if (D.readerPanel === 'explain' && D.selectedSent >= 0) {
          for (var eb = 0; eb < blocks.length; eb++) { if (D.selectedSent >= blocks[eb].firstSent && D.selectedSent < blocks[eb].firstSent + blocks[eb].sentCount) { expBlock = eb; break; } }
        }
        if (expBlock >= 0) {
          for (var pe = 0; pe < pages.length; pe++) { if (pageHasBlock(pages[pe], expBlock)) { D.pageIndex = pe; break; } }
        } else if (target != null && isFinite(target)) {
          var usedPage = false;
          if (targetPage != null && isFinite(targetPage) && targetPage >= 0 && targetPage < pages.length) {
            var itsAt = pageItemsOf(pages[targetPage]);
            if (itsAt.length && Number(itsAt[0].pi) === target) { D.pageIndex = targetPage; usedPage = true; }
          }
          if (!usedPage) { for (var q = 0; q < pages.length; q++) { if (pageHasBlock(pages[q], target)) { D.pageIndex = q; break; } } }
        } else if (targetPage != null && isFinite(targetPage)) {
          D.pageIndex = Math.max(0, Math.min(pages.length - 1, Math.round(targetPage)));
        } else if (prevPos) {
          var located = -1;
          for (var q3 = 0; q3 < pages.length; q3++) { if (pageHasBlock(pages[q3], prevPos.pi)) { located = q3; break; } }
          if (located < 0) located = 0;
          D.pageIndex = located;
        }
      } catch (e) {
        if (probe && probe.parentNode) probe.parentNode.removeChild(probe);
        var fb = [];
        blocks.forEach(function (b, i) { fb.push({ items: [{ pi: i, from: 0, to: (b.atoms || []).length }] }); });
        D.pages = fb; D.pageCount = fb.length; D.pagesFor = key; D.pageIndex = 0; D.restoreSection = null;
        D.pagedWarn = '分页按段落显示；翻页仍可正常使用。';
      }
    }
    if (!D.pages || !D.pages.length) return;
    if (D.pageIndex < 0) D.pageIndex = 0;
    if (D.pageIndex > D.pages.length - 1) D.pageIndex = D.pages.length - 1;
    paintPagedReader();
    syncReaderProgress(false);
  }
  function paintPagedReader(dir) {
    if (D.view !== 'reader' || !D.pages || !D.pages.length) return;
    var a = D.artifact; if (!a) return;
    var blocks = readerBlocks(a).blocks;
    var n = D.pages.length, idx = Math.max(0, Math.min(n - 1, D.pageIndex));
    D.pageIndex = idx;
    var page = D.pages[idx];
    var origOnly = D.mode === 'orig';
    var html = '';
    pageItemsOf(page).forEach(function (it) {
      var b = blocks[it.pi]; if (!b || !b.atoms) return;
      var lo = '', ro = '';
      for (var k = it.from; k < it.to && k < b.atoms.length; k++) { lo += b.atoms[k].l; ro += b.atoms[k].r; }
      if (!lo.replace(/<[^>]*>/g, '').trim()) return;
      var leftHtml = '<p class="rpara rpara-src" data-pi="' + it.pi + '">' + lo.trim() + '</p>';
      var rightHtml = origOnly ? '' : '<p class="rpara rpara-zh' + (b.partial ? ' is-misalign' : '') + '" data-pi="' + it.pi + '">' + ro.trim() + (b.partial ? ' <span class="st-misalign-tag">待校对</span>' : '') + '</p>';
      html += '<div class="st-pair" data-pi="' + it.pi + '">' + leftHtml + rightHtml + '</div>';
    });
    var o = $('#stPagedOrig');
    if (o) {
      o.className = 'st-pairs st-prose' + (origOnly ? ' only-orig' : '');
      o.innerHTML = html || '<p class="rpara st-muted">（这一页没有可显示的原文）</p>';
    }
    var paper = $('#stPagedPaper');
    if (paper) { paper.classList.toggle('is-tall-page', !!(page && page.tall)); }
    var foot = $('#stPagedFoot');
    if (foot) {
      var jump = D.pagerOpen
        ? '<span class="st-page-jump"><input id="stPageInput" type="number" inputmode="numeric" min="1" max="' + n + '" value="' + (idx + 1) + '" aria-label="跳转到第几页" autocomplete="off"><button type="button" class="st-page-btn st-page-go" data-st="reader-page-go">跳转</button></span>'
        : '<button type="button" class="st-page-no" data-st="reader-page-jump" title="点击输入页码跳转" aria-label="第 ' + (idx + 1) + ' / ' + n + ' 页，点击可跳转页码">第 ' + (idx + 1) + ' / ' + n + ' 页</button>';
      foot.innerHTML = '<button type="button" class="st-page-btn" data-st="reader-page-prev"' + (idx <= 0 ? ' disabled' : '') + '>‹ 上一页</button>' + jump + '<button type="button" class="st-page-btn" data-st="reader-page-next"' + (idx >= n - 1 ? ' disabled' : '') + '>下一页 ›</button>';
    }
    var wrap = $('#stPagedWrap');
    if (wrap) { wrap.classList.toggle('is-single', n <= 1); wrap.classList.toggle('at-first', idx <= 0); wrap.classList.toggle('at-last', idx >= n - 1); }
    if (paper && dir) {
      paper.classList.remove('is-turn-next', 'is-turn-prev');
      void paper.offsetWidth;
      paper.classList.add(dir === 'next' ? 'is-turn-next' : 'is-turn-prev');
    }
    updateReaderProgressUi();
    updateReaderDock();
  }
  function turnPage(delta) {
    if (D.view !== 'reader' || !D.pages || !D.pages.length) return false;
    var next = D.pageIndex + delta;
    if (next < 0 || next > D.pages.length - 1) return false;
    D.pageIndex = next;
    closeReaderPanelsState();
    paintPagedReader(delta > 0 ? 'next' : 'prev');
    D.readerScroll = 0; D.readerIgnoreScrollUntil = Date.now() + 120;
    var r = $('.st-reader-scroll'); if (r) r.scrollTop = 0;
    if (isBookArt(D.artifact)) scheduleBookProgress(); else saveReaderPos();
    syncReaderProgress(false);
    return true;
  }
  function gotoPage(value) {
    if (D.view !== 'reader' || !D.pages || !D.pages.length) return false;
    var target = Math.round(Number(value));
    if (!isFinite(target)) return false;
    target = Math.max(1, Math.min(D.pages.length, target)) - 1;
    var dir = target > D.pageIndex ? 'next' : target < D.pageIndex ? 'prev' : '';
    D.pageIndex = target;
    closeReaderPanelsState();
    paintPagedReader(dir);
    D.readerScroll = 0; D.readerIgnoreScrollUntil = Date.now() + 120;
    var r = $('.st-reader-scroll'); if (r) r.scrollTop = 0;
    if (isBookArt(D.artifact)) scheduleBookProgress(); else saveReaderPos();
    syncReaderProgress(false);
    return true;
  }
  function updateReaderProgressUi() {
    var a = D.artifact; if (!a || !isBookArt(a)) return;
    var p = readerProgress(a);
    var bar = $('#stReadBar'); if (bar) bar.style.width = p.pct + '%';
    var pctEl = $('#stReadPct'); if (pctEl) pctEl.textContent = '第 ' + p.chapter + ' / ' + p.total + ' 章 · ' + p.pct + '%';
    var dots = document.querySelectorAll('.st-chapter-strip .st-ch-dot');
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('is-on', String(dots[i].getAttribute('data-id')) === String(a.id));
  }
  function readerTocStep(n) {
    if (n <= 3) return 1;
    if (n <= 9) return 2;
    if (n <= 60) return 4;
    return 6;
  }
  function readerTocGroups(a) {
    var info = readerBlocks(a), blocks = info.blocks || [], sents = readingSentences(a);
    var out = [], step = readerTocStep(blocks.length);
    for (var i = 0; i < blocks.length; i += step) {
      var end = Math.min(blocks.length, i + step);
      var first = sents[blocks[i].firstSent] || {};
      var txt = String(first.text || '').replace(/\s+/g, ' ').trim();
      out.push({ index: i, from: i + 1, to: end, pi: blocks[i].pi != null ? Number(blocks[i].pi) : i, preview: txt.slice(0, 16) });
    }
    return out;
  }
  function readerTocHtml(a) {
    if (D.readerPanel !== 'toc') return '';
    var isBook = isBookArt(a);
    var chapters = isBook ? bookChaptersOf(a) : [];
    var groups = isBook ? [] : readerTocGroups(a);
    var step = isBook ? 0 : readerTocStep((readerBlocks(a).blocks || []).length);
    var inner = '';
    if (isBook) {
      if (!chapters.length) {
        if (!D.libLoaded && !D.libError) inner = '<div class="st-toc-empty"><span class="spinner"></span><p>正在读取目录…</p></div>';
        else if (D.libError) inner = '<div class="st-toc-empty"><b>目录加载失败</b><p>正文还可以继续读。</p><button type="button" class="btn btn--sm" data-st="reader-toc-retry">重试</button></div>';
        else inner = '<div class="st-toc-empty"><b>本文无章节</b><p>这是一篇单篇短文，没有章节目录。</p></div>';
      } else {
        inner = '<div class="st-toc-list">' + chapters.map(function (x) {
          var on = String(x.id) === String(a.id);
          return '<button type="button" class="st-toc-item' + (on ? ' is-on' : '') + '" data-st="chapter-jump" data-id="' + esc(x.id) + '"' + (on ? ' aria-current="true"' : '') + '><span class="st-toc-no">' + esc(x.chapter_no) + '</span><span class="st-toc-tt">' + esc(x.title || '未命名章节') + '</span></button>';
        }).join('') + '</div>';
      }
    } else if (!groups.length) {
      inner = '<div class="st-toc-empty"><b>暂无可列出的段落</b><p>这篇长文没有可显示的正文。</p></div>';
    } else {
      var curIts = (D.pages && D.pages[D.pageIndex]) ? pageItemsOf(D.pages[D.pageIndex]) : []; var curBlock = curIts.length ? Number(curIts[0].pi) : -1;
      inner = '<div class="st-toc-list">' + groups.map(function (g, i) {
        var on = curBlock >= g.index && curBlock < g.index + step;
        return '<button type="button" class="st-toc-item' + (on ? ' is-on' : '') + '" data-st="reader-toc-group" data-index="' + i + '"' + (on ? ' aria-current="true"' : '') + '><span class="st-toc-no">' + g.from + '–' + g.to + '</span><span class="st-toc-tt">第 ' + g.from + '–' + g.to + ' 段' + (g.preview ? '<small>' + esc(g.preview) + '…</small>' : '') + '</span></button>';
      }).join('') + '</div>';
    }
    var countHtml = isBook ? ('共 ' + esc(chapters.length || (Number(a.chapter_no) || 1)) + ' 章') : ('共 ' + groups.length + ' 节 · 每节 ' + step + ' 段');
    return '<section class="st-toc st-dock-panel" role="region" aria-label="目录"><div class="st-toc-head"><b>目录</b><small>' + countHtml + '</small><button type="button" class="st-panel-x" data-st="reader-panel-close" aria-label="关闭目录">×</button></div>' + inner + '</section>';
  }
  function jumpReaderSection(index) {
    var a = D.artifact; if (!a || !isReadArt(a) || isBookArt(a)) return;
    var groups = readerTocGroups(a), g = groups[Number(index)];
    if (!g) { closeReaderPanelsState(); renderContent(); return; }
    closeReaderPanelsState();
    if (D.pages && D.pages.length) {
      var found = -1;
      for (var p = 0; p < D.pages.length; p++) { if (pageHasBlock(D.pages[p], g.index)) { found = p; break; } }
      if (found >= 0) D.pageIndex = found;
    } else {
      D.restoreSection = g.index;
    }
    renderContent();
    saveReaderPos();
  }
  function readerFontPanelHtml() {
    if (D.readerPanel !== 'font') return '';
    var f = FONT_STEPS.map(function (px, i) { return '<button type="button" class="st-seg' + (D.fontLevel === i ? ' is-on' : '') + '" data-st="reader-font" data-level="' + i + '" aria-pressed="' + (D.fontLevel === i) + '">' + FONT_NAMES[i] + '<small>' + px + '</small></button>'; }).join('');
    var l = LINE_STEPS.map(function (v, i) { return '<button type="button" class="st-seg' + (D.lineLevel === i ? ' is-on' : '') + '" data-st="reader-line" data-level="' + i + '" aria-pressed="' + (D.lineLevel === i) + '">' + LINE_NAMES[i] + '</button>'; }).join('');
    var dn = DENSITY.map(function (dz, i) { return '<button type="button" class="st-seg' + (D.densityLevel === i ? ' is-on' : '') + '" data-st="reader-density" data-level="' + i + '" aria-pressed="' + (D.densityLevel === i) + '" title="' + esc(dz.tip) + '">' + esc(dz.name) + '</button>'; }).join('');
    return '<div class="st-font-pop st-dock-panel" role="region" aria-label="阅读设置"><div class="st-font-pop-head"><b>阅读设置</b><small>自动保存 · 所有语种通用</small></div><div class="st-font-row"><span class="st-font-label">字号</span><div class="st-font-segs">' + f + '</div></div><div class="st-font-row"><span class="st-font-label">行距</span><div class="st-font-segs">' + l + '</div></div><div class="st-font-row"><span class="st-font-label">每页</span><div class="st-font-segs">' + dn + '</div></div><div class="st-font-foot"><small>纸更长、每页装更多；字号和行距不变</small><button type="button" class="st-panel-x" data-st="reader-panel-close">收起</button></div></div>';
  }
  // 阅读器 v3.1：精讲 / 设置 / 目录都在阅读区下方的停靠栏里，与正文上下排布、不遮挡、不挤压正文版心（宽度与分页都不变）。
  function readerDockHtml(a) {
    var panel = D.readerPanel, inner = '';
    if (!panel || !a) return '';
    if (panel === 'toc') inner = readerTocHtml(a);
    else if (panel === 'font') inner = readerFontPanelHtml();
    else if (panel === 'explain') {
      var sents = readingSentences(a), s = sents[D.selectedSent];
      if (!(D.selectedSent >= 0) || !s) return '';
      inner = '<div class="st-explain-dock" role="region" aria-label="本句精讲">' + sentDetail(s) + '</div>';
    }
    if (!inner) return '';
    return '<div class="st-reader-dock" id="stReaderDock">' + inner + '</div>';
  }
  function updateReaderDock() {
    if (D.view !== 'reader') return;
    var shell = $('.st-reader-shell'); if (!shell) return;
    var old = $('#stReaderDock'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var a = D.artifact;
    var html = a ? readerDockHtml(a) : '';
    // 阅读器 v5（主人反馈）：精讲固定停靠右侧（正文让出宽度重排，不遮挡、不再落到底部横条）；
    // 只有窄屏（<900px，CSS 媒体查询同样会切回上下排布）才回到底部；目录/设置沿用 v4 的宽屏判定。
    var wantBottom = D.readerPanel === 'explain' ? window.innerWidth < 900 : shell.clientWidth < 1360;
    shell.classList.toggle('is-dock-bottom', !!html && wantBottom);
    shell.classList.toggle('is-dock-right', !!html && !wantBottom);
    if (html) shell.insertAdjacentHTML('beforeend', html);
    shell.classList.toggle('has-dock', !!html);
  }
  function readerStripHtml(a) {
    if (!isBookArt(a)) return '';
    var chapters = bookChaptersOf(a);
    if (chapters.length < 2) return '';
    var pos = -1;
    chapters.forEach(function (x, i) { if (String(x.id) === String(a.id)) pos = i; });
    var prev = pos > 0 ? chapters[pos - 1] : null, next = pos >= 0 && pos < chapters.length - 1 ? chapters[pos + 1] : null;
    return '<div class="st-chapter-strip" role="navigation" aria-label="章节"><button type="button" class="st-ch-prev" data-st="chapter-jump" data-id="' + esc(prev ? prev.id : '') + '"' + (prev ? '' : ' disabled') + '>‹ 上一章</button>' +
      chapters.map(function (x) { return '<button type="button" class="st-ch-dot' + (String(x.id) === String(a.id) ? ' is-on' : '') + '" data-st="chapter-jump" data-id="' + esc(x.id) + '" title="' + esc(x.title || ('第 ' + x.chapter_no + ' 章')) + '"' + (String(x.id) === String(a.id) ? ' aria-current="true"' : '') + '>' + esc(x.chapter_no) + '</button>'; }).join('') +
      '<button type="button" class="st-ch-next" data-st="chapter-jump" data-id="' + esc(next ? next.id : '') + '"' + (next ? '' : ' disabled') + '>下一章 ›</button></div>';
  }
  function jumpReaderChapter(id) {
    var a = D.artifact; if (!a || !isBookArt(a)) return;
    if (!id || String(id) === String(a.id)) { D.readerPanel = ''; renderContent(); return; }
    var was = D.speech === 'playing';
    flushBookProgress(true);
    D.readerPanel = '';
    openReader(id).then(function () {
      if (was && D.view === 'reader' && D.artifact && String(D.artifact.id) === String(id)) {
        var n = readingSentences(D.artifact).length;
        if (n) speakReading(0, n - 1, 'all');
      }
    });
  }
  function readerNoteHtml(a, info) {
    var out = D.pagedWarn ? '<div class="st-reader-note st-reader-warn">' + esc(D.pagedWarn) + '</div>' : '';
    if (D.mode === 'bi' && isBookArt(a) && info) {
      if (info.untranslated) {
        out += '<div class="st-reader-note st-notrans-banner"><span>这一章还没有译文，原文已按正常排版显示。</span><button type="button" class="btn btn--sm btn--gold" data-st="reader-translate"' + (D.translating ? ' disabled' : '') + '>' + (D.translating ? '正在翻译本章…' : '翻译本章') + '</button>' + (D.translateErr ? '<small class="st-inline-error">' + esc(D.translateErr) + '</small>' : '') + '</div>';
      } else if (info.partialCount > 0) {
        out += '<div class="st-reader-note"><span>本章有 ' + info.partialCount + ' 处译文对不齐，已标注「待校对」。</span></div>';
      }
    }
    var curLevel = (course() || {}).aiLevel || '';
    if (a.level && /^[ABC]\d/.test(a.level) && curLevel && a.level !== curLevel) {
      out += '<div class="st-reader-note st-level-hint"><span>这篇稿子的难度是 ' + esc(a.level) + '，与你当前阶段 ' + esc(curLevel) + ' 不太一样，可以按需阅读。</span></div>';
    }
    return out;
  }
  async function translateCurrentChapter() {
    var a = D.artifact; if (!a || !isBookArt(a) || D.translating) return;
    if (!D.status || !D.status.ready) { toast('还没有配置 AI 模型，请先在设置里配置', true); openConfig(); return; }
    D.translating = true; D.translateErr = ''; renderContent();
    try {
      var r = await api('/artifacts/' + encodeURIComponent(a.id) + '/translate', { method: 'POST', body: {} });
      if (r && r.artifact) D.artifact = r.artifact; else D.artifact = await api('/artifacts/' + encodeURIComponent(a.id));
      D.pagesFor = ''; D.pages = null;
      toast('本章翻译好了');
    } catch (e) { D.translateErr = extractErr(e); toast('翻译失败：' + extractErr(e), true); }
    D.translating = false; renderContent();
  }
  var pagedResizeTimer = 0;
  window.addEventListener('resize', function () {
    if (D.view !== 'reader') return;
    clearTimeout(pagedResizeTimer);
    pagedResizeTimer = setTimeout(function () {
      if (D.view !== 'reader') return;
      if (D.readerPanel) updateReaderDock();
      ensurePagedLayout();
    }, 160);
  });
  window.addEventListener('pagehide', function () { try { flushBookProgress(true); syncReaderProgress(true, true); } catch (_) {} });

  function readyBlock() {
    var st = D.status || {};
    if (st.ready) return '';
    if (D.statusBusy) return '<div class="st-notice"><span class="spinner"></span> 正在检查本机 AI 接入状态…</div>';
    return '<div class="st-needcfg" role="status"><span class="st-needcfg-ico">' + icon('gear') + '</span><div><b>需要先接入你自己的 AI</b><p>' + esc(D.statusError || st.error || '当前还没有可用的 AI 接口。填写你的 OpenAI 兼容接口与密钥（只保存在本机）后即可对话、生成文章和情景演练。') + '</p><button type="button" class="btn btn--gold" data-st="open-config">配置 AI 接口</button></div></div>';
  }
  function fmtSize(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }
  /* 对话式电子书上传：解析草稿卡（待确认 / 已入库）。未确认前不写入书架。 */
  function draftCardHtml(d) {
    if (!d) return '';
    var status = String(d.status || 'pending');
    if (status === 'discarded' || status === 'superseded') return '';
    var outline = d.outline || [];
    var shown = outline.slice(0, 12);
    var rows = shown.map(function (c) {
      return '<li><span class="st-draft-no">' + esc(c.no) + '</span><span class="st-draft-ch"><b>' + esc(c.title || '未命名') + '</b>' +
        (c.preview ? '<small>' + esc(c.preview) + '</small>' : '') + '</span><span class="st-draft-n">约 ' + esc(c.char_count == null ? 0 : c.char_count) + ' 字</span></li>';
    }).join('');
    var more = outline.length > shown.length ? '<div class="st-draft-more">……还有 ' + esc(outline.length - shown.length) + ' 章；完整目录已记录，入库后会全部保留。</div>' : '';
    var warns = (d.warnings || []).map(function (w) { return '<li>' + esc(w.text || '') + '</li>'; }).join('');
    var meta = esc(String(d.file_format || '').toUpperCase()) + ' · ' + esc(fmtSize(d.file_size)) + ' · 解析用时 ' + esc((Number(d.elapsed_ms || 0) / 1000).toFixed(1)) + ' 秒 · 约 ' + esc(d.total_chars || 0) + ' 字';
    var act = '';
    if (status === 'pending') {
      act = '<div class="st-draft-actions"><button type="button" class="btn btn--gold btn--sm" data-st="draft-confirm" data-id="' + esc(d.id) + '">确认按这个入库</button>' +
        '<button type="button" class="btn btn--sm" data-st="draft-discard" data-id="' + esc(d.id) + '">先不入库</button>' +
        '<span class="st-draft-tip">也可以直接告诉我：把第 3、4 章合并 / 只先处理前两章</span></div>';
    } else if (status === 'imported') {
      act = '<div class="st-draft-actions"><span class="st-draft-badge">已入库 · 共 ' + esc(d.chapter_count || 0) + ' 章</span><button type="button" class="btn btn--sm" data-st="nav" data-view="shelf">去书架看看 ' + icon('arrow') + '</button></div>';
    }
    return '<section class="st-draft' + (status === 'imported' ? ' is-done' : '') + '">' +
      '<div class="st-draft-head"><span class="st-draft-kind">电子书草稿</span><b>' + esc(d.title || '未命名电子书') + '</b><small>' + esc(d.filename || '') + ' · ' + meta + '</small></div>' +
      '<ol class="st-draft-list">' + rows + '</ol>' + more +
      (warns ? '<div class="st-draft-warn"><b>我拿不准的地方</b><ul>' + warns + '</ul></div>' : '') +
      (status === 'pending' ? '<div class="st-draft-hint">尚未入库。确认后按上面目录切成 ' + esc(d.chapter_count || 0) + ' 章放进书架；不确认不会写入任何内容，也不会自动翻译或生成封面。</div>' : '') +
      act + '</section>';
  }
  /* 不支持的文件：不假装能读，明确原因 + 可一键复制的转换提示词。 */
  function promptCardHtml(meta) {
    if (!meta || !meta.prompt) return '';
    var key = String(meta.filename || meta.prompt || '');
    var copied = D.promptCopied && D.promptCopied === key;
    return '<section class="st-prompt"><div class="st-prompt-head"><b>这个文件没法直接读</b><small>' + esc(meta.reason || '目前只支持文字版 PDF 和 Word（.docx）') + '</small></div>' +
      '<div class="st-prompt-text">' + esc(meta.prompt) + '</div>' +
      '<div class="st-draft-actions"><button type="button" class="btn btn--sm btn--gold" data-st="copy-prompt" data-key="' + esc(key) + '">' + icon('copy') + (copied ? '已复制' : '复制这段提示词') + '</button><span class="st-draft-tip">发给能看图 / 能转换文档的 AI，转成干净的 PDF 或 .docx 后再传回来</span></div></section>';
  }
  function chatHtml() {
    var s = D.session; var msgs = (s && s.messages) || [];
    var c = course() || {};
    var intro = '';
    if (D.loadingSession) intro = '<div class="st-welcome"><span class="spinner"></span><p>正在读取对话…</p></div>';
    else if (!msgs.length && !D.pendingUserHtml && !D.chatUploadBusy) {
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
      if (m.role === 'user') { var umeta = m.meta || {}; thread += '<div class="st-turn st-me"><div class="st-msg-stack st-msg-stack-me">' + (m.content ? '<div class="st-bubble st-bubble-me">' + esc(m.content).replace(/\n/g, '<br>') + '</div>' : '') + userAttachmentsHtml(umeta.attachments || []) + '</div></div>'; }
      else {
        var meta = m.meta || {}, aid = meta.artifact_id || (m.artifact && m.artifact.id);
        var art = m.artifact || (aid ? libItem(aid) : null);
        if (!art && aid) art = { id: aid, kind: meta.tool === 'dialogue' ? 'dialogue' : 'reading', title: meta.title || '已生成成果', title_zh: meta.title_zh || '', version: meta.version || 1, counts: {} };
        thread += '<div class="st-turn st-ai"><div class="st-avatar">✦</div><div class="st-ai-body"><div class="st-msg-meta">AI ' + esc(c.name || langTitle()) + ' · 搭挡</div><div class="st-bubble st-bubble-ai">' + (m.content ? mdText(m.content) : '') + '</div>' + (m.draft ? draftCardHtml(m.draft) : '') + (meta.prompt ? promptCardHtml(meta) : '') + (meta.image_url ? imageCardHtml(meta) : '') + (art ? toolCardHtml(art, meta) : '') + '</div></div>';
      }
    });
    if (D.busy) {
      if (D.pendingUser || (D.pendingAttachments && D.pendingAttachments.length)) thread += '<div class="st-turn st-me"><div class="st-msg-stack st-msg-stack-me">' + (D.pendingUser ? '<div class="st-bubble st-bubble-me">' + esc(D.pendingUser) + '</div>' : '') + pendingAttachmentsHtml() + '</div></div>';
      thread += '<div class="st-turn st-ai"><div class="st-avatar">✦</div><div class="st-ai-body"><div class="st-bubble st-bubble-ai st-thinking"><span class="spinner"></span>' + esc(D.busyText || '正在理解你的话并整理思路…') + '</div></div></div>';
    }
    if (D.chatUploadBusy) {
      thread += '<div class="st-turn st-me"><div class="st-bubble st-bubble-me">上传文件：' + esc(D.chatUploadName || '文件') + '</div></div>';
      thread += '<div class="st-turn st-ai"><div class="st-avatar">✦</div><div class="st-ai-body"><div class="st-bubble st-bubble-ai st-thinking"><span class="spinner"></span>正在解析文件、识别章节结构…</div></div></div>';
    }
    var err = D.error ? '<div class="st-error" role="alert"><b>这次没有成功</b><span>' + esc(D.error) + '</span>' + (D.retryText ? '<button type="button" class="btn btn--sm" data-st="retry-send">重试</button>' : '') + '</div>' : '';
    var footerNote = D.status && D.status.ready && D.status.channel === 'test' ? '当前为开发测试通道，仅用于开发验证，不代表你的自配模型。' : '内容由你配置的 AI 生成；深空负责对话界面、进度与成果排版。';
    return '<div class="st-chat">' +
      (readyBlock()) +
      '<div class="st-thread" id="stThread" tabindex="-1">' + (intro || '<div class="st-dayline">今天 · AI 搭挡</div>' + thread + err) + '</div>' +
      (intro && (D.busy || D.error) ? '<div class="st-thread-extra">' + (D.busy ? '<div class="st-turn st-me"><div class="st-bubble st-bubble-me">' + esc(D.pendingUser || '') + '</div></div><div class="st-thinking-row"><span class="spinner"></span>' + esc(D.busyText || '正在理解…') + '</div>' : '') + err + '</div>' : (intro ? '' : '')) +
      '<div class="st-composer-wrap"><div class="st-composer' + (D.busy ? ' is-busy' : '') + '">' +
      '<div id="stAttachBar" class="st-attach-bar' + ((D.chatFiles && D.chatFiles.length) ? '' : ' is-empty') + '">' + chatAttachChipsHtml() + '</div>' +
      '<textarea id="stInput" rows="1" maxlength="4000" placeholder="和 AI 接着说，或者让它写文章、出练习、换个练法…" aria-label="给 AI 发消息" ' + (D.busy ? 'disabled' : '') + '>' + esc(D.input) + '</textarea>' +
      '<div class="st-composer-foot"><button type="button" class="st-attach" data-st="upload-chat-file" title="上传电子书（文字版 PDF / Word）。先解析成草稿，和你商量后再入库" ' + (D.chatUploadBusy || D.busy ? 'disabled' : '') + '>' + (D.chatUploadBusy ? '<span class="spinner"></span>正在解析…' : icon('upload') + '上传电子书') + '</button>' + '<button type="button" class="st-attach" data-st="chat-attach-file" title="添加图片或文件（也可以直接在输入框 Ctrl+V 粘贴图片）；图片和文字可以一起发" ' + (D.busy ? 'disabled' : '') + '>' + icon('upload') + '图片/文件</button>' + '<button type="button" class="st-attach st-img-toggle' + (D.wantImage ? ' is-on' : '') + '" data-st="toggle-image" aria-pressed="' + (D.wantImage ? 'true' : 'false') + '" title="生图开关：打开后，你发送的话会让 AI 画成图片（需先在设置里填写生图模型）" ' + (D.busy ? 'disabled' : '') + '>' + icon('picture') + '生图' + (D.wantImage ? ' · 开' : '') + '</button><span class="st-context-pill">' + icon('shield') + '已带入：' + esc(c.name || langTitle()) + (D.pendingArtifactId || (D.session && D.session.active_artifact) ? ' · 当前成果' : '') + '</span><span class="st-key-hint">Enter 发送 · Shift + Enter 换行</span><button type="button" class="st-send" id="stSend" data-st="send" aria-label="发送" ' + (D.busy ? 'disabled' : '') + '>' + (D.busy ? '<span class="spinner"></span>' : '↑') + '</button></div></div><div class="st-fineprint">' + esc(footerNote) + '</div><input type="file" id="stChatBookFile" hidden><input type="file" id="stChatAttachInput" multiple accept="image/png,image/jpeg,image/gif,image/webp,image/bmp,.png,.jpg,.jpeg,.gif,.webp,.bmp,.txt,.md,.pdf,.doc,.docx,.rtf,.csv,.tsv,.json,.epub,.xls,.xlsx,.ppt,.pptx,.zip" hidden></div>' +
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
  function bookById(id) { var out = null; (D.books || []).forEach(function (b) { if (String(b.book_id) === String(id)) out = b; }); return out; }
  function safeCoverUrl(u) { u = String(u || '').trim(); return /^(\/api\/ai\/workbench\/(images|media)\/[A-Za-z0-9._-]+|https?:\/\/[^\s"'<>]+)$/.test(u) ? u : ''; }
  function safeCoverColor(v) { v = String(v || '').trim(); return /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*\))$/.test(v) ? v : ''; }
  function bookCoverHtml(b) {
    var type = String(b.cover_type || 'programmatic'); var val = String(b.cover_value || '');
    var head = '<span>BOOK</span><b>' + esc((b.title || '').slice(0, 12)) + '</b>';
    var fallback = '<div class="st-book-spine">' + head + '</div>';
    if (type === 'custom_color') {
      var color = safeCoverColor(val);
      if (color) return '<div class="st-book-spine st-cover-color" style="background-color:' + color + '">' + head + '</div>';
      return fallback;
    }
    if (type === 'custom_image' || type === 'ai') {
      var src = safeCoverUrl(val);
      if (src) return '<div class="st-book-spine st-cover-img"><img src="' + esc(src) + '" alt="' + esc((b.title || '电子书') + ' 的封面') + '" loading="lazy"></div>';
      return fallback;
    }
    return fallback;
  }
  function imageCardHtml(meta) {
    if (!meta || !meta.image_url) return '';
    var url = safeCoverUrl(meta.image_url);
    if (!url) return '';
    var html = '<figure class="st-genimg"><img src="' + esc(url) + '" alt="AI 生成的图片" loading="lazy">';
    if (meta.image_prompt) html += '<figcaption>画面描述：' + esc(meta.image_prompt) + '</figcaption>';
    if (meta.cover_book_id || meta.cover_folder_id) {
      html += '<div class="st-draft-actions">';
      if (meta.cover_book_id) {
        var b = bookById(meta.cover_book_id);
        var label = esc(meta.cover_book_title || (b && b.title) || '这本书');
        var already = !!(b && b.cover_type === 'ai' && b.cover_value === meta.image_url);
        html += '<button type="button" class="btn btn--sm' + (already ? '' : ' btn--gold') + '" data-st="image-set-cover" data-book-id="' + esc(meta.cover_book_id) + '" data-url="' + esc(url) + '"' + (already || D.coverSaving ? ' disabled' : '') + '>' + (already ? '已是《' + label + '》的封面' : '设为《' + label + '》的封面') + '</button>';
      }
      if (meta.cover_folder_id) {
        var fld = folderById(meta.cover_folder_id);
        var flabel = esc(meta.cover_folder_name || (fld && fld.name) || '这个文件夹');
        var falready = !!(fld && fld.cover_type === 'ai' && fld.cover_value === meta.image_url);
        html += '<button type="button" class="btn btn--sm' + (falready ? '' : ' btn--gold') + '" data-st="image-set-folder-cover" data-folder-id="' + esc(meta.cover_folder_id) + '" data-url="' + esc(url) + '"' + (falready || D.coverSaving ? ' disabled' : '') + '>' + (falready ? '已是『' + flabel + '』的封面' : '设为『' + flabel + '』的封面') + '</button>';
      }
      html += '</div>';
    }
    html += '</figure>';
    return html;
  }
  function folderCoverHtml(f) {
    var type = String(f && f.cover_type || ''); var val = String(f && f.cover_value || '');
    var name = esc((f && f.name) || '文件夹');
    if ((type === 'custom_image' || type === 'ai') && safeCoverUrl(val)) return '<div class="v5-fcover-img"><img src="' + esc(safeCoverUrl(val)) + '" alt="' + name + ' 的封面" loading="lazy"></div>';
    if (type === 'custom_color' && safeCoverColor(val)) return '<div class="v5-fcover-plain" style="background-color:' + safeCoverColor(val) + '"><span>' + name + '</span></div>';
    var initial = String((f && f.name) || '书').trim().slice(0, 1) || '书';
    return '<div class="v5-fcover-plain"><span class="v5-folder-glyph">' + esc(initial) + '</span><span>' + name + '</span></div>';
  }
  function v5BookCoverHtml(b) {
    var type = String(b.cover_type || 'programmatic'); var val = String(b.cover_value || '');
    var title = esc(b.title || '电子书');
    if ((type === 'ai' || type === 'custom_image') && safeCoverUrl(val)) {
      return '<div class="v5-cover v5-cover-img"><img src="' + esc(safeCoverUrl(val)) + '" alt="' + title + ' 的封面" loading="lazy"><span class="v5-cover-tag">' + (type === 'ai' ? 'AI 封面' : '自定义封面') + '</span></div>';
    }
    if (type === 'custom_color' && safeCoverColor(val)) {
      return '<div class="v5-cover v5-cover-color" style="background-color:' + safeCoverColor(val) + '"><span class="v5-cover-tag">自定义封面</span><b>' + title + '</b></div>';
    }
    return '<div class="v5-cover v5-cover-default"><span class="v5-cover-tag">默认书脊</span><span class="v5-cover-book">BOOK</span><b>' + title + '</b><i></i></div>';
  }
  function v5ArtCoverHtml(a) {
    var isTalk = a.kind === 'dialogue';
    return '<div class="v5-cover v5-cover-art' + (isTalk ? ' is-talk' : ' is-read') + '"><span class="v5-cover-tag">' + (isTalk ? '演练稿' : '阅读稿') + '</span><span class="v5-cover-book">' + (isTalk ? 'TALK' : 'READ') + '</span><b>' + esc(a.title || '未命名成果') + '</b><i></i></div>';
  }
  function v5BookCardHtml(b) {
    var p = b.progress || {};
    var pct = Math.max(0, Math.min(100, Number(p.pct) || 0));
    var ch = Number(p.chapter) || 0;
    var pos = pct >= 100 ? '已读完' : (pct > 0 ? (ch > 0 ? '第 ' + ch + ' 章 · ' + pct + '%' : pct + '%') : '未开始');
    var id = esc(b.book_id);
    return '<article class="v5-book">' +
      '<div class="v5-cover-wrap">' + v5BookCoverHtml(b) + '<button type="button" class="v5-cover-edit" data-st="cover-edit-open" data-kind="book" data-id="' + id + '" title="换封面" aria-label="换封面">' + icon('edit') + '</button></div>' +
      '<div class="v5-book-body"><div class="v5-tags"><span class="v5-kind">电子书</span>' + (b.lang ? '<span>' + esc(b.lang) + '</span>' : '') + '<span class="v5-tag-soft">可重读</span></div>' +
      '<h3>' + esc(b.title || '未命名电子书') + '</h3>' +
      '<div class="v5-progress"><div class="v5-prog-row"><span>已读</span><div class="v5-prog-bar"><i style="width:' + pct + '%"></i></div><b>' + esc(pos) + '</b></div></div>' +
      '<div class="v5-book-foot"><span class="v5-date">' + esc(fmtDate(b.updated_at)) + '</span><div class="v5-book-actions">' +
      '<button type="button" class="st-more v5-more" data-st="book-menu" data-id="' + id + '" title="更多操作" aria-label="更多操作">⋯</button>' +
      '<button type="button" class="v5-link" data-st="open-book" data-id="' + id + '">' + (pct > 0 && pct < 100 ? '继续阅读' : '开始阅读') + ' ' + icon('arrow') + '</button>' +
      '</div></div></div></article>';
  }
  function bookCardHtml(b) { return v5BookCardHtml(b); }
  function shelfHtml() {
    var folderId = Number(D.folder || 0);
    var c = D.counts || { all: 0, reading: 0, dialogue: 0 };
    var bookIds = {};
    (D.books || []).forEach(function (b) { bookIds[b.book_id] = 1; });
    var isRep = function (a) { return a.kind === 'book' && !!a.book_id && !!bookIds[a.book_id]; };
    var items = (D.library || []).filter(function (a) {
      if (isRep(a)) return false;
      if (D.filter === 'uncat') return Number(a.folder_id || 0) === 0;
      if (D.filter !== 'all' && a.kind !== D.filter) return false;
      if (folderId && Number(a.folder_id || 0) !== folderId) return false;
      return true;
    });
    var books = (D.books || []).filter(function (b) {
      if (D.filter === 'uncat') return Number(b.folder_id || 0) === 0;
      if (D.filter !== 'all' && D.filter !== 'book') return false;
      if (folderId && Number(b.folder_id || 0) !== folderId) return false;
      return true;
    });
    var fc = { 0: 0 };
    var totalAll = 0;
    (D.library || []).forEach(function (a) { if (isRep(a)) return; totalAll++; var f = Number(a.folder_id || 0); fc[f] = (fc[f] || 0) + 1; });
    (D.books || []).forEach(function (b) { totalAll++; var f = Number(b.folder_id || 0); fc[f] = (fc[f] || 0) + 1; });
    var tabs = [['all', '全部', totalAll], ['reading', '阅读稿', c.reading || 0], ['dialogue', '演绎稿', c.dialogue || 0]];
    if ((D.books || []).length || c.book) tabs.push(['book', '电子书', (D.books || []).length || c.book || 0]);
    tabs.push(['uncat', '未分类', fc[0] || 0]);
    var cards = '';
    if (!D.libLoaded) {
      cards = '<div class="st-shelf-loading"><span class="spinner"></span>正在整理你的书架…</div>';
    } else if (D.libError && !totalAll) {
      cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>书架加载失败</b><p>没能连上本机服务，确认应用还在运行后重试。</p><button type="button" class="btn st-outline-btn" data-st="retry-library">重试</button></div>';
    } else if (!items.length && !books.length) {
      if (folderId) cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>这个文件夹还没有内容</b><p>把成果移进来后，会安静地收在这里。</p><button type="button" class="btn st-outline-btn" data-st="folder-pick" data-id="0">回到全部</button></div>';
      else if (D.filter === 'uncat') cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>没有未分类的成果</b><p>所有成果都已归入文件夹。</p><button type="button" class="btn st-outline-btn" data-st="filter" data-kind="all">回到全部</button></div>';
      else if (totalAll) cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>这一类还没有成果</b><p>换个分类看看，或回 AI 对话里生成新的阅读稿或演绎稿。</p><button type="button" class="btn st-outline-btn" data-st="upload-book">导入电子书（PDF / Word）</button> <button type="button" class="btn btn--gold" data-st="nav" data-view="chat">回 AI 对话里写新文章</button></div>';
      else cards = '<div class="st-empty-books"><div class="st-empty-ico">' + icon('read') + '</div><b>书架还是空的</b><p>回 AI 对话里告诉 AI 你想读什么，生成的文章会安静地收在这里。下次醒来，也能从这里直接打开。</p><button type="button" class="btn st-outline-btn" data-st="upload-book">导入电子书（PDF / Word）</button> <button type="button" class="btn btn--gold" data-st="nav" data-view="chat">回 AI 对话里写新文章</button></div>';
    } else {
      cards = '<div class="v5-grid">' + books.map(bookCardHtml).join('') + items.map(artCardHtml).join('') + '</div>';
    }
    var folderTiles = (D.folders || []).map(function (f) {
      var fid = Number(f.id);
      return '<div class="v5-folder' + (folderId === fid ? ' is-on' : '') + '" role="listitem">' +
        '<button type="button" class="v5-folder-main" data-st="folder-pick" data-id="' + fid + '" title="打开「' + esc(f.name) + '」">' + folderCoverHtml(f) + '<span class="v5-folder-meta"><b>' + esc(f.name) + '</b><small>' + (fc[fid] || 0) + ' 份 · ' + (f.cover_type === 'ai' ? 'AI 封面' : (f.cover_type === 'custom_image' || f.cover_type === 'custom_color') ? '自定义' : '默认书脊') + '</small></span></button>' +
        '<button type="button" class="v5-folder-more" data-st="folder-menu" data-id="' + fid + '" title="文件夹操作" aria-label="文件夹操作">⋯</button></div>';
    }).join('');
    var folderRow = '<section class="v5-folder-row" aria-label="文件夹层格">' + folderTiles +
      '<button type="button" class="v5-folder v5-folder-add-tile" data-st="folder-new"><span class="v5-folder-add-plus">＋</span><span>新建文件夹</span><small>按主题给书分个家</small></button></section>';
    return '<div class="st-shelf v5-shelf">' +
      '<div class="v5-shelf-head"><div><div class="st-eyebrow">MY LIBRARY · 每一本都值得被认真装帧</div><h1>阅读与书架</h1><p>每一份阅读稿、每一本电子书都会自动保存。封面、书名和文件夹，都可以按你的心意整理。</p></div>' +
      '<div class="v5-head-actions">' +
      '<button type="button" class="v5-btn" data-st="media-open">' + icon('picture') + '我的图片 <span class="v5-badge" id="stMediaTotal">' + ((D.mediaCounts && D.mediaCounts.total) || 0) + '</span></button>' +
      '<button type="button" class="v5-btn" data-st="folder-new">＋ 新建文件夹</button>' +
      '<button type="button" class="v5-btn v5-btn-gold" data-st="upload-book"' + (D.bookBusy ? ' disabled' : '') + '>' + (D.bookBusy ? '<span class="spinner"></span> 导入中…' : icon('upload') + '导入电子书') + '</button>' +
      '<button type="button" class="v5-btn v5-btn-ghost" data-st="nav" data-view="chat">' + icon('back') + '回 AI 对话</button></div></div>' +
      '<div class="st-shelf-bar"><div class="st-filter-tabs" role="tablist" aria-label="成果类型">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (D.filter === t[0]) + '" class="st-filter' + (D.filter === t[0] ? ' is-on' : '') + '" data-st="filter" data-kind="' + t[0] + '">' + t[1] + ' <span>' + t[2] + '</span></button>'; }).join('') + '</div><span class="st-shelf-count">' + (items.length + books.length ? '当前语种 · 共 ' + (items.length + books.length) + ' 份' : '') + '</span></div>' +
      folderRow +
      '<div class="v5-sec-head"><b>书籍与阅读稿</b><span>最近更新在前 · 全部都在这里</span></div>' +
      cards +
      '<div class="st-shelf-foot"><span>只保存在本机 · 删除对话或移除书架不会丢掉另一类内容</span><span>' + esc(langTitle()) + ' · 按最近更新排序</span></div></div><input type="file" id="stBookFile" accept=".pdf,.docx" hidden>';
      '<div class="st-shelf-bar"><div class="st-filter-tabs" role="tablist" aria-label="成果类型">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (D.filter === t[0]) + '" class="st-filter' + (D.filter === t[0] ? ' is-on' : '') + '" data-st="filter" data-kind="' + t[0] + '">' + t[1] + ' <span>' + t[2] + '</span></button>'; }).join('') + '</div><span class="st-shelf-count">' + (items.length + books.length ? '当前语种 · 共 ' + (items.length + books.length) + ' 份' : '') + '</span></div>' +
      folderRow + cards + '<div class="st-shelf-foot"><span>只保存在本机 · 删除对话或移除书架不会丢掉另一类内容</span><span>' + esc(langTitle()) + ' · 按最近更新排序</span></div></div><input type="file" id="stBookFile" accept=".pdf,.docx" hidden>';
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
      '<div class="st-wpop__head"><div class="st-wpop__w">' + esc(w) + '</div><button type="button" class="st-wpop__speak" data-st="wordpop-speak" data-w="' + esc(w) + '" title="听这个单词的发音" aria-label="听单词发音">' + icon('speaker') + '<span>发音</span></button></div>' +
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
    if (!isReadArt(a)) return '<div class="st-reader-loading"><p>这份成果不是阅读稿。</p></div>';
    var d = a.data || {}, mode = D.mode, sents = readingSentences(a);
    var info = readerBlocks(a);
    var blocks = info.blocks;
    var isBook = isBookArt(a);
    var chapters = isBook ? bookChaptersOf(a) : [];
    var tocGroups = isBook ? null : readerTocGroups(a);
    var showToc = isBook ? (chapters.length >= 2 || !D.libLoaded || !!D.libError) : (tocGroups.length >= 2);
    var hasEx = D.selectedSent >= 0 && !!sents[D.selectedSent];
    var cs = artCounts(a);
    var paused = D.speech === 'paused';
    var paged = true;
    var prog = isBook ? readerProgress(a) : null;
    var tocBtn = showToc ? '<button type="button" class="st-tts-btn' + (D.readerPanel === 'toc' ? ' is-on' : '') + '" data-st="reader-toc" aria-pressed="' + (D.readerPanel === 'toc') + '">' + icon('read') + '目录</button>' : '';
    var ttsActive = D.speech === 'playing' || paused;
    var topbar = '<div class="st-reader-topbar"><button type="button" class="st-toplink st-imm-hide" data-st="nav" data-view="shelf" title="返回书架">' + icon('back') + '<span>书架</span></button>' +
      '<span class="st-topbar-title st-imm-hide">' + icon('read') + '阅读</span>' +
      tocBtn +
      '<button type="button" class="st-tts-btn' + (D.readerPanel === 'font' ? ' is-on' : '') + '" data-st="reader-font-toggle" aria-pressed="' + (D.readerPanel === 'font') + '" title="阅读设置：字号、行距、每页内容量">Aa</button>' +
      '<button type="button" class="st-tts-btn' + (D.immersive ? ' is-on' : '') + '" data-st="reader-immersive" aria-pressed="' + (D.immersive ? 'true' : 'false') + '" title="沉浸阅读：整个窗口只看文章（Esc 退出）">' + (D.immersive ? '退出全屏' : '全屏') + '</button>' +
      '<span class="st-topbar-spacer"></span>' +
      '<div class="st-mode-switch" role="group" aria-label="语言显示"><button type="button" data-st="reader-mode" data-mode="bi" class="' + (mode === 'bi' ? 'is-on' : '') + '" aria-pressed="' + (mode === 'bi') + '">双语对照</button><button type="button" data-st="reader-mode" data-mode="orig" class="' + (mode === 'orig' ? 'is-on' : '') + '" aria-pressed="' + (mode === 'orig') + '">仅外语</button></div>' +
      '<button type="button" class="st-tts-btn' + (D.speech === 'playing' && D.speakingScope === 'all' ? ' is-on' : '') + '" data-st="reader-speak">' + icon('speaker') + '朗读全文</button>' +
      '<button type="button" class="st-tts-btn' + (paused ? ' is-on' : '') + '" data-st="reader-pause" ' + (ttsActive ? '' : 'hidden ') + (D.speech === 'playing' || paused ? '' : 'disabled') + '>' + (paused ? '继续' : '暂停') + '</button>' +
      '<button type="button" class="st-tts-btn" data-st="reader-stop" ' + (ttsActive ? '' : 'hidden ') + (D.speech === 'idle' ? 'disabled' : '') + '>停止</button>' +
      (a.source === 'legacy' ? '' : '<button type="button" class="st-askmodify st-imm-hide" data-st="ask-modify">' + icon('chat') + ' 回到对话修改</button>') + '</div>';
    var progHtml = isBook ? '<div class="st-read-progress"><div class="st-read-progress-bar"><i id="stReadBar" style="width:' + prog.pct + '%"></i></div><span id="stReadPct">第 ' + prog.chapter + ' / ' + prog.total + ' 章 · ' + prog.pct + '%</span></div>' : '';
    var noteHtml = readerNoteHtml(a, info);
    /* 阅读器 v3.1：目录 / 设置 / 精讲统一交给底部停靠区 readerDockHtml()，不再浮在正文上 */
    var bodyHtml = '';
    if (!blocks.length) {
      bodyHtml = '<div class="st-reader-body"><article class="st-paper"><div class="st-paper-kicker">— &nbsp;READING</div><div class="st-paper-cols"><div class="st-col st-col-orig"><header><h1>' + esc(a.title || 'Reading') + '</h1></header><div class="st-prose"><p class="rpara st-muted">（这篇长文没有可显示的原文）</p></div></div></div></article></div>';
    } else if (paged) {
      bodyHtml = '<div class="st-reader-body"><div class="st-paged-wrap" id="stPagedWrap"><button type="button" class="st-page-edge st-page-prev" data-st="reader-page-prev" aria-label="上一页" title="上一页">' + icon('back') + '</button>' +
        '<article class="st-paper st-paged st-paged-paper' + (D.activeExp >= 0 ? ' has-active-point' : '') + '" id="stPagedPaper"><div class="st-paper-kicker st-paged-kicker" id="stPagedKicker">' + readerPageTitleHtml(a) + '</div>' +
        '<div class="st-paper-cols st-paged-cols st-pairs-cols' + (mode === 'orig' ? ' only-orig' : '') + '" id="stPagedCols"><div class="st-pairs st-prose' + (mode === 'orig' ? ' only-orig' : '') + '" id="stPagedOrig"></div></div>' +
        '<div class="st-paged-foot" id="stPagedFoot"></div></article>' +
        '<button type="button" class="st-page-edge st-page-next" data-st="reader-page-next" aria-label="下一页" title="下一页">' + icon('arrow') + '</button></div></div>';
    } else {
      var left = '', right = '';
      blocks.forEach(function (b) { left += b.left; right += b.right; });
      bodyHtml = '<div class="st-reader-body"><article class="st-paper' + (D.activeExp >= 0 ? ' has-active-point' : '') + '"><div class="st-paper-kicker">— &nbsp;ESSAY · READING&nbsp;&nbsp; 一篇普通的双语文章，就这样安静地读。</div>' +
        '<div class="st-paper-cols' + (mode === 'orig' ? ' only-orig' : '') + '"><div class="st-col st-col-orig"><header><h1>' + esc(a.title || 'Reading') + '</h1><div class="st-byline">' + esc(a.course_name || (course() || {}).name || '') + ' · ' + esc(a.level || '') + ' · ' + esc(cs.filter(function (x) { return /分钟/.test(x); })[0] || '') + '</div></header><div class="st-prose">' + left + '</div></div>' +
        '<div class="st-col st-col-zh"><header><h2>' + esc(a.title_zh || '中文译文') + '</h2><div class="st-byline">深空译文 · 中文对照' + (a.version ? ' · 第 ' + esc(a.version) + ' 版' : '') + '</div></header><div class="st-prose st-prose-zh">' + right + '</div></div></div></article></div>';
    }
    var scrollHtml = '<div class="st-reader-scroll is-paged-scroll" data-reader-scroll="1"' + readerStyleAttr() + '>' + topbar + progHtml + noteHtml + bodyHtml + readerStripHtml(a) + '<div class="st-reader-foot"><span class="st-legend"><i class="st-hlkey k-hover"></i>悬停·暖黄</span><span class="st-legend"><i class="st-hlkey k-selected"></i>点选·靛蓝</span><span class="st-legend"><i class="st-hlkey k-speaking"></i>朗读·橙红</span><span>解析里的词与语法按类别着色：移到知识点上，原文和译文同步高亮</span></div></div>';
    var dockHtml = readerDockHtml(a);
    return '<div class="st-reader-shell' + (dockHtml ? ' has-dock' : '') + (D.immersive ? ' is-immersive' : '') + '">' + scrollHtml + dockHtml + '</div>';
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
    var h = '<div class="st-explain-fixed"><div class="st-ex-head"><div class="st-ex-title"><span class="st-ex-kicker">本句精讲</span><span class="st-ex-ai">AI 解析</span><span class="st-ex-no">第 ' + (idx + 1) + ' 句</span></div><div class="st-ex-head-actions">' +
      (ex && !D.explainBusy ? '<button type="button" class="st-ex-mini" data-st="explain-retry">重新解析</button>' : '') +
      '<button type="button" class="st-ex-close" data-st="clear-sent" aria-label="收起解析" title="收起解析">×</button></div></div>' +
      '<div class="st-ex-tools"><button type="button" class="st-ex-play' + (isSentenceOn && D.speech === 'playing' ? ' is-on' : '') + (isSentenceOn && D.speech === 'paused' ? ' is-paused' : '') + '" data-st="reader-speak-sentence" aria-pressed="' + isSentenceOn + '">' + icon('speaker') + '<span>阅读此句</span></button>' +
      '<button type="button" class="st-ex-play st-ex-play-from' + (isFromOn && D.speech === 'playing' ? ' is-on' : '') + (isFromOn && D.speech === 'paused' ? ' is-paused' : '') + '" data-st="reader-speak-from" aria-pressed="' + isFromOn + '">' + icon('speaker') + '<span>从这句开始向下阅读</span></button></div>' +
      '<div class="st-ex-selected" data-st="ex-locate" role="button" tabindex="0" title="点击回到正文中的这一句">' + sentenceTokenHtml(s.text, pts, 'spans', idx, 'panel') + '</div></div>' +
      '<div class="st-explain-scroll"><div class="st-ex-body">';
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
    return h + '</div></div>';
  }
  function explainKey(s, a) { return [code, courseId(), a && a.id || '', a && a.level || '', s && s.text || ''].join('|'); }
  function explainContext(a, s) {
    var bits = [];
    try { if (typeof window.DSAI_PERSONAL_CONTEXT === 'string' && window.DSAI_PERSONAL_CONTEXT.trim()) bits.push(window.DSAI_PERSONAL_CONTEXT.trim()); } catch (_) {}
    bits.push('正在阅读《' + (a.title || '') + '》并请求逐句讲解。当前课程：' + ((course() || {}).name || '') + '。只讲解所选这一句，不扩写全文。');
    return bits.join('\n').slice(0, 6000);
  }
  function refreshExplainView() {
    if (D.view !== 'reader' || !D.artifact) return;
    updateReaderDock();
    ensurePagedLayout();
  }
  function loadExplain(i, force) {
    var a = D.artifact; if (!a) return;
    var sents = readingSentences(a), s = sents[i]; if (!s) return;
    var key = explainKey(s, a);
    D.activeExp = -1; D.readerPanel = 'explain'; D.pagerOpen = false;
    if (!force && D.explainCache[key]) {
      D.explainSeq++; D.explain = D.explainCache[key]; D.explainFor = i; D.explainBusy = false; D.explainErr = '';
      refreshExplainView(); return;
    }
    var seq = ++D.explainSeq;
    D.explainFor = i; D.explain = null; D.explainErr = ''; D.explainBusy = true;
    refreshExplainView();
    var c = course() || {};
    var level = a.level && /^[ABC]\d/.test(a.level) ? a.level : (c.aiLevel || 'B1');
    var body = { lang: code, course_id: courseId(), sentence: s.text, level: level, zh: s.zh || '', context: explainContext(a, s) };
    oldApi('/reading/explain', { method: 'POST', body: body }).then(function (r) {
      if (seq !== D.explainSeq) return;
      D.explain = (r && typeof r === 'object') ? r : { summary: '', points: [] };
      D.explainBusy = false; D.explainErr = '';
      D.explainCache[key] = D.explain;
      var keys = Object.keys(D.explainCache); if (keys.length > 30) delete D.explainCache[keys[0]];
      if (D.view === 'reader' && D.selectedSent === i) refreshExplainView();
    }).catch(function (e) {
      if (seq !== D.explainSeq) return;
      D.explainBusy = false; D.explainErr = extractErr(e);
      if (D.view === 'reader' && D.selectedSent === i) refreshExplainView();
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
    if (D.immersive) exitImmersive(true);
    D.view = 'reader'; D.artifactId = id; D.artifact = null; D.artifactError = ''; D.artifactLoading = true; D.readerScroll = 0; D.immersive = false;
    D.pages = null; D.pagesFor = ''; D.pageCount = 0; D.pageIndex = 0; D.restoreSection = null; D.restorePage = null; D.readerPanel = ''; D.pagerOpen = false; D.pagedWarn = ''; D.translateErr = '';
    closeExplain(); stopReading();
    renderSide(); renderTop(); renderContent();
    try {
      D.artifact = await api('/artifacts/' + encodeURIComponent(id));
      if (D.artifact.kind === 'dialogue') { openPractice(id); return; }
      if (isReadArt(D.artifact)) {
        // 阅读器 v3：进度与偏好以后端数据库为准 —— 重启程序后仍在；旧 localStorage 只作无记录时的兜底。
        var stt = {};
        try { stt = await api('/reader/state?artifact_id=' + encodeURIComponent(D.artifact.id)) || {}; } catch (_) { stt = {}; }
        if (stt && stt.prefs) { if (applyReaderPrefs(stt.prefs)) persistReaderPrefsLocal(); }
        var pg = stt && stt.progress;
        if (pg) {
          D.restoreSection = Math.max(0, Number(pg.block_index) || 0);
          D.restorePage = Math.max(0, Number(pg.page_index) || 0);
          D.readerScroll = Math.max(0, Number(pg.scroll_top) || 0);
        } else if (isBookArt(D.artifact)) {
          var bk = bookById(D.artifact.book_id);
          var pr = (bk && bk.progress) || {};
          if (Number(pr.chapter) === Number(D.artifact.chapter_no) && (Number(pr.section) > 0 || Number(pr.pct) > 0)) D.restoreSection = Math.max(0, Number(pr.section) || 0);
          D.readerScroll = 0;
        } else {
          var rp = loadReaderPosData(D.artifact);
          D.readerScroll = Math.max(0, Number(rp.top) || 0);
          if (Number(rp.block) > 0) D.restoreSection = Number(rp.block);
        }
      }
    } catch (e) { D.artifactError = extractErr(e); }
    D.artifactLoading = false; D.pagesFor = '';
    if (D.readerScroll > 0) D.readerIgnoreScrollUntil = Date.now() + 240;
    renderTop(); renderContent();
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
    if (D.view !== 'reader' || !D.pages || !D.pages.length || !D.artifact) return;
    // 分页朗读跟随：算出当前朗读句子落在哪一页（同一段可能跨页），自动翻到该页。
    var bl = readerBlocks(D.artifact).blocks, bi = -1;
    for (var k = 0; k < bl.length; k++) { if (index >= bl[k].firstSent && index < bl[k].firstSent + bl[k].sentCount) { bi = k; break; } }
    if (bi < 0) return;
    var off = index - bl[bi].firstSent;
    var its = pageItemsOf(D.pages[D.pageIndex]), here = false;
    for (var h = 0; h < its.length; h++) { if (its[h].pi === bi && off >= its[h].from && off < its[h].to) { here = true; break; } }
    if (here) return;
    for (var p = 0; p < D.pages.length; p++) {
      var its2 = pageItemsOf(D.pages[p]), hit = false;
      for (var j = 0; j < its2.length; j++) { if (its2[j].pi === bi && off >= its2[j].from && off < its2[j].to) { hit = true; break; } }
      if (hit) { D.pageIndex = p; D.pagerOpen = false; paintPagedReader(); break; }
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
    if (bPause) { bPause.hidden = idle; bPause.disabled = idle; bPause.classList.toggle('is-on', paused); bPause.textContent = paused ? '继续' : '暂停'; }
    if (bStop) { bStop.hidden = idle; bStop.disabled = idle; }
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
    else if (D.modal === 'media-library') renderMediaLibrary(el);
    else if (D.modal === 'media-target') renderMediaTarget(el);
    else if (D.modal === 'cover-edit') renderCoverEdit(el);
    else if (D.modal === 'book-rename') renderBookRename(el);
    else if (D.modal === 'confirm-delete') renderConfirmDelete(el);
    else if (D.modal === 'session-menu') renderSessionMenu(el);
    else if (D.modal === 'session-rename') renderSessionRename(el);
    else if (D.modal === 'folder-edit') renderFolderEdit(el);
    else if (D.modal === 'folder-menu') renderFolderMenu(el);
    else if (D.modal === 'artifact-menu') renderItemMenu(el);
    else if (D.modal === 'book-menu') renderBookMenu(el);
    else if (D.modal === 'move') renderMoveModal(el);
  }
  function sessionById(id) {
    var out = null;
    (D.sessions || []).forEach(function (x) { if (String(x.id) === String(id)) out = x; });
    return out;
  }
  function renderSessionMenu(el) {
    var s = sessionById(D.sessionMenuId);
    if (!s) { D.modal = ''; renderModal(); return; }
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="对话操作"><div class="st-modal-head"><div><h3>' + esc(s.title || '新对话') + '</h3><p>对话操作</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><div class="st-menu-list"><button type="button" class="st-menu-item" data-st="session-rename">重命名</button><button type="button" class="st-menu-item st-danger" data-st="session-delete">删除对话</button></div><p class="st-modal-hint">删除对话只会删除聊天记录；书架里已经生成的成果和电子书会保留。</p>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span></div></div>';
  }
  function renderSessionRename(el) {
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="重命名对话"><div class="st-modal-head"><div><h3>重命名对话</h3><p>给这场对话起个好找的名字 · 最多 40 个字</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><input id="stSessionDraft" maxlength="40" placeholder="例如：早餐店的英文点单" value="' + esc(D.sessionDraft) + '">' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span><button type="button" class="btn btn--gold" data-st="session-save"' + (D.sessionBusy ? ' disabled' : '') + '>' + (D.sessionBusy ? '保存中…' : '保存') + '</button></div></div>';
    setTimeout(function () { var t = $('#stSessionDraft'); if (t) { t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (_) {} } }, 20);
  }
  function renderFolderEdit(el) {
    var isNew = !D.editFolderId;
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="' + (isNew ? '新建文件夹' : '重命名文件夹') + '"><div class="st-modal-head"><div><h3>' + (isNew ? '新建文件夹' : '重命名文件夹') + '</h3><p>名字最多 24 个字</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><input id="stFolderDraft" maxlength="24" placeholder="例如：通勤路上" value="' + esc(D.folderDraft) + '">' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span><button type="button" class="btn btn--gold" data-st="folder-save"' + (D.shelfBusy ? ' disabled' : '') + '>' + (D.shelfBusy ? '保存中…' : '保存') + '</button></div></div>';
    setTimeout(function () { var t = $('#stFolderDraft'); if (t) t.focus(); }, 20);
  }
  function renderFolderMenu(el) {
    var f = null; (D.folders || []).forEach(function (x) { if (Number(x.id) === Number(D.menuId)) f = x; });
    if (!f) { D.modal = ''; renderModal(); return; }
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="文件夹操作"><div class="st-modal-head"><div><h3>' + esc(f.name) + '</h3><p>文件夹操作</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><div class="st-menu-list"><button type="button" class="st-menu-item" data-st="cover-edit-open" data-kind="folder" data-id="' + Number(f.id) + '">换封面</button><button type="button" class="st-menu-item" data-st="folder-rename">重命名</button><button type="button" class="st-menu-item st-danger" data-st="folder-delete">删除文件夹</button></div><p class="st-modal-hint">删除文件夹不会删除里面的成果，它们会回到「未分类」。</p>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span></div></div>';
  }
  function renderItemMenu(el) {
    var a = null; (D.library || []).forEach(function (x) { if (x.id === D.menuId) a = x; });
    if (!a) { D.modal = ''; renderModal(); return; }
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="更多操作"><div class="st-modal-head"><div><h3>' + esc((a.title || '').slice(0, 20)) + '</h3><p>' + kindLabel(a.kind) + ' · 更多操作</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><div class="st-menu-list"><button type="button" class="st-menu-item" data-st="move-open">移到文件夹…</button><button type="button" class="st-menu-item st-danger" data-st="artifact-delete">移出书架</button></div>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span></div></div>';
  }
  function renderBookMenu(el) {
    var b = null; (D.books || []).forEach(function (x) { if (x.book_id === D.menuId) b = x; });
    if (!b) { D.modal = ''; renderModal(); return; }
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="电子书操作"><div class="st-modal-head"><div><h3>' + esc((b.title || '').slice(0, 20)) + '</h3><p>电子书 · 更多操作</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><div class="st-menu-list"><button type="button" class="st-menu-item" data-st="cover-edit-open" data-kind="book" data-id="' + esc(b.book_id) + '">换封面</button><button type="button" class="st-menu-item" data-st="book-rename-open" data-id="' + esc(b.book_id) + '">重命名</button><button type="button" class="st-menu-item" data-st="move-open">移到文件夹…</button><button type="button" class="st-menu-item st-danger" data-st="book-delete">删除电子书</button></div><p class="st-modal-hint">删除会连同阅读进度与全部章节一并移出书架，不可恢复。</p>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span></div></div>';
  }
  function renderMoveModal(el) {
    var rows = (D.folders || []).map(function (f) { return '<button type="button" class="st-menu-item" data-st="move-pick" data-id="' + Number(f.id) + '">' + esc(f.name) + '</button>'; }).join('');
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="移到文件夹"><div class="st-modal-head"><div><h3>移到文件夹</h3><p>选一个目的地</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><div class="st-menu-list">' + (rows || '<p class="st-modal-hint">还没有文件夹，先新建一个。</p>') + '</div>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span><button type="button" class="btn st-outline-btn" data-st="folder-new">新建文件夹</button></div></div>';
  }
  function mediaItemCardHtml(m) {
    var used = m.status === 'used';
    var busy = D.mediaBusy || '';
    var vTxt = '';
    if (m.vision_status === 'ok' || m.vision_status === 'ocr') vTxt = (m.vision_status === 'ocr' ? '本机 OCR：' : '识图：') + esc(String(m.vision_text || '').slice(0, 70));
    else if (m.vision_status === 'failed') vTxt = '识图未成功：' + esc(String(m.vision_error || '').slice(0, 56));
    else vTxt = '还没有识别过这张图';
    var statusTxt = used ? (m.purpose_label || '已使用') : ('未使用 · ' + (m.days_left != null ? m.days_left : 30) + ' 天后自动清理');
    return '<div class="st-media-card"><div class="st-media-thumb"><img src="' + esc(safeCoverUrl(m.url) || m.url) + '" alt="' + esc(m.name || '图片') + '" loading="lazy"></div>' +
      '<div class="st-media-info"><div class="st-media-top"><b>' + esc(String(m.name || '图片').slice(0, 22)) + '</b><em class="' + (used ? 'is-used' : 'is-unused') + '">' + esc(statusTxt) + '</em></div>' +
      '<small>' + esc([m.source_label || m.source, m.size_text, fmtDate(m.created_at)].filter(Boolean).join(' · ')) + '</small>' +
      '<p class="st-media-desc">' + (m.prompt ? ('画面描述：' + esc(String(m.prompt).slice(0, 52)) + '　') : '') + vTxt + '</p>' +
      '<div class="st-media-actions"><button type="button" class="btn btn--sm" data-st="media-vision" data-id="' + esc(m.id) + '"' + (busy ? ' disabled' : '') + '>' + (busy === 'vision:' + m.id ? '识图中…' : (m.vision_status === 'ok' ? '重新识图' : '识图')) + '</button>' +
      '<button type="button" class="btn btn--sm st-outline-btn" data-st="media-set-cover" data-id="' + esc(m.id) + '"' + (busy ? ' disabled' : '') + '>设为封面</button>' +
      '<button type="button" class="btn btn--sm st-danger-btn" data-st="media-delete" data-id="' + esc(m.id) + '"' + (busy ? ' disabled' : '') + '>' + (busy === 'delete:' + m.id ? '删除中…' : '删除') + '</button></div></div></div>';
  }
  function renderMediaLibrary(el) {
    var f = D.mediaFilter || 'all'; var c = D.mediaCounts || {};
    var items = (D.mediaList || []).filter(function (m) { if (f === 'used') return m.status === 'used'; if (f === 'unused') return m.status !== 'used'; return true; });
    var grid = items.length ? '<div class="st-media-grid">' + items.map(mediaItemCardHtml).join('') + '</div>' : '<div class="st-media-empty"><b>' + (f === 'used' ? '还没有正在使用的图片' : (f === 'unused' ? '没有闲置的图片' : '图片库还是空的')) + '</b><p>对话里贴图/上传、AI 生图，或者在封面编辑里上传图片，都会自动收进这里。</p></div>';
    el.innerHTML = '<div class="st-modal st-media" role="dialog" aria-modal="true" aria-label="我的图片"><div class="st-modal-head"><div><h3>我的图片</h3><p>AI 生成的、你上传的、对话里贴过的图片都在这里。</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body">' +
      '<div class="st-media-tabs" role="tablist"><button type="button" class="st-filter' + (f === 'all' ? ' is-on' : '') + '" data-st="media-filter" data-kind="all">全部 ' + (c.total || 0) + '</button><button type="button" class="st-filter' + (f === 'used' ? ' is-on' : '') + '" data-st="media-filter" data-kind="used">正在使用 ' + (c.used || 0) + '</button><button type="button" class="st-filter' + (f === 'unused' ? ' is-on' : '') + '" data-st="media-filter" data-kind="unused">未使用 ' + (c.unused || 0) + '</button></div>' +
      '<p class="st-modal-note">用作书或文件夹封面、收藏/词卡插图，或者发在对话消息里的图片会长期保留；没有被使用的图片 30 天后自动清理，只清理图片文件，不影响文章。点「识图」可以把图片内容存成文字描述，聊天时直接复用。</p>' +
      (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + grid +
      '</div><div class="st-modal-foot"><button type="button" class="btn st-outline-btn" data-st="media-refresh">' + (D.mediaBusy === 'refresh' ? '刷新中…' : '刷新列表') + '</button><span></span><button type="button" class="btn" data-st="close-modal">关闭</button></div></div>';
  }
  function renderMediaTarget(el) {
    var mid = D.mediaPickId; var m = null; (D.mediaList || []).forEach(function (x) { if (String(x.id) === String(mid)) m = x; });
    if (!m) { D.modal = 'media-library'; renderMediaLibrary(el); return; }
    var books = (D.books || []).map(function (b) { return '<button type="button" class="st-menu-item" data-st="media-target-pick" data-kind="book" data-target-id="' + esc(b.book_id) + '" data-media-id="' + esc(m.id) + '">' + esc(b.title || '未命名电子书') + ' <small>电子书</small></button>'; }).join('');
    var folders = (D.folders || []).map(function (f) { return '<button type="button" class="st-menu-item" data-st="media-target-pick" data-kind="folder" data-target-id="' + esc(f.id) + '" data-media-id="' + esc(m.id) + '">' + esc(f.name) + ' <small>文件夹</small></button>'; }).join('');
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="设为封面"><div class="st-modal-head"><div><h3>设为封面</h3><p>选一本书或一个文件夹</p></div><button type="button" class="st-xbtn" data-st="media-back" aria-label="返回图片库">×</button></div><div class="st-modal-body"><div class="st-media-target-preview"><img src="' + esc(safeCoverUrl(m.url) || m.url) + '" alt="' + esc(m.name || '图片') + '"></div><div class="st-menu-list">' + (books || '') + (folders || '') + ((books || folders) ? '' : '<p class="st-modal-hint">还没有电子书或文件夹可以设置封面。</p>') + '</div>' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="media-back">返回图片库</button><span></span></div></div>';
  }
  function coverPreviewHtml(ed) {
    var t = ed.preview_type || 'programmatic', v = ed.preview_value || '';
    if ((t === 'ai' || t === 'custom_image') && safeCoverUrl(v)) return '<img src="' + esc(safeCoverUrl(v)) + '" alt="封面预览">';
    if (t === 'custom_color' && safeCoverColor(v)) return '<div class="st-cover-plain" style="background-color:' + safeCoverColor(v) + '"><b>' + esc(ed.name || '') + '</b></div>';
    return '<div class="st-cover-plain st-cover-default"><span>默认书脊</span><b>' + esc(ed.name || '') + '</b></div>';
  }
  function renderCoverEdit(el) {
    var ed = D.coverEditor; if (!ed) { D.modal = ''; renderModal(); return; }
    var isBook = ed.kind === 'book';
    var tabs = [['ai', 'AI 生成'], ['upload', '上传图片'], ['library', '从图片库选'], ['default', '默认书脊']];
    var pane = '';
    if (ed.tab === 'ai') {
      pane = '<label class="st-cover-label" for="stCoverPrompt">想要什么样的封面画面？</label><textarea id="stCoverPrompt" rows="2" maxlength="500" placeholder="例如：暖黄傍晚的农场，水彩插画风，不出现文字">' + esc(ed.prompt || '') + '</textarea><div class="st-cover-row"><button type="button" class="btn btn--gold btn--sm" data-st="cover-generate"' + (D.coverBusy ? ' disabled' : '') + '>' + (D.coverBusy ? '生图中…' : '生成候选') + '</button><span class="st-cover-hint">需要先在设置里配好生图模型；候选不会自动应用，选中后再保存。</span></div>';
    } else if (ed.tab === 'upload') {
      pane = '<p class="st-modal-note">上传你自己的图片当封面（JPG / PNG / WebP，单张不超过 10MB）。上传后先作为候选，点「保存并应用」才会生效。</p><div class="st-cover-row"><label class="btn btn--sm st-cover-upload-btn">' + (D.coverUploading ? '正在上传…' : '选择图片') + '<input type="file" id="stCoverUploadFile" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" hidden></label><span class="st-cover-hint">图片会自动登记到「我的图片」，未使用也按 30 天保留。</span></div>';
    } else if (ed.tab === 'library') {
      var pics = (D.mediaList || []);
      pane = '<p class="st-modal-note">从图片库选一张（含 AI 生成、上传、对话里的图片）。' + ((ed.preview_type === 'ai' || ed.preview_type === 'custom_image') ? '已选中一张候选。' : '还没有选中候选。') + '</p>' + (pics.length ? '<div class="st-cover-libgrid">' + pics.map(function (m) { var on = (ed.preview_type === 'ai' || ed.preview_type === 'custom_image') && ed.preview_value === m.url; return '<button type="button" class="st-cover-libpick' + (on ? ' is-on' : '') + '" data-st="cover-pick" data-kind="' + esc((m.source === 'generate' || m.source === 'gen' || m.source === 'ai') ? 'ai' : 'custom_image') + '" data-url="' + esc(m.url) + '" title="' + esc(m.name || '选择这张') + '"><img src="' + esc(safeCoverUrl(m.url) || m.url) + '" alt="' + esc(m.name || '图片') + '" loading="lazy"></button>'; }).join('') + '</div>' : '<p class="st-cover-hint">图片库暂时是空的：先去「AI 生成」或「上传图片」添加一张。</p>');
    } else {
      pane = '<p class="st-modal-note">回到默认的程序化书脊：不依赖任何图片文件；保存后书架、阅读器与对话成果卡都会同步。</p>';
    }
    var candsHtml = '';
    if (ed.tab === 'ai' && ed.candidates && ed.candidates.length) {
      candsHtml = '<div class="st-cover-cands"><div class="st-cover-label">已生成的候选（点选要用的那张）</div><div class="st-cover-candgrid">' + ed.candidates.map(function (c, i) { var on = ed.preview_type === 'ai' && ed.preview_value === c.url; return '<button type="button" class="st-cover-cand' + (on ? ' is-on' : '') + '" data-st="cover-pick" data-kind="ai" data-url="' + esc(c.url) + '"><img src="' + esc(safeCoverUrl(c.url) || c.url) + '" alt="候选 ' + (i + 1) + '"><span>' + (on ? '当前候选' : '选这张') + '</span></button>'; }).join('') + '</div></div>';
    }
    var titleBlock = isBook ? '<div class="st-cover-title"><label class="st-cover-label" for="stCoverTitle">书名</label><div class="st-cover-row"><input id="stCoverTitle" maxlength="80" value="' + esc(ed.name || '') + '" placeholder="输入新的书名"><button type="button" class="btn btn--sm" data-st="cover-rename"' + (D.coverBusy ? ' disabled' : '') + '>改名</button></div><p class="st-cover-hint">改名会同步到书架、阅读器和对话里的成果卡；也可以直接对 AI 说「把《…》改名为《…》」。</p></div>' : '';
    el.innerHTML = '<div class="st-modal st-cover" role="dialog" aria-modal="true" aria-label="封面与书名"><div class="st-modal-head"><div><h3>换封面' + (isBook ? ' · 书名' : ' · 文件夹') + '</h3><p>' + esc(ed.name || '') + '</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div>' +
      '<div class="st-cover-body"><div class="st-cover-left"><div class="st-cover-preview" id="stCoverPreview">' + coverPreviewHtml(ed) + '</div><div class="st-cover-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" class="st-cover-tab' + (ed.tab === t[0] ? ' is-on' : '') + '" data-st="cover-tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div class="st-cover-pane">' + pane + '</div>' + candsHtml + '<p class="st-cover-source">当前预览：' + ((ed.preview_type === 'ai' || ed.preview_type === 'custom_image') ? '图片封面（未保存前只是候选）' : (ed.preview_type === 'custom_color' ? '纯色封面' : '默认书脊')) + '</p></div>' +
      '<div class="st-cover-right">' + titleBlock + (D.coverError ? '<div class="st-inline-error">' + esc(D.coverError) + '</div>' : '') + (D.coverNote ? '<div class="st-cfgsaved">' + esc(D.coverNote) + '</div>' : '') + '<p class="st-modal-note">也可以直接在对话里说：「给《' + esc(ed.name || '书名') + '》换封面」、给文件夹「添加封面」，或发一张图片后说「用这张当封面」——AI 会先和你确认，再帮你换好。</p></div></div>' +
      '<div class="st-modal-foot"><button type="button" class="btn st-outline-btn" data-st="cover-tab" data-tab="default">恢复默认书脊</button><span></span><button type="button" class="btn" data-st="close-modal">取消</button><button type="button" class="btn btn--gold" data-st="cover-save"' + ((D.coverBusy || D.coverUploading) ? ' disabled' : '') + '>' + (D.coverBusy ? '保存中…' : '保存并应用') + '</button></div></div>';
    setTimeout(function () { var t = $('#stCoverPrompt'); if (t && ed.tab === 'ai') { try { t.focus(); } catch (_) {} } }, 20);
  }
  function renderBookRename(el) {
    var b = bookById(D.menuId);
    if (!b) { D.modal = ''; renderModal(); return; }
    el.innerHTML = '<div class="st-modal st-small" role="dialog" aria-modal="true" aria-label="重命名电子书"><div class="st-modal-head"><div><h3>重命名电子书</h3><p>书名会同步到书架、阅读器与对话成果卡 · 最多 80 个字</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body"><input id="stBookTitleDraft" maxlength="80" placeholder="例如：农场的一天" value="' + esc(D.coverBookTitle || '') + '">' + (D.modalError ? '<div class="st-inline-error">' + esc(D.modalError) + '</div>' : '') + '</div><div class="st-modal-foot"><button type="button" class="btn" data-st="close-modal">取消</button><span></span><button type="button" class="btn btn--gold" data-st="book-rename-save"' + (D.shelfBusy ? ' disabled' : '') + '>' + (D.shelfBusy ? '保存中…' : '保存') + '</button></div></div>';
    setTimeout(function () { var t = $('#stBookTitleDraft'); if (t) { t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (_) {} } }, 20);
  }
  function renderConfigModal(el) {
    var f = D.configForm || {}, c = D.config || {}, presets = Array.isArray(c.presets) ? c.presets : [];
    var ic = D.imageCfg || { configured: false }, im = D.imageForm || { base_url: ic.base_url || '', model: ic.model || '', api_key: '' };
    var imageSection = '<div class="st-imgcfg"><div class="st-imgcfg-head"><b>生图模型（可选）</b><small>' + (ic.configured ? '已配置 · ' + esc(ic.model || '') + (ic.key_hint ? ' · 密钥 ' + esc(ic.key_hint) : '') : '未配置：不影响对话；配置后可在对话里打开「生图」') + '</small></div>' +
      '<p class="st-modal-note">用于对话里的「生图」开关：画插图、电子书封面、单词助记图。只保存在本机 data/image.json，不上传、不写入对话记录。</p>' +
      '<div class="st-cfg-grid"><label>生图 Base URL<input id="stImgBase" type="url" autocomplete="off" placeholder="https://…/v1（OpenAI 兼容生图接口）" value="' + esc(im.base_url || '') + '"></label>' +
      '<label>生图模型名称<input id="stImgModel" autocomplete="off" placeholder="例如 gpt-image-1" value="' + esc(im.model || '') + '"></label>' +
      '<label>生图 API Key<input id="stImgKey" type="password" autocomplete="new-password" placeholder="' + (ic.has_key ? '已保存 ' + esc(ic.key_hint || '••••') + '，留空保持不变' : '粘贴生图模型的 API Key') + '" value=""></label></div>' +
      (D.imgError ? '<div class="st-inline-error">' + esc(D.imgError) + '</div>' : '') + (D.imgSaved ? '<div class="st-cfgsaved">' + esc(D.imgSaved) + '</div>' : '') +
      '<div class="st-imgcfg-foot"><span>保存生图模型不会改动上面的对话模型配置。</span><button type="button" class="btn btn--sm" data-st="imgcfg-save" ' + (D.imageBusy ? 'disabled' : '') + '>' + (D.imageBusy ? '保存中…' : '保存生图模型') + '</button></div></div>';
    var vc = D.visionCfg || {}, vf = D.visionForm || { base_url: '', model: '', api_key: '' };
    var visionSection = '<div class="st-imgcfg st-visioncfg"><div class="st-imgcfg-head"><b>识图模型（可选）</b><small>' + (vc.configured && vc.model ? '已配置专用识图模型 · ' + esc(vc.effective_model || vc.model) + (vc.has_key ? ' · 密钥 ' + esc(vc.key_hint || '') : '') : '未配置专用识图模型：先尝试主对话模型；若不支持看图，纯文字图片用本机 OCR，其余如实说明看不到。') + '</small></div>' +
      '<p class="st-modal-note">主对话模型本身能看图时，这里可以留空。否则填一个支持图片的 OpenAI 兼容模型名，就能识别截图、照片和扫描件。每张图只识别一次并缓存文字描述；密钥只保存在本机 data/vision.json。</p>' +
      '<div class="st-cfg-grid"><label>识图 Base URL（留空沿用主模型）<input id="stVisionBase" type="url" autocomplete="off" placeholder="https://…/v1" value="' + esc(vf.base_url || '') + '"></label>' +
      '<label>识图模型名称（留空 = 沿用主对话模型）<input id="stVisionModel" autocomplete="off" placeholder="例如 gpt-4o / qwen-vl-max / glm-4v" value="' + esc(vf.model || '') + '"></label>' +
      '<label>识图 API Key（留空沿用主模型）<input id="stVisionKey" type="password" autocomplete="new-password" placeholder="' + (vc.has_key ? '已保存 ' + esc(vc.key_hint || '••••') + '，留空保持不变' : '可选：单独的识图密钥') + '" value=""></label></div>' +
      (D.visionError ? '<div class="st-inline-error">' + esc(D.visionError) + '</div>' : '') + (D.visionSaved ? '<div class="st-cfgsaved">' + esc(D.visionSaved) + '</div>' : '') +
      '<div class="st-imgcfg-foot"><span>保存识图模型不会改动对话模型与生图模型。</span><span><button type="button" class="btn btn--sm" data-st="vision-clear" ' + (D.visionBusy ? 'disabled' : '') + '>清除专用设置</button> <button type="button" class="btn btn--sm" data-st="vision-save" ' + (D.visionBusy ? 'disabled' : '') + '>' + (D.visionBusy ? '保存中…' : '保存识图模型') + '</button></span></div></div>';
    var chLabel = D.configBusy ? '正在读取本机配置…' : (c.channel === 'user' || c.configured ? '用户自配模型' : (c.channel === 'test' ? '开发测试通道（仅测试环境）' : '尚未接入'));
    el.innerHTML = '<div class="st-modal st-cfg" role="dialog" aria-modal="true" aria-label="AI 接口配置"><div class="st-modal-head"><div><h3>AI 接口设置</h3><p>只连接你自己的模型 · 六语种共用一份配置</p></div><button type="button" class="st-xbtn" data-st="close-modal" aria-label="关闭">×</button></div><div class="st-modal-body">' +
      '<div class="st-cfgstate ' + (c.ready ? 'ok' : 'bad') + '"><span class="dot"></span><div><b>当前：' + esc(chLabel) + '</b><small>' + esc(c.ready ? (c.channel === 'user' ? '模型 ' + (c.model || '') : (c.error || '仅用于开发与自动化验证')) : (c.error || D.statusError || D.cfgError || '尚未配置 API')) + '</small></div></div>' +
      '<p class="st-modal-note">填写你自己的 OpenAI 兼容接口与 API Key。密钥只保存在本机 data/aichat.json，页面只显示脱敏信息，不上传、不写入本应用的对话记录。</p>' +
      '<div class="st-cfg-grid"><label>服务商<select id="stCfgProvider">' + presets.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === f.provider ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Base URL<input id="stCfgBase" type="url" autocomplete="off" placeholder="https://api.deepseek.com/v1" value="' + esc(f.base_url || '') + '"></label>' +
      '<label>模型名称<input id="stCfgModel" autocomplete="off" placeholder="例如 deepseek-chat" value="' + esc(f.model || '') + '"></label>' +
      '<label>API Key<input id="stCfgKey" type="password" autocomplete="new-password" placeholder="' + (c.api_key_set ? '已保存 ' + esc(c.api_key_mask || '••••') + '，留空保持不变' : '粘贴你自己的 API Key') + '" value=""></label></div>' +
      (D.cfgError ? '<div class="st-inline-error">' + esc(D.cfgError) + '</div>' : '') + (D.cfgSaved ? '<div class="st-cfgsaved">' + esc(D.cfgSaved) + '</div>' : '') + imageSection + visionSection + '</div><div class="st-modal-foot"><button type="button" class="btn st-clear-key" data-st="cfg-clear">清除 Key</button><span></span><button type="button" class="btn" data-st="cfg-test" ' + (D.cfgTesting || D.configBusy ? 'disabled' : '') + '>' + (D.cfgTesting ? '测试中…' : '测试连接') + '</button><button type="button" class="btn btn--gold" data-st="cfg-save" ' + (D.configBusy ? 'disabled' : '') + '>' + (D.configBusy ? '保存中…' : '保存到本机') + '</button></div></div>';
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
    D.modal = 'config'; D.configBusy = true; D.cfgError = ''; D.cfgSaved = ''; D.configForm = null; D.imgError = ''; D.imgSaved = ''; D.visionError = ''; D.visionSaved = ''; renderModal();
    try {
      var c = await oldConfigApi('/config'); D.config = c; D.configForm = { provider: c.provider || 'deepseek', base_url: c.base_url || '', model: c.model || '', api_key: '', temperature: c.temperature == null ? 0.7 : c.temperature, system_prompt: c.system_prompt || '' };
    } catch (e) { D.cfgError = extractErr(e); }
    try { var ic = await api('/image-config'); D.imageCfg = ic || { configured: false }; } catch (_) { D.imageCfg = D.imageCfg || { configured: false }; }
    D.imageForm = { base_url: (D.imageCfg && D.imageCfg.base_url) || '', model: (D.imageCfg && D.imageCfg.model) || '', api_key: '' };
    try { var vc = await api('/vision-config'); D.visionCfg = vc || null; } catch (_) { D.visionCfg = D.visionCfg || null; }
    D.visionForm = { base_url: (D.visionCfg && D.visionCfg.base_url) || '', model: (D.visionCfg && D.visionCfg.model) || '', api_key: '' };
    D.visionError = ''; D.visionSaved = '';
    D.configBusy = false; if (D.modal === 'config') renderModal();
  }
  function readImageForm() {
    var g = function (id) { var e = $(id); return e ? e.value : ''; };
    D.imageForm = { base_url: g('#stImgBase').trim(), model: g('#stImgModel').trim(), api_key: g('#stImgKey').trim() };
    return D.imageForm;
  }
  async function saveImageConfig() {
    if (D.imageBusy) return;
    var f = readImageForm();
    if (D.configForm && $('#stCfgBase')) {
      var pv = $('#stCfgProvider'); if (pv) D.configForm.provider = pv.value;
      D.configForm.base_url = ($('#stCfgBase') || { value: '' }).value.trim();
      D.configForm.model = ($('#stCfgModel') || { value: '' }).value.trim();
      var ck = $('#stCfgKey'); if (ck && ck.value.trim()) D.configForm.api_key = ck.value.trim();
    }
    var hadKey = !!(D.imageCfg && D.imageCfg.has_key);
    if (!f.base_url || !f.model) { D.imgError = '生图 Base URL 和模型名称还没填完整。'; D.imgSaved = ''; D.imageForm = f; renderModal(); return; }
    if (!hadKey && !f.api_key) { D.imgError = '还没有填写生图 API Key。'; D.imgSaved = ''; D.imageForm = f; renderModal(); return; }
    D.imageBusy = true; D.imgError = ''; D.imgSaved = ''; D.imageForm = f; renderModal();
    try {
      var payload = { base_url: f.base_url, model: f.model };
      if (f.api_key) payload.api_key = f.api_key;
      var r = await api('/image-config', { method: 'PUT', body: payload });
      D.imageCfg = r || { configured: false };
      D.imageForm = { base_url: (r && r.base_url) || f.base_url, model: (r && r.model) || f.model, api_key: '' };
      D.imageBusy = false; D.imgSaved = (r && r.configured) ? '已保存到本机，可以去对话里打开「生图」了。' : '已保存，但配置还不完整。';
      renderModal(); toast('生图模型已保存到本机');
    } catch (e) { D.imageBusy = false; D.imgError = '保存失败：' + extractErr(e); renderModal(); }
  }
  async function toggleImage() {
    if (D.busy) return;
    if (D.wantImage) { D.wantImage = false; toast('生图已关闭，继续普通对话'); renderContent(); focusInput(); return; }
    await refreshImageConfig();
    if (!D.imageCfg || !D.imageCfg.configured) { toast('还没有配置生图模型，先在「AI 接口设置」里填写'); openConfig(); return; }
    D.wantImage = true; toast('生图已打开：直接说你想画什么，再点发送'); renderContent(); focusInput();
  }
  async function setImageAsCover(bookId, url, btn) {
    if (!bookId || !url || D.coverSaving) return;
    D.coverSaving = true; if (btn) btn.disabled = true;
    try {
      await api('/books/' + encodeURIComponent(bookId) + '/cover', { method: 'PUT', body: { cover_type: 'ai', cover_value: url } });
      await refreshLibrary();
      try { await refreshMedia(); } catch (_) {}
      toast('已设为这本书的封面');
    } catch (e) { toast('设置封面失败：' + extractErr(e), true); }
    D.coverSaving = false; renderContent();
  }
  async function setImageAsFolderCover(folderId, url, btn) {
    if (!folderId || !url || D.coverSaving) return;
    D.coverSaving = true; if (btn) btn.disabled = true;
    try {
      await api('/folders/' + encodeURIComponent(folderId), { method: 'PATCH', body: { cover_type: 'ai', cover_value: url } });
      await refreshLibrary();
      try { await refreshMedia(); } catch (_) {}
      toast('已设为这个文件夹的封面');
    } catch (e) { toast('设置封面失败：' + extractErr(e), true); }
    D.coverSaving = false; renderContent();
  }
  /* ---------- v5: image library / covers / vision ---------- */
  function mediaById(id) { var out = null; (D.mediaList || []).forEach(function (m) { if (String(m.id) === String(id)) out = m; }); return out; }
  function folderById(id) { var out = null; (D.folders || []).forEach(function (f) { if (String(f.id) === String(id)) out = f; }); return out; }
  async function loadMediaList() {
    try { var r = await api('/media?filter=all'); D.mediaList = r.items || []; D.mediaCounts = { total: r.total || 0, used: r.used || 0, unused: r.unused || 0 }; return true; }
    catch (e) { D.modalError = '读取图片库失败：' + extractErr(e); return false; }
  }
  async function openMediaLibrary(filter) {
    if (filter) D.mediaFilter = filter;
    if (!D.mediaFilter) D.mediaFilter = 'all';
    D.modal = 'media-library'; D.modalError = ''; D.mediaBusy = ''; renderModal();
    await loadMediaList();
    if (D.modal === 'media-library') renderModal();
  }
  async function reloadMediaModal() {
    if (D.mediaBusy) return;
    D.mediaBusy = 'refresh'; D.modalError = ''; renderModal();
    await loadMediaList();
    D.mediaBusy = ''; if (D.modal === 'media-library') renderModal();
  }
  async function deleteMedia(id) {
    if (!id || D.mediaBusy) return;
    D.mediaBusy = 'delete:' + id; D.modalError = '';
    if (D.modal === 'media-library') renderModal();
    try {
      var r = await api('/media/' + encodeURIComponent(id), { method: 'DELETE' });
      await Promise.allSettled([loadMediaList(), refreshLibrary()]);
      toast(r && r.reset_cover ? '已删除图片，原来用它做封面的对象已恢复默认书脊' : '已删除这张图片');
    } catch (e) { D.modalError = '删除失败：' + extractErr(e); }
    D.mediaBusy = ''; if (D.modal === 'media-library') renderModal(); if (D.view === 'shelf' || D.view === 'chat') renderContent();
  }
  async function visionMedia(id, force) {
    if (!id || D.mediaBusy) return;
    D.mediaBusy = 'vision:' + id; D.modalError = '';
    if (D.modal === 'media-library') renderModal();
    try {
      var r = await api('/media/' + encodeURIComponent(id) + '/vision' + (force ? '?force=true' : ''), { method: 'POST' });
      if (r && r.ok) toast(r.cached ? '已读取缓存的识图结果' : '识图完成，描述已存进图片库');
      else toast((r && r.message) || '识图没有成功，先看看设置里的识图模型或网络', true);
      await loadMediaList();
    } catch (e) { D.modalError = '识图失败：' + extractErr(e); await loadMediaList(); }
    D.mediaBusy = ''; if (D.modal === 'media-library') renderModal();
  }
  async function applyMediaCover(mediaId, kind, targetId) {
    if (!mediaId || D.coverSaving) return;
    var m = mediaById(mediaId); if (!m) { D.modalError = '找不到这张图片'; renderModal(); return; }
    D.coverSaving = true; D.modalError = ''; if (D.modal === 'media-target') renderModal();
    try {
      var ctype = (m.source === 'generate' || m.source === 'gen' || m.source === 'ai') ? 'ai' : 'custom_image';
      if (kind === 'folder') await api('/folders/' + encodeURIComponent(targetId), { method: 'PATCH', body: { cover_type: ctype, cover_value: m.url } });
      else await api('/books/' + encodeURIComponent(targetId) + '/cover', { method: 'PUT', body: { cover_type: ctype, cover_value: m.url } });
      await Promise.allSettled([refreshLibrary(), refreshMedia()]);
      D.coverSaving = false; D.modal = 'media-library'; D.modalError = ''; renderModal();
      if (D.view === 'shelf' || D.view === 'chat') renderContent();
      toast(kind === 'folder' ? '已设为文件夹封面' : '已设为这本书的封面');
    } catch (e) { D.coverSaving = false; D.modalError = '设置封面失败：' + extractErr(e); renderModal(); }
  }
  function openCoverEditor(kind, id) {
    var src = kind === 'book' ? bookById(id) : folderById(id);
    if (!src) { toast('找不到要编辑封面的对象', true); return; }
    var ctype = String(src.cover_type || 'programmatic');
    var cval = String(src.cover_value || '');
    D.coverEditor = { kind: kind === 'folder' ? 'folder' : 'book', id: String(id), name: kind === 'folder' ? (src.name || '') : (src.title || ''), tab: 'ai', prompt: '', preview_type: ctype, preview_value: (ctype === 'ai' || ctype === 'custom_image' || ctype === 'custom_color') ? cval : '', candidates: [] };
    D.coverError = ''; D.coverNote = ''; D.coverBusy = false; D.coverUploading = false; D.modalError = ''; D.modal = 'cover-edit'; renderModal();
    api('/media?filter=all').then(function (r) {
      D.mediaList = r.items || []; D.mediaCounts = { total: r.total || 0, used: r.used || 0, unused: r.unused || 0 };
      if (D.modal === 'cover-edit' && D.coverEditor && D.coverEditor.tab === 'library') renderModal();
    }).catch(function () {});
  }
  function coverTab(tab) {
    var ed = D.coverEditor; if (!ed) return;
    D.coverError = ''; D.coverNote = '';
    if (tab === 'default') { ed.tab = 'default'; ed.preview_type = 'programmatic'; ed.preview_value = ''; }
    else { ed.tab = (tab === 'upload' || tab === 'library') ? tab : 'ai'; }
    if (D.modal === 'cover-edit') renderModal();
  }
  function coverPick(kind, url) {
    var ed = D.coverEditor; if (!ed) return;
    if (kind === 'programmatic') { ed.preview_type = 'programmatic'; ed.preview_value = ''; }
    else { ed.preview_type = kind; ed.preview_value = String(url || ''); }
    D.coverError = ''; D.coverNote = '已选为候选，点「保存并应用」后生效。';
    if (D.modal === 'cover-edit') renderModal();
  }
  async function coverGenerate() {
    var ed = D.coverEditor; if (!ed || D.coverBusy) return;
    var prompt = String(ed.prompt || '').trim();
    if (!prompt) { D.coverError = '先写一句你想要的画面，例如：暖黄傍晚的农场，水彩插画风，不出现文字'; D.coverNote = ''; renderModal(); return; }
    D.coverBusy = true; D.coverError = ''; D.coverNote = ''; renderModal();
    try {
      var r = await api('/media/generate', { method: 'POST', body: { prompt: prompt } });
      var img = r && r.image;
      if (!img || !img.url) throw new Error('没有拿到生成结果');
      var cur = D.coverEditor;
      if (cur) {
        var cands = (cur.candidates || []).slice();
        cands.unshift({ url: img.url, source: img.source || 'generate', id: img.id || '', prompt: img.prompt || prompt });
        if (cands.length > 4) cands = cands.slice(0, 4);
        cur.candidates = cands; cur.preview_type = 'ai'; cur.preview_value = img.url;
        D.coverNote = '候选已生成（还没有应用）。点选你满意的那张，再点「保存并应用」。';
        await refreshMedia();
      }
    } catch (e) { D.coverError = '生成失败：' + extractErr(e); }
    D.coverBusy = false; if (D.modal === 'cover-edit' && D.coverEditor) renderModal();
  }
  async function coverUploadFile(file) {
    if (!file || !D.coverEditor || D.coverUploading) return;
    if (String(file.type || '').indexOf('image/') !== 0) { D.coverError = '请选择一张图片（JPG / PNG / WebP / GIF / BMP）'; renderModal(); return; }
    D.coverUploading = true; D.coverError = ''; D.coverNote = ''; if (D.modal === 'cover-edit') renderModal();
    try {
      var fd = new FormData(); fd.append('file', file, file.name || '封面图片');
      var res = await fetch('/api/ai/workbench/media/upload?source=upload', { method: 'POST', body: fd });
      var j = null; try { j = await res.json(); } catch (_) {}
      if (!res.ok) { var d = j && j.detail; throw new Error(typeof d === 'string' ? d : ((d && d.message) || ('上传失败（HTTP ' + res.status + '）'))); }
      if (!j || !j.url) throw new Error('上传后没有返回图片地址');
      var ed = D.coverEditor;
      if (ed) {
        ed.preview_type = 'custom_image'; ed.preview_value = j.url;
        D.coverNote = '图片已上传并选为候选（还没有应用）。点「保存并应用」生效。';
        try {
          var r2 = await api('/media?filter=all');
          D.mediaList = r2.items || []; D.mediaCounts = { total: r2.total || 0, used: r2.used || 0, unused: r2.unused || 0 };
        } catch (_) {}
      }
    } catch (e) { D.coverError = '上传失败：' + extractErr(e); }
    D.coverUploading = false; if (D.modal === 'cover-edit' && D.coverEditor) renderModal();
  }
  async function coverRenameInline() {
    var ed = D.coverEditor; if (!ed || D.coverBusy) return;
    if (ed.kind !== 'book') { D.coverError = '文件夹改名请从文件夹的「⋯」菜单进入'; renderModal(); return; }
    var name = String(ed.name || '').trim();
    if (!name) { D.coverError = '书名不能为空'; D.coverNote = ''; renderModal(); return; }
    var cur = bookById(ed.id);
    if (cur && name === String(cur.title || '')) { D.coverNote = '书名没有变化。'; renderModal(); return; }
    D.coverBusy = true; D.coverError = ''; D.coverNote = ''; renderModal();
    try {
      await api('/books/' + encodeURIComponent(ed.id), { method: 'PATCH', body: { title: name } });
      await refreshLibrary();
      if (D.coverEditor) D.coverEditor.name = name;
      D.coverNote = '书名已更新为《' + name + '》，书架、阅读器和对话成果卡已同步。';
      if (D.view === 'shelf' || D.view === 'chat') renderContent();
    } catch (e) { D.coverError = '改名失败：' + extractErr(e); }
    D.coverBusy = false; if (D.modal === 'cover-edit' && D.coverEditor) renderModal();
  }
  async function saveCoverEdit() {
    var ed = D.coverEditor; if (!ed || D.coverBusy || D.coverUploading) return;
    var ptype = ed.preview_type || 'programmatic'; var pval = String(ed.preview_value || '').trim();
    var pname = String(ed.name || '').trim();
    if (ptype !== 'programmatic' && !pval) { D.coverError = '还没有选好封面图片'; D.coverNote = ''; renderModal(); return; }
    if (ed.kind === 'book' && !pname) { D.coverError = '书名不能为空'; D.coverNote = ''; renderModal(); return; }
    D.coverBusy = true; D.coverError = ''; D.coverNote = ''; renderModal();
    try {
      if (ed.kind === 'folder') {
        await api('/folders/' + encodeURIComponent(ed.id), { method: 'PATCH', body: { cover_type: ptype, cover_value: ptype === 'programmatic' ? '' : pval } });
      } else {
        var cur = bookById(ed.id);
        if (cur && pname && pname !== String(cur.title || '')) await api('/books/' + encodeURIComponent(ed.id), { method: 'PATCH', body: { title: pname } });
        await api('/books/' + encodeURIComponent(ed.id) + '/cover', { method: 'PUT', body: { cover_type: ptype, cover_value: ptype === 'programmatic' ? '' : pval } });
      }
      await Promise.allSettled([refreshLibrary(), refreshMedia()]);
      D.coverBusy = false;
      var doneName = ed.name; var doneKind = ed.kind;
      D.modal = ''; D.coverEditor = null; renderModal();
      if (D.view === 'shelf' || D.view === 'chat' || D.view === 'reader') renderContent();
      toast(doneKind === 'book' ? (doneName ? '已保存并应用' : '已保存') : '文件夹封面已保存并应用');
    } catch (e) { D.coverBusy = false; D.coverError = '保存失败：' + extractErr(e); if (D.modal === 'cover-edit' && D.coverEditor) renderModal(); }
  }
  function openBookRename(id) {
    var b = bookById(id); if (!b) { toast('找不到这本书', true); return; }
    D.menuId = String(id); D.coverBookTitle = String(b.title || ''); D.modalError = ''; D.modal = 'book-rename'; renderModal();
  }
  async function saveBookRename() {
    if (D.shelfBusy) return;
    var b = bookById(D.menuId); if (!b) { toast('找不到这本书', true); return; }
    var name = String(D.coverBookTitle || '').trim();
    if (!name) { D.modalError = '书名不能为空'; renderModal(); return; }
    if (name === String(b.title || '')) { D.modal = ''; D.modalError = ''; renderModal(); return; }
    D.shelfBusy = true; D.modalError = ''; renderModal();
    try {
      await api('/books/' + encodeURIComponent(D.menuId), { method: 'PATCH', body: { title: name } });
      await refreshLibrary();
      D.shelfBusy = false; D.modal = ''; renderModal();
      if (D.view === 'shelf' || D.view === 'chat') renderContent();
      toast('书名已改为《' + name + '》');
    } catch (e) { D.shelfBusy = false; D.modalError = '改名失败：' + extractErr(e); renderModal(); }
  }
  function readVisionForm() {
    var g = function (id) { var e = $(id); return e ? e.value : ''; };
    var vf = D.visionForm || { base_url: '', model: '', api_key: '' };
    vf.base_url = g('#stVisionBase').trim(); vf.model = g('#stVisionModel').trim(); vf.api_key = g('#stVisionKey').trim();
    D.visionForm = vf; return vf;
  }
  async function saveVisionConfig(clear) {
    if (D.visionBusy) return;
    var f = readVisionForm();
    D.visionBusy = true; D.visionError = ''; D.visionSaved = ''; renderModal();
    try {
      var payload = clear ? { base_url: '', api_key: '', model: '', clear_key: true, use_main: false } : { base_url: f.base_url || '', model: f.model || '', clear_key: false, use_main: false };
      if (!clear && f.api_key) payload.api_key = f.api_key;
      var r = await api('/vision-config', { method: 'PUT', body: payload });
      D.visionCfg = r || null;
      D.visionForm = { base_url: (r && r.base_url) || '', model: (r && r.model) || '', api_key: '' };
      D.visionBusy = false;
      D.visionSaved = clear ? '已清除专用识图设置：回到「主模型优先 + 本机 OCR 兜底」。' : (r && r.model ? '已保存：之后发图会用「' + (r.effective_model || r.model) + '」识图。' : '已保存：识图先尝试主对话模型；不支持看图时纯文字图片用本机 OCR。');
      if (D.modal === 'config') renderModal();
      toast('识图设置已保存到本机');
    } catch (e) { D.visionBusy = false; D.visionError = '保存失败：' + extractErr(e); if (D.modal === 'config') renderModal(); }
  }
  function closeModal() {
    if (D.modal === 'facts') { var t = $('#stFactsDraft'); if (t) D.factsDraft = t.value; }
    D.modal = ''; D.modalError = ''; renderModal();
  }
  /* ---------- actions ---------- */
  async function sendMessage(textOverride) {
    if (D.busy || D.chatUploadBusy || D.chatAttachBusy) return;
    var text = String(textOverride !== undefined ? textOverride : (D.input || '')).trim();
    var files = (D.chatFiles || []).slice();
    if (!text && !files.length) { focusInput(); return; }
    if (!D.status || !D.status.ready) { toast('请先配置 AI 接口，再开始对话'); openConfig(); return; }
    var wantImg = !!D.wantImage;
    D.busy = true; D.busyText = wantImg ? '正在画画，可能要等几十秒…' : '正在理解并生成内容，长文会多花一点时间…'; D.error = ''; D.retryText = ''; D.pendingUser = text;
    D.pendingAttachments = files.map(function (f) { return { kind: f.kind, name: f.name, size: f.size, previewUrl: f.previewUrl || '' }; });
    D.input = ''; D.scrollBottom = true; renderContent();
    try {
      var s = await ensureSession();
      var uploaded = [];
      for (var i = 0; i < files.length; i++) {
        var one = await uploadChatAttachment(s.id, files[i]);
        uploaded.push({ id: one.id, name: one.name || files[i].name });
      }
      var body = { message: text, lang: code, course_id: courseId() };
      if (wantImg) body.want_image = true;
      if (D.pendingArtifactId) body.artifact_id = D.pendingArtifactId;
      if (uploaded.length) body.attachments = uploaded;
      var r = await api('/sessions/' + encodeURIComponent(s.id) + '/messages', { method: 'POST', body: body });
      if (r && r.session) D.session = r.session;
      D.pendingArtifactId = '';
      if (r && r.artifact) { D.busyText = r.action === 'dialogue.create' || r.action === 'dialogue.revise' ? '正在整理演绎稿…' : '正在整理阅读稿…'; }
      // 发送成功：清空待发送附件并释放图片预览地址
      files.forEach(function (f) { try { if (f.previewUrl) URL.revokeObjectURL(f.previewUrl); } catch (_) {} });
      D.chatFiles = [];
      D.pendingAttachments = [];
      await refreshMeta();
    } catch (e) {
      D.error = extractErr(e); D.retryText = text || ' '; D.input = text; D.pendingUser = '';
    }
    D.busy = false; D.pendingUser = ''; D.pendingAttachments = []; D.scrollBottom = true; renderSide(); renderContent();
  }
  async function copyPrompt(btn) {
    var key = btn && btn.getAttribute ? (btn.getAttribute('data-key') || '') : '';
    var box = btn && btn.closest ? btn.closest('.st-prompt') : null;
    var el = box ? box.querySelector('.st-prompt-text') : null;
    var text = el ? (el.textContent || '') : '';
    if (!text) { toast('没有可复制的提示词', true); return; }
    var ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (_) { ok = false; }
    if (!ok) {
      try {
        var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta);
      } catch (_) { ok = false; }
    }
    if (ok) { D.promptCopied = key; toast('提示词已复制，可以发给能看图 / 能转换文档的 AI'); renderContent(); }
    else { toast('浏览器没有允许自动复制，请手动选中上面的提示词复制', true); }
  }
  /* ---------- 对话附件（2026-12-24）：像 DSH 一样粘贴/选择图片和文件、单独删、图文一起发 ---------- */
  var ATTACH_KIND_RE = /^(png|jpe?g|gif|webp|bmp)$/;
  var ATTACH_OK_RE = /^(png|jpe?g|gif|webp|bmp|txt|md|pdf|doc|docx|rtf|csv|tsv|json|epub|xls|xlsx|ppt|pptx|zip)$/;
  function chatAttachExt(name) { var s = String(name || ''); var i = s.lastIndexOf('.'); return i >= 0 ? s.slice(i + 1).toLowerCase() : ''; }
  function addChatFiles(list) {
    var arr = Array.prototype.slice.call(list || []); if (!arr.length) return;
    if (!D.chatFiles) D.chatFiles = [];
    var added = 0;
    arr.forEach(function (file) {
      if (!file) return;
      var name = String(file.name || '').trim() || (String(file.type || '').indexOf('image/') === 0 ? '粘贴的图片.png' : '文件.txt');
      var ext = chatAttachExt(name);
      if (!ATTACH_OK_RE.test(ext)) { toast('暂不支持这种文件类型：' + name + '（可以发图片、文本、PDF、Word、Excel、PPT 或压缩包）', true); return; }
      if (D.chatFiles.length >= 8) { toast('一次最多发送 8 个附件', true); return; }
      var isImg = ATTACH_KIND_RE.test(ext) || String(file.type || '').indexOf('image/') === 0;
      var limit = isImg ? 10 * 1024 * 1024 : 20 * 1024 * 1024;
      if (file.size > limit) { toast('文件太大了：单个图片不超过 10MB，其它文件不超过 20MB（' + name + '）', true); return; }
      var previewUrl = '';
      if (isImg) { try { previewUrl = URL.createObjectURL(file); } catch (_) { previewUrl = ''; } }
      D.chatFiles.push({ file: file, name: name, size: file.size || 0, kind: isImg ? 'image' : 'file', previewUrl: previewUrl });
      added++;
    });
    refreshChatAttachBar();
    if (added) focusInput();
  }
  function removeChatFile(idx) {
    if (!D.chatFiles || !isFinite(idx) || idx < 0 || idx >= D.chatFiles.length) return;
    var f = D.chatFiles[idx];
    try { if (f && f.previewUrl) URL.revokeObjectURL(f.previewUrl); } catch (_) {}
    D.chatFiles.splice(idx, 1);
    refreshChatAttachBar();
    focusInput();
  }
  function chatAttachChipsHtml() {
    var fs = D.chatFiles || [];
    return fs.map(function (f, i) {
      return '<span class="st-attach-chip' + (f.kind === 'image' ? ' is-img' : '') + '">' +
        (f.kind === 'image' && f.previewUrl ? '<img src="' + esc(f.previewUrl) + '" alt="' + esc(f.name) + '">' : '<span class="st-attach-ico" aria-hidden="true">' + icon('copy') + '</span>') +
        '<span class="st-attach-name" title="' + esc(f.name) + '">' + esc(f.name) + '</span>' +
        '<button type="button" class="st-attach-x" data-st="attach-remove" data-idx="' + i + '" aria-label="移除附件 ' + esc(f.name) + '" title="移除">×</button></span>';
    }).join('');
  }
  function refreshChatAttachBar() {
    var bar = $('#stAttachBar'); if (!bar) return;
    var fs = D.chatFiles || [];
    bar.classList.toggle('is-empty', !fs.length);
    bar.innerHTML = chatAttachChipsHtml();
  }
  function pendingAttachmentsHtml() {
    var fs = D.pendingAttachments || []; if (!fs.length) return '';
    return '<div class="st-msg-atts">' + fs.map(function (f) {
      if (f.kind === 'image' && f.previewUrl) return '<span class="st-msg-img is-pending"><img src="' + esc(f.previewUrl) + '" alt="' + esc(f.name || '图片') + '"></span>';
      return '<span class="st-msg-file"><span>' + icon('copy') + '</span><b>' + esc(f.name || '附件') + '</b></span>';
    }).join('') + '</div>';
  }
  function safeAttachUrl(u) { u = String(u || '').trim(); return /^\/api\/ai\/workbench\/files\/[A-Za-z0-9._-]+$/.test(u) ? u : ''; }
  function userAttachmentsHtml(atts) {
    if (!atts || !atts.length) return '';
    var out = '';
    atts.forEach(function (a) {
      if (!a || typeof a !== 'object') return;
      var u = safeAttachUrl(a.url || ''); if (!u) return;
      if (a.kind === 'image') out += '<a class="st-msg-img" href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc(a.name || '图片') + '"><img src="' + esc(u) + '" alt="' + esc(a.name || '图片') + '" loading="lazy"></a>';
      else out += '<a class="st-msg-file" href="' + esc(u) + '" target="_blank" rel="noopener" download title="' + esc(a.name || '附件') + '"><span>' + icon('copy') + '</span><b>' + esc(a.name || '附件') + '</b><small>' + esc(fmtSize(Number(a.size) || 0)) + '</small></a>';
    });
    return out ? '<div class="st-msg-atts">' + out + '</div>' : '';
  }
  async function uploadChatAttachment(sid, item) {
    var fd = new FormData();
    fd.append('file', item.file, item.name || '附件');
    var res = await fetch('/api/ai/workbench/sessions/' + encodeURIComponent(sid) + '/attachments', { method: 'POST', body: fd });
    var j = null; try { j = await res.json(); } catch (_) { j = null; }
    if (!res.ok) {
      var msg = (j && j.detail && (j.detail.message || j.detail)) || (j && j.message) || ('上传失败（HTTP ' + res.status + '）');
      throw new Error(typeof msg === 'string' ? msg : '上传失败');
    }
    return j || {};
  }
  function speakWordPop(word) {
    var w = String(word || '').trim(); if (!w) return;
    var lang = (window.DSAIProfile && window.DSAIProfile.speechTag) || code;
    if (window.DSVoice && typeof DSVoice.speak === 'function') {
      try { DSVoice.speak(w, { lang: lang, engine: 'neural', onError: function (err) { toast('朗读失败：' + (err && err.message || err || '本机语音暂不可用'), true); } }); return; }
      catch (e) { toast('朗读失败：' + extractErr(e), true); return; }
    }
    toast('本机朗读组件尚未就绪', true);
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
    var kind = D.confirmKind || 'artifact';
    var title = '移出书架？', btn = '移出书架';
    var note = '这份' + (function(){var a=libItem(D.confirmId);return a?kindLabel(a.kind):'成果';})() + '会从书架删除，但对话记录仍保留。';
    if (kind === 'folder') { title = '删除文件夹？'; note = '删除文件夹不会删除里面的成果，它们会回到「未分类」。'; btn = '删除文件夹'; }
    else if (kind === 'book') { title = '删除电子书？'; note = '连同阅读进度与全部章节一并移出书架，不可恢复。'; btn = '删除电子书'; }
    else if (kind === 'session') { title = '删除这场对话？'; note = '聊天记录会被删除，但书架里已经生成的成果和电子书会保留。'; btn = '删除对话'; }
    el.innerHTML = '<div class="st-modal st-small"><div class="st-modal-head"><div><h3>' + title + '</h3></div><button type="button" class="st-xbtn" data-st="close-modal">×</button></div><div class="st-modal-body"><p class="st-modal-note">' + note + '</p></div><div class="st-modal-foot"><span></span><button type="button" class="btn" data-st="close-modal">取消</button><button type="button" class="btn btn--gold" data-st="confirm-delete">' + btn + '</button></div></div>';
  }
  async function confirmDelete() {
    var kind = D.confirmKind || 'artifact';
    var path = kind === 'folder' ? '/folders/' + encodeURIComponent(D.confirmId) : kind === 'book' ? '/books/' + encodeURIComponent(D.confirmId) : kind === 'session' ? '/sessions/' + encodeURIComponent(D.confirmId) : '/artifacts/' + encodeURIComponent(D.confirmId);
    var done = kind === 'folder' ? '文件夹已删除' : kind === 'book' ? '电子书已删除' : kind === 'session' ? '对话已删除' : '已移出书架';
    try {
      await api(path, { method: 'DELETE' });
      D.modal = ''; renderModal();
      if (kind === 'session' && D.session && String(D.session.id) === String(D.confirmId)) {
        // 删掉的是正在看的对话：回到新对话状态（阅读器里正在读的成果不受影响）
        D.session = null; D.curSid = ''; D.pendingArtifactId = ''; D.error = ''; D.retryText = ''; D.pendingUser = ''; D.pendingUserHtml = ''; saveUI();
      }
      await refreshMeta();
      if (kind === 'session') { renderSide(); renderTop(); if (D.view === 'chat') renderContent(); }
      else if (D.view === 'shelf') renderContent();
      toast(done);
    } catch (e) { D.modalError = extractErr(e); renderModal(); toast(extractErr(e), true); }
  }
  async function saveFolder() {
    if (D.shelfBusy) return;
    var name = String(D.folderDraft || '').trim();
    if (!name) { D.modalError = '文件夹名称不能为空'; renderModal(); return; }
    if (name.length > 24) { D.modalError = '文件夹名称最长 24 字'; renderModal(); return; }
    D.shelfBusy = true; D.modalError = '';
    try {
      if (D.editFolderId) await api('/folders/' + encodeURIComponent(D.editFolderId), { method: 'PATCH', body: { name: name } });
      else await api('/folders', { method: 'POST', body: { name: name } });
      var msg = D.editFolderId ? '已重命名' : '已新建文件夹';
      D.modal = ''; renderModal(); await refreshMeta(); if (D.view === 'shelf') renderContent(); toast(msg);
    } catch (e) { D.modalError = extractErr(e); renderModal(); toast(extractErr(e), true); }
    finally { D.shelfBusy = false; }
  }
  async function saveSessionRename() {
    if (D.sessionBusy) return;
    var id = D.sessionMenuId;
    if (!id) return;
    var name = String(D.sessionDraft || '').trim().replace(/\s+/g, ' ');
    if (!name) { D.modalError = '对话标题不能为空'; renderModal(); return; }
    if (name.length > 40) { D.modalError = '对话标题最长 40 个字'; renderModal(); return; }
    D.sessionBusy = true; D.modalError = ''; renderModal();
    try {
      var s = await api('/sessions/' + encodeURIComponent(id), { method: 'PATCH', body: { title: name } });
      D.modal = ''; renderModal();
      if (D.session && String(D.session.id) === String(id)) D.session.title = (s && s.title) || name;
      await refreshMeta();
      renderSide(); renderTop();
      toast('对话已重命名');
    } catch (e) { D.modalError = extractErr(e); renderModal(); toast(extractErr(e), true); }
    finally { D.sessionBusy = false; }
  }
  async function doMove(folderId) {
    if (!D.moveTarget) return;
    var mt = D.moveTarget;
    var path = mt.kind === 'book' ? '/books/' + encodeURIComponent(mt.id) + '/move' : '/artifacts/' + encodeURIComponent(mt.id) + '/move';
    try { await api(path, { method: 'POST', body: { folder_id: folderId } }); D.modal = ''; renderModal(); await refreshMeta(); if (D.view === 'shelf') renderContent(); toast('已移动'); } catch (e) { D.modalError = extractErr(e); renderModal(); toast(extractErr(e), true); }
  }
  function openBook(bookId) {
    var bk = bookById(bookId);
    var chapters = (D.library || []).filter(function (x) { return x && (x.kind === 'reading' || x.kind === 'book') && x.book_id && String(x.book_id) === String(bookId) && Number(x.chapter_no) > 0; }).sort(function (x, y) { return Number(x.chapter_no) - Number(y.chapter_no); });
    var target = '';
    var lastId = bk && Number(bk.last_article_id) || 0;
    if (lastId) { chapters.forEach(function (x) { if (!target && articleNum(x.id) === lastId) target = x.id; }); }
    if (!target && chapters.length) target = chapters[0].id;
    if (target) openReader(target);
    else toast('这本书的章节还在整理中，稍后再试', true);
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
    if (act === 'session-menu') { var sm = sessionById(t.getAttribute('data-id') || ''); if (!sm) return; D.sessionMenuId = sm.id; D.modalError = ''; D.modal = 'session-menu'; renderModal(); return; }
    if (act === 'session-rename') { var sr = sessionById(D.sessionMenuId); if (!sr) return; D.sessionDraft = sr.title || ''; D.modalError = ''; D.modal = 'session-rename'; renderModal(); return; }
    if (act === 'session-save') { saveSessionRename(); return; }
    if (act === 'session-delete') { D.confirmKind = 'session'; D.confirmId = D.sessionMenuId; D.modalError = ''; D.modal = 'confirm-delete'; renderModal(); return; }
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
    if (act === 'upload-chat-file') { pickChatBookFile(); return; }
    if (act === 'chat-attach-file') { var ai = $('#stChatAttachInput'); if (ai) ai.click(); return; }
    if (act === 'attach-remove') { removeChatFile(Number(t.getAttribute('data-idx'))); return; }
    if (act === 'draft-confirm') { sendMessage('确认，按这个方案整理入库吧'); return; }
    if (act === 'draft-discard') { sendMessage('先不入库，把这份草稿放下吧'); return; }
    if (act === 'copy-prompt') { copyPrompt(t); return; }
    if (act === 'toggle-image') { toggleImage(); return; }
    if (act === 'image-set-cover') { setImageAsCover(t.getAttribute('data-book-id') || '', t.getAttribute('data-url') || '', t); return; }
    if (act === 'image-set-folder-cover') { setImageAsFolderCover(t.getAttribute('data-folder-id') || '', t.getAttribute('data-url') || '', t); return; }
    if (act === 'imgcfg-save') { saveImageConfig(); return; }
    if (act === 'media-open') { openMediaLibrary(); return; }
    if (act === 'media-filter') { D.mediaFilter = t.getAttribute('data-kind') || 'all'; D.modalError = ''; renderModal(); return; }
    if (act === 'media-refresh') { reloadMediaModal(); return; }
    if (act === 'media-vision') { var mvi = mediaById(t.getAttribute('data-id')); visionMedia(t.getAttribute('data-id') || '', !!(mvi && (mvi.vision_status === 'ok' || mvi.vision_status === 'ocr'))); return; }
    if (act === 'media-delete') { deleteMedia(t.getAttribute('data-id') || ''); return; }
    if (act === 'media-set-cover') { D.mediaPickId = t.getAttribute('data-id') || ''; D.modalError = ''; D.modal = 'media-target'; renderModal(); return; }
    if (act === 'media-back') { D.modal = 'media-library'; D.modalError = ''; renderModal(); return; }
    if (act === 'media-target-pick') { applyMediaCover(t.getAttribute('data-media-id') || '', t.getAttribute('data-kind') || 'book', t.getAttribute('data-target-id') || ''); return; }
    if (act === 'cover-edit-open') { openCoverEditor(t.getAttribute('data-kind') === 'folder' ? 'folder' : 'book', t.getAttribute('data-id') || ''); return; }
    if (act === 'book-rename-open') { openBookRename(t.getAttribute('data-id') || ''); return; }
    if (act === 'book-rename-save') { saveBookRename(); return; }
    if (act === 'cover-tab') { coverTab(t.getAttribute('data-tab') || 'ai'); return; }
    if (act === 'cover-generate') { coverGenerate(); return; }
    if (act === 'cover-pick') { coverPick(t.getAttribute('data-kind') || 'custom_image', t.getAttribute('data-url') || ''); return; }
    if (act === 'cover-save') { saveCoverEdit(); return; }
    if (act === 'cover-rename') { coverRenameInline(); return; }
    if (act === 'vision-save') { saveVisionConfig(false); return; }
    if (act === 'vision-clear') { saveVisionConfig(true); return; }
    if (act === 'filter') { D.filter = t.getAttribute('data-kind') || 'all'; if (D.filter === 'uncat') D.folder = 0; renderContent(); return; }
    if (act === 'upload-book') {
      // 电子书上传统一走 AI 对话：先切到对话页再选文件，解析成草稿后和 AI 商量，不再一键直接入库。
      if (D.chatUploadBusy) { toast('正在解析上一个文件，稍等一下'); return; }
      D.view = 'chat'; D.error = ''; renderSide(); renderTop(); renderContent();
      toast('在对话里上传：先解析成草稿、和你商量目录，确认后才入库');
      pickChatBookFile(); return;
    }
    if (act === 'open-reader') { var id = t.getAttribute('data-id'); openReader(id); if (D.library.length && !libItem(id)) refreshLibrary(); return; }
    if (act === 'open-practice') { openPractice(t.getAttribute('data-id')); return; }
    if (act === 'reader-toc') { if (D.readerPanel === 'toc') { closeReaderDock(); } else { closeExplain(); D.pagerOpen = false; D.readerPanel = 'toc'; renderContent(); } return; }
    if (act === 'reader-font-toggle') { if (D.readerPanel === 'font') { closeReaderDock(); } else { closeExplain(); D.pagerOpen = false; D.readerPanel = 'font'; renderContent(); } return; }
    if (act === 'reader-panel-close') { closeReaderDock(); return; }
    if (act === 'reader-immersive') { toggleImmersive(); return; }
    if (act === 'reader-font') { D.fontLevel = Math.max(0, Math.min(3, Number(t.getAttribute('data-level')) || 0)); saveReaderPrefs(); renderContent(); return; }
    if (act === 'reader-line') { D.lineLevel = Math.max(0, Math.min(2, Number(t.getAttribute('data-level')) || 0)); saveReaderPrefs(); renderContent(); return; }
    if (act === 'reader-density') { D.densityLevel = Math.max(0, Math.min(4, Number(t.getAttribute('data-level')) || 0)); saveReaderPrefs(); renderContent(); return; }
    if (act === 'reader-page-prev') { turnPage(-1); return; }
    if (act === 'reader-page-next') { turnPage(1); return; }
    if (act === 'reader-page-jump') { closeExplain(); D.readerPanel = ''; D.pagerOpen = true; paintPagedReader(); var pj = $('#stPageInput'); if (pj) { pj.focus(); try { pj.select(); } catch (_) {} } return; }
    if (act === 'reader-page-go') { var pgIn = $('#stPageInput'); if (pgIn) gotoPage(pgIn.value); return; }
    if (act === 'reader-toc-retry') { refreshLibrary().then(function () { if (D.view === 'reader') renderContent(); }); return; }
    if (act === 'chapter-jump') { jumpReaderChapter(t.getAttribute('data-id') || ''); return; }
    if (act === 'reader-toc-group') { jumpReaderSection(t.getAttribute('data-index') || '0'); return; }
    if (act === 'reader-translate') { translateCurrentChapter(); return; }
    if (act === 'reader-mode') { D.mode = t.getAttribute('data-mode') === 'orig' ? 'orig' : 'bi'; renderContent(); return; }
    if (act === 'reader-speak') { if (D.speech === 'paused' && D.speakingScope === 'all' && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(0, readingSentences(D.artifact).length - 1, 'all'); return; }
    if (act === 'reader-speak-sentence') { var si = D.selectedSent; if (!(si >= 0) || !D.artifact) return; if (D.speech === 'paused' && D.speakingScope === 'sentence' && D.speakingAnchor === si && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(si, si, 'sentence'); return; }
    if (act === 'reader-speak-from') { var fi = D.selectedSent; if (!(fi >= 0) || !D.artifact) return; if (D.speech === 'paused' && D.speakingScope === 'from' && D.speakingAnchor === fi && window.DSVoice) { DSVoice.resume(); D.speech = 'playing'; syncReaderVoiceUi(); } else speakReading(fi, readingSentences(D.artifact).length - 1, 'from'); return; }
    if (act === 'reader-pause') { try { if (D.speech === 'paused') { DSVoice.resume(); D.speech = 'playing'; } else if (D.speech === 'playing') { DSVoice.pause(); D.speech = 'paused'; } } catch (_) { D.speech = 'paused'; } syncReaderVoiceUi(); return; }
    if (act === 'reader-stop') { stopReading(); renderContent(); return; }
    if (act === 'clear-sent') { closeReaderDock(); return; }
    if (act === 'ex-locate') {
      // 阅读器 v4：点击精讲里固定的原句 → 收起精讲面板，翻回/留在正文对应位置并保持明显高亮，滚动到该句。
      if (D.selectedSent >= 0) {
        var keepSent = D.selectedSent;
        closeReaderPanelsState();
        D.selectedSent = keepSent;
        if (D.view === 'reader' && D.artifact && isReadArt(D.artifact)) { updateReaderDock(); ensurePagedLayout(); }
        scrollToSelectedSentence();
      }
      return;
    }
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
    if (act === 'wordpop-speak') { e.preventDefault(); e.stopPropagation(); speakWordPop(t.getAttribute('data-w') || ''); return; }
    if (act === 'explain-retry') { if (D.selectedSent >= 0) loadExplain(D.selectedSent, true); return; }
    if (act === 'ask-modify') { askModify(); return; }
    if (act === 'folder-pick') { D.folder = Number(t.getAttribute('data-id') || 0); if (D.filter === 'uncat') D.filter = 'all'; renderContent(); return; }
    if (act === 'folder-new') { D.editFolderId = 0; D.folderDraft = ''; D.modalError = ''; D.modal = 'folder-edit'; renderModal(); return; }
    if (act === 'folder-menu') { D.menuId = Number(t.getAttribute('data-id') || 0); D.modalError = ''; D.modal = 'folder-menu'; renderModal(); return; }
    if (act === 'folder-rename') { var rf = null; (D.folders || []).forEach(function (x) { if (Number(x.id) === Number(D.menuId)) rf = x; }); if (!rf) return; D.editFolderId = Number(rf.id); D.folderDraft = rf.name || ''; D.modalError = ''; D.modal = 'folder-edit'; renderModal(); return; }
    if (act === 'folder-save') { saveFolder(); return; }
    if (act === 'folder-delete') { D.confirmKind = 'folder'; D.confirmId = D.menuId; D.modalError = ''; D.modal = 'confirm-delete'; renderModal(); return; }
    if (act === 'artifact-menu') { D.menuId = t.getAttribute('data-id') || ''; D.moveTarget = { kind: 'artifact', id: D.menuId }; D.modalError = ''; D.modal = 'artifact-menu'; renderModal(); return; }
    if (act === 'artifact-delete') { D.confirmKind = 'artifact'; D.confirmId = D.menuId; D.modalError = ''; D.modal = 'confirm-delete'; renderModal(); return; }
    if (act === 'book-menu') { D.menuId = t.getAttribute('data-id') || ''; D.moveTarget = { kind: 'book', id: D.menuId }; D.modalError = ''; D.modal = 'book-menu'; renderModal(); return; }
    if (act === 'book-delete') { D.confirmKind = 'book'; D.confirmId = D.menuId; D.modalError = ''; D.modal = 'confirm-delete'; renderModal(); return; }
    if (act === 'move-open') { D.modalError = ''; D.modal = 'move'; renderModal(); return; }
    if (act === 'move-pick') { doMove(Number(t.getAttribute('data-id') || 0)); return; }
    if (act === 'open-book') { openBook(t.getAttribute('data-id') || ''); return; }
    if (act === 'retry-library') { refreshLibrary(); return; }
    if (act === 'delete-artifact') { D.confirmKind = 'artifact'; D.confirmId = t.getAttribute('data-id'); D.modal = 'confirm-delete'; renderModal(); return; }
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
    else if (t.id === 'stFolderDraft') D.folderDraft = t.value;
    else if (t.id === 'stSessionDraft') D.sessionDraft = t.value;
    else if (t.id === 'stBookTitleDraft') D.coverBookTitle = t.value;
    else if (t.id === 'stCoverTitle') { if (D.coverEditor) D.coverEditor.name = t.value; }
    else if (t.id === 'stCoverPrompt') { if (D.coverEditor) D.coverEditor.prompt = t.value; }
    else if (t.id === 'stVisionBase' || t.id === 'stVisionModel' || t.id === 'stVisionKey') readVisionForm();
    else if (t.id === 'stCfgBase' || t.id === 'stCfgModel' || t.id === 'stCfgKey' || t.id === 'stCfgProvider') { if (D.configForm) { readCfgForm(); } }
  });
  // 对话输入框：支持 Ctrl+V 直接粘贴图片（与文字可以一起发送、可单独删除）
  document.addEventListener('paste', function (e) {
    var t = e.target; if (!t || t.id !== 'stInput' || D.busy || D.view !== 'chat') return;
    var dt = e.clipboardData || window.clipboardData; if (!dt) return;
    var files = [];
    try {
      if (dt.items && dt.items.length) { for (var i = 0; i < dt.items.length; i++) { var it = dt.items[i]; if (it.kind === 'file') { var f = it.getAsFile(); if (f) files.push(f); } } }
      if (!files.length && dt.files && dt.files.length) files = Array.prototype.slice.call(dt.files);
    } catch (_) { files = []; }
    if (!files.length) return;
    var hasText = false; try { hasText = !!(dt.types && Array.prototype.indexOf.call(dt.types, 'text/plain') >= 0); } catch (_) {}
    if (!hasText) e.preventDefault();
    addChatFiles(files);
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t) return;
    if (t.id === 'stCfgProvider') { var p = null, ps = (D.config && D.config.presets) || []; for (var i = 0; i < ps.length; i++) if (ps[i].id === t.value) p = ps[i]; if (p && D.configForm) { D.configForm.provider = p.id; if (p.base_url) D.configForm.base_url = p.base_url; if (p.models && p.models.length) D.configForm.model = p.models[0]; renderModal(); } }
    else if (t.id === 'stBookFile') { var bf = t.files && t.files[0]; t.value = ''; if (bf) importBook(bf); }
    else if (t.id === 'stChatBookFile') { var cf = t.files && t.files[0]; t.value = ''; if (cf) uploadChatBook(cf); }
    else if (t.id === 'stChatAttachInput') { var afs = Array.prototype.slice.call(t.files || []); t.value = ''; addChatFiles(afs); }
    else if (t.id === 'stCoverUploadFile') { var uf = t.files && t.files[0]; t.value = ''; if (uf) coverUploadFile(uf); }
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && t.id === 'stInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); return; }
    if (t && t.id === 'stPInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendPractice(); return; }
    if (t && t.id === 'stPageInput' && e.key === 'Enter') { e.preventDefault(); gotoPage(t.value); return; }
    if (t && t.id === 'stBookTitleDraft' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveBookRename(); return; }
    if (t && (t.id === 'stCoverTitle' || t.id === 'stCoverPrompt') && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); if (t.id === 'stCoverTitle') coverRenameInline(); else coverGenerate(); return; }
    if (e.key === 'Escape') { if (D.modal) { closeModal(); return; } if (D.pagerOpen) { D.pagerOpen = false; paintPagedReader(); return; } if (D.readerPanel) { closeReaderDock(); return; } if (wordPopOpen) { closeWordPop(); return; } if (D.selectedSent >= 0) { closeExplain(); if (D.view === 'reader') { paintPagedReader(); updateReaderDock(); } return; } if (D.immersive && !document.fullscreenElement) { exitImmersive(); e.preventDefault(); } return; }
    if (D.view === 'reader' && !D.modal && !D.readerPanel && !D.pagerOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) { e.preventDefault(); turnPage(e.key === 'ArrowRight' ? 1 : -1); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('rsent')) { e.preventDefault(); selectReaderSentence(Number(t.getAttribute('data-rsent'))); }
  });
  function selectReaderSentence(i) {
    if (!isFinite(i)) return;
    if (wordPopOpen) closeWordPop();
    if (D.selectedSent === i && D.readerPanel === 'explain') { closeReaderDock(); return; }
    D.selectedSent = i; D.readerPanel = 'explain'; D.pagerOpen = false;
    loadExplain(i, false);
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
    if (isBookArt(D.artifact)) scheduleBookProgress();
    syncReaderProgress(false);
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
    if (e.target && e.target.closest && e.target.closest('#stReaderDock, .st-reader-dock')) return;
    if (e.target && e.target.closest && e.target.closest('.st-wtok')) return;
    var pi = expFromEvent(e);
    if (pi >= 0) { e.preventDefault(); setActiveExp(D.activeExp === pi && window.innerWidth <= 1180 ? -1 : pi); return; }
    var t = e.target && e.target.closest && e.target.closest('.rsent'); if (t) selectReaderSentence(Number(t.getAttribute('data-rsent')));
  });
  // 阅读器 v3.1：精讲 / 设置 / 目录在底部停靠；点正文空白、纸张空白或其它地方时自动收起（点在底板内、句子或切换按钮上除外）。
  document.addEventListener('click', function (e) {
    if (D.view !== 'reader' || !D.readerPanel) return;
    var el = e.target && e.target.closest ? e.target : null;
    if (!el || el.closest('#stReaderDock, .st-reader-dock')) return;
    if (el.closest('.rsent, .st-wtok, [data-st="reader-toc"], [data-st="reader-font-toggle"], [data-st="explain-retry"], .st-word-pop, #stWordPop, .st-wpop, [data-st="wordpop-close"], [data-st="wordpop-speak"]')) return;
    closeReaderDock();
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
    if (D.immersive) exitImmersive(true);
    D.view = 'chat'; D.input = ''; D.error = ''; D.retryText = ''; D.pendingUser = ''; D.selectedSent = -1; D.filter = 'all'; D.scrollBottom = true; stopReading(); saveUI();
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
    await Promise.allSettled([refreshStatus(), refreshSessions(), refreshLibrary(), refreshProfile(), refreshImageConfig(), refreshReaderPrefs()]);
    if (seq !== D.nonce) return;
    if (!D.session && D.curSid) { await openSession(D.curSid); }
    else if (!D.session && D.view === 'chat' && D.sessions.length) { await openSession(D.sessions[0].id); }
    renderChrome(); renderSide(); renderTop(); renderContent();
    setTimeout(notifyParentReady, 0);
  }
  window.DSAIStudio = { active: true, version: '20261222-r79', state: D, openConfig: openConfig, go: goView, refresh: refreshMeta };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
