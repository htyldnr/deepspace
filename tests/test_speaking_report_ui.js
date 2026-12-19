/* Speaking handout renderer regression (no browser needed).
 * Run: node tests/test_speaking_report_ui.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'framework', 'ai', 'ai-app.js'), 'utf8');
const start = source.indexOf('function speakingReportHtml(r)');
const end = source.indexOf('/* ---------- 对话工坊', start);
assert.ok(start > 0 && end > start, 'speakingReportHtml must be extractable');
const escStart = source.indexOf('function esc(s){');
const escEnd = source.indexOf('\n', source.indexOf('function escAttr(s)', escStart));
const code = source.slice(escStart, escEnd) + '\n' + source.slice(start, end) +
  '\nfunction icoSpeaker(){ return "[speaker]"; }\nthis.render = speakingReportHtml;';
const context = vm.createContext({});
vm.runInContext(code, context);
const render = context.render;

const evidence = { learner_turns: 2, recorded_turns: 1, total_recorded_seconds: 4.2 };
const base = {
  title: '咖啡馆点单', summary: '表达清楚。', overall: 82, basis_label: '表达 + 发音听辨参考',
  scores: { task: 85 },
  strengths: [{ title: '礼貌', evidence: 'Please. <script>alert(1)</script>', detail: '好', audio_url: '/api/voice/recordings/x.wav' }],
  priorities: [], turn_feedback: [], drills: [], evidence
};
const available = Object.assign({}, base, {
  pronunciation: {
    available: true, score: 81, band: '基本可辨', message: '机器听辨参考',
    engine: '本地多语种声学听辨引擎', label: '发音清晰度（参考）：81',
    turns: [
      { turn: 2, available: true, score: 81, audio_url: '/api/voice/recordings/ab.wav',
        expected_preview: '<a b>', heard_preview: 'a c',
        words: [
          { word: 'coffee', reading: 'k ɔ f i', status: 'check', differences: [{ expected: 'ɔ', heard: 'ɑ', issue: 'changed' }] },
          { word: '<img src=x onerror=alert(1)>', reading: 'test', status: 'good', differences: [] }
        ] }
    ]
  }
});
const html = render(available);
assert.match(html, /class="spk-listen"/);
assert.match(html, /发音听辨参考/);
assert.match(html, /参考分/);
assert.match(html, /<b>81<\/b>/);
assert.match(html, /class="spk-word is-check"/);
assert.match(html, /class="spk-word is-good"/);
assert.match(html, /src="\/api\/voice\/recordings\/ab\.wav"/);
assert.match(html, /预期读音：k ɔ f i；听辨差异：ɔ → ɑ/);
assert.match(html, /&lt;a b&gt;/);
assert.match(html, /不等于你读错/);
assert.doesNotMatch(html, /<img src=x/);
assert.doesNotMatch(html, /<script>alert/);
assert.match(html, /表达参考分由模型依据本次转写文本给出/);
assert.match(html, /不是专业发音认证/);
assert.equal((html.match(/class="spk-listen"/g) || []).length, 1, 'only recorded/evaluated turns render in the acoustic section');

const unavailable = Object.assign({}, base, {
  pronunciation: { available: false, score: null, label: '发音评估：未执行', message: '本轮没有可用录音，不评分。' }
});
const off = render(unavailable);
assert.doesNotMatch(off, /class="spk-listen"/);
assert.match(off, /class="spk-pron"/);
assert.match(off, /发音评估：未执行/);
assert.match(off, /本轮没有可用录音，不评分/);
assert.match(off, /本次未产生发音参考分/);
assert.equal(render({}), '');
console.log('speaking report UI tests passed');
