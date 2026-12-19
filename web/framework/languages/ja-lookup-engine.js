/* Japanese reader lookup: exact open-dictionary entries plus rule-based de-inflection.
 * This file contains no dictionary data and no external runtime dependencies.
 * De-inflection is rule-derived, not hand-verified per word; grammar hints are
 * short usage notes authored for this UI, not dictionary definitions. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DSJaLookupEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VERSION = 1;
  var MAX_DEPTH = 5;
  var HIRA = /^[\u3040-\u309f]+$/;
  var ROW_A2U = { 'わ': 'う', 'か': 'く', 'が': 'ぐ', 'さ': 'す', 'た': 'つ', 'な': 'ぬ', 'ば': 'ぶ', 'ま': 'む', 'ら': 'る' };
  var ROW_I2U = { 'い': 'う', 'き': 'く', 'ぎ': 'ぐ', 'し': 'す', 'ち': 'つ', 'に': 'ぬ', 'び': 'ぶ', 'み': 'む', 'り': 'る' };
  var ROW_E2U = { 'え': 'う', 'け': 'く', 'げ': 'ぐ', 'せ': 'す', 'て': 'つ', 'ね': 'ぬ', 'へ': 'ふ', 'べ': 'ぶ', 'め': 'む', 'れ': 'る' };
  var ROW_O2U = { 'お': 'う', 'こ': 'く', 'ご': 'ぐ', 'そ': 'す', 'ぞ': 'ず', 'と': 'つ', 'ど': 'づ', 'の': 'ぬ', 'ほ': 'ふ', 'ぼ': 'ぶ', 'ぽ': 'ぷ', 'も': 'む', 'よ': 'ゆ', 'ろ': 'る', 'を': 'お' };
  var INFLECTED_HIRA = /(て|で|た|だ|ない|なかった|なくて|ないで|ます|ました|ません|ませんでした|ましょう|まして|たい|たかった|たくない|ながら|ば|れば|かった|くて|くない|たり|だり|れる|られる|せる|させる)$/;
  var ADJ_LIKE_POS = /(形容词|副词|连体词|感叹词|感动|接续词|助词|助动词|代词|数词|量词|惯用语)/;

  /* Common function words whose kana spelling is also a rare or different
     lexical word (して=仕手, したい=死体, に=二, たい=鯛…). Show a usage note
     instead of confidently presenting the wrong homograph. */
  var GRAMMAR = {
    'は': ['助词', '提示主题（读作 wa）'],
    'が': ['助词', '提示主语；也可表示转折'],
    'を': ['助词', '提示动作的对象（读作 o）'],
    'に': ['助词', '提示时间、地点、方向或对象；不是数词「二」'],
    'で': ['助词', '提示场所、手段或原因；也可作判断助动词的连用形'],
    'と': ['助词', '表示并列、引用或共同动作'],
    'も': ['助词', '表示“也”或强调'],
    'の': ['助词', '表示所属、修饰或名词化'],
    'へ': ['助词', '提示方向（读作 e）'],
    'や': ['助词', '列举名词（等等）'],
    'か': ['助词', '表示疑问或选择'],
    'ね': ['助词', '表示确认、感叹或缓和语气'],
    'よ': ['助词', '表示提醒、告知或感叹'],
    'な': ['助词', '可表示感叹、禁止或连接形容动词'],
    'わ': ['助词', '句末语气助词'],
    'ぞ': ['助词', '句末强调助词'],
    'ぜ': ['助词', '句末语气助词'],
    'さ': ['助词', '句末语气助词或强调'],
    'から': ['助词', '表示起点、来源或原因'],
    'まで': ['助词', '表示终点或范围'],
    'より': ['助词', '表示比较或起点'],
    'だけ': ['助词', '表示限定或程度'],
    'しか': ['助词', '表示限定，后面通常接否定'],
    'ばかり': ['助词', '表示“只、光、大约”等'],
    'など': ['助词', '表示“等等、之类”'],
    'こそ': ['助词', '表示强调'],
    'さえ': ['助词', '表示“连……也”等强调'],
    'でも': ['助词', '表示“即使、也”或举例；也可作系动词'],
    'ても': ['助词', '表示“即使……也”'],
    'ながら': ['助词', '表示“一边……一边……”或转折'],
    'かな': ['助词', '表示疑问、愿望或感叹'],
    'よね': ['助词', '表示确认或征求同意'],
    'ずつ': ['助词', '表示等量分配或反复'],
    'た': ['助动词', '表示过去或完了（接用言连用形）'],
    'だ': ['助动词', '表示判断或断定'],
    'です': ['助动词', '礼貌体判断助动词'],
    'だった': ['助动词', '判断助动词「だ」的过去式'],
    'でした': ['助动词', '礼貌体判断助动词「です」的过去式'],
    'ます': ['助动词', '动词礼貌体；接在动词连用形后'],
    'ました': ['助动词', '动词礼貌体过去式'],
    'ません': ['助动词', '动词礼貌体否定'],
    'ませんでした': ['助动词', '动词礼貌体否定过去式'],
    'ましょう': ['助动词', '动词礼貌体劝诱或意志'],
    'まして': ['助动词', '动词礼貌体连用形'],
    'たい': ['助动词', '表示愿望，接在动词连用形后；不是名词「鯛」'],
    'たくない': ['助动词', '愿望表达「たい」的否定'],
    'たかった': ['助动词', '愿望表达「たい」的过去式'],
    'ない': ['助动词／形容词', '可表示否定；作为形容词时写作「無い」'],
    'なかった': ['助动词／形容词', '「ない」的过去式'],
    'なかったら': ['助动词／形容词', '「ない」的假定形式'],
    'なかったり': ['助动词／形容词', '「ない」的并列形式']
  };

  /* Kana-only forms of the irregular verb 来る are too ambiguous for the
     general row rules; keep the unambiguous predicative forms explicit. */
  var KANA_IRREG = {
    'こられる': ['来る'], 'こられます': ['来る'], 'こられない': ['来る'],
    'こられなかった': ['来る'], 'こられなくて': ['来る'], 'こられないで': ['来る'],
    'こよう': ['来る'], 'こい': ['来る'], 'こない': ['来る'],
    'こなかった': ['来る'], 'こなくて': ['来る'], 'こないで': ['来る']
  };

  function own(obj, key) { return !!obj && Object.prototype.hasOwnProperty.call(obj, key); }
  function normalize(raw) { return String(raw == null ? '' : raw).normalize('NFC').trim(); }

  function grammarOf(token) {
    var g = own(GRAMMAR, token) ? GRAMMAR[token] : null;
    if (!g) return null;
    return { source: 'grammar', key: token, depth: 0, via: 'grammar', grammar: { kind: g[0], text: g[1] } };
  }

  function supplementEntry(data, key, depth, via) {
    if (!data || !own(data, 'map') || !own(data.map, key)) return null;
    var entry = data.entries[data.map[key]];
    if (!entry) return null;
    return {
      source: 'supplement', key: key, depth: depth, via: via,
      word: entry[0], reading: entry[1] || '', pos: entry[2] || '',
      zh: entry[3] || '', en: entry[4] || ''
    };
  }

  function resultForKey(data, local, key, depth, via) {
    var g = grammarOf(key);
    if (g) { g.depth = depth; g.via = via; return g; }
    if (local && own(local, key)) return { source: 'local', key: key, depth: depth, via: via };
    return supplementEntry(data, key, depth, via);
  }

  function uniq(list) {
    var out = [];
    list.forEach(function (s) { if (s && out.indexOf(s) < 0) out.push(s); });
    return out;
  }

  /* Produce candidate lemmas for one inflected surface. The first matching
     rule wins; the ordered checks put specific irregular/auxiliary endings
     before the short generic endings they contain. */
  function expand(text) {
    var out = [];
    function add(s) { if (s && s !== text) out.push(s); }
    function strip(suffix, addText) { return text.slice(0, text.length - suffix.length) + (addText || ''); }
    /* Polite/connective endings attach to the i-stem of a verb. Resolve that
       stem straight to dictionary-form candidates so a polite-form entry in a
       dictionary (e.g. 話します) cannot outrank the lexical verb 話す. */
    function fromMasuStem(base) {
      var res = [];
      if (!base) return res;
      if (base.endsWith('てき') || base.endsWith('でき')) res.push(base.slice(0, -1) + 'くる');
      if (base.endsWith('ていき') || base.endsWith('でいき')) res.push(base.slice(0, -2) + 'いく');
      if (base.endsWith('し')) {
        res.push(base.slice(0, -1) + 'する');
        res.push(base.slice(0, -1) + 'す');
        /* Suru-verbs are often stored under their noun in JMdict. */
        res.push(base.slice(0, -1));
      }
      var l = base.slice(-1);
      if (own(ROW_I2U, l)) res.push(base.slice(0, -1) + ROW_I2U[l]);
      res.push(base + 'る');
      return uniq(res);
    }
    function addStem(base) { fromMasuStem(base).forEach(add); }
    if (own(KANA_IRREG, text)) return KANA_IRREG[text].slice();
    var base, last;
    /* Polite copula / request tails do not change the lexical head. */
    if (text.length > 2 && text.endsWith('です')) { add(strip('です')); return uniq(out); }
    if (text.length > 3 && text.endsWith('でした')) { add(strip('でした')); return uniq(out); }
    if (text.length > 3 && text.endsWith('でしょう')) { add(strip('でしょう')); return uniq(out); }
    if (text.length > 4 && text.endsWith('ください')) { add(text.slice(0, -4)); return uniq(out); }
    if (text.length > 3 && text.endsWith('下さい')) { add(text.slice(0, -3)); return uniq(out); }
    if (text.endsWith('ませんでした')) { addStem(strip('ませんでした')); return uniq(out); }
    if (text.endsWith('ません')) { addStem(strip('ません')); return uniq(out); }
    if (text.endsWith('ました')) { addStem(strip('ました')); return uniq(out); }
    if (text.endsWith('ましょう')) { addStem(strip('ましょう')); return uniq(out); }
    if (text.endsWith('まして')) { addStem(strip('まして')); return uniq(out); }
    if (text.endsWith('ます')) {
      base = strip('ます');
      addStem(base);
      return uniq(out);
    }
    if (text.endsWith('ながら')) { addStem(strip('ながら')); return uniq(out); }
    if (text.endsWith('たくない')) { add(strip('たくない', 'たい')); return uniq(out); }
    if (text.endsWith('たかった')) { add(strip('たかった', 'たい')); return uniq(out); }
    if (text.endsWith('たくて')) { add(strip('たくて', 'たい')); return uniq(out); }
    if (text.endsWith('たい')) { addStem(strip('たい')); return uniq(out); }
    if (text.endsWith('くない')) { add(strip('くない', 'い')); return uniq(out); }
    if (text.endsWith('くなかった')) { add(strip('くなかった', 'い')); return uniq(out); }
    if (text.endsWith('かったら')) { add(strip('かったら', 'い')); return uniq(out); }
    if (text.endsWith('かったり')) { add(strip('かったり', 'い')); return uniq(out); }
    if (text.endsWith('ければ')) { add(strip('ければ', 'い')); return uniq(out); }
    if (text.endsWith('かった')) { add(strip('かった', 'い')); return uniq(out); }
    if (text.endsWith('くて')) { add(strip('くて', 'い')); return uniq(out); }
    if (text.endsWith('なかった')) { add(strip('なかった', 'ない')); return uniq(out); }
    if (text.endsWith('なくて')) { add(strip('なくて', 'ない')); return uniq(out); }
    if (text.endsWith('ないで')) { add(strip('ないで', 'ない')); return uniq(out); }
    if (text.endsWith('ない')) {
      base = strip('ない');
      if (base.endsWith('し')) {
        add(base.slice(0, -1) + 'する');
        add(base.slice(0, -1) + 'す');
        /* JMdict stores many suru-verbs under their noun (勉強, 練習…). */
        add(base.slice(0, -1));
      }
      last = base.slice(-1);
      if (own(ROW_A2U, last)) add(base.slice(0, -1) + ROW_A2U[last]);
      add(base + 'る');
      return uniq(out);
    }
    /* Causative / passive / potential tails. */
    if (text.endsWith('させられる')) { add(strip('させられる', 'させる')); return uniq(out); }
    if (text.endsWith('させない')) { add(strip('させない', 'させる')); return uniq(out); }
    if (text.endsWith('させた')) { add(strip('させた', 'させる')); return uniq(out); }
    if (text.endsWith('させて')) { add(strip('させて', 'させる')); return uniq(out); }
    if (text.endsWith('させる')) {
      base = strip('させる');
      add(base + 'する');
      add(base + 'す');
      add(base + 'る');
      return uniq(out);
    }
    if (text.endsWith('される')) {
      base = strip('される');
      add(base + 'する');
      add(base + 'す');
      return uniq(out);
    }
    if (text.endsWith('られる')) { add(strip('られる', 'る')); return uniq(out); }
    if (text.endsWith('れる')) {
      base = strip('れる');
      last = base.slice(-1);
      if (own(ROW_A2U, last)) add(base.slice(0, -1) + ROW_A2U[last]);
      add(base + 'る');
      return uniq(out);
    }
    if (text.endsWith('せる')) {
      base = strip('せる');
      last = base.slice(-1);
      if (own(ROW_A2U, last)) add(base.slice(0, -1) + ROW_A2U[last]);
      add(base + 'る');
      return uniq(out);
    }
    /* Aspectual / benefactive auxiliary tails. Strip the auxiliary and send
       the remaining te-form back through the rules to its lexical verb. */
    /* The segmenter can keep a connective particle attached to the auxiliary
       (慣れてきて / 学生だったころ). Convert the te-form auxiliary back to its
       dictionary auxiliary first, then let the normal te-form rules run. */
    var auxForms = [['てきて', 'てくる'], ['できて', 'でくる'], ['てきた', 'てくる'], ['できた', 'でくる']];
    for (var af = 0; af < auxForms.length; af++) {
      var fromAux = auxForms[af][0], toAux = auxForms[af][1];
      if (text.length > fromAux.length && text.endsWith(fromAux)) {
        add(text.slice(0, -fromAux.length) + toAux);
        return uniq(out);
      }
    }
    var auxes = ['てしまう', 'でしまう', 'ておく', 'でおく', 'てみる', 'でみる', 'てある', 'である', 'てくる', 'でくる', 'ていく', 'でいく', 'ている', 'でいる'];
    for (var a = 0; a < auxes.length; a++) {
      var aux = auxes[a];
      if (text.length > aux.length && text.endsWith(aux)) {
        add(text.slice(0, -aux.length) + aux.charAt(0));
        return uniq(out);
      }
    }
    /* Te / ta forms (specific rows first). */
    if (text.length > 3 && text.endsWith('だった')) {
      base = text.slice(0, -3);
      add(base + 'だ'); add(base);
      return uniq(out);
    }
    if (text.endsWith('って') || text.endsWith('った')) {
      base = text.slice(0, -2);
      if (base === 'あ') add('ある');
      if (base.endsWith('行')) add(base + 'く');
      add(base + 'う'); add(base + 'つ'); add(base + 'る');
      return uniq(out);
    }
    if (text.endsWith('んで') || text.endsWith('んだ')) {
      base = text.slice(0, -2);
      add(base + 'ぬ'); add(base + 'ぶ'); add(base + 'む');
      return uniq(out);
    }
    if (text.endsWith('いで') || text.endsWith('いだ')) { add(text.slice(0, -2) + 'ぐ'); return uniq(out); }
    if (text.endsWith('いて') || text.endsWith('いた')) { add(text.slice(0, -2) + 'く'); return uniq(out); }
    if (text.endsWith('して') || text.endsWith('した')) {
      base = text.slice(0, -2);
      add(base + 'する'); add(base + 'す');
      add(base);
      return uniq(out);
    }
    if (text.endsWith('て')) { add(strip('て', 'る')); return uniq(out); }
    if (text.endsWith('た')) { add(strip('た', 'る')); return uniq(out); }
    /* Conditional, volitional and connective tails. */
    if (text.endsWith('たら')) { add(strip('たら', 'た')); return uniq(out); }
    if (text.endsWith('だら')) { add(strip('だら', 'だ')); return uniq(out); }
    if (text.endsWith('たり')) { add(strip('たり', 'た')); return uniq(out); }
    if (text.endsWith('だり')) { add(strip('だり', 'だ')); return uniq(out); }
    if (text.endsWith('ば')) {
      base = strip('ば');
      last = base.slice(-1);
      if (own(ROW_E2U, last)) add(base.slice(0, -1) + ROW_E2U[last]);
      else add(base + 'る');
      return uniq(out);
    }
    if (text.endsWith('よう')) {
      base = strip('よう');
      if (base.endsWith('し')) add(base.slice(0, -1) + 'する');
      add(base);
      add(base + 'る');
      return uniq(out);
    }
    last = text.slice(-1);
    if (last === 'う' && own(ROW_O2U, text.slice(-2, -1))) {
      base = text.slice(0, -1);
      add(base.slice(0, -1) + ROW_O2U[base.slice(-1)]);
      return uniq(out);
    }
    /* Trailing conjunction / particle folded into a token by a segmenter. */
    var tails = ['けれども', 'けれど', 'けど', 'から', 'まで', 'より', 'だけ', 'しか', 'など', 'なら', 'でも', 'ても', 'ばかり', 'こそ', 'さえ', 'のに', 'ので', 'ころ', 'ごろ', 'ずつ', 'が', 'は', 'を', 'に', 'で', 'と', 'も', 'の', 'へ', 'や', 'ね', 'よ', 'な', 'わ', 'ぞ', 'ぜ', 'さ', 'か'];
    for (var i = 0; i < tails.length; i++) {
      if (text.length > tails[i].length && text.endsWith(tails[i])) { add(text.slice(0, -tails[i].length)); return uniq(out); }
    }
    /* Bare ichidan stem (e.g. 食べ from a split 食べ+られる). */
    last = text.slice(-1);
    if (own(ROW_E2U, last)) { add(text + 'る'); return uniq(out); }
    return [];
  }

  function deinflect(data, raw, local) {
    var token = normalize(raw), seen = {}, found = [], frontier = [{ text: token, depth: 0, via: [] }];
    if (!token) return found;
    seen[token] = true;
    for (var depth = 0; depth < MAX_DEPTH && frontier.length; depth++) {
      var next = [];
      frontier.forEach(function (state) {
        expand(state.text).forEach(function (cand) {
          if (seen[cand]) return;
          seen[cand] = true;
          var via = state.via.concat(cand);
          var hit = resultForKey(data, local, cand, depth + 1, 'deinflect');
          if (hit) { hit.via = via; found.push(hit); }
          next.push({ text: cand, depth: depth + 1, via: via });
        });
      });
      frontier = next;
    }
    return found;
  }

  function lookup(data, raw, opts) {
    opts = opts || {};
    var token = normalize(raw);
    if (!token) return null;
    var g = grammarOf(token);
    if (g) return g;
    var local = opts.local || null;
    /* Kanji verbs inflect too (読みます / 話しました / 勉強しなかった).
       Decide by the auxiliary tail, not by script alone. */
    var inflected = INFLECTED_HIRA.test(token);
    var direct = null;
    if (!inflected) {
      direct = resultForKey(data, local, token, 0, 'exact');
      if (direct) return direct;
    } else {
      /* Kana-only adjectives can look like inflected verbs (いたい=痛い vs
         したい=する+たい). Keep a recognized adjective/adverb exact entry. */
      direct = supplementEntry(data, token, 0, 'exact');
      if (direct && ADJ_LIKE_POS.test(direct.pos)) return direct;
      if (local && own(local, token)) return { source: 'local', key: token, depth: 0, via: 'exact' };
    }
    var choices = deinflect(data, token, local);
    if (choices.length) return choices[0];
    if (inflected) {
      var exact = supplementEntry(data, token, 0, 'exact');
      if (exact) return exact;
      if (local && own(local, token)) return { source: 'local', key: token, depth: 0, via: 'exact' };
    }
    return null;
  }

  return {
    version: VERSION,
    grammar: grammarOf,
    deinflect: deinflect,
    lookup: lookup,
    expand: expand,
    _grammar: GRAMMAR
  };
});
