# 法语（fr）及德/西/韩课程标签校对交接（2026-12-18 23:55 最新）

## 1. 当前状态（先看这一节）

- **最新一轮（23:10–23:55）：用户反馈学习日历仍打开旧选课界面、要求选课全局统一并排查类似 bug。** 已完成并真实 Edge 验证（详见第 7 节）：日历接入同一共享课程目录/选择器；修复预热中的阅读页悄悄写入“已开启阅读扩展”；修复切主题时外层壳未实时跟随；修复共享全局主题被旧 word-module 服务端按册偏好覆盖。按用户当轮授权直接修改了共享文件，均在 7.1 明列，不属于 fr owned PASS，仍需主窗口 review。
- 用户指出实际选课弹窗里法、西、韩没有变化，并要求去掉“生活起步 / 日常表达 / 实用沟通 / 全部内容”等包装副标题，名称改得官方、简洁。**该意见成立**：此前只改了各语种 owned 的 adapter/payload，实际可见弹窗由共享 `web/framework/course-catalog.js` 渲染，所以用户看到的页面确实未变，上一轮不能算达到可见效果。
- 本轮在用户“你给完善一下现在”的明确指示下，直接校正了共享选课目录及缓存版本，并在真实 Edge 中逐语种确认实际画面。**这是越过原共享红线的用户当轮授权修改，不是 owned PASS 的一部分**；主窗口仍需 review 并在最终集成时保留并发修改。
- 当前可见名称（均为纯语种 + 阶段/级别 + 简短说明，无营销副标题、无 DELF/DALF/TOPIK/歌德等背书）：
  - 法语：`法语 A1`、`法语 A2`、`法语 B1`、`法语 A1–B1`。
  - 德语：`德语 A1`、`德语 A2`、`德语 B1`、`德语 A1 词汇`、`德语 A2 词汇`、`德语 B1 词汇`、`德语 B2 词汇`、`德语 C1 词汇`。后五个沿用原独立“词汇”册，不删已有内容/进度；不再叫“分级词书”或重复展示两套考级主册。
  - 西语：`西语 A1`、`西语 A2`、`西语 B1`、`西语 A1–B1`。
  - 韩语：`韩语 A1–A2`、`韩语 A2–B1`、`韩语 B1–B2`、`韩语 A1–B2`。
- 英语、日语目录及名称完全保留。最终真浏览器验证：`COURSE LABELS 134/134`，详见第 4 节。
- QA 服务已停止（自有端口 8768 的 job 已 killed；curl 返回 000、无 LISTEN），自有临时 profile 已删除。本轮**没有**全量回归、没有打包、没有真实人工听音/真实系统 IME 验证，不能称全仓最终完成。

## 2. 共享文件改动与集成请求

### 2.1 本轮已直接写入的共享文件（待主窗口 review）

| 文件 | 实际改动 | 影响范围 |
| --- | --- | --- |
| `web/framework/course-catalog.js` | 校正 fr/de/es/ko 共 20 个课程对象的 `name/desc/meta`；将西/韩“综合/合集”说明里的旧营销词收敛为“全部…”；保持 id、book 映射、en/ja 对象不动 | 六语种共享选课弹窗、课程 crumb/标题的来源、已存课程 id 对应展示；不改学习流程/数据持久键 `ds-unified-course-v1` |
| `web/framework/pages/module-document.js` | 选课目录静态引用版本升至 `20261218-r20` | 统一模块文档若加载课程目录将拿到新标签 |
| `web/app-shell.html` | 同上缓存版本升至 r20 | 持久壳选课入口取到新目录 |
| `web/ai-module.html`、`web/ai-chat.html`、`web/grammar-module.html` | 同上缓存版本升至 r20 | 共享 AI/语法壳的选课入口不取旧缓存 |
| `web/de-ai.html`、`web/es-ai.html`、`web/fr-ai.html`、`web/ja-ai.html`、`web/ko-ai.html` | 同上缓存版本升至 r20（仅缓存查询串；en/ja 名称未动） | 各语种 AI 壳选课入口不取旧缓存 |

