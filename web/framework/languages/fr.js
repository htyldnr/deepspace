/* French language adapter — owns language-specific presentation, resource loading and input policy.
 * Shared study flow, storage, feedback, speech and AI runtime are NOT forked here. */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW || !FW.languages || typeof FW.languages.register !== 'function') return;
  var FR = {};
  FR.ready = (async function () {
    var data = await FW.runtime.decodeGzipJson(root.__DS_FR_CONTENT_B64__);
    var dataCopyright = '来源：DeepSpace 法语课程资料；来源与许可见「特别鸣谢」。';
    /* R4 rich-word overlay (owned content, loaded before this adapter). Every
       value is a cited dictionary/example extract; all are automatic and
       unreviewed. If the overlay failed to load, fall back to legacy fields. */
    var R4 = (root.__DS_FR_R4_CONTENT__ && root.__DS_FR_R4_CONTENT__.entries) || {};

    var groups = data.vocabulary.map(function (g, gi) {
      return { id: 'fr-g' + gi, index: gi, name: g.group, group: g.group, group_en: g.group_en || '', count: g.words.length };
    });
    function sourceLabel(w) {
      var id = w.source || 'legacy-authored';
      if (id === 'authored-curriculum-v0.2.5' || !w.frequency_rank) {
        return 'DeepSpace 法语课程资料';
      }
      return 'FreeDict · FrequencyWords · Tatoeba' + (w.example_id ? '（例句 ' + w.example_id + '）' : '');
    }
    function cleanGloss(s) {
      return String(s == null ? '' : s).replace(/[（(]\s*旧流水线\s*[，,]\s*未核验\s*[）)]/g, '').trim();
    }
    function cleanSourceLabel(s) {
      var v = String(s || '').trim();
      if (/旧流水线|旧映射机译|FreeDict中义/.test(v)) return '课程释义';
      return v.replace(/[·•].*$/, '').trim() || '释义';
    }
    function cleanExampleZh(s) {
      var v = String(s == null ? '' : s).trim();
      v = v.replace(/^(?:Tatoeba\s*自动配对中译|v?[0-9.]+\s*旧课程译文)\s*[（(][^）)]*[）)]\s*[：:]\s*/, '');
      v = v.replace(/[（(]\s*(?:旧流水线\s*[，,]\s*)?未(?:核验|审校|人工核验)\s*[）)]/g, '');
      return cleanGloss(v).trim();
    }
    function normalizeWord(w, gi, idx) {
      var en = String(w.en || '').trim();
      var zh = cleanGloss(String(w.zh || '').trim());
      var gloss = zh ? [[ '课程释义', zh ]] : [[ '中文释义', '旧词库未收录中文释义（核心字段缺失）' ]];
      if (en) gloss.push(['英文源', en]);
      var rich = R4[w.text] || null;
      var richMeans = rich && Array.isArray(rich.means) && rich.means.length
        ? rich.means.map(function (x) { return [cleanSourceLabel(x[0]), cleanGloss(x[1])]; })
        : gloss;
      // Practice/list short gloss uses the same sourced first Chinese sense as the
      // detail card (FreeDict when available, otherwise the clearly labelled legacy
      // machine translation). English-only Kaikki senses never replace it.
      var richZh = rich && Array.isArray(rich.means) ? rich.means.filter(function (x) { return /FreeDict中义|·FreeDict|课程释义|旧映射机译|旧流水线/.test(String(x[0] || '')); })[0] : null;
      var richExRaw = rich && Array.isArray(rich.ex) && rich.ex.length ? rich.ex : (w.example ? [[w.example, w.example_zh || '']] : []);
      var richEx = richExRaw.map(function (e) { return [e[0], cleanExampleZh(e[1])]; });
      var richSyn = rich && Array.isArray(rich.syn) ? rich.syn.map(function (x) { return [cleanSourceLabel(x[0]), '', x[2] || '']; }) : [];
      var richForms = rich && rich.forms && Object.keys(rich.forms).length ? rich.forms : null;
      return {
        w: w.text, uk: '', us: '', m: cleanGloss(richZh ? richZh[1] : zh), ipa: rich ? (rich.ipa || '') : '', pos: rich ? (rich.pos || '') : '', lv: w.level || groups[gi].name, raw: w,
        extra: {
          ex: richEx,
          ph: [],
          syn: richSyn,
          ant: rich && rich.ant ? rich.ant : {},
          forms: richForms,
          formsKind: rich ? (rich.formsKind || '') : '',
          formsProvenance: '',
          pitch: [],
          means: richMeans,
          provenance: ''
        }
      };
    }
    var perGroup = data.vocabulary.map(function (g, gi) {
      return g.words.map(function (w, i) { return normalizeWord(w, gi, i); });
    });
    var allFlat = [];
    perGroup.forEach(function (arr) { arr.forEach(function (w) { allFlat.push(w); }); });
    /* 每一本词书的总词表都包含课程短语；课程原短语数组与分组顺序保持原样。 */
    var phraseItems = [];
    var phraseKeys = {};
    allFlat.forEach(function (w) { phraseKeys[String(w.w).trim().toLowerCase()] = true; });
    (Array.isArray(data.phrases) ? data.phrases : []).forEach(function (x, i) {
      var text = String(x && x.text || '').trim();
      var zh = cleanGloss(String(x && x.zh || '').trim());
      var key = text.toLowerCase();
      if (!text || !zh || phraseKeys[key]) return;
      phraseKeys[key] = true;
      var means = [['短语', zh]];
      if (x.tip) means.push(['用法提示', String(x.tip)]);
      phraseItems[i] = {
        w: text, uk: '', us: '', m: zh, ipa: '', pos: 'phrase', lv: x.level || '入门', raw: x,
        extra: {
          ex: [], ph: [], syn: [], ant: {}, forms: null, formsKind: 'other', formsNote: '该词性无活用',
          formsProvenance: '', pitch: [], means: means, provenance: '来源：DeepSpace 法语课程短语。'
        }
      };
    });
    var allPhraseIndices = Object.keys(phraseItems).map(Number);
    var wordsByBook = {};
    function indicesFor(sel) {
      if (sel === 'all' || !Array.isArray(sel)) return groups.map(function (_, i) { return i; });
      return sel.filter(function (i) { return i >= 0 && i < groups.length; });
    }
    /* 教材目录只保留真实存在的项目课程三册（入门/基础/进阶）与三册合集。
       不再把普通课程分组包装成 DELF / 口语等独立考级书；旧 R4 自造的
       fr-conversation、fr-delf-* 目录已移除，原三册内容与进度完全保留。 */
    function range(a, b) {
      var out = [];
      for (var i = a; i < b; i++) out.push(i);
      return out;
    }
    /* 明确综合册的集合，防止以后新增分组时被 'all' 意外吞入。 */
    data.books.forEach(function (b) {
      if (b.id === 'fr-all') b.filters.vocab_groups = range(0, 9);
    });
    var books = data.books.map(function (b) {
      var gs = indicesFor(b.filters && b.filters.vocab_groups);
      var ws = [];
      gs.forEach(function (gi) { perGroup[gi].forEach(function (w) { ws.push(w); }); });
      var phraseFilter = b.filters && b.filters.phrases;
      var phrasePicks = Array.isArray(phraseFilter) && phraseFilter.length ? phraseFilter : allPhraseIndices;
      var usedPhrases = {};
      phrasePicks.forEach(function (i) {
        if (usedPhrases[i] || !phraseItems[i]) return;
        usedPhrases[i] = true;
        ws.push(phraseItems[i]);
      });
      wordsByBook[b.id] = ws;
      return {
        id: b.id, name: b.title, title: b.title, cat: b.id === 'fr-all' ? '拓展 · 三册合集' : '法语教材', stage: b.stage, desc: b.desc || '',
        kind: b.id === 'fr-all' ? 'extension' : 'book', isBook: b.id !== 'fr-all', isExtension: b.id === 'fr-all',
        groups: gs, count: ws.length, total: ws.length,
        phrases: (b.filters && b.filters.phrases) || [], grammar: (b.filters && b.filters.grammar) || [], readings: (b.filters && b.filters.readings) || [],
        filters: b.filters || {}
      };
    });
    function indicesOrAll(sel, total) {
      if (sel === 'all' || !Array.isArray(sel)) return Array.from({ length: total }, function (_, i) { return i; });
      return sel.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < total; });
    }
    /* ---- Shared grammar runtime mapping (real fields of the v0.2.5 French course). ---- */
    var grammarTopics = (data.grammar || []).map(function (g, gi) {
      var q = g.quiz || {};
      var options = Array.isArray(q.options) ? q.options.slice() : [];
      var answerNumber = Number.isInteger(q.answer) && q.answer >= 0 && q.answer < options.length ? q.answer : -1;
      return {
        id: 'fr-grammar-' + String(gi + 1).padStart(2, '0'),
        title: g.title || '', title_en: g.title_en || '', desc: g.desc || '', desc_en: g.desc_en || '',
        examples: Array.isArray(g.examples) ? g.examples.map(function (ex) { return { text: ex.text || '', zh: ex.zh || '' }; }) : [],
        quiz: answerNumber >= 0 ? { type: 'choice', question: q.question || '', options: options, answerNumber: answerNumber, explain: q.explain || '' } : null,
        provenance: ''
      };
    });
    var grammarBooks = books.map(function (b) {
      var indices = indicesOrAll(b.filters && b.filters.grammar, grammarTopics.length);
      return {
        id: b.id, name: b.name, title: b.name, desc: b.desc, stage: b.stage,
        topics: indices.map(function (i) { return grammarTopics[i]; }).filter(Boolean)
      };
    });
    /* ---- Shared reading runtime mapping. The sentence-index locators below were
       transcribed from the source question's own explanation (ordinal / quoted clause)
       so the shared evidence panel can point back to the exact source sentence. They are
       adapter editorial locators, not a linguistic review claim. ---- */
    var readingEvidenceSentence = {
      'Ma journée': 4,
      'Un week-end à la campagne': 6,
      'Un matin à Lyon': 3,
      'Au café du coin': 3,
      'Le marché du samedi': 1,
      'Un trajet à vélo': 1,
      'Une lettre à un ami': 2,
      'Le bénévolat au quartier': 1,
      'Réussir un entretien': 3
    };
    function explainWithEvidence(r, gi) {
      var q = r.question || {}, exp = String(q.explain || '');
      var idx = readingEvidenceSentence[r.title];
      var s = idx != null && r.sentences ? r.sentences[idx] : null;
      if (!s || !s.text || exp.indexOf('「') !== -1) return exp;
      return '原句定位：「' + s.text + '」。' + exp;
    }
    var readingArticles = (data.readings || []).map(function (r, ri) {
      var q = r.question || {};
      var options = Array.isArray(q.options) ? q.options.slice() : [];
      var answerNumber = Number.isInteger(q.answer) && q.answer >= 0 && q.answer < options.length ? q.answer : -1;
      return {
        id: 'fr-reading-' + String(ri + 1).padStart(2, '0'),
        title: r.title || '', title_zh: r.title_zh || '', level: r.level || '', level_stage: r.level_stage || '',
        sentences: Array.isArray(r.sentences) ? r.sentences.map(function (s) { return { text: s.text || '', zh: s.zh || '' }; }) : [],
        question: answerNumber >= 0 ? {
          question: q.question || '', options: options, answerNumber: answerNumber,
          explain: explainWithEvidence(r, ri)
        } : null,
        provenance: 'DeepSpace 法语课程资料',
        evidenceLocator: '根据原题解析中的序数或引句标注定位原句'
      };
    });
    var readingBooks = books.map(function (b) {
      var indices = indicesOrAll(b.filters && b.filters.readings, readingArticles.length);
      return {
        id: b.id, name: b.name, title: b.name, desc: b.desc, stage: b.stage,
        articles: indices.map(function (i) { return readingArticles[i]; }).filter(Boolean)
      };
    });

    /* ---- Reading click-lookup bridge. The shared reading page tokenizes text against
       content.groups[].words[].text and renders Japanese-oriented fields. We therefore
       expose only reading-surface aliases that are either the vocabulary headword itself
       or a regular French inflection mapped to exactly one existing headword. No new
       gloss is invented: non-headword aliases keep the sourced gloss and are labelled as
       rule-derived; unmatched tokens are left to the shared "not found" state. These
       aliases never enter the word-learning list, counts or progress engine. ---- */
    var lemmaBySurface = {};
    allFlat.forEach(function (w) { var k = fold(w.raw.text); if (!lemmaBySurface[k]) lemmaBySurface[k] = w; });
    var readingAliases = {};
    function aliasCandidates(surface) {
      var out = [], low = fold(surface);
      if (lemmaBySurface[low]) out.push({ lemma: lemmaBySurface[low], rule: 'exact' });
      var elided = low.match(/^(?:qu|[cdjlmnst])['’](.+)$/);
      if (elided && lemmaBySurface[elided[1]]) out.push({ lemma: lemmaBySurface[elided[1]], rule: 'elision' });
      if (!out.length) {
        var seen = {};
        function add(l) { if (l && lemmaBySurface[l] && !seen[lemmaBySurface[l].raw.text]) { seen[lemmaBySurface[l].raw.text] = 1; out.push({ lemma: lemmaBySurface[l], rule: 'rule' }); } }
        if (/[sx]$/.test(low) && low.length >= 4) add(low.slice(0, -1));
        if (/es$/.test(low) && low.length >= 5) add(low.slice(0, -2));
        var endings = ['erions', 'eriez', 'eraient', 'erons', 'erez', 'eront', 'erais', 'erait', 'erai', 'eras', 'era', 'èrent', 'aient', 'ions', 'iez', 'ais', 'ait', 'ons', 'ez', 'ent', 'es', 'e', 'é', 'és', 'ée', 'ées', 'ant', 'a', 'as', 'ai', 'ât', 'îmes', 'îtes', 'irent', 'issaient', 'issions', 'issiez', 'issais', 'issait', 'issons', 'issez', 'issent', 'is', 'it', 'iras', 'ira', 'irons', 'irez', 'iront', 'irais', 'irait', 'irions', 'iriez', 'iraient', 'irai', 's'];
        endings.forEach(function (end) {
          if (low.length <= end.length + 2 || low.slice(-end.length) !== end) return;
          var stem = low.slice(0, -end.length);
          function addStem(s) {
            add(s + 'er');
            if (/e$/.test(s)) add(s.slice(0, -1) + 'er');
            if (/ç$/.test(s)) add(s.slice(0, -1) + 'cer');
            if (/è$/.test(s)) { add(s.slice(0, -1) + 'éer'); add(s.slice(0, -1) + 'eer'); add(s.slice(0, -1) + 'er'); }
            if (/r$/.test(s)) add(s);
            add(s + 'ir');
            if (/r$/.test(s)) add(s + 're');
          }
          addStem(stem);
          if (/s$/.test(end) && !/er$/.test(stem)) { add(stem + 're'); add(stem + 'ir'); }
        });
        var unique = Object.keys(seen);
        if (unique.length > 1) {
          var exactRule = out.filter(function (c) { return c.rule === 'rule' && /er$/.test(c.lemma.raw.text) && c.lemma.raw.source !== 'authored-curriculum-v0.2.5'; });
          out = exactRule.length === 1 ? exactRule : [];
        }
      }
      return out.length === 1 ? out[0] : null;
    }
    var readingTokenRe = /[A-Za-zÀ-ÖØ-öø-ÿŒœÆæÇç]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿŒœÆæÇç]+)*/g;
    (data.readings || []).forEach(function (r) {
      (r.sentences || []).forEach(function (s) {
        var m, src = String(s.text || '');
        readingTokenRe.lastIndex = 0;
        while ((m = readingTokenRe.exec(src))) {
          var surface = m[0];
          if (readingAliases[surface]) continue;
          var hit = aliasCandidates(surface);
          var label = '';
          if (!hit) {
            // No traced lemma/gloss: leave the token raw so the shared reading
            // page's explicit "未找到对应词条" gap state is used instead of
            // inventing a dictionary record or showing optional-field rows.
            continue;
          }
          var lemma = hit.lemma, raw = lemma.raw;
          var note = hit.rule === 'exact' ? '' : (hit.rule === 'elision' ? '词形按省音规则对应词条「' + raw.text + '」' : '词形按法语规则推导，对应词条「' + raw.text + '」');
          var lemmaMeans = (lemma.extra && lemma.extra.means) || [];
          var baseGloss = lemmaMeans.length ? String(lemmaMeans[0][1] || '').trim() : String(raw.zh || '').trim();
          var gloss = baseGloss ? baseGloss : '词条「' + raw.text + '」的中文释义未收录（核心字段缺失），不猜测词义';
          if (note) gloss += '（' + note + '；释义取自对应词条）';
          var firstEx = (lemma.extra && lemma.extra.ex && lemma.extra.ex[0]) || [];
          readingAliases[surface] = {
            text: surface, roman: lemma.ipa || '词典未收音标', pos: lemma.pos || '', zh: gloss,
            example: firstEx[0] || raw.example || '', example_zh: firstEx[1] || raw.example_zh || '',
            // Reuse the same licensed dictionary fields as the word cards. If
            // an inflectional POS has no sourced cell we stay silent rather
            // than guessing a paradigm or calling the noun invariant.
            extra: {
              means: lemmaMeans,
              forms: (lemma.extra && lemma.extra.forms) || null,
              formsKind: (lemma.extra && lemma.extra.formsKind) || 'pending',
              formsProvenance: (lemma.extra && lemma.extra.formsProvenance) || '',
              syn: (lemma.extra && lemma.extra.syn) || [],
              provenance: (lemma.extra && lemma.extra.provenance) || ''
            },
            readingAlias: true, matched: true,
            lemma: raw.text, derivation: hit.rule === 'exact' ? 'headword' : (hit.rule === 'elision' ? 'elision-rule' : 'morphology-rule-unreviewed'),
            sourceWord: lemma
          };
        }
      });
    });
    groups[0].words = Object.keys(readingAliases).map(function (k) { return readingAliases[k]; });
    groups[0].readingLookupCount = groups[0].words.length;
    FR.data = data; FR.groups = groups; FR.books = books; FR.wordsByBook = wordsByBook;
    var defaultBook = (books[0] && books[0].id) || 'fr-starter';

    var APOSTROPHES_RE = /[\u2018\u2019\u02BC\u2032]/g;
    var HYPHENS_RE = /[\u2010\u2011\u2012\u2013\u2014\u2212]/g;
    function nfc(s) {
      return String(s == null ? '' : s).normalize('NFC')
        .replace(APOSTROPHES_RE, "'").replace(HYPHENS_RE, '-');
    }
    function normalize(s, opts) {
      var v = nfc(s);
      return (opts && opts.trim === false) ? v : v.trim();
    }
    // Shared comparison rules for French answers (also documented in runtime.js
    // and tests/test_word_judge_rules.js):
    //   * NFC; case is ignored (Élève = élève); accents, ç and œ are significant
    //     and never stripped (élève ≠ eleve, déjà ≠ deja);
    //   * curly/straight apostrophes all become ', common hyphens become -;
    //   * whitespace runs collapse to one ASCII space and are trimmed, so
    //     internal single spaces stay significant while extra/outer spaces do
    //     not decide correctness (s’il  vous plaît = s'il vous plaît).
    function fold(s) {
      return nfc(s).replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr-FR');
    }
    function matches(a, b) {
      var x = fold(a), y = fold(b);
      return x !== '' && x === y;
    }
    function unitsOf(s) {
      s = String(s == null ? '' : s);
      try { if (typeof Intl !== 'undefined' && Intl.Segmenter) return Array.from(new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(s), function (x) { return x.segment; }); } catch (e) {}
      return Array.from(s);
    }
    function singleUnit(a) {
      var s = String(a == null ? '' : a);
      if (/^\s+$/.test(s)) return ' ';
      return nfc(s).toLocaleLowerCase('fr-FR');
    }
    function charEquals(a, b) { return singleUnit(a) === singleUnit(b); }
    // Accent marks are significant in French spelling; case, typographic
    // punctuation equivalents, whitespace runs and outer whitespace are not.
    // Kept for backward compatibility (no current caller): the shared runtime
    // judge now owns judging, including the optional variants API, so native
    // analyze and runtime analyze can never disagree.
    function analyze(raw, target, optionsOrVariants) {
      return FW.runtime.createInputJudge(adapter).analyze(raw, target, optionsOrVariants);
    }
    function lookupClean(s) {
      var v = nfc(s).trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      v = v.replace(/^(?:qu|jusqu|lorsqu|puisqu|quoiqu|[cdjlmnst])'/i, '');
      return v;
    }
    function tokenize(text, headword) {
      var src = String(text || '');
      var goal = headword ? fold(headword) : '';
      var segs = [];
      var re = /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*|\s+|[^\p{L}\p{M}\s]+/gu;
      var m;
      while ((m = re.exec(src))) {
        var tok = m[0];
        if (/^[\p{L}\p{M}]/u.test(tok)) {
          var key = fold(tok);
          segs.push({ text: tok, word: true, matched: !!goal && key === goal });
        } else if (/^[^\p{L}\p{M}\s]+$/u.test(tok)) {
          // Keep punctuation/elisions visible but never highlight an apostrophe as a word.
          segs.push({ text: tok, word: false });
        } else {
          if (segs.length) segs[segs.length - 1].text += tok; else segs.push({ text: tok, word: false });
        }
      }
      return segs;
    }

    /* ---- Original French visual identity: tricolor ribbons, fleur-de-lis and a line-drawn Eiffel tower.
       All motifs are original simple geometry, aria-hidden inside labelled wrappers, and purely decorative. ---- */
    var C = { bleu: '#2f5fb3', blanc: '#f6f0e4', rouge: '#c44a55', gold: '#c69a52', ink: '#2e3b55' };
    function svg(inner, vb) { return '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">' + inner + '</svg>'; }
    var fleur = '<path d="M12 2.2c-3.3 3-3.1 6.8-.9 9.2-1.5-3.4-5.2-4.1-7.4-1.9-2.3 2.4-1.3 5.7 1.5 7.5-1.5.2-2.5 1.1-2.7 2.5 2.5 1.4 5.3.7 7.1-1.2h4.8c1.8 1.9 4.6 2.6 7.1 1.2-.2-1.4-1.2-2.3-2.7-2.5 2.8-1.8 3.8-5.1 1.5-7.5-2.2-2.2-5.9-1.5-7.4 1.9 2.2-2.4 2.4-6.2-.9-9.2Z" fill="currentColor"/><rect x="5.3" y="17.6" width="13.4" height="1.8" rx=".9" fill="currentColor"/><path d="M10.2 20h3.6l.9 1.9h-5.4Z" fill="currentColor"/>';
    var eiffel = '<path d="M12 2.3v4.2M7.7 21c1.6-5.2 2.3-9.4 2.3-11.7 0-1.3.7-2.2 2-2.8 1.3.6 2 1.5 2 2.8 0 2.3.7 6.5 2.3 11.7M6.5 21c1.1-2.2 2.8-3.3 5.5-3.3s4.4 1.1 5.5 3.3M9 15.7h6M8.2 12.9h7.6M10 8.4h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="2.1" r="1" fill="currentColor"/><path d="M5.5 21h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>';
    var book = '<path d="M4 5.2c2.8-.8 5.5-.3 8 1.4 2.5-1.7 5.2-2.2 8-1.4v13.1c-2.8-.8-5.5-.3-8 1.5-2.5-1.8-5.2-2.3-8-1.5V5.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.6v13.2M7 9.2c1.2-.2 2.3 0 3.2.5M7 12.2c1.2-.2 2.3 0 3.2.5M13.8 9.7c.9-.5 2-.7 3.2-.5M13.8 12.7c.9-.5 2-.7 3.2-.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>';
    var icons = {
      default: svg(fleur),
      learning: svg(book + '<path d="M12 8.2c-1.4 1.5-1 3.2.3 4.1-1.3-.5-2.5.3-2.1 1.6 1.3.6 2.6.3 3.3-.6h1c.7.9 2 1.2 3.3.6.4-1.3-.8-2.1-2.1-1.6 1.3-.9 1.7-2.6.3-4.1Z" fill="currentColor" transform="translate(-2.4 -1.8) scale(1.06)"/>'),
      today: svg(eiffel + '<circle cx="4.6" cy="4.6" r="1.5" fill="currentColor" opacity=".75"/><path d="M4.6 1.3v.8M1.3 4.6h.8M2.3 2.3l.6.6" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>'),
      pack: svg('<circle cx="12" cy="12" r="9.1" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="6.8" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.6 1.7"/><g transform="translate(6.9 7.2) scale(.425)">' + fleur + '</g><path d="M5.8 15.5c2.2 2.1 10.2 2.1 12.4 0" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'),
      review: svg('<path d="M19.6 11.2a7.7 7.7 0 1 0-.8 4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M19.8 6.4v5.1h-5.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 9.2c-1.2 1.2-.9 2.8.2 3.6-1.1-.4-2.1.3-1.8 1.4 1.1.5 2.2.3 2.8-.5h.8c.6.8 1.7 1 2.8.5.3-1.1-.7-1.8-1.8-1.4 1.1-.8 1.4-2.4.2-3.6-.8.8-1 1.7-.8 2.5h-1.6c.2-.8 0-1.7-.8-2.5Z" fill="currentColor"/>'),
      practice: svg('<path d="M19.8 3.4c-1 4.3-4.9 8.6-11.3 11.3l-2.8-2.8C8.4 5.8 13.5 2.8 19.8 3.4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.6 12.9c-1.5.7-2 2.3-2 4.8 2.3 0 4-.6 4.7-2M12.3 10.2l1.8 1.8M4 20.8c2.3-.5 4.4-1.8 6.4-4.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="18.9" cy="17.4" r="1.3" fill="currentColor"/>'),
      grammar: svg(book + '<path d="M7.2 15.1c1.4-.6 2.6-.6 3.9 0M15.1 9.1l1.6 1.6-2.1 2.1 1.6 1.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>'),
      reading: svg('<path d="M4 5.3c2.8-.8 5.5-.3 8 1.4 2.5-1.7 5.2-2.2 8-1.4v13c-2.8-.8-5.5-.3-8 1.5-2.5-1.8-5.2-2.3-8-1.5v-13Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.7v13.1M7 9.5h2.9M7 12.5h2.9M14.1 9.5H17M14.1 12.5H17" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M17.5 5.2v4.3l-1.2-.8-1.2.8V5.5" fill="currentColor" opacity=".8"/>'),
      listening: svg('<path d="M4.2 13.2v-1.5a7.8 7.8 0 0 1 15.6 0v1.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="2.9" y="12.6" width="3.7" height="6.3" rx="1.6" stroke="currentColor" stroke-width="1.5"/><rect x="17.4" y="12.6" width="3.7" height="6.3" rx="1.6" stroke="currentColor" stroke-width="1.5"/><path d="M8 13.8c.6-2.3 2.1-3.4 4-3.4s3.4 1.1 4 3.4c.3 1.2.1 2.4-.5 3.2M9.8 16.7c.5-.8 1.2-1.2 2.2-1.2s1.7.4 2.2 1.2M11 18.8h2M12 20.6h0" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
      ai: svg('<path d="M11 2.5c.7 4.4 2.5 6.2 6.9 6.9-4.4.7-6.2 2.5-6.9 6.9-.7-4.4-2.5-6.2-6.9-6.9 4.4-.7 6.2-2.5 6.9-6.9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M18.4 14.6c.4 2.2 1.2 3 3.4 3.4-2.2.4-3 1.2-3.4 3.4-.4-2.2-1.2-3-3.4-3.4 2.2-.4 3-1.2 3.4-3.4Z" fill="currentColor"/>')
    };
    var iconLabels = {
      default: '鸢尾花徽记', learning: '打开的法语书与鸢尾花', today: '埃菲尔铁塔线稿与晨光', pack: '鸢尾花封印词卡',
      review: '循环箭头与鸢尾花', practice: '法语书写羽毛笔', grammar: '语法书与疑问花饰', reading: '带书签的阅读书', listening: '法语听力耳机', ai: '鸢尾花与星芒'
    };
    function triStrips() {
      return '<rect x="0" y="0" width="480" height="900" fill="#2f5fb3" opacity=".055"/><rect x="480" y="0" width="480" height="900" fill="#f6f0e4" opacity=".05"/><rect x="960" y="0" width="480" height="900" fill="#c44a55" opacity=".055"/>';
    }
    var bg = '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + triStrips() +
      '<g opacity=".12" fill="none" stroke="#2f5fb3" stroke-width="1.3">' +
      '<path d="M80 80h180M80 80v180M1360 80h-180M1360 80v180M80 820h180M80 820V640M1360 820h-180M1360 820V640"/>' +
      '<circle cx="720" cy="88" r="22"/><circle cx="720" cy="88" r="16" stroke-dasharray="2 5"/>' +
      '<path d="M600 60h60M780 60h60"/>' +
      '</g>' +
      '<g transform="translate(1130 395)" opacity=".14" stroke="#2f5fb3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
      '<path d="M100 0V96M56 490C78 360 88 260 88 150 88 112 92 98 100 86 108 98 112 112 112 150 112 260 122 360 144 490M30 490C50 454 70 434 100 430S150 454 170 490M64 365h72M54 300h92M76 190h48" transform="translate(-35 -70) scale(1.15)"/>' +
      '<path d="M40 475C12 405 16 310 74 246M160 475c28-70 24-165-34-229" opacity=".55"/>' +
      '</g>' +
      '<g transform="translate(1196 168)" opacity=".14">' +
      '<circle cx="62" cy="62" r="58" fill="none" stroke="#c69a52" stroke-width="1.4"/><circle cx="62" cy="62" r="51" fill="none" stroke="#c69a52" stroke-width=".8" stroke-dasharray="2 5"/>' +
      '<g transform="translate(34 32) scale(2.3)" color="#c69a52">' + fleur + '</g></g>' +
      '<g opacity=".11" fill="#c69a52">' +
      '<g transform="translate(96 130) scale(2.4)" color="#c69a52">' + fleur + '</g>' +
      '<g transform="translate(250 236) scale(1.45)" color="#c69a52">' + fleur + '</g>' +
      '<g transform="translate(46 330) scale(1.2)" color="#c69a52">' + fleur + '</g>' +
      '</g>' +
      '<g opacity=".11" fill="none" stroke="#c44a55" stroke-width="1.2">' +
      '<path d="M900 0V900M920 0V900" stroke-dasharray="3 8"/><path d="M1040 0V900" stroke-dasharray="1 12"/>' +
      '</g>' +
      '<g opacity=".085" fill="none" stroke="#2f5fb3" stroke-width="1">' +
      '<path d="M0 690C160 610 300 750 460 650S760 570 900 680 1200 630 1440 560"/>' +
      '<path d="M0 712C160 632 300 772 460 672S760 592 900 702 1200 652 1440 582"/>' +
      '</g></svg>';
    function petal(color) {
      return '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 2.2c-3.3 3-3.1 6.8-.9 9.2-1.5-3.4-5.2-4.1-7.4-1.9-2.3 2.4-1.3 5.7 1.5 7.5-1.5.2-2.5 1.1-2.7 2.5 2.5 1.4 5.3.7 7.1-1.2h4.8c1.8 1.9 4.6 2.6 7.1 1.2-.2-1.4-1.2-2.3-2.7-2.5 2.8-1.8 3.8-5.1 1.5-7.5-2.2-2.2-5.9-1.5-7.4 1.9 2.2-2.4 2.4-6.2-.9-9.2Z" fill="' + color + '"/><rect x="5.3" y="17.6" width="13.4" height="1.8" rx=".9" fill="' + color + '"/></svg>';
    }
    var petals = [
      { x: 6, delay: -3, size: 20, duration: 29, svg: petal('#2f5fb3') }, { x: 19, delay: -15, size: 14, duration: 35, svg: petal('#c69a52') },
      { x: 31, delay: -8, size: 16, duration: 31, svg: petal('#c44a55') }, { x: 46, delay: -23, size: 11, duration: 38, svg: petal('#2f5fb3') },
      { x: 63, delay: -5, size: 17, duration: 33, svg: petal('#c69a52') }, { x: 78, delay: -18, size: 13, duration: 36, svg: petal('#c44a55') },
      { x: 91, delay: -10, size: 15, duration: 30, svg: petal('#2f5fb3') }, { x: 54, delay: -27, size: 10, duration: 40, svg: petal('#c44a55') }
    ];

    var adapter = {
      language: 'fr', code: 'fr', displayName: '法语', nativeName: 'Français', direction: 'ltr',
      license: data.license || { data: dataCopyright, reviewed: false },
      labels: {
        title: '法语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
        posMissing: '词典未收词性', posShort: '词典未收词性', formsTitle: '词形变化',
        missingExt: '词典未收录可展示的扩展字段；不补造释义、例句或关系数据。',
        missingEx: '例句：当前许可来源未收录', missingPh: '短语：当前无可用来源，板块省略', missingSyn: '近义词：当前无可用来源，板块省略',
        missingMeaning: '释义未收录（待补）', translationMissing: '该例句尚无中文译文（来源未收录）',
        explicitMissing: true,
        spellingInputAria: '法语拼写输入框，请用真实键盘与系统输入法输入，注意重音符号与省文撇',
        composingHint: '输入法合成中…确认字母后自动判定，合成期间不会判错',
        spellInputHint: '请用真实键盘与系统输入法输入，重音符号须一致；确认后自动判定',
        spellActionHint: '直接用真实键盘或系统输入法输入，确认后自动判定，合成期间不判错',
        spellPrompt: '中 → 法 · 用真实键盘与系统输入法写出法语',
        spellPromptLong: '看中文释义写出法语词条；用真实键盘或系统输入法输入，重音符号须一致，合成期间不判错',
        translateBadge: '法 → 中', spellBadge: '中 → 法',
        translatePrompt: '法 → 中 · 选中后立即显示对错与答案',
        translateDesc: '看法语词条，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
        spellDesc: '看中文释义（可点听浏览器朗读），用真实键盘或系统输入法写出法语词条；重音符号须一致，合成期间不会判错，确认后自动判定。',
        translateShort: '法 → 中，4 选 1，选中即显示答案。', spellShort: '中 → 法，使用真实键盘或系统输入法输入，注意重音。',
        spellingTarget: '法语', searchPlaceholder: '搜索法语词条或中文释义…',
        bookLibraryNote: '法语词库来自开放许可语料；来源与许可见「特别鸣谢」。',
        phrasesTitle: '短语 / 短句',
        wordCardPhonTitle: '浏览器法语点读',
        wordCardPhonNote: '音标来自开放词典；点读使用浏览器法语语音（fr-FR）。',
        phoneticNote: '音标来自开放词典；点读使用浏览器法语语音。',
        spellWrong: '红色下划线处有误，请按 Backspace 修改', wrongHint: '红色下划线处有误，请按 Backspace 修改',
        correct: '拼写正确', wrong: '拼写有误', source: '内容来源',
        autoPronounce: false,
        grammar: {
          title: '语法学习', sub: '默认直接阅读当前教材的讲解、例句与练习；语法书架仅作为侧栏里的次级拓展入口。',
          shelf: '语法书架', shelfSub: '与单词、阅读共用当前法语教材。',
          open: '进入教材', current: '当前教材', topics: '知识点', lessons: '条语法', viewed: '已看', learned: '已学', wrong: '错题', unlearned: '未学',
          lesson: '讲解', examples: '例句', quiz: '即时巩固', answerHint: '请选择一个答案', submit: '提交答案', next: '下一题', finish: '完成练习',
          correct: '回答正确', wrongAns: '回答有误', answer: '正确答案', explain: '解析', source: '内容来源', licensed: '项目法语课程资料 · CC BY 4.0',
          missingBlock: '该内容块尚未收录（待补）', unsupported: '当前版本暂不支持此题型（待补）', noOptions: '选项未收录（待补）',
          today: '今日练习', review: '到期复习', free: '自由练习', wrongBook: '错题重练', start: '开始练习', startToday: '开始今日练习', startReview: '复习到期知识点', startWrong: '重练错题', startFree: '自由练习全部',
          practice: '练习', backBook: '返回教材', exit: '退出练习', progress: '第 {a} / {b} 题', leaveTitle: '练习还在进行中', leaveText: '现在离开会保留作答进度，回来可从当前题继续。', leaveStay: '继续练习', leaveConfirm: '确认离开',
          summary: '练习小结', accuracy: '正确率', answered: '已答', correctCount: '答对', learnedTotal: '累计已学', wrongThisRound: '本轮错题', allCorrect: '全部答对', retryWrong: '重练本轮错题', backToBook: '回到教材', noWrong: '本轮没有错题。', emptyTitle: '这里暂时空着', emptyToday: '今天的语法练习已经完成。', emptyReview: '目前没有到期需要复习的语法点。', emptyWrong: '还没有错题，先去教材里看一课吧。', emptyFree: '当前教材暂无可练习内容。',
          freePick: '选择要练习的知识点', selectAll: '全选', clearAll: '清空', selected: '已选 {n} 项', startedFree: '开始自由练习', noSelect: '请至少选择一个知识点',
          todayRule: '今日新学按目录顺序取前 {n} 个未学知识点；完成练题后自动标记。', todayDone: '今日已完成', dueRule: '已学且到期（间隔 1 / 3 / 7 天，之后逐步拉长）的知识点。', wrongRule: '所有答错过的知识点都在这里，答对一次重练后可移出。',
          status: '状态', markLearned: '标记已学', unmark: '取消已学', markTip: '手动标记不会覆盖你的练习记录。', manual: '手动', auto: '练习',
          view: '已看', none: '未学', contentNote: '来源与许可请看「全局设置 → 特别鸣谢」。', ariaNav: '法语语法导航', ariaShelf: '语法书架', ariaTopics: '知识点目录'
        },
        reading: {
          title: '阅读', sub: '选一篇法语短文，听读、看译文、做理解题。', shelf: '阅读书架', shelfSub: '与单词、语法共用当前法语教材。',
          open: '开始阅读', articles: '篇阅读', article: '文章', sentences: '句', minutes: '约 {n} 分钟',
          original: '原文', bilingual: '双语', translation: '译文', fontSize: '字号', small: '小', medium: '中', large: '大',
          playAll: '朗读全文', playSelected: '朗读所选', pause: '暂停', resume: '继续', stop: '停止', listen: '朗读这句话', selectedCount: '已选 {n} 句', clearSel: '取消选择',
          parse: '解析这句话', parsing: '正在解析这句话…', parseTitle: '句子解析', parseHint: '点击任意句子查看译文与结构提示。', translationLabel: '译文', structure: '结构', points: '知识点', evidence: '原句定位',
          structureNote: '法语句子通常以主语、谓语为核心；这里是客观提示，不是逐词语法标注。', pointsNote: '规则提示：结合谓语变位、冠词与句意理解，具体用法请以教材讲解为准。',
          ruleTipSource: '自动规则提示', builtin: '项目原创内容', unreviewed: '开放许可', translationPending: '译文未收录（待补）', noTranslation: '这一页暂无译文（待补）', missingExplain: '解析未收录（待补）',
          lookup: '点词查看', lookupTitle: '法语词卡片', reading: '读音', meaning: '释义', pos: '词性', forms: '词形变化', examples: '例句', lookupNoWord: '未找到对应词条（未收录）',
          lookupLoading: '查询中…', lookupMissing: '未收录', lookupFail: '独立入口未连接共享查词服务，请回到单词模块搜索词条', lookupHint: '点按原文中的法语词，查看释义、音标与词形。', lookupSource: '词条来源与许可见「特别鸣谢」。',
          close: '关闭', lookupNotFound: '词条未在共享查词服务中收录，请到单词模块搜索。', lookupNote: '来源与许可见「特别鸣谢」。',
          comprehension: '理解题', submitAnswer: '提交答案', answerHint: '选好后提交，立即查看正误、正确答案与原句依据', correct: '回答正确', wrongAns: '回答有误', correctAnswer: '正确答案', evidenceTitle: '依据定位', explain: '解析', retryQuestion: '再答一次', nextArticle: '下一篇', prevArticle: '上一篇', backShelf: '返回阅读书架', questionMissing: '本篇理解题未收录（待补）', optionsMissing: '选项未收录（待补）',
          answeredState: '已答对', wrongState: '待复习', unreadState: '未读', reviewedState: '已读', progress: '已读 {a} / {b}', vocabBack: '{n} 个词已存入阅读页生词本（当前仅由阅读页保存，未进入单词复习调度）', vocabSaved: '收藏到阅读生词本', vocabSavedDone: '已存入阅读生词本', wrongBack: '理解题已回流阅读错题，可在阅读页再次重练',
          stopOnLeave: '离开本页会停止正在播放的朗读。', audioFallback: '系统朗读不可用时请检查声音输出与 fr-FR 语音；页面不会改用英语语音。', source: '内容来源', licensed: '项目开放许可法语课程资料 · CC BY 4.0', emptyTitle: '这篇阅读暂未收录', emptyBody: '当前教材下暂时没有可用文章（待补）。', ariaShelf: '阅读书架', ariaArticleList: '文章目录', ariaTools: '阅读工具栏', ariaText: '文章正文'
        }
      },
      pos: {
        labels: { noun: '名词', verb: '动词', adj: '形容词', adv: '副词', exp: '表达', pron: '代词', num: '数词', conj: '连词', prep: '介词', interj: '感叹词', intj: '感叹词', det: '限定词', aux: '助动词', article: '冠词', phrase: '短语', abbr: '缩写', name: '专名', participle: '分词' },
        colors: { noun: 'var(--pos-noun)', verb: 'var(--pos-verb)', adj: 'var(--pos-adj)', adv: 'var(--brand)', exp: 'var(--brand)', pron: 'var(--brand)', num: 'var(--brand)', conj: 'var(--brand)', prep: 'var(--brand)', interj: 'var(--brand)', intj: 'var(--brand)', det: 'var(--brand)', aux: 'var(--brand)', article: 'var(--brand)', phrase: 'var(--brand)', abbr: 'var(--brand)', name: 'var(--brand)', participle: 'var(--brand)' },
        order: ['noun', 'verb', 'adj', 'adv', 'pron', 'det', 'prep', 'conj', 'num', 'interj', 'intj', 'exp', 'aux', 'article', 'phrase', 'abbr']
      },
      /* 仅项目课程阶段；不再把自造补充分组映射成 CEFR 码。 */
      levels: { '入门': 1, '基础': 2, '进阶': 3, '综合': 4 },
      phonetics: {
        modes: ['ipa'], variants: [{ key: 'ipa', tag: 'fr-FR', short: 'IPA' }], variantLabels: { ipa: '音标' },
        modeLabels: { ipa: '法语国际音标' },
        missingLabel: '词典未收音标', isRomanization: false
      },
      forms: {
        labels: [
          ['infinitive', '不定式'], ['present1s', '直陈现在时 je'], ['present2s', '直陈现在时 tu'], ['present3s', '直陈现在时 il/elle'],
          ['present1p', '直陈现在时 nous'], ['present2p', '直陈现在时 vous'], ['present3p', '直陈现在时 ils/elles'],
          ['pastParticiple', '过去分词'], ['presentParticiple', '现在分词'], ['plural', '复数'], ['feminine', '阴性'], ['femPlural', '阴性复数'],
          ['mascPlural', '阳性复数'], ['adjPlural', '复数']
        ],
        generated: function () { return []; }
      },
      tokens: {
        variants: function (headword) { return new Set(headword ? [String(headword)] : []); },
        phraseKey: function (text) {
          return (fold(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ');
        },
        phraseForms: function (headword, extraForms) {
          var out = new Set(), self = this;
          [headword].concat(Array.isArray(extraForms) ? extraForms : []).forEach(function (value) {
            var key = self.phraseKey(value);
            if (key && key.indexOf(' ') > 0) out.add(key);
          });
          return Array.from(out);
        },
        tokenize: tokenize,
        cleanLookupWord: lookupClean
      },
      input: {
        nativeTextInput: true, overlay: true, acceptsComposition: true,
        normalize: normalize, fold: fold, matches: matches, charEquals: charEquals, analyze: analyze
      },
      speech: { defaultTag: 'fr-FR', sentenceTag: 'fr-FR', voiceHint: 'fr' },
      activity: { language: 'fr', label: '法语' },
      runtime: { standalone: true, storageKey: 'ds-word-module-fr-v1', defaultBook: defaultBook, perDay: 5, reviewTotal: 20 },
      content: {
        books: books, words: wordsByBook, allWords: allFlat, groups: groups,
        phrases: data.phrases || [], grammar: data.grammar || [], readings: data.readings || [],
        grammarBooks: grammarBooks, readingBooks: readingBooks, grammarTopics: grammarTopics, readingArticles: readingArticles,
        licenses: data.license, stats: data.stats, provenance: dataCopyright
      },
      theme: {
        id: 'fleur-tricolore', name: '鸢尾与三色 · Fleur tricolore', iconLabels: iconLabels, icons: icons, backdropSvg: bg, petals: petals,
        openingTiers: {
          full: { c1: '#2f5fb3', c2: '#f6f0e4', c3: '#c44a55', rim: '#c69a52', rgb: '198,154,82' },
          light: { c1: '#4d73b8', c2: '#f1eadc', c3: '#c96b74', rim: '#cfb07c', rgb: '207,176,124' },
          off: { c1: '#5d7bb2', c2: '#efe8da', c3: '#c58087', rim: '#cbb38a', rgb: '203,179,138' }
        }
      }
    };
    FW.languages.register('fr', adapter);
    return adapter;
  })();
  root.DSFrReady = FR.ready;
})(typeof window !== 'undefined' ? window : globalThis);
