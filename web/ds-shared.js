/* 全局设置 + 统一神经语音朗读（所有页面共用）
 * window.DSShared: 全局设置/主题/设备/音色
 * window.DSVoice : Edge-TTS 朗读队列（暂停/继续/停止、分角色、逐句回调）
 */
(function () {
  'use strict';
  if (window.DSShared && window.DSVoice) return;

  var LS = 'ds-shared-settings-v1';
  var LEGACY_THEME = 'ds-word-theme';
  // 音频混音版本 3：扬声器与耳机分别记忆线性增益；100% = 原始振幅 1.0×，
  // 0–300% 覆盖衰减到最高 3.0× 放大，经 WebAudio 动态限幅保护后输出。
  var AUDIO_MIX_VERSION = 3;
  var MAX_VOLUME_PERCENT = 300;
  var MAX_AMPLIFIER_GAIN = 3.0;
  var FALLBACK_VOICES = [
    { id: 'en-US-AriaNeural', name: 'Aria', desc: '美式 · 自然女声' },
    { id: 'en-US-JennyNeural', name: 'Jenny', desc: '美式 · 亲切女声' },
    { id: 'en-US-AvaNeural', name: 'Ava', desc: '美式 · 清晰女声' },
    { id: 'en-US-EmmaNeural', name: 'Emma', desc: '美式 · 温柔女声' },
    { id: 'en-US-GuyNeural', name: 'Guy', desc: '美式 · 浑厚男声' },
    { id: 'en-US-AndrewNeural', name: 'Andrew', desc: '美式 · 沉稳男声' },
    { id: 'en-US-BrianNeural', name: 'Brian', desc: '美式 · 轻松男声' },
    { id: 'en-GB-HollieNeural', name: 'Hollie', desc: '英式 · 优雅女声' },
    { id: 'en-GB-OliverNeural', name: 'Oliver', desc: '英式 · 绅士男声' },
    { id: 'en-AU-NatashaNeural', name: 'Natasha', desc: '澳式 · 明快女声' },
    { id: 'en-AU-WilliamMultilingualNeural', name: 'William', desc: '澳式 · 多语男声' },
    { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓', desc: '普通话 · 自然女声' },
    { id: 'zh-CN-YunxiNeural', name: '云希', desc: '普通话 · 青年男声' },
    { id: 'ja-JP-NanamiNeural', name: 'Nanami', desc: '日语 · 自然女声' },
    { id: 'ko-KR-SunHiNeural', name: 'SunHi', desc: '韩语 · 女声' },
    { id: 'fr-FR-DeniseNeural', name: 'Denise', desc: '法语 · 女声' },
    { id: 'de-DE-KatjaNeural', name: 'Katja', desc: '德语 · 女声' },
    { id: 'es-ES-ElviraNeural', name: 'Elvira', desc: '西班牙语 · 女声' },
    { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana', desc: '俄语 · 女声' }
  ];
  var DEFAULTS = {
    theme: 'light',
    outputDevice: 'auto',
    inputDevice: 'auto',
    voiceNarrator: 'en-US-AriaNeural',
    voiceA: 'en-US-GuyNeural',
    voiceB: 'en-US-JennyNeural',
    voiceC: 'en-GB-OliverNeural',
    voiceD: 'en-GB-HollieNeural',
    style: 'natural',
    pitch: 0,
    speed: 0.7,
    multiVoice: true,
    volumeSpeaker: 150,
    volumeHeadphone: 35,
    audioMixVersion: AUDIO_MIX_VERSION,
    packAnim: 'full'
  };
  var STYLES = {
    natural: { name: '自然讲述', pitch: 0, rate: 1.0 },
    lively: { name: '活泼明快', pitch: 8, rate: 1.06 },
    gentle: { name: '温柔舒缓', pitch: 3, rate: 0.96 },
    calm: { name: '沉稳冷静', pitch: -4, rate: 0.95 },
    radio: { name: '电台播报', pitch: -1, rate: 1.02 }
  };
  // Edge 音色必须与朗读文本的语种匹配。全局设置里的音色选择只覆盖英语；
  // 日/韩/法/德/西默认使用各自语种的音色，绝不拿英语音色去读其他语言。
  var LANGUAGE_VOICES = {
    ja: { narrator: 'ja-JP-NanamiNeural', assistant: 'ja-JP-KeitaNeural', A: 'ja-JP-KeitaNeural', B: 'ja-JP-NanamiNeural', C: 'ja-JP-KeitaNeural', D: 'ja-JP-NanamiNeural' },
    ko: { narrator: 'ko-KR-SunHiNeural', assistant: 'ko-KR-InJoonNeural', A: 'ko-KR-InJoonNeural', B: 'ko-KR-SunHiNeural', C: 'ko-KR-InJoonNeural', D: 'ko-KR-SunHiNeural' },
    fr: { narrator: 'fr-FR-DeniseNeural', assistant: 'fr-FR-HenriNeural', A: 'fr-FR-HenriNeural', B: 'fr-FR-DeniseNeural', C: 'fr-FR-HenriNeural', D: 'fr-FR-DeniseNeural' },
    de: { narrator: 'de-DE-KatjaNeural', assistant: 'de-DE-ConradNeural', A: 'de-DE-ConradNeural', B: 'de-DE-KatjaNeural', C: 'de-DE-ConradNeural', D: 'de-DE-KatjaNeural' },
    es: { narrator: 'es-ES-ElviraNeural', assistant: 'es-ES-AlvaroNeural', A: 'es-ES-AlvaroNeural', B: 'es-ES-ElviraNeural', C: 'es-ES-AlvaroNeural', D: 'es-ES-ElviraNeural' }
  };
  var ROLE_PITCH = { narrator: 0, assistant: 0, A: -3, B: 4, C: -5, D: 3, user: 4 };
  var LANGS = { en: '英语', zh: '中文', ja: '日语', ko: '韩语', fr: '法语', de: '德语', es: '西班牙语', ru: '俄语', pt: '葡萄牙语', it: '意大利语', ar: '阿拉伯语', hi: '印地语' };

  var settings = loadSettings();
  var voices = FALLBACK_VOICES.slice();
  var devices = { outputs: [], inputs: [], auto_output: '', auto_input: '', default_output: '', headphones_detected: false, available: false };
  // 当前实际生效的输出类别。未能确认设备时先按耳机保守音量，绝不在未知设备上直接放大。
  var outputRoute = { mode: 'headphone', name: '', confirmed: false, source: 'fallback', checkedAt: 0 };
  var outputRouteSeq = 0;
  var outputRoutePromise = null;
  var routeWatchTimer = null;
  var routeDebounceTimer = null;
  var outputKeepAlive = null;
  var voicesLoaded = false;
  var devicesLoaded = false;
  var devicesPromise = null;
  var root, fab, overlay, mini, toastEl, docOverlay, docFrame;
  var modalOpen = false, ackOpen = false, ackLoaded = false, ackLastFocus = null;
  var previewing = false;
  var learningCatalog = null;
  var learningProfile = null;
  var backupMessage = '';
  var backupState = { loading: false, items: [], roots: [], loaded: false, error: '', selected: '', preview: null, confirm: null, busy: false, notice: '', version: '' };
  var updateState = { loading: false, checked: false, info: null, data: null, error: '' };
  var miniState = { state: 'idle', part: null, visible: false };

  function clampSpeed(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 1;
    // 0.5×–1.6× 覆盖慢速跟读到快速复习；Edge / SAPI / 本地神经语音共用这一范围。
    return Math.max(0.5, Math.min(1.6, Math.round(n * 100) / 100));
  }
  function loadSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { s = {}; }
    var out = Object.assign({}, DEFAULTS, s);
    var storedMixVersion = Number(s.audioMixVersion) || 0;
    if (storedMixVersion < 2) {
      // 旧版本保存设置时会把默认 1.0× 一起写进 localStorage；只迁移仍是旧默认的值，
      // 不覆盖用户此前明确调过的其他语速。新版本保存后会记录 audioMixVersion，不再重置。
      if (s.speed === undefined || s.speed === null || Number(s.speed) === 1) out.speed = DEFAULTS.speed;
    }
    // 音频混音版本 3 重新启用分设备音量：旧的单一音量不自动复制到两套，
    // 否则用户此前为外放调大的数值会直接带到耳机；两种输出先回到各自的安全默认。
    if (storedMixVersion < 3) {
      out.volumeSpeaker = DEFAULTS.volumeSpeaker;
      out.volumeHeadphone = DEFAULTS.volumeHeadphone;
    }
    delete out.volume;
    if (!s.theme) {
      try {
        var t = localStorage.getItem(LEGACY_THEME);
        if (t === 'dark' || t === 'light') out.theme = t;
      } catch (e) {}
    }
    out.speed = clampSpeed(out.speed);
    out.theme = out.theme === 'dark' ? 'dark' : 'light';
    if (!out.voiceNarrator) out.voiceNarrator = DEFAULTS.voiceNarrator;
    if (!out.voiceA) out.voiceA = DEFAULTS.voiceA;
    if (!out.voiceB) out.voiceB = DEFAULTS.voiceB;
    if (!out.voiceC) out.voiceC = DEFAULTS.voiceC;
    if (!out.voiceD) out.voiceD = DEFAULTS.voiceD;
    if (!STYLES[out.style]) out.style = 'natural';
    out.pitch = Math.max(-10, Math.min(10, Number(out.pitch) || 0));
    out.volumeSpeaker = clampVolumePercent(out.volumeSpeaker, DEFAULTS.volumeSpeaker);
    out.volumeHeadphone = clampVolumePercent(out.volumeHeadphone, DEFAULTS.volumeHeadphone);
    out.audioMixVersion = AUDIO_MIX_VERSION;
    // 开包动画为全语言共用偏好。首次升级时迁移旧版单词页里的布尔开关，
    // 之后完全由全局三档（完整 / 轻量 / 关闭）控制。
    if (s.packAnim === undefined) {
      try {
        var legacyWord = JSON.parse(localStorage.getItem('ds-word-module-v6') || 'null');
        if (legacyWord && legacyWord.ui && legacyWord.ui.packAnim === false) out.packAnim = 'off';
      } catch (e) {}
    }
    out.packAnim = normalizePackAnim(out.packAnim, 'full');
    return out;
  }
  function clampVolumePercent(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) n = Number(fallback);
    if (!isFinite(n)) n = DEFAULTS.volumeHeadphone;
    return Math.max(0, Math.min(MAX_VOLUME_PERCENT, Math.round(n)));
  }
  function normalizePackAnim(v, fallback) {
    if (v === 'full' || v === 'light' || v === 'off') return v;
    if (v === true) return 'full';
    if (v === 'pack') return 'light';
    if (v === false) return 'off';
    return fallback || 'full';
  }
  function persist() {
    try { localStorage.setItem(LS, JSON.stringify(settings)); } catch (e) {}
  }
  function legacyDeviceValue() {
    var d = settings.outputDevice;
    return (!d || d === 'auto' || d === 'default') ? '' : d;
  }
  function syncLegacy() {
    try { localStorage.setItem(LEGACY_THEME, settings.theme); } catch (e) {}
    // 兼容旧模块自己的本地设置存储
    try {
      var raw = localStorage.getItem('ds-word-module-v6');
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && obj.ui) {
          obj.ui.theme = settings.theme;
          obj.ui.audioOutput = legacyDeviceValue();
          localStorage.setItem('ds-word-module-v6', JSON.stringify(obj));
        }
      }
    } catch (e) {}
    try { localStorage.setItem('ds-grammar-audio', legacyDeviceValue()); } catch (e) {}
    try {
      var rawAi = localStorage.getItem('ds-ai-ui');
      if (rawAi) {
        var aiObj = JSON.parse(rawAi);
        if (aiObj) {
          aiObj.theme = settings.theme;
          aiObj.audioDevice = legacyDeviceValue();
          localStorage.setItem('ds-ai-ui', JSON.stringify(aiObj));
        }
      }
    } catch (e) {}
  }
  function applyTheme() {
    var th = settings.theme === 'dark' ? 'dark' : 'light';
    if (document.documentElement.getAttribute('data-theme') !== th) {
      document.documentElement.setAttribute('data-theme', th);
    }
    try { localStorage.setItem(LEGACY_THEME, th); } catch (e) {}
    postAcknowledgementTheme();
  }
  function emit(kind, detail) {
    try {
      window.dispatchEvent(new CustomEvent('ds-shared-change', { detail: Object.assign({ kind: kind }, detail || {}) }));
    } catch (e) {}
  }
  function save(patch, opts) {
    opts = opts || {};
    var prevTheme = settings.theme;
    var prevPackAnim = settings.packAnim;
    Object.assign(settings, patch || {});
    settings.speed = clampSpeed(settings.speed);
    settings.theme = settings.theme === 'dark' ? 'dark' : 'light';
    settings.volumeSpeaker = clampVolumePercent(settings.volumeSpeaker, DEFAULTS.volumeSpeaker);
    settings.volumeHeadphone = clampVolumePercent(settings.volumeHeadphone, DEFAULTS.volumeHeadphone);
    settings.audioMixVersion = AUDIO_MIX_VERSION;
    delete settings.volume;
    settings.packAnim = normalizePackAnim(settings.packAnim, 'full');
    persist();
    applyTheme();
    syncLegacy();
    var volumeChanged = !!(patch && (('volumeSpeaker' in patch) || ('volumeHeadphone' in patch)));
    if (volumeChanged) applyActiveVolume(true);
    if (!opts.noUI) updateModalUI();
    if (patch && ('outputDevice' in patch)) {
      refreshOutputMode(true).then(function () {
        applyActiveVolume(true);
        if (!opts.noUI) updateModalUI();
      });
    }
    if (prevTheme !== settings.theme || (patch && ('theme' in patch))) {
      emit('theme', { theme: settings.theme });
    }
    if (prevPackAnim !== settings.packAnim) {
      emit('motion', { packAnim: settings.packAnim });
    }
    emit('settings', { settings: getSettings() });
  }
  function getSettings() { return Object.assign({}, settings); }

  function tr(key, fallback) {
    try {
      if (window.DSI18n && window.DSI18n.t) {
        var v = window.DSI18n.t(key);
        if (v && v !== key) return v;
      }
    } catch (e) {}
    return fallback || key;
  }
  function ensureLearning() {
    var jobs = [];
    if (!learningCatalog) {
      jobs.push(fetch('/api/learning/catalog').then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.languages) learningCatalog = d;
      }).catch(function () {}));
    }
    jobs.push(fetch('/api/learning/profile').then(function (r) { return r.json(); }).then(function (d) {
      if (d) learningProfile = Object.assign({ backup: {} }, d);
    }).catch(function () {}));
    return Promise.all(jobs);
  }
  function refreshLearningProfile() {
    return fetch('/api/learning/profile', { cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        // A failed refresh must keep the last known profile instead of
        // replacing it with an error body (which could blank the course UI).
        if (!r.ok) throw new Error((d && d.detail) || '读取档案失败');
        if (d) learningProfile = Object.assign({ backup: {} }, d);
        return learningProfile;
      });
    }).catch(function () { return learningProfile; });
  }
  function putLearningProfile(patch) {
    return fetch('/api/learning/profile', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch || {})
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (!r.ok) throw new Error((d && d.detail) || '保存失败');
        learningProfile = Object.assign({ backup: {} }, d);
        try { window.dispatchEvent(new CustomEvent('ds-profile-change', { detail: { profile: learningProfile } })); } catch (e) {}
        return learningProfile;
      });
    });
  }
  function fillLearningSelects() {
    if (!root) return;
    var cat = learningCatalog || {};
    var prof = learningProfile || { backup: {} };
    var uiSel = root.querySelector('#dssUiLang');
    if (uiSel && cat.ui_languages) {
      var autoLabel = tr('gsAutoLang', '跟随系统');
      try {
        if (window.DSI18n && window.DSI18n.detectSystem) {
          var sys = window.DSI18n.detectSystem();
          var sysObj = (cat.ui_languages || []).find(function (x) { return x.code === sys; });
          if (sysObj) autoLabel += '（' + sysObj.native + '）';
        }
      } catch (e) {}
      uiSel.innerHTML = '<option value="">' + esc(autoLabel) + '</option>' + cat.ui_languages.map(function (l) {
        return '<option value="' + esc(l.code) + '">' + esc(l.native) + '</option>';
      }).join('');
      uiSel.value = prof.ui_language || '';
    }
    var learnSel = root.querySelector('#dssLearnLang');
    if (learnSel && cat.languages) {
      learnSel.innerHTML = cat.languages.map(function (l) {
        return '<option value="' + esc(l.code) + '">' + esc(l.native + ' · ' + l.zh) + '</option>';
      }).join('');
      learnSel.value = prof.learning_language || 'en';
    }
    var goalSel = root.querySelector('#dssGoal');
    if (goalSel && cat.goals) {
      goalSel.innerHTML = cat.goals.map(function (g) {
        return '<option value="' + esc(g.code) + '">' + esc(tr(g.key, g.code)) + '</option>';
      }).join('');
      goalSel.value = prof.goal || 'daily';
    }
    var levelSel = root.querySelector('#dssLevel');
    if (levelSel && cat.levels) {
      levelSel.innerHTML = cat.levels.map(function (lv) {
        return '<option value="' + esc(lv.code) + '">' + esc(tr(lv.key, lv.code) + ' · ' + lv.cefr) + '</option>';
      }).join('');
      levelSel.value = prof.level || 'starter';
    }
    var bEn = root.querySelector('#dssBackupEnable');
    var bDir = root.querySelector('#dssBackupDir');
    var bHint = root.querySelector('#dssBackupHint');
    var dEl = root.querySelector('#dssDataDir');
    var b = prof.backup || {};
    if (bEn) bEn.checked = !!b.enabled;
    if (bDir && document.activeElement !== bDir) bDir.value = b.directory || '';
    if (bHint) {
      var last = b.last_at ? (tr('gsLastBackup', '上次备份') + '：' + b.last_at + (b.last_file ? ' · ' + b.last_file : '')) : (tr('gsLastBackup', '上次备份') + '：' + tr('gsNever', '从未备份'));
      bHint.textContent = last + (backupMessage ? ' · ' + backupMessage : '') + (backupState.notice ? ' · ' + backupState.notice : '');
    }
    if (dEl) dEl.textContent = (prof.data_dir ? tr('gsDataDir', '数据位置') + '：' + prof.data_dir : '');
  }

  /* ---------------- DOM ---------------- */
  function injectStyle() {
    if (document.getElementById('ds-shared-css')) return;
    var link = document.createElement('link');
    link.id = 'ds-shared-css';
    link.rel = 'stylesheet';
    link.href = '/static/ds-shared.css?v=20261220-r26';
    document.head.appendChild(link);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ensureRoot() {
    if (root) return;
    injectStyle();
    root = document.createElement('div');
    root.id = 'dsSharedRoot';
    root.innerHTML =
      '<button type="button" class="dss-fab" id="dsSharedFab" title="全局设置：主题 / 设备 / 语音合成" aria-label="全局设置：主题 / 设备 / 语音合成">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.54 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.54a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.3 9c.24.6.82 1.02 1.56 1.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z"/>' +
        '</svg><span>全局设置</span></button>' +
      '<div class="dss-overlay" id="dsSharedOverlay">' +
        '<div class="dss-modal" role="dialog" aria-modal="true" aria-label="全局设置">' +
          '<h3 data-i18n="gsTitle">全局设置</h3>' +
          '<div class="dss-sub" data-i18n="gsSub">主题、放音与麦克风设备、语音合成音色和语气在这里统一设置，所有页面共享。</div>' +
          '<div class="dss-section">' +
            '<h4 data-i18n="gsAppearance">外观</h4>' +
            '<div class="dss-row"><label data-i18n="gsTheme">界面主题</label><div class="dss-seg" id="dssThemeSeg">' +
              '<button type="button" data-theme="light" data-i18n="gsLight">浅色 · 晴空</button>' +
              '<button type="button" data-theme="dark" data-i18n="gsDark">深色 · 深空</button>' +
            '</div></div>' +
            '<div class="dss-row"><label data-i18n="gsPackAnim">开包动画</label><div class="dss-seg" id="dssPackAnimSeg" role="group" aria-label="开包动画">' +
              '<button type="button" data-pack-anim="full" aria-pressed="true">完整</button>' +
              '<button type="button" data-pack-anim="light" aria-pressed="false">轻量</button>' +
              '<button type="button" data-pack-anim="off" aria-pressed="false">关闭</button>' +
            '</div></div>' +
            '<div class="dss-hint" id="dssPackAnimHint">完整：撕开卡包后逐词飞出；轻量：保留撕开，不逐词飞出；关闭：跳过开包，直接进入学习。全语言共用，系统开启“减少动态效果”时自动省略动画。</div>' +
          '</div>' +
          '<div class="dss-section" id="dssAiSection" style="display:none">' +
            '<h4>AI 接口与密钥</h4>' +
            '<div class="dss-row"><label>AI 接入配置</label><div class="dss-inline">' +
              '<button type="button" class="dss-btn" id="dssAiConfigBtn">配置 API 接口与密钥</button>' +
              '<span class="dss-hint">服务商、Base URL、模型与 API Key 仅保存在本机；配置入口统一放在这里。</span>' +
            '</div></div>' +
          '</div>' +
          '<div class="dss-section" style="display:none">' +
            '<h4 data-i18n="gsLearning">语言与学习计划</h4>' +
            '<div class="dss-row"><label data-i18n="gsUiLang">界面语言</label><select id="dssUiLang"></select></div>' +
            '<div class="dss-row"><label data-i18n="gsLearnLang">学习语言</label><select id="dssLearnLang"></select></div>' +
            '<div class="dss-row"><label data-i18n="gsGoal">学习目标</label><select id="dssGoal"></select></div>' +
            '<div class="dss-row"><label data-i18n="gsLevel">当前水平</label><select id="dssLevel"></select></div>' +
            '<div class="dss-hint" data-i18n="changeAnytime">以上设置之后都可以随时修改</div>' +
          '</div>' +
          '<div class="dss-section">' +
            '<h4 data-i18n="gsAudio">音频设备</h4>' +
            '<div class="dss-row"><label data-i18n="gsOutput">朗读输出</label><select id="dssOutDevice"></select></div>' +
            '<div class="dss-hint" id="dssOutHint">自动：跟随系统默认输出（系统会优先使用耳机）；如果播放设备不对，再在这里手动切换。</div>' +
            '<div class="dss-row"><label data-i18n="gsInput">麦克风输入</label><select id="dssInDevice"></select></div>' +
            '<div class="dss-hint" id="dssInHint">自动：优先使用电脑内置麦克风，避免带走你的蓝牙耳机。</div>' +
            '<div class="dss-row" style="margin-top:10px"><label for="dssSpeed">全局语速（所有语音）</label><div class="dss-inline">' +
              '<input type="range" id="dssSpeed" min="0.5" max="1.6" step="0.05" style="flex:1;min-width:120px" aria-label="全局语速">' +
              '<span id="dssSpeedVal" style="font-size:12px;color:var(--dss-muted);min-width:42px">0.70×</span>' +
            '</div></div>' +
            '<div class="dss-hint">默认 0.70×（比原来慢 30%），对所有语种、词句朗读和语音对话统一生效；可在 0.50×–1.60× 之间调整，越往左越慢。</div>' +
          '</div>' +
          '<div class="dss-section" id="dssVolumeSection">' +
            '<h4 data-i18n="gsVolume">音量</h4>' +
            '<div class="dss-route-line"><span class="dss-route-dot" aria-hidden="true"></span><span id="dssVolumeRoute" role="status" aria-live="polite">当前输出：正在确认设备…</span></div>' +
            '<div class="dss-volume-cards">' +
              '<div class="dss-volume-card" id="dssVolumeSpeakerCard" data-mode="speaker">' +
                '<div class="dss-volume-head"><span class="dss-volume-name">扬声器 / 外放</span><span class="dss-volume-badge">当前生效</span><output id="dssVolumeSpeakerVal" class="dss-volume-val" for="dssVolumeSpeaker">150%</output></div>' +
                '<input type="range" id="dssVolumeSpeaker" class="dss-range dss-volume-range" min="0" max="300" step="5" aria-label="扬声器音量" aria-describedby="dssVolumeSpeakerState dssVolumeHint">' +
                '<div class="dss-volume-status" id="dssVolumeSpeakerState" role="status" aria-live="polite"></div>' +
              '</div>' +
              '<div class="dss-volume-card" id="dssVolumeHeadphoneCard" data-mode="headphone">' +
                '<div class="dss-volume-head"><span class="dss-volume-name">耳机 / 耳麦</span><span class="dss-volume-badge">当前生效</span><output id="dssVolumeHeadphoneVal" class="dss-volume-val" for="dssVolumeHeadphone">35%</output></div>' +
                '<input type="range" id="dssVolumeHeadphone" class="dss-range dss-volume-range" min="0" max="300" step="5" aria-label="耳机音量" aria-describedby="dssVolumeHeadphoneState dssVolumeHint">' +
                '<div class="dss-volume-status" id="dssVolumeHeadphoneState" role="status" aria-live="polite"></div>' +
              '</div>' +
            '</div>' +
            '<div class="dss-hint" id="dssVolumeHint">两套音量分开记忆：扬声器默认 150%（1.5×），耳机默认 35%（0.35×），戴耳机不会沿用外放的高音量。范围 0–300%：0 静音，100% 为原始振幅，超过 100% 会被放大并经过限幅防破音；不确定设备时先按耳机音量保守输出。拖动即时生效，松开后自动发一声提示音，按当前实际输出判断是否合适。</div>' +
            '<div class="dss-inline" style="margin-top:8px">' +
              '<button type="button" class="dss-btn" id="dssVolumePreviewBtn">试听当前朗读</button>' +
              '<button type="button" class="dss-btn" id="dssVolumeCueBtn">再听提示音</button>' +
              '<span class="dss-hint" id="dssCueState" role="status" aria-live="polite">调好音量后，用提示音判断响度。</span>' +
            '</div>' +
          '</div>' +
          '<div class="dss-section">' +
            '<h4 data-i18n="gsVoice">语音合成（多语种神经语音）</h4>' +
            '<div class="dss-voice-grid">' +
              '<label class="dss-vfield"><span data-i18n="gsVoiceNarrator">旁白音色</span><select id="dssVoiceNarrator"></select></label>' +
              '<label class="dss-vfield"><span data-i18n="gsVoiceA">角色 A / AI 搭档音色</span><select id="dssVoiceA"></select></label>' +
              '<label class="dss-vfield"><span data-i18n="gsVoiceB">角色 B / 你的台词音色</span><select id="dssVoiceB"></select></label>' +
              '<label class="dss-vfield"><span data-i18n="gsVoiceC">角色 C 音色</span><select id="dssVoiceC"></select></label>' +
              '<label class="dss-vfield"><span data-i18n="gsVoiceD">角色 D 音色</span><select id="dssVoiceD"></select></label>' +
            '</div>' +
            '<div class="dss-row" style="margin-top:10px"><label data-i18n="gsStyle">语气风格</label><select id="dssStyle"></select></div>' +
            '<div class="dss-row"><label data-i18n="gsPitch">音高</label><div class="dss-inline">' +
              '<input type="range" id="dssPitch" min="-10" max="10" step="1" style="flex:1;min-width:120px">' +
              '<span id="dssPitchVal" style="font-size:12px;color:var(--dss-muted);min-width:42px">+0</span>' +
            '</div></div>' +
            '<div class="dss-row"><label data-i18n="gsMulti">分饰多角</label><div class="dss-inline">' +
              '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer"><input type="checkbox" id="dssMultiVoice"> 朗读对白时自动切换角色音色（最多 A / B / C / D 四角）</label>' +
            '</div></div>' +
            '<div class="dss-inline" style="margin-top:8px">' +
              '<button type="button" class="dss-btn" id="dssPreviewBtn">试听音色（多角色）</button>' +
              '<span class="dss-hint" id="dssPreviewHint" data-i18n="gsPreviewHint">需要联网生成神经语音，首次合成约 1–3 秒。</span>' +
            '</div>' +
          '</div>' +
          '<div class="dss-section">' +
            '<h4 data-i18n="gsBackup">备份与迁移</h4>' +
            '<div class="dss-row"><label data-i18n="gsBackupEnable">自动备份</label><div class="dss-inline">' +
              '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer"><input type="checkbox" id="dssBackupEnable"> <span data-i18n="gsBackupEnableHint">开启后会自动把 DeepSpace 的学习进度、设置、数据库与脱敏对话记录打包到你选择的文件夹；不会打包 API Key。</span></label>' +
            '</div></div>' +
            '<div class="dss-row"><label data-i18n="gsBackupDir">备份目录</label><div class="dss-inline">' +
              '<input type="text" id="dssBackupDir" data-i18n-ph="gsBackupDirPh" placeholder="例如 D:\\DeepSpaceBackup" style="flex:1;min-width:160px;padding:7px 9px;border:1px solid var(--dss-line);border-radius:9px;background:var(--dss-input-bg,#fff);color:inherit;font:inherit;font-size:12.5px">' +
              '<button type="button" class="dss-btn" id="dssBackupNow" data-i18n="gsBackupNow">立即备份</button>' +
            '</div></div>' +
            '<div class="dss-hint" id="dssBackupHint" role="status" aria-live="polite"></div>' +
            '<div class="dss-hint" id="dssDataDir"></div>' +
            '<div class="dss-hint">备份包含清单、文件大小与 SHA-256 校验值；恢复前必须验证通过，并会自动再生成一份 pre-restore 回滚包。迁移只需在新设备选择同一备份包并确认恢复。</div>' +
            '<div class="dss-backup-tools">' +
              '<div class="dss-inline">' +
                '<select id="dssBackupPick" aria-label="选择要验证或恢复的备份包" style="flex:1;min-width:170px;padding:7px 9px;border:1px solid var(--dss-line);border-radius:9px;background:var(--dss-input-bg,#fff);color:inherit;font:inherit;font-size:12.5px"><option value="">正在读取备份列表…</option></select>' +
                '<button type="button" class="dss-btn" id="dssBackupRefresh">刷新列表</button>' +
              '</div>' +
              '<div class="dss-inline">' +
                '<button type="button" class="dss-btn" id="dssBackupVerify">验证备份包</button>' +
                '<button type="button" class="dss-btn" id="dssBackupRestore" disabled>恢复此备份…</button>' +
                '<span class="dss-hint" id="dssBackupListInfo" role="status" aria-live="polite"></span>' +
              '</div>' +
              '<div class="dss-backup-preview" id="dssBackupPreview" role="status" aria-live="polite"></div>' +
              '<div class="dss-backup-confirm" id="dssBackupConfirm" hidden>' +
                '<strong>确认恢复这份备份？</strong>' +
                '<p>恢复会先自动生成回滚包，再替换当前学习数据库、设置与进度；备份中的数据库会在安全条件下自动迁移。若备份不含 API Key，会保留本机现有 Key。恢复完成后请刷新页面。</p>' +
                '<div class="dss-inline"><button type="button" class="dss-btn dss-btn--primary" id="dssBackupRestoreConfirm">确认恢复并覆盖当前数据</button><button type="button" class="dss-btn" id="dssBackupRestoreCancel">取消</button></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="dss-section">' +
            '<h4>特别鸣谢</h4>' +
            '<div class="dss-ack-card">' +
              '<span class="dss-ack-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.1 5.9 6.4.3-5 3.9 1.7 6.1L12 16.3l-5.2 3.4 1.7-6.1-5-3.9 6.4-.3z"/></svg></span>' +
              '<div class="dss-ack-copy"><strong>致谢与开放许可</strong><span>谢谢每一份词典、语音与开源代码。来源、许可与使用边界，都写在这封信里。</span></div>' +
              '<button type="button" class="dss-ack-open" id="dssAckBtn">特别鸣谢<span aria-hidden="true"> →</span></button>' +
            '</div>' +
          '</div>' +
          '<div class="dss-section">' +
            '<h4>检测更新</h4>' +
            '<div class="dss-hint" id="dssUpdateCurrent">正在读取版本信息…</div>' +
            '<div class="dss-inline">' +
              '<button type="button" class="dss-btn dss-btn--primary" id="dssUpdateCheckBtn">检测更新</button>' +
              '<span class="dss-hint" id="dssUpdateFeed" role="status" aria-live="polite"></span>' +
            '</div>' +
            '<div class="dss-update-result" id="dssUpdateResult" role="status" aria-live="polite"></div>' +
          '</div>' +
          '<div class="dss-actions">' +
            '<button type="button" class="dss-btn" id="dssResetBtn" data-i18n="gsReset">恢复默认</button>' +
            '<span class="dss-spacer"></span>' +
            '<button type="button" class="dss-btn dss-btn--primary" id="dssCloseBtn" data-i18n="gsDone">完成</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dss-doc-overlay" id="dsAckOverlay" role="dialog" aria-modal="true" aria-labelledby="dsAckDialogTitle" aria-hidden="true">' +
        '<div class="dss-doc-panel">' +
          '<div class="dss-doc-bar">' +
            '<button type="button" class="dss-doc-btn" id="dssAckBackBtn"><span aria-hidden="true">←</span> 返回全局设置</button>' +
            '<div class="dss-doc-heading"><span class="dss-doc-star" aria-hidden="true">✦</span><span id="dsAckDialogTitle">特别鸣谢</span><small>ACKNOWLEDGEMENTS</small></div>' +
            '<button type="button" class="dss-doc-btn dss-doc-close" id="dssAckCloseBtn" aria-label="关闭特别鸣谢">×</button>' +
          '</div>' +
          '<div class="dss-doc-frame-wrap">' +
            '<div class="dss-doc-loading" id="dssAckLoading"><span class="dss-doc-loading-dot"></span>正在展开致谢与许可文档…</div>' +
            '<iframe id="dssAckFrame" title="特别鸣谢、开源致谢与免责声明文档" tabindex="0"></iframe>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dss-mini" id="dsVoiceMini">' +
        '<span class="dss-mini__dot" id="dsVoiceDot"></span>' +
        '<span class="dss-mini__txt" id="dsVoiceMiniTxt">朗读</span>' +
        '<button type="button" id="dsVoicePauseBtn">暂停</button>' +
        '<button type="button" id="dsVoiceStopBtn">停止</button>' +
      '</div>' +
      '<div class="dss-toast" id="dsSharedToast"></div>';
    document.body.appendChild(root);
    fab = root.querySelector('#dsSharedFab');
    overlay = root.querySelector('#dsSharedOverlay');
    docOverlay = root.querySelector('#dsAckOverlay');
    docFrame = root.querySelector('#dssAckFrame');
    mini = root.querySelector('#dsVoiceMini');
    toastEl = root.querySelector('#dsSharedToast');

    fab.addEventListener('click', function () { open(); });
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) close();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (ackOpen) { ev.stopPropagation(); closeAcknowledgements(); return; }
      if (modalOpen) { ev.stopPropagation(); close(); }
    }, true);
    var ackBtn = root.querySelector('#dssAckBtn');
    if (ackBtn) ackBtn.addEventListener('click', openAcknowledgements);
    root.querySelector('#dssAckBackBtn').addEventListener('click', closeAcknowledgements);
    root.querySelector('#dssAckCloseBtn').addEventListener('click', closeAcknowledgements);
    docOverlay.addEventListener('click', function (ev) {
      if (ev.target === docOverlay) closeAcknowledgements();
    });
    docFrame.addEventListener('load', function () {
      var loading = root.querySelector('#dssAckLoading');
      if (loading) loading.classList.add('is-off');
      postAcknowledgementTheme();
    });
    window.addEventListener('message', function (ev) {
      if (ev.origin !== window.location.origin || !docFrame || ev.source !== docFrame.contentWindow) return;
      var data = ev.data || {};
      if (data.type === 'ds-ack-close' && ackOpen) closeAcknowledgements();
    });
    root.querySelector('#dssCloseBtn').addEventListener('click', close);
    var aiConfigBtn = root.querySelector('#dssAiConfigBtn');
    if (aiConfigBtn) aiConfigBtn.addEventListener('click', function () {
      if (window.DSAIConfig && typeof window.DSAIConfig.open === 'function') {
        close();
        window.DSAIConfig.open();
      }
    });
    root.querySelector('#dssResetBtn').addEventListener('click', function () {
      var th = settings.theme;
      var prevPackAnim = settings.packAnim;
      settings = Object.assign({}, DEFAULTS, { theme: th });
      persist(); applyTheme(); syncLegacy(); updateModalUI(); applyActiveVolume(true); emit('settings', { settings: getSettings() }); emit('theme', { theme: th });
      if (prevPackAnim !== settings.packAnim) emit('motion', { packAnim: settings.packAnim });
    });
    var themeSeg = root.querySelector('#dssThemeSeg');
    themeSeg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-theme]');
      if (!b) return;
      save({ theme: b.getAttribute('data-theme') });
    });
    var packAnimSeg = root.querySelector('#dssPackAnimSeg');
    if (packAnimSeg) packAnimSeg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-pack-anim]');
      if (!b) return;
      save({ packAnim: b.getAttribute('data-pack-anim') });
    });
    root.querySelector('#dssOutDevice').addEventListener('change', function (ev) { save({ outputDevice: ev.target.value }); });
    root.querySelector('#dssInDevice').addEventListener('change', function (ev) { save({ inputDevice: ev.target.value }); });
    root.querySelector('#dssVoiceNarrator').addEventListener('change', function (ev) { save({ voiceNarrator: ev.target.value }); });
    root.querySelector('#dssVoiceA').addEventListener('change', function (ev) { save({ voiceA: ev.target.value }); });
    root.querySelector('#dssVoiceB').addEventListener('change', function (ev) { save({ voiceB: ev.target.value }); });
    root.querySelector('#dssVoiceC').addEventListener('change', function (ev) { save({ voiceC: ev.target.value }); });
    root.querySelector('#dssVoiceD').addEventListener('change', function (ev) { save({ voiceD: ev.target.value }); });
    root.querySelector('#dssStyle').addEventListener('change', function (ev) { save({ style: ev.target.value }); });
    var pitchInput = root.querySelector('#dssPitch');
    pitchInput.addEventListener('input', function () {
      settings.pitch = Math.max(-10, Math.min(10, Number(pitchInput.value) || 0));
      root.querySelector('#dssPitchVal').textContent = (settings.pitch > 0 ? '+' : '') + settings.pitch;
      persist(); syncLegacy();
      emit('settings', { settings: getSettings() });
    });
    pitchInput.addEventListener('change', function () { save({ pitch: pitchInput.value }); });
    var speedInput = root.querySelector('#dssSpeed');
    speedInput.addEventListener('input', function () {
      settings.speed = clampSpeed(speedInput.value);
      root.querySelector('#dssSpeedVal').textContent = settings.speed.toFixed(2) + '×';
      persist(); syncLegacy();
      emit('settings', { settings: getSettings() });
    });
    speedInput.addEventListener('change', function () { save({ speed: speedInput.value }); });
    [
      { mode: 'speaker', key: 'volumeSpeaker', input: root.querySelector('#dssVolumeSpeaker') },
      { mode: 'headphone', key: 'volumeHeadphone', input: root.querySelector('#dssVolumeHeadphone') }
    ].forEach(function (item) {
      item.input.addEventListener('input', function () {
        stopVolumeCue();
        settings[item.key] = clampVolumePercent(item.input.value, DEFAULTS[item.key]);
        renderVolumeControl();
        persist();
        if (outputRoute.mode === item.mode) applyActiveVolume(true);
        emit('settings', { settings: getSettings() });
      });
      item.input.addEventListener('change', function () {
        stopVolumeCue();
        var patch = {};
        patch[item.key] = item.input.value;
        save(patch);
        if (outputRoute.mode === item.mode) {
          playVolumeCue('slider');
        } else {
          var label = item.mode === 'speaker' ? '扬声器' : '耳机';
          setVolumeCueText('已保存' + label + '音量；它只在' + label + '输出生效，当前不会播放提示音。');
        }
      });
    });
    root.querySelector('#dssVolumeCueBtn').addEventListener('click', function () {
      playVolumeCue('button');
    });
    root.querySelector('#dssVolumePreviewBtn').addEventListener('click', function () {
      if (previewing) { DSVoice.stop(); return; }
      previewing = true;
      var btn = root.querySelector('#dssVolumePreviewBtn');
      btn.disabled = true; btn.textContent = '试听中…（点击停止）';
      function reset() {
        previewing = false; btn.disabled = false; btn.textContent = '试听当前朗读';
      }
      DSVoice.speak('This is the current reading volume. You can adjust it while I am speaking.', {
        lang: 'en-US', engine: 'neural', mini: false,
        onFinish: reset,
        onStop: reset,
        onError: function (e) {
          reset();
          toast(e && e.message ? e.message : '试听失败，请检查网络');
        }
      });
    });
    root.querySelector('#dssMultiVoice').addEventListener('change', function (ev) { save({ multiVoice: !!ev.target.checked }); });
    root.querySelector('#dssPreviewBtn').addEventListener('click', function () {
      if (previewing) { DSVoice.stop(); return; }
      previewing = true;
      var btn = root.querySelector('#dssPreviewBtn');
      btn.disabled = true; btn.textContent = '试听中…（点击停止）';
      var mv = settings.multiVoice;
      var parts = [{ text: 'Listen carefully to this voice. The evening breeze ruffled the pond.', role: 'narrator' }];
      if (mv) {
        parts.push({ text: '“Good morning! Would you like a cup of tea?”', role: 'A' });
        parts.push({ text: '“Yes, please. That would be lovely.”', role: 'B' });
        parts.push({ text: '“Let me show you around the old town.”', role: 'C' });
        parts.push({ text: '“Thank you, that sounds wonderful.”', role: 'D' });
      } else {
        parts.push({ text: '“Good morning! Would you like a cup of tea?”', role: 'narrator' });
      }
      DSVoice.playParts(parts, {
        mini: false,
        onFinish: function () { previewing = false; btn.disabled = false; btn.textContent = '试听音色（多角色）'; },
        onStop: function () { previewing = false; btn.disabled = false; btn.textContent = '试听音色（多角色）'; },
        onError: function (e) {
          previewing = false; btn.disabled = false; btn.textContent = '试听音色（多角色）';
          toast(e && e.message ? e.message : '试听失败，请检查网络');
        }
      });
    });
    root.querySelector('#dssUiLang').addEventListener('change', function (ev) {
      var val = ev.target.value;
      putLearningProfile({ ui_language: val }).then(function () {
        if (window.DSI18n) {
          window.DSI18n.setLang(val || window.DSI18n.detectSystem());
          if (window.DSI18n.apply) window.DSI18n.apply(document);
        }
        updateModalUI();
        toast(tr('gsSaved', '已保存'));
      }).catch(function (err) {
        toast((err && err.message) || tr('gsSaveFail', '保存失败'));
        refreshLearningProfile().then(function () { updateModalUI(); });
      });
    });
    root.querySelector('#dssLearnLang').addEventListener('change', function (ev) {
      putLearningProfile({ learning_language: ev.target.value }).then(function () {
        updateModalUI();
        toast(tr('gsSaved', '已保存'));
      }).catch(function (err) {
        toast((err && err.message) || tr('gsSaveFail', '保存失败'));
        refreshLearningProfile().then(function () { updateModalUI(); });
      });
    });
    root.querySelector('#dssGoal').addEventListener('change', function (ev) {
      putLearningProfile({ goal: ev.target.value }).then(function () {
        updateModalUI();
        toast(tr('gsSaved', '已保存'));
      }).catch(function (err) { toast((err && err.message) || tr('gsSaveFail', '保存失败')); });
    });
    root.querySelector('#dssLevel').addEventListener('change', function (ev) {
      putLearningProfile({ level: ev.target.value }).then(function () {
        updateModalUI();
        toast(tr('gsSaved', '已保存'));
      }).catch(function (err) { toast((err && err.message) || tr('gsSaveFail', '保存失败')); });
    });
    root.querySelector('#dssBackupEnable').addEventListener('change', function (ev) {
      var on = !!ev.target.checked;
      var dirInput = root.querySelector('#dssBackupDir');
      var dir = (dirInput.value || '').trim();
      if (on && !dir) {
        toast(tr('gsBackupDirPh', '例如 D:\\DeepSpaceBackup'));
        dirInput.focus();
        refreshLearningProfile().then(function () { updateModalUI(); });
        return;
      }
      putLearningProfile({ backup_enabled: on, backup_directory: dir }).then(function () {
        toast(tr('gsSaved', '已保存'));
        return refreshLearningProfile();
      }).then(function () {
        updateModalUI();
      }).catch(function (err) {
        toast((err && err.message) || tr('gsBackupFail', '备份失败'));
        refreshLearningProfile().then(function () { updateModalUI(); });
      });
    });
    root.querySelector('#dssBackupDir').addEventListener('change', function (ev) {
      var dir = (ev.target.value || '').trim();
      putLearningProfile({ backup_directory: dir }).then(function () {
        toast(tr('gsSaved', '已保存'));
        return refreshLearningProfile();
      }).then(function () {
        updateModalUI();
      }).catch(function (err) {
        toast((err && err.message) || tr('gsSaveFail', '保存失败'));
        refreshLearningProfile().then(function () { updateModalUI(); });
      });
    });
    root.querySelector('#dssBackupNow').addEventListener('click', function () {
      var btn = root.querySelector('#dssBackupNow');
      var dirInput = root.querySelector('#dssBackupDir');
      var dir = (dirInput.value || '').trim();
      if (!dir) { toast(tr('gsBackupDirPh', '例如 D:\\DeepSpaceBackup')); dirInput.focus(); return; }
      btn.disabled = true;
      btn.textContent = tr('gsBackingUp', '正在备份…');
      backupMessage = '';
      // 先保存备份目录（后端据此限定可验证/恢复的目录），再执行真实备份。
      apiJson('/api/learning/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backup_directory: dir })
      }).then(function () {
        return apiJson('/api/learning/backup/run', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ directory: dir })
        });
      }).then(function (d) {
        backupMessage = tr('gsBackupOk', '备份完成') + (d && d.file ? ' · ' + d.file : '');
        backupState.notice = '';
        backupState.selected = (d && d.name) || backupState.selected;
        toast(backupMessage);
        // 备份已落盘并自检通过，立刻结束按钮忙碌状态；后续刷新只更新展示，
        // 不能因库存/档案刷新失败而把已成功的备份改报为失败。
        btn.disabled = false;
        btn.textContent = tr('gsBackupNow', '立即备份');
        updateModalUI();
        Promise.resolve(refreshLearningProfile()).then(function () {
          updateModalUI();
          return refreshBackupInventory();
        }).then(function () {
          // The inventory panel records its own read error instead of
          // rejecting; surface that here without turning the completed
          // backup into a failed backup.
          if (backupState.error) throw new Error(backupState.error);
          updateModalUI();
        }).catch(function () {
          toast('备份已完成，但备份列表刷新失败；请稍后点“刷新”查看。');
          updateModalUI();
        });
      }, function (err) {
        backupMessage = tr('gsBackupFail', '备份失败');
        toast(backupMessage + '：' + ((err && err.message) || ''));
        btn.disabled = false;
        btn.textContent = tr('gsBackupNow', '立即备份');
        updateModalUI();
      });
    });
    root.querySelector('#dssBackupPick').addEventListener('change', function (ev) {
      backupState.selected = ev.target.value || '';
      backupState.preview = null;
      backupState.confirm = null;
      renderBackupUI();
    });
    root.querySelector('#dssBackupRefresh').addEventListener('click', function () { refreshBackupInventory(); });
    root.querySelector('#dssBackupVerify').addEventListener('click', verifySelectedBackup);
    root.querySelector('#dssBackupRestore').addEventListener('click', prepareRestore);
    root.querySelector('#dssBackupRestoreConfirm').addEventListener('click', confirmRestore);
    root.querySelector('#dssBackupRestoreCancel').addEventListener('click', function () {
      backupState.confirm = null;
      renderBackupUI();
    });
    root.querySelector('#dssUpdateCheckBtn').addEventListener('click', checkForUpdate);
    root.querySelector('#dsVoicePauseBtn').addEventListener('click', function () {
      if (DSVoice.state() === 'paused') DSVoice.resume(); else DSVoice.pause();
    });
    root.querySelector('#dsVoiceStopBtn').addEventListener('click', function () { DSVoice.stop(); });
    window.addEventListener('ds-voice-state', function (ev) {
      var d = ev.detail || {};
      miniState.state = d.state || 'idle';
      miniState.part = d.part || null;
      miniState.visible = !!d.mini && (d.state === 'loading' || d.state === 'playing' || d.state === 'paused');
      updateMini();
    });
  }
  function updateMini() {
    if (!mini) return;
    mini.classList.toggle('on', !!miniState.visible);
    if (!miniState.visible) return;
    var dot = root.querySelector('#dsVoiceDot');
    dot.classList.toggle('paused', miniState.state === 'paused');
    var txt = root.querySelector('#dsVoiceMiniTxt');
    var partTxt = miniState.part && miniState.part.text ? miniState.part.text : '';
    if (miniState.part && miniState.part.hideText) {
      // 需要保密的朗读（如拼写题）不在浮条里暴露单词内容
      txt.textContent = miniState.state === 'loading' ? '正在准备发音…' : miniState.state === 'paused' ? '已暂停' : '朗读中';
    } else {
      txt.textContent = (miniState.state === 'loading' ? '正在合成… ' : miniState.state === 'paused' ? '已暂停 · ' : '朗读中 · ') + partTxt;
    }
    root.querySelector('#dsVoicePauseBtn').textContent = miniState.state === 'paused' ? '继续' : '暂停';
  }
  function toast(msg) {
    ensureRoot();
    toastEl.textContent = String(msg || '');
    toastEl.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('on'); }, 3200);
  }
  function ensureVoices() {
    if (voicesLoaded) return Promise.resolve();
    return fetch('/api/voice/voices').then(function (r) { return r.json(); }).then(function (d) {
      if (d && Array.isArray(d.voices) && d.voices.length) {
        voices = d.voices;
        voicesLoaded = true;
      }
    }).catch(function () {});
  }
  function ensureDevices() {
    if (devicesLoaded) return Promise.resolve(devices);
    if (devicesPromise) return devicesPromise;
    devicesPromise = fetch('/api/voice/devices').then(function (r) { return r.json(); }).then(function (d) {
      if (d) {
        devices = Object.assign({ outputs: [], inputs: [], auto_output: '', auto_input: '' }, d);
        devicesLoaded = true;
      }
      return devices;
    }).catch(function () { return devices; }).finally(function () { devicesPromise = null; });
    return devicesPromise;
  }
  function voiceLang(v) {
    var id = String((v && v.id) || '');
    var m = id.match(/^([a-z]{2})-/i);
    if (m) return m[1].toLowerCase();
    return String((v && v.locale) || 'en').slice(0, 2).toLowerCase();
  }
  function fillVoiceSelect(sel, value) {
    var groups = {};
    voices.forEach(function (v) {
      var lang = voiceLang(v);
      (groups[lang] = groups[lang] || []).push(v);
    });
    var order = ['en', 'zh', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'pt', 'it', 'ar', 'hi'];
    Object.keys(groups).forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    sel.innerHTML = order.filter(function (k) { return groups[k]; }).map(function (lang) {
      var opts = groups[lang].map(function (v) {
        return '<option value="' + esc(v.id) + '">' + esc(v.name + ' · ' + (v.desc || v.locale || '')) + '</option>';
      }).join('');
      return '<optgroup label="' + esc(LANGS[lang] || lang) + '">' + opts + '</optgroup>';
    }).join('');
    if (voices.every(function (v) { return v.id !== value; })) {
      value = voices.length ? voices[0].id : value;
    }
    sel.value = value;
  }
  function fillDeviceSelect(sel, list, autoName, current, autoKey, mode) {
    var autoLabel = mode === 'input'
      ? '自动（优先内置麦克风' + (autoName ? '：' + esc(autoName) : '') + '）'
      : '自动（跟随系统默认，按扬声器 / 耳机自动匹配音量）';
    var html = '<option value="' + autoKey + '">' + autoLabel + '</option>';
    html += '<option value="default">系统默认设备</option>';
    list.forEach(function (d) {
      var label = d.name + (d.headphone ? ' ★耳机' : '') + (d.default ? '（默认）' : '');
      html += '<option value="' + esc(d.name) + '">' + esc(label) + '</option>';
    });
    sel.innerHTML = html;
    var exists = current === autoKey || current === 'default' || list.some(function (d) { return d.name === current; });
    sel.value = exists ? current : autoKey;
  }
  /* ---------------- 备份校验/恢复 与 更新检测 ---------------- */
  function apiJson(url, options) {
    return fetch(url, options).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (!r.ok) {
          var msg = (d && (d.detail || d.message)) || ('请求失败（HTTP ' + r.status + '）');
          throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
        }
        return d;
      });
    });
  }
  function formatBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  function renderBackupUI() {
    if (!root) return;
    var b = backupState;
    var pick = root.querySelector('#dssBackupPick');
    var info = root.querySelector('#dssBackupListInfo');
    var preview = root.querySelector('#dssBackupPreview');
    var verifyBtn = root.querySelector('#dssBackupVerify');
    var restoreBtn = root.querySelector('#dssBackupRestore');
    var confirmBox = root.querySelector('#dssBackupConfirm');
    var refreshBtn = root.querySelector('#dssBackupRefresh');
    if (!pick || !preview) return;
    if (!b.items.some(function (x) { return x.name === b.selected; })) b.selected = b.items.length ? b.items[0].name : '';
    pick.innerHTML = '';
    if (!b.items.length) {
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = b.loading ? '正在读取备份列表…' : (b.error ? '读取失败' : '没有找到备份包，请先点“立即备份”');
      pick.appendChild(empty);
    } else {
      b.items.forEach(function (it) {
        var opt = document.createElement('option');
        opt.value = it.name;
        opt.textContent = it.name + ' · ' + formatBytes(it.size) + ' · ' + (it.valid_manifest === false ? '清单异常' : '可验证');
        pick.appendChild(opt);
      });
      pick.value = b.selected;
    }
    pick.disabled = b.busy || b.loading || !b.items.length;
    refreshBtn.disabled = b.busy || b.loading;
    verifyBtn.disabled = b.busy || b.loading || !b.selected;
    restoreBtn.disabled = b.busy || b.loading || !b.selected || !(b.preview && b.preview.kind === 'verify' && b.preview.ok && b.preview.selected === b.selected);
    info.textContent = b.loading ? '正在读取备份列表…'
      : (b.error ? '读取失败：' + b.error
        : (b.items.length ? '共 ' + b.items.length + ' 个备份 · 当前程序数据版本 v' + (b.version || '?') : ''));
    confirmBox.hidden = !(b.confirm && b.confirm === b.selected);
    preview.innerHTML = '';
    var p = b.preview;
    function addLine(text, cls) {
      var row = document.createElement('div');
      if (cls) row.className = cls;
      row.textContent = text;
      preview.appendChild(row);
      return row;
    }
    if (!p || (p.selected && p.selected !== b.selected)) {
      addLine(b.selected ? '请先点击“验证备份包”，确认清单、校验值与数据库完整性后再恢复。' : '还没有可验证的备份包。', 'dss-hint');
      return;
    }
    if (p.pending) {
      addLine(p.pending === 'restore' ? '正在恢复备份，请稍候…' : p.pending === 'verify' ? '正在校验备份包…' : p.message || '正在处理…', 'dss-hint');
      return;
    }
    if (p.kind === 'restore' && p.ok) {
      addLine('恢复完成，请刷新页面加载恢复后的数据。', 'dss-backup-status dss-backup-status--ok');
      if (p.safety_name) addLine('恢复前安全回滚包：' + p.safety_name);
      addLine('数据库版本：v' + p.db_user_version_from + ' → v' + p.db_user_version_to + (p.migrated ? '（已完成兼容迁移）' : '（无需迁移）'));
      if (p.api_key_preserved) addLine('已保留本机 API Key（备份内未包含明文 Key）。');
      (p.warnings || []).forEach(function (w) { addLine('提示：' + w, 'dss-hint'); });
      return;
    }
    if (!p.ok) {
      addLine('校验失败，已禁止恢复：' + (p.message || '备份包不完整或格式不兼容'), 'dss-backup-status dss-backup-status--bad');
      if (p.legacy) addLine('旧版备份需先在相同或更新的数据库版本上通过完整性检查。', 'dss-hint');
      return;
    }
    addLine(p.legacy ? '旧版备份：无清单校验值，但数据库与文件结构检查通过。' : '校验通过：备份完整、校验值一致、数据库完整性正常。', 'dss-backup-status dss-backup-status--ok');
    addLine('备份包：' + p.name + '（' + formatBytes(p.size) + '）');
    addLine('创建时间：' + (p.created_at || '旧版未记录') + ' · 来源版本：' + (p.app_version || '未记录'));
    addLine('数据库版本：v' + p.db_user_version + ' → v' + p.current_supported_db_version + (p.will_migrate ? '（已在备份副本上完成迁移预检，恢复时自动迁移）' : '（已是最新结构，完整性检查通过）'));
    var files = (p.entries || []).map(function (e) { return e.path + '（' + formatBytes(e.size) + '）'; }).join('、');
    if (files) addLine('包含文件：' + files, 'dss-hint');
    (p.warnings || []).forEach(function (w) { addLine('提示：' + w, 'dss-hint'); });
  }
  function refreshBackupInventory(keepPreview) {
    if (!root) return Promise.resolve();
    backupState.loading = true;
    backupState.error = '';
    if (!keepPreview) { backupState.preview = null; backupState.confirm = null; }
    renderBackupUI();
    return apiJson('/api/learning/backup/inventory', { cache: 'no-store' }).then(function (d) {
      backupState.items = (d && d.backups) || [];
      backupState.roots = (d && d.roots) || [];
      backupState.version = (d && d.current_version) || '';
      if (!backupState.items.some(function (x) { return x.name === backupState.selected; })) backupState.selected = backupState.items.length ? backupState.items[0].name : '';
    }).catch(function (err) {
      backupState.error = (err && err.message) || '无法读取备份列表';
      // keepPreview is used while displaying an already-completed restore.
      // A list refresh failure must not clear the selected backup or the
      // success receipt (including the safety-rollback package name).
      if (!keepPreview) {
        backupState.items = [];
        backupState.selected = '';
      }
    }).then(function () {
      backupState.loading = false;
      backupState.loaded = true;
      renderBackupUI();
    });
  }
  function verifySelectedBackup() {
    var name = backupState.selected;
    if (!name || backupState.busy) return;
    backupState.busy = true;
    backupState.confirm = null;
    backupState.preview = { selected: name, pending: 'verify' };
    renderBackupUI();
    apiJson('/api/learning/backup/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: name })
    }).then(function (d) {
      if (backupState.selected === name) backupState.preview = Object.assign({ kind: 'verify', selected: name }, d);
    }).catch(function (err) {
      if (backupState.selected === name) backupState.preview = { kind: 'verify', selected: name, ok: false, message: (err && err.message) || '校验失败' };
    }).then(function () {
      backupState.busy = false;
      renderBackupUI();
    });
  }
  function prepareRestore() {
    var p = backupState.preview;
    if (!backupState.selected || !(p && p.kind === 'verify' && p.ok && p.selected === backupState.selected)) return;
    backupState.confirm = backupState.selected;
    renderBackupUI();
  }
  function confirmRestore() {
    var name = backupState.confirm;
    if (!name || backupState.busy) return;
    backupState.busy = true;
    backupState.confirm = null;
    backupState.preview = { selected: name, pending: 'restore' };
    renderBackupUI();
    apiJson('/api/learning/backup/restore', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: name, confirm: true })
    }).then(function (d) {
      var result = Object.assign({ kind: 'restore', selected: name }, d);
      backupState.notice = '恢复完成，请刷新页面加载恢复后的数据。';
      backupState.preview = result;
      backupState.busy = false;
      toast(backupState.notice);
      renderBackupUI();
      // 恢复已成功落盘：后续读取档案/库存失败不能把结果改报为“恢复失败”，
      // 也不能丢掉恢复结果与安全回滚包提示。
      Promise.resolve(refreshLearningProfile()).then(function () {
        updateModalUI();
        return refreshBackupInventory(true).then(function () {
          backupState.preview = result;
          renderBackupUI();
          if (backupState.error) throw new Error(backupState.error);
        });
      }).catch(function () {
        toast('恢复已完成，但页面数据刷新失败；请手动刷新页面并重新打开设置查看。');
        updateModalUI();
      });
    }, function (err) {
      backupState.preview = { kind: 'verify', selected: name, ok: false, message: (err && err.message) || '恢复失败' };
      toast('恢复失败：' + backupState.preview.message);
      renderBackupUI();
    }).then(function () {
      backupState.busy = false;
      renderBackupUI();
    });
  }

  function ensureUpdateInfo(force) {
    if (!root) return;
    if (updateState.info && !force) { renderUpdateUI(); return; }
    updateState.loading = true;
    updateState.error = '';
    updateState.info = null;
    renderUpdateUI();
    apiJson('/api/update/info', { cache: 'no-store' }).then(function (d) {
      updateState.info = d;
    }).catch(function (err) {
      updateState.error = (err && err.message) || '无法读取版本信息';
    }).then(function () {
      updateState.loading = false;
      renderUpdateUI();
    });
  }
  function checkForUpdate() {
    if (updateState.loading) return;
    updateState.loading = true;
    updateState.checked = false;
    updateState.data = null;
    updateState.error = '';
    renderUpdateUI();
    apiJson('/api/update/check', { cache: 'no-store' }).then(function (d) {
      updateState.data = d;
      updateState.checked = true;
    }).catch(function (err) {
      updateState.error = (err && err.message) || '检测更新失败';
    }).then(function () {
      updateState.loading = false;
      renderUpdateUI();
    });
  }
  function renderUpdateUI() {
    if (!root) return;
    var u = updateState;
    var current = root.querySelector('#dssUpdateCurrent');
    var feed = root.querySelector('#dssUpdateFeed');
    var btn = root.querySelector('#dssUpdateCheckBtn');
    var result = root.querySelector('#dssUpdateResult');
    if (!current || !result) return;
    var info = u.info;
    if (info) {
      current.textContent = '当前版本 v' + info.current_version + ' · 渠道 ' + info.channel + ' · 更新源：' + (info.feed_configured ? ('已配置（' + (info.feed_host || 'HTTPS') + '）') : '未配置');
      feed.textContent = info.feed_configured ? '点击“检测更新”读取更新清单并比较版本。' : '尚未配置更新源；部署时设置 DEEPSPACE_UPDATE_FEED_URL 后可在此检测，应用不会编造版本。';
    } else {
      current.textContent = u.error ? '无法读取版本信息：' + u.error : '正在读取版本信息…';
      feed.textContent = '';
    }
    btn.disabled = u.loading;
    btn.textContent = u.loading ? '正在检测…' : '检测更新';
    result.innerHTML = '';
    function line(text, cls, tag) {
      var el = document.createElement(tag || 'div');
      if (cls) el.className = cls;
      el.textContent = text;
      result.appendChild(el);
      return el;
    }
    if (u.error) {
      line(u.error, 'dss-update-status dss-update-status--error');
      return;
    }
    if (!u.checked || !u.data) {
      line('检测只读取版本清单，不会自动下载或安装。配置文件可在管理员侧填写更新源地址。', 'dss-hint');
      return;
    }
    var d = u.data;
    var cls = d.status === 'update_available' ? (d.update_required ? 'dss-update-status dss-update-status--required' : 'dss-update-status dss-update-status--available')
      : d.status === 'up_to_date' ? 'dss-update-status dss-update-status--ok' : 'dss-update-status dss-update-status--error';
    var label = d.status === 'update_available' ? (d.update_required ? '发现必需更新：v' + d.latest_version : '发现新版本：v' + d.latest_version)
      : d.status === 'up_to_date' ? '已是最新版本：v' + d.current_version
        : d.status === 'unconfigured' ? '未配置更新源' : ('检测失败：' + (d.message || '未知错误'));
    line(label, cls);
    if (d.message) line(d.message, 'dss-hint');
    if (d.status === 'update_available') {
      if (d.published_at) line('发布时间：' + d.published_at, 'dss-hint');
      // 后端更新接口返回 minimum_supported_version；兼容旧字段名 minimum_version。
      var minimumSupported = d.minimum_supported_version || d.minimum_version;
      if (minimumSupported) line('最低支持版本：v' + minimumSupported);
      if (d.release_notes) line(d.release_notes, 'dss-update-notes');
      if (d.release_url) {
        var rel = document.createElement('a');
        rel.href = d.release_url; rel.target = '_blank'; rel.rel = 'noopener noreferrer'; rel.textContent = '查看发布说明';
        result.appendChild(rel);
      }
      if (d.assets && d.assets.length) {
        line('可供手动下载的安装包（下载后请核对 SHA-256，不会自动安装）：', 'dss-hint dss-update-assets-title');
        var list = document.createElement('ul');
        list.className = 'dss-update-assets';
        d.assets.forEach(function (a) {
          var li = document.createElement('li');
          var link = document.createElement('a');
          link.href = a.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = a.platform + ' · ' + a.name + '（' + formatBytes(a.size) + '）';
          li.appendChild(link);
          var meta = document.createElement('div');
          meta.className = 'dss-hint';
          meta.textContent = 'SHA-256：' + a.sha256;
          li.appendChild(meta);
          list.appendChild(li);
        });
        result.appendChild(list);
      }
    }
    if (d.warnings && d.warnings.length) d.warnings.forEach(function (w) { line('提示：' + w, 'dss-hint'); });
  }

  function renderVolumeControl() {
    if (!root) return;
    ['speaker', 'headphone'].forEach(function (mode) {
      var suffix = mode === 'speaker' ? 'Speaker' : 'Headphone';
      var el = root.querySelector('#dssVolume' + suffix);
      var card = root.querySelector('#dssVolume' + suffix + 'Card');
      if (!el) return;
      var info = volumeInfo(mode);
      var pct = info.percent;
      var tone = volumeToneLabel(pct);
      el.value = String(pct);
      el.style.setProperty('--dss-fill', (pct / MAX_VOLUME_PERCENT * 100).toFixed(2) + '%');
      el.setAttribute('aria-valuetext', pct === 0 ? '静音' : pct + '%，' + tone + '，增益 ' + info.gain.toFixed(2) + ' 倍');
      if (card) card.classList.toggle('is-active', outputRoute.mode === mode);
      var val = root.querySelector('#dssVolume' + suffix + 'Val');
      if (val) val.textContent = pct === 0 ? '静音' : pct + '%';
      var state = root.querySelector('#dssVolume' + suffix + 'State');
      if (state) {
        state.textContent = pct === 0
          ? '静音 · ×0.00 · 无输出'
          : tone + ' · ×' + info.gain.toFixed(2) + ' · ' + volumeDbLabel(info.gain) + (info.gain > 1 ? ' · 限幅防破音已启用' : '');
      }
    });
    var route = root.querySelector('#dssVolumeRoute');
    if (route) {
      var active = volumeInfo();
      var outName = outputRoute.name ? ' · ' + outputRoute.name : '';
      if (outputRoute.source === 'selected') {
        route.textContent = '当前输出：' + modeLabel(outputRoute.mode) + outName + '（手动选择）';
      } else if (outputRoute.source === 'system' && outputRoute.confirmed) {
        route.textContent = '当前输出：' + modeLabel(outputRoute.mode) + outName + '（系统默认）';
      } else if (outputRoute.checkedAt) {
        route.textContent = '当前输出：暂时无法确认，先按耳机 ' + active.percent + '% 保守音量输出';
      } else {
        route.textContent = '当前输出：正在确认设备…先按耳机 ' + active.percent + '% 保守音量';
      }
    }
  }
  function updateModalUI() {
    if (!root) return;
    var seg = root.querySelector('#dssThemeSeg');
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-theme') === settings.theme);
    });
    var packSeg = root.querySelector('#dssPackAnimSeg');
    if (packSeg) Array.prototype.forEach.call(packSeg.querySelectorAll('button'), function (b) {
      var on = b.getAttribute('data-pack-anim') === settings.packAnim;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var outSel = root.querySelector('#dssOutDevice');
    fillDeviceSelect(outSel, devices.outputs || [], devices.auto_output || '', settings.outputDevice || 'auto', 'auto', 'output');
    var inSel = root.querySelector('#dssInDevice');
    fillDeviceSelect(inSel, devices.inputs || [], devices.auto_input || '', settings.inputDevice || 'auto', 'auto', 'input');
    fillVoiceSelect(root.querySelector('#dssVoiceNarrator'), settings.voiceNarrator);
    fillVoiceSelect(root.querySelector('#dssVoiceA'), settings.voiceA);
    fillVoiceSelect(root.querySelector('#dssVoiceB'), settings.voiceB);
    fillVoiceSelect(root.querySelector('#dssVoiceC'), settings.voiceC);
    fillVoiceSelect(root.querySelector('#dssVoiceD'), settings.voiceD);
    var styleSel = root.querySelector('#dssStyle');
    if (!styleSel.options.length) {
      styleSel.innerHTML = Object.keys(STYLES).map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(STYLES[k].name) + '</option>';
      }).join('');
    }
    styleSel.value = STYLES[settings.style] ? settings.style : 'natural';
    var pit = root.querySelector('#dssPitch');
    pit.value = settings.pitch;
    root.querySelector('#dssPitchVal').textContent = (settings.pitch > 0 ? '+' : '') + settings.pitch;
    var sp = root.querySelector('#dssSpeed');
    sp.value = settings.speed;
    root.querySelector('#dssSpeedVal').textContent = Number(settings.speed).toFixed(2) + '×';
    sp.setAttribute('aria-valuetext', Number(settings.speed).toFixed(2) + ' 倍速');
    root.querySelector('#dssMultiVoice').checked = !!settings.multiVoice;
    renderVolumeControl();
    var hint = root.querySelector('#dssOutHint');
    if (devices.headphones_detected) hint.textContent = '检测到耳机；自动模式跟随系统默认输出，不会再强行切换耳机，避免蓝牙断开重连。下方扬声器与耳机音量分别记忆。';
    else hint.textContent = '自动模式跟随系统默认输出；若声音走错设备，再手动选择。下方音量会按当前实际输出自动切换。';
    var btn = root.querySelector('#dssPreviewBtn');
    if (!previewing) { btn.disabled = false; btn.textContent = '试听音色（多角色）'; }
    fillLearningSelects();
  }
  function open() {
    ensureRoot();
    modalOpen = true;
    var aiSection = root.querySelector('#dssAiSection');
    if (aiSection) aiSection.style.display = (window.DSAIConfig && typeof window.DSAIConfig.open === 'function') ? '' : 'none';
    overlay.classList.add('on');
    if (window.DSI18n && window.DSI18n.apply) {
      try { window.DSI18n.apply(root); } catch (e) {}
    }
    updateModalUI();
    syncRouteWatch();
    refreshOutputMode(true);
    ensureUpdateInfo(false);
    if (!backupState.loading) refreshBackupInventory();
    Promise.all([ensureVoices(), ensureDevices(), ensureLearning()]).then(function () {
      if (window.DSI18n && window.DSI18n.apply) {
        try { window.DSI18n.apply(root); } catch (e) {}
      }
      updateModalUI();
    });
  }
  var ACK_DOC_URL = '/static/acknowledgements.html?v=20261218-r24';
  function postAcknowledgementTheme() {
    if (!docFrame || !docFrame.contentWindow) return;
    try {
      docFrame.contentWindow.postMessage({
        type: 'ds-ack-theme',
        theme: settings.theme === 'dark' ? 'dark' : 'light'
      }, window.location.origin);
    } catch (e) {}
  }
  function openAcknowledgements() {
    ensureRoot();
    if (!docOverlay || !docFrame) return;
    ackLastFocus = document.activeElement;
    if (!ackLoaded) {
      ackLoaded = true;
      docFrame.src = ACK_DOC_URL;
    }
    ackOpen = true;
    docOverlay.classList.add('on');
    docOverlay.setAttribute('aria-hidden', 'false');
    postAcknowledgementTheme();
    setTimeout(function () {
      var btn = root.querySelector('#dssAckBackBtn');
      try { if (btn) btn.focus({ preventScroll: true }); } catch (e) {}
    }, 30);
  }
  function closeAcknowledgements() {
    if (!ackOpen || !docOverlay) return;
    ackOpen = false;
    docOverlay.classList.remove('on');
    docOverlay.setAttribute('aria-hidden', 'true');
    try {
      if (ackLastFocus && typeof ackLastFocus.focus === 'function') ackLastFocus.focus({ preventScroll: true });
    } catch (e) {}
  }
  function close() {
    if (!overlay) return;
    if (ackOpen) closeAcknowledgements();
    modalOpen = false;
    overlay.classList.remove('on');
    if (previewing) DSVoice.stop();
    syncRouteWatch();
  }

  /* ---------------- DSVoice ---------------- */
  var activeAudios = [];
  var volumeFadeByAudio = new WeakMap();
  var audioEngine = { ctx: null, limiter: null, nodes: new WeakMap(), failed: false, sinkId: '' };
  var volumeCue = null;
  function modeLabel(mode) { return mode === 'speaker' ? '扬声器' : '耳机'; }
  function volumeToneLabel(pct) {
    if (!pct) return '静音';
    if (pct < 40) return '轻柔';
    if (pct < 100) return '温和';
    if (pct === 100) return '原声';
    if (pct < 200) return '增强';
    return '强劲';
  }
  function volumeDbLabel(gain) {
    if (!(gain > 0)) return '无输出';
    var db = 20 * Math.log10(gain);
    return (db > 0 ? '+' : '') + db.toFixed(1) + ' dB';
  }
  function volumeKeyForMode(mode) { return mode === 'speaker' ? 'volumeSpeaker' : 'volumeHeadphone'; }
  function volumeInfo(mode) {
    var m = mode === 'speaker' ? 'speaker' : (mode === 'headphone' ? 'headphone' : outputRoute.mode);
    var key = volumeKeyForMode(m);
    var pct = clampVolumePercent(settings[key], DEFAULTS[key]);
    return {
      mode: m, percent: pct, volume: pct / 100, gain: pct / 100,
      maxGain: MAX_AMPLIFIER_GAIN, maxPercent: MAX_VOLUME_PERCENT
    };
  }
  function ensureAudioEngine() {
    if (audioEngine.ctx) return audioEngine.ctx;
    if (audioEngine.failed) return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) { audioEngine.failed = true; return null; }
    try {
      var ctx = new Ctor();
      var limiter = ctx.createDynamicsCompressor();
      // 接近硬限幅的透明峰值保护：正常音量不压缩，超过阈值才压住，防止 2×/3× 放大削波。
      if (limiter.threshold) limiter.threshold.value = -1.5;
      if (limiter.knee) limiter.knee.value = 0;
      if (limiter.ratio) limiter.ratio.value = 20;
      if (limiter.attack) limiter.attack.value = 0.002;
      if (limiter.release) limiter.release.value = 0.12;
      limiter.connect(ctx.destination);
      audioEngine.ctx = ctx;
      audioEngine.limiter = limiter;
      return ctx;
    } catch (e) {
      audioEngine.failed = true;
      audioEngine.ctx = null;
      audioEngine.limiter = null;
      return null;
    }
  }
  function resumeAudioEngine() {
    var ctx = audioEngine.ctx;
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
  }
  function unlockAudioEngine() {
    if (ensureAudioEngine()) resumeAudioEngine();
  }
  function getAudioNodes(audio) {
    if (!audio) return null;
    var existing = audioEngine.nodes.get(audio);
    if (existing) return existing;
    var ctx = ensureAudioEngine();
    if (!ctx) return null;
    try {
      var source = ctx.createMediaElementSource(audio);
      var gain = ctx.createGain();
      source.connect(gain);
      gain.connect(audioEngine.limiter || ctx.destination);
      var rec = { source: source, gain: gain };
      audioEngine.nodes.set(audio, rec);
      return rec;
    } catch (e) {
      return null;
    }
  }
  function setVolumeCueText(text) {
    if (!root) return;
    var el = root.querySelector('#dssCueState');
    if (el) el.textContent = text;
  }
  function releaseCueNodes(cue) {
    if (!cue) return;
    try { if (cue.osc.disconnect) cue.osc.disconnect(); } catch (e) {}
    try { if (cue.env.disconnect) cue.env.disconnect(); } catch (e) {}
    try { if (cue.level.disconnect) cue.level.disconnect(); } catch (e) {}
  }
  function stopVolumeCue() {
    var cue = volumeCue;
    if (!cue) return;
    volumeCue = null;
    if (!cue.ended) {
      try { cue.osc.stop(); } catch (e) {}
    }
    releaseCueNodes(cue);
    syncRouteWatch();
  }
  function playVolumeCue() {
    stopVolumeCue();
    return refreshOutputMode(true).then(function () {
      var info = volumeInfo();
      var ctx = ensureAudioEngine();
      var summary = modeLabel(info.mode) + ' ' + info.percent + '%（×' + info.gain.toFixed(2) + '）';
      if (!ctx || typeof ctx.createOscillator !== 'function') {
        setVolumeCueText('当前环境无法发出提示音，请点“试听当前朗读”判断。');
        return false;
      }
      resumeAudioEngine();
      try {
        var now = (Number(ctx.currentTime) || 0) + 0.02;
        var osc = ctx.createOscillator();
        var env = ctx.createGain();
        var level = ctx.createGain();
        osc.type = 'sine';
        // 两段短促的上行提示音（D5 → G5），包络从零渐入渐出，不带直流突变。
        osc.frequency.setValueAtTime(587.33, now);
        env.gain.setValueAtTime(0, now);
        env.gain.linearRampToValueAtTime(0.36, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        env.gain.setValueAtTime(0.0001, now + 0.19);
        osc.frequency.setValueAtTime(783.99, now + 0.19);
        env.gain.linearRampToValueAtTime(0.34, now + 0.205);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);
        level.gain.value = info.gain;
        osc.connect(env);
        env.connect(level);
        level.connect(audioEngine.limiter || ctx.destination);
        var cue = { osc: osc, env: env, level: level, ended: false };
        volumeCue = cue;
        osc.onended = function () {
          cue.ended = true;
          if (volumeCue === cue) {
            volumeCue = null;
            releaseCueNodes(cue);
            syncRouteWatch();
          }
        };
        osc.start(now);
        osc.stop(now + 0.43);
        syncRouteWatch();
        setVolumeCueText(info.percent === 0
          ? '当前为静音（0%），提示音也是无声。'
          : '已发出提示音：' + summary + '。请按实际听感判断是否合适。');
        return true;
      } catch (e) {
        stopVolumeCue();
        setVolumeCueText('提示音暂时无法播放，请点“试听当前朗读”判断。');
        return false;
      }
    });
  }
  function outputNeedsStream() { return !!(modalOpen || volumeCue || play.state !== 'idle'); }
  function syncOutputKeepAlive() {
    var need = outputNeedsStream();
    if (need && !outputKeepAlive) {
      var ctx = ensureAudioEngine();
      if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;
      try {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        // 朗读期间让蓝牙输出保持活跃：句间换音源时通道不进入空闲断开，避免“断联又重连”。
        osc.type = 'sine';
        osc.frequency.value = 20;
        gain.gain.value = 0.00002;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        outputKeepAlive = { osc: osc, gain: gain };
        resumeAudioEngine();
      } catch (e) { outputKeepAlive = null; }
    } else if (!need && outputKeepAlive) {
      try { outputKeepAlive.osc.stop(audioEngine.ctx ? audioEngine.ctx.currentTime : 0); } catch (e) {}
      try { outputKeepAlive.osc.disconnect(); } catch (e) {}
      try { outputKeepAlive.gain.disconnect(); } catch (e) {}
      outputKeepAlive = null;
    }
  }
  // v5（修耳机断联又重连）：不再每 1.5 秒强制刷新输出路由（那会反复探测/切换设备），
  // 改为事件驱动：devicechange 防抖 + 播放/设置变化时按需刷新；播放或设置打开期间只保持输出通道活跃。
  function syncRouteWatch() {
    if (routeWatchTimer) {
      if (typeof clearInterval === 'function') clearInterval(routeWatchTimer);
      routeWatchTimer = null;
    }
    syncOutputKeepAlive();
  }
  function setAudioVolume(audio, target, smooth) {
    target = Math.max(0, Math.min(MAX_AMPLIFIER_GAIN, Number(target) || 0));
    var prevTimer = volumeFadeByAudio.get(audio);
    if (prevTimer) {
      clearInterval(prevTimer);
      volumeFadeByAudio.delete(audio);
    }
    var rec = audioEngine.nodes.get(audio);
    var from;
    var write;
    var ceiling;
    if (rec && rec.gain && rec.gain.gain) {
      // 接入 WebAudio 后元素自身保持满幅 1.0，实际增益与限幅都在 GainNode→limiter 链上。
      try { audio.volume = 1; } catch (e) {}
      var param = rec.gain.gain;
      from = Number(param.value);
      if (!isFinite(from)) from = target;
      from = Math.max(0, Math.min(MAX_AMPLIFIER_GAIN, from));
      ceiling = MAX_AMPLIFIER_GAIN;
      write = function (v) { try { param.value = v; } catch (e) {} };
    } else {
      // 无 WebAudio 时退回原生音量：只能衰减到 1.0，绝不声称已放大。
      target = Math.min(1, target);
      from = Number(audio.volume);
      if (!isFinite(from)) from = target;
      from = Math.max(0, Math.min(1, from));
      ceiling = 1;
      write = function (v) { try { audio.volume = v; } catch (e) {} };
    }
    if (!smooth || Math.abs(from - target) < 0.002 || typeof setInterval !== 'function') {
      write(target);
      return;
    }
    var steps = 10;
    var step = 0;
    var timer = setInterval(function () {
      step += 1;
      var value = from + (target - from) * (step / steps);
      value = Math.max(0, Math.min(ceiling, value));
      write(value);
      if (step >= steps) {
        clearInterval(timer);
        volumeFadeByAudio.delete(audio);
      }
    }, 16);
    volumeFadeByAudio.set(audio, timer);
  }
  function applyVolume(audio, opts) {
    if (!audio) return;
    if (activeAudios.indexOf(audio) < 0) {
      activeAudios.push(audio);
      if (typeof audio.addEventListener === 'function') {
        var autoRelease = function () { releaseVolume(audio); };
        try {
          audio.addEventListener('ended', autoRelease, { once: true });
          audio.addEventListener('error', autoRelease, { once: true });
        } catch (e) {}
      }
    }
    var rec = getAudioNodes(audio);
    if (rec) { try { audio.volume = 1; } catch (e) {} }
    setAudioVolume(audio, volumeInfo().gain, !!(opts && opts.smooth));
    syncRouteWatch();
  }
  function applyActiveVolume(smooth) {
    var gain = volumeInfo().gain;
    for (var i = 0; i < activeAudios.length; i++) {
      setAudioVolume(activeAudios[i], gain, !!smooth);
    }
  }
  function releaseVolume(audio) {
    if (!audio) return;
    var idx = activeAudios.indexOf(audio);
    if (idx >= 0) activeAudios.splice(idx, 1);
    var timer = volumeFadeByAudio.get(audio);
    if (timer) {
      clearInterval(timer);
      volumeFadeByAudio.delete(audio);
    }
    var rec = audioEngine.nodes.get(audio);
    if (rec) {
      audioEngine.nodes.delete(audio);
      try { if (rec.source && rec.source.disconnect) rec.source.disconnect(); } catch (e) {}
      try { if (rec.gain && rec.gain.disconnect) rec.gain.disconnect(); } catch (e) {}
    }
    syncRouteWatch();
  }
  var synthCache = new Map();
  var localSynthCache = new Map();
  var neuralSynthCache = new Map();
  function cacheSet(map, key, value, max) {
    map.set(key, value);
    while (map.size > (max || 160)) { map.delete(map.keys().next().value); }
    return value;
  }
  var play = {
    state: 'idle',
    session: 0,
    parts: [],
    index: -1,
    audio: null,
    opts: {},
    abort: null,
    startAudio: null
  };
  var browserOuts = null;
  function setState(st, part, extra) {
    play.state = st;
    var detail = Object.assign({ state: st, part: part || null, index: play.index, mini: play.opts.mini !== false }, extra || {});
    try { window.dispatchEvent(new CustomEvent('ds-voice-state', { detail: detail })); } catch (e) {}
    try { syncOutputKeepAlive(); } catch (e) {}
  }
  function voiceForRole(role, explicit) {
    if (explicit) return explicit;
    if (role === 'A' || role === 'assistant') return settings.voiceA || DEFAULTS.voiceA;
    if (role === 'B' || role === 'user') return settings.voiceB || DEFAULTS.voiceB;
    if (role === 'C') return settings.voiceC || DEFAULTS.voiceC;
    if (role === 'D') return settings.voiceD || DEFAULTS.voiceD;
    return settings.voiceNarrator || DEFAULTS.voiceNarrator;
  }
  function baseLanguage(lang) {
    return String(lang || 'en').trim().toLowerCase().replace(/_/g, '-').split('-')[0] || 'en';
  }
  function voiceForPart(role, lang, explicit) {
    var base = baseLanguage(lang);
    var r = String(role || 'narrator');
    if (r === 'user') r = 'B';
    if (r === 'assistant') r = 'A';
    if (['narrator', 'A', 'B', 'C', 'D'].indexOf(r) < 0) r = 'narrator';
    if (base === 'en') return voiceForRole(r, explicit);
    // 显式音色也必须是当前学习语种，避免调用方漏改的英语音色串台。
    if (explicit && baseLanguage(explicit) === base) return explicit;
    var table = LANGUAGE_VOICES[base];
    if (table) return table[r] || table.narrator;
    var candidates = voices.filter(function (v) { return voiceLang(v) === base; });
    if (candidates.length) {
      var wantsMale = r === 'A' || r === 'C';
      for (var i = 0; i < candidates.length; i++) {
        var gender = String(candidates[i].gender || '').toLowerCase();
        if ((wantsMale && gender === 'male') || (!wantsMale && gender === 'female')) return candidates[i].id;
      }
      return candidates[0].id;
    }
    return explicit || voiceForRole(r);
  }
  function expandText(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) return [];
    var out = [];
    var re = /["“]([^"”]+)["”]/g;
    var last = 0;
    var m;
    var quoteIdx = 0;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) {
        var pre = s.slice(last, m.index).trim();
        if (pre) out.push({ text: pre, role: 'narrator' });
      }
      var q = (m[1] || '').trim();
      if (q) out.push({ text: q, role: quoteIdx % 2 === 0 ? 'A' : 'B' });
      quoteIdx++;
      last = m.index + m[0].length;
    }
    var tail = s.slice(last).trim();
    if (tail) out.push({ text: tail, role: 'narrator' });
    if (!out.length) out.push({ text: s, role: 'narrator' });
    return out;
  }
  function buildParts(textOrParts, opts) {
    opts = opts || {};
    if (Array.isArray(textOrParts)) {
      return textOrParts.map(function (p) {
        return {
          text: String(p.text || '').trim(), role: p.role || 'narrator', sent: p.sent, meta: p.meta,
          voice: p.voice || opts.voice, lang: p.lang || opts.lang || 'en-US', engine: p.engine || opts.engine || 'neural',
          hideText: !!(p.hideText || opts.hideText)
        };
      }).filter(function (p) { return p.text; });
    }
    var text = String(textOrParts == null ? '' : textOrParts).trim();
    if (!text) return [];
    var multi = ('multiRole' in opts) ? !!opts.multiRole : !!settings.multiVoice;
    var baseLang = opts.lang || 'en-US';
    var out;
    // 只有旁白才把引号内的话拆成 A/B 对话音色；AI 回复、跟读等已指定
    // A/B/assistant/user 的整段必须保留角色，否则会被误当成旁白换声线。
    var fixedRole = opts.role && opts.role !== 'narrator';
    if (multi && !fixedRole) out = expandText(text);
    else out = [{ text: text, role: opts.role || 'narrator' }];
    return out.map(function (p) {
      p.lang = p.lang || baseLang;
      p.voice = p.voice || opts.voice;
      p.engine = p.engine || opts.engine || 'neural';
      p.hideText = !!(p.hideText || opts.hideText);
      return p;
    });
  }
  function pitchFor(role) {
    var st = STYLES[settings.style] || STYLES.natural;
    var roleOffset = ROLE_PITCH[role] || 0;
    return Math.max(-25, Math.min(25, Math.round((st.pitch || 0) + roleOffset + (Number(settings.pitch) || 0))));
  }
  function formatPitch(n) { return (n >= 0 ? '+' : '') + n + 'Hz'; }
  function synth(text, voice, role) {
    var st = STYLES[settings.style] || STYLES.natural;
    var speed = clampSpeed(settings.speed * (st.rate || 1));
    var pitch = pitchFor(role);
    var pitchStr = formatPitch(pitch);
    var key = voice + '|' + speed + '|' + pitchStr + '|' + text;
    if (synthCache.has(key)) return synthCache.get(key);
    var p = fetch('/api/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, voice: voice, speed: speed, pitch: pitch })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (!r.ok || !d || !d.ok) throw new Error((d && (d.detail || d.error)) || '语音合成失败');
        return d.url;
      });
    });
    cacheSet(synthCache, key, p, 160);
    p.catch(function () { synthCache.delete(key); });
    return p;
  }
  function synthLocal(text, lang) {
    var st = STYLES[settings.style] || STYLES.natural;
    var speed = clampSpeed(settings.speed * (st.rate || 1));
    var lng = lang || 'en-US';
    var key = 'local|' + lng + '|' + speed + '|' + text;
    if (localSynthCache.has(key)) return localSynthCache.get(key);
    var p = fetch('/api/voice/tts-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, lang: lng, speed: speed })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (!r.ok || !d || !d.ok) throw new Error((d && (d.detail || d.error)) || '本机语音合成失败');
        return d.url;
      });
    });
    cacheSet(localSynthCache, key, p, 120);
    p.catch(function () { localSynthCache.delete(key); });
    return p;
  }
  /* Local neural tier (Supertonic CPU). Short words/phrases use this directly;
     long reading and AI replies prefer Edge quality and transparently fall back
     here when the cloud voice times out or the device is offline. */
  function synthNeural(text, lang, role) {
    var st = STYLES[settings.style] || STYLES.natural;
    var speed = clampSpeed(settings.speed * (st.rate || 1));
    var lng = lang || 'en-US';
    var speaker = (role === 'A' || role === 'assistant') ? 1 : (role === 'B' || role === 'user') ? 2 : role === 'C' ? 3 : role === 'D' ? 4 : 0;
    var key = 'neural|' + lng + '|' + speed + '|' + speaker + '|' + text;
    if (neuralSynthCache.has(key)) return neuralSynthCache.get(key);
    var p = fetch('/api/voice/tts-neural', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, lang: lng, speed: speed, speaker: speaker })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (!r.ok || !d || !d.ok) throw new Error((d && (d.detail || d.error)) || '本地神经语音合成失败');
        return d.url;
      });
    });
    cacheSet(neuralSynthCache, key, p, 120);
    p.catch(function () { neuralSynthCache.delete(key); });
    return p;
  }
  function enumerateOutputs() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    if (browserOuts) return Promise.resolve(browserOuts);
    return navigator.mediaDevices.enumerateDevices().then(function (list) {
      browserOuts = list.filter(function (d) { return d.kind === 'audiooutput'; });
      return browserOuts;
    }).catch(function () { return []; });
  }
  function fallbackOutputRoute() {
    return { mode: 'headphone', name: '', confirmed: false, source: 'fallback', checkedAt: Date.now() };
  }
  function pickOutputForPref(outs, pref) {
    if (!outs || !outs.length || !pref) return null;
    var low = String(pref).toLowerCase();
    var labeled = function (d) { return String((d && d.label) || ''); };
    var pick = outs.find(function (d) { return labeled(d) === pref; }) ||
               outs.find(function (d) { return labeled(d).toLowerCase().indexOf(low) >= 0; });
    if (!pick) {
      var token = String(pref).split(/\s+/)[0].toLowerCase();
      if (token.length >= 3) pick = outs.find(function (d) { return labeled(d).toLowerCase().indexOf(token) >= 0; });
    }
    return pick && pick.deviceId ? pick : null;
  }
  function fetchDefaultOutputRoute() {
    return fetch('/api/voice/output-status', { cache: 'no-store' }).then(function (r) {
      if (!r || !r.ok) throw new Error('status unavailable');
      return r.json();
    }).then(function (d) {
      if (!d || !d.available || (d.mode !== 'speaker' && d.mode !== 'headphone')) return fallbackOutputRoute();
      return {
        mode: d.mode === 'speaker' ? 'speaker' : 'headphone',
        name: String(d.name || ''),
        confirmed: true,
        source: 'system',
        checkedAt: Date.now()
      };
    }).catch(function () { return fallbackOutputRoute(); });
  }
  function setEngineDefaultSink(ctx) {
    if (!ctx || typeof ctx.setSinkId !== 'function' || !audioEngine.sinkId) return Promise.resolve(true);
    return ctx.setSinkId('').then(function () {
      audioEngine.sinkId = '';
      return true;
    }).catch(function () { return false; });
  }
  function resolveOutputRoute() {
    var pref = settings.outputDevice || 'auto';
    var ctx = ensureAudioEngine();
    if (!pref || pref === 'auto' || pref === 'default') {
      var reset = ctx ? setEngineDefaultSink(ctx) : Promise.resolve(true);
      return reset.then(function (ok) {
        if (!ok) return fallbackOutputRoute();
        return fetchDefaultOutputRoute();
      });
    }
    return ensureDevices(false).then(function (devs) {
      return enumerateOutputs().then(function (outs) {
        var pick = pickOutputForPref(outs, pref);
        if (!pick) {
          // 设备短暂不可用（蓝牙断联重连时常见）：若当前已经在这台设备上，保持路由不动，等它回来，不切换到别的输出。
          if (outputRoute && outputRoute.source === 'selected' && outputRoute.name === pref) {
            return Object.assign({}, outputRoute, { checkedAt: Date.now() });
          }
          return fallbackOutputRoute();
        }
        var info = null;
        (devs.outputs || []).forEach(function (d) { if (d.name === pref) info = d; });
        // 手动选择的设备不在后端清单里时按耳机处理，宁可小也不要误把外放音量送到耳边。
        var personal = info ? !!(info.headphone || info.handsfree) : true;
        function selectedRoute() {
          return {
            mode: personal ? 'headphone' : 'speaker',
            name: pref,
            confirmed: true,
            source: 'selected',
            checkedAt: Date.now()
          };
        }
        if (ctx && typeof ctx.setSinkId === 'function') {
          // 音频已接入 WebAudio 图，媒体元素的 setSinkId 不再起作用，必须切 AudioContext 的输出。
          if (audioEngine.sinkId === pick.deviceId) return selectedRoute();
          return ctx.setSinkId(pick.deviceId).then(function () {
            audioEngine.sinkId = pick.deviceId;
            return selectedRoute();
          }).catch(function () { return fallbackOutputRoute(); });
        }
        if (!ctx && typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype && ('setSinkId' in HTMLMediaElement.prototype)) {
          return selectedRoute();
        }
        return fallbackOutputRoute();
      });
    });
  }
  function scheduleRouteRefresh() {
    if (routeDebounceTimer) clearTimeout(routeDebounceTimer);
    routeDebounceTimer = setTimeout(function () {
      routeDebounceTimer = null;
      refreshOutputMode(true);
    }, 700);
  }
  function refreshOutputMode(force) {
    // v5：有在途刷新时一律复用它（包括 force），避免并发探测让最早的结果被 seq 丢弃、路由来回抖动。
    if (outputRoutePromise) return outputRoutePromise;
    if (!force && Date.now() - outputRoute.checkedAt < 900) return Promise.resolve(outputRoute);
    var seq = ++outputRouteSeq;
    var p = resolveOutputRoute().catch(function () { return fallbackOutputRoute(); }).then(function (next) {
      next.checkedAt = Date.now();
      if (seq !== outputRouteSeq) return outputRoute;
      var prevMode = outputRoute.mode;
      outputRoute = next;
      if (root) renderVolumeControl();
      if (prevMode !== next.mode && activeAudios.length) applyActiveVolume(true);
      return outputRoute;
    });
    outputRoutePromise = p;
    var clear = function () { if (outputRoutePromise === p) outputRoutePromise = null; };
    p.then(clear, clear);
    return p;
  }
  function applySink(audio) {
    var pref = settings.outputDevice || 'auto';
    // 自动/系统默认：refreshOutputMode 已把 AudioContext 恢复到默认输出，不再逐音频切换。
    if (!pref || pref === 'auto' || pref === 'default') return Promise.resolve(true);
    if (audioEngine.ctx) return Promise.resolve(outputRoute.source === 'selected');
    if (!audio || typeof audio.setSinkId !== 'function') return Promise.resolve(false);
    return enumerateOutputs().then(function (outs) {
      var pick = pickOutputForPref(outs, pref);
      if (!pick) return false;
      return audio.setSinkId(pick.deviceId).then(function () { return true; }).catch(function () { return false; });
    }).catch(function () { return false; });
  }
  function playUrl(url, session, part) {
    return new Promise(function (resolve, reject) {
      if (session !== play.session) { resolve('aborted'); return; }
      // 每次朗读都新建 Audio，绝不复用已经加载过上一段音频的元素。
      // 真实浏览器里复用同一个 Audio 并立即改 src + play() 时，play() 可能
      // 先播 currentSrc 指向的上一段缓冲，造成“点 the 却读 be”。
      var audio = new Audio();
      audio.preload = 'auto';
      var done = false;
      function cleanup() {
        audio.onended = null; audio.onerror = null; audio.onpause = null;
        if (play.abort === abortFn) play.abort = null;
        if (play.startAudio === start) play.startAudio = null;
        if (play.audio === audio) play.audio = null;
      }
      function release() {
        cleanup();
        releaseVolume(audio);
        try { audio.pause(); } catch (e) {}
        try { audio.removeAttribute('src'); } catch (e) {}
        try { audio.load(); } catch (e) {}
      }
      function finish(result) {
        if (done) return;
        done = true; release(); resolve(result);
      }
      function fail(err) {
        if (done) return;
        done = true; release(); reject(err);
      }
      function abortFn() { finish('aborted'); }
      function start() {
        if (done) return;
        if (session !== play.session) { finish('aborted'); return; }
        // applySink 是异步的；等待期间如果用户点了暂停，保持暂停状态，
        // 等 resume() 再次调用这里才真正开始播放。
        if (play.state === 'paused' && play.audio === audio) return;
        var pr = audio.play();
        if (pr && pr.catch) {
          pr.catch(function (err) {
            if (done) return;
            if (err && err.name === 'AbortError') {
              // pause() 打断尚未完成的 play() 是正常暂停，继续等待 resume()。
              if (play.audio === audio && play.state === 'paused') return;
              if (session !== play.session) { finish('aborted'); return; }
              fail(new Error('音频播放被中断，请重试'));
              return;
            }
            fail(new Error('浏览器阻止了自动播放，请点击页面后再试：' + (err && err.message ? err.message : '')));
          });
        }
      }
      audio.onended = function () { finish('ended'); };
      audio.onerror = function () { fail(new Error('音频播放失败')); };
      play.audio = audio;
      play.abort = abortFn;
      play.startAudio = start;
      try { audio.src = url; } catch (e) { fail(e); return; }
      // 先确认这次播放实际落在扬声器还是耳机，再按对应音量设置增益，避免切输出后沿用上一设备音量。
      // v5：不每句都强制重查/重设输出（蓝牙易被反复切换打断）；路由最多每 8 秒复查一次，设备变化由 devicechange 防抖处理。
      var dueRefresh = (Date.now() - (Number(outputRoute.checkedAt) || 0)) > 8000;
      var readyRoute = dueRefresh ? refreshOutputMode(true) : Promise.resolve(outputRoute);
      readyRoute.then(function () {
        if (done) return;
        applyVolume(audio);
        applySink(audio).then(function (sinkOk) {
          if (done) return;
          // 选定设备临时不可用时退到保守音量（按耳机），不能把扬声器的大音量直接送到耳边。
          if (!sinkOk && outputRoute.source === 'selected') {
            outputRoute = fallbackOutputRoute();
            if (root) renderVolumeControl();
            applyVolume(audio);
          }
          if (session !== play.session) { finish('aborted'); return; }
          start();
        }, function () {
          if (done) return;
          if (session !== play.session) { finish('aborted'); return; }
          start();
        });
      });
    });
  }
  function playParts(textOrParts, opts) {
    opts = opts || {};
    var parts = buildParts(textOrParts, opts);
    if (!parts.length) return Promise.resolve();
    // 停止上一段
    stopInternal(true);
    var mySession = play.session;
    play.opts = opts;
    play.parts = parts.map(function (p) {
      return {
        text: p.text, role: p.role, sent: p.sent, meta: p.meta,
        voice: voiceForPart(p.role, p.lang || 'en-US', p.voice), lang: p.lang || 'en-US',
        engine: p.engine || opts.engine || 'neural', hideText: !!p.hideText
      };
    });
    play.index = -1;
    var n = play.parts.length;
    var urls = new Array(n);
    var errors = new Array(n);
    var next = 0, running = 0;
    function pump() {
      while (running < 3 && next < n) {
        (function (idx) {
          running++;
          var p = play.parts[idx];
          var mode = String(p.engine || 'neural');
          var job;
          if (mode === 'local-sapi') job = synthLocal(p.text, p.lang);
          else if (mode === 'local' || mode === 'fast' || mode === 'neural-fast') job = synthNeural(p.text, p.lang, p.role);
          else job = synth(p.text, p.voice, p.role).catch(function () { return synthNeural(p.text, p.lang, p.role); });
          job.then(function (u) { urls[idx] = u; }).catch(function (e) { errors[idx] = e; }).finally(function () {
            running--; pump();
          });
        })(next++);
      }
    }
    pump();
    setState('loading', play.parts[0] || null);
    return (async function () {
      for (var i = 0; i < n; i++) {
        if (mySession !== play.session) return;
        var part = play.parts[i];
        play.index = i;
        // 等待该段合成
        while (!urls[i] && !errors[i] && mySession === play.session) {
          await new Promise(function (r) { setTimeout(r, 40); });
        }
        if (mySession !== play.session) return;
        if (errors[i]) {
          var err = errors[i];
          if (play.state !== 'idle') { setState('idle', part, { error: true }); }
          if (opts.onError) opts.onError(err);
          if (opts.onFinish) opts.onFinish(err);
          return;
        }
        if (opts.onPartStart) { try { opts.onPartStart(part, i); } catch (e) {} }
        setState('playing', part);
        var res;
        try {
          res = await playUrl(urls[i], mySession, part);
        } catch (e) {
          if (mySession !== play.session) return;
          setState('idle', part, { error: true });
          toast(e.message || '播放失败');
          if (opts.onError) opts.onError(e);
          if (opts.onFinish) opts.onFinish(e);
          return;
        }
        if (res === 'aborted' || mySession !== play.session) return;
        if (opts.onPartEnd) { try { opts.onPartEnd(part, i); } catch (e) {} }
      }
      if (mySession !== play.session) return;
      setState('idle', null);
      if (opts.onFinish) opts.onFinish();
    })();
  }
  function stopInternal(silent) {
    play.session++;
    var abort = play.abort;
    play.abort = null;
    play.startAudio = null;
    if (abort) { try { abort(); } catch (e) {} }
    var audio = play.audio;
    play.audio = null;
    if (audio) {
      try { audio.pause(); } catch (e) {}
      try { audio.removeAttribute('src'); audio.load(); } catch (e) {}
    }
    var oldOpts = play.opts;
    var wasActive = play.state !== 'idle';
    play.state = 'idle';
    play.index = -1;
    if (!silent) {
      try { window.dispatchEvent(new CustomEvent('ds-voice-state', { detail: { state: 'idle', part: null, index: -1, mini: oldOpts && oldOpts.mini !== false } })); } catch (e) {}
      if (wasActive && oldOpts && oldOpts.onStop) { try { oldOpts.onStop(); } catch (e) {} }
    }
    // v5：stop() 直接改状态不走 setState，这里必须收掉蓝牙保活振荡器，否则暂停停止后一直空转。
    syncOutputKeepAlive();
  }
  function stop() { stopInternal(false); }
  function pause() {
    if (play.state !== 'playing' || !play.audio) return;
    try { play.audio.pause(); } catch (e) {}
    setState('paused', play.parts[play.index] || null);
  }
  function resume() {
    if (play.state !== 'paused' || !play.audio) return;
    var part = play.parts[play.index] || null;
    var start = play.startAudio;
    setState('playing', part);
    if (typeof start === 'function') {
      start();
    } else {
      var pr = play.audio.play();
      if (pr && pr.catch) pr.catch(function () {});
    }
  }
  function speak(text, opts) {
    opts = opts || {};
    if (Array.isArray(text)) return playParts(text, opts);
    var parts = buildParts(text, opts);
    return playParts(parts, opts);
  }
  function voiceState() { return play.state; }
  function currentPart() { return play.parts[play.index] || null; }

  window.DSVoice = {
    speak: speak,
    playParts: playParts,
    pause: pause,
    resume: resume,
    stop: stop,
    state: voiceState,
    current: currentPart,
    expand: expandText,
    voices: function () { return voices.slice(); }
  };
  window.DSShared = {
    get: getSettings,
    save: save,
    open: open,
    close: close,
    openAcknowledgements: openAcknowledgements,
    closeAcknowledgements: closeAcknowledgements,
    toast: toast,
    applyTheme: applyTheme,
    ensureDevices: ensureDevices,
    ensureVoices: ensureVoices,
    devices: function () { return devices; },
    legacyDeviceValue: legacyDeviceValue,
    applyVolume: applyVolume,
    volumeInfo: volumeInfo,
    outputInfo: function () { return Object.assign({}, outputRoute); },
    refreshOutput: refreshOutputMode,
    previewVolumeCue: playVolumeCue,
    catalog: function () { return learningCatalog; },
    profile: function () { return learningProfile; },
    refreshLearning: refreshLearningProfile,
    putLearning: putLearningProfile
  };

  function applyCulture() {
    return;
    fetch('/api/learning/profile').then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
      if (!p) return;
      var code = p.learning_language || 'en';
      document.documentElement.setAttribute('data-dss-lang', code);
      return fetch('/api/learning/catalog').then(function (r) { return r.ok ? r.json() : null; }).then(function (cat) {
        var list = (cat && cat.languages) || [];
        var lang = null;
        for (var i = 0; i < list.length; i++) if (list[i].code === code) { lang = list[i]; break; }
        if (!lang) lang = { code: code, emblem: '✦', accent: '#2563eb', accent2: '#38bdf8' };
        if (!document.body) return;
        var el = document.getElementById('dssCulture');
        if (!el) {
          el = document.createElement('div');
          el.id = 'dssCulture';
          el.className = 'dss-culture';
          el.setAttribute('aria-hidden', 'true');
          document.body.appendChild(el);
        }
        el.setAttribute('data-culture', code);
        el.style.setProperty('--dss-cult', lang.accent || '#2563eb');
        el.style.setProperty('--dss-cult2', lang.accent2 || '#38bdf8');
        el.innerHTML = '<span class="dss-culture__ring"></span><span class="dss-culture__emblem">' + (lang.emblem || '✦') + '</span>';
      });
    }).catch(function () {});
  }

  function init() {
    injectStyle();
    ensureRoot();
    // 浏览器只允许在用户手势里启动 AudioContext；首次点击/触摸/按键即解锁 WebAudio 播放链路。
    var unlockOnce = function () {
      try { unlockAudioEngine(); } catch (e) {}
      document.removeEventListener('pointerdown', unlockOnce, true);
      document.removeEventListener('keydown', unlockOnce, true);
    };
    try {
      document.addEventListener('pointerdown', unlockOnce, true);
      document.addEventListener('keydown', unlockOnce, true);
    } catch (e) {}
    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
      navigator.mediaDevices.addEventListener('devicechange', function () {
        browserOuts = null;
        devicesLoaded = false;
        devicesPromise = null;
        // v5：蓝牙重连会连续触发多次 devicechange；合并为一次防抖刷新，避免反复探测/切换输出。
        scheduleRouteRefresh();
      });
      try {
        window.addEventListener('focus', scheduleRouteRefresh);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) scheduleRouteRefresh(); });
      } catch (e) {}
    }
    // 页面自己改了主题（右上角按钮）时同步到全局设置
    try {
      var mo = new MutationObserver(function () {
        var th = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        if (th !== settings.theme) {
          settings.theme = th;
          persist();
          try { localStorage.setItem(LEGACY_THEME, th); } catch (e) {}
          updateModalUI();
          emit('theme', { theme: th });
          emit('settings', { settings: getSettings() });
        }
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch (e) {}
    window.addEventListener('storage', function (ev) {
      if (!ev || !ev.key) return;
      if (ev.key === LS || ev.key === LEGACY_THEME) {
        settings = loadSettings();
        applyTheme();
        updateModalUI();
        syncRouteWatch();
        refreshOutputMode(true);
        applyActiveVolume(true);
        emit('theme', { theme: settings.theme });
        emit('settings', { settings: getSettings() });
      }
    });
    window.addEventListener('ds-i18n-change', function () {
      if (root) {
        try { if (window.DSI18n && window.DSI18n.apply) window.DSI18n.apply(root); } catch (e) {}
        updateModalUI();
      }
    });
    window.addEventListener('ds-profile-change', function () {
      if (root) updateModalUI();
      applyCulture();
    });
    applyTheme();
    syncLegacy();
    applyCulture();
    // 不再在页面加载时枚举音频设备/音色：等用户打开「全局设置」才按需查询，避免启动时蓝牙耳机断开重连
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