- 缓存 bust 原因：前期实测磁盘新文件已生效，但部分壳仍引用旧查询串导致浏览器取旧目录；需要所有选课承载壳统一升级。本轮实际 `rg` 已确认 10 个文件全部为 `course-catalog.js?v=20261218-r20`。
- 历史共用文件 `web/framework/language-switch.js` 是更早用户指示下的登记例外，现已由统一课程壳取代；本轮未改它，主窗口按当前集成版本接管。`module-manifest.json`、`ownership.json`、`core/*`、`runtime.js`、`ds-shared.js`、AI 运行时、后端、迁移、依赖均未在本轮改动。
- **请主窗口必须做**：检查 `git diff`/工作树，确认无并发编辑被覆盖；重点检查课程 id 与 `web/framework/language-switch.js`/`app-shell.js`/`course-catalog.js` 订阅逻辑是否一致；随后做六语种全量回归（尤其英语、日语学习流程与持久化）、生产构建与发布缓存验证。共享修改不在本窗口 owned 范围检查内，不能由本窗口宣布共享层/打包已生效。

### 2.2 尚未解决的共享问题（历史交接保留）

- `core/learning-engines.js`：语法 `wrong` 记录为对象但 `wrongTopics/status` 按数值判断；历史语法回归有自有断言通过但暴露共享缺陷。本轮未重验、未改。
- `pages/reading-page.js` / reading-engine：历史回归曾暴露阅读反馈/解析/活动入账/生词同步等共享缺陷；本轮未重验、未改。
- `pages/word-page.js`：共享词条详情副标题/字段展示仍有英语化硬编码，法语由 owned 主题 CSS 缓解；历史窄屏模式卡布局也由法语主题 CSS 局部缓解。本次标签任务未重测旧 R4 全流程，不能把这视为共享层已泛化或英语/日语已全量回归。
- AI：`web/fr-ai.html` / `ai-fr.css` 是诚实连接状态薄壳；共享 AI 后端/提示词注册法语仍不在本轮修改范围，无 Key 时不得假生成/评分。本轮未重测 AI。

## 3. 本窗口文件与范围边界

### 3.1 本轮 owned 改动（可直接审阅）

- 内容/展示元数据：`web/framework/languages/fr.js`、`web/framework/languages/fr-content.js`、`web/framework/languages/fr-r4-content.js`、`scripts/framework/build_fr_content.mjs`；`web/framework/languages/{fr,de,es,ko}-content.js` 与 `{fr,de,es,ko}.js` 的课程书名/阶段/说明已去除自造 DELF、营销副标题等，统一为项目层级纯名称；只调整展示用元数据，不改词条正文/学习状态结构。
- 文档：`docs/languages/fr/fr-NOTICE.md`、`docs/languages/fr/content-build.json`、`docs/handoffs/fr-integration.md`。
- 验证脚本与报告（均位于 `.lang-dev/fr/qa/`）：`apply-course-labels.mjs`（本轮四语种+共享标签校正脚本，含旧的错误命名清理）、`verify-course-labels.mjs`（最终 134 断言真浏览器脚本）、`fix-grades.mjs`、`fix-fr-grades.mjs`、`verify-course-audit.mjs`、`audit-books-live.mjs`、`verify-grades-live.mjs`、`labels-run.log`、`labels-report.json`、`scope-fr-labels-files.txt`、`scope-fr-labels-final.log` 等历史/本轮 QA 记录。
- 截图（均位于 `.lang-dev/fr/shots/`）：本轮最终 `labels-{fr,de,es,ko}-picker-light-1440.png`、`labels-de-picker-light-1440-bottom.png`、`labels-{fr,de,es,ko}-picker-dark-390.png`、`labels-de-picker-dark-390-bottom.png`、`labels-{fr,de,es,ko}-word-selected-light-1440.png`、`labels-fr-grammar-selected-1440.png`、`labels-{fr,de,es,ko}-*` 对应手机/刷新等截图、`labels-en-picker-regression-light-1440.png`、`labels-ja-picker-regression-light-1440.png`；此前 R4、course-audit、word、grammar、reading、AI 截图仍保留。
- 此前已交付的 owned 模块文件未回退：`web/fr-{word,grammar,reading,ai}.html`、`web/framework/theme/fr-fleur-tricolore.css`、`web/framework/ai/ai-fr.css`、`scripts/framework/fr/**`、`docs/languages/fr/**`、`.lang-dev/fr/**` 历史 QA 与截图。
- 最终 fr owned 清单在 `.lang-dev/fr/qa/scope-fr-labels-files.txt`（343 个存在文件）。逐文件 PASS 原文完整保存于 `.lang-dev/fr/qa/scope-fr-labels-final.log`；末行见第 6 节。

