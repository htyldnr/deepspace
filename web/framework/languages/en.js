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

  var POS_LABELS = { noun: 'n.', verb: 'v.', adj: 'adj.', adv: 'adv.', num: 'num.', art: 'art.', prep: 'prep.', conj: 'conj.', pron: 'pron.', interj: 'interj.', aux: 'aux.', phrase: 'phr.', abbr: 'abbr.' };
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
  // 常见不规则动词的词组变形。只用于“词组内同一动词的变形”着色，
  // 不会把单个词标成词组，也不改变任何答题判定。
  var IRREGULAR_VERB_FORMS = {
    be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
    become: ['becomes', 'became', 'become', 'becoming'],
    begin: ['begins', 'began', 'begun', 'beginning'],
    break: ['breaks', 'broke', 'broken', 'breaking'],
    bring: ['brings', 'brought', 'bringing'],
    build: ['builds', 'built', 'building'],
    buy: ['buys', 'bought', 'buying'],
    catch: ['catches', 'caught', 'catching'],
    choose: ['chooses', 'chose', 'chosen', 'choosing'],
    come: ['comes', 'came', 'coming'],
    cut: ['cuts', 'cutting'],
    do: ['does', 'did', 'done', 'doing'],
    drink: ['drinks', 'drank', 'drunk', 'drinking'],
    drive: ['drives', 'drove', 'driven', 'driving'],
    eat: ['eats', 'ate', 'eaten', 'eating'],
    fall: ['falls', 'fell', 'fallen', 'falling'],
    feel: ['feels', 'felt', 'feeling'],
    find: ['finds', 'found', 'finding'],
    fly: ['flies', 'flew', 'flown', 'flying'],
    forget: ['forgets', 'forgot', 'forgotten', 'forgetting'],
    get: ['gets', 'got', 'gotten', 'getting'],
    give: ['gives', 'gave', 'given', 'giving'],
    go: ['goes', 'went', 'gone', 'going'],
    grow: ['grows', 'grew', 'grown', 'growing'],
    have: ['has', 'had', 'having'],
    hear: ['hears', 'heard', 'hearing'],
    hold: ['holds', 'held', 'holding'],
    keep: ['keeps', 'kept', 'keeping'],
    know: ['knows', 'knew', 'known', 'knowing'],
    lead: ['leads', 'led', 'leading'],
    leave: ['leaves', 'left', 'leaving'],
    let: ['lets', 'letting'],
    lie: ['lies', 'lay', 'lain', 'lying'],
    lose: ['loses', 'lost', 'losing'],
    make: ['makes', 'made', 'making'],
    mean: ['means', 'meant', 'meaning'],
    meet: ['meets', 'met', 'meeting'],
    pay: ['pays', 'paid', 'paying'],
    put: ['puts', 'putting'],
    read: ['reads', 'reading'],
    ride: ['rides', 'rode', 'ridden', 'riding'],
    ring: ['rings', 'rang', 'rung', 'ringing'],
    rise: ['rises', 'rose', 'risen', 'rising'],
    run: ['runs', 'ran', 'running'],
    say: ['says', 'said', 'saying'],
    see: ['sees', 'saw', 'seen', 'seeing'],
    sell: ['sells', 'sold', 'selling'],
    send: ['sends', 'sent', 'sending'],
    set: ['sets', 'setting'],
    show: ['shows', 'showed', 'shown', 'showing'],
    sit: ['sits', 'sat', 'sitting'],
    sleep: ['sleeps', 'slept', 'sleeping'],
    speak: ['speaks', 'spoke', 'spoken', 'speaking'],
    spend: ['spends', 'spent', 'spending'],
    stand: ['stands', 'stood', 'standing'],
    swim: ['swims', 'swam', 'swum', 'swimming'],
    take: ['takes', 'took', 'taken', 'taking'],
    teach: ['teaches', 'taught', 'teaching'],
    tell: ['tells', 'told', 'telling'],
    think: ['thinks', 'thought', 'thinking'],
    throw: ['throws', 'threw', 'thrown', 'throwing'],
    understand: ['understands', 'understood', 'understanding'],
    wake: ['wakes', 'woke', 'woken', 'waking'],
    wear: ['wears', 'wore', 'worn', 'wearing'],
    win: ['wins', 'won', 'winning'],
    write: ['writes', 'wrote', 'written', 'writing']
  };
  function phraseForms(headword, extraForms) {
    var words = String(headword || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return [];
    var set = new Set([words.join(' ')]);
    var first = words[0], rest = words.slice(1).join(' ');
    var irregular = Object.prototype.hasOwnProperty.call(IRREGULAR_VERB_FORMS, first) ? IRREGULAR_VERB_FORMS[first] : null;
    var forms = irregular || [first].concat(generatedForms(first));
    forms.forEach(function (verb) { if (verb) set.add(verb + ' ' + rest); });
    if (Array.isArray(extraForms)) {
      extraForms.forEach(function (value) {
        var phrase = String(value || '').toLowerCase().trim().replace(/\s+/g, ' ');
        if (phrase.indexOf(' ') > 0) set.add(phrase);
      });
    }
    return Array.from(set);
  }
  function normalizeAnswer(input, opts) {
    var s = String(input == null ? '' : input).normalize('NFC');
    return (opts && opts.trim === false) ? s : s.trim();
  }
  // Shared comparison rules for English answers (also documented in runtime.js
  // and tests/test_word_judge_rules.js):
  //   * typographic apostrophes and common hyphens are unified with ASCII ' and -;
  //   * case is ignored; accents are NOT stripped (café ≠ cafe);
  //   * whitespace runs collapse to one ASCII space and are trimmed, so spacing
  //     around/between words never decides correctness; punctuation still does.
  var APOSTROPHES_RE = /[\u2018\u2019\u02BC\u2032]/g;
  var HYPHENS_RE = /[\u2010\u2011\u2012\u2013\u2014\u2212]/g;
  function canonTypography(s) {
    return s.replace(APOSTROPHES_RE, "'").replace(HYPHENS_RE, '-');
  }
  // Comparison form shared by input.matches, input.charEquals and runtime judging.
  function foldAnswer(input) {
    var s = String(input == null ? '' : input).normalize('NFC');
    return canonTypography(s).toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function answersMatch(input, target) {
    var x = foldAnswer(input), y = foldAnswer(target);
    return x !== '' && x === y;
  }
  function singleUnit(a) {
    var s = String(a == null ? '' : a);
    if (/^\s+$/.test(s)) return ' ';
    return canonTypography(s.normalize('NFC')).toLowerCase();
  }
  function charEquals(a, b) { return singleUnit(a) === singleUnit(b); }

  return {
    language: 'en',
    displayName: 'English',
    direction: 'ltr',
    // UI strings used by shared components; a new language pack supplies its own.
    labels: {
      title: '英语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
      spellPrompt: '中 → 英 · 逐字母拼写，错了就退格', spellActionHint: '直接打字，错了会提示并退格重来'
    },
    pos: { labels: POS_LABELS, colors: { noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)' }, order: ['noun', 'verb', 'adj', 'adv', 'num', 'art', 'prep', 'conj', 'pron', 'interj', 'aux', 'phrase', 'abbr'] },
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
    tokens: { variants: wordVariants, tokenize: tokenize, phraseForms: phraseForms, regex: WORD_RE },
    input: {
      // Shared UI must not attach a physical English-only key handler for this mode:
      // typing goes through a real input + the user's system IME.
      nativeTextInput: true,
      overlay: true,
      normalize: normalizeAnswer,
      fold: foldAnswer,
      matches: answersMatch,
      charEquals: charEquals,
      acceptsComposition: true
    },
    speech: { defaultTag: 'en-US', sentenceTag: 'en-US' }
  };
});
