# 韩语 R5 书单补齐与共享侧栏选择器整合报告

> **历史报告（保留当日结果）**：本文记录的“入门 A1–A2 / 基础 A2–B1 / 进阶 B1–B2”、独立专项词书与旧共享侧栏测试属于 R5 当时快照；2026-12-18 晚校对后，当前 `ko-content.js` / `ko.js` 仅以项目阶段与 Krdict 初/中/高级编排表述，不冒称 CEFR/TOPIK 官方等级。共享统一课程壳已变更，本报告的旧选择器结果不再作为当前验收。

日期：2026-12-18　分支：`rebuild/english-baseline`　范围：韩语 owned 路径 + 用户明确授权的共享选择器韩语目录。

> 更新说明：本文件 18:00 前的版本写的是“共享选择器仍只有 3 册、待主窗口集成”。18:20 后用户直接要求在本窗口整合共享左侧栏选择器，并明确要求分级/阶段必须对得上真实内容（包括语法）。主窗口的 `web/framework/language-switch.js` 已按该授权更新并完成真实验证；旧“待集成”表述由本版取代。

## 1. 书单与真实分级

- 9 本韩语词书：3 本水平教材 `ko-starter`（1,689 词，入门 A1–A2，12 课/6 篇）、`ko-foundation`（3,570 词，基础 A2–B1，15 课/6 篇）、`ko-practical`（4,539 词，进阶 B1–B2，14 课/6 篇）；合集 `ko-all`（9,798 词，仅词汇复习，语法/阅读合集单独在各自选择器）；5 本词性专项 `ko-nouns` 6,956、`ko-verbs` 1,354、`ko-adjectives` 732、`ko-adverbs` 565、`ko-function` 162（数词 61 + 代词 37 + 冠形词 45 + 感叹词 19）。
- 专项只按 Krdict 已有多词性字段做规则筛选，**不是官方 TOPIK 分级、不是人工逐条审校**；仅词表/单词学习，不进入语法或阅读书单。名词/副词等无合法活用数据时不伪造活用。
- 语法 41 课按真实所属册展示：入门 12（은/는 vs 이/가 起）、基础 15（은/는 与 이/가 至 -아/어야 하다/되다）、进阶 14（将来时 -(으)ㄹ 거예요 起，中段含 -(으)면 좋겠다，末课 -았/었어야 했는데）。阅读 18 篇：入门 6、基础 6、进阶 6（A1 3、A2 3、B1 6、B2 6）。
- 本轮在 `scripts/content_pipeline/ko/build_ko_content.py` 加入项目编写/AI 整理的 `grammar_fixes` 并重建 `web/framework/languages/ko-content.js`：如 이에요/예요 收音规则、现在时缩合、-(으)면 좋겠다 词干与原形例句等 8 处语法准确性/自然度修订。**这些修订未经韩语母语专家独立审校，不标已验证**；讲解/题目/阅读/短语仍为项目编写，待独立审校。

## 2. 本语种侧验证（R5 专项 + 主回归）

环境：Microsoft Edge 159.0.4402.55 headless（Playwright Core），自有端口 `127.0.0.1:8744` + 隔离数据 `.lang-dev/ko/data-r5`（不碰真实 `data/`）。

- `KO_QA_ORIGIN=http://127.0.0.1:8744 node .lang-dev/ko/qa.mjs` → **ALL PASS (47 checkpoints), screenshots=86**，退出码 0；报告 `.lang-dev/ko/qa-report.json` `ok=true`。覆盖单词完整流程（今日词卡/键盘/学习/巩固/翻译/拼写合成期/刷新持久化/复习/自由练习/错题/学习账本）、语法讲解→巩固→错题→重练→已学刷新保持、阅读文章→点词→加生词本→理解题→刷新保持、R2 共享选择器入口/拓展/进度隔离、R4 去占位、桌面 1440×920 与 390×844 浅/深无 console/page error 且无横向溢出。
- `node .lang-dev/ko/books-qa.mjs` → **BOOKS QA ALL PASS, screenshots=6**，退出码 0（7 个 PASS 检查点）；证据 `.lang-dev/ko/books-report.json`、`.lang-dev/ko/books-run.log`。
- `node .lang-dev/ko/selector-qa.mjs` → **ALL PASS (14 checkpoints)**，退出码 0，截图 17；证据 `.lang-dev/ko/selector-report.json`。

### 共享左侧栏选择器真实验证（18:40–18:52）

1. English `/static/word-module.html` → 打开共享侧栏选择器 → 点韩语：看到 3 教材（阶段/真实课篇数/词数与选后加载一致）+ 阅读独立拓展 + 合集 + 5 专项。
2. 选 `ko-verbs` 确认 → `/static/ko-word.html?book=ko-verbs`：1354 词、1354 行、首词 가다、页内标识“韩语核心 · 动词专项”，详情有动词活用与例句。标记已学后，同页左侧栏切 `ko-adjectives`：**无整页刷新、留在单词模块**，732 词、首词 가깝다、进度池 0；切回 `ko-verbs` 进度 1 保留。
3. 共享选择器 Dark 截图确认深色一致；English `/static/grammar-module.html`（共享音标/语法页）切韩语：只显示 3 教材（12/15/14 课）+ `ko-all` 41 课，不含 5 本词性专项；选 `ko-practical` → `/static/ko-grammar.html?book=ko-practical` 页内标识“进阶 · B1–B2”，14 主题，首课将来时、末课 -았/었어야 했는데；同页切 `ko-foundation` → 15 主题、首课 은/는 与 이/가、已学状态保留。实际渲染检查了修订后的 이에요/예요、-(으)면 좋겠다、-았/었어야 했는데 讲解。
4. `/static/ko-reading.html` 共享选择器：3 教材各 6 篇 + `ko-all` 18 篇（A1 3、A2 3、B1 6、B2 6）；实际选 `ko-all` 18 篇；同页切 `ko-practical` 为 6 篇 B2，不离开阅读模块。
5. 390×844：共享选择器入口在底部栏；打开弹窗在视口内，内部滚动容器可滚到全部 6 本拓展并逐项可见可点；选 `ko-verbs` 落本语种动词专项，无横向溢出、无 console 错。Mobile dark grammar picker 正常。English 词/语法共享页 smoke 无回归错误（仅 smoke，不等同英语全量回归）。
6. 截图位于 `.lang-dev/ko/shots/selector-*.png`（17 张，含 desktop light/dark、mobile light/dark）。

## 3. 内容、许可与未完成

- 5 专项未新增许可材料，词性/释义来自 Krdict，罗马字规则转写未逐条人工核验；例句中文仅 72 个历史词条有译文，其余不显示“待补”占位、来源说明注明词典未提供译文。
- 仅实现未验证/未完成：全量回归、打包、真实 Windows 韩语系统 IME、人工听音/母语审校、STT/跟读评分；AI 仅完成无 Key 路径与隔离开发测试通道的韩语对话生成/评估片段，其余 AI 链路见 R3 记录，不宣称完整可交付。
- 边界：本窗口只改共享 `web/framework/language-switch.js` 的韩语目录（用户直接授权）与自有 owned 路径；未改共享页面、core、runtime、tokens、AI 运行时、英语/日语页面、manifest、ownership、脚本/后端。共享层其它请求见 `docs/handoffs/ko-integration.md`。
