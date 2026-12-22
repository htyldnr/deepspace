/* Word popover highlight regression (no browser needed).
 * Run: node tests/test_word_popover_highlight.js
 *
 * 用真实英文适配器（分词/词形）+ 真实 word-page.js 切片 + 轻量虚拟 DOM，
 * 校验“已点词持续高亮”和“词形变化表里与所点词匹配的项高亮”的完整交互。
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const LANG = require(path.join(ROOT, 'web', 'framework', 'languages', 'en.js'));
const pagePath = path.join(ROOT, 'web', 'framework', 'pages', 'word-page.js');
const cssPath = path.join(ROOT, 'web', 'framework', 'styles', 'word.css');
const pageSource = fs.readFileSync(pagePath, 'utf8');
const cssSource = fs.readFileSync(cssPath, 'utf8');

/* ================= 轻量虚拟 DOM ================= */
const VOID_TAGS = new Set(['br', 'img', 'input', 'hr', 'meta', 'link']);
function decodeEntities(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}
function matchesSimple(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  let rest = sel;
  const tag = rest.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
  if (tag) { if (el.tagName !== tag[1].toUpperCase()) return false; rest = rest.slice(tag[0].length); }
  while (rest.length) {
    let m;
    if ((m = rest.match(/^\.([A-Za-z0-9_-]+)/))) {
      if (!el.classList.contains(m[1])) return false; rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^#([A-Za-z0-9_-]+)/))) {
      if (el.id !== m[1]) return false; rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^\[([A-Za-z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/))) {
      const name = m[1];
      const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
      if (!el.hasAttribute(name)) return false;
      if (val !== undefined && el.getAttribute(name) !== val) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false; // 伪类等不参与测试选择，视为不匹配
    }
  }
  return true;
}
function matchesSelector(el, selector) {
  return String(selector).split(',').some(group => {
    const parts = group.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return false;
    if (!matchesSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !(cur.nodeType === 1 && matchesSimple(cur, parts[i]))) cur = cur.parentNode;
      if (!cur) return false;
      cur = cur.parentNode;
    }
    return true;
  });
}
function collect(node, selector, out) {
  for (const child of node.children) {
    if (child.nodeType !== 1) continue;
    if (matchesSelector(child, selector)) out.push(child);
    collect(child, selector, out);
  }
  return out;
}
class FakeClassList {
  constructor(el) { this.el = el; }
  _set() { return new Set((this.el.getAttribute('class') || '').split(/\s+/).filter(Boolean)); }
  _save(set) { this.el.setAttribute('class', Array.from(set).join(' ')); }
  add(...names) { const s = this._set(); names.forEach(n => String(n).split(/\s+/).filter(Boolean).forEach(x => s.add(x))); this._save(s); }
  remove(...names) { const s = this._set(); names.forEach(n => s.delete(n)); this._save(s); }
  contains(name) { return this._set().has(name); }
  toString() { return this.el.getAttribute('class') || ''; }
}
class FakeElement {
  constructor(tag, attrs) {
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this._attrs = {};
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.hidden = false;
    this.offsetWidth = 320;
    this.offsetHeight = 200;
    this._rect = null;
    this._html = '';
    this.classList = new FakeClassList(this);
    this.dataset = {};
    for (const [k, v] of Object.entries(attrs || {})) this._applyAttr(k, v);
  }
  _applyAttr(name, value) {
    this._attrs[name] = value;
    if (name === 'hidden') this.hidden = true;
    if (name.indexOf('data-') === 0) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = value;
    }
  }
  get id() { return this._attrs.id || ''; }
  get className() { return this._attrs.class || ''; }
  getAttribute(name) { return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null; }
  setAttribute(name, value) { this._applyAttr(name, String(value)); }
  removeAttribute(name) {
    delete this._attrs[name];
    if (name === 'hidden') this.hidden = false;
    if (name.indexOf('data-') === 0) delete this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  }
  hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this._attrs, name); }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  get innerHTML() { return this._html; }
  set innerHTML(html) {
    this._html = String(html == null ? '' : html);
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    parseHTML(this._html, this);
  }
  get textContent() {
    return this.children.map(c => (c.nodeType === 3 ? c.text : c.textContent)).join('');
  }
  getBoundingClientRect() {
    if (typeof this._rect === 'function') return this._rect();
    if (this._rect) return Object.assign({}, this._rect);
    return { left: 100, top: 100, width: 60, height: 20, right: 160, bottom: 120 };
  }
  querySelectorAll(selector) { return collect(this, selector, []); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchesSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
}
function parseHTML(html, parent) {
  const stack = [parent];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
  let last = 0, m;
  while ((m = re.exec(html))) {
    if (m.index > last) appendText(stack[stack.length - 1], html.slice(last, m.index));
    last = re.lastIndex;
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === tag.toUpperCase()) { stack.length = i; break; }
      }
      continue;
    }
    const attrs = {};
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let am;
    while ((am = attrRe.exec(m[3]))) {
      const raw = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : ''));
      attrs[am[1]] = decodeEntities(raw);
    }
    const el = new FakeElement(tag, attrs);
    stack[stack.length - 1].appendChild(el);
    if (!/\/\s*$/.test(m[3]) && !VOID_TAGS.has(tag)) stack.push(el);
  }
  if (last < html.length) appendText(stack[stack.length - 1], html.slice(last));
}
function appendText(parent, text) {
  if (!text) return;
  parent.children.push({ nodeType: 3, text: decodeEntities(text), parentNode: parent, children: [] });
}

