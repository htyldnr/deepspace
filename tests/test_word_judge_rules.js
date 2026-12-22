/*
 * Shared spelling-judge rules across all six language packs (offline, real
 * bundled adapters + real framework/runtime.js).
 * Run: node tests/test_word_judge_rules.js
 *
 * Contract under test (documented in web/framework/runtime.js):
 *   - analyze(), matches() and input.charEquals / input.matches agree;
 *   - complete <=> matches; complete implies no error, no tooLong, no wrong slot;
 *   - error === (wrong slots exist || tooLong); tooLong inputs never complete;
 *   - unit alignment: typedUnits === units(analysis.typed), errorIndexes point
 *     at the 1:1 aligned graphemes of units / typedUnits;
 *   - case / accent / width / kana policy per language (see COMPLETE / INCOMPLETE);
 *   - the optional variants API (accepted alternative answers) is consistent
 *     with the same fold rule, including candidate choice for partial input;
 *   - IME composition never marks errors or completion and keeps the preedit raw.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

// Resolve against this file so the test runs from any working directory.
const root = path.resolve(__dirname, '..');
const adapters = {};
const FW = {
  runtime: {},
  languages: { register: (code, adapter) => { adapters[code] = adapter; } },
  storage: {}, util: {}
};
const ctx = { console, setTimeout, clearTimeout, Promise, URL, URLSearchParams, FW, DSFramework: FW };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
function run(rel) { vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel }); }

run('web/framework/runtime.js');
assert.equal(typeof FW.runtime.createInputJudge, 'function', 'runtime must be loaded before language packs');
// Browser decoders use DecompressionStream; tests decode the same gzip payload with node:zlib.
FW.runtime.decodeGzipJson = b64 => Promise.resolve(JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8')));

const results = { passed: 0 };

// ---------------------------------------------------------------------------
// Case tables
// ---------------------------------------------------------------------------
const COMPLETE = {
  en: [
    { raw: 'Monday', target: 'Monday', accepted: 'Monday', units: ['M', 'o', 'n', 'd', 'a', 'y'], typedUnits: ['M', 'o', 'n', 'd', 'a', 'y'], typed: 'Monday' },
    { raw: 'monday', target: 'Monday', accepted: 'Monday', typed: 'monday', typedUnits: ['m', 'o', 'n', 'd', 'a', 'y'] },
    { raw: 'MONDAY', target: 'Monday', typed: 'MONDAY', typedUnits: ['M', 'O', 'N', 'D', 'A', 'Y'] },
    { raw: '  Monday  ', target: 'Monday', typed: 'Monday' },
    { raw: 'with  spaces', target: 'with spaces', accepted: 'with spaces', typed: 'with spaces', units: ['w', 'i', 't', 'h', ' ', 's', 'p', 'a', 'c', 'e', 's'] },
    { raw: ' with\tspaces ', target: 'with spaces', typed: 'with spaces' },
    { raw: 'with spaces', target: 'with spaces', typed: 'with spaces' },
    { raw: "don’t", target: "don't", accepted: "don't", typed: 'don’t' },
    { raw: "don't", target: "don’t", accepted: 'don’t', typed: "don't" },
    { raw: "don‘t", target: "don't", typed: 'don‘t' },
    { raw: "donʼt", target: "don't", typed: 'donʼt' },
    { raw: "don′t", target: "don't", typed: 'don′t' },
    { raw: 'well–known', target: 'well-known', accepted: 'well-known', typed: 'well–known' },
    { raw: 'well—known', target: 'well-known', typed: 'well—known' },
    { raw: 'well‐known', target: 'well-known', typed: 'well‐known' },
    { raw: 'well‑known', target: 'well-known', typed: 'well‑known' },
    { raw: 'well−known', target: 'well-known', typed: 'well−known' },
    { raw: 'CAFÉ', target: 'café', typed: 'CAFÉ', units: ['c', 'a', 'f', 'é'], typedUnits: ['C', 'A', 'F', 'É'] },
    { raw: 'café', target: 'café', accepted: 'café' },
    { raw: 'color', target: 'colour', variants: ['color'], accepted: 'color', targetText: 'color', units: ['c', 'o', 'l', 'o', 'r'] },
    { raw: 'color', target: 'colour', third: { variants: ['color'] }, accepted: 'color', targetText: 'color' },
    { raw: 'COLOR', target: 'colour', third: { composing: false, variants: ['color'] }, accepted: 'color', typed: 'COLOR', units: ['c', 'o', 'l', 'o', 'r'], typedUnits: ['C', 'O', 'L', 'O', 'R'] },
    { raw: 'COLOUR', target: 'colour', variants: ['color'], accepted: 'colour', typed: 'COLOUR', targetText: 'colour' },
    { raw: '  NEW YORK ', target: 'new york', typed: 'NEW YORK' },
    { raw: 'New   York', target: 'New York', typed: 'New York' },
    { raw: 'big apple', target: 'New York', variants: [' big  apple '], accepted: ' big  apple ', targetText: 'big apple' },
    { raw: 'well known', target: 'well-known', variants: ['well known'], accepted: 'well known' },
    { raw: 'colour', target: 'colour', variants: ['color'], accepted: 'colour' },
    { raw: 'color', target: 'colour', variants: ['', '   ', null, 'color', 'COLOR', 'color '], accepted: 'color', targetText: 'color' },
    { raw: 'color', target: 'colour', variants: ['Color'], accepted: 'Color', targetText: 'Color' },
    { raw: 'hello, world', target: 'hello, world' },
    { raw: 'Hello', target: 'Hello', variants: [] },
    { raw: 'Monday', target: 'Monday', variants: ['monday', 'MONDAY'], accepted: 'Monday' },
  ],
  de: [
    { raw: 'Haus', target: 'Haus', accepted: 'Haus', units: ['H', 'a', 'u', 's'], typedUnits: ['H', 'a', 'u', 's'], typed: 'Haus' },
    { raw: 'haus', target: 'Haus', accepted: 'Haus', typed: 'haus' },
    { raw: 'HAUS', target: 'haus', typed: 'HAUS', units: ['h', 'a', 'u', 's'], typedUnits: ['H', 'A', 'U', 'S'] },
    { raw: 'Über', target: 'über', typed: 'Über' },
    { raw: 'ÜBER', target: 'über', typed: 'ÜBER' },
    { raw: 'Straße', target: 'Straße', accepted: 'Straße', units: ['S', 't', 'r', 'a', 'ß', 'e'], typedUnits: ['S', 't', 'r', 'a', 'ß', 'e'] },
    { raw: 'straße', target: 'Straße', typed: 'straße' },
    { raw: 'STRAẞE', target: 'Straße', typed: 'STRAẞE', typedUnits: ['S', 'T', 'R', 'A', 'ẞ', 'E'] },
    { raw: '  Guten   Morgen ', target: 'Guten Morgen', typed: 'Guten Morgen', accepted: 'Guten Morgen' },
    { raw: 'Guten\tMorgen', target: 'Guten Morgen', typed: 'Guten Morgen' },
    { raw: 'Guten\u00A0Morgen', target: 'Guten Morgen', typed: 'Guten Morgen' },
    { raw: 'E‑Mail', target: 'E-Mail', typed: 'E‑Mail' },
    { raw: 'E—Mail', target: 'E-Mail', typed: 'E—Mail' },
    { raw: 'Straße', target: 'Straße', variants: ['Strasse'], accepted: 'Straße' },
    { raw: 'Strasse', target: 'Straße', variants: ['Strasse'], accepted: 'Strasse', targetText: 'Strasse' },
    { raw: 'Strasse', target: 'Straße', variants: ['strasse', 'Strasse'], accepted: 'strasse', targetText: 'strasse' },
    { raw: 'Fussball', target: 'Fußball', variants: ['Fussball'], accepted: 'Fussball', units: ['F', 'u', 's', 's', 'b', 'a', 'l', 'l'] },
    { raw: 'Äpfel', target: 'äpfel', typed: 'Äpfel', units: ['ä', 'p', 'f', 'e', 'l'] },
    { raw: '  äpfel', target: 'Äpfel', typed: 'äpfel' },
    { raw: 'E-Mail', target: 'e-mail', typed: 'E-Mail' },
  ],
  es: [
    { raw: 'sí', target: 'SÍ', accepted: 'SÍ', typed: 'sí', units: ['s', 'í'], typedUnits: ['s', 'í'] },
    { raw: 'SÍ', target: 'sí', accepted: 'sí', typed: 'sí', typedUnits: ['s', 'í'] },
    { raw: 'niño', target: 'NIÑO', accepted: 'NIÑO', typed: 'niño', units: ['n', 'i', 'ñ', 'o'], typedUnits: ['n', 'i', 'ñ', 'o'] },
    { raw: 'NIÑO', target: 'niño', typed: 'niño' },
    { raw: 'pingüino', target: 'PINGÜINO', accepted: 'PINGÜINO', typed: 'pingüino', units: ['p', 'i', 'n', 'g', 'ü', 'i', 'n', 'o'] },
    { raw: 'buenos días', target: 'Buenos Días', accepted: 'Buenos Días', typed: 'buenos días' },
    { raw: '  Buenos   Días  ', target: 'buenos días', typed: 'buenos días' },
    { raw: 'Buenos\tDías', target: 'buenos días', typed: 'buenos días' },
    { raw: '¡Hola!', target: '¡Hola!', accepted: '¡Hola!', typed: '¡hola!' },
    { raw: '¡HOLA!', target: '¡hola!', typed: '¡hola!' },
    { raw: '¿Qué tal?', target: '¿QUÉ TAL?', accepted: '¿QUÉ TAL?', typed: '¿qué tal?' },
    { raw: 'ÁRBOL', target: 'árbol', typed: 'árbol', units: ['á', 'r', 'b', 'o', 'l'] },
    { raw: 'año', target: 'año', variants: ['ano'], accepted: 'año' },
    { raw: 'ano', target: 'año', variants: ['ano'], accepted: 'ano', targetText: 'ano', units: ['a', 'n', 'o'] },
    { raw: 'sólo', target: 'solo', variants: ['sólo'], accepted: 'sólo', targetText: 'sólo', units: ['s', 'ó', 'l', 'o'] },
    { raw: 'SÓLO', target: 'solo', variants: ['sólo'], accepted: 'sólo', typed: 'sólo', targetText: 'sólo' },
    { raw: 'México', target: 'México', variants: ['Mexico'], accepted: 'México', targetText: 'méxico' },
    { raw: 'Mexico', target: 'México', variants: ['Mexico'], accepted: 'Mexico', targetText: 'mexico' },
    { raw: 'está', target: 'ESTÁ', accepted: 'ESTÁ', typed: 'está' },
  ],
  fr: [
    { raw: 'élève', target: 'élève', accepted: 'élève', units: ['é', 'l', 'è', 'v', 'e'], typedUnits: ['é', 'l', 'è', 'v', 'e'], typed: 'élève' },
    { raw: 'Élève', target: 'élève', accepted: 'élève', typed: 'Élève', typedUnits: ['É', 'l', 'è', 'v', 'e'] },
    { raw: 'ÉLÈVE', target: 'élève', accepted: 'élève', typed: 'ÉLÈVE', typedUnits: ['É', 'L', 'È', 'V', 'E'] },
    { raw: "l'école", target: "l'école", accepted: "l'école", units: ['l', "'", 'é', 'c', 'o', 'l', 'e'], typedUnits: ['l', "'", 'é', 'c', 'o', 'l', 'e'] },
    { raw: "l’école", target: "l'école", accepted: "l'école", typed: "l'école" },
    { raw: "l'école", target: "l’école", accepted: 'l’école', typed: "l'école", targetText: "l'école" },
    { raw: "l‘école", target: "l'école", typed: "l'école" },
    { raw: "lʼécole", target: "l'école", typed: "l'école" },
    { raw: "l′école", target: "l'école", typed: "l'école" },
    { raw: "  l’école  ", target: "l'école", typed: "l'école" },
    { raw: "s’il  vous   plaît ", target: "s'il vous plaît", typed: "s'il vous plaît", accepted: "s'il vous plaît" },
    { raw: "S'IL VOUS PLAÎT", target: "s'il vous plaît", typed: "S'IL VOUS PLAÎT" },
    { raw: 'peut—être', target: 'peut-être', typed: 'peut-être' },
    { raw: 'peut‐être', target: 'peut-être', typed: 'peut-être' },
    { raw: 'peut–être', target: 'peut-être', typed: 'peut-être' },
    { raw: 'peut être', target: 'peut-être', variants: ['peut être'], accepted: 'peut être', targetText: 'peut être', units: ['p', 'e', 'u', 't', ' ', 'ê', 't', 'r', 'e'] },
    { raw: 'déjà vu', target: 'DÉJÀ VU', accepted: 'DÉJÀ VU', typed: 'déjà vu', units: ['D', 'É', 'J', 'À', ' ', 'V', 'U'] },
    { raw: 'clé', target: 'cle', variants: ['clé'], accepted: 'clé', targetText: 'clé' },
    { raw: 'garçon', target: 'GARÇON', accepted: 'GARÇON', typed: 'garçon', units: ['G', 'A', 'R', 'Ç', 'O', 'N'] },
    { raw: 'cœur', target: 'CŒUR', accepted: 'CŒUR', typed: 'cœur', units: ['C', 'Œ', 'U', 'R'] },
    { raw: 'Noël', target: 'NOËL', accepted: 'NOËL', typed: 'Noël', units: ['N', 'O', 'Ë', 'L'], typedUnits: ['N', 'o', 'ë', 'l'] },
    { raw: "l'école", target: "l'école", variants: ['l ecole'], accepted: "l'école" },
    { raw: '  L’ÉCOLE ', target: "l'école", typed: "L'ÉCOLE" },
    { raw: 'élève ', target: 'élève', typed: 'élève' },
  ],
  ja: [
    { raw: 'こんにちは', target: 'こんにちは', accepted: 'こんにちは', units: ['こ', 'ん', 'に', 'ち', 'は'], typedUnits: ['こ', 'ん', 'に', 'ち', 'は'] },
    { raw: 'がっこう', target: 'がっこう', accepted: 'がっこう', units: ['が', 'っ', 'こ', 'う'] },
    { raw: 'か\u3099っこう', target: 'がっこう', typed: 'がっこう', typedUnits: ['が', 'っ', 'こ', 'う'] },
    { raw: 'コーヒー', target: 'コーヒー', accepted: 'コーヒー' },
    { raw: ' こんにちは   世界 ', target: 'こんにちは 世界', typed: 'こんにちは 世界', accepted: 'こんにちは 世界', units: ['こ', 'ん', 'に', 'ち', 'は', ' ', '世', '界'] },
    { raw: 'こんにちは　世界', target: 'こんにちは 世界', typed: 'こんにちは 世界' },
    { raw: '「はい」', target: '「はい」', accepted: '「はい」' },
    { raw: '「さようなら」', target: '「さようなら」' },
    { raw: 'ABC', target: 'ABC', accepted: 'ABC' },
    { raw: 'さくら ', target: 'さくら', typed: 'さくら' },
    { raw: 'さくら', target: 'さくら', variants: ['さくら'], accepted: 'さくら' },
    { raw: 'テスト', target: 'テスト', accepted: 'テスト' },
    { raw: '日本語', target: 'にほんご', variants: ['日本語'], accepted: '日本語', targetText: '日本語', units: ['日', '本', '語'] },
    { raw: 'こんにちはヨ', target: 'こんにちは', variants: ['こんにちはヨ'], accepted: 'こんにちはヨ', targetText: 'こんにちはヨ' },
    { raw: 'カタカナ', target: 'カタカナ' },
  ],
  ko: [
    { raw: '안녕하세요', target: '안녕하세요', accepted: '안녕하세요', units: ['안', '녕', '하', '세', '요'], typedUnits: ['안', '녕', '하', '세', '요'] },
    { raw: '안녕하세요 ', target: '안녕하세요', typed: '안녕하세요' },
    { raw: '한국어', target: '한국어', accepted: '한국어', units: ['한', '국', '어'] },
    { raw: '한국어'.normalize('NFD'), target: '한국어', accepted: '한국어', typed: '한국어', typedUnits: ['한', '국', '어'] },
    { raw: '감사 합니다', target: '감사 합니다', accepted: '감사 합니다', units: ['감', '사', ' ', '합', '니', '다'] },
    { raw: '  감사   합니다 ', target: '감사 합니다', typed: '감사 합니다' },
    { raw: '감사\t합니다', target: '감사 합니다', typed: '감사 합니다' },
    { raw: '감사\u00A0합니다', target: '감사 합니다', typed: '감사 합니다' },
    { raw: '안녕하세요!', target: '안녕하세요!', accepted: '안녕하세요!' },
    { raw: 'ABC', target: 'ABC', accepted: 'ABC' },
    { raw: '한국어', target: '한국어', variants: ['한글'], accepted: '한국어' },
    { raw: '한글', target: '한국어', variants: ['한글'], accepted: '한글', targetText: '한글', units: ['한', '글'] },
    { raw: '  한글 ', target: '한국어', variants: ['한글'], accepted: '한글', typed: '한글' },
    { raw: '카페', target: '카페', accepted: '카페' },
    { raw: '한국어', target: '한국어', variants: ['한국말'] },
  ],
};

const INCOMPLETE = {
  en: [
    { raw: '', target: 'Monday', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: 'Monday', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '\t\n', target: 'Monday', error: false, errorIndexes: [], typed: '' },
    { raw: 'mon', target: 'Monday', error: false, tooLong: false, errorIndexes: [], typed: 'mon', unitsLength: 6 },
    { raw: 'Mon', target: 'Monday', error: false, tooLong: false, errorIndexes: [], typed: 'Mon' },
    { raw: 'MON', target: 'Monday', error: false, errorIndexes: [], typed: 'MON' },
    { raw: 'MONX', target: 'Monday', error: true, tooLong: false, errorIndexes: [3], typed: 'MONX' },
    { raw: 'MONDEY', target: 'Monday', error: true, tooLong: false, errorIndexes: [4], typed: 'MONDEY' },
    { raw: 'mondayx', target: 'Monday', error: true, tooLong: true, errorIndexes: [], typed: 'mondayx' },
    { raw: 'monday  x', target: 'Monday', error: true, tooLong: true, errorIndexes: [], typed: 'monday x' },
    { raw: 'mondaxX', target: 'Monday', error: true, tooLong: true, errorIndexes: [5], typed: 'mondaxX' },
    { raw: 'Monday!', target: 'Monday', error: true, tooLong: true, errorIndexes: [], typed: 'Monday!' },
    { raw: 'café', target: 'cafe', error: true, tooLong: false, errorIndexes: [3], typed: 'café' },
    { raw: 'cafe', target: 'café', error: true, tooLong: false, errorIndexes: [3], typed: 'cafe' },
    { raw: 'CAFE', target: 'café', error: true, tooLong: false, errorIndexes: [3], typed: 'CAFE' },
    { raw: 'withspaces', target: 'with spaces', error: true, tooLong: false, errorIndexes: [4, 5, 6, 7, 8, 9], typed: 'withspaces' },
    { raw: 'with  spaces  x', target: 'with spaces', error: true, tooLong: true, errorIndexes: [], typed: 'with spaces x' },
    { raw: 'with spacesx', target: 'with spaces', error: true, tooLong: true, errorIndexes: [], typed: 'with spacesx' },
    { raw: "dont", target: "don't", error: true, tooLong: false, errorIndexes: [3], typed: 'dont' },
    { raw: "don't", target: 'dont', error: true, tooLong: true, errorIndexes: [3], typed: "don't" },
    { raw: 'hello', target: 'hello, world', error: false, tooLong: false, errorIndexes: [], typed: 'hello' },
    { raw: 'hello,', target: 'hello, world', error: false, tooLong: false, errorIndexes: [], typed: 'hello,' },
    { raw: 'hello world', target: 'hello, world', error: true, tooLong: false, errorIndexes: [5, 6, 7, 8, 9, 10], typed: 'hello world' },
    { raw: 'helloworld', target: 'hello world', error: true, tooLong: false },
    { raw: 'colour', target: 'color', error: true, tooLong: true, errorIndexes: [4], typed: 'colour' },
    { raw: 'colr', target: 'colour', variants: ['color'], error: true, tooLong: false, errorIndexes: [3], typed: 'colr', targetText: 'color' },
    { raw: 'clor', target: 'colour', variants: ['color'], error: true, tooLong: false, errorIndexes: [1, 2, 3], typed: 'clor', targetText: 'color' },
    { raw: 'colou', target: 'colour', variants: ['color'], error: false, tooLong: false, errorIndexes: [], typed: 'colou', targetText: 'colour' },
    { raw: 'colourr', target: 'colour', variants: ['color'], error: true, tooLong: true, errorIndexes: [], typed: 'colourr', targetText: 'colour' },
    { raw: 'colo', target: 'color', variants: ['colour'], error: false, tooLong: false, errorIndexes: [], typed: 'colo', targetText: 'color' },
    { raw: '', target: 'colour', variants: ['color'], error: false, tooLong: false, errorIndexes: [], typed: '', targetText: 'colour' },
    { raw: 'x', target: '', error: true, tooLong: true, errorIndexes: [], typed: 'x', targetText: '', unitsLength: 0 },
    { raw: 'x', target: '', variants: ['', '   '], error: true, tooLong: true, errorIndexes: [], typed: 'x', targetText: '' },
    { raw: '', target: '', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: 'color', target: 'colour', third: { variants: 'color' }, error: true, tooLong: false, errorIndexes: [4], typed: 'color', targetText: 'colour' },
    { raw: 'color', target: 'colour', third: null, error: true, tooLong: false, errorIndexes: [4], typed: 'color', targetText: 'colour' },
  ],
  de: [
    { raw: '', target: 'Haus', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: 'Haus', error: false, errorIndexes: [], typed: '' },
    { raw: '  ', target: 'Haus', third: { composing: false }, error: false, errorIndexes: [], typed: '' },
    { raw: 'Häus', target: 'Haus', error: true, tooLong: false, errorIndexes: [1], typed: 'Häus' },
    { raw: 'über', target: 'uber', error: true, tooLong: false, errorIndexes: [0], typed: 'über' },
    { raw: 'uber', target: 'über', error: true, tooLong: false, errorIndexes: [0], typed: 'uber' },
    { raw: 'UBER', target: 'über', error: true, tooLong: false, errorIndexes: [0], typed: 'UBER' },
    { raw: 'üBer', target: 'uber', error: true, tooLong: false, errorIndexes: [0], typed: 'üBer' },
    { raw: 'Apfel', target: 'Äpfel', error: true, tooLong: false, errorIndexes: [0], typed: 'Apfel' },
    { raw: 'STRASSE', target: 'Straße', error: true, tooLong: true, errorIndexes: [4, 5], typed: 'STRASSE' },
    { raw: 'Strasse', target: 'Straße', error: true, tooLong: true, errorIndexes: [4, 5], typed: 'Strasse' },
    { raw: 'Straße', target: 'Strasse', error: true, tooLong: false, errorIndexes: [4, 5], typed: 'Straße' },
    { raw: 'FUSS', target: 'Fuß', error: true, tooLong: true, errorIndexes: [2], typed: 'FUSS' },
    { raw: 'Straße x', target: 'Straße', error: true, tooLong: true, errorIndexes: [], typed: 'Straße x' },
    { raw: 'Straße!', target: 'Straße', error: true, tooLong: true, errorIndexes: [], typed: 'Straße!' },
    { raw: 'GutenMorgen', target: 'Guten Morgen', error: true, tooLong: false, errorIndexes: [5, 6, 7, 8, 9, 10], typed: 'GutenMorgen' },
    { raw: 'gut en', target: 'guten', error: true, tooLong: true, errorIndexes: [3, 4], typed: 'gut en' },
    { raw: 'gut', target: 'guten', error: false, tooLong: false, errorIndexes: [], typed: 'gut' },
    { raw: 'Haus!', target: 'Haus', error: true, tooLong: true, errorIndexes: [], typed: 'Haus!' },
    { raw: '  haus  x', target: 'Haus', error: true, tooLong: true, errorIndexes: [], typed: 'haus x' },
    { raw: 'uber', target: 'über', variants: ['ueber'], error: true, tooLong: false, errorIndexes: [0], typed: 'uber', targetText: 'über' },
    { raw: 'x', target: 'Haus', variants: [], error: true, tooLong: false, errorIndexes: [0], typed: 'x', targetText: 'Haus' },
  ],
  es: [
    { raw: '', target: 'sí', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: 'sí', error: false, errorIndexes: [], typed: '' },
    { raw: 'sí', target: 'si', error: true, tooLong: false, errorIndexes: [1], typed: 'sí' },
    { raw: 'SI', target: 'sí', error: true, tooLong: false, errorIndexes: [1], typed: 'si' },
    { raw: 'SÍ', target: 'si', error: true, tooLong: false, errorIndexes: [1], typed: 'sí' },
    { raw: 'si', target: 'SÍ', error: true, tooLong: false, errorIndexes: [1], typed: 'si' },
    { raw: 'niño', target: 'nino', error: true, tooLong: false, errorIndexes: [2], typed: 'niño' },
    { raw: 'NIÑO', target: 'nino', error: true, tooLong: false, errorIndexes: [2], typed: 'niño' },
    { raw: 'nino', target: 'NIÑO', error: true, tooLong: false, errorIndexes: [2], typed: 'nino' },
    { raw: 'pinguino', target: 'pingüino', error: true, tooLong: false, errorIndexes: [4], typed: 'pinguino' },
    { raw: 'PINGUINO', target: 'pingüino', error: true, tooLong: false, errorIndexes: [4], typed: 'pinguino' },
    { raw: 'este', target: 'esté', error: true, tooLong: false, errorIndexes: [3], typed: 'este' },
    { raw: 'ESTE', target: 'esté', error: true, tooLong: false, errorIndexes: [3], typed: 'este' },
    { raw: 'esta', target: 'está', error: true, tooLong: false, errorIndexes: [3], typed: 'esta' },
    { raw: 'ESTÁ', target: 'esta', error: true, tooLong: false, errorIndexes: [3], typed: 'está' },
    { raw: 'hola', target: '¡hola!', error: true, tooLong: false, errorIndexes: [0, 1, 2, 3], typed: 'hola' },
    { raw: '¡hola!', target: 'hola', error: true, tooLong: true, errorIndexes: [0, 1, 2, 3], typed: '¡hola!' },
    { raw: 'hola!', target: 'hola', error: true, tooLong: true, errorIndexes: [], typed: 'hola!' },
    { raw: 'buenosdías', target: 'buenos días', error: true, tooLong: false },
    { raw: 'est', target: 'esté', error: false, tooLong: false, errorIndexes: [], typed: 'est' },
    { raw: 'está', target: 'está!', error: false, tooLong: false, errorIndexes: [], typed: 'está' },
    { raw: 'está!', target: 'está', error: true, tooLong: true, errorIndexes: [], typed: 'está!' },
    { raw: 'buenos  dias', target: 'buenos días', error: true, tooLong: false, errorIndexes: [8], typed: 'buenos dias' },
    { raw: 'sólos', target: 'solo', variants: ['sólo'], error: true, tooLong: true, errorIndexes: [], typed: 'sólos', targetText: 'sólo' },
    { raw: 'x', target: 'sí', variants: [], error: true, tooLong: false, errorIndexes: [0], typed: 'x', targetText: 'sí' },
  ],
  fr: [
    { raw: '', target: 'élève', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: 'élève', error: false, errorIndexes: [], typed: '' },
    { raw: 'eleve', target: 'élève', error: true, tooLong: false, errorIndexes: [0, 2], typed: 'eleve' },
    { raw: 'ELEVE', target: 'élève', error: true, tooLong: false, errorIndexes: [0, 2], typed: 'ELEVE' },
    { raw: 'élève', target: 'eleve', error: true, tooLong: false, errorIndexes: [0, 2], typed: 'élève' },
    { raw: 'deja', target: 'déjà', error: true, tooLong: false, errorIndexes: [1, 3], typed: 'deja' },
    { raw: 'déja', target: 'déjà', error: true, tooLong: false, errorIndexes: [3], typed: 'déja' },
    { raw: 'garcon', target: 'garçon', error: true, tooLong: false, errorIndexes: [3], typed: 'garcon' },
    { raw: 'ça', target: 'ca', error: true, tooLong: false, errorIndexes: [0], typed: 'ça' },
    { raw: 'CA', target: 'ça', error: true, tooLong: false, errorIndexes: [0], typed: 'CA' },
    { raw: 'cœur', target: 'coeur', error: true, tooLong: false, errorIndexes: [1, 2, 3], typed: 'cœur' },
    { raw: 'coeur', target: 'cœur', error: true, tooLong: true, errorIndexes: [1, 2, 3], typed: 'coeur' },
    { raw: 'noel', target: 'noël', error: true, tooLong: false, errorIndexes: [2], typed: 'noel' },
    { raw: 'Noel', target: 'noël', error: true, tooLong: false, errorIndexes: [2], typed: 'Noel' },
    { raw: "l'écol", target: "l'école", error: false, tooLong: false, errorIndexes: [], typed: "l'écol" },
    { raw: "l'écolx", target: "l'école", error: true, tooLong: false, errorIndexes: [6], typed: "l'écolx" },
    { raw: "l’école x", target: "l'école", error: true, tooLong: true, errorIndexes: [], typed: "l'école x" },
    { raw: 'lecole', target: "l'école", error: true, tooLong: false, errorIndexes: [1, 2, 3, 4, 5], typed: 'lecole' },
    { raw: 'l ecole', target: "l'école", error: true, tooLong: false, errorIndexes: [1, 2], typed: 'l ecole' },
    { raw: "l'ecole", target: "l'école", error: true, tooLong: false, errorIndexes: [2], typed: "l'ecole" },
    { raw: "l'école", target: 'l ecole', error: true, tooLong: false, errorIndexes: [1, 2], typed: "l'école" },
    { raw: "s’il vous plait", target: "s'il vous plaît", error: true, tooLong: false, errorIndexes: [13], typed: "s'il vous plait" },
    { raw: "s'il vous plaît", target: "s'il vous plait", error: true, tooLong: false, errorIndexes: [13], typed: "s'il vous plaît" },
    { raw: 'peut être', target: 'peut-être', error: true, tooLong: false, errorIndexes: [4], typed: 'peut être' },
    { raw: 'peutêtre', target: 'peut-être', error: true, tooLong: false },
    { raw: 'peut', target: 'peut-être', error: false, tooLong: false, errorIndexes: [], typed: 'peut' },
    { raw: 'él', target: 'élève', error: false, tooLong: false, errorIndexes: [], typed: 'él' },
    { raw: "l'école!", target: "l'école", error: true, tooLong: true, errorIndexes: [], typed: "l'école!" },
    { raw: 'NOEL', target: 'noël', error: true, tooLong: false, errorIndexes: [2], typed: 'NOEL' },
    { raw: 'x', target: 'élève', variants: ['eleve'], error: true, tooLong: false, errorIndexes: [0], typed: 'x', targetText: 'élève' },
  ],
  ja: [
    { raw: '', target: 'こんにちは', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: 'こんにちは', error: false, errorIndexes: [], typed: '' },
    { raw: '　', target: 'こんにちは', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: 'こんにちは', target: 'こんにちは！', error: false, tooLong: false, errorIndexes: [], typed: 'こんにちは' },
    { raw: 'こんにちは！', target: 'こんにちは', error: true, tooLong: true, errorIndexes: [], typed: 'こんにちは！' },
    { raw: 'こんにちは。', target: 'こんにちは', error: true, tooLong: true, errorIndexes: [], typed: 'こんにちは。' },
    { raw: 'こんにちはヨ', target: 'こんにちは', error: true, tooLong: true, errorIndexes: [], typed: 'こんにちはヨ' },
    { raw: 'こんにちは', target: 'こんにちはヨ', error: false, errorIndexes: [], typed: 'こんにちは' },
    { raw: 'コンニチハ', target: 'こんにちは', error: true, tooLong: false, errorIndexes: [0, 1, 2, 3, 4], typed: 'コンニチハ' },
    { raw: 'こんにちは', target: 'コンニチハ', error: true, tooLong: false, errorIndexes: [0, 1, 2, 3, 4], typed: 'こんにちは' },
    { raw: 'ﾃｽﾄ', target: 'テスト', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'ﾃｽﾄ' },
    { raw: 'テスト', target: 'ﾃｽﾄ', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'テスト' },
    { raw: 'abc', target: 'ABC', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'abc' },
    { raw: 'ABC', target: 'abc', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'ABC' },
    { raw: 'こんにちは世界', target: 'こんにちは 世界', error: true, tooLong: false, errorIndexes: [5, 6], typed: 'こんにちは世界' },
    { raw: 'こんにちは 世界', target: 'こんにちは世界', error: true, tooLong: true, errorIndexes: [5, 6], typed: 'こんにちは 世界' },
    { raw: 'はい', target: '「はい」', error: true, tooLong: false, errorIndexes: [0, 1], typed: 'はい' },
    { raw: '「はい」', target: 'はい', error: true, tooLong: true, errorIndexes: [0, 1], typed: '「はい」' },
    { raw: 'x', target: 'こんにちは', variants: [], error: true, tooLong: false, errorIndexes: [0], typed: 'x', targetText: 'こんにちは' },
  ],
  ko: [
    { raw: '', target: '안녕하세요', error: false, tooLong: false, errorIndexes: [], typed: '' },
    { raw: '   ', target: '안녕하세요', error: false, errorIndexes: [], typed: '' },
    { raw: '안녕하세요요', target: '안녕하세요', error: true, tooLong: true, errorIndexes: [], typed: '안녕하세요요' },
    { raw: '안녕하세요!', target: '안녕하세요', error: true, tooLong: true, errorIndexes: [], typed: '안녕하세요!' },
    { raw: '안녕하세요', target: '안녕하세요요', error: false, tooLong: false, errorIndexes: [], typed: '안녕하세요' },
    { raw: '안녕하세요', target: '안녕', error: true, tooLong: true, errorIndexes: [], typed: '안녕하세요' },
    { raw: '안녕', target: '안녕하세요', error: false, tooLong: false, errorIndexes: [], typed: '안녕' },
    { raw: '안녕 하세요', target: '안녕하세요', error: true, tooLong: true, errorIndexes: [2, 3, 4], typed: '안녕 하세요' },
    { raw: '감사합니다', target: '감사 합니다', error: true, tooLong: false, errorIndexes: [2, 3, 4], typed: '감사합니다' },
    { raw: '감사 합니다', target: '감사합니다', error: true, tooLong: true, errorIndexes: [2, 3, 4], typed: '감사 합니다' },
    { raw: '한국어', target: '한국 어', error: true, tooLong: false, errorIndexes: [2], typed: '한국어' },
    { raw: '한국 어', target: '한국어', error: true, tooLong: true, errorIndexes: [2], typed: '한국 어' },
    { raw: 'abc', target: 'ABC', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'abc' },
    { raw: 'ABC', target: 'abc', error: true, tooLong: false, errorIndexes: [0, 1, 2], typed: 'ABC' },
    { raw: 'ﾡ', target: '가', error: true, tooLong: false, errorIndexes: [0], typed: 'ﾡ' },
    { raw: '가', target: 'ﾡ', error: true, tooLong: false, errorIndexes: [0], typed: '가' },
    { raw: 'ㄱ', target: 'ᄀ', error: true, tooLong: false, errorIndexes: [0], typed: 'ㄱ' },
    { raw: 'ᄀ', target: 'ㄱ', error: true, tooLong: false, errorIndexes: [0], typed: 'ᄀ' },
    { raw: '한국', target: '한국어', error: false, tooLong: false, errorIndexes: [], typed: '한국' },
    { raw: 'x', target: '한국어', variants: [], error: true, tooLong: false, errorIndexes: [0], typed: 'x', targetText: '한국어' },
  ],
};

const OVERLONG = {
  en: { raw: 'mondayx', target: 'Monday' },
  de: { raw: 'Hausx', target: 'Haus' },
  es: { raw: 'síx', target: 'sí' },
  fr: { raw: 'élèvex', target: 'élève' },
  ja: { raw: 'こんにちはx', target: 'こんにちは' },
  ko: { raw: '한국어x', target: '한국어' },
};

const CHAR_PAIRS = {
  en: [
    ['A', 'a', true], ['é', 'e', false], ['’', "'", true], ['‘', "'", true], ['ʼ', "'", true], ['′', "'", true],
    ['–', '-', true], ['—', '-', true], ['−', '-', true], [' ', '   ', true], ['\t', ' ', true], ['～', '~', false], ['ç', 'c', false], ['ß', 'ss', false],
  ],
  de: [
    ['ß', 'ß', true], ['ẞ', 'ß', true], ['SS', 'ß', false], ['s', 'ß', false], ['Ü', 'ü', true], ['u', 'ü', false], ['ä', 'a', false],
    ['\u00A0', ' ', true], ['\u202F', ' ', true], ['‐', '-', true], ['—', '-', true], ['’', "'", true], ['E', 'e', true], ['ö', 'oe', false],
  ],
  es: [
    ['S', 's', true], ['Í', 'í', true], ['í', 'i', false], ['ñ', 'n', false], ['Ñ', 'ñ', true], ['ü', 'u', false], ['Ü', 'ü', true],
    ['Á', 'á', true], ['á', 'a', false], ['–', '-', true], ['ü', 'u', false],
  ],
  fr: [
    ['É', 'é', true], ['é', 'e', false], ['ç', 'c', false], ['œ', 'oe', false], ['Œ', 'œ', true], ['‘', "'", true], ['’', "'", true],
    ['ʼ', "'", true], ['′', "'", true], ['—', '-', true], ['–', '-', true], ['−', '-', true], [' ', '  ', true], ['\u00A0', ' ', true],
  ],
  ja: [
    ['が', 'か\u3099', true], ['ア', 'あ', false], ['ｱ', 'ア', false], ['A', 'a', false], ['「', '「', true], ['「', '『', false],
    [' ', '　', true], ['–', '-', true], ['ｶﾞ', 'ガ', false],
  ],
  ko: [
    ['한', '한'.normalize('NFD'), true], ['한', 'ㅎㅏㄴ', false], ['가', 'ﾡ', false], ['A', 'a', false], ['ㄱ', 'ᄀ', false], [' ', '   ', true], ['\u3000', ' ', true],
    ['\u00A0', ' ', true], ['—', '-', true], ['한', '한', true],
  ],
};

const MATCH_PAIRS = {
  en: [
    ['Monday', 'monday', true], ['MONDAY', 'Monday', true], ["don't", 'don’t', true], ['well‐known', 'well-known', true],
    ['with  spaces', 'with spaces', true], [' with spaces ', 'with spaces', true], ['café', 'cafe', false],
    ['withspaces', 'with spaces', false], ['Monday', 'Monday', true], ['', '', false], ['Mondayx', 'Monday', false],
    ['hello, world', 'hello world', false],
  ],
  de: [
    ['Haus', 'haus', true], ['HAUS', 'Haus', true], ['über', 'uber', false], ['Straße', 'Strasse', false],
    ['STRAẞE', 'Straße', true], ['E‑Mail', 'E-Mail', true], ['Guten\tMorgen', 'Guten Morgen', true],
    ['GutenMorgen', 'Guten Morgen', false], ['', '', false], ['Straße', 'Straße', true], ['  Haus  ', 'Haus', true],
  ],
  es: [
    ['sí', 'SÍ', true], ['sí', 'si', false], ['niño', 'NINO', false], ['NIÑO', 'niño', true], ['pingüino', 'PINGÜINO', true],
    ['Buenos  Días', 'buenos días', true], ['hola', '¡hola!', false], ['', '', false], ['SÍ', 'sí', true], ['niño', 'nino', false],
  ],
  fr: [
    ["l'école", 'l’école', true], ['peut—être', 'peut-être', true], ['élève', 'ELEVE', false], ['Élève', 'élève', true],
    ['eleve', 'élève', false], ['s’il  vous plaît', "s'il vous plaît", true], ["l'école", 'lecole', false],
    ['', '', false], ['', '   ', false], ['garçon', 'garcon', false],
  ],
  ja: [
    ['がっこう', 'か\u3099っこう', true], ['テスト', 'ﾃｽﾄ', false], ['ABC', 'abc', false], ['こんにちは　世界', 'こんにちは 世界', true],
    ['「はい」', 'はい', false], ['こんにちは', 'こんにちは', true], ['', '', false], [' こんにちは ', 'こんにちは', true],
  ],
  ko: [
    ['한국어', '한국어'.normalize('NFD'), true], ['한국어', 'ㅎㅏㄴㄱㅜㄱㅇㅓ', false], ['감사   합니다', '감사 합니다', true], ['ABC', 'abc', false], ['한국어', '한국 어', false],
    ['안녕하세요', '안녕하세요', true], ['', '', false], ['  감사 합니다 ', '감사 합니다', true], ['가', 'ﾡ', false],
  ],
};

const COMPOSING = {
  en: { raw: '  mon', target: 'Monday', answer: 'Monday', typed: '  mon', unitsLength: 6, typedUnitsLength: 5 },
  de: { raw: '  Häu', target: 'Haus', answer: 'Haus', typed: '  Häu', unitsLength: 4, typedUnitsLength: 5 },
  es: { raw: '  s', target: 'SÍ', answer: 'SÍ', typed: '  s', unitsLength: 2, typedUnitsLength: 3 },
  fr: { raw: '  l’éc', target: "l'école", answer: "l'école", typed: "  l'éc", unitsLength: 7, typedUnitsLength: 6 },
  ja: { raw: ' こん', target: 'こんにちは', answer: 'こんにちは', typed: ' こん', unitsLength: 5, typedUnitsLength: 3 },
  ko: { raw: ' 안녕', target: '안녕하세요', answer: '안녕하세요', typed: ' 안녕', unitsLength: 5, typedUnitsLength: 3 },
};

const NORMALIZE = {
  en: [
    ['  A  ', undefined, 'A'], ['  A  ', { trim: false }, '  A  '], ['A  B', undefined, 'A  B'], ['café', undefined, 'café'],
  ],
  de: [
    [' a\u00A0b ', undefined, 'a b'], ['  A  ', { trim: false }, '  A  '], ['Über', undefined, 'Über'],
  ],
  es: [
    ['  SÍ  ', undefined, 'sí'], ['  SÍ  ', { trim: false }, '  sí  '], ['Niño', undefined, 'niño'],
  ],
  fr: [
    ['  l’école  ', undefined, "l'école"], ['  l’école  ', { trim: false }, "  l'école  "], ['Élève', undefined, 'Élève'],
  ],
  ja: [
    [' がっこう ', undefined, 'がっこう'], [' がっこう ', { trim: false }, ' がっこう '], ['か\u3099っこう', undefined, 'がっこう'],
  ],
  ko: [
    [' 한국어 ', undefined, '한국어'], [' 한국어 ', { trim: false }, ' 한국어 '], ['한국어'.normalize('NFD'), undefined, '한국어'],
  ],
};

const FOLD = {
  en: [['  A  ', 'a'], ['  New   York ', 'new york'], ["Don’t", "don't"], ['well—known', 'well-known'], ['CAFÉ', 'café'], ['', '']],
  de: [['  STRASSE ', 'strasse'], ['STRAẞE', 'straße'], ['Über', 'über'], ['Guten\u00A0Morgen', 'guten morgen'], ['E‑Mail', 'e-mail'], ['ß', 'ß']],
  es: [['  SÍ ', 'sí'], ['Buenos  Días', 'buenos días'], ['Niño', 'niño'], ['¡HOLA!', '¡hola!']],
  fr: [[" S’IL  VOUS PLAÎT ", "s'il vous plaît"], ['Élève', 'élève'], ['peut—être', 'peut-être'], ['NOËL', 'noël'], ['  L’ÉCOLE  ', "l'école"]],
  ja: [['か\u3099っこう', 'がっこう'], [' こんにちは　世界 ', 'こんにちは 世界'], ['テスト', 'テスト'], ['ABC', 'ABC']],
  ko: [['한국어'.normalize('NFD'), '한국어'], ['ㅎㅏㄴㄱㅜㄱㅇㅓ', 'ㅎㅏㄴㄱㅜㄱㅇㅓ'], ['  감사   합니다 ', '감사 합니다'], ['한국어', '한국어'], ['ABC', 'ABC']],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function thirdOf(c) {
  if (c.third !== undefined) return c.third;
  if (c.variants !== undefined) return c.variants;
  return undefined;
}
function asArray(x) { return Array.from(x); }
function labelOf(lang, c) {
  return `${lang} analyze(${JSON.stringify(c.raw)}, ${JSON.stringify(c.target)}${c.variants ? ', ' + JSON.stringify(c.variants) : ''})`;
}

function expectComplete(judge, lang, c) {
  const third = thirdOf(c);
  const a = judge.analyze(c.raw, c.target, third);
  const label = labelOf(lang, c);
  assert.equal(a.complete, true, `${label}: must complete`);
  assert.equal(judge.matches(c.raw, c.target, third), true, `${label}: matches() must agree with complete`);
  assert.equal(a.error, false, `${label}: complete answer must not be an error`);
  assert.equal(a.tooLong, false, `${label}: complete answer must not be tooLong`);
  assert.deepEqual(asArray(a.errorIndexes), [], `${label}: complete answer has no wrong slots`);
  assert.equal(a.composing, false, `${label}: composing`);
  assert.equal(a.units.length, a.typedUnits.length, `${label}: complete answer must align units 1:1`);
  for (let i = 0; i < a.units.length; i++) {
    assert.equal(judge.equal(a.typedUnits[i], a.units[i]), true, `${label}: slot ${i} (${JSON.stringify(a.typedUnits[i])} vs ${JSON.stringify(a.units[i])}) must be equal`);
  }
  assert.deepEqual(asArray(judge.units(a.typed)), asArray(a.typedUnits), `${label}: units(analysis.typed) must equal typedUnits`);
  if (c.typed !== undefined) assert.equal(a.typed, c.typed, `${label}: typed`);
  if (c.accepted !== undefined) assert.equal(a.accepted, c.accepted, `${label}: accepted`);
  if (c.targetText !== undefined) assert.equal(a.target, c.targetText, `${label}: target display form`);
  if (c.units !== undefined) assert.deepEqual(asArray(a.units), c.units, `${label}: units`);
  if (c.typedUnits !== undefined) assert.deepEqual(asArray(a.typedUnits), c.typedUnits, `${label}: typedUnits`);
  results.passed++;
  return a;
}

function expectIncomplete(judge, lang, c) {
  const third = thirdOf(c);
  const a = judge.analyze(c.raw, c.target, third);
  const label = labelOf(lang, c);
  assert.equal(a.complete, false, `${label}: must not complete`);
  assert.equal(judge.matches(c.raw, c.target, third), false, `${label}: matches() must agree with complete`);
  assert.equal(a.composing, false, `${label}: composing`);
  assert.equal(a.accepted, null, `${label}: accepted must be null`);
  assert.equal(a.error, a.errorIndexes.length > 0 || a.tooLong, `${label}: error must equal (wrong slots || tooLong)`);
  assert.deepEqual(asArray(judge.units(a.typed)), asArray(a.typedUnits), `${label}: units(analysis.typed) must equal typedUnits`);
  // No dead zone between slot marking and completion: an input of the same
  // length as the used candidate, with every aligned slot equal and not
  // tooLong, must complete (empty/whitespace-only input can never complete).
  if (a.typedUnits.length > 0 && a.units.length > 0 &&
      a.typedUnits.length === a.units.length && a.errorIndexes.length === 0 && !a.tooLong) {
    assert.equal(a.complete, true, `${label}: an aligned, error-free input must complete`);
  }
  assert.equal(a.error, c.error, `${label}: error`);
  if (c.tooLong !== undefined) assert.equal(a.tooLong, c.tooLong, `${label}: tooLong`);
  if (c.errorIndexes !== undefined) assert.deepEqual(asArray(a.errorIndexes), c.errorIndexes, `${label}: errorIndexes`);
  if (c.typed !== undefined) assert.equal(a.typed, c.typed, `${label}: typed`);
  if (c.targetText !== undefined) assert.equal(a.target, c.targetText, `${label}: target display form`);
  if (c.unitsLength !== undefined) assert.equal(a.units.length, c.unitsLength, `${label}: units length`);
  // Slot-level consistency: every aligned slot must be reported wrong exactly
  // when charEquals says the two graphemes differ.
  const n = Math.min(a.units.length, a.typedUnits.length);
  for (let i = 0; i < n; i++) {
    const eq = judge.equal(a.typedUnits[i], a.units[i]);
    assert.equal(eq, !asArray(a.errorIndexes).includes(i), `${label}: slot ${i} must be marked wrong iff !equal`);
  }
  results.passed++;
  return a;
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
(async () => {
  run('web/framework/languages/en.js');
  for (const lang of ['de', 'es', 'fr', 'ja', 'ko']) {
    run(`web/framework/languages/${lang}-content.js`);
    if (lang === 'fr') run('web/framework/languages/fr-r4-content.js');
    run(`web/framework/languages/${lang}.js`);
  }
  // Adapter readiness resolves compressed content asynchronously.
  await Promise.all([ctx.DSEsReady, ctx.DSFrReady, ctx.DSJaReady, ctx.DSKoReady]);

  const LANGS = ['en', 'de', 'es', 'fr', 'ja', 'ko'];
  const judges = {};
  for (const code of LANGS) {
    const adapter = adapters[code];
    assert.ok(adapter, `${code}: adapter must be registered`);
    assert.ok(adapter.input, `${code}: adapter.input must exist`);
    assert.equal(typeof adapter.input.fold, 'function', `${code}: adapter.input.fold must be exposed`);
    assert.equal(typeof adapter.input.charEquals, 'function', `${code}: adapter.input.charEquals must be exposed`);
    assert.equal(typeof adapter.input.matches, 'function', `${code}: adapter.input.matches must be exposed`);
    judges[code] = FW.runtime.createInputJudge(adapter);
    for (const field of ['normalize', 'fold', 'units', 'targetUnits', 'equal', 'matches', 'analyze']) {
      assert.equal(typeof judges[code][field], 'function', `${code}: judge.${field} must be a function`);
    }
  }

  // 1) Complete answers (whole-answer equality, normalization, variants, accepted).
  for (const code of LANGS) {
    for (const c of COMPLETE[code]) expectComplete(judges[code], code, c);
  }
  // 2) Incomplete answers (progressive typing, wrong slots, tooLong, punctuation, variants).
  for (const code of LANGS) {
    for (const c of INCOMPLETE[code]) expectIncomplete(judges[code], code, c);
  }
  // 3) Overlong input is always an error, never complete, never matches.
  for (const code of LANGS) {
    const c = OVERLONG[code];
    const a = expectIncomplete(judges[code], code, { raw: c.raw, target: c.target, error: true, tooLong: true, errorIndexes: [] });
    assert.equal(a.target, judges[code].normalize(c.target), `${code}: overlong target display form`);
  }

  // 4) Single-grapheme charEquals agrees with runtime judge.equal and adapter.input.charEquals.
  for (const code of LANGS) {
    const judge = judges[code];
    const adapter = adapters[code];
    for (const [a, b, expected] of CHAR_PAIRS[code]) {
      const label = `${code} charEquals(${JSON.stringify(a)}, ${JSON.stringify(b)})`;
      assert.equal(judge.equal(a, b), expected, `${label} [judge.equal]`);
      assert.equal(adapter.input.charEquals(a, b), expected, `${label} [input.charEquals]`);
      assert.equal(judge.equal(b, a), expected, `${label} [judge.equal symmetric]`);
    }
  }

  // 5) Adapter-level matches() agrees with the judge for two-argument answers.
  for (const code of LANGS) {
    const judge = judges[code];
    const adapter = adapters[code];
    for (const [input, target, expected] of MATCH_PAIRS[code]) {
      const label = `${code} matches(${JSON.stringify(input)}, ${JSON.stringify(target)})`;
      assert.equal(judge.matches(input, target), expected, `${label} [judge.matches]`);
      assert.equal(adapter.input.matches(input, target), expected, `${label} [input.matches]`);
      assert.equal(judge.analyze(input, target).complete, expected, `${label} [analyze.complete]`);
    }
  }

  // 6) fold() is the exposed comparison form of each language.
  for (const code of LANGS) {
    for (const [input, expected] of FOLD[code]) {
      const label = `${code} fold(${JSON.stringify(input)})`;
      assert.equal(judges[code].fold(input), expected, `${label} [judge.fold]`);
      assert.equal(adapters[code].input.fold(input), expected, `${label} [input.fold]`);
    }
  }

  // 7) IME composition: never trimmed/folded, never an error, never complete;
  //    even the exact answer stays incomplete while composing.
  for (const code of LANGS) {
    const judge = judges[code];
    const c = COMPOSING[code];
    const a = judge.analyze(c.raw, c.target, { composing: true });
    const label = `${code} composing(${JSON.stringify(c.raw)}, ${JSON.stringify(c.target)})`;
    assert.equal(a.composing, true, `${label}: composing flag`);
    assert.equal(a.active, true, `${label}: active flag`);
    assert.equal(a.error, false, `${label}: no error while composing`);
    assert.equal(a.complete, false, `${label}: never complete while composing`);
    assert.deepEqual(asArray(a.errorIndexes), [], `${label}: no wrong slots while composing`);
    assert.equal(a.tooLong, false, `${label}: never tooLong while composing`);
    assert.equal(a.accepted, null, `${label}: accepted null while composing`);
    assert.equal(a.typed, c.typed, `${label}: preedit kept raw (not trimmed/folded)`);
    assert.equal(a.units.length, c.unitsLength, `${label}: units are the target graphemes`);
    assert.equal(a.typedUnits.length, c.typedUnitsLength, `${label}: typedUnits are raw preedit graphemes`);
    assert.equal(judge.matches(c.raw, c.target), false, `${label}: raw preedit is not the answer yet`);
    const exact = judge.analyze(c.answer, c.target, { composing: true });
    assert.equal(exact.complete, false, `${label}: exact answer still not complete while composing`);
    assert.equal(exact.error, false, `${label}: exact answer shows no error while composing`);
    assert.equal(judge.analyze(c.answer, c.target).complete, true, `${label}: the same answer completes when not composing`);
    results.passed++;
  }
  // Composing never completes early through a variant either.
  {
    const judge = judges.en;
    const a = judge.analyze('color', 'colour', { composing: true, variants: ['color'] });
    assert.equal(a.composing, true, 'en composing+variant: composing');
    assert.equal(a.complete, false, 'en composing+variant: not complete');
    assert.equal(a.error, false, 'en composing+variant: no error');
    assert.equal(a.units.length, 6, 'en composing+variant: units follow the primary target');
    assert.equal(a.target, 'colour', 'en composing+variant: target is the primary target');
    results.passed++;
  }

  // 8) Legacy surface stays intact: adapter normalize() semantics and judge.normalize().
  for (const code of LANGS) {
    const judge = judges[code];
    const adapter = adapters[code];
    for (const [input, opts, expected] of NORMALIZE[code]) {
      const label = `${code} normalize(${JSON.stringify(input)}${opts ? ', ' + JSON.stringify(opts) : ''})`;
      assert.equal(judge.normalize(input, opts), expected, `${label} [judge.normalize]`);
      assert.equal(adapter.input.normalize(input, opts), expected, `${label} [input.normalize]`);
    }
    assert.deepEqual(asArray(judge.targetUnits(COMPOSING[code].target)), asArray(judge.analyze('', COMPOSING[code].target).units), `${code}: targetUnits matches analysis units`);
    results.passed++;
  }

  // 9) Backward-compatible French adapter analyze() delegates to the shared judge
  //    (no separate legacy implementation that could drift).
  {
    const fr = adapters.fr;
    const frJudge = judges.fr;
    const cases = [
      ["l’école", "l'école", undefined],
      ['eleve', 'élève', ['eleve']],
      ['eleve', 'élève', { variants: ['eleve'] }],
      ["l'école", "l'école", { composing: true }],
      ['élèvex', 'élève', undefined],
      ['élève', 'élève', undefined],
      ['  ', 'élève', undefined],
    ];
    for (const [raw, target, third] of cases) {
      const native = JSON.parse(JSON.stringify(fr.input.analyze(raw, target, third)));
      const shared = JSON.parse(JSON.stringify(frJudge.analyze(raw, target, third)));
      assert.deepEqual(native, shared, `fr.input.analyze(${JSON.stringify(raw)}, ${JSON.stringify(target)}) must equal the runtime judge`);
      results.passed++;
    }
    assert.equal(fr.input.analyze('eleve', 'élève', ['eleve']).complete, true, 'fr.input.analyze accepts the optional variants API');
    assert.equal(fr.input.analyze('ELEVE', 'élève').complete, false, 'fr.input.analyze keeps accents significant');
  }

  // 10) API-shape contract for the shared judge.
  {
    const judge = judges.en;
    // Third argument array and { variants } are equivalent.
    assert.deepEqual(
      JSON.parse(JSON.stringify(judge.analyze('color', 'colour', ['color']))),
      JSON.parse(JSON.stringify(judge.analyze('color', 'colour', { variants: ['color'] }))),
      'variants array shorthand equals { variants }'
    );
    // Accepted always names the matched candidate's original string; target is its display form.
    assert.equal(judge.analyze('color', 'colour', ['color']).accepted, 'color');
    assert.equal(judge.analyze('color', 'colour', ['color']).target, 'color');
    assert.equal(judge.analyze('colour', 'colour', ['color']).accepted, 'colour');
    assert.equal(judge.analyze('COLOUR', 'colour', ['color']).accepted, 'colour');
    // Duplicate/blank variants collapse; the first spelling wins.
    assert.equal(judge.analyze('color', 'colour', ['', '  ', null, undefined, 'Color', 'color', 'COLOR']).accepted, 'Color');
    assert.equal(judge.analyze('color', 'colour', ['', '  ', null, undefined, 'Color', 'color', 'COLOR']).target, 'Color');
    // matches() accepts the same third argument forms and mirrors analyze().complete.
    assert.equal(judge.matches('color', 'colour', ['color']), true);
    assert.equal(judge.matches('color', 'colour', { variants: ['color'] }), true);
    assert.equal(judge.matches('color', 'colour', { variants: 'color' }), false);
    assert.equal(judge.matches('color', 'colour', null), false);
    assert.equal(judge.matches('', 'colour', ['color']), false);
    assert.equal(judge.matches('   ', 'colour', ['color']), false);
    // Empty candidates never complete.
    assert.equal(judge.analyze('colour', '', ['', '   ', null]).complete, false);
    assert.equal(judge.matches('colour', '', ['', '   ', null]), false);
    // options without variants behave like the legacy 2-argument call.
    for (const [raw, target] of [['Monday', 'Monday'], ['monday', 'Monday'], ['mon', 'Monday'], ['mondayx', 'Monday'], ["don’t", "don't"], ['with  spaces', 'with spaces']]) {
      assert.deepEqual(
        JSON.parse(JSON.stringify(judge.analyze(raw, target, { composing: false }))),
        JSON.parse(JSON.stringify(judge.analyze(raw, target))),
        `legacy two-argument analyze(${JSON.stringify(raw)}, ${JSON.stringify(target)}) stays unchanged`
      );
    }
    // Variants are judged with exactly the same fold rules (case / spacing / typography).
    assert.equal(judge.analyze('COLOR', 'colour', ['  Color  ']).complete, true);
    // Closest-candidate selection for partial input:
    // 'colr' -> 'color' has 1 wrong slot and is missing 1 grapheme; 'colour' is missing 2.
    let a = judge.analyze('colr', 'colour', ['color', 'colour']);
    assert.equal(a.target, 'color', 'closest candidate: fewest missing wins');
    assert.deepEqual(asArray(a.errorIndexes), [3], 'closest candidate: wrong slot index');
    // 'colourr' -> 'colour' has zero wrong slots + tooLong; 'color' already has a wrong slot.
    a = judge.analyze('colourr', 'colour', ['color']);
    assert.equal(a.target, 'colour', 'closest candidate: fewest wrong slots wins over length');
    assert.equal(a.tooLong, true, 'closest candidate: tooLong is measured against the chosen candidate');
    assert.deepEqual(asArray(a.errorIndexes), [], 'closest candidate: prefix is correct');
    // Ties keep declaration order (target first, then variants).
    a = judge.analyze('colo', 'color', ['colour']);
    assert.equal(a.target, 'color', 'tie keeps declaration order');
    // The chosen candidate drives units and slot alignment.
    a = judge.analyze('colr', 'colour', ['color']);
    assert.deepEqual(asArray(a.units), ['c', 'o', 'l', 'o', 'r'], 'units follow the chosen candidate');
    assert.deepEqual(asArray(judge.units(a.typed)), ['c', 'o', 'l', 'r'], 'typedUnits follow the typed text');
    results.passed++;
  }

  // 11) Variant API works for every language (alternative spellings stay opt-in).
  {
    const variantCases = [
      ['en', 'color', 'colour', ['color'], 'color'],
      ['de', 'Strasse', 'Straße', ['Strasse'], 'Strasse'],
      ['es', 'sólo', 'solo', ['sólo'], 'sólo'],
      ['fr', 'clé', 'cle', ['clé'], 'clé'],
      ['ja', 'コンニチハ', 'こんにちは', ['コンニチハ'], 'コンニチハ'],
      ['ko', '한글', '한국어', ['한글'], '한글'],
    ];
    for (const [code, raw, target, variants, accepted] of variantCases) {
      const judge = judges[code];
      const a = judge.analyze(raw, target, variants);
      assert.equal(a.complete, true, `${code}: registered variant must complete`);
      assert.equal(a.accepted, accepted, `${code}: accepted names the matched variant`);
      assert.equal(a.error, false, `${code}: variant match is not an error`);
      assert.equal(judge.matches(raw, target, variants), true, `${code}: matches() accepts variants`);
      assert.equal(judge.analyze(raw, target).complete, false, `${code}: without variants the alternative spelling is not accepted`);
      assert.equal(judge.matches(raw, target), false, `${code}: without variants matches() rejects the alternative spelling`);
      results.passed++;
    }
  }

  console.log(`test_word_judge_rules: ${results.passed} checks passed across ${LANGS.join(', ')}`);
})().catch(err => {
  console.error(err && err.stack || err);
  process.exit(1);
});
