# 韩语（ko）集成与共享层交接单

日期：2026-12-18（18:55 最终更新）　工作分支：`rebuild/english-baseline`

> **最终状态见 §8。** 下方 §1–§7 是历史记录：其中“共享选择器待集成 / AI 未实现 / 本窗口未改共享文件”等表述已被 18:20 后用户直接授权的共享选择器整合与 R3/R5 验证取代；请以 §8 和 `docs/languages/ko/R5-books.md`、`docs/languages/ko/README.md`、`web/framework/languages/ko-NOTICE.md` 为准。

## 1. 基本信息

- 语种代码 / 名称 / nativeName：`ko` / 韩语 / `한국어`（界面中文，目标语韩语）
- 范围：单词学习垂直切片、共享语法页与阅读页的韩语 adapter/内容接入、丹青花窗主题包与彩蛋母题、共享学习账本/日历活动写入、独立入口与真实 Edge 回归。
- 依据：已读 `docs/frontend-framework-guide.md`、`docs/parallel-development.md`、`web/framework/ownership.json`、`docs/handoffs/language-integration-request.template.md`；以真实代码/测试为准。
- 状态摘要（18:55 更新）：**本语种独立入口侧与用户授权的共享左侧栏选择器韩语目录已通过真实 Edge 回归**（47 checkpoints / 86 截图，ALL PASS）；R5 九本书与共享选择器整合见 §8。R4 自查仍**未达标**（`docs/languages/ko/R4-audit.md`）。R3 AI 仅无 Key 路径全通过（9 检查点），隔离开发测试通道实测韩语对话生成与评估片段，完整链路未通过，不标已验证。全量回归/打包/英语全量回归未做。详见 §8。
- 独立入口：`/static/ko-word.html`、`/static/ko-grammar.html`、`/static/ko-reading.html`。三页现均加载共享 `/static/framework/styles/language-switch.css` 与 `/static/framework/language-switch.js`；语言/教材/阅读拓展入口在左侧栏底部，由共享层提供。共享入口路由是否从其他语种页面反向列为目标、以及全量回归仍由主窗口确认，不声称英语/其他语种已回归。

## 2. 本语种已拥有的改动文件（仅本窗口）

源码与文档：

```text
web/framework/languages/ko.js
web/framework/languages/ko-content.js
web/framework/languages/ko-NOTICE.md
web/framework/theme/ko-dancheong.css
web/ko-word.html
web/ko-grammar.html
web/ko-reading.html
docs/languages/ko/README.md
docs/languages/ko/R2-report.md
docs/languages/ko/R4-audit.md
docs/handoffs/ko-integration.md
```

本语种 QA 资产（`.lang-dev/ko/**`）：

```text
.lang-dev/ko/content-report.json
.lang-dev/ko/data/deepspace.db
.lang-dev/ko/data/tts_local_cache/5bef05fb0553664074c9695b65d36207ea57aa2a.wav
.lang-dev/ko/data/tts_local_cache/63ad90b221734de903da5a536d952b2845be1006.wav
.lang-dev/ko/probe-mobile.mjs
.lang-dev/ko/probe.txt
.lang-dev/ko/qa-report.json
.lang-dev/ko/qa.mjs
.lang-dev/ko/server.log
.lang-dev/ko/shots/（最终 QA 的 50 张 PNG，文件名见同目录或 R2 报告；未列入其他窗口的截图）
```

> 未触碰共享文件、英语/日语文件、真实 `data/`、其他语种目录或他人进程；未用旧 main 整页复制任何共享页面/流程。

### 范围检查（交付前实际运行）

```bash
node scripts/framework/check_parallel_scope.mjs --lang ko --files <下方实际输出的 57 个 owned 文件（源码/文档 + .lang-dev/ko/** 全部产物）>
```

原文：

```text
PASS language     web/framework/languages/ko.js  [web/framework/languages/ko.js]
PASS language     web/framework/languages/ko-content.js  [web/framework/languages/ko-*.js]
PASS language     web/framework/languages/ko-NOTICE.md  [web/framework/languages/ko-NOTICE.md]
PASS language     web/framework/theme/ko-dancheong.css  [web/framework/theme/ko-*.css]
PASS language     web/ko-word.html  [web/ko-*.html]
PASS language     web/ko-grammar.html  [web/ko-*.html]
PASS language     web/ko-reading.html  [web/ko-*.html]
PASS language     docs/languages/ko/README.md  [docs/languages/ko/**]
PASS language     docs/handoffs/ko-integration.md  [docs/handoffs/ko-integration.md]
PASS language     .lang-dev/ko/content-report.json  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/data/deepspace.db  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/data/tts_local_cache/5bef05fb0553664074c9695b65d36207ea57aa2a.wav  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/data/tts_local_cache/63ad90b221734de903da5a536d952b2845be1006.wav  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/probe-mobile.mjs  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/probe.txt  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/qa-report.json  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/qa.mjs  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/server.log  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-dark-detail-pretty.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-dark-grammar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-dark-reading.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-dark-wordlist.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-detail-apple.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-free-result.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-grammar-practice-correct.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-grammar-practice-wrong.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-grammar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-practice-translate.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-random.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-reading-comprehension.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-reading-lookup.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-reading.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-recent.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-review.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-shared-calendar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-spell-composing.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-spell-result.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-spell-wrong.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-study-card-front.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-today-complete.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-today-last-card.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-today-pack.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-today-study.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-translate-result.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-wordlist-after-reload.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/desktop-light-wordlist.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-dark-grammar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-dark-reading.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-dark-today-study.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-dark-wordlist.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-detail-pretty.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-grammar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-reading.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-sidebar.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-today-pack.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-today-study.png  [.lang-dev/ko/**]
PASS language     .lang-dev/ko/shots/mobile-light-wordlist.png  [.lang-dev/ko/**]
PASS scope guard: 57 file(s) belong to language=ko
```