/* ================= 从真实源码切片组装测试模块 ================= */
function sliceBetween(startMarker, endMarker) {
  const start = pageSource.indexOf(startMarker);
  const end = pageSource.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, '源码切片标记缺失: ' + startMarker + ' / ' + endMarker);
  return pageSource.slice(start, end);
}
const escMatch = fs.readFileSync(path.join(ROOT, 'web', 'framework', 'core', 'deepspace-core.js'), 'utf8')
  .match(/function esc\(value\) \{[\s\S]*?\n  \}/);
assert.ok(escMatch, 'framework esc 必须可提取');
const codeForms = sliceBetween('const FORM_LABELS = LANG.forms.labels;', 'function generatedForms(word)');
const codeTokens = sliceBetween('function wordTokens(text, headword, extraForms){', 'function wordCardHTML(id, w, opts){');
const codePopover = sliceBetween('const wordLookupCache = new Map();', '/* ---------- 词书切换');
const tail = `
this.__word = {
  openWordPop, closeWordPop, wordPopHTML, renderWordPop, formsBlockHTML,
  normFormValue, formHits, formEntries, wordTokens, synTokensHTML, markSelectedTok, clearSelectedTok,
  get wordPopOpen(){ return wordPopOpen; },
  get selectedEl(){ return selectedTok; },
  get popKey(){ return popSelectedKey; },
  get lookupCacheSize(){ return wordLookupCache.size; }
};`;

/* 词库与查词返回（服务端已把词形反查到原形 curtsy） */
const CURTSY_FORMS = { base: 'curtsy', past: 'curtsied', pastParticiple: 'curtsied', presentParticiple: 'curtsying', thirdPerson: 'curtsies' };
const WALK_FORMS = { base: 'walk', past: 'walked', pastParticiple: 'walked', presentParticiple: 'walking', thirdPerson: 'walks' };
const BARK_FORMS = { base: 'bark', past: 'barked', presentParticiple: 'barking' };
const CURTSY = { w: 'curtsy', pos: 'verb', lv: '', extra: { forms: CURTSY_FORMS, means: [['v.', '行屈膝礼']], ex: [['She curtsied to the queen and smiled.', '她向女王行屈膝礼。']], ph: [], syn: [] } };
const WALK = { w: 'walk', pos: 'verb', lv: '', extra: { forms: WALK_FORMS, means: [['v.', '走；步行']], ex: [['She walked and walked home.', '她步行回家。']], ph: [], syn: [] } };
const BARK = { w: 'bark', pos: 'verb', lv: '', extra: { forms: BARK_FORMS, means: [['v.', '吠叫']], ex: [['The dog barked loudly.', '狗大声叫。']], ph: [], syn: [] } };
function payload(word, extra) {
  return Object.assign({
    word: word.w, uk: '', us: '', pos: word.pos, lv: '', means: word.extra.means, ex: word.extra.ex,
    ph: [], syn: [], forms: word.extra.forms
  }, extra || {});
}
const DATA = {
  curtsied: payload(CURTSY), curtsy: payload(CURTSY), curtsies: payload(CURTSY), curtsying: payload(CURTSY),
  walked: payload(WALK), walk: payload(WALK), walks: payload(WALK),
  barked: payload(BARK), bark: payload(BARK),
  dog: { word: 'dog', means: [['n.', '狗']], ex: [['A dog ran.', '一只狗跑了。']], ph: [], syn: [], forms: {} }
};
const DATA_ROCK = { word: 'rock’n’roll', means: [['v.', '跳摇滚']], ex: [], forms: { base: 'rock’n’roll', past: 'Rock’n’rolled' } };
const DATA_WALKED_UPPER = { word: 'walk', means: [['v.', '走']], ex: [], forms: { base: 'walk', past: 'walked' } };
const DATA_READ = { word: 'read', means: [['v.', '阅读']], ex: [], forms: { base: 'read', past: 'read', pastParticiple: 'read' } };

const root = new FakeElement('body', {});
const mainEl = new FakeElement('article', { class: 'reader' });
const popEl = new FakeElement('div', { class: 'wpop', id: 'wordPop' });
popEl.hidden = true;
root.appendChild(mainEl);
root.appendChild(popEl);