### 3.2 用户明确授权的跨语种 owned 工作（不计入 fr 自身 PASS）

- 用户 m04106 明确要求同时修好法德西韩。本窗口已校对并写入 `de/es/ko` 的 owned `web/framework/languages/{de,es,ko}.js`、`{de,es,ko}-content.js` 的展示元数据；这属于授权跨语种改动，未冒充 fr owned。
- 共享 `course-catalog.js` 等改动如第 2 节所述，不计入 fr owned PASS；历史 `scope-{de,es,ko}-final.log` 为旧阶段记录，不能覆盖共享文件作为 PASS。

## 4. 本轮真实浏览器验证与证据

环境：Windows + 本机 Microsoft Edge（headless，经自有 CDP `.lang-dev/fr/qa/cdp.mjs`）；自有隔离服务 `http://127.0.0.1:8768`，`DEEPSPACE_DATA_DIR=.lang-dev/fr/qa/labels-data`，独立 browser profile；桌面 1440×1000 浅色、390×844 深色；真实 pointer/keyboard 事件点击 iframe 内 `.dss-pe` 与 `.dss-picker__x`、真实主题按钮点击、真实选课点击、刷新验证持久化。**自动化 headless 测试不等于人工听音、真实 OS 输入法或真机验证。**

| 验证 | 命令/证据 | 结果 |
| --- | --- | --- |
| 最终四语种可见选课标签 + 课程切换/刷新 | `node .lang-dev/fr/qa/verify-course-labels.mjs > .lang-dev/fr/qa/labels-run.log 2>&1`；报告 `.lang-dev/fr/qa/labels-report.json` | **COURSE LABELS 134/134**，exit 0。fr/de/es/ko 各覆盖：真实打开统一壳 → 点开共享 picker → 从 `.dss-picker__books [data-pick-book]` 读取实际卡片；断言 exact 纯语种+级别名称、全部 `data-book-kind="course"`、名称/描述/meta 无营销副标题与旧等级词、标题为“选择学习语言与课程”、无横向溢出、浅色截图、切深色再查、选一个非默认课程后不跳书架、入口与标题更新且留在当前模块、刷新持久化（`ds-unified-course-v1`）、grammar/reading 课程入口与渲染内容跟随所选课程；再查 en/ja 目录原名称/数量未变。详情页阅读/词汇数据在 60/64 审计中已验证正常呈现。 |
| 浏览器控制台/页面错误 | `labels-report.json` `pageErrors`、`errors` | 业务 JS pageError=0；唯一记录为共享测试服务缺少 `/favicon.ico` 的 404（网络 favicon，报告保留原文；不算学习脚本异常）。 |
| 最终真实截图人工目检 | `.lang-dev/fr/shots/labels-*.png` | 已打开查看 FR/DE/ES/KO 桌面浅色 picker（FR/ES/KO 4 卡、DE 8 卡并查看底部 B2/C1）；FR/DE/ES/KO 390×844 深色 picker（DE 另看底部，B2/C1 与阅读扩展、确认按钮均清晰）；KO 选中后 word 标题/侧栏“韩语 A2–B1”、3570 行；FR 选中 B1 后 grammar 显示 B1 实际语法内容（6 个知识点）。画面不再出现旧副标题/自造 DELF/TOPIK。 |
| 标签改造前统一壳审计 | `.lang-dev/fr/qa/course-audit-run2.log`、`.lang-dev/fr/qa/course-audit-report.json` | 修复前 `COURSE AUDIT 60/64`：fr/de/es/ko 的 word/grammar/reading 数据渲染、数量与无横向溢出等 60 项通过，仅 4 项共享 picker 残留 CEFR/营销标签失败（作为缺陷证据保留；不可当作最终状态）。 |
| 历史 R4 与初版模块验证 | `.lang-dev/fr/qa/` 内 `verify-r4-run.log`、`verify-word-run.log`、`verify-word-extra-run.log`、`verify-picker-*.log`、`verify-grammar-run.log`、`verify-reading-run.log`、`ai-*.log` 等 | 历史记录证明法语单词/语法/阅读及诚实 AI 状态页面曾实测通过对应自有断言，并记录共享缺陷；**本轮只复测标签与部分切课/刷新，不把历史分数当本轮全量回归**。 |

