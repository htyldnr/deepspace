/* 拼写练习：输入超过目标长度时截断（2026-12-24 主人反馈：多打字母不再无限堆叠红色虚线框）。
 * 行为：只保留前 target 个字符单位；短输入原样保留（空格照常）；Backspace 删最后输入字母；
 * 输入框/槽位/删除三者一致，槽位数量永远等于目标词长度。
 * Run: node tests/test_word_spell_limit.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'framework', 'pages', 'word-page.js'), 'utf8');

function extractFn(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, '缺少函数 ' + name);
  let i = source.indexOf('{', start), depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return source.slice(start, i);
}

const sandbox = { JUDGE: { units: (s) => Array.from(String(s || '')) } };
vm.createContext(sandbox);
vm.runInContext(extractFn(src, 'spellPracticeText'), sandbox);
vm.runInContext(extractFn(src, 'spellClipTyped'), sandbox);
const clip = sandbox.spellClipTyped;

// 超长：截到目标长度（多打的字符被忽略）
assert.equal(clip('abcdef', 'abc'), 'abc');
assert.equal(clip('Apples', 'apple'), 'Apple');
assert.equal(clip('abc', 'a'), 'a');
// 短语去空白后按目标长度截断
assert.equal(clip('ab cd', 'a b c'), 'abc');
// 不超长：原样返回（保留空格，短输入绝不截断）
assert.equal(clip('ab', 'abc'), 'ab');
assert.equal(clip('a b', 'a b c'), 'a b');
assert.equal(clip('', 'abc'), '');
assert.equal(clip(null, 'abc'), '');
// 目标为空时不容纳任何字符
assert.equal(clip('abc', ''), '');

// 旧行为（继续追加红色 xchar 槽位）必须彻底移除
assert.ok(!src.includes('className = \'xchar\''), '不应再创建 xchar 槽位');
assert.ok(!src.includes("className = 'xchar'"), '不应再创建 xchar 槽位');
assert.ok(!src.includes('typedUnits.slice(units.length)'), '不应再追加超出目标长度的字符');
assert.ok(!src.includes("x.className = 'xchar'"), '增量刷新不应再创建 xchar');
// commitSpellInput 必须调用截断并同步输入框
assert.ok(src.includes('const limited = spellClipTyped(normalized, w);'), 'commitSpellInput 必须截断输入');
assert.ok(src.includes('inpEl.value = limited;'), '截断后必须把输入框值同步为有效输入');
const commit = extractFn(src, 'commitSpellInput');
assert.ok(!commit.includes('.xchar'), 'commit 不应再有 xchar 逻辑');

console.log('OK tests/test_word_spell_limit.js');
