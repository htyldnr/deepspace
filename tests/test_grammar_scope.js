/*
 * Cumulative grammar scope contract (offline, real bundled content).
 * Run: node tests/test_grammar_scope.js
 *
 * A course target is a ceiling, never an isolated textbook: show every
 * recorded grammar item at or below that level once; report missing higher
 * levels honestly; never count collection/focus editions twice.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const root = process.cwd();
const adapters = {};
const FW = {
  runtime: { decodeGzipJson: b64 => Promise.resolve(JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8'))) },
  languages: { register: (code, adapter) => { adapters[code] = adapter; } },
  storage: {}, util: {}
};
const ctx = { console, setTimeout, clearTimeout, URL, URLSearchParams, FW, DSFramework: FW };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
function run(rel) { vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel }); }
  run('web/framework/grammar-scope.js');
  run('web/framework/course-catalog.js');
  run('web/framework/grammar-extensions.js');

(async () => {
  for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
    run(`web/framework/languages/${lang}-content.js`);
    if (lang === 'fr') run('web/framework/languages/fr-r4-content.js');
    run(`web/framework/languages/${lang}.js`);
  }
  // Adapter readiness resolves gzip content asynchronously.
  await new Promise(resolve => setTimeout(resolve, 100));

  const C = ctx.DSLearningCourse;
  const Scope = ctx.DSGrammarScope;
  const expected = {
    ja: {
      'ja-starter': [12, false], 'ja-foundation': [24, false], 'ja-practical': [36, false], 'ja-all': [36, false],
      'ja-jlpt-n5': [12, false], 'ja-jlpt-n4': [24, false], 'ja-jlpt-n3': [36, false], 'ja-jlpt-n2': [48, false], 'ja-jlpt-n1': [60, false]
    },
    de: {
      'de-a1': [12, false], 'de-alltag': [24, false], 'de-b1': [36, false], 'de-g1': [12, false],
      'de-g2': [24, false], 'de-g3': [36, false], 'de-g4': [48, false], 'de-g5': [60, false]
    },
    fr: { 'fr-starter': [18, false], 'fr-foundation': [24, false], 'fr-practical': [30, false], 'fr-all': [30, false] },
    es: { 'es-starter': [18, false], 'es-foundation': [24, false], 'es-practical': [30, false], 'es-all': [30, false] },
    ko: { 'ko-starter': [12, false], 'ko-foundation': [27, false], 'ko-practical': [41, false], 'ko-all': [41, false] }
  };
  let checked = 0;
  for (const [lang, courses] of Object.entries(expected)) {
    const adapter = adapters[lang];
    assert.ok(adapter && adapter.content && adapter.content.grammarBooks, `${lang}: adapter content must load`);
    const raw = adapter.content.grammarBooks;
    assert.deepEqual(Array.from(C.list(lang), c => c.id).sort(), Object.keys(courses).sort(), `${lang}: every catalog course must be covered`);
    for (const course of C.list(lang)) {
      const [count, limited] = courses[course.id];
      const scope = Scope.build(lang, raw, course);
      assert.ok(scope && scope.virtual && scope.scope, `${course.id}: must return a virtual scope`);
      assert.equal(scope.topics.length, count, `${course.id}: cumulative grammar count`);
      assert.equal(scope.higherUnavailable, limited, `${course.id}: higher-level availability notice`);
      assert.equal(new Set(scope.topics.map(t => t.id)).size, count, `${course.id}: knowledge points must be unique`);
      assert.ok(scope.includedBooks.every(b => b.id !== lang + '-all'), `${course.id}: collection book must not be included`);
      assert.ok(scope.topics.every(t => t.id && t.title && JSON.stringify(t).length > 80), `${course.id}: complete bundled topics`);
      if (limited) {
        assert.equal(scope.recordedLevel, lang === 'ja' ? 'C1' : lang === 'de' ? 'C1' : scope.recordedLevel, `${course.id}: highest recorded level`);
        assert.ok(scope.notice.includes('尚未收录'), `${course.id}: must disclose missing higher-level grammar`);
      } else {
        assert.equal(scope.notice, '', `${course.id}: no false missing-content warning`);
        assert.ok(scope.recordedLevel && Scope.rank(scope.recordedLevel) >= Scope.rank(course.level), `${course.id}: recorded content reaches target`);
      }
      checked++;
    }
  }
  assert.equal(checked, 29, 'all five cumulative-scope languages checked');

  // Pure scope unit checks, including the target ceiling for a future A2 data set.
  const enRaw = [
    { id: 'sample-a1', level: 'A1', topics: [{ id: 'a', level: 'A1', title: 'a', questions: [1] }, { id: 'b', level: 'A1', title: 'b', questions: [1] }] },
    { id: 'sample-a2', level: 'A2', topics: [{ id: 'c', level: 'A2', title: 'c', questions: [1] }] },
    { id: 'sample-en-all', aggregate: true, topics: [{ id: 'a', level: 'A1', title: 'dup', questions: [1] }] }
  ];
  assert.equal(Scope.build('en', enRaw, { id: 'a1', name: 'A1', level: 'A1' }).topics.length, 2);
  const a2 = Scope.build('en', enRaw, { id: 'a2', name: 'A2', level: 'A2' });
  assert.equal(a2.topics.length, 3, 'A2 includes A1 and A2 without duplicates');
  assert.equal(a2.notice, '', 'A2 is complete when samples cover A1 and A2');
  const b1 = Scope.build('en', enRaw, { id: 'b1', name: 'B1', level: 'B1' });
  assert.equal(b1.topics.length, 3, 'B1 retains recorded lower levels');
  assert.equal(b1.recordedLevel, 'A2');
  assert.equal(b1.higherUnavailable, true);
  assert.ok(b1.notice.includes('B1') && b1.notice.includes('尚未收录'));

  // English legacy page: its 20 A1 items come from one comprehensive book;
  // A1 excludes higher levels, while A2+ retains A1 and discloses the gap.
  const legacy = fs.readFileSync(path.join(root, 'web/grammar-module.html'), 'utf8');
  assert.ok(legacy.includes('function grammarScopeNotice()'), 'legacy English scope notice exists');
  assert.ok(legacy.includes('bookInfo.scope_target'), 'course ceiling comes from the catalog target');
  assert.ok(legacy.includes('bookInfo.scope_summary'), 'stage summary reports included levels and missing higher levels truthfully');
  assert.ok(legacy.includes("c.innerHTML = grammarScopeNotice() + c.innerHTML"), 'notice is shown in every English grammar view');

  console.log(`OK: ${checked} cumulative-scope courses + English scope unit/contract checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
