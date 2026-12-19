/* AI 前端语种路由回归（不启浏览器）。
 * Run: node tests/test_ai_frontend_routing.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'framework', 'ai', 'ai-app.js'), 'utf8');
const ctx = vm.createContext({ L: { code: 'ja', textKey: 'ja' } });
vm.runInContext(
  source.slice(source.indexOf('function localizedText'), source.indexOf('function icoSpeaker')) +
  '\n' + source.slice(source.indexOf('function canonResponse'), source.indexOf('function needLangPath')) +
  '\n' + source.slice(source.indexOf('function needLangPath'), source.indexOf('function pageContext')) +
  '\nthis.localizedText = localizedText; this.canonResponse = canonResponse; this.needLangPath = needLangPath;',
  ctx,
);

// 阅读书架、目录、生成、句解与对话都必须按当前学习语种请求，不能落回后端默认 en。
for (const p of ['/conversations', '/reading', '/reading/catalog', '/reading/generate', '/reading/forge', '/reading/explain', '/dialogue/generate', '/dialogue/evaluate']) {
  assert.equal(ctx.needLangPath(p), true, p + ' must carry active language');
}
for (const p of ['/status', '/config', '/speak', '/speaking/conversations/1/hint']) {
  assert.equal(ctx.needLangPath(p), false, p + ' does not need a language query');
}

// 所有受支持语种的脚本/消息文本字段都能被读取。
for (const [lang, text] of Object.entries({ en: 'Hello', ja: 'こんにちは', ko: '안녕하세요', fr: 'Bonjour', de: 'Hallo', es: 'Hola' })) {
  const c = vm.createContext({ L: { code: lang, textKey: lang } });
  vm.runInContext(source.slice(source.indexOf('function localizedText'), source.indexOf('function icoSpeaker')), c);
  assert.equal(c.localizedText({ en: text, [lang]: text, text, zh: '中文' }), text);
  assert.equal(c.localizedText(text), text);
}
assert.equal(ctx.localizedText({ ja: 'こんにちは', zh: '你好' }), 'こんにちは');
assert.equal(ctx.localizedText({}), '');
assert.equal(ctx.localizedText(null), '');

// 阅读接口会按 SentenceOut 同时返回各语种槽位（非当前语种为空串）。
// 前端必须先按当前语种回填共享渲染器读取的 en 槽，否则日语/韩语/法德西语正文会被当成空句过滤。
for (const [lang, text] of Object.entries({ ja: '日本語の一日', ko: '한국의 아침', fr: 'Une journée à Paris', de: 'Ein Tag in Berlin', es: 'Un día en Madrid' })) {
  const c = vm.createContext({ L: { code: lang, textKey: lang } });
  vm.runInContext(source.slice(source.indexOf('function canonResponse'), source.indexOf('function needLangPath')), c);
  const article = c.canonResponse({
    id: 9, lang, title: text,
    paragraphs: [[{ en: '', ja: '', ko: '', fr: '', de: '', es: '', zh: '中文译文', [lang]: text }]],
    meta: { sections: [{ heading: text }] },
  });
  assert.equal(article.paragraphs[0][0].en, text, lang + ' paragraph must be projected to shared en slot');
  assert.equal(article.paragraphs[0][0][lang], text, lang + ' native slot must remain intact');
  assert.equal(article.paragraphs[0][0].zh, '中文译文');
  assert.equal(article.meta.sections[0].heading, text);
  assert.equal(ctx.localizedText(article.paragraphs[0][0]), text);
}
// 非当前语种槽位中的内容不能污染当前语种；英语响应不需要投影。
assert.deepEqual(Object.keys(ctx.canonResponse({ en: '', ja: '日本語', zh: '中文' })).sort(), ['en', 'ja', 'zh']);
const enCtx = vm.createContext({ L: { code: 'en', textKey: 'en' } });
vm.runInContext(source.slice(source.indexOf('function canonResponse'), source.indexOf('function needLangPath')), enCtx);
assert.equal(enCtx.canonResponse({ en: '', ja: '日本語', zh: '中文' }).en, '');
console.log('AI frontend language routing tests passed');
