/* DSVoice 播放队列与分设备音量回归测试（不依赖浏览器或网络）。
 * Run: node tests/test_voice_playback.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'ds-shared.js'), 'utf8');

function makeParam(value) {
  return {
    value,
    calls: [],
    setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; },
    linearRampToValueAtTime(v, t) { this.calls.push(['linear', v, t]); this.value = v; },
    exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); this.value = v; }
  };
}

function HarnessAudioContext() {
  this.state = 'suspended';
  this.currentTime = 1;
  this.destination = {};
  this.sinkId = '';
  this.gains = [];
  this.oscs = [];
  this.sources = [];
  this.limiter = null;
  this.limiter = {
    threshold: makeParam(0), knee: makeParam(30), ratio: makeParam(12),
    attack: makeParam(0.003), release: makeParam(0.25), connect() {}, disconnect() {}
  };
}

HarnessAudioContext.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
HarnessAudioContext.prototype.createDynamicsCompressor = function () { return this.limiter; };
HarnessAudioContext.prototype.createGain = function () {
  const node = { gain: makeParam(1), connect() {}, disconnect() {} };
  this.gains.push(node);
  return node;
};
HarnessAudioContext.prototype.createMediaElementSource = function (audio) {
  const node = { audio, connect() {}, disconnect() {} };
  this.sources.push(node);
  return node;
};
HarnessAudioContext.prototype.createOscillator = function () {
  const osc = {
    type: 'sine', frequency: makeParam(440), startedAt: null, stoppedAt: null, onended: null,
    connect() {}, disconnect() {},
    start(t) { this.startedAt = t; },
    stop(t) {
      this.stoppedAt = t;
      setTimeout(() => { if (this.onended) this.onended(); }, 0);
    }
  };
  this.oscs.push(osc);
  return osc;
};
HarnessAudioContext.prototype.setSinkId = function (id) { this.sinkId = id; return Promise.resolve(); };

function harness(seedStorage, options) {
  options = options || {};
  const requests = [];
  const audios = [];
  const ctxs = [];
  let seq = 0;
  let holdPlay = false;
  let outputMode = options.outputMode || 'speaker';
  class FakeAudio {
    constructor() {
      this.volume = 1;
      this.playCalls = 0;
      this.pauseCalls = 0;
      this.loadCalls = 0;
      this._src = '';
      this.assigned = [];
      this.onended = null;
      this.onerror = null;
      audios.push(this);
    }
    get src() { return this._src; }
    set src(value) { this._src = value; if (value) this.assigned.push(value); }
    play() {
      this.playCalls += 1;
      if (holdPlay) return new Promise(() => {});
      setTimeout(() => { if (this.onended) this.onended(); }, 0);
      return Promise.resolve();
    }
    pause() { this.pauseCalls += 1; }
    load() { this.loadCalls += 1; }
    removeAttribute(name) { if (name === 'src') this._src = ''; }
  }
  const storage = new Map(seedStorage || []);
  const docEl = { attrs: {}, getAttribute(k) { return this.attrs[k] || null; }, setAttribute(k, v) { this.attrs[k] = String(v); } };
  const Ctor = options.webAudio === false ? null : function () { const ctx = new HarnessAudioContext(); ctxs.push(ctx); return ctx; };
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    AudioContext: options.webAudio ? Ctor : null, webkitAudioContext: null
  };
  const document = { readyState: 'loading', addEventListener() {}, documentElement: docEl };
  const localStorage = {
    getItem(k) { return storage.has(k) ? storage.get(k) : null; },
    setItem(k, v) { storage.set(k, String(v)); }
  };
  const fetch = async (url, init) => {
    if (!init || !init.body) {
      if (url === '/api/voice/output-status') {
        if (options.statusUnavailable) return { ok: false, json: async () => ({ detail: 'offline' }) };
        return {
          ok: true,
          json: async () => ({
            available: true, confirmed: true, mode: outputMode,
            name: outputMode === 'speaker' ? 'Speakers (Realtek(R) Audio)' : 'Headphones (EDIFIER W820NB)'
          })
        };
      }
      return { ok: true, json: async () => ({}) };
    }
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    seq += 1;
    const id = seq;
    return { ok: true, json: async () => ({ ok: true, url: `/audio/${id}.wav` }) };
  };
  const context = vm.createContext({
    window, document, fetch, Audio: FakeAudio, localStorage, navigator: {},
    setTimeout, clearTimeout, setInterval, clearInterval, console, Promise, Map, WeakMap, Object, Array, String, Number, Math, JSON, isFinite, RegExp, Error
  });
  vm.runInContext(source, context);
  return {
    voice: window.DSVoice, shared: window.DSShared, requests, audios, ctxs, storage,
    hold(value) { holdPlay = value; },
    setOutputMode(value) { outputMode = value; }
  };
}

const tick = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(check, label, timeout = 1200) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (check()) return;
    await tick(10);
  }
  throw new Error('timeout waiting for ' + label);
}

(async () => {
  const h = harness(undefined, { webAudio: false });

  // 1. 两段连续播放必须各用一个全新的 Audio；第一段结束后旧元素失活。
  await h.voice.speak([
    { text: 'the', lang: 'en-US', engine: 'neural' },
    { text: 'be', lang: 'en-US', engine: 'neural' }
  ], { lang: 'en-US' });
  assert.equal(h.audios.length, 2, 'each part must create its own Audio');
  assert.notEqual(h.audios[0], h.audios[1], 'Audio objects must never be reused');
  assert.deepEqual(h.audios.map(a => a.playCalls), [1, 1]);
  assert.deepEqual(h.audios.map(a => a.assigned), [['/audio/1.wav'], ['/audio/2.wav']], 'each part must load its own audio');
  assert.deepEqual(h.audios.map(a => a.src), ['', ''], 'finished elements must release their src');
  assert.equal(h.audios[0].onended, null, 'finished element must drop its handlers');
  assert.equal(h.voice.state(), 'idle');

  // 2. 新朗读停止/替换正在播放的旧音频；旧的未决 play() 不能推进到下一段。
  const h2 = harness(undefined, { webAudio: false });
  h2.hold(true);
  const pending = h2.voice.speak([
    { text: 'first', lang: 'en-US', engine: 'neural' },
    { text: 'second', lang: 'en-US', engine: 'neural' }
  ], { lang: 'en-US' });
  await waitFor(() => h2.audios.length === 1 && h2.audios[0].playCalls === 1, 'first part playback');
  h2.voice.stop();
  await tick(50);
  await pending;
  assert.equal(h2.voice.state(), 'idle');
  assert.equal(h2.audios.length, 1, 'stop must cancel the queue instead of advancing');
  assert.ok(h2.audios[0].pauseCalls >= 1);
  assert.equal(h2.audios[0].onended, null);

  // 3. 全局语速保存到设置，并原样进入神经语音请求；越界值限制在 0.5–1.6。
  const h3 = harness(undefined, { webAudio: false });
  h3.shared.save({ speed: 0.7 }, { noUI: true });
  assert.equal(h3.shared.get().speed, 0.7);
  await h3.voice.speak('slow word', { lang: 'en-US', engine: 'local' });
  const tts = h3.requests.find(r => r.url === '/api/voice/tts-neural');
  assert.ok(tts, 'neural synthesis request expected');
  assert.equal(tts.body.speed, 0.7);
  h3.shared.save({ speed: 0.1 }, { noUI: true });
  assert.equal(h3.shared.get().speed, 0.5);
  h3.shared.save({ speed: 9 }, { noUI: true });
  assert.equal(h3.shared.get().speed, 1.6);
  assert.match(source, /id="dssSpeed" min="0\.5" max="1\.6" step="0\.05"/);
  assert.ok(!source.includes("id='dssSpeed'"), 'only one global speed slider is expected');

  // 4. 新装默认：扬声器 150%、耳机 35%，线性可调到 300%；两套增益互不影响。
  const h4 = harness();
  const fresh = h4.shared.get();
  assert.equal(fresh.speed, 0.7, 'fresh install must default to 0.70x');
  assert.equal(fresh.volumeSpeaker, 150);
  assert.equal(fresh.volumeHeadphone, 35);
  assert.equal(fresh.audioMixVersion, 3);
  assert.ok(!('volume' in fresh), 'single legacy volume must be gone');
  assert.equal(h4.shared.volumeInfo('speaker').gain, 1.5);
  assert.equal(h4.shared.volumeInfo('headphone').gain, 0.35);
  assert.equal(h4.shared.volumeInfo('speaker').maxGain, 3);
  let previousGain = -1;
  for (let pct = 0; pct <= 300; pct += 5) {
    h4.shared.save({ volumeSpeaker: pct }, { noUI: true });
    const info = h4.shared.volumeInfo('speaker');
    assert.ok(info.gain >= 0 && info.gain <= 3 + 1e-12);
    assert.ok(info.gain >= previousGain, 'gain must increase monotonically with the slider');
    assert.ok(Math.abs(info.gain - pct / 100) < 1e-12, '100% must mean original amplitude; gain is linear percent/100');
    previousGain = info.gain;
  }
  h4.shared.save({ volumeSpeaker: 999, volumeHeadphone: -50 }, { noUI: true });
  assert.equal(h4.shared.get().volumeSpeaker, 300);
  assert.equal(h4.shared.get().volumeHeadphone, 0);
  assert.equal(h4.shared.volumeInfo('speaker').gain, 3, '300% = 3x into limiter');
  assert.equal(h4.shared.volumeInfo('headphone').gain, 0, '0% must be true silence');
  assert.ok(/createDynamicsCompressor/.test(source) && /createMediaElementSource/.test(source), 'WebAudio gain + limiter expected');
  assert.match(source, /id="dssVolumeSpeaker"/);
  assert.match(source, /id="dssVolumeHeadphone"/);
  assert.match(source, /max="300" step="5"/);

  // 5. 旧版单音量/旧分设备音量迁移：两套都回到各自安全默认，主题/语速等不相关设置保留。
  const legacy = harness(new Map([['ds-shared-settings-v1', JSON.stringify({ speed: 1, volume: 60, theme: 'dark' })]]));
  assert.equal(legacy.shared.get().speed, 0.7, 'old saved default speed must migrate to 0.70x');
  assert.equal(legacy.shared.get().volumeSpeaker, 150);
  assert.equal(legacy.shared.get().volumeHeadphone, 35);
  assert.equal(legacy.shared.get().audioMixVersion, 3);
  assert.equal(legacy.shared.get().theme, 'dark', 'unrelated saved settings must survive migration');
  assert.ok(!('volume' in legacy.shared.get()));
  legacy.shared.save({ speed: 1.0 }, { noUI: true });
  assert.equal(legacy.shared.get().speed, 1.0);
  const reloaded = harness(new Map(legacy.storage));
  assert.equal(reloaded.shared.get().speed, 1.0, 'an explicit post-upgrade 1.0x choice must persist across reloads');
  const custom = harness(new Map([['ds-shared-settings-v1', JSON.stringify({ speed: 1.2 })]]));
  assert.equal(custom.shared.get().speed, 1.2, 'migration must preserve non-default user speeds');

  const v2 = harness(new Map([['ds-shared-settings-v1', JSON.stringify({
    speed: 1, volumeSpeaker: 90, volumeHeadphone: 40, audioMixVersion: 2, theme: 'dark'
  })]]));
  assert.equal(v2.shared.get().speed, 1, 'explicit speed saved by the previous version stays');
  assert.equal(v2.shared.get().volumeSpeaker, 150, 'old speaker value must not jump to headphones');
  assert.equal(v2.shared.get().volumeHeadphone, 35);
  assert.equal(v2.shared.get().theme, 'dark');
  v2.shared.save({ volumeSpeaker: 180, volumeHeadphone: 50 }, { noUI: true });
  const v2reload = harness(new Map(v2.storage));
  assert.equal(v2reload.shared.get().volumeSpeaker, 180, 'new separate speaker setting must persist');
  assert.equal(v2reload.shared.get().volumeHeadphone, 50, 'new separate headphone setting must persist');

  // 6. 没有 WebAudio 时退回原生音量：只能衰减到 1.0，仍按当前输出取各自数值。
  const h6 = harness(undefined, { webAudio: false, outputMode: 'headphone' });
  h6.hold(true);
  const pending6 = h6.voice.speak('native fallback', { lang: 'en-US', engine: 'neural' });
  await waitFor(() => h6.audios.length === 1 && h6.audios[0].playCalls === 1, 'native fallback playback');
  const nativeAudio = h6.audios[0];
  assert.ok(Math.abs(nativeAudio.volume - 0.35) < 1e-9, 'headphone default must start quiet on native fallback');
  h6.shared.save({ volumeSpeaker: 300 }, { noUI: true });
  await tick(40);
  assert.ok(Math.abs(nativeAudio.volume - 0.35) < 1e-9, 'changing speaker volume while on headphones must not alter headphone gain');
  h6.shared.save({ volumeHeadphone: 100 }, { noUI: true });
  await waitFor(() => Math.abs(nativeAudio.volume - 1) < 1e-6, 'native headphone 100%');
  assert.ok(nativeAudio.volume <= 1);
  h6.shared.save({ volumeHeadphone: 0 }, { noUI: true });
  await waitFor(() => nativeAudio.volume === 0, 'native mute');
  h6.voice.stop();
  await pending6;
  h6.hold(false);

  // 7. WebAudio：扬声器原始 1.5×、最高 3×；切到耳机自动按耳机值，热切换平滑收敛且不串台。
  const h7 = harness(undefined, { webAudio: true, outputMode: 'speaker' });
  h7.hold(true);
  const pending7 = h7.voice.speak('loud speaker speech', { lang: 'en-US', engine: 'neural' });
  await waitFor(() => h7.audios.length === 1 && h7.audios[0].playCalls === 1, 'WebAudio playback');
  assert.equal(h7.shared.outputInfo().mode, 'speaker');
  assert.equal(h7.ctxs.length, 1);
  const ctx7 = h7.ctxs[0];
  // v5（修蓝牙耳机断联又重连）：朗读期间会额外创建一个 0.00002 的 20Hz 保活振荡器及其 GainNode，
  // 播放增益要排除这个保活节点（它的值是固定的 0.00002，与任何音量档位都不同）。
  const playbackGains7 = ctx7.gains.filter(g => Math.abs(g.gain.value - 0.00002) > 1e-9);
  assert.equal(playbackGains7.length, 1, 'one playback GainNode for the active audio (keep-alive gain excluded)');
  const gain7 = playbackGains7[0].gain;
  const keepAlive7 = ctx7.oscs.filter(o => Math.abs(o.frequency.value - 20) < 1e-9);
  assert.equal(keepAlive7.length, 1, 'one 20Hz keep-alive oscillator while speaking');
  assert.ok(keepAlive7[0].startedAt !== null && keepAlive7[0].stoppedAt === null, 'keep-alive runs while playing');
  assert.ok(Math.abs(ctx7.limiter.threshold.value - (-1.5)) < 1e-12, 'limiter threshold configured');
  assert.ok(Math.abs(ctx7.limiter.ratio.value - 20) < 1e-12, 'limiter ratio configured');
  assert.equal(h7.audios[0].volume, 1, 'media element stays at unity; GainNode controls loudness');
  assert.ok(Math.abs(gain7.value - 1.5) < 1e-9, 'speaker default 150% = 1.5x GainNode');

  h7.shared.save({ volumeSpeaker: 300 }, { noUI: true });
  await waitFor(() => Math.abs(gain7.value - 3) < 0.002, 'speaker 300% settle');
  assert.ok(gain7.value <= 3 + 1e-12, 'never exceed 3x ceiling');
  h7.shared.save({ volumeHeadphone: 40 }, { noUI: true });
  await tick(60);
  assert.ok(Math.abs(gain7.value - 3) < 0.002, 'changing headphone volume on speaker must not alter current speaker gain');

  h7.setOutputMode('headphone');
  await h7.shared.refreshOutput(true);
  assert.equal(h7.shared.outputInfo().mode, 'headphone');
  await waitFor(() => Math.abs(gain7.value - 0.4) < 0.002, 'automatic speaker→headphone gain fade to headphone’s own 40%');
  assert.equal(h7.audios[0].volume, 1);
  h7.shared.save({ volumeHeadphone: 0 }, { noUI: true });
  await waitFor(() => Math.abs(gain7.value - 0) < 0.002, 'headphone zero silence');
  h7.shared.save({ volumeHeadphone: 100 }, { noUI: true });
  await waitFor(() => Math.abs(gain7.value - 1) < 0.002, 'headphone 100% settle');
  h7.setOutputMode('speaker');
  await h7.shared.refreshOutput(true);
  assert.equal(h7.shared.outputInfo().mode, 'speaker');
  await waitFor(() => Math.abs(gain7.value - 3) < 0.002, 'headphone→speaker restore separate speaker gain');
  h7.setOutputMode('headphone');
  await h7.shared.refreshOutput(true);
  await waitFor(() => Math.abs(gain7.value - 1) < 0.002, 'speaker→headphone restores separate headphone gain');
  h7.voice.stop();
  await pending7;
  assert.equal(typeof keepAlive7[0].stoppedAt, 'number', 'keep-alive oscillator stops once playback returns to idle');
  h7.hold(false);

  // 8. 调后提示音：按当前模式增益发声；静音时真的 0；无需外部音频文件。
  const h8 = harness(undefined, { webAudio: true, outputMode: 'speaker' });
  h8.shared.save({ volumeSpeaker: 200, volumeHeadphone: 0 }, { noUI: true });
  assert.equal(await h8.shared.previewVolumeCue(), true);
  assert.equal(h8.ctxs.length, 1);
  // v5：提示音期间另有 20Hz 的蓝牙保活振荡器，提示音本身是 587/784Hz 短音。
  const noteOscs = () => h8.ctxs[0].oscs.filter(o => Math.abs(o.frequency.value - 20) > 1e-9);
  assert.equal(noteOscs().length, 1, 'cue oscillator should be created');
  assert.ok(noteOscs()[0].startedAt !== null && noteOscs()[0].stoppedAt > noteOscs()[0].startedAt, 'cue should play two short notes');
  // v5：提示音期间还会创建 0.00002 的保活 GainNode，取提示音自己的电平增益时要排除它。
  const cueGains = () => h8.ctxs[0].gains.filter(g => Math.abs(g.gain.value - 0.00002) > 1e-9);
  const cueLevel = cueGains()[cueGains().length - 1];
  assert.ok(Math.abs(cueLevel.gain.value - 2) < 1e-9, 'speaker cue uses speaker gain 2.0');
  await tick(30);
  h8.setOutputMode('headphone');
  await h8.shared.previewVolumeCue();
  assert.equal(noteOscs().length, 2);
  const silentLevel = cueGains()[cueGains().length - 1];
  assert.equal(silentLevel.gain.value, 0, 'headphone 0% cue must be silent even if speaker volume is high');

  // 9. 后端状态拿不到时保守按耳机默认，不把外放 150% 直接用于未知输出。
  const h9 = harness(undefined, { webAudio: false, statusUnavailable: true });
  await h9.shared.refreshOutput(true);
  assert.equal(h9.shared.outputInfo().source, 'fallback');
  assert.equal(h9.shared.outputInfo().mode, 'headphone');
  assert.equal(h9.shared.volumeInfo().gain, 0.35);

  console.log('voice playback: fresh Audio, queue isolation, default 0.70x, separate 0–300% speaker/headphone gains, limiter, live route switching, cue, legacy migration OK');
})().catch(err => { console.error(err); process.exitCode = 1; });