## 3. 共享层集成请求（本语种窗口不能直接生效）

> 16:40 状态更新：下表前三项（`language-switch.js` 的 `LANG_META`、KO 三册+合集目录、`guessCurrentBook`/`buildTargetUrl`/`HTML_ROUTES` 与 `ko-all` 拓展分类、阅读可选隐藏）**已由共享层窗口落地**，本窗口未改共享文件；已在韩语三页通过共享 CSS/JS 联调并在 R2 QA 实测。保留原始需求描述仅作追溯；仍待共享层/主窗口推进的是 `module-manifest.json`、共享日历韩语入口、共享 AI，以及全量回归/打包。

| 共享文件 / 函数 | 需要改什么 | 期望行为与证据 | 影响范围 |
|---|---|---|---|
| `web/framework/language-switch.js`：`LANG_META`（约 7–13 行） | 增加 `ko: { label: '한국어 · 韩语', native: '한국어', glyph: '한', lang: 'ko' }`（文案按共享规范统一） | 左侧栏语言选择器出现韩语；当前仅 en/ja/de/fr，共享入口无韩语 | 全部走共享语言选择器的模块 |
| 同文件：`JA_*_BOOKS` / `DE_*_BOOKS` / `FR_*_BOOKS` 一带（约 16–63 行）与 `defaultBooks`（约 137–142 行） | 增加与 `ko-content.js` 一致的 `KO_WORD_BOOKS`、`KO_GRAMMAR_BOOKS`、`KO_READING_BOOKS` 三套目录并接入 `defaultBooks`：`ko-starter`「韩语入门 · 谚文与日常起步」1,689 词 / 12 语法 / 6 篇；`ko-foundation`「韩语基础 · 生活表达」3,570 词 / 15 语法 / 6 篇；`ko-practical`「韩语进阶 · 实用沟通」4,539 词 / 14 语法 / 6 篇；`ko-all`「韩语综合 · 全部内容」9,798 词 / 41 语法 / 18 篇。默认 `ko-starter`；每册只读自己的真实筛选（入门 23 组、基础 47 组、进阶 59 组；综合为全部 129 组） | 当前 `defaultBooks` 会把 ko 误落英语 fallback，或语法/阅读空目录。教材选择与 `?book=` 进度隔离只在共享左侧栏完成 | en/ja/de/fr/其他及新语种 |
| 同文件：`guessCurrentBook`（约 184–220 行）、`buildTargetUrl`（约 228–239 行） | `word` 分支加入 `ds-word-module-ko-v1`；`grammar` 分支加入 `ds-grammar-module-ko-v1` 并读取 `bookId`；`reading` 分支加入 `ds-reading-module-ko-v1` 并读取 `bookId`；仅接受对应 KO 书单 id；`buildTargetUrl` 的 bookable 条件包含韩语阅读 | 共享 `grammar-page.js:13` / `reading-page.js:12` 使用上述 module-specific key；韩语独立入口已在 `?book=` 与刷新下验证不串英语/其他语言进度。共享入口恢复上次语言/教材不能落 `ds-word-module-v6` 或日语 key | 与上同 |
| 同文件：`HTML_ROUTES`（约 95–112 行）与 `availableLangs` 依赖的 `languages` 映射 | 登记 `ko-word.html`、`ko-grammar.html`、`ko-reading.html` 的 module/current/languages（ko 指向对应 `/static/ko-*.html`）；并在 `word-module.html`、`ja-word.html`、`de-word.html`、`fr-word.html` 的 word `languages` 增加 `ko`，在 `grammar-module.html`/`ja-grammar.html` 增加 `ko` 语法目标（若其他语种已有语法路由），阅读目标按共享路由现状通过 `availableLangs` 只暴露实际有页面的语言。共享日历路由 `study-calendar.html` 增加 ko 绑定（见下行） | 当前共享入口无韩语路由，选择 ko 无法跳转；独立入口只提供本语种教材切换，不私建跨语言切换器 | 共享导航和所有语言入口 |
| `web/framework/module-manifest.json`：`languages.ko`、`modules.word/grammar-phonetic/ai-reading/ai-teacher/generic-ai-chat/calendar` | 将 `languages.ko` 从 `legacy-ko-page-only`（notes 称不处于新框架）更新为真实状态：独立入口单词/语法/阅读本语种侧已验；六项能力分级写清已验证/仅实现未验证/未覆盖。`modules.*` 只登记实际存在的能力与证据（本交接单/QA 报告），不要标 verified 或可打包；`tts` 字段当前 `service-voices-exist-not-verified-per-module` 与本轮一致，音频未验证；`stt:"not-implemented"` 保留；AI 未实现 | Manifest 是共享状态账本，语种窗口不可改；避免主窗口误把独立入口可运行当成共享入口已完成 | 全部状态展示/验收 |
| 共享日历（`web/framework/pages/` 日历/账本或共享运行时对应入口，由主窗口定位） | 让共享日历页能识别/恢复 `ko` 最近学习语言并跳转到独立韩语入口（或集成后的共享入口）；如共享日历/账本后端仅识别 en/ja，请按通用 `learning_language` 值放行 `ko` | 本轮 `POST /api/study/activity`（51 次单词阶段，加后续语法/阅读共 56 次）被共享后端接受，`GET /api/study/calendar` 已含 `ko` 活动；但共享 `study-calendar.html` 只做 smoke，其左侧语言切换/跳转未接韩语 | 日历入口/多语种账本 |
| 共享 AI：`web/framework/ai/ai-app.js`、`ai-profile.js`、共享提示词注册与后端 AI 配置 | 为韩语提供共享 AI 对话/讲解/练习批改/阅读的真实目标语支持与提示词注册，且仅使用共享后端/模型配置、未配置时返回明确状态；前端如需主题样式由本语种提供 `ai-ko.css`/语言包映射，主窗口集成后再由本语种实现/回归 | 本窗口检查 `web/framework/ai/ai-app.js`、`ai-profile.js` 未发现韩语支持，`app/modules/ai` 未检索到 ko/Korean 注册；**本窗口未实现韩语 AI 页面/不生成不评分不假成功**，不能以英语内容替代。共享入口未接前不创建第二套 AI 偏好或 AI 运行时 | AI 模块全部语种 |
| 共享 `module-shell` / 共享 word 词条/语法/阅读后续变更 | 本语种 adapter 依赖公开 `LANG` 契约（`labels/content/runtime/theme` 等）与 shell 的左侧/主题事件；当前已在本轮现有共享代码上通过。如主窗口集成时改动 `grammar-page.js`/`reading-page.js`/`word-page.js`/`module-shell.js` 的约束或 `LanguageAdapter` 字段，请同步通知韩语重跑回归 | 这是集成风险提示，无要求回退/复制共享代码 | 全部使用共享页面的语种 |

