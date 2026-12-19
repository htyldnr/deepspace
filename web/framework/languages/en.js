/*
 * English language pack.
 * Everything here is specific to English: phonetics, morphology, tokenization,
 * answer normalisation and speech locales. Shared state/rules live in core.
 */
(function (root, factory) {
  var adapter = factory();
  if (typeof module === 'object' && module.exports) module.exports = adapter;
  if (root && root.DSFramework) root.DSFramework.languages.register('en', adapter);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var POS_LABELS = { noun: 'n.', verb: 'v.', adj: 'adj.', adv: 'adv.', num: 'num.', art: 'art.', prep: 'prep.', conj: 'conj.', pron: 'pron.', interj: 'interj.', aux: 'aux.' };
  var FORM_LABELS = [
    ['past', '过去式'], ['pastParticiple', '过去分词'], ['presentParticiple', '现在分词'],
    ['thirdPerson', '第三人称单数'], ['plural', '复数'], ['comparative', '比较级'], ['superlative', '最高级']
  ];
  var WORD_RE = /[A-Za-z]+(?:['\u2019][A-Za-z]+)*(?:-[A-Za-z]+)*/g;

  function toUSPhonetic(p) {
    // Raw dictionary phonetics include the surrounding slashes: keep the
    // final-schwa rule effective for both "/ˈtiːtʃə/" and bare "ˈtiːtʃə".
    return String(p).replace(/ɒ/g, 'ɑː').replace(/əʊ/g, 'oʊ').replace(/ɜː/g, 'ɝː').replace(/ə(?=\/?$)/, 'ɚ');
  }

  function generatedForms(word) {
    var w = String(word || '').toLowerCase();
    if (!w || w.length < 3 || /[^a-z]/.test(w)) return [];
    var out = [];
    function add(x) { if (x && x !== w && !out.includes(x)) out.push(x); }
    if (w.endsWith('e')) { add(w + 's'); add(w + 'd'); add(w.slice(0, -1) + 'ing'); }
    else if (w.endsWith('y') && !/[aeiou]/.test(w[w.length - 2])) { add(w.slice(0, -1) + 'ies'); add(w.slice(0, -1) + 'ied'); add(w + 'ing'); }
    else { add(w + 's'); add(w + 'ed'); add(w + 'ing'); }
    return out;
  }
  function wordVariants(headword, forms) {
    var base = String(headword || '').toLowerCase();
    var set = new Set();
    if (base) set.add(base);
    generatedForms(base).forEach(function (x) { set.add(x); });
    if (Array.isArray(forms)) forms.forEach(function (x) { if (x) set.add(String(x).toLowerCase()); });
    return set;
  }
  function tokenize(text, headword, extraForms) {
    var src = String(text == null ? '' : text);
    var hw = String(headword || '').toLowerCase();
    var variants = wordVariants(hw, extraForms);
    var out = [], last = 0, m;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(src))) {
      if (m.index > last) out.push({ text: src.slice(last, m.index), word: false, matched: false });
      var tok = m[0];
      out.push({ text: tok, word: true, matched: !!(hw && variants.has(tok.toLowerCase())) });
      last = WORD_RE.lastIndex;
    }
    if (last < src.length) out.push({ text: src.slice(last), word: false, matched: false });
    return out;
  }
  function normalizeAnswer(input, opts) {
    var s = String(input == null ? '' : input).normalize('NFC');
    return (opts && opts.trim === false) ? s : s.trim();
  }
  function answersMatch(input, target) {
    return normalizeAnswer(input).toLowerCase() === normalizeAnswer(target).toLowerCase();
  }

  return {
    language: 'en',
    displayName: 'English',
    direction: 'ltr',
    // UI strings used by shared components; a new language pack supplies its own.
    labels: {
      title: '英语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
      spellPrompt: '中 → 英 · 逐字母拼写，错了就退格', spellActionHint: '直接打字，错了会提示并退格重来'
    },
    pos: { labels: POS_LABELS, colors: { noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)' }, order: ['noun', 'verb', 'adj', 'adv', 'num', 'art', 'prep', 'conj', 'pron', 'interj', 'aux'] },
    levels: { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 },
    phonetics: {
      modes: ['both', 'en', 'us'],
      variants: [
        { key: 'uk', tag: 'en-GB', short: '英', speechLabel: '英式' },
        { key: 'us', tag: 'en-US', short: '美', speechLabel: '美式' }
      ],
      toUS: toUSPhonetic
    },
    forms: { labels: FORM_LABELS, generated: generatedForms },
    tokens: { variants: wordVariants, tokenize: tokenize, regex: WORD_RE },
    input: {
      // Shared UI must not attach a physical English-only key handler for this mode:
      // typing goes through a real input + the user's system IME.
      nativeTextInput: true,
      overlay: true,
      normalize: normalizeAnswer,
      matches: answersMatch,
      charEquals: function (a, b) { return String(a || '').toLowerCase() === String(b || '').toLowerCase(); },
      acceptsComposition: true
    },
    speech: { defaultTag: 'en-US', sentenceTag: 'en-US' }
  };
});
