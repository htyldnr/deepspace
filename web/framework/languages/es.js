/*
 * Spanish (es) language pack + "flamenco-fan" theme (弗拉门戈 · 折扇与橙花).
 * Shared pages, state machines, runtimes, storage and feedback widgets are reused
 * unchanged. This file only supplies Spanish labels, input rules, rule-derived
 * pronunciation, licensed content and theme resources.
 * Content is decoded from the generated es-content.js bundle; see es-NOTICE.md.
 */
(function (root) {
  'use strict';
  var FW = root.DSFramework;
  if (!FW || !FW.runtime) throw new Error('DSFramework runtime is not loaded');

  /* ---------------- Spanish rule-based syllabification + stress ---------------- */
  var VOWEL_STRONG = 'aeoáéó';
  var VOWEL_WEAK = 'iuüíú';
  var VOWEL_ALL = VOWEL_STRONG + VOWEL_WEAK;
  var ACCENTED = 'áéíóú';

  function isLetter(ch) { return /[a-záéíóúüñ]/i.test(ch); }
  function isVowelChar(ch) { return VOWEL_ALL.indexOf(ch) !== -1; }
  function isStrong(ch) { return 'aeoáéó'.indexOf(ch) !== -1; }
  function isWeak(ch) { return 'iuüíú'.indexOf(ch) !== -1; }
  function weakCanJoin(ch, isTriphthongTail) {
    // i/u are weak only when unaccented; ü is always a pronounced weak vowel.
    // A final "y" in a vowel sequence behaves like an unaccented weak vowel.
    return ch === 'i' || ch === 'u' || ch === 'ü' || ch === 'y';
  }
  var INSEPARABLE = { pr: 1, br: 1, tr: 1, dr: 1, cr: 1, kr: 1, gr: 1, fr: 1, pl: 1, bl: 1, cl: 1, kl: 1, gl: 1, fl: 1 };

  function syllabifyWord(word) {
    var lower = word.toLowerCase();
    var raw = [];
    for (var i = 0; i < lower.length; i++) {
      var ch = lower.charAt(i);
      var next = lower.charAt(i + 1);
      // Digraphs treated as one consonant unit.
      if ((ch === 'c' && next === 'h') || (ch === 'l' && next === 'l') || (ch === 'r' && next === 'r')) {
        raw.push({ t: 'C', s: ch + next }); i++; continue;
      }
      if (ch === 'q' && next === 'u' && /[eiéí]/.test(lower.charAt(i + 2) || '')) {
        raw.push({ t: 'C', s: 'qu' }); i++; continue;
      }
      if (ch === 'g' && next === 'u' && /[eiéí]/.test(lower.charAt(i + 2) || '')) {
        raw.push({ t: 'C', s: 'gu' }); i++; continue;
      }
      if (isVowelChar(ch)) {
        raw.push({ t: 'V', s: ch, strong: isStrong(ch), weak: isWeak(ch) });
      } else if (ch === 'y') {
        var prev = lower.charAt(i - 1);
        var isVowelY = (lower.length === 1) || (i === lower.length - 1 && isVowelChar(prev));
        if (isVowelY) raw.push({ t: 'V', s: 'y', strong: false, weak: true, isY: true });
        else raw.push({ t: 'C', s: 'y' });
      } else {
        raw.push({ t: 'C', s: ch });
      }
    }
    // Build nuclei (groups of adjacent vowel units forming diphthongs/triphthongs).
    var nuclei = [];
    var cur = null;
    raw.forEach(function (u) {
      if (u.t === 'V') {
        if (cur && canJoinNucleus(cur, u)) {
          cur.units.push(u);
          cur.end = nuclei.length; // placeholder
        } else {
          cur = { units: [u], start: 0, end: 0 };
          nuclei.push(cur);
        }
      } else {
        cur = null;
      }
    });
    function canJoinNucleus(nuc, u) {
      var us = nuc.units;
      var last = us[us.length - 1];
      // Accented weak vowels (í, ú) and final y never form a rising diphthong as the weak part.
      if (last.isY) return false;
      if (last.strong) {
        // strong + weak (unaccented i/u/ü) => diphthong; strong + strong => hiatus
        return u.weak && (!u.isY || true) && (u.s === 'u' || u.s === 'i' || u.s === 'ü' || u.s === 'y');
      }
      if (last.weak) {
        if (us.length >= 2) {
          // triphthong: weak + strong + weak
          var first = us[0];
          return first.weak && last.strong && u.weak;
        }
        // weak + strong => diphthong; weak + weak => diphthong; accented weak (í/ú) breaks
        if (last.s === 'i' || last.s === 'u' || last.s === 'ü' || last.s === 'y') {
          return u.strong || u.weak;
        }
        return false;
      }
      return false;
    }
    if (!nuclei.length) return word; // no vowel: keep as is
    // positions of vowel units within raw for consonant clustering
    var vIndex = 0;
    var seq = raw.map(function (u, idx) { if (u.t === 'V') { u.vpos = vIndex++; u.ridx = idx; } return u; });
    // each nucleus keeps the raw-unit positions of its vowels
    nuclei.forEach(function (n) { n.pos = n.units.map(function (u) { return u.ridx; }); });
    // Determine consonant onset for each nucleus: consonants between previous nucleus's last vowel and this nucleus's first vowel.
    var syllables = nuclei.map(function (n, idx) {
      var firstV = n.pos[0], lastV = n.pos[n.pos.length - 1];
      var prevLastV = idx === 0 ? -1 : nuclei[idx - 1].pos[nuclei[idx - 1].pos.length - 1];
      var between = [];
      for (var k = prevLastV + 1; k < firstV; k++) if (seq[k].t === 'C') between.push(seq[k].s);
      var onset = [];
      var coda = [];
      if (idx === 0) {
        onset = between.slice();
      } else if (between.length === 0) {
        onset = [];
      } else if (between.length === 1) {
        onset = between;
      } else if (between.length === 2) {
        if (INSEPARABLE[between[0] + between[1]]) onset = between;
        else { coda = [between[0]]; onset = [between[1]]; }
      } else {
        var a = between[between.length - 2], b = between[between.length - 1];
        if (INSEPARABLE[a + b]) {
          coda = between.slice(0, between.length - 2);
          onset = between.slice(between.length - 2);
        } else {
          coda = between.slice(0, between.length - 1);
          onset = between.slice(between.length - 1);
        }
      }
      var text = between.filter(function (c) { return idx === 0 || onset.indexOf(c) !== -1; }).join('');
      // simpler: reconstruct text from units: previous coda appended to previous syllable later
      var unitsText = '';
      for (var j = firstV; j <= lastV; j++) unitsText += seq[j].s;
      return { onset: onset.join(''), core: unitsText, codaUnits: idx < nuclei.length - 1 ? [] : [] };
    });
    // Attach coda consonants (between clusters that belong to preceding syllable).
    for (var ni = 0; ni < nuclei.length - 1; ni++) {
      var nextN = nuclei[ni + 1];
      var prevLast = nuclei[ni].pos[nuclei[ni].pos.length - 1];
      var nextFirst = nextN.pos[0];
      var between = [];
      for (var k2 = prevLast + 1; k2 < nextFirst; k2++) if (seq[k2].t === 'C') between.push(seq[k2].s);
      var coda = [];
      if (between.length === 2) {
        if (!INSEPARABLE[between[0] + between[1]]) coda = [between[0]];
      } else if (between.length >= 3) {
        var a2 = between[between.length - 2], b2 = between[between.length - 1];
        if (INSEPARABLE[a2 + b2]) coda = between.slice(0, between.length - 2);
        else coda = between.slice(0, between.length - 1);
      }
      syllables[ni].coda = coda.join('');
      // onset of next syllable is the rest
      var onsetUnits = between.slice(coda.length);
      syllables[ni + 1].onset = onsetUnits.join('');
    }
    // trailing consonants after the last vowel
    var lastN = nuclei[nuclei.length - 1];
    var lastVowelPos = lastN.pos[lastN.pos.length - 1];
    var tail = '';
    for (var t2 = lastVowelPos + 1; t2 < seq.length; t2++) if (seq[t2].t === 'C') tail += seq[t2].s;
    syllables[syllables.length - 1].coda = tail;
    // Reconstruct original casing: lowercase conversion loses case; map back by building
    // from raw unit strings using original substring order is complex, so restore with
    // the original word's casing only when word is all-lowercase/Titlecase; data is lowercase
    // but keep punctuation-free words as given for display quality.
    var outSyllables = syllables.map(function (s) { return s.onset + s.core + (s.coda || ''); });
    // If reconstruction length differs (edge cases), fall back to the plain word.
    if (outSyllables.join('').toLowerCase() !== lower.replace(/[^a-záéíóúüñ]/g, '')) return word;
    // Stress detection
    var stressIdx = -1;
    for (var si = 0; si < nuclei.length; si++) {
      for (var ui = 0; ui < nuclei[si].units.length; ui++) {
        if (ACCENTED.indexOf(nuclei[si].units[ui].s) !== -1) { stressIdx = si; break; }
      }
      if (stressIdx !== -1) break;
    }
    if (stressIdx === -1) {
      if (nuclei.length === 1) stressIdx = 0;
      else {
        var endsVowelNOrS = /[aeiouáéíóúü]$/.test(lower) || /[ns]$/.test(lower);
        stressIdx = endsVowelNOrS ? nuclei.length - 2 : nuclei.length - 1;
      }
    }
    // Preserve original casing of the word when lengths match (characters order identical).
    var plain = lower;
    var originalFlat = word.toLowerCase();
    var parts = [], pos = 0;
    outSyllables.forEach(function (s, idx) {
      // restore original slice casing
      var origSlice = originalFlat.slice(pos, pos + s.length);
      pos += s.length;
      parts.push((idx === stressIdx ? 'ˈ' : '') + (origSlice.length === s.length ? origSlice : s));
    });
    return parts.join('.');
  }

  function pronounce(text) {
    var s = String(text == null ? '' : text).normalize('NFC');
    // Split on runs of Spanish letters; syllabify each; keep separators/punctuation intact.
    return s.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g, function (w) { return syllabifyWord(w); });
  }

  /* ---------------- Input rules ---------------- */
  function normalize(raw, opts) {
    var s = String(raw == null ? '' : raw).normalize('NFC');
    if (!(opts && opts.trim === false)) s = s.trim();
    // Case-insensitive comparison; accents (á é í ó ú ü) and ñ stay significant.
    return s.toLowerCase();
  }
  // Shared comparison rules for Spanish answers (also documented in runtime.js
  // and tests/test_word_judge_rules.js):
  //   * case is ignored (SÍ = sí), including for charEquals (the old charEquals
  //     was case-sensitive and disagreed with matches);
  //   * accents, ü and ñ are significant and never stripped (sí ≠ si, año ≠ ano);
  //   * typographic apostrophes / common hyphens are unified with ' and -;
  //   * whitespace runs collapse to one ASCII space and are trimmed; internal
  //     space stays significant (buenos días needs its space).
  //   * optional spellings (e.g. sólo/solo) can be supplied as accepted variants.
  var APOSTROPHES_RE = /[\u2018\u2019\u02BC\u2032]/g;
  var HYPHENS_RE = /[\u2010\u2011\u2012\u2013\u2014\u2212]/g;
  function canonTypography(s) {
    return s.replace(APOSTROPHES_RE, "'").replace(HYPHENS_RE, '-');
  }
  function foldAnswer(input) {
    var s = String(input == null ? '' : input).normalize('NFC');
    return canonTypography(s).toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function matches(input, target) {
    var x = foldAnswer(input), y = foldAnswer(target);
    return x !== '' && x === y;
  }
  function singleUnit(a) {
    var s = String(a == null ? '' : a);
    if (/^\s+$/.test(s)) return ' ';
    return canonTypography(s.normalize('NFC')).toLowerCase();
  }
  function charEquals(a, b) { return singleUnit(a) === singleUnit(b); }

  /* ---------------- Tokens (highlight headword occurrences, Spanish letters) ---------------- */
  var SP_LETTER = /[a-záéíóúüñ]/i;
  function tokenize(text, headword) {
    var src = String(text == null ? '' : text), hw = String(headword || '').normalize('NFC');
    if (!hw) return [{ text: src, word: false, matched: false }];
    var srcN = src.normalize('NFC');
    var lowerSrc = srcN.toLowerCase(), lowerHw = hw.toLowerCase();
    var out = [], last = 0, from = 0;
    while (from <= lowerSrc.length - lowerHw.length) {
      var at = lowerSrc.indexOf(lowerHw, from);
      if (at === -1) break;
      var before = at > 0 ? srcN.charAt(at - 1) : '';
      var after = at + lowerHw.length < srcN.length ? srcN.charAt(at + lowerHw.length) : '';
      var boundaryOk = !(before && SP_LETTER.test(before)) && !(after && SP_LETTER.test(after));
      if (!boundaryOk) { from = at + 1; continue; }
      if (at > last) out.push({ text: srcN.slice(last, at), word: false, matched: false });
      out.push({ text: srcN.slice(at, at + lowerHw.length), word: true, matched: true });
      last = at + lowerHw.length;
      from = last;
    }
    if (last < srcN.length) out.push({ text: srcN.slice(last), word: false, matched: false });
    if (!out.length) return [{ text: srcN, word: false, matched: false }];
    return out;
  }
  function cleanLookupWord(s) {
    return String(s == null ? '' : s).normalize('NFC').trim().toLowerCase();
  }

  /* ---------------- Theme: flamenco fan, sun & orange blossom ---------------- */
  var FAN =
    '<path d="M12 21 3.4 9.2A10 10 0 0 1 20.6 9.2z"/>' +
    '<path d="M12 21V8.3M12 21 7.4 9.4M12 21l4.6-11.6M12 21l-7.2-8.9M12 21l7.2-8.9"/>' +
    '<path d="M3.9 14.9a10 10 0 0 0 16.2 0"/>';
  var SUN_DISC = '<circle cx="17.8" cy="5.6" r="2.4" class="es-sun"/>';
  var BLOSSOM = '<g class="es-blossom"><circle cx="6.2" cy="5.4" r="1.5"/><circle cx="8.9" cy="3.6" r="1.5"/><circle cx="9.6" cy="6.6" r="1.5"/><circle cx="7.2" cy="8.2" r="1.5"/><circle cx="7.8" cy="5.9" r="1.1" class="es-sun"/></g>';
  var OLIVE = '<path d="M4 20c2-5 5-8.5 10-10.5M6.4 16.3c2.2-.5 4.3.6 5.7 2.2M9.2 12.6c1.2-2.2 3.4-3.4 6-3.4" /><ellipse cx="11.4" cy="17.4" rx="1.9" ry=".85" transform="rotate(-35 11.4 17.4)" class="es-sun"/><ellipse cx="13.6" cy="11.5" rx="1.9" ry=".85" transform="rotate(-35 13.6 11.5)" class="es-sun"/>';

  function svg(body, extraClass) {
    return '<svg class="es-motif ' + (extraClass || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  var ICONS = {
    default: svg(SUN_DISC + FAN),
    emblem: svg(SUN_DISC + FAN),
    learning: svg(
      '<path d="M12 6.2C9.2 4.7 6 4.6 3 5.5v13c3-.9 6.2-.8 9 .6 2.8-1.4 6-1.5 9-.6v-13c-3-.9-6.2-.8-9 .5Z"/>' +
      '<path d="M12 6.2v12.9M6 9c1.3-.2 2.5 0 3.7.5M14.3 9.5c1.2-.5 2.4-.7 3.7-.5"/>' + SUN_DISC
    ),
    today: svg(
      '<path d="M4.2 20.5V11a7.8 7.8 0 0 1 15.6 0v9.5"/>' +
      '<path d="M8.4 20.5v-7.7a3.6 3.6 0 0 1 7.2 0v7.7M2.5 20.5h19"/>' +
      '<circle cx="12" cy="4.2" r="1.7" class="es-sun"/><path d="M12 2v-.9M8.4 2.9 7.7 2M15.6 2.9l.7-.9"/>'
    ),
    pack: svg(
      '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="3.2" stroke-width="1.1" opacity=".6"/>' +
      '<path d="M7 7.2 17 16.8M17 7.2 7 16.8M12 3.6v16.8M3.6 12h16.8" stroke-width=".75" opacity=".45"/>' +
      '<circle cx="12" cy="12" r="4.9" class="es-sun" stroke="none"/>' +
      '<path d="M12 16.6 8.1 11.2A4.9 4.9 0 0 1 15.9 11.2Z"/>'
    ),
    review: svg(
      '<path d="M19.4 15.2A8.3 8.3 0 1 1 9.2 4.4a6.7 6.7 0 0 0 10.2 10.8Z" class="es-sun"/>' +
      '<path d="M4.7 19.8 9.3 14.9M5 16.5l1.6 1.1M7.1 17.2l1.8-1.1"/>'
    ),
    practice: svg(
      '<path d="M15.8 2.8c2.3 1 3.6 3.1 3.1 5.5-.4 2-1.9 3.2-3.3 4.2-1 .8-1.5 2-1.7 3.3l-.4 3.4H8.6l-.3-5.8c-.1-1.5-1-2.6-1.2-4.4-.3-2.6 1-4.9 3.4-5.9 1.8-.8 3.5-.8 5.3-.3Z"/>' +
      '<circle cx="11.5" cy="7.6" r="1.5"/>' +
      '<path d="M10.8 19.2h4M11.1 22h3.4M18.8 9.2l1.9-1.9M19.2 11.8h2.4"/>'
    ),
    grammar: svg(
      '<path d="M5 4.4h9.6a3.7 3.7 0 0 1 3.7 3.7V20H8.4A3.4 3.4 0 0 1 5 16.6z"/>' +
      '<path d="M5 16.6A3.4 3.4 0 0 1 8.4 13H19M9 8h5M9 10.3h3.4"/>' +
      '<path d="M17.6 1.9 20 4.3 15.3 9l-2.4-.1.1-2.5z" class="es-sun" fill="currentColor" stroke="none" opacity=".9"/>'
    ),
    reading: svg(
      '<path d="M12 6.2C9.3 4.8 6 4.6 3 5.6v13.2c3-1 6.3-.8 9 .6 2.7-1.4 6-1.6 9-.6V5.6c-3-1-6.3-.8-9 .6Z"/>' +
      '<path d="M12 6.2v13.2M6 9.2c1.3-.2 2.5 0 3.7.5M14.3 9.7c1.2-.5 2.4-.7 3.7-.5M6.4 12.8c1.1-.1 2.1.1 2.9.5"/>' + BLOSSOM
    ),
    listening: svg(
      '<path d="M4 10v4M8 6.5v11M12 8.5v7M16 4.8v14.4M20 9v6"/>' +
      '<circle cx="12" cy="12" r="10" stroke-width=".8" opacity=".45"/>'
    ),
    ai: svg(
      SUN_DISC +
      '<path d="M12 21 4.2 10.6A9.2 9.2 0 0 1 19.8 10.6z"/>' +
      '<path d="M12 21V9.6M12 21l-4-10.1M12 21l4-10.1"/>' +
      '<path d="M3.2 2.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" class="es-sun" fill="currentColor" stroke="none"/>'
    )
  };

  var BACKDROP =
    '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" fill="none" stroke="none">' +
      '<defs>' +
        '<radialGradient id="esSun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f2a43c" stop-opacity=".30"/><stop offset=".7" stop-color="#f6c26b" stop-opacity=".14"/><stop offset="1" stop-color="#f6c26b" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="esDusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c0483f" stop-opacity="0"/><stop offset="1" stop-color="#8f2f45" stop-opacity=".14"/></linearGradient>' +
      '</defs>' +
      '<circle cx="1120" cy="215" r="260" fill="url(#esSun)"/>' +
      '<g stroke="#c8782a" stroke-opacity=".22" stroke-width="7" stroke-linecap="round">' +
        '<circle cx="1120" cy="215" r="118"/>' +
        '<path d="M1120 62v46M1120 322v46M967 215h46M1227 215h46M1012 107l32 32M1196 291l32 32M1228 107l-32 32M1044 291l-32 32"/>' +
      '</g>' +
      '<g stroke="#9b3344" stroke-opacity=".20" stroke-width="10" stroke-linecap="round">' +
        '<path d="M60 632h340M60 632v-72a58 58 0 0 1 116 0v72M208 632v-72a58 58 0 0 1 116 0v72"/>' +
        '<path d="M742 640h330M742 640v-64a54 54 0 0 1 108 0v64M892 640v-64a54 54 0 0 1 108 0v64"/>' +
        '<path d="M960 660V330h46V212l32-28 32 28v118h46v330M1031 262h14M1031 304h14M1031 346h14"/>' +
      '</g>' +
      '<g stroke="#1f7a78" stroke-opacity=".18" stroke-width="3">' +
        '<path d="M0 826h1440M0 858h1440"/>' +
        '<path id="esTile" d="M0 842l24-16 24 16-24 16zM48 842l24-16 24 16-24 16zM96 842l24-16 24 16-24 16zM144 842l24-16 24 16-24 16zM192 842l24-16 24 16-24 16zM240 842l24-16 24 16-24 16z"/>' +
        '<use href="#esTile" x="288"/><use href="#esTile" x="576"/><use href="#esTile" x="864"/><use href="#esTile" x="1152"/>' +
      '</g>' +
      '<g fill="#c8782a" fill-opacity=".20">' +
        '<ellipse cx="1348" cy="96" rx="14" ry="6" transform="rotate(-35 1348 96)"/><ellipse cx="1392" cy="140" rx="12" ry="5" transform="rotate(25 1392 140)"/>' +
        '<ellipse cx="1300" cy="176" rx="12" ry="5" transform="rotate(-60 1300 176)"/><ellipse cx="1400" cy="206" rx="10" ry="4" transform="rotate(40 1400 206)"/>' +
        '<ellipse cx="120" cy="120" rx="12" ry="5" transform="rotate(-30 120 120)"/><ellipse cx="172" cy="90" rx="10" ry="4" transform="rotate(20 172 90)"/>' +
      '</g>' +
      '<g fill="#b3443c" fill-opacity=".22">' +
        '<circle cx="1322" cy="72" r="5"/><circle cx="1345" cy="58" r="5"/><circle cx="1363" cy="82" r="5"/><circle cx="1338" cy="96" r="5"/><circle cx="1342" cy="78" r="3.2" fill="#e9a23b"/>' +
        '<circle cx="168" cy="150" r="4.4"/><circle cx="186" cy="140" r="4.4"/><circle cx="198" cy="160" r="4.4"/><circle cx="178" cy="168" r="4.4"/><circle cx="182" cy="154" r="2.8" fill="#e9a23b"/>' +
      '</g>' +
      '<g stroke="#5f7a3a" stroke-opacity=".17" stroke-width="3" stroke-linecap="round">' +
        '<path d="M1310 450c40 30 84 40 130 28M1318 462c26-22 56-34 92-34"/>' +
        '<path d="M1310 450c36 14 68 36 92 64M1300 530c36-8 74-2 106 18"/>' +
      '</g>' +
      '<rect x="0" y="700" width="1440" height="200" fill="url(#esDusk)"/>' +
    '</svg>';

  var PETAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2c3.4-1.6 6.4-3.6 5.6-5.4-.7-1.5-3.1-.8-4.1.9C13.5-3.2 11-4 10-2.7c-1.1 1.5.1 4 2 5.9Z" fill="currentColor"/><circle cx="12" cy="4" r="2.1" fill="#e9a23b" opacity=".85"/></svg>';

  /* ---------------- Adapter ---------------- */
  function build(data) {
    var groups = data.vocabulary || [];
    var books = [], words = {};
    var allWords = [];
    groups.forEach(function (g) {
      (g.words || []).forEach(function (x) {
        var pron = pronounce(x.text);
        var ipa = typeof x.ipa === 'string' && x.ipa ? x.ipa : '';
        var hasForms = x.forms && Object.keys(x.forms).length > 0;
        var formsKind = x.formsKind || (hasForms ? 'forms' : (x.pos === 'noun' ? 'noun' : (x.pos === 'adv' || x.pos === 'prep' || x.pos === 'conj' || x.pos === 'interj' || x.pos === 'other') ? 'other' : 'pending'));
        var formsNote = x.formsNote || (hasForms ? '' : (formsKind === 'noun' ? '名词无活用' : formsKind === 'other' ? '该词性无活用' : '活用：未收录（待补）'));
        var item = {
          w: x.text, uk: ipa || pron, us: '', m: x.zh || '释义未收录',
          pos: x.pos || 'other', lv: x.lv || '入门',
          extra: {
            ex: Array.isArray(x.ex) ? x.ex : [],
            ph: Array.isArray(x.ph) ? x.ph : [], syn: Array.isArray(x.syn) ? x.syn : [],
            forms: hasForms ? x.forms : null, pitch: Array.isArray(x.pitch) ? x.pitch : [],
            means: Array.isArray(x.means) && x.means.length ? x.means : null,
            kana: '', posDetail: [], exampleEn: x.en || '',
            formsKind: formsKind, formsNote: formsNote, formsProvenance: x.formsProvenance || '',
            pitchSource: x.pitchSource || '', synSource: x.synSource || '', phKind: x.phKind || '',
            provenance: x.provenance || '来源与许可见「特别鸣谢」。'
          }
        };
        allWords.push(item);
      });
    });
    var byText = {};
    allWords.forEach(function (w) { byText[w.w] = w; });
    /* 课程短语也是可学习的词条，归入每一本词书的总词表；不改动原词条顺序。
       原「短语 / 短句」页继续读取 content.phrases，不受这里影响。 */
    var phraseItems = [];
    var phraseKeys = {};
    allWords.forEach(function (w) { phraseKeys[String(w.w).trim().toLowerCase()] = true; });
    (Array.isArray(data.phrases) ? data.phrases : []).forEach(function (x, i) {
      var text = String(x && x.text || '').trim();
      var zh = String(x && x.zh || '').trim();
      var key = text.toLowerCase();
      if (!text || !zh || phraseKeys[key]) return;
      phraseKeys[key] = true;
      var means = [['短语', zh]];
      if (x.tip) means.push(['用法提示', String(x.tip)]);
      phraseItems[i] = {
        w: text, uk: pronounce(text), us: '', m: zh, pos: 'phrase', lv: x.level || '入门',
        extra: {
          ex: [], ph: [], syn: [], forms: null, pitch: [], means: means,
          kana: '', posDetail: [], exampleEn: x.en || '', formsKind: 'other', formsNote: '该词性无活用',
          formsProvenance: '', pitchSource: '', synSource: '', phKind: '',
          provenance: '来源：DeepSpace 西班牙语课程短语。'
        }
      };
    });
    var allPhraseIndices = Object.keys(phraseItems).map(Number);
    var shortNames = { 'es-starter': '西语 A1', 'es-foundation': '西语 A2', 'es-practical': '西语 B1', 'es-advanced': '西语高频词汇（一）', 'es-master': '西语高频词汇（二）', 'es-all': '西语 A1–B1' };
    (data.books || []).forEach(function (b) {
      var picked = [];
      var ids = b.filters && b.filters.vocab_groups;
      if (ids === 'all') groups.forEach(function (g) { picked = picked.concat(g.words || []); });
      else if (Array.isArray(ids)) ids.forEach(function (i) { if (groups[i]) picked = picked.concat(groups[i].words || []); });
      words[b.id] = picked.map(function (x) { return byText[x.text]; }).filter(Boolean);
      var phraseFilter = b.filters && b.filters.phrases;
      var phrasePicks = Array.isArray(phraseFilter) && phraseFilter.length ? phraseFilter : allPhraseIndices;
      var usedPhrases = {};
      phrasePicks.forEach(function (i) {
        if (usedPhrases[i] || !phraseItems[i]) return;
        usedPhrases[i] = true;
        words[b.id].push(phraseItems[i]);
      });
      var isExtension = b.kind === 'extension' || b.id === 'es-all';
      books.push({
        id: b.id, name: b.title, shortName: shortNames[b.id] || b.title,
        cat: b.stage || '西语课程', desc: b.desc || b.title, total: words[b.id].length,
        kind: isExtension ? 'extension' : 'book', kindLabel: isExtension ? '拓展' : '教材',
        isBook: !isExtension, isExtension: isExtension, vocabOnly: !!b.vocabOnly
      });
    });
    if (!books.length) {
      words['es-all'] = allWords.slice();
      books.push({ id: 'es-all', name: '西语 A1–B1', shortName: '西语 A1–B1', cat: 'A1–B1', desc: '西语课程全部词汇', total: allWords.length, kind: 'extension', kindLabel: '拓展', isBook: false, isExtension: true });
    }
    function pickIndices(all, filter, prefix) {
      var picked = [];
      if (filter === 'all') picked = all.map(function (_, i) { return i; });
      else if (Array.isArray(filter)) picked = filter.slice();
      return picked.filter(function (i) { return i >= 0 && i < all.length; }).map(function (i) {
        var src = all[i];
        var item = Object.assign({ id: prefix + '-' + i, sourceIndex: i, reviewed: false, source: 'builtin_original' }, src);
        if (prefix === 'g' && src.quiz) {
          item.quiz = Object.assign({}, src.quiz, { type: 'choice', prompt: src.quiz.question, answerNumber: src.quiz.answer });
        }
        if (prefix === 'r' && src.question) {
          item.question = Object.assign({}, src.question, { type: 'choice', answerNumber: src.question.answer });
        }
        return item;
      });
    }
    var grammarAll = pickIndices(data.grammar || [], 'all', 'g');
    var readingsAll = pickIndices(data.readings || [], 'all', 'r');
    var grammarBooks = [], readingBooks = [];
    (data.books || []).forEach(function (b) {
      if (b.vocabOnly) return;
      grammarBooks.push({ id: b.id, name: b.title, stage: b.stage || '西语课程', desc: b.desc || '', topics: pickIndices(data.grammar || [], b.filters && b.filters.grammar, 'g') });
      readingBooks.push({ id: b.id, name: b.title, stage: b.stage || '西语课程', desc: b.desc || '', articles: pickIndices(data.readings || [], b.filters && b.filters.readings, 'r') });
    });

    /* Reading-page click lookup consumes content.groups[].words directly and expects
     * roman / example / extra.* fields on each record. The raw content bundle stores
     * ex + means and no precomputed reading, so map the contract here (owned adapter).
     * Rule-derived syllables are labelled as such in the reading provenance text. */
    function withSentenceCase(rec) {
      /* Shared reading-page lookup/tokenizer matches dictionary keys case-sensitively.
       * Spanish lemmas are lowercase but sentences start with a capital letter
       * (e.g. "Cada sábado..."), so expose a same-record sentence-case alias while
       * keeping the display form and provenance identical. No new content is invented. */
      var t = rec.text || '';
      var first = t.charAt(0);
      if (first < 'a' || first > 'z') return [];
      var alias = Object.assign({}, rec, { text: first.toUpperCase() + t.slice(1), canonical: t });
      return [alias];
    }
    var readingGroups = groups.map(function (g) {
      return {
        group: g.group,
        words: (g.words || []).reduce(function (acc, x) {
          var pron = pronounce(x.text);
          var pos = x.pos || 'other';
          var hasForms = x.forms && Object.keys(x.forms).length > 0;
          var formsKind = x.formsKind || (hasForms ? 'forms' : (pos === 'noun' ? 'noun' : (pos === 'adv' || pos === 'prep' || pos === 'conj' || pos === 'interj' || pos === 'other') ? 'other' : 'pending'));
          var formsNote = x.formsNote || (hasForms ? '' : (formsKind === 'noun' ? '名词无活用' : formsKind === 'other' ? '该词性无活用' : '活用：未收录（待补）'));
          var ex = Array.isArray(x.ex) && x.ex.length ? x.ex[0] : null;
          var rec = {
            text: x.text, zh: x.zh || '', pos: pos, lv: x.lv || '', en: x.en || '',
            roman: (typeof x.ipa === 'string' && x.ipa) ? x.ipa : pron,
            example: ex && ex[0] ? ex[0] : '', example_zh: ex && ex[1] ? ex[1] : '',
            means: Array.isArray(x.means) ? x.means.slice() : [],
            extra: {
              means: Array.isArray(x.means) ? x.means.slice() : [],
              ph: Array.isArray(x.ph) ? x.ph.slice() : [], syn: Array.isArray(x.syn) ? x.syn.slice() : [],
              pitch: Array.isArray(x.pitch) ? x.pitch.slice() : [], forms: hasForms ? x.forms : null,
              kana: '', posDetail: [],
              formsKind: formsKind, formsNote: formsNote, formsProvenance: x.formsProvenance || '',
              pitchSource: x.pitchSource || '', synSource: x.synSource || ''
            },
            provenance: x.provenance || ''
          };
          acc.push(rec);
          withSentenceCase(rec).forEach(function (a) { acc.push(a); });
          return acc;
        }, [])
      };
    });

    var POS_LABELS = {
      noun: '名词', verb: '动词', adj: '形容词', adv: '副词', pron: '代词/限定词', num: '数词',
      interj: '感叹词', conj: '连词', prep: '介词', art: '冠词', phrase: '短语/表达', abbr: '缩写', other: '其他'
    };
    var POS_COLORS = {};
    Object.keys(POS_LABELS).forEach(function (k) {
      POS_COLORS[k] = k === 'noun' ? 'var(--pos-noun)' : k === 'verb' ? 'var(--pos-verb)' : k === 'adj' ? 'var(--pos-adj)' : 'var(--brand)';
    });
    var ORDER = ['noun', 'verb', 'adj', 'adv', 'pron', 'num', 'interj', 'conj', 'prep', 'art', 'phrase', 'abbr', 'other'];

    return {
      language: 'es', displayName: 'Español', nativeName: 'Español', direction: 'ltr',
      license: data.licenses || { dataset: 'Tatoeba CC BY 2.0 FR + curriculum CC BY 4.0' },
      labels: {
        title: '西班牙语', bookPicker: '选择学习内容', today: '今日学习', practice: '练习',
        posMissing: '词性：未收录', posShort: '其他',
        missingExt: '本词条暂无可追溯来源的扩展内容；仅展示已收录来源的信息。',
        missingEx: '例句：未收录', missingPh: '短语：未收录', missingSyn: '近义词：未收录',
        formsTitle: '词形变化', synonyms: '近义词', pitch: '音调',
        missingMeaning: '释义未收录', translationMissing: '该句暂无可靠中文译文',
        explicitMissing: false,
        spellingInputAria: '西班牙语拼写输入框，请用真实键盘与系统输入法输入，注意重音字母与 ñ',
        composingHint: '输入法合成中…确认上屏后自动判定，合成期间不会判错',
        spellInputHint: '请用真实键盘或系统输入法输入西班牙语词条，确认上屏后自动判定',
        spellActionHint: '直接用真实键盘或系统输入法输入，确认上屏后自动判定',
        spellPrompt: '中 → 西 · 用真实键盘或系统输入法输入',
        spellPromptLong: '听音 + 看中文，用真实键盘或系统输入法写出西班牙语',
        translateBadge: '西 → 中', spellBadge: '中 → 西',
        translatePrompt: '西 → 中 · 选中后立即显示对错与答案',
        translateDesc: '看西班牙语词条，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
        spellDesc: '看中文释义（可听读音），用真实键盘或系统输入法写出西班牙语词条，注意保留重音字母与 ñ；合成期间不会判错，确认上屏后自动判定。',
        translateShort: '西 → 中，4 选 1，选中即显示答案。',
        spellShort: '中 → 西，使用真实键盘或系统输入法输入。',
        spellingTarget: '西班牙语', searchPlaceholder: '搜索西班牙语词条、音节读音或中文…',
        bookLibraryNote: '词书来自开放许可西语课程词库；来源与许可见「特别鸣谢」。',
    phrasesTitle: '短语 / 短句',
        wordCardPhonTitle: '读音（IPA 或规则推导音节） + 点读',
        wordCardPhonNote: '音标与规则推导音节仅作读音提示；点读使用浏览器 es-ES 语音。',
        phoneticNote: 'IPA 来自 Kaikki.org / Wiktionary；无 IPA 的词条显示规则推导音节（非 IPA）；点读使用系统 es-ES 语音。',
        spellWrong: '下划线处有误，请按 Backspace 修改', wrongHint: '下划线处有误，请按 Backspace 修改',
        correct: '拼写正确', wrong: '拼写有误', source: '内容来源',
        autoPronounce: false,
        grammar: {
          title: '语法学习', sub: '按词书循序渐进：先读讲解与例句，再做即时巩固。',
          shelf: '语法书架', shelfSub: '与单词、阅读共用当前西语词书。',
          open: '进入词书', current: '当前词书', topics: '知识点', lessons: '条语法', viewed: '已看', learned: '已学', wrong: '错题', unlearned: '未学',
          lesson: '讲解', examples: '例 句', quiz: '即时巩固', answerHint: '请选择一个答案', submit: '提交答案', next: '下一题', finish: '完成练习',
          correct: '回答正确', wrongAns: '回答有误', answer: '正确答案', explain: '解析', source: '内容来源',
          licensed: '项目开放许可西语课程资料 · CC BY 4.0',
          missingBlock: '该内容块尚未收录', unsupported: '当前版本暂不支持此题型', noOptions: '选项未收录',
          today: '今日练习', review: '到期复习', free: '自由练习', wrongBook: '错题重练', start: '开始练习', startToday: '开始今日练习', startReview: '复习到期知识点', startWrong: '重练错题', startFree: '自由练习全部',
          practice: '练习', backBook: '返回词书', exit: '退出练习', progress: '第 {a} / {b} 题',
          leaveTitle: '练习还在进行中', leaveText: '现在离开会保留作答进度，回来可从当前题继续。', leaveStay: '继续练习', leaveConfirm: '确认离开',
          summary: '练习小结', accuracy: '正确率', answered: '已答', correctCount: '答对', learnedTotal: '累计已学', wrongThisRound: '本轮错题', allCorrect: '全部答对', retryWrong: '重练本轮错题', backToBook: '回到词书', noWrong: '本轮没有错题。',
          emptyTitle: '这里暂时空着', emptyToday: '今天的语法练习已经完成。', emptyReview: '目前没有到期需要复习的语法点。', emptyWrong: '还没有错题，先去词书里看一课吧。', emptyFree: '当前词书暂无可练习内容。',
          freePick: '选择要练习的知识点', selectAll: '全选', clearAll: '清空', selected: '已选 {n} 项', startedFree: '开始自由练习', noSelect: '请至少选择一个知识点',
          todayRule: '今日新学按目录顺序取前 {n} 个未学知识点；已学完成练题后自动标记。', todayDone: '今日已完成',
          dueRule: '已学且到期（间隔 1 / 3 / 7 天，之后逐步拉长）的知识点。', wrongRule: '所有答错过的知识点都在这里，答对一次重练后可移出。',
          status: '状态', markLearned: '标记已学', unmark: '取消已学', markTip: '手动标记不会覆盖你的练习记录。', manual: '手动', auto: '练习',
          view: '已看', none: '未学', contentNote: '来源与许可请看「全局设置 → 特别鸣谢」。',
          ariaNav: '西班牙语语法导航', ariaShelf: '语法书架', ariaTopics: '知识点目录'
        },
        reading: {
          title: '阅读', sub: '选一篇短文，听读、点词、选句解析，再用一道理解题检查理解。',
          shelf: '阅读书架', shelfSub: '与单词、语法共用当前西语词书。',
          open: '开始阅读', articles: '篇阅读', article: '文章', sentences: '句', minutes: '约 {n} 分钟',
          original: '原文', bilingual: '双语', translation: '译文', fontSize: '字号', small: '小', medium: '中', large: '大',
          playAll: '朗读全文', playSelected: '朗读所选', pause: '暂停', resume: '继续', stop: '停止', listen: '朗读这句话', selectedCount: '已选 {n} 句', clearSel: '取消选择',
          parse: '解析这句话', parsing: '正在解析这句话…', parseTitle: '句子解析', parseHint: '点击任意句子，或选择多句后逐句查看译文与结构提示。', translationLabel: '译文', structure: '结构', points: '知识点', evidence: '原句定位',
          structureNote: '西班牙语陈述句通常为“主语 + 谓语 + 宾语”语序，名词与形容词需保持性数一致；这里是规则提示，不是逐词语法标注。',
          pointsNote: '规则提示：结合变位动词、性数一致与标点（¿ ¡ ñ 重音符号）理解句意，具体用法请以词书和教师讲解为准。',
          ruleTipSource: '自动规则提示', builtin: '项目原创内容', unreviewed: '开放许可',
          translationPending: '译文未收录', noTranslation: '这一页暂无译文', missingExplain: '解析未收录',
          lookup: '点词查看', lookupLoading: '查询中…', lookupMissing: '未收录', lookupFail: '查词失败，请稍后再试',
          lookupHint: '点击原文中的词语，查看读音、词性与释义。',
          lookupSource: '词条来源与许可见「特别鸣谢」。',
          close: '关闭', lookupTitle: '词语卡片', reading: '读音', meaning: '释义', pos: '词性', forms: '词形变化', examples: '例句', lookupNoWord: '未找到对应词条（未收录）',
          comprehension: '理解题', submitAnswer: '提交答案', answerHint: '选好后提交，立即查看正误、正确答案与原句依据', correct: '回答正确', wrongAns: '回答有误', correctAnswer: '正确答案', evidenceTitle: '依据定位', explain: '解析', retryQuestion: '再答一次', nextArticle: '下一篇', prevArticle: '上一篇', backShelf: '返回阅读书架', questionMissing: '本篇理解题未收录', optionsMissing: '选项未收录',
          answeredState: '已答对', wrongState: '待复习', unreadState: '未读', reviewedState: '已读', progress: '已读 {a} / {b}',
          vocabBack: '{n} 个词已加入复习词本', vocabSaved: '加入生词本', vocabSavedDone: '已加入生词本', wrongBack: '理解题已回流错题，可在阅读页再次重练',
          stopOnLeave: '离开本页会停止正在播放的朗读。', audioFallback: '系统朗读不可用时请检查声音输出与 es-ES 语音；页面不会改用英语语音。',
          source: '内容来源', licensed: '项目开放许可西语阅读资料 · CC BY 4.0',
          emptyTitle: '这篇阅读暂未收录', emptyBody: '当前词书下暂时没有可用文章。', ariaShelf: '阅读书架', ariaArticleList: '文章目录', ariaTools: '阅读工具栏', ariaText: '文章正文'
        }
      },
      pos: { labels: POS_LABELS, colors: POS_COLORS, order: ORDER },
      levels: { '入门': 1, '基础': 2, '进阶': 3, '拓展一': 4, '拓展二': 5 },
      phonetics: {
        modes: ['uk'], variants: [{ key: 'uk', tag: 'es-ES', short: '读', speechLabel: '西班牙语读音' }],
        variantLabels: { uk: '读音' }, modeLabels: { uk: '西班牙语读音' }, missingLabel: '未收录',
        isRomanization: false
      },
      forms: {
        labels: [['v_pres', '陈述式现在时'], ['v_pret', '简单过去时'], ['v_imp', '过去未完成时'], ['v_fut', '将来未完成时'], ['v_subj', '虚拟式现在时'], ['v_impv', '命令式'], ['v_nonfinite', '分词与副动词'], ['feminine', '阴性'], ['plural', '复数'], ['comparative', '比较级'], ['superlative', '最高级']],
        generated: function () { return []; }
      },
      tokens: {
        variants: function (headword) { return new Set(headword ? [String(headword).toLowerCase()] : []); },
        phraseKey: function (text) {
          return (foldAnswer(text).match(/[a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00fc\u00f1]+/g) || []).join(' ');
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
        cleanLookupWord: cleanLookupWord
      },
      input: {
        nativeTextInput: true, overlay: true, acceptsComposition: true,
        normalize: normalize, fold: foldAnswer, matches: matches, charEquals: charEquals, analyze: null
      },
      speech: { defaultTag: 'es-ES', sentenceTag: 'es-ES', voiceHint: 'es' },
      activity: { language: 'es', label: '西班牙语' },
      runtime: {
        standalone: true, storageKey: 'ds-word-module-es-v1', defaultBook: 'es-starter',
        perDay: 5, reviewTotal: 20, grammarStorageKey: 'ds-grammar-module-es-v1',
        readingStorageKey: 'ds-reading-module-es-v1'
      },
      content: {
        books: books, words: words, allWords: allWords, groups: readingGroups,
        phrases: data.phrases || [], grammar: grammarAll, readings: readingsAll,
        grammarBooks: grammarBooks, readingBooks: readingBooks,
        licenses: data.licenses, stats: data.stats, provenance: data.provenance
      },
      theme: {
        id: 'flamenco-fan', name: '弗拉门戈 · 折扇与橙花',
        iconLabels: {
          default: '折扇与太阳 · 弗拉门戈主题', emblem: '折扇与太阳 · 弗拉门戈主题',
          learning: '基础学习 · 书页与太阳', today: '今日学习 · 安达卢西亚拱门与太阳',
          pack: '今日词卡 · 阿苏莱霍瓷砖与折扇', review: '复习 · 月牙与橄榄枝',
          practice: '自由练习 · 西班牙吉他', grammar: '语法学习 · 书页与羽毛笔',
          reading: '阅读 · 书页与橙花', listening: '听力 · 声波与太阳', ai: 'AI 助手 · 折扇星火'
        },
        icons: ICONS, backdropSvg: BACKDROP,
        petals: [
          { x: 7, delay: 0, size: 10, duration: 26 }, { x: 21, delay: 8, size: 8, duration: 32 },
          { x: 36, delay: 15, size: 9, duration: 29 }, { x: 55, delay: 4, size: 7, duration: 35 },
          { x: 72, delay: 12, size: 10, duration: 30 }, { x: 90, delay: 2, size: 8, duration: 33 }
        ].map(function (p) { return { x: p.x, delay: p.delay, size: p.size, duration: p.duration, svg: PETAL_SVG }; }),
        openingTiers: {
          a: { c1: '#a52a35', c2: '#e07a4f', c3: '#ffe3b8', rim: '#ffd39a', rgb: '165,42,53' },
          b: { c1: '#b8621c', c2: '#f0b04a', c3: '#fff0cf', rim: '#ffe2a8', rgb: '184,98,28' },
          c: { c1: '#1f6f74', c2: '#7fc7c1', c3: '#e6f7f1', rim: '#c9eee6', rgb: '31,111,116' }
        }
      }
    };
  }

  root.DSEsBuildAdapter = build;
  root.DSEsPronounce = pronounce;
  if (typeof root.__DS_ES_CONTENT_B64__ !== 'string') throw new Error('Spanish content bundle is not loaded');
  root.DSEsReady = FW.runtime.decodeGzipJson(root.__DS_ES_CONTENT_B64__).then(function (data) {
    var adapter = build(data);
    FW.languages.register('es', adapter);
    return adapter;
  });
})(typeof window !== 'undefined' ? window : globalThis);