共享层观察（不属本窗口改动，供集成评估）：`word-page` 独立入口移动端顶栏/侧栏结构在韩语主题适配后通过 390 回归；如果主窗口修复共享移动端行布局，请确保 `.wrow` 数据属性/网格区域未被移除，否则需同步调整 `ko-dancheong.css` 的响应式覆盖。未把任何共享缺陷通过复制状态机/反馈控件绕过。

### R4（17:08 更新）新增共享层请求

| 共享文件/路径 | 需要改什么 | 期望行为与证据 | 影响范围 |
|---|---|---|---|
| `docs/handoffs/ko-R4-report.md`（当前 ownership 未授权 ko） | 由主窗口接收/转存 `docs/languages/ko/R4-audit.md` 到标准要求的 `docs/handoffs/ko-R4-report.md`，或将该路径加入 ko ownership | 标准 §8 要求该路径；本窗口不能越界写入。当前正式报告在 `docs/languages/ko/R4-audit.md`，原始数据 `.lang-dev/ko/r4-audit.json` | 仅验收交付路径 |
| `web/framework/language-switch.js` 的 KO 书单、`module-manifest.json`、旧进度键迁移 | 若后续经批准新增 `ko-level1..5`（项目内 A1–C1，非官方 TOPIK）分级词书：共享登记 5 本 wordbook，补独立 `?book=` 路由与统计，并设计 `ds-word-module-ko-v1` 旧进度保留/映射迁移 | 本轮 5 本尚未构建，未改共享清单、未迁移/删除任何用户进度；不得把同一词集改名充 5 本。映射依据须另行书面批准 | 共享选择器、单词模块、用户进度 |
| `web/framework/pages/word-page.js` `wordCardHTML` 及共享语法/阅读页的缺失字段 fallback（约 709–735 行附近） | 当 `ex.zh`/活用等缺失时直接省略对应行或板块，不使用共享硬编码“翻译：未收录（待补）/活用：未收录（待补）” | 本轮韩语 adapter 在自有 `ko.js` 以空缺省/零宽哨兵规避共享占位；依赖共享渲染细节，属临时兼容不是主窗口修复。请让共享页原生省略无来源字段，保留真实有来源字段；文字缺失应客观中性，不显示空占位 | 所有语种共享词卡、语法、阅读 |
| 真实内容/审校资源（非代码共享改动） | 若用户能提供合法开放许可韩中平行语料/人工审校资源，需要主窗口确认接入渠道与独立审校人 | 当前 16,098 例句缺可靠中文，原创内容未独立审校；不机翻冒充、不自签。详见 R4 报告 §6/§8 | 韩语 R4 达标前置 |

## 4. 验证证据（均为本语种独立入口实测）

- 环境：Windows，独立服务 `http://127.0.0.1:8741/static/ko-word.html`，`DEEPSPACE_PORT=8741`、`DEEPSPACE_DATA_DIR=.lang-dev/ko/data`（独立 SQLite，不碰真实 `data/`）。浏览器 Microsoft Edge `159.0.4402.55`（Playwright-core 已装版本，headless），桌面 1440×920、移动 390×844 DPR2 触摸上下文；日期 2026-12-18。
- 命令：`node .lang-dev/ko/qa.mjs` → 退出码 0，**ALL PASS (36 checkpoints), screenshots=39**；结果落盘 `.lang-dev/ko/qa-report.json`（`ok:true`、`results.length=36`、`screenshots=39`）。测试经真实浏览器页面点击/键盘事件，断言未放宽为跳过；本轮阅读测试修正为点击不触发查词的句号 `.rsent__no` 并断言实际词条多义项 早上+早饭。
- 覆盖清单（报告 `results[].name` 原文）：
  - 单词：boot ko adapter / sidebar structure sampled / theme dark / theme back to light with synced aria-label / wordlist search 사과 / detail 사과 renders / detail 예쁘다 light + dark renders / initial progress chips / today pack rendered / pack keyboard Enter -> study / studied 5 words & finish enabled / finish study -> consolidate stage / today translate practice / spell wrong underline -> Backspace clear / spell composition guard + commit auto-grade / today spell practice 5/5 / today session completed / refresh persistence progress / review translate practice / random translate practice / recent translate practice / free practice completed and wrong recorded。
  - 共享账本/日历：shared learning activity API accepted ko（POSTs=51；日历 languages 含 ko）/ shared calendar page smoke。
  - 页面级：grammar desktop light/dark smoke / reading desktop light/dark smoke / grammar lesson -> wrong -> retry -> 100% -> refresh persistence + shared activity / reading article -> lookup/save -> comprehension -> refresh persistence + shared activity / desktop word flow console clean。
  - 390：mobile 390 wordlist light / mobile dark theme + aria label / mobile 390 detail / mobile 390 sidebar -> pack -> study light/dark / mobile word flow console clean / mobile grammar light/dark smoke / mobile reading light/dark smoke。
