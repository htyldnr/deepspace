// Contract guard for the six-language document refactor.
// Run from the repository root: node scripts/framework/test_six_language_documents.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const web = path.join(root, 'web');
const read = rel => fs.readFileSync(path.join(web, rel), 'utf8');
let failed = 0;
function check(name, condition, detail) {
  if (condition) console.log('ok - ' + name);
  else { failed += 1; console.error('not ok - ' + name + (detail ? ' :: ' + detail : '')); }
}

const langs = ['en', 'ja', 'de', 'fr', 'es', 'ko'];
const generated = read('framework/pages/module-document.js');
for (const l of langs) {
  const html = read(`${l}-word.html`);
  check(`${l} word is a thin generated document`, html.length < 2000 && /module-document\.js/.test(html) && html.includes(`data-lang="${l}"`) && html.includes('data-module="word"'));
}
for (const l of langs.filter(x => x !== 'en')) {
  for (const mod of ['grammar', 'reading']) {
    const html = read(`${l}-${mod}.html`);
    check(`${l} ${mod} is a thin generated document`, html.length < 2000 && /module-document\.js/.test(html) && html.includes(`data-lang="${l}"`) && html.includes(`data-module="${mod}"`));
  }
}
check('legacy English word URL is the same thin adapter', read('word-module.html').length < 2000 && /module-document\.js/.test(read('word-module.html')));
const cfgBlock = generated.slice(generated.indexOf('var CONFIG = {'), generated.indexOf('var WORD = {'));
const wordBlock = generated.slice(generated.indexOf('var WORD = {'), generated.indexOf('var m = CONFIG[code]'));
check('shared generator declares six language configs and six word layouts once', langs.every(l => new RegExp('\\b' + l + '\\s*:\\s*\\{').test(cfgBlock) && new RegExp('\\b' + l + '\\s*:\\s*\\{').test(wordBlock)));
check('one generator handles word, grammar and reading kinds', /word:\s*'单词'/.test(generated) && /grammar:\s*'语法'/.test(generated) && /reading:\s*'阅读'/.test(generated));
for (const l of langs) {
  const file = l === 'en' ? 'ai-module.html' : `${l}-ai.html`;
  const html = read(file);
  check(`${l} AI keeps original shared assistant inside the shell`, html.length < 2000 && html.includes('ai-shell.js') && html.includes('data-lang="' + l + '"') && /ai-app\.js/.test(html));
  check(`${l} AI adds only the lightweight collapsible insight card`, /ai-insight\.css/.test(html) && /ai-insight\.js/.test(html) && !/ai-workbench\.(js|css)/.test(html));
  check(`${l} AI loads the integrated studio without restoring the retired separate app`, /ai-studio\.css/.test(html) && /ai-studio\.js/.test(html) && !/ai-workbench\.(js|css)/.test(html));
  check(`${l} AI uses shared course catalog and language switcher`, /course-catalog\.js/.test(html) && /language-switch\.js/.test(html) && /ds-shared\.js/.test(html));
}
check('legacy English chat URL uses the same original assistant', read('ai-chat.html').includes('/static/framework/ai/ai-shell.js') && read('ai-chat.html').includes('data-lang="en"') && read('ai-chat.html').includes('/static/framework/ai/ai-insight.js'));
check('retired full-page workbench files are removed', !fs.existsSync(path.join(web, 'framework/ai/ai-workbench.js')) && !fs.existsSync(path.join(web, 'framework/ai/ai-workbench.css')));
check('calendar remains one shared document', read('study-calendar.html').length < 50000 && /calendar-app\.js/.test(read('study-calendar.html')));
const appShell = read('framework/app-shell.js');
check('English grammar and phonetic stay separate entries without losing kind', /kind:\s*'grammar'/.test(appShell) && /kind:\s*'phonetic'/.test(appShell) && /q\.get\('kind'\)\s*===\s*'phonetic'\s*\?\s*'phonetic'\s*:\s*'grammar'/.test(appShell));
if (failed) { console.error(`\n${failed} six-language document checks failed.`); process.exit(1); }
console.log('\nAll six-language document contract checks passed.');