const pending = [];
const apiRequests = [];
const sandbox = {
  console, Promise, setImmediate,
  LANG, esc: null,
  TXT: { missingMeaning: '暂无释义', phrasesTitle: '短语', synonyms: '近义词' },
  SPK: '[spk]', POS_CN: LANG.pos.labels,
  store: { book: 'book-1', view: 'wordlist' }, WORDS: [CURTSY, WALK, BARK],
  allWords: function () { return this.WORDS; },
  serverMode: true,
  $: sel => (sel === '#wordPop' ? popEl : root.querySelector(sel)),
  $$: sel => root.querySelectorAll(sel),
  document: {
    documentElement: { clientWidth: 1024, clientHeight: 768 },
    querySelector: sel => root.querySelector(sel),
    querySelectorAll: sel => root.querySelectorAll(sel)
  },
  window: { innerWidth: 1024, innerHeight: 768, addEventListener() {}, location: { href: 'http://localhost/' }, history: {} },
  api: function (method, url) {
    const word = decodeURIComponent(String(url).split('?word=')[1] || '');
    let res;
    const promise = new Promise(r => { res = r; });
    const entry = {
      word,
      promise,
      resolve: data => { res(data == null ? { ok: false, data: null } : { ok: true, data }); }
    };
    pending.push(entry);
    apiRequests.push({ method, word });
    return promise;
  },
  phonVariants: () => [],
  variantShown: () => false,
  phonTag: () => '',
  // 本文件只测试词形高亮；读音按钮由词条与语音回归覆盖，这里沿用空音标桩。
  phonPairHTMLForText: () => '',
  speakBtn: () => '<button class="speak" type="button">[spk]</button>'
};
const ctx = vm.createContext(sandbox);
vm.runInContext(escMatch[0] + '\n' + codeForms + '\n' + codeTokens + '\n' + codePopover + '\n' + tail, ctx, { filename: 'word-page.popover.slice.js' });
const W = sandbox.__word;
assert.ok(W && typeof W.openWordPop === 'function' && typeof W.formsBlockHTML === 'function', '切片应导出浮层函数');

/* ================= 测试辅助 ================= */
const tick = () => new Promise(r => setImmediate(r));
function formValues(forms) { return LANG.forms.labels.map(([k]) => forms && forms[k]).filter(Boolean); }
function renderMain(text, headword, forms) {
  mainEl.innerHTML = W.wordTokens(text, headword, formValues(forms));
  return mainEl.querySelectorAll('.w-tok');
}
function mainTok(w, nth) { return mainEl.querySelectorAll('.w-tok').filter(t => t.dataset.w === w)[nth || 0] || null; }
function selAll() { return root.querySelectorAll('.w-tok--sel'); }
function hitList(pop) {
  return pop.querySelectorAll('.wf--hit').map(h => ({ label: h.querySelector('i').textContent, value: h.querySelector('b').textContent }));
}
function allForms(pop) {
  return pop.querySelectorAll('.wf').map(h => ({ label: h.querySelector('i').textContent, value: h.querySelector('b').textContent, hit: h.classList.contains('wf--hit') }));
}
// pending 只保存仍未响应的请求；响应时先出队，方便断言“缓存命中不再发请求”。
async function resolveEntry(entry, data) {
  const i = pending.indexOf(entry);
  if (i >= 0) pending.splice(i, 1);
  entry.resolve(data);
  await tick();
}
async function openAndResolve(raw, anchor, data) {
  const before = pending.length;
  W.openWordPop(raw, anchor);
  assert.equal(pending.length, before + 1, '未缓存的词应发起一次查词: ' + raw);
  await resolveEntry(pending[before], data);
}

/* ================= 用例 ================= */
const steps = [];
function step(name, fn) { steps.push({ name, fn }); }

step('1. 词形匹配：全等命中、多行命中、原形/子串/空值不命中', async () => {
  assert.equal(W.normFormValue('  Curtsied '), 'curtsied');
  assert.equal(W.normFormValue('Rock’n’Rolled'), "rock'n'rolled");
  assert.equal(W.normFormValue('e\u0301'), W.normFormValue('\u00e9'), 'Unicode 组合形式应归一');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, 'curtsied')), ['过去式', '过去分词'], '同一值出现两行应都命中');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, 'CURTSIES')), ['第三人称单数'], '大小写不敏感');
  assert.deepEqual(Array.from(W.formHits({ base: 'rock', past: 'rock’n’rolled' }, "rock'n'rolled")), ['过去式'], '直/弯撇号应等价');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, 'curtsy')), [], '原形本身不属于词形变化项');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, 'curt')), [], '不做子串匹配');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, 'curtsied.')), [], '不做标点归一');
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, '')), []);
  assert.deepEqual(Array.from(W.formHits(CURTSY_FORMS, null)), []);
  assert.deepEqual(Array.from(W.formHits(null, 'curtsied')), []);
  assert.deepEqual(Array.from(W.formHits({ base: 'read', past: 'read', pastParticiple: 'read' }, 'read')), [], 'forms.base 等于所点词时不在变化项里高亮');
  assert.deepEqual(Array.from(W.formHits({ base: 'put', past: 'put' }, 'PUT')), []);
  assert.deepEqual(Array.from(W.formHits({ past: 'has walked' }, 'walked')), [], '只与单个词形值比较，不与整行文本做包含匹配');
});