- 遥测：`checks.structure.topRightControls=["themeBtn|切换到深色主题"]`、`topSwitchText=false`、品牌/左侧学习图标含韩语母题；`spellComposition={input:"안녕", hints:["输入法合成中…确认组合后自动判定，合成期间不会判错"], bad:0, composing:1}`；`spellWrong={input:"앙", hints:["下划线处有误，请按 Backspace 修改"], badSlots:1, badLines:1}`；`free={questions:20, firstFreeWord:"안녕하세요", 一次通过率 40% 等结果}`。最终 QA 36 项通过包含控制台/page error 为 0 和无横向溢出断言（报告保留各 result 名称/extra 供复核）。
- 持久化：单词刷新后 `已学 5 / 1689` 保持（后续学习到 7 状态在 store）；语法 1 知识点已学刷新保持且 `activityPosts=4`；阅读切书/查词加入生词本/理解题正确结果刷新保持且 `activityPosts=1`；`checks` 内保存了 `ds-word-module-ko-v1`、`ds-grammar-module-ko-v1`、`ds-reading-module-ko-v1` 实际 localStorage 记录。（仅本语种独立入口及隔离数据；共享入口路径未回归。）
- 截图（全部在 `.lang-dev/ko/shots/`）：桌面浅色 `desktop-light-wordlist.png`、`desktop-light-wordlist-after-reload.png`、`desktop-light-detail-apple.png`、`desktop-light-today-pack.png`、`desktop-light-study-card-front.png`、`desktop-light-today-study.png`、`desktop-light-today-last-card.png`、`desktop-light-today-complete.png`、`desktop-light-practice-translate.png`、`desktop-light-translate-result.png`、`desktop-light-spell-composing.png`、`desktop-light-spell-wrong.png`、`desktop-light-spell-result.png`、`desktop-light-review.png`、`desktop-light-random.png`、`desktop-light-recent.png`、`desktop-light-free-result.png`、`desktop-light-grammar.png`、`desktop-light-grammar-practice-wrong.png`、`desktop-light-grammar-practice-correct.png`、`desktop-light-reading.png`、`desktop-light-reading-lookup.png`、`desktop-light-reading-comprehension.png`、`desktop-light-shared-calendar.png`；桌面深色 `desktop-dark-wordlist.png`、`desktop-dark-detail-pretty.png`、`desktop-dark-grammar.png`、`desktop-dark-reading.png`；390 浅色 `mobile-light-wordlist.png`、`mobile-light-detail-pretty.png`、`mobile-light-sidebar.png`、`mobile-light-today-pack.png`、`mobile-light-today-study.png`、`mobile-light-grammar.png`、`mobile-light-reading.png`；390 深色 `mobile-dark-wordlist.png`、`mobile-dark-today-study.png`、`mobile-dark-grammar.png`、`mobile-dark-reading.png`。视觉复核：390 词表行音频按钮不再遮挡整行点击/词条不换行；浅/深对比与主题读取正常；语法/阅读浅色功能截图与 dark smoke 均通过。
- **真实系统 IME / 人工听音**：拼写合成防护由 Playwright 合成 composition 事件验证代码路径，**不等同真实 Windows 韩语系统 IME**；未执行真键盘 IME 人工输入。QA 未点击朗读/未断言 TTS，未做人工听音、设备语音矩阵、STT。语法/阅读朗读沿用共享运行时并由 adapter 绑定 `ko-KR`，仅实现未验证。
- 自动化命令执行备注：受限沙盒曾对 Playwright spawn Edge 返回 EPERM，随后获准用可用执行环境运行同一真实 Edge QA；最终通过记录与截图生成于 2026-12-18 14:00（本地）。未安装新包/未改锁文件。

## 5. 内容、许可与待审缺口

> 详见 `web/framework/languages/ko-NOTICE.md` 与 `.lang-dev/ko/content-report.json`；以下只是摘要，不替代法律/内容审校，未自行裁决上游许可差异。

- **来源与许可口径**：Krdict 한국어기초사전（국립국어원），内容包记录许可 `CC BY-SA 2.0 대한민국`，来源 Hugging Face `hac541309/basic_korean_dict`（批次 `xls_20230601` 的再分发，原站 `https://krdict.korean.go.kr/`）；镜像卡元数据列 CC BY-SA 3.0 而正文沿用 Krdict 政策，差异记录在 NOTICE 待维护者/法务复核；本语种汇编记录为后续版本 ShareAlike 改编按 CC BY-SA 4.0 发布。项目原创（历史词表口语固定表达、短语、语法、阅读、词书文案）记录为 CC BY-SA 4.0。页面按来源分别展示，不把历史口语词条推定词性或用英语内容冒充。
- **实际字数量**：129 分组、9,798 词（Krdict 9,769 + 历史原创无 Krdict 词性扩展 29）；4 册：入门 1,689 / 基础 3,570 / 进阶 4,539 / 综合 9,798，注意册间是分级编排而非简单互斥，默认入门。160 条项目短语、41 知识点语法、18 篇阅读。词典字段覆盖：多词性 600、词典发音 9,448、活用 1,980、近义 2,248、义项 9,769、英文对译 9,768；例句按 `ex` 累计 16,170（构建统计 Krdict 提供译文 0）。39 张浏览器截图为自动验证，非审校。
- **自动推导/机读/未逐条核验**：全部 9,798 词罗马字按规则自动转写（只作读音提示）；中/英文对译为词典机读对译，未逐条人工核验，英文只作对译参考且页面标来源/未核验；Krdict 词性/活用/近义/例句为词典字段未逐条人工核验；阅读句子结构提示为自动规则提示未核验。项目编写的语法讲解/题目/阅读/翻译/短语待独立审校，页面标“项目开放许可/未独立审校/不标已验证”。
- **已知缺口**：Krdict 未随词条提供例句中文译文，仅 72 个历史词条带 `example_zh`（摘要数据 `examples_with_zh=0` 指 Krdict 新增）；页面只展示谚文原句，来源说明注明词典未提供译文，不展示“待补”占位；不适用或缺失的可选板块（音高/重音、每词短语、Krdict 未给活用字段的 106 个谓词）省略而非堆占位；29 个历史口语词条无词性/活用/近义扩展；未做真实发音听辨/母语专家审校。上游构建丢弃：缺释义 28、缺例句 55 行（记录在 stats，不声称入库）；Krdict 原始 74,936 行中仅分级候选 19,253 等口径见报告。
- **未覆盖能力**：韩语 AI 对话/讲解/生成/评分/阅读生成未实现（无后端/模型配置/提示词注册证据，不伪造成功）；STT/跟读评分未实现；真实系统 IME、屏幕阅读器实机、真机移动浏览器、人工听音未执行；未做英语/其他语种回归，未打包。

