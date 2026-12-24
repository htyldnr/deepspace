/* B3/B5 阅读器前端回归（静态断言，不启浏览器）。
 * Run: node tests/test_ai_reader_upgrade.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const js = fs.readFileSync(path.join(__dirname, '..', 'web', 'framework', 'ai', 'ai-studio.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'framework', 'ai', 'ai-studio.css'), 'utf8');

function has(s, label) { assert.ok(s.includes(label), 'missing: ' + label); }

// 字号 4 档 / 行距 3 档 / 记忆
has(js, "FONT_STEPS = [15, 17, 19, 22]");
has(js, "LINE_STEPS = [1.65, 1.95, 2.25]");
has(js, "localStorage.setItem(LS_READ_PREFS");
has(js, "loadReaderPrefs();");
has(css, "--rd-size");
has(css, "--rd-line");

// 目录 / 字体面板 / 精讲互斥（同一个 readerPanel 状态；v3.1 改为底部停靠，切页/点空白/ESC 都会收起）
has(js, "if (D.readerPanel === 'toc') { closeReaderDock(); }");
has(js, "if (D.readerPanel === 'font') { closeReaderDock(); }");
has(js, "if (D.readerPanel) { closeReaderDock(); return; }");
has(js, "data-st=\"reader-toc\"");
has(js, "data-st=\"reader-font-toggle\"");
has(js, "本文无章节");
has(js, "目录加载失败");
has(js, "本文无章节");

// 统一分页阅读（2026-12-23 主人反馈后：去掉滚动/翻页切换与滚轮翻页，改为大众分页）
has(js, "function gotoPage(value)");
has(js, "function turnPage(delta)");
has(js, "function pageItemsOf(page)");
has(js, "function readerPageTitleHtml(a)");
has(js, "function ensurePagedLayout()");
has(js, "function paintPagedReader(dir)");
has(js, "D.readerMode = 'paged'");
has(js, "data-st=\"reader-page-jump\"");
has(js, "data-st=\"reader-page-go\"");
has(js, "id=\"stPageInput\"");
has(js, "data-st=\"reader-page-prev\"");
has(js, "data-st=\"reader-page-next\"");
has(css, ".st-paged-wrap:hover .st-page-edge");
has(css, "@keyframes stPageNext");
has(css, "is-paged-scroll");
has(css, "is-turn-next");
has(css, ".is-tall-page");
assert.ok(!js.includes('setReaderPagingMode'), '不应再有滚动/翻页切换函数');
assert.ok(!js.includes('reader-pagemode'), '不应再有滚动/翻页切换按钮');
assert.ok(!js.includes("addEventListener('wheel'"), '不应再有滚轮翻页');
assert.ok(!js.includes('分页显示失败'), '不应再有分页失败回退滚动');

// 电子书进度写库：章 + 节 + pct，翻页/滚动防抖，切页立即保存
has(js, "function flushBookProgress(immediate)");
has(js, "function scheduleBookProgress()");
has(js, "api('/books/' + encodeURIComponent(a.book_id) + '/progress'");
has(js, "last_article_id: lastId");
has(js, "function bookChaptersOf(a)");
has(js, "data-st=\"chapter-jump\"");
has(js, "st-read-progress");
has(js, "prog.chapter + ' / ' + prog.total + ' 章");
has(js, "function isReadArt(a) { return !!(a && (a.kind === 'reading' || a.kind === 'book')); }");
has(js, "addEventListener('pagehide'");

// 双语：缺译段落占位「暂无译文」、错位段标「待校对」、按章懒翻译只显式触发
has(js, "暂无译文");
has(js, "待校对");
has(js, "翻译本章");
has(js, "function translateCurrentChapter()");
has(js, "/artifacts/' + encodeURIComponent(a.id) + '/translate'");
has(js, "st-notrans-banner");
has(js, "st-level-hint");
has(js, "与你当前阶段");
has(css, ".st-notrans");
has(css, ".st-toc");

// 原有阅读能力不能丢
for (const k of ["st-mode-switch", "reader-speak", "reader-pause", "reader-stop", "ask-modify", "wordPopOpen", "function readerHtml()"]) {
  has(js, k);
}

// 普通阅读稿目录分组（每节 4 段，>60 段每节 6 段）+ 顶栏换行可见性 + 位置记忆（2026-12-23）
has(js, "function readerTocGroups(a)");
has(js, "if (n <= 9) return 2;");
has(js, "data-st=\"reader-toc-group\"");
has(js, "function jumpReaderSection(index)");
has(js, "var tocGroups = isBook ? null : readerTocGroups(a);");
has(js, "tocGroups.length >= 2");
has(js, "function loadReaderPosData(a)");
has(js, "posEntry.block = Number(itsP[0].pi) || 0");
has(js, "if (Number(rp.block) > 0) D.restoreSection = Number(rp.block);");
has(js, "if (isBookArt(D.artifact)) scheduleBookProgress(); else saveReaderPos();");
has(css, ".st-reader-topbar{min-height:54px;");
has(css, "flex-wrap:wrap;overflow:visible}");
has(css, ".st-toc-tt small{");

// 用户画像（AI 对你的了解）：功能保留、放到侧栏底部、默认收起
has(js, "var LS_FACTS = 'ds-ai-insight-collapsed-v2';");
has(js, "D.profileCollapsed = localStorage.getItem(LS_FACTS) !== '0';");
has(js, "data-st=\"toggle-insight\"");
has(js, "stInsightCard");
has(css, ".side>#stInsightCard");

console.log('OK tests/test_ai_reader_upgrade.js');

// 阅读器 v3（2026-12-24 主人反馈）：每页内容量可调 / 精讲浮层不挤压正文 / 实色面板 / 进度与偏好写后端库（所有语种）
has(js, '阅读器 v3.1');
has(js, 'var DENSITY = [');
has(js, "data-st=\"reader-density\"");
has(js, "api('/reader/state');");
has(js, "api('/reader/state?artifact_id=' + encodeURIComponent(D.artifact.id))");
has(js, "api('/reader/prefs', { method: 'PUT'");
has(js, "api('/reader/progress', { method: 'PUT'");
has(js, "fetch('/api/ai/workbench/reader/progress', { method: 'PUT'");
has(js, "function syncReaderProgress(immediate, keepalive)");
has(js, "function applyReaderPrefs(p)");
has(js, "refreshReaderPrefs()");
has(js, "D.restorePage = Math.max(0, Number(pg.page_index) || 0)");
has(js, "function currentReaderProgressPayload()");
has(js, 'reader-density');
has(js, 'D.densityLevel = Math.max(0, Math.min(4');
has(js, '自动保存 · 所有语种通用');
has(js, '纸更长、每页装更多；字号和行距不变');
// 分页纸张必须同时带 st-paged-paper 类，否则退回基础 .st-paper 样式导致段距过大与裁切
has(js, "st-paged st-paged-paper");
// 阅读器 v3.1：每页内容量 = 纸更长（字号 / 行距 / 段距 / 版心宽度不变）；精讲 / 设置 / 目录底部停靠不遮正文；切页 / 点空白 / ESC 自动收起
has(js, "function readerDockHtml(a)");
has(js, "function updateReaderDock()");
has(js, "function closeReaderDock()");
has(js, "function closeReaderPanelsState()");
has(js, "function refreshExplainView()");
has(js, "paper.style.height = paperH + 'px'");
has(js, "var paperH = Math.max(300, Math.round(baseH * (Number(dzNow.len) || 1)));");
has(js, "var baseH = (stRoot && stRoot.clientHeight) ? stRoot.clientHeight : (window.innerHeight || 720);");
has(js, "el.closest('#stReaderDock, .st-reader-dock')");
has(js, 'st-reader-shell');
has(js, "'<div class=\"st-reader-dock\" id=\"stReaderDock\">'");
has(js, "'<div class=\"st-explain-dock\" role=\"region\" aria-label=\"本句精讲\">'");
has(js, "D.readerPanel = 'explain'");
has(js, "D.readerScroll = 0; D.readerIgnoreScrollUntil = Date.now() + 120;");
has(js, "syncReaderProgress(false);");
has(css, '.st-reader-shell{');
has(css, '.st-reader-dock{');
has(css, '.st-explain-dock{');
has(css, '.st-reader-dock .st-toc{position:static;');
has(css, '.st-reader-dock .st-font-pop{position:static;');
has(css, '.st-reader-scroll.is-paged-scroll{overflow-y:auto;overflow-x:hidden;');
has(css, '.st-paged-paper .st-prose .rpara{margin:0 0 1.05em}');
assert.ok(!js.includes('--rd-gap:') && !js.includes('--rd-cols-gap:'), 'v3.1 不再用间距变量压缩版式');
assert.ok(!js.includes('fontScale'), 'v3.1 每页内容量不得缩放字号');
assert.ok(!js.includes('has-explain'), '精讲不再给正文加挤压类');
// 精讲不再给正文加 has-explain 挤压类
assert.ok(!js.includes("has-explain' : '') + '\"><div class=\"st-paged-wrap\""), '精讲不应再挤压正文版心');
// 设置变更不再清空分页键（保留旧页作为 prevPos 以停留在当前阅读位置）
assert.ok(!js.includes("saveReaderPrefs(); D.pagesFor = ''; renderContent(); return;"), '字体/行距/密度变更不应重置分页定位');
has(css, '.st-reader-dock .st-font-pop{position:static;');
has(css, '.st-font-pop{background:var(--paper)');
has(css, '.st-toc{background:var(--paper)');
has(css, '.st-reader-scroll.is-paged-scroll .st-prose-zh{font-size:calc(var(--rd-size,17px) - 1px)');
assert.ok(!css.includes('st-font-pop{position:fixed;top:62px;right:18px;width:min(320px,calc(100vw - 24px));z-index:40;background:var(--surface-1)') || css.indexOf('.st-font-pop{background:var(--paper)') > css.indexOf('.st-font-pop{position:fixed'), 'v3 的后置覆盖应晚于旧规则');


// 阅读器 v4（2026-12-24 晚，主人反馈）：成对段落分页 / 精讲右侧停靠（固定原句+解析滚动）/ 回正文定位高亮 / 顶栏精简+全屏沉浸 / 词卡发音 / 对话附件
has(js, '阅读器 v4');
has(js, "'<div class=\"st-paper-cols st-paged-cols st-pairs-cols'");
has(js, "class=\"st-pairs st-prose'");
has(js, "probePairs.innerHTML = pairHtml(pi0);");
has(js, "var heights = [];");
has(js, "if (expBlock >= 0) {");
has(js, "o.className = 'st-pairs st-prose' + (origOnly ? ' only-orig' : '');");
has(js, "'<div class=\"st-explain-fixed\"><div class=\"st-ex-head\">");
has(js, "'<div class=\"st-explain-scroll\"><div class=\"st-ex-body\">");
has(js, "data-st=\"ex-locate\"");
has(js, "function scrollToSelectedSentence()");
has(js, "function toggleImmersive()");
has(js, "function exitImmersive(silent)");
has(js, "data-st=\"reader-immersive\"");
has(js, "st-imm-hide");
has(js, "is-immersive");
has(js, "addEventListener('fullscreenchange'");
has(js, "function speakWordPop(word)");
has(js, "data-st=\"wordpop-speak\"");
has(js, "data-st=\"chat-attach-file\"");
has(js, "id=\"stChatAttachInput\"");
has(js, "addEventListener('paste'");
has(js, "function addChatFiles(list)");
has(js, "function removeChatFile(idx)");
has(js, "function refreshChatAttachBar()");
has(js, "function userAttachmentsHtml(atts)");
has(js, "async function uploadChatAttachment(sid, item)");
has(js, "/api/ai/workbench/sessions/' + encodeURIComponent(sid) + '/attachments'");
has(js, "function safeAttachUrl(u)");
has(js, "function pendingAttachmentsHtml()");
has(js, "if (view === 'chat') D.scrollBottom = true;");
has(js, "if (D.view === 'reader' && D.artifact && isReadArt(D.artifact)) { updateReaderDock(); ensurePagedLayout(); }");
assert.ok(!js.includes('stPagedZh'), 'v4 成对段落只保留一个 st-pairs 容器');
assert.ok(!js.includes('st-explain-panel'), 'v4 精讲改用右侧停靠 .st-explain-dock，不再用旧浮层类');
assert.ok(!js.includes("has-explain"), '精讲不应再挤压正文');
has(css, ".st-reader-shell{flex-direction:row;align-items:stretch}");
has(css, ".st-reader-dock{flex:0 0 clamp(330px,30vw,430px);");
has(css, ".st-explain-fixed{flex:none;");
has(css, ".st-explain-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;");
has(css, ".st-pairs{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);");
has(css, ".st-pairs.only-orig{grid-template-columns:minmax(0,1fr)}");
has(css, ".st-pair{display:contents}");
has(css, ".studio .rsent.is-selected{background-color:#ffe08a!important;");
has(css, ".st-wpop__speak{");
has(css, ".st-attach-bar{");
has(css, ".st-msg-img{");
has(css, "@media(max-width:900px){");
console.log('OK tests/test_ai_reader_upgrade.js (v4)');