step('2. formsBlockHTML：旧调用无高亮；命中项带 wf--hit；HTML 转义', async () => {
  const legacy = W.formsBlockHTML(CURTSY_FORMS);
  assert.ok(legacy.indexOf('wf--hit') < 0, '不传所点词时不应有命中项');
  assert.equal((legacy.match(/class="wf"/g) || []).length, 4, '过去式/过去分词/现在分词/第三人称单数');
  const legacyTitle = W.formsBlockHTML(CURTSY_FORMS, '动词活用');
  assert.ok(legacyTitle.indexOf('动词活用') > 0 && legacyTitle.indexOf('wf--hit') < 0);
  const html = W.formsBlockHTML(CURTSY_FORMS, null, 'curtsied');
  assert.equal((html.match(/class="wf wf--hit"/g) || []).length, 2, '过去式、过去分词两项命中');
  assert.equal((html.match(/class="wf"/g) || []).length, 2, '其余两项不高亮');
  assert.ok(/class="wf wf--hit"><i>过去式<\/i><b>curtsied<\/b>/.test(html));
  assert.ok(/class="wf wf--hit"><i>过去分词<\/i><b>curtsied<\/b>/.test(html));
  assert.ok(!/class="wf[^"]*wf--hit[^"]*"><i>[^<]*<\/i><b>curtsies<\/b>/.test(html), 'curtsies 不应被 curtsied 影响');
  // XSS：词形值含标签时必须转义，且仍按原文全等命中
  const evil = '<img src=x onerror=1>';
  const safe = W.formsBlockHTML({ past: evil, plural: 'x' }, null, evil);
  assert.ok(safe.indexOf('&lt;img src=x onerror=1&gt;') > 0, '词形值应被转义');
  assert.equal(safe.indexOf('<img'), -1, '不得输出未转义标签');
  assert.deepEqual(Array.from(hitListFromHTML(safe)), [{ label: '过去式', value: evil }]);
  function hitListFromHTML(h) { const box = new FakeElement('div', {}); box.innerHTML = h; return box.querySelectorAll('.wf--hit').map(x => ({ label: x.querySelector('i').textContent, value: x.querySelector('b').textContent })); }
});

step('3. 点击词形 curtsied：查词过程中已点词元就高亮，返回后词形表命中两项', async () => {
  const toks = renderMain('The dog curtsied and curtsied to the queen.', 'curtsy', CURTSY_FORMS);
  const t1 = mainTok('curtsied', 0), t2 = mainTok('curtsied', 1);
  assert.ok(t1 && t2, '真实分词应生成两个 curtsied 词元');
  assert.equal(toks.length, 8, 'The/dog/curtsied/and/curtsied/to/the/queen');
  assert.ok(t1.classList.contains('w-tok--hl') && t2.classList.contains('w-tok--hl'), '正文词形匹配高亮来自适配器');
  t1._rect = { left: 118, top: 240, width: 70, height: 22, right: 188, bottom: 262 };
  const before = pending.length;
  W.openWordPop('curtsied', t1);
  assert.equal(pending.length, before + 1, '未缓存的词形应发起查词');
  // 请求还挂着：高亮已经存在，不依赖查词返回
  assert.ok(t1.classList.contains('w-tok--sel'), '点击后立即带选中类');
  assert.equal(t1.getAttribute('aria-current'), 'true');
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, t1);
  assert.equal(W.wordPopOpen, true);
  assert.equal(popEl.hidden, false);
  assert.ok(popEl.innerHTML.indexOf('查询中') > 0);
  // 返回原形 curtsy 的数据
  await resolveEntry(pending[before], DATA.curtsied);
  assert.equal(W.wordPopOpen, true);
  assert.equal(W.popKey, '', '主页面词元被选中时不需要在浮层内补选');
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'curtsy');
  assert.equal(popEl.querySelector('.wpop__from').textContent, 'curtsied → 原形 curtsy');
  assert.deepEqual(hitList(popEl), [
    { label: '过去式', value: 'curtsied' },
    { label: '过去分词', value: 'curtsied' }
  ], '只有与所点词全等的两行加 .wf--hit');
  const forms = allForms(popEl);
  assert.equal(forms.length, 4);
  assert.deepEqual(forms.filter(f => !f.hit).map(f => f.label), ['现在分词', '第三人称单数'], '未命中的变化项不改变');
  assert.equal(mainTok('curtsied', 0), t1);
  assert.ok(t1.classList.contains('w-tok--sel') && t1.classList.contains('w-tok--hl'), '查词返回后已点词仍选中，且保留原词形高亮类');
  assert.equal(t1.getAttribute('aria-current'), 'true');
  assert.ok(t2.classList.contains('w-tok--hl') && !t2.classList.contains('w-tok--sel'), '另一个同形词元保留 --hl 但不被选中');
  assert.equal(t2.getAttribute('aria-current'), null);
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, t1);
  assert.equal(popEl.querySelectorAll('.w-tok--sel').length, 0, '浮层内释义例句的词元不因主页面选中而附加选中态');
  assert.ok(popEl.style.left && /^\d+px$/.test(popEl.style.left) && /^\d+px$/.test(popEl.style.top), '浮层应有合法定位');
});