## 6. 尚未完成项与后续

- 已完成并验证：独立入口单词全流程、语法/阅读真实功能与浅深/390 smoke、丹青花窗主题及韩语母题、共享账本/日历写入与读取、隔离刷新持久化、范围守卫。
- 仅实现未验证：语法/阅读/单词朗读路径（共享运行时，adapter 配 `ko-KR`，QA 未点击/未断言）；未做人工听音/设备输出/TTS 服务可用性。其余未列为已验的能力均不宣称验证。
- 未完成/待主窗口：见第 3 节共享入口、Manifest、共享日历跳转、共享 AI 后端/提示词注册；在这些集成完成前，**本语种侧通过，共享入口与英语/其他语种未回归**。全量回归与打包留待用户最后确认后由主窗口执行。
- 本窗口自有 QA 服务（仅端口 8741 / 本项目隔离数据目录）在交付结束时停止；未触碰其他端口或真实用户数据。

## 7. R5（18:24 更新）韩语九本书单：owned 已交付，共享选择器仍待主窗口同步

**用户诉求**：韩语书单至少达到日语书单的水平（3 本水平教材 + 合集 + 5 本分类词书），共享左侧栏选择器可选，且不再返修。

### 7.1 本语种 owned 已完成并验证

- **内容与 adapter**：`scripts/content_pipeline/ko/build_ko_content.py` 在 Krdict 词条按已有词性字段派生 5 本专项词书；重建后的 `web/framework/languages/ko-content.js` 共 9 本，顺序为：
  1. `ko-starter` 韩语入门 · 谚文与日常起步 — 1689
  2. `ko-foundation` 韩语基础 · 生活表达 — 3570
  3. `ko-practical` 韩语进阶 · 实用沟通 — 4539
  4. `ko-all` 韩语综合 · 全部内容 — 9798
  5. `ko-nouns` 韩语核心 · 名词专项 — 6956（首词 지금）
  6. `ko-verbs` 韩语核心 · 动词专项 — 1354（首词 가다）
  7. `ko-adjectives` 韩语核心 · 形容词专项 — 732（首词 가깝다）
  8. `ko-adverbs` 韩语核心 · 副词专项 — 565（首词 오늘）
  9. `ko-function` 韩语核心 · 功能词与感叹 — 162（首词 네；数词 61 + 代词 37 + 冠形词 45 + 感叹词 19）
- **来源口径**：5 本专项是对 Krdict 真实词性字段的规则筛选（只取已有 `vocab_pos`，不造词、不翻译、不补写活用）；不是官方 TOPIK 词表，不宣称为官方等级。专项书 `vocabOnly: true`，不进入语法/阅读目录；语法/阅读仍为 4 册（starter/foundation/practical/all），已验证目录计数 12/15/14/41 与 6/6/6/18 未变。
- **`ko.js`**：`shortNames` 登记 5 本；选词器支持 `filters.vocab_pos`，按原分组顺序过滤且保留原分组；`?book=<id>` 直达与 `ds-learning-book` 页内切换（不刷新）均可用。
- **证据**：`node .lang-dev/ko/books-qa.mjs` → `BOOKS QA ALL PASS, screenshots=6`，退出码 0；JS 断言 7 个检查点（9 本目录与词数、5 专项只含本词性、5 专项 URL 打开显示真实总数/首词/词性/详情、动词已学刷新恢复且名词/副词进度隔离为 0、`ds-learning-book` 无刷新切换、桌面 1440×920 浅/深无溢出无错、390×844 浅/深真实卡布局无溢出无错、语法阅读目录不变）。报告 `.lang-dev/ko/books-report.json`，日志 `.lang-dev/ko/books-qa.log`，截图 `.lang-dev/ko/shots/books-*.png`，隔离数据目录 `.lang-dev/ko/data-books`，自有端口 8744，已停止。

### 7.2 历史记录：整合前的共享层缺口（已由 §8 取代）

`web/framework/language-switch.js` 当前（18:16 全局 UI 保存后的版本）`KO_BOOK_META` 仍只有 starter/foundation/practical 三册，`EXTENSION_PACKS.ko` 仍是只有 `ko-all` 的旧结构；`liveCatalog` 是私有数据，没有公开注册接口。本窗口严格遵守 `ownership.json`，**未修改该共享文件，也没有用私有脚本劫持共享选择器**。因此：**韩语页内 `?book=` 与 `ds-learning-book` 已通过；左侧共享选择器的 9 本书尚待主窗口同步后才生效**。

请求共享层/主窗口在 `web/framework/language-switch.js` 做以下同步（其余共享层不用改）：

