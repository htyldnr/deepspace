/*
 * DeepSpace shared learning runtime.
 * Language-neutral services used by word/grammar/reading views:
 *  - input judging (grapheme-aware, IME-composition aware)
 *  - compressed content decoding for offline language packs
 *  - theme-icon resolution and a bounded, non-interactive experience layer
 *
 * Language packs supply data and SVG art through the adapter contract.
 * This file intentionally contains no Japanese (or English) business rules.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.DSFramework) root.DSFramework.runtime = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var UUID = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'ja-pack';
  // A code-point fallback is used when Intl.Segmenter is unavailable. Never split
  // UTF-16 surrogate pairs, otherwise emoji/rare kanji occupy two visual slots.
  function units(text, lang) {
    var s = String(text == null ? '' : text);
    if (s === '') return [];
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        var seg = new Intl.Segmenter(lang || 'und', { granularity: 'grapheme' });
        return Array.from(seg.segment(s), function (x) { return x.segment; });
      }
    } catch (e) {}
    return Array.from(s);
  }

  // ---------------------------------------------------------------------------
  // Shared input-judging contract (every language goes through this judge)
  // ---------------------------------------------------------------------------
  // The language adapter owns its comparison rules through `adapter.input`:
  //   normalize(value, opts)  display normalisation (NFC, typographic
  //                           apostrophes, NBSP handling, case policy); trims
  //                           unless opts.trim === false.
  //   fold(value)             comparison form: adapter normalisation (without
  //                           trimming), language case folding, whitespace runs
  //                           collapsed to one ASCII space, trimmed.
  //   charEquals(a, b)        one-grapheme version of `fold` (whitespace -> ' ').
  //   matches(a, b)           true iff fold(a) is non-empty and equals fold(b).
  // The judge composes those primitives so partial marking, completion and
  // matches() can never disagree:
  //   * Only equivalent typographic punctuation is unified (curly/straight
  //     apostrophes, common hyphens). Punctuation, hyphens and apostrophes are
  //     never stripped. No language strips accents, folds ß to ss, or applies
  //     NFKC / kana folding (ja / ko stay strict about kana, width and case).
  //   * displayForm(value) = adapter display normalisation, then each
  //     whitespace run collapsed to one ASCII space, then trim. It keeps the
  //     user's letters (and case where the adapter's normalize keeps case).
  //     `typed` is this form, so units(analysis.typed) === typedUnits.
  //   * Outer whitespace and whitespace runs are never errors; internal single
  //     spaces stay significant (multi-word answers need them).
  //   * While composing: text is not trimmed/folded, nothing is wrong, never
  //     complete.
  //
  // analyze(raw, target[, optionsOrVariants])
  //   options: { composing?: boolean, variants?: string[] }
  //   A third argument that is an array is shorthand for { variants }.
  //   `variants` are accepted alternative answers (e.g. ['color'] for
  //   'colour'); each is judged by exactly the same rule as the target; empty
  //   entries and duplicates are ignored. Completion requires the whole input
  //   to equal the target or one variant after fold.
  //   Result: units (candidate display graphemes), typedUnits (normalised user
  //   graphemes), typed (display form of the input), target (display form of
  //   the candidate used), error (wrong slot or tooLong), complete,
  //   errorIndexes (0-based wrong slots, aligned 1:1 with units/typedUnits),
  //   tooLong (input has more graphemes than the used candidate), composing,
  //   accepted (original string of the matched target/variant, else null).
  //   On completion units/typedUnits align, errorIndexes=[], tooLong=false.
  //   When incomplete, the closest candidate supplies target/units: fewest
  //   wrong slots, then fewest extra graphemes, then fewest missing graphemes,
  //   then declaration order. Empty/whitespace-only input never completes and
  //   always shows the primary target (first candidate), with no errors.
  // matches(raw, target[, optionsOrVariants]) === analyze(...).complete.
  function createInputJudge(adapter) {
    adapter = adapter || {};
    var input = adapter.input || {};
    var lang = adapter.language || 'und';
    var normalize = typeof input.normalize === 'function'
      ? input.normalize
      : function (v, opts) {
          var s = String(v == null ? '' : v).normalize('NFC');
          return (opts && opts.trim === false) ? s : s.trim();
        };
    // Fallback mirrors the contract for adapters without input.fold.
    var fold = typeof input.fold === 'function'
      ? input.fold
      : function (v) {
          return String(v == null ? '' : v).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
        };
    var equal = typeof input.charEquals === 'function'
      ? input.charEquals
      : function (a, b) {
          return String(a == null ? '' : a).normalize('NFC').toLowerCase() === String(b == null ? '' : b).normalize('NFC').toLowerCase();
        };
    function normalized(raw, opts) { return normalize(raw, opts || {}); }
    function str(v) { return String(v == null ? '' : v); }
    function folded(v) { return str(fold(v)); }
    function displayForm(v) {
      var s = normalize(v, { trim: true });
      return str(s).replace(/\s+/g, ' ').trim();
    }
    function targetUnits(target) { return units(displayForm(target), lang); }
    function splitArgs(third) {
      if (Array.isArray(third)) return { options: {}, variants: third };
      if (third && typeof third === 'object') {
        return { options: third, variants: Array.isArray(third.variants) ? third.variants : [] };
      }
      return { options: {}, variants: [] };
    }
    function candidates(target, variants) {
      var list = [target].concat(variants || []);
      var out = [], seen = Object.create(null);
      for (var i = 0; i < list.length; i++) {
        if (list[i] == null) continue;
        var source = String(list[i]);
        var f = folded(source);
        if (f === '' || seen[f]) continue;
        seen[f] = true;
        var shown = displayForm(source);
        out.push({ text: shown, folded: f, units: units(shown, lang), source: source });
      }
      return out;
    }
    function evaluate(typedUnits, goalUnits) {
      var errorIndexes = [];
      var n = Math.min(typedUnits.length, goalUnits.length);
      for (var i = 0; i < n; i++) {
        if (!equal(typedUnits[i], goalUnits[i])) errorIndexes.push(i);
      }
      return { errorIndexes: errorIndexes, tooLong: typedUnits.length > goalUnits.length };
    }
    function analyze(raw, target, third) {
      var parsed = splitArgs(third);
      var options = parsed.options || {};
      var rawText = str(raw);
      var list = candidates(target, parsed.variants);
      if (options.composing) {
        // Preedit text is owned by the platform IME. It is never an answer attempt:
        // no red underlines, no error state, no wrong-word accounting while composing.
        var pre = str(normalize(rawText, { trim: false }));
        var primary = candidates(target, []);
        return {
          units: primary.length ? primary[0].units : [],
          typedUnits: units(pre, lang), typed: pre,
          target: primary.length ? primary[0].text : '',
          active: true, error: false, complete: false, composing: true,
          errorIndexes: [], tooLong: false, accepted: null
        };
      }
      var typedText = displayForm(rawText);
      var typedUnits = units(typedText, lang);
      var typedFold = folded(rawText);
      for (var i = 0; i < list.length; i++) {
        if (typedFold !== '' && list[i].folded === typedFold) {
          return {
            units: list[i].units, typedUnits: typedUnits, typed: typedText, target: list[i].text,
            error: false, complete: true, composing: false, errorIndexes: [], tooLong: false, accepted: list[i].source
          };
        }
      }
      if (!list.length) {
        var over = typedUnits.length > 0;
        return {
          units: [], typedUnits: typedUnits, typed: typedText, target: '',
          error: over, complete: false, composing: false, errorIndexes: [], tooLong: over, accepted: null
        };
      }
      if (typedUnits.length === 0) {
        // Nothing typed yet: show the primary target (never a shorter variant).
        return {
          units: list[0].units, typedUnits: typedUnits, typed: typedText, target: list[0].text,
          error: false, complete: false, composing: false, errorIndexes: [], tooLong: false, accepted: null
        };
      }
      var best = null;
      for (var j = 0; j < list.length; j++) {
        var ev = evaluate(typedUnits, list[j].units);
        ev.extra = Math.max(0, typedUnits.length - list[j].units.length);
        ev.missing = Math.max(0, list[j].units.length - typedUnits.length);
        if (!best ||
            ev.errorIndexes.length < best.errorIndexes.length ||
            (ev.errorIndexes.length === best.errorIndexes.length && ev.extra < best.extra) ||
            (ev.errorIndexes.length === best.errorIndexes.length && ev.extra === best.extra && ev.missing < best.missing)) {
          ev.candidate = list[j];
          best = ev;
        }
      }
      return {
        units: best.candidate.units, typedUnits: typedUnits, typed: typedText, target: best.candidate.text,
        error: best.errorIndexes.length > 0 || best.tooLong, complete: false, composing: false,
        errorIndexes: best.errorIndexes, tooLong: best.tooLong, accepted: null
      };
    }
    function matches(raw, target, third) {
      var typedFold = folded(raw);
      if (typedFold === '') return false;
      var list = candidates(target, splitArgs(third).variants);
      for (var i = 0; i < list.length; i++) {
        if (list[i].folded === typedFold) return true;
      }
      return false;
    }
    return {
      normalize: normalized,
      fold: folded,
      units: function (s) { return units(str(s), lang); },
      targetUnits: targetUnits,
      equal: equal,
      matches: matches,
      analyze: analyze
    };
  }

  function base64Bytes(b64) {
    var clean = String(b64 || '').replace(/\s+/g, '');
    if (typeof atob === 'function') {
      var bin = atob(clean), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
    throw new Error('No base64 decoder available');
  }

  // Content bundles are immutable language resources. Gzip keeps the shared shell
  // small; browsers decode with the native DecompressionStream API.
  function decodeGzipJson(b64) {
    if (typeof DecompressionStream === 'undefined' || typeof Response === 'undefined') {
      return Promise.reject(new Error('当前浏览器不支持解压语言内容'));
    }
    try {
      var bytes = base64Bytes(b64);
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).json();
    } catch (e) { return Promise.reject(e); }
  }

  function sanitizeSvg(svg) {
    // Theme art is shipped with the adapter, not user content. Still reject script,
    // event handlers and external references so a future theme asset cannot execute.
    var s = String(svg || '');
    if (!/^<svg[\s>]/i.test(s)) return '';
    if (/<script|on[a-z]+\s*=|javascript:|<foreignObject|href\s*=\s*["']https?:/i.test(s)) return '';
    return s;
  }

  var FALLBACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v10M7 12h10"/></svg>';

  function createExperience(adapter) {
    adapter = adapter || {};
    var theme = adapter.theme || null;
    var icons = (theme && theme.icons) || {};
    var iconLabels = (theme && theme.iconLabels) || {};
    var mounted = null;
    var cleanupFns = [];
    function resolveIcon(semanticName) {
      var svg = sanitizeSvg(icons[semanticName]);
      return svg || sanitizeSvg(icons.default) || FALLBACK_ICON;
    }
    function hydrateIcons(rootEl) {
      if (!theme) return;
      var scope = rootEl || document;
      scope.querySelectorAll('[data-theme-icon]').forEach(function (el) {
        var name = el.getAttribute('data-theme-icon');
        el.innerHTML = resolveIcon(name);
        var label = iconLabels[name] || iconLabels.default || theme.name || '';
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', label);
        el.setAttribute('data-icon-fallback', icons[name] ? 'false' : 'true');
      });
    }
    function mount(options) {
      if (!theme || typeof document === 'undefined') return null;
      options = options || {};
      var doc = options.document || document;
      var html = doc.documentElement;
      html.setAttribute('data-theme-pack', theme.id || 'default');
      hydrateIcons(options.root || doc);
      if (mounted) return mounted;
      var layer = doc.createElement('div');
      layer.className = 'ds-experience';
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('data-theme-pack', theme.id || 'default');
      layer.style.pointerEvents = 'none';
      var backdrop = sanitizeSvg(theme.backdropSvg);
      if (backdrop) {
        var b = doc.createElement('div');
        b.className = 'ds-experience__backdrop';
        b.innerHTML = backdrop;
        layer.appendChild(b);
      }
      var petals = Array.isArray(theme.petals) ? theme.petals.slice(0, 12) : [];
      petals.forEach(function (p, i) {
        var el = doc.createElement('i');
        el.className = 'ds-experience__motif';
        el.style.setProperty('--x', String(p.x) + '%');
        el.style.setProperty('--d', String(p.delay || 0) + 's');
        el.style.setProperty('--s', String(p.size || 14) + 'px');
        el.style.setProperty('--dur', String(p.duration || 22) + 's');
        el.innerHTML = sanitizeSvg(p.svg);
        layer.appendChild(el);
      });
      // The host element is the mount point, not a replacement for the app shell.
      // It is fixed behind everything and never receives pointer events.
      (options.mount || doc.body).insertBefore(layer, (options.mount || doc.body).firstChild);
      mounted = layer;
      return layer;
    }
    function destroy() {
      while (cleanupFns.length) { try { cleanupFns.pop()(); } catch (e) {} }
      if (mounted && mounted.parentNode) mounted.parentNode.removeChild(mounted);
      mounted = null;
    }
    return {
      theme: theme,
      resolveIcon: resolveIcon,
      hydrateIcons: hydrateIcons,
      mount: mount,
      destroy: destroy
    };
  }

  // Compact calendar event reporter for offline language packs. The caller's
  // adapter supplies language/module metadata; no language code is checked here.
  function reportActivity(event) {
    if (!event || !/^https?:$/.test(String(root.location && root.location.protocol || ''))) return Promise.resolve(null);
    var d = new Date();
    var date = event.date || (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    var payload = Object.assign({ date: date }, event);
    try {
      return root.fetch('/api/study/activity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), keepalive: true
      }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  return {
    units: units,
    createInputJudge: createInputJudge,
    decodeGzipJson: decodeGzipJson,
    reportActivity: reportActivity,
    createExperience: createExperience,
    sanitizeSvg: sanitizeSvg,
    FALLBACK_ICON: FALLBACK_ICON
  };
});
