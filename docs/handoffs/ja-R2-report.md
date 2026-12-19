# 日语窗口 R2 交付报告

- 范围：日语自有范围（`web/ja-word.html`、`web/ja-grammar.html`、`web/ja-reading.html`、`web/ja-ai.html` 及 `web/framework/languages/ja*.css/js`、日语数据/notice）；未改共享层、英语或其他语种文件。
- 结论：**日语 R2 专项通过**（37/37 真实 Edge 检查，0 console/page error）。R2 只覆盖入口/交互与回归，不等于 R4 书籍内容达标；R4 见 `docs/handoffs/ja-R4-book-standard.md`。

## 1. 已完成并验证

| R3 反馈 | 实际落地 | 证据 |
|---|---|---|
| P2/P3 拓展与教材区分 | 共享选择器把日语 2 个主题词表（`ja-theme-basic` 24、`ja-theme-life` 48）及 `ja-grammar-talk` 放入「拓展·可选」虚线区，教材/考纲词书留在教材区；日语自建 extras 已移除，统一走共享扩展，不重复渲染 | `.ja-dev/shots/r2-03-picker-extensions-light.png`、`r2-10-picker-extensions-dark.png`、`r2-07-grammar-picker-extensions-light.png`、`r2-13/16` 窄屏 |
| P4 点击跳动 | 日语主题 `ja-theme-polish.css` 禁止 `.page` 重放 fadein；`.wrow`/卡片/图标/按钮 hover/active `transform:none`，重渲染不移动页面；共享选择器弹层 `animation:none` | 37/37 检查中包含 row bbox y/位移、`.page animation=none`、点行后位置稳定；实图 `r2-01/04/05` |
| P5 多余发音圆圈 | 日语主题去掉 `.spk/.phon .spk/.ph .spk/.speak` 的边框/圆底/阴影/宽高环，保留内联喇叭图形、点击热区、`:focus-visible` 轮廓与颜色反馈 | 检查含计算样式 `border:0/bg:transparent`；实图 `r2-01`（列表）、`r2-14`（语法例句） |
| P6 hover/点击发白 | 日语主题统一暖色 hover 反馈（浅色 `rgba(173,57,46,.07)`，深色 `rgba(240,155,135,.10)`），不闪白、不位移；按钮/页签/侧栏/行/抽屉内选择器入口一致 | 检查含浅/深 hover 背景精确值与位移；实图 `r2-01/06/12/15` |
| P7 阅读降级可选拓展 | 阅读入口默认隐藏；共享选择器点击「阅读·独立拓展」的「添加」后左侧栏底部才出现阅读（持久化 `ds-shared-extensions-v1`），再移除即隐藏；直接进入日语阅读页会保持/启用该拓展以便使用；AI 页默认不显示阅读入口 | 检查 rail 默认 `["学习日历","基础学习","语法学习","AI 助手"]`；添加后出现阅读；`r2-05`（添加后）、`r2-06`（阅读页）、`r2-13/16`（添加按钮） |
| P10 最左入口/六语种 | 共享层已在最左 rail 底部、全局设置上方放语言/教材入口；共享选择器显示 EN/JA/DE/FR/ES/KO 六语种。该两项由全局共享层整改实现，日语只回归验证并使用 | 实图 `r2-01/09/15/17` 左下入口；picker 实图 `r2-02/03/10/13/16` |
| 日语基线不回归 | 词表 453/词量/搜索/详情/发音/练习/语法知识优先/阅读/AI 均保持；窄屏 390、浅/深主题、无横向溢出、无 console/page error | `.ja-dev/qa-ja-r2.log`；`r2-12/14/15/17` |

### 本轮日语自有改动

1. `web/framework/languages/ja-theme-polish.css`：仅作用于 `html[data-theme-pack="sakura-torii"]`，实现稳定 hover/active、移除页面入场重放、喇叭去重圈/焦点态、共享选择器在日语主题下的 hover 适配。
2. `web/ja-word.html`、`web/ja-grammar.html`、`web/ja-reading.html`、`web/ja-ai.html`：仅引入上述样式表（AI 页同样受益，不改变 AI 业务逻辑）。
3. R2 早期临时自建 extras JS/CSS 已移除，改由共享层统一提供拓展分区/持久化，避免两套 UI 冲突；未修改共享层、英语、其他语种。

## 2. 真实浏览器回归证据

- 执行：`node .ja-dev/qa-ja-r2.mjs`（独立 QA 端口 8817、隔离数据目录，不碰用户库；Edge + Playwright-core）。
- 结果日志：`.ja-dev/qa-ja-r2.log`；**SUMMARY 37/37 passed**，浅色/深色/390 窄屏 console/page error 均为空。
- 覆盖点：六语种选择器与分区、默认阅读隐藏、添加/移除阅读入口及持久化、教材区切换、全部主题 4 个日语页可访问名称/页面加载、词/语法 hover 无位移与暖色不闪白、发音去重圈、`.page animation:none`、桌面与窄屏无横向溢出、深色主题保持、语法/单词/阅读/AI 均正常渲染。
- 截图：`.ja-dev/shots/r2-*.png`（含浅/深桌面、浅/深 390 窄屏、选择器拓展区、添加阅读后 rail、语法/单词窄屏等）。

## 3. 仅实现未验证 / 已知未验证项

- **真实系统日语 IME 输入**：本轮 R2 未重新用 Windows 系统日语输入法逐键回归；沿用日语模块既有的 IME 合成事件测试与真实键盘拼写回归（`compositionstart/end`、合成期间不判错），不把模拟事件等同于真实系统 IME 人工确认。
- **人工听觉**：所有朗读为浏览器 TTS/系统语音，未人工听音确认音质/发音；不能声称已人工试听。
- **AI 真实模型生成**：R2 仅回归日语 AI 页面能按当前语言渲染/无错误；模型回答质量与未配置状态不作为 R2 内容达标证据（R3 已有独立联调证据，本轮未重新计费调用）。
- **崩溃/卡顿（P9）**：无复现日志/转储，日语本轮未定位根因，不声称已修复。
- **P1/P8/P10 共享能力**：由全局共享层与 AI 接入负责；日语只读验证，不修改共享归属。

## 4. 文件清单（主要）

- 报告：`docs/handoffs/ja-R2-report.md`（本文件）、`docs/handoffs/ja-R4-book-standard.md`
- 日语主题样式：`web/framework/languages/ja-theme-polish.css`
- 日语入口：`web/ja-word.html`、`web/ja-grammar.html`、`web/ja-reading.html`、`web/ja-ai.html`（均未纳入提交操作；工作树保持未提交状态）
- QA 脚本/日志/截图：`.ja-dev/qa-ja-r2.mjs`、`.ja-dev/qa-ja-r2.log`、`.ja-dev/shots/r2-*.png`