| 共享数据 | 期望行为 |
|---|---|
| `KO_WORD_BOOKS`（或现 `KO_BOOK_META`） | 9 本，顺序与 7.1 完全一致；`kind`：starter/foundation/practical 为 `book`（教材）；ko-all 与 5 本专项为 `extension`（拓展/可选，用户可按需选用）；`code` 为 ko；词数取 1689/3570/4539/9798/6956/1354/732/565/162；名称/说明与 `ko-content.js` 的 `books` 一致。**同一本书不能既在教材区又在拓展区**，请从 `EXTENSION_PACKS.ko` 移除 `ko-all` 的 word 重复项，或直接由 `KO_WORD_BOOKS` 派生拓展区。 |
| `KO_GRAMMAR_BOOKS` / `KO_READING_BOOKS` | 保持 4 册（starter/foundation/practical/book + all/extension），不要把 5 本专项当语法/阅读教材。 |
| 选择器确认/页内切换 | 选中任一专项或合集后直接留在当前韩语模块进入学习，`buildTargetUrl` 生成 `/static/ko-word.html?book=<上述id>`；`guessCurrentBook` 读取 `ds-word-module-ko-v1` 的书名映射能识别 9 本书（shortNames 已提供）；不跳书架、不覆盖其它书进度。 |
| 共享集成后回归 | 在 `language-switch.js` 做真实浏览器回归：从英文页打开左侧选择器→韩语→看到 9 本→选 `ko-verbs` 确认→进入韩语单词页且首词 가다 1354 词→刷新保持；教材/拓展区互不重复、滚动可达、浅深/390 正常；并回归英语/日语/德语/西语/法语。 |

**需要主窗口通知**：本窗口在收尾时群聊工具 `groupchat_post` 不可用（返回 unknown tool），无法把以上请求直接发到群；请主窗口从本交接单接收并同步共享选择器。若主窗口已完成同步，请将本节状态改为已集成并重跑 `books-qa`/共享选择器回归；在此之前最终交付只能写“本语种侧通过，共享选择器待集成”。

## 8. 最终状态（2026-12-18 18:55，取代旧口径）

### 8.1 共享选择器已由用户直接授权本窗口整合

- 用户在本轮明确要求“整合一下改一下”共享左侧栏选择器，并要求教材分级/阶段与真实学习内容一致（含语法）。因此本窗口在共享 `web/framework/language-switch.js` 中**仅更新韩语目录**：3 本水平教材标真实阶段与词数（入门 A1–A2 / 1689、基础 A2–B1 / 3570、进阶 B1–B2 / 4539）；word 模块拓展区列 `ko-all`（仅词汇复习）与 5 本 Krdict 主词性规则筛选专项（名词 6956、动词 1354、形容词 732、副词 565、功能词与感叹 162），均 `kind:'extension'`，说明“仅单词、不含语法/阅读、规则筛选非官方考级”；grammar 与 reading 模块仍各 3 教材 + `ko-all`（41 课 / 18 篇，分册 12/15/14 与 6/6/6），不把词性专项当带语法教材。未改其它语种数据，未改共享 AI 运行时/页面/core。
- 实际已验证（Edge 159.0.4402.55 headless，隔离端口 8744 / 数据 `.lang-dev/ko/data-r5`）：从 English `/static/word-module.html` 的共享侧栏打开选择器→切韩语→看到真实书单→选 `ko-verbs` 确认→落 `/static/ko-word.html?book=ko-verbs` 首词 가다 1354 词；标记已学→同页选择器切 `ko-adjectives` 不刷新留在单词模块、732 词首词 가깝다、进度池 0；切回 `ko-verbs` 进度 1 保留。English `/static/grammar-module.html` 的侧栏选择器切韩语→`ko-practical` 真落进阶 14 课、首课将来时、末课 -았/었어야 했는데；同页切 `ko-foundation` 15 课。`/static/ko-reading.html` 侧栏选择器选 `ko-all` 18 篇（A1 3、A2 3、B1 6、B2 6），同页切 `ko-practical` 6 篇 B2。浅/深桌面与 390×844 弹窗实际可滚动访问全部 6 拓展项并点击落页；English 词/语法页 smoke 无 console error/溢出（只做 smoke，不等同英语全量回归）。
- 语法准确性：`scripts/content_pipeline/ko/build_ko_content.py` 中加入 8 处项目内编写修订（`grammar_fixes`）并重建 `web/framework/languages/ko-content.js`；涉及例句自然度、助词/收音规则、现在时缩合、-(으)면 좋겠다 词干与原形例句、어도 中文、-았/었어야 했는데 形式等。页面真实渲染已验证；**修订为项目/AI 编写整理，不是韩语母语专家独立审校，不标已验证**，仍需母语教研审校。教材阶段/主题/阅读分级与选书后实际显示一致。
- 仍有内容规范缺口（R4 未达标）：5 本专项不是官方 TOPIK 分级、仅规则筛选未逐条人工审校；例句中文仅 72 条历史数据、多数缺译；诸如此类的来源/审校限制详见 `docs/languages/ko/R4-audit.md`。共享选择器的韩语目录现由本窗口按用户授权维护，若主窗口后续统一重构此文件，请保留 §8.1 的韩语书单、模块分类与阶段 meta，并重跑 `selector-qa.mjs`、`qa.mjs`。

### 8.2 最终自动化与证据

