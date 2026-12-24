/* AI 工作台 v5 前端回归（静态断言，不启浏览器）：
 * 统一图片库 / 识图设置 / 封面编辑与改名 / 对话式结果卡 / 书架改版 / 精讲恒右侧 / 词卡完整 + 蓝牙保活。
 * 真实浏览器交互另由 .tmp 下的临时副本实测覆盖；这里锁住契约，防止后续改动静默回退。
 * Run: node tests/test_ai_v5_media.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'web', 'framework', 'ai', 'ai-studio.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'web', 'framework', 'ai', 'ai-studio.css'), 'utf8');
const shared = fs.readFileSync(path.join(root, 'web', 'ds-shared.js'), 'utf8');

function has(s, label, msg) { assert.ok(s.includes(label), (msg || 'missing') + ': ' + label); }
function section(source, startMarker, endMarker) {
  const a = source.indexOf(startMarker); assert.ok(a >= 0, '缺少片段 ' + startMarker);
  const b = source.indexOf(endMarker, a + startMarker.length);
  assert.ok(b > a, '缺少结束片段 ' + endMarker);
  return source.slice(a, b);
}

// 1. 统一图片库：「我的图片」入口在书架顶部，弹窗里能筛选、识图、设为封面、删除。
has(js, "async function refreshMedia()");
has(js, "api('/media?filter=all')");
has(js, "function renderMediaLibrary(el)");
has(js, "function renderMediaTarget(el)");
has(js, "function mediaById(id)");
has(js, "function deleteMedia(id)");
has(js, "function visionMedia(id, force)");
has(js, 'data-st="media-open"', '书架顶部缺少「我的图片」入口');
has(js, 'data-st="media-filter"');
has(js, 'data-st="media-vision"');
has(js, 'data-st="media-delete"');
has(js, 'data-st="media-set-cover"');
has(js, 'data-st="media-target-pick"');
has(js, "safeCoverUrl", '封面 URL 白名单必须允许 /api/ai/workbench/media/');
has(js, "workbench\\/(images|media)\\/[A-Za-z0-9._-]+", 'safeCoverUrl 应同时放行旧 images 与统一图片库 media');

// 2. 识图模型设置（可选）：留空沿用主对话模型；可保存、可清除。
has(js, 'id="stVisionBase"');
has(js, 'id="stVisionModel"');
has(js, 'id="stVisionKey"');
has(js, 'data-st="vision-save"');
has(js, 'data-st="vision-clear"');
has(js, "async function saveVisionConfig(clear)");
has(js, "api('/vision-config')");
has(js, '识图模型（可选）');

// 3. 封面编辑弹窗：AI 生成候选（不自动应用，选中保存才生效）、上传图片、从图库选、恢复默认书脊、书名内联改名。
has(js, "function openCoverEditor(kind, id)");
has(js, "async function coverGenerate()");
has(js, "async function coverUploadFile(file)");
has(js, "async function saveCoverEdit()");
has(js, "function coverRenameInline()");
has(js, "function openBookRename(id)");
has(js, "async function saveBookRename()");
has(js, 'data-st="cover-edit-open"', '书卡/文件夹缺少「换封面」入口');
has(js, 'data-st="cover-tab"');
has(js, 'data-st="cover-generate"');
has(js, 'data-st="cover-pick"');
has(js, 'data-st="cover-save"');
has(js, 'stCoverUploadFile');
has(js, '恢复默认书脊');
has(js, '保存并应用');
has(js, 'data-st="book-rename-open"', '书卡 ⋯ 菜单缺少「重命名」入口');
has(js, 'data-st="book-rename-save"');
has(js, 'stBookTitleDraft');
has(js, "api('/media/generate'", '封面 AI 候选必须走后端图片库登记接口');
has(js, "'/api/ai/workbench/media/upload?source=upload'", '封面「上传图片」必须走统一图片库上传');

// 4. 对话中 AI 生成的封面候选：书和文件夹都要有「设为封面」按钮，点击后写回对应对象并登记用途。
has(js, 'data-st="image-set-cover"');
has(js, 'data-st="image-set-folder-cover"', '对话结果卡缺少「设为文件夹封面」按钮');
has(js, "function setImageAsFolderCover(folderId, url, btn)");
has(js, 'meta.cover_folder_id');
has(js, "act === 'image-set-folder-cover'");

// 5. 书架视觉改版：暖纸底 + 文件夹层格 + 竖版封面书卡；旧版底部图片横条撤掉（入口收进右上角）。
has(js, "function v5BookCardHtml(b)");
has(js, "function v5ArtCoverHtml(a)");
has(js, "function folderCoverHtml(f)");
has(js, 'class="v5-folder-row"');
has(js, 'class="v5-folder-main"');
has(js, 'class="v5-folder v5-folder-add-tile"');
has(js, 'class="v5-book"');
has(js, 'v5-cover v5-cover-img');
has(js, 'v5-cover-tag');
has(js, 'v5-btn-gold');
has(css, '.v5-shelf{');
has(css, '.v5-folder-row{');
has(css, '.v5-book{');
has(css, '.v5-cover-img img{');
has(css, '.v5-cover-tag{');
has(css, '.v5-cover-edit{');

// 6. 精讲固定右侧停靠：explain 面板不再走底部横条（仅窄屏 <900 回退底部），正文让位重排不遮挡。
section(js, "wantBottom = D.readerPanel === 'explain' ? window.innerWidth < 900 : shell.clientWidth < 1360;", "shell.classList.toggle('is-dock-right'");
has(js, "shell.classList.toggle('is-dock-right', !!html && !wantBottom);");
has(css, '.st-reader-shell.is-dock-right');

// 7. 词卡：从顶部完整显示（只在自己内部滚动），发音按钮紧挨单词/音标旁；关闭词卡不再连带关闭精讲。
has(css, '.st-wpop{position:fixed;z-index:150;display:block;width:min(380px,calc(100vw - 20px));max-height:min(640px,calc(100vh - 24px));overflow-y:auto');
has(css, '.st-wpop__head{display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:4px 8px;padding-right:26px;margin-bottom:2px}');
has(css, '.st-wpop__speak{display:inline-flex;align-items:center;gap:4px;flex:none');
has(js, '.st-word-pop, #stWordPop, .st-wpop, [data-st="wordpop-close"], [data-st="wordpop-speak"]', '点词卡 ✕/发音 不能被精讲 dock 的「点击外部关闭」误判');
// 旧的「占满整行、单词与按钮各靠一边」布局必须移除。
assert.ok(!css.includes('justify-content:space-between;gap:10px;padding-right:26px;margin-bottom:2px}'), '词卡标题行不应再两端对齐');
// 旧词卡高度上限 360px 会把内容截掉。
assert.ok(!css.includes('width:min(360px,calc(100vw - 20px));max-height:min(360px,calc(100vh - 20px));overflow-y:auto'), '旧词卡限高应被移除');

// 8. 蓝牙耳机断联又重连（v5）：
//    - 朗读/提示音/设置期间用 20Hz、0.00002 的极小振荡器保住蓝牙输出通道；停止播放时必须收掉。
//    - devicechange 连续触发合并成 700ms 防抖；在途路由探测复用同一个 Promise，不再并发互相覆盖；播放时路由最多每 8 秒复查一次。
has(shared, 'function outputNeedsStream() { return !!(modalOpen || volumeCue || play.state !== \'idle\'); }');
has(shared, 'function syncOutputKeepAlive()');
has(shared, 'osc.frequency.value = 20;');
has(shared, 'gain.gain.value = 0.00002;');
has(shared, 'function scheduleRouteRefresh()');
const sched = section(shared, 'function scheduleRouteRefresh()', 'function refreshOutputMode(force)');
has(sched, '}, 700);', 'devicechange 防抖应为 700ms');
has(sched, 'refreshOutputMode(true)');
const refresh = section(shared, 'function refreshOutputMode(force) {', 'function applySink(audio)');
has(refresh, 'if (outputRoutePromise) return outputRoutePromise;', '在途路由探测必须复用，避免并发抖动');
has(shared, '> 8000', '播放时路由复查最多每 8 秒一次');
const devch = section(shared, "addEventListener('devicechange'", "addEventListener('visibilitychange'");
has(devch, 'scheduleRouteRefresh();', 'devicechange 应走防抖刷新');
assert.ok(!devch.includes('refreshOutputMode'), 'devicechange 不应直接强制刷新路由');
const stopFn = section(shared, 'function stopInternal(silent)', 'function stop() { stopInternal(false); }');
has(stopFn, 'syncOutputKeepAlive();', 'stop() 即使不走 setState 也必须释放蓝牙保活振荡器');
const watch = section(shared, 'function syncRouteWatch()', 'function setAudioVolume(');
assert.ok(!watch.includes('setInterval('), '不再用 1.5 秒定时器强制刷新输出路由');
const playDue = section(shared, 'var dueRefresh =', 'readyRoute.then');
has(playDue, '> 8000');
has(playDue, 'refreshOutputMode(true)');
has(playDue, 'Promise.resolve(outputRoute)');

console.log('OK tests/test_ai_v5_media.js');
