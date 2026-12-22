#!/usr/bin/env node
/* 非英语五语种：总词表每本书都必须能看到词组。
 * Run: node tests/test_word_phrases_every_book.js
 *
 * 只加载本地适配器内容，不启动浏览器、不读写真实数据库。
 * 英语（服务端词库）由 tests/test_word_phrases_every_book.py 覆盖。
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const ROOT = path.join(__dirname, '..');
const adapters = {};
const FW = { runtime: {}, languages: { register: (code, api) => { adapters[code] = api; } }, storage: {}, util: {} };
const sandbox = { console, setTimeout, clearTimeout, Promise, URL, URLSearchParams, FW, DSFramework: FW };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);
const run = (relative) => vm.runInContext(
  fs.readFileSync(path.join(ROOT, relative), 'utf8'), sandbox, { filename: relative }
);

run('web/framework/runtime.js');
// 用 Node 自带 zlib 解压真实页面同一份压缩语言包，不替换被测适配器。
FW.runtime.decodeGzipJson = (base64) => Promise.resolve(
  JSON.parse(zlib.gunzipSync(Buffer.from(base64, 'base64')).toString('utf8'))
);
for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
  run(`web/framework/languages/${lang}-content.js`);
  if (lang === 'fr') run('web/framework/languages/fr-r4-content.js');
  run(`web/framework/languages/${lang}.js`);
}

const expectedPhraseCounts = {
  de: {
    'de-a1': 31, 'de-alltag': 31, 'de-b1': 31, 'de-g1': 31, 'de-g2': 31,
    'de-g3': 31, 'de-g4': 31, 'de-g5': 31, 'de-all': 31, 'de-aufbau': 31,
  },
  es: {
    'es-starter': 49, 'es-foundation': 13, 'es-practical': 12,
    'es-advanced': 68, 'es-master': 68, 'es-all': 74,
  },
  fr: { 'fr-starter': 42, 'fr-foundation': 12, 'fr-practical': 12, 'fr-all': 66 },
  ja: {
    'ja-starter': 43, 'ja-foundation': 53, 'ja-practical': 53, 'ja-all': 149,
    'ja-n5-core': 149, 'ja-n4-core': 149, 'ja-n3-core': 149, 'ja-n2-core': 149, 'ja-n1-core': 149,
    'ja-theme-basic': 149, 'ja-theme-life': 149,
  },
  ko: {
    'ko-starter': 44, 'ko-foundation': 55, 'ko-practical': 54, 'ko-all': 153,
    'ko-nouns': 153, 'ko-verbs': 153, 'ko-adjectives': 153, 'ko-adverbs': 153, 'ko-function': 153,
  },
};

const expectedSamples = {
  de: { book: 'de-a1', term: 'Guten Morgen', meaning: '早上好' },
  es: { book: 'es-starter', term: '¡Hola!', meaning: '你好！' },
  fr: { book: 'fr-starter', term: 'Bonjour !', meaning: '你好！（白天）' },
  ja: { book: 'ja-starter', term: 'ありがとうございます', meaning: '非常感谢' },
  ko: { book: 'ko-starter', term: '주세요', meaning: '请给我' },
};

// ES/FR 旧版内容中原本已有少量短语词性词条，其余词组是本次追加在原词之后的部分。
const originalPhraseCounts = {
  es: { 'es-starter': 5, 'es-foundation': 1, 'es-all': 6 },
  fr: { 'fr-starter': 1, 'fr-all': 1 },
};

(async () => {
  const ready = {
    es: sandbox.DSEsReady, fr: sandbox.DSFrReady, ja: sandbox.DSJaReady, ko: sandbox.DSKoReady,
  };
  for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
    if (ready[lang]) await ready[lang];
    const api = adapters[lang];
    assert.ok(api && api.content, `${lang}: 适配器未注册`);
    const expectedForLang = expectedPhraseCounts[lang];
    const actualIds = api.content.books.map((b) => b.id);
    assert.deepEqual([...actualIds].sort(), Object.keys(expectedForLang).sort(), `${lang}: 词书范围发生变化，请同步核对覆盖`);

    for (const book of api.content.books) {
      const words = api.content.words[book.id];
      assert.ok(Array.isArray(words) && words.length > 0, `${lang}/${book.id}: 没有词条`);
      assert.equal(book.total, words.length, `${lang}/${book.id}: 显示总数未同步词表`);
      const phrases = words.filter((x) => x && x.pos === 'phrase');
      assert.equal(phrases.length, expectedForLang[book.id], `${lang}/${book.id}: 总词表词组数不符`);
      assert.ok(phrases.length > 0, `${lang}/${book.id}: 总词表没有任何词组`);
      for (const phrase of phrases) {
        assert.ok(typeof phrase.w === 'string' && phrase.w.trim(), `${lang}/${book.id}: 词组缺词形`);
        assert.ok(typeof phrase.m === 'string' && phrase.m.trim(), `${lang}/${book.id}/${phrase.w}: 词组缺释义`);
        // 英语式大小写不敏感；其他语种也至少能在同一本书内无完全重复的展示词形。
        assert.equal(phrase.w, phrase.w.trim(), `${lang}/${book.id}/${phrase.w}: 词形首尾有多余空格`);
      }
      const keys = words.map((x) => String(x.w || '').trim().toLocaleLowerCase(lang));
      assert.equal(new Set(keys).size, keys.length, `${lang}/${book.id}: 总词表出现重复展示词条`);
      // 末尾追加，不挤占原有词条；前部原有短语不计入本次追加段。
      const appended = expectedForLang[book.id] - ((originalPhraseCounts[lang] || {})[book.id] || 0);
      assert.ok(appended > 0, `${lang}/${book.id}: 没有追加词组`);
      assert.ok(words.slice(-appended).every((x) => x.pos === 'phrase'), `${lang}/${book.id}: 新增词组应追加在原词之后`);
    }
    const sample = expectedSamples[lang];
    const hit = api.content.words[sample.book].find((x) => x.pos === 'phrase' && x.w === sample.term);
    assert.ok(hit, `${lang}: 缺少代表性词组 ${sample.term}`);
    assert.equal(hit.m, sample.meaning, `${lang}/${sample.term}: 释义不符`);
  }
  // 单词页词组整段高亮也必须走真实适配器，不能只覆盖英语。
  const wordPage = fs.readFileSync(path.join(ROOT, 'web/framework/pages/word-page.js'), 'utf8');
  const start = wordPage.indexOf('function wordTokens(text, headword, extraForms){');
  const end = wordPage.indexOf('function synTokensHTML(text){', start);
  assert.ok(start >= 0 && end > start, '未找到 wordTokens 源码');
  const cases = {
    de: ['Guten Morgen', 'Am Fenster sagen wir Guten Morgen und winken.', 'Guten Morgen'],
    es: ['buenos días', 'Buenos días, ahora tengo helado.', 'Buenos días'],
    fr: ["s'il vous plaît", "Remplissez ce formulaire, s'il vous plaît.", "s'il vous plaît"],
    ja: ['日本語を勉強しています', '毎日、日本語を勉強しています。', '日本語を勉強しています'],
    ko: ['잘 지내세요?', '오늘도 잘 지내세요?', '잘 지내세요?'],
  };
  for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
    const api = adapters[lang];
    const [head, sentence, expected] = cases[lang];
    const hit = Object.values(api.content.words).flat().find((x) => x && x.w === head && x.pos === 'phrase');
    assert.ok(hit, `${lang}: 真实词表缺少 ${head}`);
    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const box = { LANG: { tokens: api.tokens }, esc };
    vm.runInNewContext(wordPage.slice(start, end) + '\nthis.render = wordTokens;', box);
    const html = box.render(sentence, head);
    assert.equal((html.match(/w-tok--hl/g) || []).length, 1, `${lang}/${head}: 示例应整段高亮一次，实际 ${html}`);
    assert.ok(html.includes(`>${expected}</span>`), `${lang}/${head}: 应整段着色并保留原文，实际 ${html}`);
    assert.ok(/data-act="lookup-word" data-w="[^"]+">/.test(html), `${lang}/${head}: 整段应可点击查词，实际 ${html}`);
  }
  // 阅读页点词组：整条词组识别一次，查词结果直接展示词性、释义和例句。
  const reading = fs.readFileSync(path.join(ROOT, 'web/framework/pages/reading-page.js'), 'utf8');
  const rStart = reading.indexOf('  var PHRASE_DICT = {};');
  const rEnd = reading.indexOf('  /* ---------- audio ---------- */', rStart);
  assert.ok(rStart >= 0 && rEnd > rStart, '未找到阅读页词组查词源码');
  const readingCases = {
    de: ['Guten Morgen', 'Am Fenster sagen wir Guten Morgen.', 'Guten Morgen'],
    es: ['Buenos días', 'Buenos días, ahora tengo helado.', 'Buenos días'],
    fr: ["s'il vous plaît", "Remplissez ce formulaire, s'il vous plaît.", "s'il vous plaît"],
    ja: ['日本語を勉強しています', '毎日、日本語を勉強しています。', '日本語を勉強しています'],
    ko: ['잘 지내세요', '오늘도 잘 지내세요?', '잘 지내세요'],
  };
  for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
    const api = adapters[lang];
    const [term, sentence, expected] = readingCases[lang];
    const box = { LANG: api, C: api.content };
    vm.runInNewContext('var DICT = {}, DICT_LOWER = {};\n' + reading.slice(rStart, rEnd) + '\nthis.api = { tokenize: tokenize, lookupRec: lookupRec };', box);
    const part = box.api.tokenize(sentence).find((x) => x.word && x.found && x.text.indexOf(expected) >= 0);
    assert.ok(part && part.text === expected, `${lang}/${term}: 阅读原文未整段识别词组，实际 ${JSON.stringify(box.api.tokenize(sentence))}`);
    const rec = box.api.lookupRec(part.text);
    assert.ok(rec && rec.normalizedPhrase && rec.pos === 'phrase' && rec.zh && rec.extra, `${lang}/${term}: 阅读页未命中词组详情`);
  }
  // 韩语原文词块含助词/活用尾：回退到词书里确有依据的原形，不能伪造未收录词。
  const koBox = { LANG: adapters.ko, C: adapters.ko.content };
  vm.runInNewContext('var DICT = {}, DICT_LOWER = {};\n' + reading.slice(rStart, rEnd) + '\nthis.base = koreanBaseRecord;', koBox);
  for (const [raw, expected] of [['업무를', '업무'], ['보거나', '보다'], ['주문하는', '주문'], ['주는', '주다'], ['사람에게', '사람'], ['필요한', '필요']]) {
    const rec = koBox.base(raw);
    assert.strictEqual(rec && rec.text, expected, `ko/${raw}: 阅读点词应回退到 ${expected}`);
  }
  assert.strictEqual(koBox.base('스마트폰으로'), null, 'ko/스마트폰으로: 词书没有依据时不得编造释义');
  const summary = Object.entries(expectedPhraseCounts).map(([lang, books]) => `${lang}:${Object.keys(books).length}`).join(', ');
  console.log(`ok - 非英语每书词组覆盖 ${summary}`);
})().catch((err) => { console.error(err); process.exitCode = 1; });
