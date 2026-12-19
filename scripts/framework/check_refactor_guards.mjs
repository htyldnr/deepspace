#!/usr/bin/env node
/* Regression guards for the six-language single-shell refactor.
 * Run from the repository root: node scripts/framework/check_refactor_guards.mjs
 * These are deliberately source-level invariants; browser checks cover rendering.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const web = path.join(root, 'web');
const read = rel => fs.readFileSync(path.join(web, rel), 'utf8');
const failures = [];
function ok(condition, message) { if (!condition) failures.push(message); }

const shells = read('framework/app-shell.js');
const picker = read('framework/language-switch.js');
const pickerCss = read('framework/styles/language-switch.css');
const deShell = read('framework/languages/de-shell.js');

// A hidden preload or a restored URL must never write the shared profile.
ok(!/putLearning\s*\(/.test(deShell), 'de-shell.js must not persist a language on boot');
ok(/function\s+whenReady\s*\(/.test(shells), 'shell must expose an explicit readiness gate');
ok(/shell\.whenReady\s*\(/.test(picker), 'picker must wait for the destination document before activating it');
ok(/scheduleWarm\s*\(/.test(shells), 'shell must prebuild sibling languages while idle');
ok(/\.rail__pick\s*\{\s*display\s*:\s*none\s*!important/.test(pickerCss), 'legacy per-page language button must stay hidden');

// AI keeps the original shared assistant inside the persistent frame. The
// learner-profile card is a small collapsible enhancement, not another app.
const aiInsight = read('framework/ai/ai-insight.js');
const aiApp = read('framework/ai/ai-app.js');
const aiStudio = read('framework/ai/ai-studio.js');
const aiStudioCss = read('framework/ai/ai-studio.css');
ok(/api\/ai\/workbench\/profile/.test(aiInsight), 'ai-insight.js must use the learner-profile API');
ok(/ds-ai-insight-collapsed-v1/.test(aiInsight) && /state\.collapsed/.test(aiInsight), 'AI profile card must stay collapsible and remember its state');
ok(/DSAI_PERSONAL_CONTEXT/.test(aiInsight) && /DSAI_PERSONAL_CONTEXT/.test(aiApp), 'saved learner preferences must reach the existing AI request context');
ok(/window\.DSAIStudio\s*&&\s*window\.DSAIStudio\.active/.test(aiApp), 'AI studio must be able to take over the old AI boot without starting two apps');
ok(/legacy.*===.*'1'/.test(aiStudio) && /'\/api\/ai\/workbench'\s*\+\s*path/.test(aiStudio), 'AI studio must keep a legacy route and use the real workbench APIs');
ok(/DSVoice/.test(aiStudio) && /'\/api\/aichat'\s*\+\s*path/.test(aiStudio) && /oldConfigApi\('\/config'\)/.test(aiStudio), 'AI studio must reuse the existing speech and AI config APIs');
ok((aiStudio.match(/DSLearningCourse/g) || []).length >= 2 && /data-st="toggle-insight"/.test(aiStudio), 'AI studio must stay on the shared course catalog and keep a collapsible insight card');
ok(/\.st-paper-cols\s*\{[^}]*grid-template-columns\s*:\s*(?:repeat\(2|1fr 1fr)/.test(aiStudioCss) && /@media\(max-width:720px\)/.test(aiStudioCss), 'AI studio must keep the two-column reading layout and a phone breakpoint');
for (const lang of ['en', 'ja', 'de', 'fr', 'es', 'ko']) {
  const name = lang === 'en' ? 'ai-module.html' : `${lang}-ai.html`;
  const html = read(name);
  ok(new RegExp(`ai-shell\\.js(?:\\?[^"]*)?" data-lang="${lang}"`).test(html), `${name}: missing original shared AI shell for ${lang}`);
  ok(!/DSAI_PAGE\s*=/.test(html) && !html.includes('ai-app.css'), `${name}: layout/profile must not be duplicated in the document`);
  ok(html.includes('/static/framework/ai/ai-app.js') && html.includes('/static/framework/ai/ai-insight.js'), `${name}: missing original AI runtime or lightweight insight card`);
  ok(html.includes('/static/framework/ai/ai-insight.css'), `${name}: missing collapsible insight styles`);
  ok(html.includes('/static/framework/ai/ai-studio.js') && html.includes('/static/framework/ai/ai-studio.css'), `${name}: missing integrated AI studio runtime or styles`);
  ok(html.includes('/static/framework/course-catalog.js'), `${name}: missing shared course catalog`);
  ok(html.includes('/static/framework/language-switch.js'), `${name}: missing shared language switcher`);
  ok(!/ai-workbench\.(js|css)/.test(html), `${name}: retired full-page workbench must not be loaded`);
}
ok(/ai-shell\.js[^>]*data-lang="en"/.test(read('ai-chat.html')) && !/ai-workbench/.test(read('ai-chat.html')), 'ai-chat.html: legacy chat URL must use the original shared assistant');
ok(read('ai-chat.html').includes('/static/framework/ai/ai-studio.js'), 'ai-chat.html: legacy chat URL must also get the integrated studio');
ok(!fs.existsSync(path.join(web, 'framework/ai/ai-workbench.js')), 'retired full-page workbench runtime must stay removed');
ok(/static_revalidate_middleware/.test(fs.readFileSync(path.join(root, 'main.py'), 'utf8')), 'static assets must revalidate to prevent stale AI entry pages');
for (const name of ['ko-grammar.html', 'ko-reading.html']) {
  ok(!/class="rail__pick"/.test(read(name)), `${name}: obsolete duplicate word-learning button must be removed from markup`);
}

if (failures.length) {
  console.error(`REFACTOR GUARDS FAILED (${failures.length})`);
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
console.log('REFACTOR GUARDS OK: shell readiness, idle isolation, shared AI builder/profiles, no duplicate rail controls');