补充：`verify-course-labels.mjs` 在最终跑通前有两次测试脚本问题并已修正，不是放宽产品断言：① 通用语法的面包屑本身是“学习 / 语法学习”，不应硬要求含课程名；改测 `.dss-pe` 入口名 + 共享存储 + 实际 marker 数 + 截图，产品实际沿用所选课程。② 手机深色连续测试时共享设置异步 hydration 会偶发恢复 light；测试改为最多等待 4 次后真实点主题按钮并稳定校验，最终通过。此前 `labels-run.log` 中已无失败项。

## 5. 仅实现未验证 / 内容与许可缺口

- **名称与等级口径**：FR 的 A1/A2/B1/A1–B1、ES/KO 的区间、DE 的 A1…C1 是当前项目课程编排的展示简称；本轮只按用户意见改成规范简洁的级别名，**未重新完成各语种官方考纲/教材映射证据审计，也不宣称是 DELF/DALF/CEFR 官方认证或考点大纲**。DE 5 个独立词汇册为原内容保留，未删减；如后续审查认为某等级名无充分依据，由对应语种/主窗口调整真实映射并同步说明，不能只换标签冒充官方等级。
- **内容语义/许可**：本轮不改词条正文，未做数千词逐条人工语言校审；FR R4 为 FreeDict/Kaikki/Tatoeba 等开放数据自动抽取匹配，来源、许可、自动推导及“未逐条人工核验”披露见 `docs/languages/fr/fr-NOTICE.md` 与 payload；旧流水线许可归因仍需最终合规确认。DE/ES/KO 各自许可/来源/核验边界见各自 NOTICE/R4 报告。
- **仅实现未验证**：本轮没有重启/人工验证完整学习流程、真实系统法语/德语等输入法、人工听音、真实手机、Firefox/Safari、AI 真实模型生成/评分、全量英语/日语学习功能回归、生产打包与发布验证。这些都不能宣称完成。

## 6. 交付前范围检查（实际运行）

命令：

```bash
node scripts/framework/check_parallel_scope.mjs --lang fr --files - < .lang-dev/fr/qa/scope-fr-labels-files.txt | tee .lang-dev/fr/qa/scope-fr-labels-final.log
```

说明：343 个文件全部来自 fr owned 路径（含 `web/fr-*`、`web/framework/languages/fr*`、`fr-*` 主题/AI/构建器、`docs/languages/fr/**`、`docs/handoffs/fr-integration.md`、`.lang-dev/fr/**`）；完整逐项 PASS 输出在该日志，最终计数与尾行在最终回复同步贴出。共享 `web/framework/course-catalog.js`、`module-document.js`、各壳 HTML、此前 `language-switch.js` **没有也不得**混入这个 owned PASS 清单；它们按第 2 节由主窗口 review。

## 7. 全局选课统一 + 类似 bug 排查（2026-12-18 23:10–23:55，最新）

### 7.1 用户当轮授权直接修改的共享文件（需主窗口 review，不计入 owned PASS）

用户反馈“在日历里学习选择还是旧界面，学习选择应是全局的，在单词或 AI 对话都一样，修一下并看看类似 bug 一并修掉”。按该当轮明确授权直接修改以下共享文件；均未触碰真实 `data/`，测试只用自有 `.lang-dev/fr/qa/global-picker-data` 隔离数据。