step('4. 切换到第二个同形词元：选中随之转移，同一时间只有一个选中', async () => {
  const t1 = mainTok('curtsied', 0), t2 = mainTok('curtsied', 1);
  assert.equal(W.lookupCacheSize > 0, true);
  W.openWordPop('curtsied', t2); // 命中已缓存词条，同步渲染
  assert.equal(pending.length, 0, '缓存命中不应重新请求');
  assert.ok(t2.classList.contains('w-tok--sel'));
  assert.equal(t2.getAttribute('aria-current'), 'true');
  assert.ok(!t1.classList.contains('w-tok--sel'), '旧选中必须被清除');
  assert.equal(t1.getAttribute('aria-current'), null);
  assert.ok(t1.classList.contains('w-tok--hl') && t2.classList.contains('w-tok--hl'), '切换选中不清除词形匹配高亮 --hl');
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, t2);
  assert.equal(popEl.querySelectorAll('.wf--hit').length, 2);
  assert.equal(popEl.querySelectorAll('.w-tok--sel').length, 0);
});

step('5. 切换到没有词形变化的词 dog：请求中/返回后都只选中 dog，词形表不出现命中', async () => {
  const t2 = mainTok('curtsied', 1), tdog = mainTok('dog', 0);
  const before = pending.length;
  W.openWordPop('dog', tdog);
  assert.equal(pending.length, before + 1);
  assert.ok(tdog.classList.contains('w-tok--sel'), '新词请求一发出就高亮新词');
  assert.equal(tdog.getAttribute('aria-current'), 'true');
  assert.ok(!t2.classList.contains('w-tok--sel'), '上一个选中立即取消');
  assert.equal(t2.getAttribute('aria-current'), null);
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, tdog);
  await resolveEntry(pending[before], DATA.dog);
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'dog');
  assert.equal(popEl.querySelectorAll('.wf--hit').length, 0);
  assert.equal(popEl.querySelectorAll('.wf').length, 0, '无词形数据时不渲染变化项');
  assert.equal(popEl.querySelector('.wforms'), null);
  assert.equal(tdog.classList.contains('w-tok--sel'), true);
  assert.equal(tdog.getAttribute('aria-current'), 'true');
  assert.equal(selAll().length, 1);
  // 切回先前的词形（缓存命中）
  const t1 = mainTok('curtsied', 0);
  W.openWordPop('curtsied', t1);
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, t1);
  assert.ok(!tdog.classList.contains('w-tok--sel') && tdog.getAttribute('aria-current') === null);
  assert.equal(t1.getAttribute('aria-current'), 'true');
});

step('6. 点原形 curtsy / 同形词 read：所点词高亮，但词形表不高亮任何项、不显示“→ 原形”', async () => {
  renderMain('A curtsy is polite. I read the book.', '', null);
  const tbase = mainTok('curtsy', 0);
  await openAndResolve('curtsy', tbase, DATA.curtsy);
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'curtsy');
  assert.equal(popEl.querySelector('.wpop__from'), null, '点原形不显示 from 行');
  assert.equal(popEl.querySelectorAll('.wf').length, 4);
  assert.equal(popEl.querySelectorAll('.wf--hit').length, 0, '点原形时词形表不高亮（包括与过去式同形的 read）');
  assert.equal(tbase.classList.contains('w-tok--sel'), true);
  assert.equal(selAll().length, 1);
  const tread = mainTok('read', 0);
  await openAndResolve('read', tread, DATA_READ);
  assert.equal(popEl.querySelector('.wpop__from'), null);
  assert.equal(popEl.querySelectorAll('.wf').length, 2, '过去式、过去分词与 base 同形，但 FORM_LABELS 只列变化项');
  assert.equal(popEl.querySelectorAll('.wf--hit').length, 0, 'forms.base 与所点词相同，同形异读不高亮');
  assert.equal(tread.classList.contains('w-tok--sel'), true);
  assert.equal(tbase.classList.contains('w-tok--sel'), false);
  assert.equal(selAll().length, 1);
});

step('7. 大小写与弯撇号：点 CURTSIED / Rock’n’rolled 仍命中词形表对应项，并显示原形', async () => {
  renderMain('She CURTSIED twice. They Rock’n’rolled happily.', '', null);
  const tC = mainTok('CURTSIED', 0), trr = mainTok('Rock’n’rolled', 0);
  assert.ok(tC && trr, '词元保留原文大小写与弯撇号');
  // 大写词元：缓存键 curtsied 已存在，同步渲染
  const before = pending.length;
  W.openWordPop('CURTSIED', tC);
  assert.equal(pending.length, before, '小写缓存键命中，无需重新请求');
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'curtsy');
  assert.equal(popEl.querySelector('.wpop__from').textContent, 'CURTSIED → 原形 curtsy');
  assert.deepEqual(hitList(popEl), [
    { label: '过去式', value: 'curtsied' },
    { label: '过去分词', value: 'curtsied' }
  ], '大写所点词归一化后命中小写词形值，显示保持词形表原值');
  assert.equal(tC.classList.contains('w-tok--sel'), true);
  assert.equal(W.selectedEl, tC);
  await openAndResolve('Rock’n’rolled', trr, DATA_ROCK);
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'rock’n’roll');
  assert.ok(popEl.querySelector('.wpop__from').textContent.indexOf('Rock’n’rolled → 原形 rock’n’roll') === 0);
  assert.deepEqual(hitList(popEl), [{ label: '过去式', value: 'Rock’n’rolled' }], '直/弯撇号与大小写归一后命中，显示保持原值');
  assert.equal(trr.classList.contains('w-tok--sel'), true);
  assert.equal(tC.classList.contains('w-tok--sel'), false);
  assert.equal(selAll().length, 1);
});