| 套件 | 最终命令/结果 | 报告与日志 |
|---|---|---|
| 主浏览器回归 | `KO_QA_ORIGIN=http://127.0.0.1:8744 node .lang-dev/ko/qa.mjs` → **ALL PASS (47 checkpoints), screenshots=86**，exit 0 | `.lang-dev/ko/qa-report.json` `ok=true`、`.lang-dev/ko/qa-run.log`、86 张 `.lang-dev/ko/shots/*.png` |
| R5 九本书 | `node .lang-dev/ko/books-qa.mjs` → **BOOKS QA ALL PASS, screenshots=6**，exit 0（stdout 7 PASS 检查点；报告内部 19 子记录） | `.lang-dev/ko/books-report.json`、`.lang-dev/ko/books-run.log` |
| 共享选择器专项 | `node .lang-dev/ko/selector-qa.mjs` → **ALL PASS (14 checkpoints)**，exit 0，shots=17 | `.lang-dev/ko/selector-report.json`、`.lang-dev/ko/selector-run.log`、`.lang-dev/ko/shots/selector-*.png` |
| R3 AI 无 Key 发布模式 | `KO_R3_MODE=nokey node .lang-dev/ko/r3-qa.mjs`（隔离 release 服务）→ **ALL PASS (9 checkpoints), mode=nokey**，exit 0 | `.lang-dev/ko/r3-nokey-report.json`、`.lang-dev/ko/r3-nokey.log`（若存在）、`.lang-dev/ko/shots/r3-*.png` |
| R3 AI 隔离开发测试通道 | `KO_R3_MODE=live node .lang-dev/ko/r3-qa.mjs` → **部分通过，最终 ok=false，exit 1**：真实韩语对话生成（4 句、Hangul 57、kana 0）与评估响应已实测；接着多轮链路脚本在 `r3-qa.mjs:347` 报 `TypeError: Cannot read properties of null (reading 'lang')`，未通过 | `.lang-dev/ko/r3-live-report.json` `ok=false`、`.lang-dev/ko/r3-live.log`、`r3-desktop-light-live-*.png`；不宣称 AI 完整链路/全量通过 |

R3 说明：共享 `ai-app.js` 在开发环境使用真实测试通道，`DEEPSPACE_RELEASE=1` 下无用户 Key 时 `/api/ai/status` 返回未配置，页面无 Key 路径（状态、模型配置入口、拒答不假成功、全局设置同步、390 窄屏）通过；开发测试通道真实后端只验证了生成与评估片段，完整多轮历史/刷新恢复、阅读生成、查词讲解、发布环境真实用户 Key 及全量回归未验证。AI 未配置时 0 次生成/评分 POST；拒答测试是主动请求后预期 HTTP 400，单独计一项预期 console 网络日志，无其它错误。STT/跟读评分未实现验证；拼写仅 Playwright 合成 composition 事件，不等同真实 Windows 韩语系统 IME；未人工听音。

### 8.3 显式范围检查（原文与边界）

- 受用户直接授权的共享改动单列：`web/framework/language-switch.js` 是 `ownership.json` 定义的 shared 路径。将它与韩语 owned 文件一起交给 `--lang ko` 时，按设计返回 `FAIL shared web/framework/language-switch.js` / `BLOCKED: 1 path(s) are outside language=ko ownership`。本窗口没有用 `git checkout/restore/stash` 等方式回退他人内容；该共享改动只包含用户要求整合的韩语目录，且已真实回归。
- 本语种 owned 交付（源码/文档/测试/日志/截图等 136 个显式路径）范围检查原文：

```text
PASS scope guard: 136 file(s) belong to language=ko
```

  （命令 `node scripts/framework/check_parallel_scope.mjs --lang ko --files $(cat .lang-dev/ko/final-owned-files.txt) .lang-dev/ko/shots/*.png`，退出码 0，完整逐文件输出 `.lang-dev/ko/scope-check-owned.log`。）
- 按用户授权的共享集成角色单独检查该文件原文：

```text
PASS integrator scope: 1 file(s) declared as shared/integration changes
```

  （命令 `node scripts/framework/check_parallel_scope.mjs --role integrator --files web/framework/language-switch.js`，退出码 0，输出 `.lang-dev/ko/scope-check-shared.log`。这是对用户明确授权的整合改动的单独声明，不冒充纯 `--lang ko` 全量 PASS。）

### 8.4 最终改动文件清单

- **owned 源码/内容/主题/入口**：`scripts/content_pipeline/ko/build_ko_content.py`、`web/framework/languages/ko-content.js`、`web/framework/languages/ko.js`、`web/framework/languages/ko-NOTICE.md`、`web/framework/theme/ko-dancheong.css`、`web/framework/ai/ai-ko.css`、`web/ko-word.html`、`web/ko-grammar.html`、`web/ko-reading.html`、`web/ko-ai.html`。
- **用户直接授权修改的共享文件（仅韩语目录）**：`web/framework/language-switch.js`。
- **owned 文档/交接/测试/证据**：`docs/handoffs/ko-integration.md`、`docs/languages/ko/{README,R2-report,R4-audit,R5-books}.md`、`.lang-dev/ko/**`（含 `qa.mjs`、`books-qa.mjs`、`selector-qa.mjs`、`r3-qa.mjs`、`r3-probe.mjs`、`r4-audit.mjs`、`probe-mobile.mjs`、报告/日志/隔离数据/截图；`final-owned-files.txt` 为 owned 显式文件清单，136 个路径含 86 张截图）。
- **未改**：`web/framework/pages/*`、`core/*`、`runtime.js`、`styles/*`、`theme/tokens.css`、`web/framework/ai/ai-app.js` 及其它 AI 运行时、`web/ds-shared.js`、`module-manifest.json`、`ownership.json`、共享提示词/文档、英语/日语/德语/西语/法语页面、`app/**`、`migrations/**`、`main.py`、其它公共脚本；未提交 git；未打包。

### 8.5 尚未完成/不可声称

- 全量回归、打包、英语共享运行时全量回归（仅共享词/语法页 smoke）、真实 Windows 韩语系统 IME、人工听音/语音输出断言、STT/跟读评分、母语专家教研审校。
- R3 AI 仅无 Key 路径与隔离开发测试通道的生成/评估片段通过，完整多轮、阅读生成/查词讲解、真实用户 Key 发布流程未完整验证；不标 AI 全通过。
- R4 未达标：缺 5 本独立分级词书、例句中译覆盖 72/9798、字段覆盖/每词溯源/审校不足；详见 R4 报告。既有用户进度/localStorage 未删除。
- 本窗口自有 QA 服务（端口 8744 / job `bash-5d1e2b780a0641a2`）收尾时已停止；未触碰真实 `data/`。

## 9. 2026-12-20 追加：共享拼写输入“隐藏溢出字符”修复（用户当场直接授权）

