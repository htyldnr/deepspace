/* Front-end speech routing regression test (no browser or real network needed).
 * Run: node tests/test_voice_i18n.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'ds-shared.js'), 'utf8');

function harness() {
  const requests = [];
  let edgeFails = false;
  let seq = 0;
  class FakeAudio {
    constructor() { this.volume = 1; }
    play() {
      setTimeout(() => { if (this.onended) this.onended(); }, 0);
      return Promise.resolve();
    }
    pause() {}
    load() {}
    removeAttribute() {}
  }
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    AudioContext: null, webkitAudioContext: null
  };
  const document = { readyState: 'loading', addEventListener() {} };
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    if (url === '/api/voice/tts' && edgeFails) throw new Error('network offline');
    seq += 1;
    return { ok: true, json: async () => ({ ok: true, url: `/audio/${seq}.wav` }) };
  };
  const context = vm.createContext({
    window, document, fetch, Audio: FakeAudio,
    localStorage: { getItem() { return null; }, setItem() {} },
    setTimeout, clearTimeout, console, Promise, Map, Object, Array, String, Number, Math, JSON, isFinite, RegExp, Error
  });
  vm.runInContext(source, context);
  return {
    voice: window.DSVoice, requests,
    failEdge(value) { edgeFails = value; },
    clear() { requests.length = 0; }
  };
}

const expected = {
  // 英语允许调用方/全局设置显式指定音色；本用例统一传入了 Aria。
  en: { A: 'en-US-AriaNeural', B: 'en-US-AriaNeural', narrator: 'en-US-AriaNeural' },
  ja: { A: 'ja-JP-KeitaNeural', B: 'ja-JP-NanamiNeural', narrator: 'ja-JP-NanamiNeural' },
  ko: { A: 'ko-KR-InJoonNeural', B: 'ko-KR-SunHiNeural', narrator: 'ko-KR-SunHiNeural' },
  fr: { A: 'fr-FR-HenriNeural', B: 'fr-FR-DeniseNeural', narrator: 'fr-FR-DeniseNeural' },
  de: { A: 'de-DE-ConradNeural', B: 'de-DE-KatjaNeural', narrator: 'de-DE-KatjaNeural' },
  es: { A: 'es-ES-AlvaroNeural', B: 'es-ES-ElviraNeural', narrator: 'es-ES-ElviraNeural' }
};
const tags = {
  en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', fr: 'fr-FR', de: 'de-DE', es: 'es-ES'
};

(async () => {
  const h = harness();
  let n = 0;

  // 1. Six languages: explicit/global speech roles must never borrow an English Edge voice.
  for (const lang of Object.keys(expected)) {
    for (const role of ['A', 'B', 'narrator']) {
      h.clear();
      n += 1;
      await h.voice.speak(`${lang}-${role}-${n}`, {
        lang: tags[lang], role, engine: 'neural', voice: 'en-US-AriaNeural', mini: true
      });
      const req = h.requests.find(r => r.url === '/api/voice/tts');
      assert.ok(req, `${lang}/${role} should call Edge TTS`);
      assert.equal(req.body.voice, expected[lang][role], `${lang}/${role} must use its own locale voice`);
    }
  }

  // 2. Array parts keep their own locale/engine; an English leak is rejected for non-English.
  h.clear();
  await h.voice.playParts([
    { text: 'Bonjour tout le monde', role: 'A', lang: 'fr-FR', voice: 'en-US-GuyNeural', engine: 'neural' },
    { text: 'Как дела', role: 'narrator', lang: 'ja-JP', voice: 'ja-JP-NanamiNeural', engine: 'neural' }
  ]);
  assert.equal(h.requests[0].body.voice, 'fr-FR-HenriNeural');
  assert.equal(h.requests[1].body.voice, 'ja-JP-NanamiNeural');

  // 2b. Narrated quotes still alternate A/B using the current language's voices.
  h.clear();
  await h.voice.speak('Il a dit "Bonjour" puis elle a répondu "Salut".', {
    lang: 'fr-FR', role: 'narrator', engine: 'neural'
  });
  const quoted = h.requests.filter(r => r.url === '/api/voice/tts').map(r => r.body.voice);
  assert.deepEqual(quoted, [
    'fr-FR-DeniseNeural', 'fr-FR-HenriNeural', 'fr-FR-DeniseNeural', 'fr-FR-DeniseNeural', 'fr-FR-DeniseNeural'
  ]);

  // 3. Fast local tier: language reaches Supertonic and speaker styles are distinct.
  h.clear();
  await h.voice.playParts([
    { text: 'Guten Morgen', role: 'A', lang: 'de-DE', engine: 'local' },
    { text: 'Wie geht es dir', role: 'user', lang: 'de-DE', engine: 'local' },
    { text: 'Bonne nuit', role: 'C', lang: 'fr-FR', engine: 'local' }
  ]);
  const local = h.requests.filter(r => r.url === '/api/voice/tts-neural').map(r => r.body);
  assert.equal(local.length, 3);
  assert.deepEqual(local.map(x => x.lang), ['de-DE', 'de-DE', 'fr-FR']);
  assert.deepEqual(local.map(x => x.speaker), [1, 2, 3]);
  assert.ok(!h.requests.some(r => r.url === '/api/voice/tts'), 'fast tier must not touch Edge');

  // 4. Offline/failed Edge falls back to same-language Supertonic with the same role.
  h.clear();
  h.failEdge(true);
  await h.voice.speak('오늘 날씨가 정말 좋네요', {
    lang: 'ko-KR', role: 'assistant', engine: 'neural', voice: 'en-US-AriaNeural'
  });
  h.failEdge(false);
  const edge = h.requests.find(r => r.url === '/api/voice/tts');
  const offline = h.requests.find(r => r.url === '/api/voice/tts-neural');
  assert.ok(edge && offline, 'quality tier should try Edge then offline fallback');
  assert.equal(edge.body.voice, 'ko-KR-InJoonNeural');
  assert.equal(offline.body.lang, 'ko-KR');
  assert.equal(offline.body.speaker, 1);
  assert.equal(h.voice.state(), 'idle');
  console.log('voice routing: 6 languages, roles, local tier and offline fallback OK');
})().catch(err => { console.error(err); process.exitCode = 1; });