step('8. 关闭浮层：清除选中高亮与 aria-current，但不影响词形匹配高亮 --hl；可重复关闭', async () => {
  renderMain('The dog curtsied and curtsied.', 'curtsy', CURTSY_FORMS);
  const t1 = mainTok('curtsied', 0), t2 = mainTok('curtsied', 1);
  W.openWordPop('curtsied', t1); // 已缓存，同步渲染
  assert.ok(t1.classList.contains('w-tok--sel'));
  assert.equal(popEl.querySelectorAll('.wpop__ex .w-tok--hl').length, 1, '浮层例句里与词形匹配的词元仍由适配器高亮');
  W.closeWordPop();
  assert.equal(W.wordPopOpen, false);
  assert.equal(W.selectedEl, null);
  assert.equal(W.popKey, '');
  assert.equal(popEl.hidden, true);
  assert.equal(popEl.innerHTML, '');
  assert.equal(selAll().length, 0, '关闭后不残留任何选中');
  assert.equal(t1.getAttribute('aria-current'), null);
  assert.equal(t1.className, 'w-tok w-tok--hl', '已点词元恢复为仅保留生词/词形高亮');
  assert.equal(t2.className, 'w-tok w-tok--hl');
  W.closeWordPop(); // 幂等
  assert.equal(selAll().length, 0);
  // 再次打开：不会残留上一次的选中
  W.openWordPop('curtsied', t2);
  assert.equal(selAll().length, 1);
  assert.equal(W.selectedEl, t2);
  assert.ok(!t1.classList.contains('w-tok--sel') && t2.classList.contains('w-tok--sel'));
});

step('9. 浮层内再点另一个词形 walks → 浮层例句中的 walked：旧选中立即清、请求中无选中、返回后高亮新浮层内对应词元并按旧锚点定位', async () => {
  renderMain('She walks home.', 'walk', WALK_FORMS);
  const twalks = mainTok('walks', 0);
  await openAndResolve('walks', twalks, DATA.walks);
  assert.deepEqual(hitList(popEl), [{ label: '第三人称单数', value: 'walks' }]);
  assert.equal(W.selectedEl, twalks);
  const inner = popEl.querySelectorAll('.wpop__ex .w-tok[data-w="walked"]');
  assert.equal(inner.length, 2, '浮层例句应含两个 walked 词元');
  inner[0]._rect = { left: 400, top: 300, width: 60, height: 20, right: 460, bottom: 320 };
  const before = pending.length;
  W.openWordPop('walked', inner[0]);
  assert.equal(pending.length, before + 1, 'walked 尚未缓存，应发起新请求');
  // 请求挂起：旧浮层内容已被“查询中…”替换，旧锚点脱离文档；此时没有任何选中，也不应有异常
  assert.ok(popEl.innerHTML.indexOf('查询中') > 0);
  assert.equal(root.querySelectorAll('.w-tok--sel').length, 0, '重绘等待期间不应残留脱离文档节点的选中');
  assert.equal(W.selectedEl, null);
  assert.equal(W.popKey, "walked");
  assert.equal(twalks.classList.contains('w-tok--sel'), false, '主页面旧选中已在发起新查询时清除');
  assert.equal(twalks.getAttribute('aria-current'), null);
  assert.equal(popEl.style.left, '270px', '按点击时捕获的旧词元位置定位（430 - 320/2）');
  assert.equal(popEl.style.top, '328px', '320 + 8');
  await resolveEntry(pending[before], DATA.walked);
  assert.equal(popEl.querySelector('.wpop__w').textContent, 'walk');
  assert.equal(popEl.querySelector('.wpop__from').textContent, 'walked → 原形 walk');
  assert.deepEqual(hitList(popEl), [
    { label: '过去式', value: 'walked' },
    { label: '过去分词', value: 'walked' }
  ]);
  const newInner = popEl.querySelectorAll('.wpop__ex .w-tok[data-w="walked"]');
  assert.equal(newInner.length, 2, '新浮层已重新渲染');
  assert.notEqual(newInner[0], inner[0], '旧节点已被替换');
  assert.ok(newInner[0].classList.contains('w-tok--sel'), '新浮层中与所点词全等的第一个词元被选中');
  assert.ok(!newInner[1].classList.contains('w-tok--sel'));
  assert.equal(newInner[0].getAttribute('aria-current'), 'true');
  assert.equal(newInner[1].getAttribute('aria-current'), null);
  const inPop = selAll();
  assert.equal(inPop.length, 1);
  assert.equal(inPop[0], newInner[0]);
  assert.equal(inPop[0].closest('#wordPop'), popEl);
  assert.equal(W.selectedEl, newInner[0]);
  assert.equal(mainEl.querySelectorAll('.w-tok--sel').length, 0, '主页面不保留旧选中');
  assert.equal(twalks.getAttribute('aria-current'), null);
  assert.ok(twalks.classList.contains('w-tok--hl'), '主页面 walked 的正文词元仍保留独立的高亮类');
  // 再在浮层内点同一个词（缓存命中，同步重绘）：仍恢复选中，不因锚点销毁而丢失
  const again = newInner[0];
  const cachedRequests = pending.length;
  W.openWordPop('walked', again);
  assert.equal(pending.length, cachedRequests, '缓存命中不应发起新请求');
  const finalInner = popEl.querySelectorAll('.wpop__ex .w-tok--sel');
  assert.equal(finalInner.length, 1);
  assert.notEqual(finalInner[0], again);
  assert.equal(W.selectedEl, finalInner[0]);
  assert.equal(selAll().length, 1);
  W.closeWordPop();
  assert.equal(selAll().length, 0);
});