- **用户要求**：韩语拼写练习中，目标词有 5 个音节时多打了两个字母，按一次退格屏幕上的最后一个字母没有变化；用户在我给出根因后明确要求「修改掉」。这是本轮对共享文件 `web/framework/pages/word-page.js` 的直接授权，范围仅限拼写提交函数，不包含其它共享逻辑；不表示旧的并行边界失效。
- **根因**：`commitSpellInput(raw)` 只把 `JUDGE.normalize(raw)` 写入 `s.typed`，没有把清理后的值同步回原生透明输入框 `#spellInput`。槽位只按目标词的 grapheme 数生成，所以多出的字符被留在 `input.value` 里看不见；原生 Backspace 会先删这些隐藏尾字符，前三下都可能“没反应”。
- **共享层实际改动（仅一个 hunk）**：在 `web/framework/pages/word-page.js` 的 `commitSpellInput` 中，先按 `JUDGE.targetUnits(w)` 的 grapheme 数把 `JUDGE.normalize(raw,{trim:false})` 截断到可见槽数量；若 `$('#spellInput').value !== val`，回写 `inp.value = val` 并把选区移到末尾；随后才沿用原有 `s.typed = val`、`s.composing = false`、`JUDGE.analyze/matches`、反馈与保存逻辑。合成期间仍由 platform 拥有 preedit，不截断、不判错；只在 `compositionend`/非合成 `input` 提交时收敛。反馈继续复用原槽下划线，不新增第二条线。
- **并发说明**：`git diff` 显示当前共享 `web/framework/pages/word-page.js` 还包含其他窗口在同一工作树加入的自动朗读/语速逻辑（`syncAutoVoice`、`wasError` 等），不是本窗口改动；本窗口只改上述截断/回写 hunk，没有回退、覆盖或提交任何他人改动。回归运行时这些并发改动已在工作树中并被我实测到（自动朗读提示条/读音），无控制台错误。
- **新增 owned 回归资产**：`.lang-dev/ko/spell-input-qa.mjs`（Playwright Core 1.66.1，系统 Microsoft Edge 159.0.4402.55 headless，隔离服务 `http://127.0.0.1:8742`、隔离数据 `.lang-dev/ko/data`）、`.lang-dev/ko/spell-input-qa.log`、`.lang-dev/ko/spell-input-qa-report.json`、`.lang-dev/ko/shots/spell-*.png`（10 张）。
- **已验证（自动化真实浏览器）**：

```text
node .lang-dev/ko/spell-input-qa.mjs
ALL PASS (79 checkpoints), browser=system Edge (headless) 159.0.4402.55, shots=10
exit 0
```

  1. 六个语种共享单词页（ko/en/ja/de/fr/es）从共享应用外壳真实 iframe 进入自由练习拼写：目标槽位数依次 5/4/4/3/7/4，原生输入多打 2 个字符后 `input.value` 与可见槽都只保留 N 个；一次 Backspace 后 `input.value` 与可见槽同时变成 N-1 个，最后一个槽成为空 `cur`；连续退格清零恢复空态；各页无 console/page error、无横向溢出。
  2. 韩语 `안녕하세요`：用 Chromium DevTools `Input.imeSetComposition` + `Input.insertText` 触发真实 `compositionstart/compositionend`。合成第 1 音 `안` 时槽仍空、`.is-composing`、提示合成中、无 `.bad`；逐个确认 `안녕하세` 后第 5 个输入错误 `야`（错误只在可见第 5 槽出现下划线）；继续输入第 6 个 `요` 并确认后 `input.value` 被截回 `안녕하세야`（5 个音节），仍错、未 falsely complete；**按一次 Backspace 后 `input.value=안녕하세`、可见槽 `안 녕 하 세 □`、第 5 槽为 `cur`、错误下划线/提示消失**；再输入正确 `요` 后 `안녕하세요` 五槽全满、`input.readOnly=true`、沿用 `slots ok` 与 `✓ 拼写正确`。
  3. 韩语批量输入 `안녕하세요요`（一次 input 事件的目标词+1 余字符）：截断为 `안녕하세요` 并正常判定正确、readOnly，无隐藏字符。
  4. 390×844 窄屏韩语：输入 `안녕하세야요` 后只保留 5 个可见音节；按一次 Backspace 变成 `안녕하세`，页面 `scrollWidth=innerWidth=390`，无 console/page error。
  5. 截图/遥测：`.lang-dev/ko/shots/spell-ko-ime-composing.png`、`spell-ko-overflow-clamped.png`、`spell-ko-after-extra-commit.png`、`spell-ko-after-backspace.png`、`spell-ko-correct-completed.png`、`spell-ko-bulk-correct.png`、`spell-ko-clamped.png`、`spell-ko-cleared.png`、`spell-mobile-ko-clamped.png`、`spell-mobile-ko-after-backspace.png`；详细数值见 `.lang-dev/ko/spell-input-qa-report.json`。

- **验证边界（不得夸大）**：键盘输入、退格与 IME 合成由 Playwright/Chromium CDP 驱动真实 Edge 浏览器事件，不是人工在实体键盘上用 Windows 微软韩语输入法逐键输入，也不是人工听音；未回归仓库全量测试/打包，未验证 Safari/Firefox 或移动设备软键盘。原有 `.lang-dev/ko` 的旧全量套件在本次会话开始时已被清理，不在本次重跑证据内；本次只声明上述 79 个新检查点结果。
- **范围检查**：owned 回归资产/文档用 `--lang ko` PASS；共享 `web/framework/pages/word-page.js` 用 `--lang ko` 按规则报 shared 越界（因为它本来就是共享文件，本次由用户直接授权修改），用 `--role integrator` 单独声明该共享文件 PASS。主窗口合并/发布时请保留 `commitSpellInput` 的截断回写并重跑上述脚本；其它并发改动请按各自交接单审查。
