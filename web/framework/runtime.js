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
    var equal = typeof input.charEquals === 'function'
      ? input.charEquals
      : function (a, b) { return String(a == null ? '' : a).toLowerCase() === String(b == null ? '' : b).toLowerCase(); };
    function normalized(raw, opts) { return normalize(raw, opts || {}); }
    function targetUnits(target) { return units(normalized(target), lang); }
    function analyze(raw, target, options) {
      options = options || {};
      var typed = normalized(raw, { trim: false });
      var goal = normalized(target);
      var typedUnits = units(typed, lang);
      var goalUnits = units(goal, lang);
      if (options.composing) {
        // Preedit text is owned by the platform IME. It is never an answer attempt:
        // no red underlines, no error state, no wrong-word accounting while composing.
        return { units: goalUnits, typed: typed, active: true, error: false, complete: false, composing: true, errorIndexes: [] };
      }
      var errorIndexes = [];
      var n = Math.min(typedUnits.length, goalUnits.length);
      for (var i = 0; i < n; i++) {
        if (!equal(typedUnits[i], goalUnits[i])) errorIndexes.push(i);
      }
      var tooLong = typedUnits.length > goalUnits.length;
      var error = errorIndexes.length > 0 || tooLong;
      var complete = !error && typedUnits.length === goalUnits.length && typed === goal;
      return { units: goalUnits, typedUnits: typedUnits, typed: typed, target: goal, error: error, complete: complete, composing: false, errorIndexes: errorIndexes, tooLong: tooLong };
    }
    return {
      normalize: normalized,
      units: function (s) { return units(String(s == null ? '' : s), lang); },
      targetUnits: targetUnits,
      equal: equal,
      matches: typeof input.matches === 'function' ? input.matches : function (a, b) { return normalized(a) === normalized(b); },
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