step('10. 异步竞态：后点的词先返回、先点的词晚返回，均以最后一次点击为准', async () => {
  renderMain('She curtsies and is curtsying happily.', 'curtsy', CURTSY_FORMS);
  const tA = mainTok('curtsies', 0), tB = mainTok('curtsying', 0);
  const before = pending.length;
  W.openWordPop('curtsies', tA);
  const pA = pending[before];
  W.openWordPop('curtsying', tB);
  const pB = pending[before + 1];
  assert.equal(pending.length, before + 2);
  assert.ok(!tA.classList.contains('w-tok--sel') && tA.getAttribute('aria-current') === null);
  assert.ok(tB.classList.contains('w-tok--sel') && tB.getAttribute('aria-current') === 'true');
  assert.equal(selAll().length, 1);
  // 新请求（curtsying）先返回
  await resolveEntry(pB, DATA.curtsying);
  assert.equal(popEl.querySelector('.wpop__from').textContent, 'curtsying → 原形 curtsy');
  assert.deepEqual(hitList(popEl), [{ label: '现在分词', value: 'curtsying' }]);
  assert.equal(W.selectedEl, tB);
  assert.equal(selAll().length, 1);
  // 旧请求（curtsies）晚到：必须被丢弃，不覆盖浮层，不改变选中
  await resolveEntry(pA, DATA.curtsies);
  assert.equal(popEl.querySelector('.wpop__from').textContent, 'curtsying → 原形 curtsy', '旧响应不得覆盖新结果');
  assert.deepEqual(hitList(popEl), [{ label: '现在分词', value: 'curtsying' }]);
  assert.equal(popEl.querySelectorAll('.w-tok--sel').length, 0);
  assert.equal(W.selectedEl, tB);
  assert.ok(tB.classList.contains('w-tok--sel') && !tA.classList.contains('w-tok--sel'));
  assert.equal(selAll().length, 1);
});

step('11. 异步竞态：关闭后迟到的响应不得重开浮层或复活高亮', async () => {
  renderMain('The dog barked.', 'bark', BARK_FORMS);
  const tb = mainTok('barked', 0);
  const before = pending.length;
  W.openWordPop('barked', tb);
  const p = pending[before];
  assert.ok(tb.classList.contains('w-tok--sel'));
  W.closeWordPop();
  assert.equal(selAll().length, 0);
  assert.equal(popEl.hidden, true);
  assert.equal(W.wordPopOpen, false);
  await resolveEntry(p, DATA.barked);
  assert.equal(popEl.hidden, true, '迟到响应不得显示浮层');
  assert.equal(popEl.innerHTML, '', '迟到响应不得写入内容');
  assert.equal(W.wordPopOpen, false);
  assert.equal(selAll().length, 0, '迟到响应不得复活高亮');
  assert.equal(tb.getAttribute('aria-current'), null);
  assert.equal(tb.classList.contains('w-tok--sel'), false);
  // 重新点同一词（被丢弃的响应不应写入缓存）：重新发起请求，返回后正常高亮
  const before2 = pending.length;
  W.openWordPop('barked', tb);
  assert.equal(pending.length, before2 + 1, '被丢弃的响应不应污染缓存');
  assert.ok(tb.classList.contains('w-tok--sel'));
  await resolveEntry(pending[before2], DATA.barked);
  assert.deepEqual(hitList(popEl), [{ label: '过去式', value: 'barked' }]);
  assert.equal(W.selectedEl, tb);
  assert.equal(selAll().length, 1);
  W.closeWordPop();
  assert.equal(selAll().length, 0);
});

