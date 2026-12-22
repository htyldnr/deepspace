/* Offline click-to-lookup for AI Studio reading. Run: node tests/test_ai_reading_lexicon.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Lex = require('../web/framework/ai/ai-reading-lexicon.js');

let checks = 0;
function ok(value, message) { assert.ok(value, message); checks++; }
function eq(actual, expected, message) { assert.deepStrictEqual(actual, expected, message); checks++; }

// A small synthetic pack exercises tokenization without loading the multi-MB dictionaries.
const jaWords = [
  { w: 'パン屋', pos: '名词', uk: 'パンや', m: '面包店' },
  { w: '行く', pos: '动词', uk: 'いく', m: '去' }
];
const jaEngine = {
  lookup(_data, raw) {
    if (raw === 'パン屋') return { word: 'パン屋', key: 'パン屋', reading: 'パンや', pos: '名词', en: 'bakery', source: 'exact' };
    if (raw === 'パン屋さ') return { word: 'パン屋', key: 'パン屋', reading: 'パンや', pos: '名词', en: 'bakery', source: 'deinflect' };
    if (raw === '行きました') return { word: '行く', key: '行く', reading: 'いく', pos: '动词', en: 'to go', source: 'deinflect' };
    return null;
  }
};
const ja = Lex.buildIndex({ content: { allWords: jaWords } }, { code: 'ja', ja: { engine: jaEngine, data: {} } });
const jaText = '私はパン屋さんに行きました。';
const jaTokens = Lex.tokenize(ja, jaText);
eq(jaTokens.map(t => t.text).join(''), jaText, 'Japanese tokenization must preserve every character');
ok(jaTokens.some(t => t.text === 'パン屋さん'), 'さん must stay attached to the preceding word');
ok(!jaTokens.some(t => t.text === 'パン屋さ' || t.text === 'んに'), 'no mid-word split around さん');
const bakery = Lex.card(ja, 'パン屋さん');
eq(bakery.word, 'パン屋', 'courtesy suffix resolves to dictionary headword');
eq(bakery.from, 'パン屋さん', 'card shows the clicked surface form');
eq(bakery.reading, 'パンや', 'card shows Japanese reading');
eq(bakery.means[0], ['名词', '面包店'], 'local Japanese meaning is preferred');
ok(/自动查询/.test(bakery.note), 'automatic dictionary provenance is disclosed');
const went = Lex.card(ja, '行きました');
eq(went.word, '行く', 'inflected verb resolves to dictionary form');
eq(went.means[0], ['动词', '去'], 'deinflected verb uses the learner-friendly local entry');
ok(Lex.card(ja, '未知語').means.length === 0, 'unknown words return no invented definition');

// Latin languages: phrases, punctuation, case and elision.
const esWords = [
  { w: 'hola', pos: '感叹词', uk: '/ˈola/', m: '你好' }
];
const es = Lex.buildIndex({ content: { allWords: [esWords[0], { w: 'mucho', pos: '副词', uk: 'ˈmutʃo', m: '很' }, { w: 'café', pos: '名词', uk: '/kaˈfe/', m: '咖啡' }] } }, { code: 'es' });
const esText = '¡Hola! Mucho café.';
const esTokens = Lex.tokenize(es, esText);
eq(esTokens.map(t => t.text).join(''), esText, 'Spanish punctuation and spacing are preserved');
eq(esTokens.filter(t => !t.plain).map(t => t.raw), ['Hola', 'Mucho', 'café'], 'tokens keep their surface spelling');
eq(Lex.card(es, 'Hola').word, 'hola', 'case-insensitive lookup');
eq(Lex.card(es, 'Mucho').reading, 'ˈmutʃo', 'stress mark is preserved');

const frAdapter = { content: { allWords: [{ w: 'eau', pos: '名词', uk: '/o/', m: '水' }, { w: 'très', pos: '副词', m: '很' }] }, tokens: { phraseKey(s) { return String(s).toLowerCase().replace(/[’']/g, "'"); } } };
const fr = Lex.buildIndex(frAdapter, { code: 'fr' });
eq(Lex.card(fr, 'l’eau').word, 'eau', 'French elision falls back to the content word');
eq(Lex.card(fr, 'très').means[0][1], '很', 'accented French word is found');
const frTokens = Lex.tokenize(fr, "l’eau est très bonne");
eq(frTokens.map(t => t.text).join(''), "l’eau est très bonne", 'French text round-trips');

// Korean particles and tense endings.
const ko = Lex.buildIndex({ content: { allWords: [
  { w: '학교', pos: '명사', uk: 'hakgyo', m: '学校' },
  { w: '오늘', pos: '부사', uk: 'oneul', m: '今天' },
  { w: '가다', pos: '동사', uk: 'gada', m: '去' }
] } }, { code: 'ko' });
eq(Lex.card(ko, '학교에').word, '학교', 'Korean locative particle is removed');
eq(Lex.card(ko, '학교에').from, '학교에', 'Korean card records the surface form');
eq(Lex.card(ko, '오늘은').word, '오늘', 'Korean topic particle is removed');
eq(Lex.card(ko, '갑니다').word, '가다', 'Korean formal present ending is undone');
const koText = '오늘은 학교에 갑니다.';
eq(Lex.tokenize(ko, koText).map(t => t.text).join(''), koText, 'Korean text round-trips');

// Wiring guard: all AI entry pages must load the shared lexicon before the Studio.
const root = path.resolve(__dirname, '..');
const pages = ['ai-chat', 'ai-module', 'de-ai', 'es-ai', 'fr-ai', 'ja-ai', 'ko-ai'];
for (const name of pages) {
  const html = fs.readFileSync(path.join(root, 'web', name + '.html'), 'utf8');
  const lib = html.indexOf('/static/framework/ai/ai-reading-lexicon.js?v=20261222-r79');
  const studio = html.indexOf('/static/framework/ai/ai-studio.js?v=20261222-r79');
  ok(lib > 0 && studio > lib, name + ' loads the lexicon before ai-studio');
}
const studioSrc = fs.readFileSync(path.join(root, 'web/framework/ai/ai-studio.js'), 'utf8');
ok(/lexIndex = window\.DSAIReadingLexicon\.buildIndex/.test(studioSrc), 'Studio builds the lexicon through the shared adapter');
ok(/if \(code !== 'en'\)[\s\S]*?window\.DSAIReadingLexicon\.card\(lexIndex, word\)/.test(studioSrc), 'non-English clicks use local lookup');

console.log('AI Studio multilingual reading lookup: ' + checks + ' checks passed');
