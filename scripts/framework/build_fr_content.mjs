// Build the French language pack payload from the read-only v0.2.5 corpus.
// Input on stdin: <books JSON>\n<<<SPLIT>>>\n<raw words JSON>.
// Usage: (git show 8b93061:app/modules/learning/data_fr_books.json; printf '\n<<<SPLIT>>>\n'; ...) | node scripts/framework/build_fr_content.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import path from 'node:path';

const input = fs.readFileSync(0, 'utf8');
const [booksRaw, rawWords] = input.split('\n<<<SPLIT>>>\n');
if (!booksRaw || !rawWords) throw new Error('missing input halves (books/words)');
const src = JSON.parse(booksRaw);
const rawData = rawWords.trim() === 'FROM_BOOKS' ? { words: src.vocabulary.flatMap(g => g.words || []) } : JSON.parse(rawWords);
const rawByText = new Map((Array.isArray(rawData) ? rawData : rawData.words || []).map(w => [w.text, w]));

// 2026-12-18 proofreading: these buckets are project course stages inherited from the old
// v0.2.5 arrangement. They are NOT certified CEFR levels or DELF/DALF exam syllabi.
const STAGE = {
  '入门 · A0–A1': '入门', '基础 · A2': '基础', '进阶 · B1': '进阶',
  starter: '入门', foundation: '基础', practical: '进阶',
  A0: '入门', A1: '入门', A2: '基础', B1: '进阶'
};
const BOOK_INFO = {
  'fr-starter': { title: '法语 A1', stage: 'A1', desc: '字母、发音与 A1 基础词汇、语法、阅读。' },
  'fr-foundation': { title: '法语 A2', stage: 'A2', desc: 'A2 日常词汇、语法与阅读。' },
  'fr-practical': { title: '法语 B1', stage: 'B1', desc: 'B1 词汇、语法与阅读。' },
  'fr-all': { title: '法语 A1–B1', stage: 'A1–B1', desc: 'A1–B1 全部词汇、语法与阅读合集。' }
};
const projectStage = (value) => STAGE[value] || value;
const cleanCourseDesc = (text) => String(text || '')
  .replace(/\b(?:A0|A1|A2|B1|B2|C1|C2|CEFR|DELF|DALF)\b/g, '')
  .replace(/\s{2,}/g, ' ').replace(/^[ ·:：-]+|[ ·:：-]+$/g, '').trim();