| 文件 | 实际改动 | 修复的问题/影响 |
| --- | --- | --- |
| `web/study-calendar.html`（当前约 462–463 行） | 学习日历加载共享 `course-catalog.js` 与新版 `language-switch.js` | 日历不再只有旧的“语言与教材”弹窗；该页实际入口现在是同一个“选择学习语言与课程”共享选择器，六语种、纯级别名、阅读扩展开关一致。 |
| `web/framework/language-switch.js`（432–442、1110 行等） | 增加可见性判定并给 `ds-frame-show` 信号订阅；只有实际可见/主动直达的阅读页才调用阅读扩展 opt-in | 修复统一壳后台预热阅读 iframe 时悄悄把 `ds-shared-extensions-v1` 写成“已开启阅读”；首次选西语/AI 不再莫名多个阅读入口，选课弹窗显示未添加；主动进入阅读仍自动开启，且语种间隔离。 |
| `web/framework/app-shell.js`（34–44 行等） | 新增 `syncShellTheme()`：从共享 `ds-shared-settings-v1` 读取主题同步 `shell-dark`；监听 `storage`、`focus` | 修复在模块 iframe 点击主题/全局设置变深色后，外层壳仍是浅色（页面切换闪白、背景/加载壳不同步）。 |
| `web/framework/pages/word-page.js`（381–397、2729–2745 行等） | `applyServerPrefs` 不再用旧 word-module 按册服务端主题覆盖 DSShared；`ds-shared-change` 收到全局主题变更后把 word 自己的旧状态和旧 per-book 设置镜像到当前全局值 | 修复发现的隐藏双轨 bug：旧服务端册主题（例如 dark）会在每次回到单词页水合时覆盖全局设置；在全局设置改成浅色后回单词又变回深色。现在共享主题是唯一来源，旧镜像跟随。 |

仍属共享层但**本轮没有修改**的：`web/ds-shared.js`、`web/framework/pages/module-document.js`、`web/framework/course-catalog.js`、`web/framework/pages/reading-page.js`、`web/app-shell.html`、AI 后端/提示词、迁移/依赖等。它们在工作树中可能有主窗口或其他窗口并发改动，请主窗口合入时只挑本表四项并重跑回归，不要认为本窗口已验证其最终版本。

### 7.2 本窗口新增/更新的 owned 证据文件

- `.lang-dev/fr/qa/verify-global-picker-matrix.mjs`：六语种全前台模块统一壳真实浏览器矩阵。路由 31（en 含 word/grammar/phonetic/reading/ai/calendar；其余 ja/de/fr/es/ko 各 word/grammar/reading/ai/calendar）× 4 环境（浅色 1440×1000、深色 1440×1000、浅色 390×844、深色 390×844）= 124 个组合。每组合真实导航、在 active iframe 用真实 pointer 点击 `.dss-pe`、从 DOM 核对与 `DSLearningCourse.list(lang)` 的卡片 id/kind/name/desc/meta/选中态完全一致、标题/CTA/说明、阅读扩展数量、DOM 内弹窗不越出 viewport、页面无横向溢出、当前语言/当前课程高亮正确、主题（frame+shell+弹窗）正确、无业务 console/page error；并截图。
- `.lang-dev/fr/qa/verify-global-picker-flows.mjs`：跨模块流程回归（日历切语言/课程留当前模块且记录持久化；es 新会话阅读默认关、添加/移除、reading/AI/word 同步、直达 reading 自动开、跨语言不影响 fr）。
- `.lang-dev/fr/qa/verify-theme-contract.mjs`：单一全局主题专项回归：旧 word 服务端镜像不会覆盖全局值；全局设置深/浅同步 frame+shell；刷新保留；全局→旧 word 服务端镜像；word 顶栏按钮同步共享偏好与无障碍名称；切到日历/AI/再回 word 保持；无业务错误。
- 报告/日志：`.lang-dev/fr/qa/global-picker-matrix-report.json`、`global-picker-matrix-run.log`、`global-picker-flows-report.json`、`global-picker-flows.log`、`theme-contract-report.json`、`theme-contract.log`、`scope-fr-global-files.txt`、`scope-fr-global-final.log`；修复前旧 picker 截图 `shots/gp-baseline-*.png` 与修复后 `shots/global-picker/`（124 张 `matrix-*.png` + `flow-*.png`）。
- `docs/handoffs/fr-integration.md`（本文件）：本轮更新。

### 7.3 最终实际运行结果

环境：Windows、本机 Microsoft Edge headless（自有 CDP `.lang-dev/fr/qa/cdp.mjs`）、自有隔离 QA 服务 `http://127.0.0.1:8769`、`DEEPSPACE_DATA_DIR=.lang-dev/fr/qa/global-picker-data`、每次新独立 profile；真实 pointer/keyboard 仿真操作 DOM（headless 自动化，不等于人工真机验证）。