step('12. 样式：选中有不依赖 :hover 的基础规则并压过 --hl:hover；词形命中规则覆盖 .wf b/.wf i', async () => {
  const clean = cssSource.replace(/\/\*[\s\S]*?\*\//g, '');
  const topLevel = stripAtBlocks(clean);
  const rules = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(topLevel))) {
    const selectors = m[1].split(',').map(s => s.trim()).filter(Boolean);
    rules.push({ selectors, body: m[2].replace(/\s+/g, ' ').trim() });
  }
  const idx = pred => rules.findIndex(pred);
  const selIdx = idx(r => r.selectors.includes('.w-tok--sel'));
  const hlHoverIdx = idx(r => r.selectors.includes('.w-tok--hl:hover'));
  const hoverIdx = idx(r => r.selectors.includes('.w-tok:hover'));
  assert.ok(selIdx > 0 && hlHoverIdx > 0 && hoverIdx > 0, '应有 :hover 规则与 .w-tok--sel 规则');
  const selRule = rules[selIdx];
  assert.ok(selRule.selectors.includes('.w-tok--hl.w-tok--sel'), '选中的词形高亮词元也要有对应选择器');
  assert.ok(selRule.selectors.includes('.w-tok--sel:hover'), '选中后继续悬停仍保持选中外观');
  assert.ok(/(^|;)background:var\(--brand\)(;|$)/.test(selRule.body), '选中背景用实心品牌色，与 hover 浅底不同');
  assert.ok(/(^|;)color:var\(--paper\)(;|$)/.test(selRule.body), '选中文字用纸白色反字');
  assert.ok(/(^|;)font-weight:700(;|$)/.test(selRule.body));
  assert.ok(selIdx > hlHoverIdx, '.w-tok--sel 必须排在 .w-tok--hl:hover 之后，才能覆盖后者的金色字');
  assert.ok(selIdx > hoverIdx, '.w-tok--sel 必须排在 .w-tok:hover 之后');
  const hitIdx = idx(r => r.selectors.length === 1 && r.selectors[0] === '.wf--hit');
  const wfBIdx = idx(r => r.selectors.length === 1 && r.selectors[0] === '.wf b');
  const wfIIdx = idx(r => r.selectors.length === 1 && r.selectors[0] === '.wf i');
  const hitBIdx = idx(r => r.selectors.length === 1 && r.selectors[0] === '.wf--hit b');
  const hitIIdx = idx(r => r.selectors.length === 1 && r.selectors[0] === '.wf--hit i');
  assert.ok(hitIdx > 0 && wfBIdx > 0 && wfIIdx > 0 && hitBIdx > 0 && hitIIdx > 0, '应有 .wf--hit 相关规则');
  assert.ok(hitIdx > wfBIdx, '.wf--hit 背景补丁应排在 .wf 之后');
  assert.ok(/(^|;)background:var\(--brand-soft\)(;|$)/.test(rules[hitIdx].body), '命中项用浅品牌色底');
  // 命中项的文字用墨色而不是品牌色：淡品牌底上的小字号品牌字在浅色主题下对比度不足 4.5:1，
  // 用 --ink 可随主题自适应，靠“淡品牌底 + 品牌描边 + 加粗”表达命中，文字对比度仍达标。
  assert.ok(hitBIdx > wfBIdx && /(^|;)color:var\(--ink\)(;|$)/.test(rules[hitBIdx].body) && /font-weight:800/.test(rules[hitBIdx].body), '.wf--hit b 应改用墨色并加重到 800');
  assert.ok(hitIIdx > wfIIdx && /(^|;)color:var\(--ink\)(;|$)/.test(rules[hitIIdx].body) && /font-weight:600/.test(rules[hitIIdx].body), '.wf--hit i 应改用墨色并加粗到 600');
  assert.ok(!/!important/.test(selRule.body + rules[hitIdx].body + rules[hitBIdx].body + rules[hitIIdx].body), '不靠 !important');
  // 源码层：选中类只有“添加”和“清除”两处，没有 mouseleave/pointerleave 等临时移除逻辑
  const codeOnly = pageSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.equal((codeOnly.match(/w-tok--sel/g) || []).length, 2, 'w-tok--sel 只应在 markSelectedTok 添加、clearSelectedTok 移除各出现一次');
  assert.ok(!/mouse(leave|out)|pointer(leave|out)/.test(pageSource), '不应由鼠标移出事件移除已点词高亮');
  assert.ok(/\.wpop\{[^}]*background:var\(--surface-2\)/.test(clean), '浮层底色仍为不透明表面色（未改动）');
});

function stripAtBlocks(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const at = css.indexOf('@', i);
    if (at < 0) { out += css.slice(i); break; }
    out += css.slice(i, at);
    const brace = css.indexOf('{', at);
    if (brace < 0) break;
    let depth = 1, j = brace + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    i = j;
  }
  return out;
}

(async () => {
  for (const s of steps) {
    await s.fn();
    console.log('✓ ' + s.name);
  }
  console.log('\n全部通过：' + steps.length + ' 组用例（真实 en 适配器 + word-page.js 切片 + word.css）');
})().catch(err => {
  console.error('\n✗ 测试失败：');
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