const LICENSE_MAP = {
  text: 'FreeDict fra-eng（GPL-2.0-or-later，衍生释义映射保留署名）与 FrequencyWords（MIT）',
  zh: '项目课程原创释义（CC BY 4.0）；旧版 72 词为项目课程原创释义',
  en: 'FreeDict fra-eng / Honey 英文释义经流水线映射；仅作溯源展示',
  example_id: 'Tatoeba 法语例句（CC BY 2.0 FR），保留句子 ID',
  example_zh_id: 'Tatoeba 中文译文（CC BY 2.0 FR），保留句子 ID'
};
const groups = (src.vocabulary || []).map((g, gi) => ({
  group: g.group,
  group_en: g.group_en || '',
  words: (g.words || []).map((w) => {
    const isLegacy = !w.source;
    const raw = rawByText.get(w.text) || w;
    const out = {
      text: w.text,
      zh: w.zh || '',
      en: w.en || '',
      example: w.example || '',
      example_zh: w.example_zh || '',
      example_id: w.example_id || '',
      example_zh_id: w.example_zh_id || '',
      frequency_rank: w.frequency_rank ?? null,
      level: w.level ? projectStage(w.level) : (isLegacy ? (g.group_en || g.group) : ''),
      source: w.source || 'authored-curriculum-v0.2.5',
      gender: isLegacy && w.roman ? w.roman : '',
      fields: {
        text: 'FreeDict via ECDICT / FrequencyWords',
        zh: isLegacy ? '项目 v0.2.5 法语课程词条（CC BY 4.0）' : 'ECDICT 英文释义经本地中文转译，未逐条人工核验',
        en: isLegacy ? '项目 v0.2.5 法语课程词条（CC BY 4.0）' : 'FreeDict / Honey 英文释义（流水线映射）',
        example: w.example_id ? 'Tatoeba（CC BY 2.0 FR），句子 ID ' + w.example_id : '项目 v0.2.5 法语课程例句（CC BY 4.0），无逐句 ID',
        example_zh: w.example_zh_id ? 'Tatoeba 中文译文（CC BY 2.0 FR），句子 ID ' + w.example_zh_id : (w.example_zh ? '项目 v0.2.5 法语课程译文（CC BY 4.0），无逐句 ID' : '未收录（无可合法引用的中文译文）'),
        gender: isLegacy && w.roman ? '项目 v0.2.5 课程词条原有语法性别标记（非音标）' : '未收录'
      }
    };
    // Keep every original field that is not aliased, so upstream additions are not silently dropped.
    for (const k of Object.keys(raw)) {
      if (!(k in out) && k !== 'roman') out['raw_' + k] = raw[k];
    }
    out.license = isLegacy ? '项目课程 CC BY 4.0（原始逐字段出处未随旧版保留）' : 'Tatoeba CC BY 2.0 FR；课程与释义流水线见 fields 与 fr-NOTICE.md';
    out.reviewed = false;
    return out;
  })
}));
const payload = {
  schema: 2, lang: 'fr', name: '法语', native: 'Français',
  vocabulary: groups,
  phrases: (src.phrases || []).map(p => ({ ...p, level: projectStage(p.level || '') })),
  grammar: (src.grammar || []).map(g => ({ ...g, level: projectStage(g.level || '') })),
  readings: (src.readings || []).map(r => {
    const out = { ...r, level: projectStage(r.level_stage || r.level || '') };
    delete out.level_stage;
    return out;
  }),
  books: (src.books || []).map(b => {
    var info = BOOK_INFO[b.id];
    if (!info) throw new Error('Unexpected French book id: ' + b.id);
    return { id: b.id, title: info.title, stage: info.stage, desc: info.desc, filters: b.filters || {} };
  }),
  stats: {
    ...(src.stats || {}),
    level_distribution: { '入门': 600, '基础': 600, '进阶': 600, '旧主题词': 72 },
    grading: '课程导航采用语言+级别简称（A1/A2/B1），沿用项目原有阶段划分；不代表官方考试认证或逐条对照官方考纲。'
  },
  license: {
    data: 'Tatoeba CC BY 2.0 FR；原创课程 CC BY 4.0；FreeDict GPL-2.0-or-later（衍生映射署名）；FrequencyWords MIT；ECDICT MIT（仅本地查询，不重分发）',
    reviewed: false,
    note: '旧版语料迁移，未独立人工审校；无可信来源的字段保持未收录，不用英语内容顶替。课程名使用语言+级别简称，沿用项目阶段划分，不代表官方认证。'
  }
};
const json = Buffer.from(JSON.stringify(payload), 'utf8');
const gz = zlib.gzipSync(json, { level: 9 });
const b64 = gz.toString('base64');
const outDir = path.resolve('web/framework/languages');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const content = '/* Generated from read-only v0.2.5 French corpus; see docs/languages/fr/fr-NOTICE.md.\n * source: 8b93061:app/modules/learning/data_fr_books.json + legacy words map\n * payload sha256=' + sha(json) + ' bytes=' + json.length + ' gzip=' + gz.length + '\n * proofread 2026-12-18: visible grade labels normalized to project stages (no CEFR/DELF claim).\n */\n' +
  'window.__DS_FR_CONTENT_B64__ = ' + JSON.stringify(b64) + ';\n';
fs.writeFileSync(path.join(outDir, 'fr-content.js'), content);
const meta = { schema: payload.schema, sourceCommit: '8b93061', payloadSha256: sha(json), payloadBytes: json.length, gzipBytes: gz.length, base64Bytes: b64.length, words: groups.reduce((a, g) => a + g.words.length, 0), groups: groups.length, phrases: payload.phrases.length, grammar: payload.grammar.length, readings: payload.readings.length, books: payload.books.length, proofread: '2026-12-18: 用户可见课程阶段改为项目层级入门/基础/进阶；不冒称 CEFR/DELF。' };
fs.writeFileSync(path.resolve('docs/languages/fr/content-build.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta));
