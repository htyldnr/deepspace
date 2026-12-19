// Dependency-free contract tests for the shared frontend framework.
// Run: node scripts/framework/test_framework.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const core = require(path.join(root, 'web/framework/core/deepspace-core.js'));
const en = require(path.join(root, 'web/framework/languages/en.js'));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('not ok - ' + name); throw err; }
}

test('core utilities are deterministic and escape HTML', () => {
  assert.equal(core.util.esc('<b>"A&B"</b>'), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  assert.equal(core.util.dateKey(new Date(2026, 11, 7)), '2026-12-07');
  assert.equal(core.util.dayShift('2026-02-28', 1), '2026-03-01');
  assert.equal(core.util.clamp(12, 0, 10), 10);
  assert.equal(core.util.stripTags('<b>hi</b>'), 'hi');
  assert.deepEqual(core.util.shuffle([1, 2, 3], () => 0), [2, 3, 1]);
});

test('adapter registry rejects duplicates and English registers through the UMD bridge', () => {
  assert.equal(core.languages.has('en'), true);
  assert.equal(core.languages.get('en').code, 'en');
  assert.throws(() => core.languages.register('en', {}), /already registered/);
  assert.throws(() => core.languages.get('xx'), /Unknown language adapter/);
});

test('English adapter owns phonetics, tokenization, normalization and native input capability', () => {
  assert.equal(en.phonetics.toUS('/hɒt/'), '/hɑːt/');
  assert.equal(en.phonetics.toUS('/ɡəʊ/'), '/ɡoʊ/');
  assert.equal(en.phonetics.toUS('/bɜːd/'), '/bɝːd/');
  assert.equal(en.phonetics.toUS('/ˈtiːtʃə/'), '/ˈtiːtʃɚ/');
  assert.equal(en.input.matches('  Desert ', 'desert'), true);
  assert.equal(en.input.normalize('e\u0301', { trim: false }), 'é');
  assert.equal(en.input.normalize('  a  ', { trim: false }), '  a  ');
  const tokens = en.tokens.tokenize('They deserted the desert edge.', 'desert', ['deserted'])
    .filter(t => t.word).map(t => [t.text, t.matched]);
  assert.deepEqual(tokens, [
    ['They', false], ['deserted', true], ['the', false], ['desert', true], ['edge', false]
  ]);
  assert.equal(en.input.nativeTextInput, true);
  assert.equal(en.input.acceptsComposition, true);
  assert.equal(en.input.overlay, true);
});

test('word engine picks daily words, persists mastery only after both checks, and skips learned words next day', () => {
  const list = [{ w: 'alpha' }, { w: 'beta' }, { w: 'gamma' }, { w: 'delta' }];
  const words = () => list;
  let today = '2026-12-17';
  const engine = core.wordEngine.create({ words, today: () => today });
  const p = core.wordEngine.defaultProg();
  p.perDay = 2;

  let d = engine.ensureDaily('demo', p);
  assert.deepEqual(d.words, ['alpha', 'beta']);
  assert.equal(d.phase, 'new');
  assert.equal(engine.todayLabel(p), '今日学习');

  engine.markWrong(p, 'alpha');
  assert.equal(p.wrong.alpha, 1);
  assert.deepEqual(engine.stateOf(p, 'alpha'), ['错词', 'st--wrong']);

  d = engine.ensureDaily('demo', p);
  engine.autoLearnToday(p, d, 'beta');
  assert.equal(p.learned.beta, undefined, 'no checks yet');
  d.viewed.beta = true; d.transOk.beta = true;
  engine.autoLearnToday(p, d, 'beta');
  assert.equal(p.learned.beta, undefined, 'translation alone is not enough');
  d.spellOk.beta = true;
  engine.autoLearnToday(p, d, 'beta');
  assert.equal(p.learned.beta, true);
  assert.equal(p.learnedBy.beta, 'auto');
  assert.equal(p.fsrs.beta.due, '2026-12-18');
  assert.deepEqual(engine.stateOf(p, 'beta'), ['已学', 'st--ok']);

  engine.markLearned(p, 'alpha', 'manual');
  assert.equal(p.learnedBy.alpha, 'manual');
  engine.reconcileToday(p);
  assert.equal(p.daily.phase, 'done');
  assert.equal(engine.todayLabel(p), '今日学习完成');

  today = '2026-12-18';
  d = engine.ensureDaily('demo', p);
  assert.equal(d.date, '2026-12-18');
  assert.deepEqual(d.words, ['gamma', 'delta'], 'learned words are skipped on rollover');
  engine.ensureDaily('demo', p);
  assert.deepEqual(d.words, ['gamma', 'delta'], 'same-day record is stable');
});

test('daily phase moves to learned after viewing and auto-mastery restores done after reload', () => {
  const words = () => [{ w: 'a' }, { w: 'b' }];
  const engine = core.wordEngine.create({ words, today: () => '2026-12-17' });
  const p = core.wordEngine.defaultProg();
  let d = engine.ensureDaily('demo', p);
  d.viewed.a = true; d.viewed.b = true;
  engine.reconcileToday(p);
  assert.equal(d.phase, 'learned');
  assert.equal(engine.todayLabel(p), '继续学习');
  d.transOk.a = true; d.spellOk.a = true; d.transOk.b = true; d.spellOk.b = true;
  engine.autoLearnToday(p, d, 'a'); engine.autoLearnToday(p, d, 'b');
  assert.equal(p.learned.a && p.learned.b, true);
  d.phase = 'done';
  engine.reconcileToday(p);
  assert.equal(d.phase, 'done');
  assert.equal(engine.todayLabel(p), '今日学习完成');
});

test('store merging keeps defaults, UI flags and progress buckets isolated per engine call', () => {
  const s = core.wordEngine.mergeStore({ book: 'cet4', ui: { packAnim: 'pack' } });
  assert.equal(s.book, 'cet4');
  assert.equal(s.ui.packAnim, 'pack');
  assert.equal(s.ui.layout, 'single');
  assert.equal(typeof s.ui, 'object');
  const a = core.wordEngine.defaultProg();
  const b = core.wordEngine.defaultProg();
  a.learned.x = true;
  assert.equal(b.learned.x, undefined);
  const sess = core.wordEngine.createSessionRecord({ kind: 'review', mode: 'spell', words: ['x'] });
  core.wordEngine.recordAnswer(sess, 'x', false);
  core.wordEngine.recordAnswer(sess, 'x', true);
  assert.deepEqual(sess.answers.x, { ok: false, wrong: 0 });
  assert.equal(sess.done, false);
});

console.log(`\n${passed} framework contract tests passed.`);
