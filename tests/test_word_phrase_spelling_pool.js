/*
 * 本轮回归：词组整段着色、词组拼写不要求输入空格、已学词按大组/小组查看。
 * 运行：node tests/test_word_phrase_spelling_pool.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'web/framework/pages/word-page.js'), 'utf8');
const en = require('../web/framework/languages/en.js');

function sliceBetween(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, '源码切片标记缺失: ' + startMarker + ' / ' + endMarker);
  return source.slice(start, end);
}
function escapeHTML(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 1. 词组示例整段命中；不相关的单词和短语片段不被误着色。
const tokenBox = { LANG: { tokens: en.tokens }, esc: escapeHTML };
vm.runInNewContext(
  sliceBetween('function wordTokens(text, headword, extraForms){', 'function synTokensHTML(text){') +
  '\nthis.render = wordTokens;',
  tokenBox
);
const sentence = 'The engine broke down, so the breakdown delayed the breakdown lane.';
const marked = tokenBox.render(sentence, 'break down');
const phraseHighlights = marked.match(/w-tok--hl/g) || [];
assert.equal(phraseHighlights.length, 1, '只有整段 broke down 应命中词组一次');
assert.ok(marked.includes('data-w="break down">broke down</span>'), '应整段着色并保留屈折后的原文');
assert.ok(!marked.includes('data-w="break">break</span>'), 'breakdown 内的片段不应被当成独立命中');

// 2. 拼写判定与展示：答案空格不占槽，输入仍保留原文；错字/多字继续标红。
const FW = {
  runtime: {},
  languages: { register() {} },
  storage: {},
  util: {}
};
const fwBox = { console, setTimeout, clearTimeout, Promise, URL, URLSearchParams, FW, DSFramework: FW };
fwBox.window = fwBox;
fwBox.globalThis = fwBox;
fwBox.self = fwBox;
vm.createContext(fwBox);
vm.runInContext(fs.readFileSync(path.join(root, 'web/framework/runtime.js'), 'utf8'), fwBox);
const JUDGE = FW.runtime.createInputJudge(en);
const spellBox = { JUDGE, esc: escapeHTML, TXT: { spellingInputAria: '拼写输入' } };
vm.runInNewContext(
  'function spellCharEquals(a, b){ return JUDGE.equal(a, b); }\n' +
  sliceBetween('function spellPracticeText(value){', 'function spellHintText(s, target){') +
  '\nthis.api = { spellPracticeText, spellSlotWordStarts, spellAnalyze, spellEntryHTML };',
  spellBox
);
const S = spellBox.api;
assert.equal(S.spellPracticeText(' break \t down '), 'breakdown');
assert.deepEqual(Array.from(S.spellSlotWordStarts('break down')), [false, false, false, false, false, true, false, false, false]);
assert.equal(S.spellSlotWordStarts('break down').length, 9, '词组间距只做展示，不额外增加槽位');
assert.equal(S.spellAnalyze({ typed: 'breakdown' }, 'break down').complete, true);
assert.equal(S.spellAnalyze({ typed: 'break down' }, 'break down').complete, true);
assert.equal(S.spellAnalyze({ typed: 'break  down' }, 'break down').complete, true);
assert.equal(S.spellAnalyze({ typed: 'break dawn' }, 'break down').error, true);
assert.equal(S.spellAnalyze({ typed: 'breakdowns' }, 'break down').tooLong, true);
const typed = S.spellEntryHTML({ typed: 'break down', composing: false, revealed: true, skipped: false }, 'break down');
assert.ok(typed.includes('value="break down"'), '输入框保留用户原文，不在输入时硬删空格');
assert.ok(typed.includes('class="slots ok"'), '带空格输入正确后应显示答对状态');
assert.equal((typed.match(/slot--word-start/g) || []).length, 1, 'down 首字母仍按词组间距展示');
const wrong = S.spellEntryHTML({ typed: 'break dxwn', composing: false }, 'break down');
assert.ok(wrong.includes('class="slot filled bad">x</span>'), '错字应标红');
const extra = S.spellEntryHTML({ typed: 'breakdowns', composing: false }, 'break down');
assert.ok(extra.includes('class="slots bad"') && !extra.includes('class="xchar"'), '超出目标长度的字符不再生成额外红框（2026-12-24 新需求：只保留目标槽位）');

// 3. 已学词沿用总词表分组：每小组 20 词、每大组 10 小组；旧页码越界时安全回到全部已学。
const poolBox = { wlGroups: () => 20, store: { ui: { bigGroups: 10, poolTab: 0 } } };
vm.runInNewContext(
  sliceBetween('function poolBigCount(count){', 'function poolBodyHTML(){') +
  '\nthis.api = { poolBigCount, poolActiveTab, poolTabsHTML };',
  poolBox
);
const P = poolBox.api;
assert.equal(P.poolBigCount(0), 0);
assert.equal(P.poolBigCount(1), 1);
assert.equal(P.poolBigCount(200), 1);
assert.equal(P.poolBigCount(201), 2);
assert.equal(P.poolBigCount(251), 2);
poolBox.store.ui.poolTab = 2;
assert.equal(P.poolActiveTab(251), 2, '第 2 大组有词时应保留选中');
assert.equal(P.poolActiveTab(200), 0, '旧页码超过新分组数时回退到全部已学');
assert.equal(P.poolActiveTab(0), 0);
const tabs = P.poolTabsHTML(251);
assert.equal((tabs.match(/data-act="pool-tab"/g) || []).length, 3, '应有全部已学 + 2 个大组');
assert.ok(tabs.includes('data-tab="2" role="tab" aria-selected="true"'), '有内容的第 2 大组保持选中');
const resetTabs = P.poolTabsHTML(200);
assert.equal((resetTabs.match(/data-act="pool-tab"/g) || []).length, 2, '只有 200 词时不应显示空的第 2 大组');
assert.ok(resetTabs.includes('data-tab="0" role="tab" aria-selected="true"'), '越界后旧 tab 不再高亮');

console.log('通过：词组整段着色、拼写允许空格/省略空格并保留错字提示、已学词分组越界回退');
