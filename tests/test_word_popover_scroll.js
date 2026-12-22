/* 查词浮层滚动回归（no browser needed）.
 * Run: node tests/test_word_popover_scroll.js
 *
 * 录屏问题：在词条卡里点 little 打开浮层，滚轮一滚浮层就消失，鼠标继续滚到背后的词条详情。
 * 根因：window 的 capture scroll 监听把 #wordPop 自身的滚动也当成页面滚动，直接 closeWordPop。
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const pageSource = fs.readFileSync(path.join(ROOT, 'web', 'framework', 'pages', 'word-page.js'), 'utf8');
const cssSource = fs.readFileSync(path.join(ROOT, 'web', 'framework', 'styles', 'word.css'), 'utf8');

// 1) 浮层可滚动，并且滚到顶/底时不把滚动链传给正文（否则正文 scroll 仍会触发关闭）。
const cssNoComments = cssSource.replace(/\/\*[\s\S]*?\*\//g, '');
const wpopRule = cssNoComments.match(/(?:^|\})\s*\.wpop\{([^}]*)\}/);
assert.ok(wpopRule, '应存在 .wpop 基础样式');
assert.match(wpopRule[1], /overflow:auto/, '浮层自身必须可滚动');
assert.match(wpopRule[1], /overscroll-behavior:contain/, '浮层边界不得把滚轮链到正文');

// 2) 捕获 scroll 监听的判定：浮层自身/内部节点滚动保留，外部页面滚动才关闭。
const helper = pageSource.match(/function isWordPopScroll\(target\)\s*\{[\s\S]*?\n  \}/);
const handler = pageSource.match(/window\.addEventListener\('scroll',\s*e\s*=>\s*\{[\s\S]*?\n  \},\s*true\);/);
assert.ok(helper, '应存在 isWordPopScroll(target) 判定');
assert.ok(handler, '应注册 scroll 捕获监听');

const state = { open: true, closed: 0, listeners: [] };
const sandbox = {
  closeWordPop() { state.closed++; state.open = false; },
  window: {
    addEventListener(type, fn, capture) { state.listeners.push({ type, fn, capture }); }
  }
};
Object.defineProperty(sandbox, 'wordPopOpen', { get: () => state.open });
vm.runInNewContext(helper[0] + '\n' + handler[0] + '\nthis.isWordPopScroll = isWordPopScroll;', sandbox);
assert.equal(state.listeners.length, 1);
const listener = state.listeners[0];
assert.equal(listener.type, 'scroll');
assert.equal(listener.capture, true, '背景容器滚动不冒泡，仍须用捕获监听关闭浮层');

const popSelf = { id: 'wordPop', closest: sel => (sel === '#wordPop' ? { id: 'wordPop' } : null) };
const popDescendant = { id: 'wordPop-example', closest: sel => (sel === '#wordPop' ? { id: 'wordPop' } : null) };
const outside = { closest: () => null };
for (const target of [popSelf, popDescendant]) {
  state.open = true;
  listener.fn({ target });
  assert.equal(state.open, true, '浮层自身或其内部节点滚动不得关闭浮层');
  assert.equal(state.closed, 0);
}
state.open = true;
listener.fn({ target: outside });
assert.equal(state.open, false, '背后页面滚动仍应关闭浮层，避免浮层脱离单词');
assert.equal(state.closed, 1);

state.open = true;
listener.fn({ target: {} });
assert.equal(state.open, false, '不支持 closest 的 Document/Window 目标仍按外部滚动处理');
state.open = false;
listener.fn({ target: outside });
assert.equal(state.closed, 2, '已关闭时外部滚动不应重复关闭');

console.log('全部通过：查词浮层自身滚动保留、边界滚动链隔离、外部滚动关闭');
