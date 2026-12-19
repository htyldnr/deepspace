#!/usr/bin/env node
// Parallel-development ownership guard for DeepSpace.
// Usage:
//   node scripts/framework/check_parallel_scope.mjs --lang ko --files web/framework/languages/ko.js web/ko-word.html
//   git diff --name-only <base> | node scripts/framework/check_parallel_scope.mjs --lang ko --files -
//   node scripts/framework/check_parallel_scope.mjs --role integrator --files <any paths...>
//   node scripts/framework/check_parallel_scope.mjs --self-test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '../..');
const contractPath = path.join(root, 'web/framework/ownership.json');

export function normalizePath(input, workspaceRoot = root) {
  let p = String(input || '').trim().replace(/\\/g, '/');
  const absRoot = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '');
  if (p.toLowerCase().startsWith(absRoot.toLowerCase() + '/')) p = p.slice(absRoot.length + 1);
  p = p.replace(/^\.\//, '').replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  if (!p) throw new Error('empty path');
  if (p.startsWith('/') || /^[A-Za-z]:\//.test(p)) throw new Error(`absolute path is not allowed: ${input}`);
  if (p.split('/').includes('..')) throw new Error(`parent traversal is not allowed: ${input}`);
  return p;
}

function globToRegex(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        re += '.*';
        i++;
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
    }
  }
  return new RegExp('^' + re + '$');
}

export function compileContract(contract, lang) {
  const shared = (contract.shared || []).map(p => ({ raw: p, re: globToRegex(p) }));
  const ownedPatterns = [
    ...(contract.languageOwned || []),
    ...((contract.legacyLanguageOwned && contract.legacyLanguageOwned[lang]) || [])
  ].map(p => p.replace(/\{code\}/g, lang));
  const owned = ownedPatterns.map(p => ({ raw: p, re: globToRegex(p) }));
  return {
    classify(p) {
      const sharedHit = shared.find(item => item.re.test(p));
      if (sharedHit) return { owner: 'shared', rule: sharedHit.raw };
      const ownedHit = owned.find(item => item.re.test(p));
      if (ownedHit) return { owner: 'language', rule: ownedHit.raw };
      return { owner: 'unclassified', rule: '' };
    }
  };
}

export function checkFiles({ contract, role = 'language', lang = '', files = [] }) {
  if (role === 'integrator') return { ok: true, role, files: files.map(f => ({ path: f, owner: 'integrator' })), violations: [] };
  if (!/^[a-z]{2,3}$/.test(lang)) throw new Error(`invalid --lang code: ${lang || '(missing)'} (expected lowercase ISO-like code, e.g. ko, fr, de, es)`);
  const compiled = compileContract(contract, lang);
  const results = [];
  const violations = [];
  for (const raw of files) {
    const p = normalizePath(raw);
    const hit = compiled.classify(p);
    results.push({ path: p, ...hit });
    if (hit.owner === 'shared') violations.push({ path: p, reason: `共享路径只能由集成窗口修改（命中 ${hit.rule}）` });
    else if (hit.owner === 'unclassified') violations.push({ path: p, reason: '未分类路径；先请集成者在 ownership.json 定界，不要直接改' });
    else if (!p.includes(lang)) violations.push({ path: p, reason: `路径不含语种代码 ${lang}，疑似越界` });
  }
  return { ok: violations.length === 0, role: 'language', lang, files: results, violations };
}

function selfTest() {
  const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
  const expect = (name, result, ok) => {
    if (result.ok !== ok) {
      console.error(`not ok - ${name}:`, JSON.stringify(result, null, 2));
      process.exit(1);
    }
    console.log('ok - ' + name);
  };
  const run = (lang, files) => checkFiles({ contract, lang, files });
  expect('own adapter + entry + theme + handoff are allowed', run('ko', [
    'web/framework/languages/ko.js', 'web/ko-word.html',
    'web/framework/theme/ko-hanji.css', 'docs/handoffs/ko-integration.md'
  ]), true);
  expect('another language files are not owned by this window', run('ko', ['web/framework/languages/fr.js']), false);
  expect('shared controller is blocked', run('ko', ['web/framework/pages/word-page.js']), false);
  expect('shared global settings are blocked', run('ko', ['web/ds-shared.js']), false);
  expect('shared language switch is blocked', run('ko', ['web/framework/language-switch.js']), false);
  expect('manifest is blocked', run('ko', ['web/framework/module-manifest.json']), false);
  expect('backend and migrations are blocked', run('ko', ['app/modules/ai/languages.py', 'migrations/010_x.sql']), false);
  expect('another language page is blocked', run('ko', ['web/ja-word.html']), false);
  expect('legacy Japanese QA directory belongs to ja only', run('ko', ['.ja-dev/qa-ja-flow.mjs']), false);
  expect('ja legacy QA directory is allowed for ja', run('ja', ['.ja-dev/qa-ja-flow.mjs']), true);
  expect('unclassified new path fails closed', run('ko', ['web/something-new.js']), false);
  expect('integrator may edit shared files', checkFiles({ contract, role: 'integrator', files: ['web/framework/pages/word-page.js'] }), true);
  expect('path traversal rejected', (() => { try { normalizePath('../x.js'); return { ok: true }; } catch (_) { return { ok: false }; } })(), false);
  console.log('parallel scope self-test passed');
}

function parseArgs(argv) {
  const args = { role: 'language', lang: '', files: [], selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--self-test') args.selfTest = true;
    else if (a === '--lang') args.lang = String(argv[++i] || '').toLowerCase();
    else if (a === '--role') args.role = String(argv[++i] || '');
    else if (a === '--files') {
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) args.files.push(argv[++i]);
    } else throw new Error(`unknown argument: ${a}`);
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.selfTest) {
      selfTest();
      process.exit(0);
    }
    if (!['language', 'integrator'].includes(args.role)) throw new Error('--role must be language or integrator');
    if (args.files.length === 1 && args.files[0] === '-') {
      args.files = fs.readFileSync(0, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    }
    if (!args.files.length) {
      console.error('No files supplied. Pass --files <paths...> or pipe a newline-separated list with --files -');
      process.exit(2);
    }
    const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
    const result = checkFiles({ contract, role: args.role, lang: args.lang, files: args.files });
    if (result.role === 'integrator') {
      console.log(`PASS integrator scope: ${result.files.length} file(s) declared as shared/integration changes`);
      process.exit(0);
    }
    for (const item of result.files) {
      console.log(`${item.owner === 'language' ? 'PASS' : 'FAIL'} ${item.owner.padEnd(12)} ${item.path}${item.rule ? '  [' + item.rule + ']' : ''}`);
    }
    if (result.ok) {
      console.log(`PASS scope guard: ${result.files.length} file(s) belong to language=${result.lang}`);
      process.exit(0);
    }
    console.error(`\nBLOCKED: ${result.violations.length} path(s) are outside language=${result.lang} ownership.`);
    for (const v of result.violations) console.error(`- ${v.path}: ${v.reason}`);
    console.error('Move shared changes into docs/handoffs/' + result.lang + '-integration.md and let the integrator window apply them.');
    process.exit(1);
  } catch (err) {
    console.error('scope guard error: ' + err.message);
    process.exit(2);
  }
}
