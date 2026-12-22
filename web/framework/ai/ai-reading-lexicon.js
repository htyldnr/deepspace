/* Shared click-to-lookup lexicon for AI Studio reading (de/es/fr/ja/ko).
 * The dictionaries are the same licensed language packs used by the word
 * module; Japanese additionally uses the bundled offline JMdict supplement
 * for words outside the learner's current vocabulary book. No network calls. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DSAIReadingLexicon = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  var WORD_RE = /[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu;
  var JA_CHAR = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
  var JA_TOKEN = /^[\p{L}\p{M}\p{N}ー々]+$/u;
  var own = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };

  function nfc(s) { return String(s == null ? '' : s).normalize('NFC'); }
  function norm(idx, s) {
    var raw = nfc(s);
    var t = idx.adapter && idx.adapter.tokens;
    if (t && typeof t.normalize === 'function') {
      try { return String(t.normalize(raw) || raw).normalize('NFC').toLowerCase(); } catch (_) {}
    }
    return raw.toLowerCase();
  }
  function phraseKey(idx, s) {
    var t = idx.adapter && idx.adapter.tokens;
    if (t && typeof t.phraseKey === 'function') {
      try { return String(t.phraseKey(s) || ''); } catch (_) {}
    }
    return (nfc(s).match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ').toLowerCase();
  }
  function buildIndex(adapter, extras) {
    extras = extras || {};
    var idx = {
      code: String(extras.code || '').toLowerCase(), adapter: adapter,
      dict: Object.create(null), lower: Object.create(null), phrase: Object.create(null),
      keys: [], maxParts: 0, ja: extras.ja || null, jaCache: Object.create(null)
    };
    var content = adapter && adapter.content || {};
    (Array.isArray(content.allWords) ? content.allWords : []).forEach(function (rec) {
      if (!rec || !rec.w) return;
      var text = nfc(rec.w), item = { raw: rec, text: text };
      if (!own(idx.dict, text)) idx.dict[text] = item;
      var low = norm(idx, text);
      if (low && !own(idx.lower, low)) idx.lower[low] = item;
      var pk = phraseKey(idx, text);
      if ((rec.pos === 'phrase' || /\s/.test(text)) && pk && !own(idx.phrase, pk)) idx.phrase[pk] = item;
    });
    idx.keys = Object.keys(idx.dict).sort(function (a, b) { return b.length - a.length || (a < b ? -1 : 1); });
    Object.keys(idx.phrase).forEach(function (k) { idx.maxParts = Math.max(idx.maxParts, k.split(' ').length); });
    return idx;
  }
  function itemFor(idx, raw) {
    if (!raw) return null;
    var key = nfc(raw);
    return own(idx.dict, key) ? idx.dict[key] : (own(idx.lower, norm(idx, key)) ? idx.lower[norm(idx, key)] : null);
  }
  /* Korean words often carry particles or verb endings in the same block. */
  function koreanBaseItem(idx, raw) {
    var token = nfc(raw);
    function hit(key) { return key && key !== token ? itemFor(idx, key) : null; }
    function undoPast(stem) {
      if (/[었았였]$/.test(stem)) stem = stem.slice(0, -1);
      var nfd = stem.normalize('NFD');
      if (nfd.slice(-1) === '\u11BB') stem = nfd.slice(0, -1).normalize('NFC');
      return stem;
    }
    // Formal polite present of ㅂ-irregular verbs: 가다 → 갑니다, 오다 → 옵니다.
    if (token.length > 2 && token.slice(-2) === '니다') {
      var prefix = token.slice(0, -2), lastSyl = prefix.charCodeAt(prefix.length - 1) - 0xAC00;
      if (lastSyl >= 0 && lastSyl % 28 === 17) {
        var regular = hit(prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) - 17) + '다');
        if (regular) return regular;
      }
    }
    var tails = [
      ['습니다', '다'], ['합니다', '하다'], ['입니다', '이다'], ['으세요', '다'], ['세요', '다'],
      ['으려고', '다'], ['려고', '다'], ['으러', '다'], ['어요', '다'], ['아요', '다'], ['여요', '다'],
      ['으시', '다'], ['으니', '다'], ['으려면', '다'], ['어서', '다'], ['아서', '다'], ['해서', '하다'], ['어야', '다'],
      ['아야', '다'], ['으면', '다'], ['으면서', '다'], ['으려', '다'], ['어', '다'], ['아', '다'], ['여', '다'],
      ['거나', '다'], ['는데', '다'], ['지만', '다'], ['면서', '다'], ['도록', '다'], ['겠어요', '다'], ['겠다', '다'],
      ['는', '다'], ['은', '다'], ['을', '다'], ['던', '다'], ['면', '다'], ['고', '다'], ['지', '다'], ['게', '다']
    ];
    for (var ti = 0; ti < tails.length; ti++) {
      var suffix = tails[ti][0];
      if (token.length <= suffix.length || token.slice(-suffix.length) !== suffix) continue;
      var stem = token.slice(0, -suffix.length);
      if (/^[어아여]요$|^[었았였]/.test(suffix)) stem = undoPast(stem);
      if (stem && (stem.charCodeAt(stem.length - 1) - 0xAC00) % 28 !== 8) {
        var found = hit(stem + tails[ti][1]);
        if (found) return found;
      }
    }
    var particles = ['에서부터', '으로부터', '에게서', '한테서', '까지', '부터', '에게', '한테', '으로', '에서', '보다', '처럼', '마다', '이나', '라도', '이랑', '와', '과', '을', '를', '은', '는', '이', '가', '에', '의', '도', '만'];
    for (var pi = 0; pi < particles.length; pi++) {
      var p = particles[pi];
      if (token.length > p.length && token.slice(-p.length) === p) {
        var recPart = hit(token.slice(0, -p.length));
        if (recPart) return recPart;
      }
    }
    for (var n = token.length; n >= 2; n--) {
      var rec = hit(token.slice(0, n));
      if (rec) return rec;
    }
    return null;
  }
  function latinItem(idx, raw) {
    var hit = itemFor(idx, raw);
    if (hit) return hit;
    if (idx.code === 'ko') return koreanBaseItem(idx, raw);
    // French elision: l'eau, d'accord, qu'il … — show the content word.
    var m = nfc(raw).match(/^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu)['’](.+)$/i);
    return m ? itemFor(idx, m[1]) : null;
  }
  function jaItem(idx, raw) {
    if (!idx.ja || !idx.ja.engine) {
      var d = itemFor(idx, raw);
      return d;
    }
    var found = idx.ja.engine.lookup(idx.ja.data, raw, { local: idx.dict });
    // Courtesy suffixes are not part of the dictionary headword.
    var polite = raw.match(/^(.+?)(?:さん|ちゃん|くん|さま|様)$/);
    if (!found && polite) found = idx.ja.engine.lookup(idx.ja.data, polite[1], { local: idx.dict });
    if (!found) return itemFor(idx, raw);
    if (found.source === 'local' || found.source === 'exact' || found.source === 'deinflect') {
      if (own(idx.dict, found.key)) return idx.dict[found.key];
    }
    return { dict: found, raw: null, text: raw };
  }
  function jaScan(idx, sub) {
    if (own(idx.jaCache, sub)) return idx.jaCache[sub];
    var hit = own(idx.dict, sub);
    if (!hit && idx.ja && idx.ja.engine) {
      var found = idx.ja.engine.lookup(idx.ja.data, sub, { local: idx.dict });
      if (found && found.source !== 'grammar') hit = true;
    }
    idx.jaCache[sub] = !!hit;
    return !!hit;
  }
  function tokenizeJapanese(idx, src) {
    var out = [], plain = '', i = 0;
    function flush() { if (plain) { out.push({ plain: true, text: plain, start: i - plain.length, end: i }); plain = ''; } }
    while (i < src.length) {
      var ch = src[i];
      if (!JA_TOKEN.test(ch)) { plain += ch; i += 1; continue; }
      var chosen = '';
      for (var j = Math.min(src.length, i + 18); j > i; j--) {
        var sub = src.slice(i, j);
        if (!JA_TOKEN.test(sub)) continue;
        if (jaScan(idx, sub)) { chosen = sub; break; }
      }
      // 「パン屋さん」「店員さん」: a suffix match must not cut さん in half.
      if (chosen && /さ$/.test(chosen) && src.charAt(i + chosen.length) === 'ん') chosen += 'ん';
      flush();
      if (chosen) {
        out.push({ plain: false, text: chosen, raw: chosen, start: i, end: i + chosen.length });
        i += chosen.length;
      } else {
        out.push({ plain: false, text: ch, raw: ch, start: i, end: i + 1 });
        i += 1;
      }
    }
    flush();
    return out;
  }
  function tokenizeWords(idx, src) {
    var basic = [], m, last = 0;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(src))) {
      if (m.index > last) basic.push({ plain: true, text: src.slice(last, m.index), start: last, end: m.index });
      basic.push({ plain: false, text: m[0], raw: m[0], start: m.index, end: m.index + m[0].length });
      last = m.index + m[0].length;
    }
    if (last < src.length) basic.push({ plain: true, text: src.slice(last), start: last, end: src.length });
    if (!idx.maxParts) return basic;
    var out = [], words = [];
    basic.forEach(function (t, bi) { if (!t.plain) { t.bi = bi; words.push(t); } });
    var outIndex = 0;
    for (var wi = 0; wi < words.length;) {
      var first = words[wi], hit = null, hitEnd = wi;
      for (var end = wi; end < words.length && end - wi + 1 <= idx.maxParts; end++) {
        if (end > wi) {
          var gap = src.slice(words[end - 1].end, words[end].start);
          if (!/^\s+$/.test(gap)) break;
        }
        var combined = src.slice(first.start, words[end].end);
        var item = idx.phrase[phraseKey(idx, combined)];
        if (item) { hit = combined; hitEnd = end; }
      }
      if (hit) {
        while (outIndex < first.bi) out.push(basic[outIndex++]);
        out.push({ plain: false, text: hit, raw: hit, start: first.start, end: words[hitEnd].end });
        outIndex = words[hitEnd].bi + 1;
        wi = hitEnd + 1;
      } else {
        wi += 1;
      }
    }
    while (outIndex < basic.length) out.push(basic[outIndex++]);
    return out;
  }
  function tokenize(idx, text) {
    if (!idx) return [];
    var src = String(text == null ? '' : text);
    return idx.code === 'ja' || JA_CHAR.test(src) ? tokenizeJapanese(idx, src) : tokenizeWords(idx, src);
  }
  function cleanList(v) {
    return (Array.isArray(v) ? v : []).map(function (x) {
      if (Array.isArray(x)) return x.map(function (s) { return String(s == null ? '' : s); });
      return String(x == null ? '' : x);
    }).filter(function (x) { return Array.isArray(x) ? x.some(Boolean) : !!x; });
  }
  /* Convert an offline dictionary result to the shape rendered by AI Studio. */
  function card(idx, raw) {
    raw = nfc(raw).trim();
    var item = idx.code === 'ja' ? jaItem(idx, raw) : latinItem(idx, raw);
    if (!item) return { word: raw, clicked: raw, means: [], ex: [], ph: [], syn: [], forms: {}, reading: '', note: '' };
    if (item.dict) {
      var f = item.dict;
      if (f.source === 'grammar') {
        var g = f.grammar || {};
        return { word: raw, clicked: raw, reading: '', means: [[g.kind || '用法提示', g.text || '']], ex: [], ph: [], syn: [], forms: {}, note: '语法提示由离线词形规则生成，不是词典释义。' };
      }
      var m = [], zh = String(f.zh || ''), en = String(f.en || '');
      if (zh) m.push([String(f.pos || '释义'), zh]);
      if (en) m.push([zh ? '英（JMdict）' : String(f.pos || '释义'), en]);
      var canonical = String(f.word || f.key || raw);
      return { word: canonical, clicked: raw, from: norm(idx, raw) !== norm(idx, canonical) ? raw : '', reading: String(f.reading || ''), means: m, ex: [], ph: [], syn: [], forms: {}, note: '释义来自离线 JMdict 自动查询，未逐条人工核验。' };
    }
    var rec = item.raw || {}, extra = rec.extra || {};
    var means = Array.isArray(extra.means) && extra.means.length ? extra.means : [[rec.pos || '', rec.m || '']];
    var reading = rec.uk || rec.us || '';
    if (extra.kana && extra.kana !== reading) reading = reading ? reading + ' · ' + extra.kana : extra.kana;
    var forms = extra.forms && typeof extra.forms === 'object' && !Array.isArray(extra.forms) ? extra.forms : {};
    return {
      word: rec.w || raw, clicked: raw, from: norm(idx, raw) !== norm(idx, rec.w || raw) ? raw : '',
      reading: String(reading || ''), means: means, ex: cleanList(extra.ex), ph: cleanList(extra.ph), syn: cleanList(extra.syn),
      forms: forms, formsSource: String(extra.formsProvenance || extra.formsKind || ''),
      note: extra.formsNote && !Object.keys(forms).length ? String(extra.formsNote) : '释义来自本地开放词库自动查询，未逐条人工核验。'
    };
  }
  return { buildIndex: buildIndex, tokenize: tokenize, card: card, phraseKey: phraseKey };
});