| 命令（工作目录 `D:\project\deepspace\deepspace`） | 结果 |
| --- | --- |
| `node --check web/framework/app-shell.js web/framework/language-switch.js web/framework/pages/word-page.js .lang-dev/fr/qa/verify-global-picker-matrix.mjs .lang-dev/fr/qa/verify-global-picker-flows.mjs .lang-dev/fr/qa/verify-theme-contract.mjs` | 语法检查均通过（exit 0） |
| `node .lang-dev/fr/qa/verify-global-picker-matrix.mjs > .lang-dev/fr/qa/global-picker-matrix-run.log 2>&1` | **GLOBAL PICKER MATRIX 124/124 | routes 31 × passes 4 | non-favicon browser errors 0 | favicon noise 1`，exit 0；报告 `global-picker-matrix-report.json` |
| `node .lang-dev/fr/qa/verify-global-picker-flows.mjs > .lang-dev/fr/qa/global-picker-flows.log 2>&1` | **GLOBAL PICKER FLOWS 45/45**，exit 0；A/B 无业务 console/page error（仅共享测试服务 favicon 404 噪声） |
| `node .lang-dev/fr/qa/verify-theme-contract.mjs > .lang-dev/fr/qa/theme-contract.log 2>&1` | **THEME CONTRACT 12/12**，exit 0；含旧 word 服务端行镜像回 `theme:"light"` 的真实断言 |
| `node scripts/framework/check_parallel_scope.mjs --lang fr --files - < .lang-dev/fr/qa/scope-fr-global-files.txt` | **PASS，507 个文件**都属于 language=fr owned 路径（清单含旧 owned 交付 343 项 + 本轮 QA 脚本/日志/报告/截图；不包含 7.1 的共享授权文件），exit 0；日志 `scope-fr-global-final.log` |

人工目检截图（均真实本轮）：`shots/global-picker/matrix-fr-calendar-dark-390.png`（日历 390 深色统一选择器与法语 4 课程）、`matrix-en-word-dark-1440.png`（英语单词深色 10 课程未回归）、`matrix-de-grammar-dark-390.png`（德语语法深色）、`matrix-fr-calendar-light-1440.png`（法语日历浅色）、`flow-calendar-de-b1-dark-1440.png`（切德语 B1 后留在日历深色，左栏入口显示 `Deutsch · 德语 德语 B1`）等。修复前 `gp-baseline-ja-calendar-1440.png` / `gp-baseline-fr-calendar-1440.png` 已保留作旧弹窗“暂时没有可用教材”的缺陷对照。

测试过程中曾出现两类**测试脚本自身问题**并修正，非放宽产品断言：① 矩阵原用程序直接 `DSShared.save` 切主题且未等首帧/共享设置初始化完成，真实 UI 路径改为打开共享全局设置点击明暗并等待落盘；同时顺带暴露并修复了旧 word 服务端主题双轨覆盖（7.1 第 4 项），修复前后均有真实浏览器证据。② 页面已在持久壳中，frame 的 `src` 属性可能保留初次值，测试读取 `iframe.contentWindow.location` 和入口/共享存储；共享弹窗副标题选择器为 `.dss-picker__caption small`。最终通过的 124 项未减少任何产品断言。

### 7.4 尚未验证 / 范围边界

- 以上为本轮针对“全局选课一致性 + 相关同类 bug + 主题单一来源”的真浏览器回归，**不是六语种全量学习流程/内容/全量打包验收**。没有真实人工听音、真实 OS 输入法、真机窄屏/触屏测试；没有执行生产打包/部署。英语/日语目录保持未改且有本轮只读回归断言（卡片与目录一致、主题/扩展不回归），但不是英语/日语全量学习回归。
- 历史第 2.2 节遗留共享问题仍由主窗口后续处理；本轮未改词条内容/课程数据/后端模型注册。共享四项改动均直接落盘到当前共享框架，仍需主窗口 review/合并并做最终全仓回归与打包。

### 7.5 本轮范围检查 PASS 原文（末行）

```text
PASS scope guard: 507 file(s) belong to language=fr
```
