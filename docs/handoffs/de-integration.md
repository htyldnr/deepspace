# 德语（de）语种集成交接单

日期：2026-12-18

## 1. 基本信息

- 语种代码：`de`
- 名称 / nativeName：德语 / Deutsch
- 显示语言：简体中文界面 + 德语目标语内容
- 本轮实际交付范围：**单词学习模块垂直切片**（独立语种入口 `/static/de-word.html`），以及按用户明确要求把德语入口接入共享左侧栏「选择学习语言与教材」弹窗。语法、阅读、AI 助手尚未开始，不在本轮声称完成。
- 依据：`docs/frontend-framework-guide.md`、`docs/parallel-development.md`、`web/framework/ownership.json`、`docs/handoffs/language-integration-request.template.md`，以及用户追加要求（共享语言选择弹窗必须包含 Deutsch，其他语种开发进程不得再造独立入口）。
- 共享层现状：共享 `word-page` 已消费 `LanguageAdapter`、`DSShared` 主题/设置、共享拼写输入槽、共享 TTS 与学习账本接口；德语通过 `de.js` + `de-content.js` + `de-shell.js` 接入，**没有修改或复制共享页面/状态机/反馈控件/存储/运行时**。按用户明确要求，本窗口直接在共享 `web/framework/language-switch.js` 登记了 `de`；共享 `module-manifest.json` 仍未更新，见第 3 节。

## 2. 本语种改动文件与范围检查

本语种 owned 源码（5 个）：

- `web/de-word.html`
- `web/framework/languages/de-content.js`
- `web/framework/languages/de.js`
- `web/framework/languages/de-shell.js`
- `web/framework/theme/de-bauhaus.css`

共享文件例外（1 个，按用户明确要求修改，不属于 `de` owned 范围，主窗口合并时请保留）：

- `web/framework/language-switch.js`：登记 `de` 的语种元数据、4 本德语教材、单词路由、`defaultBooks('word','de')`、`guessCurrentBook` 的德语存储键；详见第 3.1 节。验证期间其他窗口并发加入了 `fr` 及共享 CSS `flex-wrap:wrap`，当前文件同时含 `en/ja/de/fr`，本窗口的德语逻辑保留且通过跨语种 QA。

交接与 QA 文件（owned）：

- `docs/handoffs/de-integration.md`
- `.lang-dev/de/**`（`README.md`、`qa-smoke.mjs`、`qa-de-flow.mjs`、`qa-de-visual.mjs`、`qa-de-shared-picker.mjs`、`flow-run.log`、`visual-run.log`、`shared-picker-run.log`、`server.log`、`data/deepspace.db`、`shots/` 截图与结果 JSON）

范围检查命令（仅上述语种改动路径，不使用整仓 `git status` 作为改动清单）：

```bash
node scripts/framework/check_parallel_scope.mjs --lang de --files \
  web/de-word.html \
  web/framework/languages/de-content.js \
  web/framework/languages/de.js \
  web/framework/languages/de-shell.js \
  web/framework/theme/de-bauhaus.css \
  docs/handoffs/de-integration.md \
  .lang-dev/de/README.md \
  .lang-dev/de/qa-smoke.mjs \
  .lang-dev/de/qa-de-flow.mjs \
  .lang-dev/de/qa-de-visual.mjs \
  .lang-dev/de/qa-de-shared-picker.mjs \
  .lang-dev/de/flow-run.log \
  .lang-dev/de/visual-run.log \
  .lang-dev/de/shared-picker-run.log \
  .lang-dev/de/server.log \
  .lang-dev/de/data/deepspace.db \
  .lang-dev/de/shots
```

范围检查结果原文（交付前实际运行）：

```text
PASS language     web/de-word.html  [web/de-*.html]
PASS language     web/framework/languages/de-content.js  [web/framework/languages/de-*.js]
PASS language     web/framework/languages/de.js  [web/framework/languages/de.js]
PASS language     web/framework/languages/de-shell.js  [web/framework/languages/de-*.js]
PASS language     web/framework/theme/de-bauhaus.css  [web/framework/theme/de-*.css]
PASS language     docs/handoffs/de-integration.md  [docs/handoffs/de-integration.md]
PASS language     .lang-dev/de/README.md  [.lang-dev/de/**]
PASS language     .lang-dev/de/qa-smoke.mjs  [.lang-dev/de/**]
PASS language     .lang-dev/de/qa-de-flow.mjs  [.lang-dev/de/**]
PASS language     .lang-dev/de/qa-de-visual.mjs  [.lang-dev/de/**]
PASS language     .lang-dev/de/qa-de-shared-picker.mjs  [.lang-dev/de/**]
PASS language     .lang-dev/de/flow-run.log  [.lang-dev/de/**]
PASS language     .lang-dev/de/visual-run.log  [.lang-dev/de/**]
PASS language     .lang-dev/de/shared-picker-run.log  [.lang-dev/de/**]
PASS language     .lang-dev/de/server.log  [.lang-dev/de/**]
PASS language     .lang-dev/de/data/deepspace.db  [.lang-dev/de/**]
PASS language     .lang-dev/de/shots  [.lang-dev/de/**]
PASS scope guard: 17 file(s) belong to language=de
```

说明：`check_parallel_scope.mjs --lang de` 只校验 `de` owned 路径；共享 `web/framework/language-switch.js` 不在 `de` owned 范围，因此不在上面的 PASS 列表中，其改动是用户明确要求的共享例外，已通过第 4.3 节跨语种 QA，需由主窗口确认保留/合并。

## 3. 共享层现状与请求（主窗口处理）

### 3.1 已按用户明确要求改动的共享文件（共享例外）

用户指出英语/日语页的共享语言选择弹窗只有 English、日本語，找不到德语入口，要求「入口放到这里」并通知其他开发进程不要各造一套。因此本窗口直接修改了 `web/framework/language-switch.js`（最小增量，德语登记）：

- `LANG_META` 增加 `de: { label: 'Deutsch · 德语', native: 'Deutsch', glyph: 'DE', lang: 'de' }`。
- 增加 `DE_WORD_BOOKS` 4 本书，与 `de-content.js` 一致：`de-a1`「德语 A1 · 生活起步」24 词、`de-alltag`「德语 A1 · 日常表达」24 词、`de-aufbau`「德语 A1–A2 · 辨析补充」17 词、`de-all`「德语综合词库 · 48 词」48 词。
- 单词路由（`ja-word.html`、`word-module.html`、`de-word.html`，并随并发加入的 `fr-word.html`）的 `languages` 增加 `de: { href: '/static/de-word.html' }`；`de-word.html` 路由 `current: 'de'`。
- `defaultBooks('word','de')` 返回 `DE_WORD_BOOKS`；`guessCurrentBook` 对 `de` 读取 `ds-word-module-de-v1`。
- 共享弹窗本身只渲染当前路由 `availableLangs(route)` 中的语种；键盘方向键/焦点逻辑沿用共享实现。

`web/framework/styles/language-switch.css` 未由本窗口修改。德语页通过 owned 的 `de-bauhaus.css` 给共享弹窗加了 Bauhaus 皮肤，并加窄屏 tab 适配（`min-width:0`、省略、520px 以下缩小 padding/glyph），使 390px 下多语种 tab（含并发加入的 `fr`）两列排布、不溢出 `.dss-picker__box`；`qa-de-visual.mjs` 与 `qa-de-shared-picker.mjs` 对 tab 几何边界有真实断言。若其他语种页在 390px 下出现 tab 裁切，建议主窗口在共享 `language-switch.css` 统一加 `min-width:0` 与换行/省略规则。

### 3.2 该共享文件已改动——本窗口不再自建第二套入口

- `web/de-word.html` 删除原 `.de-pick/#deBookPick/#deLangPick` 自定义切换器，引入共享 `language-switch.css` 与 `language-switch.js`；从英语页/日语页共享弹窗选择 Deutsch 即可直接落到 `/static/de-word.html?book=...`，不再经过德语页内自制弹窗。
- `web/framework/languages/de-shell.js` 改为只同步共享主题按钮无障碍名称与只读 `DEShell.activeBookId()`，不再覆盖 `DSLanguageSwitch`、不再保存第二套语言/教材偏好。
- 共享 `module-manifest.json` 仍为 `legacy-data-only`、`tts: service-voices-exist-not-verified-per-module`、`modules` 未登记德语新框架能力；**本语种窗口未修改**。请求主窗口把 `languages.de` 更新为真实部分完成状态（仅单词模块），并仅登记德语实际存在的能力：语法/阅读/AI 未交付、TTS 仅验证请求与音频响应、STT 未实现、真实系统 IME/人工听音未验证。证据见本交接单第 4 节。

### 3.3 给其他语种开发进程的同步通告（请主窗口/用户转发）

> 本窗口无法向独立运行的其他语种窗口发送进程间消息，以下通告写入本交接单，请主窗口在合并/广播时转达：

1. **唯一入口**：语言与教材切换只放在左侧栏共享的「学习语言 · 教材」入口（`window.DSLanguageSwitch`，样式 `.dss-pe` / 弹窗 `#dssPicker`，外层 `web/framework/styles/language-switch.css`）。**不要再自建独立 picker，不要覆盖 `DSLanguageSwitch`，不要另造 `.dss-pe` 或第二套语言弹窗。**
2. **接入方式**：在共享 `web/framework/language-switch.js` 的 `LANG_META`、教材清单、`ROUTES`（各入口页的 `languages` 目标）、`defaultBooks`、`guessCurrentBook` 中登记本语种；本语种页面引入同一份 `language-switch.css` + `language-switch.js`，删除自制 picker 代码，只保留薄壳适配器同步共享状态；页面自身必须监听共享选择事件/URL `?book=` 并保持进度隔离。
3. **当前实况（截至 2026-12-18 本次更新）**：`web/framework/languages/es-switch.js` 仍是西班牙语自建 picker 实现，且 `web/es-word.html` 只加载 `es-switch.css/es-switch.js`，没有加载共享 picker；`web/ko-word.html` 侧栏仍写「语言 / 教材切换器待共享层接入」，应直接接入共享 picker 而不是再写一套。请 es/ko（以及其他新语种）按同一共享入口迁移/接入。
4. **必须回归**：从英语页、日语页及本语种页打开同一个弹窗，确认本语种 tab 与教材可见、能直接落到本语种模块且不带错误跳转；验证 390px 下 tab 不溢出弹窗；验证 Esc 关闭、焦点返回侧栏入口、刷新后保留语言/教材选择与进度隔离。
5. **主题/偏好**：主题、开包动画三档、音量/语音等只用 `DSShared`/共享服务；页面不得自建第二套偏好或按钮，按钮与全局设置弹窗双向同步并更新无障碍名称。

### 3.4 其余共享层观察（非本语种 owned，请求主窗口评估）

1. 共享 `word-page` 在 390px 窄屏下顶栏 `#sideOpen`（展开侧栏按钮）与 `#backBtn`（顶栏返回）重叠/出现双汉堡图标，真实点击 `#backBtn` 会被 `#sideOpen` 拦截。页面内容区的 `.head-actions [data-act="back"]`（「← 返回上一页」）可用，德语视觉 QA 通过该可见内容按钮完成返回。建议共享 `word-page.css`/结构在窄屏隐藏或错开顶栏返回按钮。英语/日语共享页面可能同样受影响，本语种未改共享文件。
2. 390px 单词列表行在窄屏只显示词头、音标/发声与词性，翻译/状态列被隐藏，且行几何中心落在发声按钮上；点击词头文本可进入详情。若希望窄屏整行都打开详情，需要共享 `word-page` 调整窄屏行交互/布局，属于共享改动。

## 4. 验证证据

环境：Windows，本地隔离服务 `http://127.0.0.1:8931`（`main:app`），`DEEPSPACE_DATA_DIR=.lang-dev/de/data`（独立数据库，不碰真实 `data/`），浏览器为 Playwright-core 驱动本机 Microsoft Edge（headless，桌面 1440×920、移动 390×844 触摸上下文）。测试期间零 console error / page error / 非 API >=400 或失败请求。

### 4.1 全流程回归（自动）

命令：

```bash
DE_BASE=http://127.0.0.1:8931/static/de-word.html node .lang-dev/de/qa-de-flow.mjs
```

结果：**109 checks PASS**，exit 0（`flow-run.log`、`shots/flow-result.json`：`checks:109, translate:5, spell:5, review:5, random:5, free:20, errors:[]`）。覆盖：

- 共享左侧栏语言/教材选择器：从德语页打开共享弹窗包含 English、日本語、Deutsch（当前同时含并发加入的 Français），Deutsch 选中，显示 4 本德语教材；通过共享弹窗切书后留在当前单词模块并带 `?book=`，刷新保留；每本教材独立进度。
- 词表（48 词库与 4 本教材/24 词书切换）、搜索/筛选、分组/排序、词条详情多词性释义/IPA/音频/例句/短语；无近义词的词（如 Haus）整块省略且无“未收录（待补）”。
- 今日词卡开包 → 今日学习 5 词（含“记作已学”）→ 巩固翻译 5/5 与拼写 5/5 → 今日完成。
- 复习、随机练习、自由练习（20 次、覆盖全部 48 词）；错题/已学/复习计划持久化。
- 刷新持久化；教材间进度隔离（`de-a1` 已学 5/24，`de-alltag` 0/24；切回 `de-a1` 仍 5/24）；`ds-word-module-de-v1` 本地状态。
- 共享账本：多次 `POST /api/study/activity` 200；`GET /api/study/day` 200 与 `GET /api/study/calendar` 200；账本内 `de:word:word_learned >= 5`、`de:word:practice_session >= 1`、`de:word:word_reviewed` 等命名空间事件；当天日历 `active:true, words_learned >= 5`。
- TTS：捕获 3 次 `/api/voice/tts-local` 请求体 `{text:"Haus"|"sprechen"|"und", lang:"de-DE", speed:1}`，对应 3 个 `.wav` 响应 206。**仅为接口/音频响应验证，未做人工听音。**
- 拼写：通过 CDP `Input.imeSetComposition` 模拟 `compositionstart/compositionupdate/compositionend` 组合期，断言合成期间不判错、原输入槽下划线/状态反馈与正确/错误判定、结束后锁定。**这是浏览器自动化 IME 合成事件模拟，不等同真实系统德语 IME 人工验证。**
- 主题图标均含 `role="img"`、可访问名称与内联 SVG；桌面流程无横向溢出。

### 4.2 浅/深主题、全局设置双向同步、390 窄屏（自动）

命令：

```bash
DE_BASE=http://127.0.0.1:8931/static/de-word.html node .lang-dev/de/qa-de-visual.mjs
```

结果：**VISUAL QA PASS: 51 checks, 0 errors**（`visual-run.log`、`shots/visual-result.json`）。覆盖：

- 桌面 1440×920 浅色/深色：顶栏主题按钮在浅/深间切换时 `aria-label` 从「切换到深色模式」更新为「切换到浅色模式」；全页仅一个共享「全局设置」入口；打开 `#dsSharedFab` 弹窗验证主题与三档开包动画（完整/轻量/关闭）反映当前共享状态；在全局设置切换浅色后 `html[data-theme]`、`DSShared`、顶栏按钮高亮与无障碍名称同步；关闭后保持。
- 共享左侧栏弹窗桌面截图与断言：Deutsch tab 选中、4 本德语书、所有语言 tab 位于弹窗几何边界内、`Escape` 关闭后焦点回到 `.dss-pe`。
- 深色详情：Haus 显示 IPA `ˈhaʊ̯s` 与「标准德语 IPA」来源标签；`Haus` 不渲染空近义词板块；`Haus` 两条名词义位的词性标签与释义文本无矩形重叠；无横向溢出。
- 390×844 触摸：初始侧栏收起且 `.side-open` 可见；打开侧栏后共享「学习语言 · 教材」入口可见（`.dss-pe`），打开共享弹窗确认多语种 tab（含 Deutsch）两列排布且全部位于 `.dss-picker__box` 内、不溢出；4 本德语书可见；关闭侧栏；点词头文本打开 Haus 详情、显示 IPA、浅/深切换、无横向溢出；经内容区 `.head-actions [data-act="back"]` 返回；打开今日词卡（5 个新词）→ 进入今日学习（Haus）→ 走完 5 词出现完成按钮 → 巩固页 → 拼写输入 Haus 正确判对；全程无横向溢出。
- `prefers-reduced-motion: reduce` 上下文下德语包豪斯主题图标保持 `role="img"`、可访问名称与内联 SVG。
- 输出截图均在 `.lang-dev/de/shots/`：
  - 共享入口：`25-desktop-shared-picker-light.png`、`26-shared-picker-de-on-english-page.png`、`27-landed-de-alltag-from-shared-picker.png`、`31b-mobile-shared-picker-light.png`
  - 桌面浅色：`20-desktop-light-wordlist.png`、`24-desktop-global-settings-light.png`
  - 桌面深色：`21-desktop-dark-wordlist.png`、`22-desktop-dark-detail-haus.png`、`23-desktop-global-settings-dark.png`
  - 390 浅色：`30-mobile-light-wordlist.png`、`31-mobile-sidebar-open-light.png`、`32-mobile-detail-light.png`、`34-mobile-today-pack-light.png`、`35-mobile-study-light.png`、`36-mobile-consolidate-light.png`、`37-mobile-spell-light.png`、`38-mobile-spell-ok-light.png`
  - 390 深色：`33-mobile-detail-dark.png`
  - 全流程：`00`–`17` 系列截图（共享弹窗/词表/详情/今日开包/学习/巩固/翻译/拼写/复习/随机/自由/设置/切书）。

### 4.3 共享左侧栏语言选择弹窗跨语种 QA（自动）

命令：

```bash
DE_ORIGIN=http://127.0.0.1:8931 node .lang-dev/de/qa-de-shared-picker.mjs
```

结果：**SHARED PICKER QA PASS: 17 checks, 0 errors**（`shared-picker-run.log`，exit 0）。覆盖：

- 从共享英语页 `/static/word-module.html` 打开唯一共享弹窗（`#dssPicker[role="dialog"]`）：包含 English、日本語、Deutsch（当前并发含 Français）；English 保持选中；所有语言 tab 位于弹窗边界内。
- 键盘路径：聚焦 English tab 后 `ArrowRight` 切换语言（焦点落到选中教材，`Shift+Tab` 回到选中 tab 后可继续右移到 Deutsch）；验证可纯键盘从 English 到达 Deutsch；`Escape` 关闭弹窗并把焦点还给 `.dss-pe`。
- 在英语页共享弹窗选中 Deutsch 后显示 4 本德语教材；选择 `de-alltag` 并确认直接落到 `/static/de-word.html?book=de-alltag`（24 行词表、侧栏条目 `Deutsch · 德语` + `德语 A1 · 日常表达`）。
- 德语页再用同一弹窗切回 English（加载 8 本英语书并返回 `/static/word-module.html`），无 console/page error。
- 从共享日语页 `/static/ja-word.html` 打开同一弹窗：初始日本語选中、包含 Deutsch、tab 全部位于弹窗内；选择 Deutsch + `de-a1` 确认直接落到 `/static/de-word.html?book=de-a1`（24 行词表）。
- 说明：本轮验证的是共享语言/教材选择弹窗与德语入口的跨页导航；**未运行英语/日语全部功能的全量回归和打包**。

### 4.4 边界说明

- 以上验证覆盖德语独立入口 `/static/de-word.html` 以及从英语/日语共享页经共享弹窗切到德语；完整英语/日语共享运行时回归与全量打包按约定留待用户最后确认后由主窗口执行，本语种不声称全量完成或可打包。
- 真实系统德语输入法（含 ä/ö/ü/ß 与组合输入）、屏幕阅读器实机、人工听音与母语审校均未执行。
- 共享 `module-manifest.json` 未更新，需主窗口按本交接单合并；`web/framework/language-switch.js` 的德语登记为本轮用户明确要求的共享例外，请主窗口保留。

## 5. 内容许可与审校缺口

- 出处与许可：48 条德语示例词条（原创德语词条与释义/例句，含 A1 核心与 A1–A2 辨析补充）在 `web/framework/languages/de-content.js` 中标注为示例数据、项目原创德语词条（CC BY 4.0），页面侧栏与详情底部均可见「示例数据」及许可/未审校说明。
- 未审校：未经外部德语母语者或专业教师逐条审校；词性、中文释义、例句与翻译为编者整理，不标“已验证/已核验”。
- 自动推导/未逐条核验：IPA、复数/第二格等词形变化、近义辨析与短语按规则或编者整理，页面已标注「未逐条人工核验」；仅部分词条收录近义词/短语等可选字段，无合法数据时整个板块省略，不伪造来源、不堆“待补”。
- 暂未覆盖字段/能力：未接入真人录音或德语发音人逐条听辨（仅验证 `/api/voice/tts-local` 请求 `lang:"de-DE"` 且 wav 可响应）；未做听说/跟读评分、真实 STT；未做 AI 生成/评分/讲解（无 `ai-de.css`、无自建 AI 页面）；语法、阅读模块无德语内容与适配器；完整词库规模、分级/词频来源、变格变位全量数据尚未覆盖。
- 页面不出现未配置模型的假 AI 成功；本切片未接入 AI 模块，侧栏其余模块保持“待接入”占位，待共享集成后再推进。

## 6. 尚未完成项与后续

- 已完成并自动验证：德语单词模块垂直切片（词表/教材分组、词条详情、今日词卡/今日学习、翻译、拼写、复习、随机、自由练习、音频播放、错题/已学/进度持久化、4 本教材进度隔离、浅/深包豪斯主题包与主题图标、共享全局设置接入、共享学习账本/日历、共享左侧栏语言/教材弹窗德语入口、独立入口与跨页自动 QA）。
- 仅实现未验证：所有功能在德语独立入口与隔离数据库下自动化/Edge headless 验证；未做真实系统 IME、人工听音、真机移动浏览器或屏幕阅读器实机验证。
- 未完成：德语语法、阅读、AI 助手模块；共享 `module-manifest.json` 的德语状态登记；其他语种（es/ko 等）统一迁移到共享语言选择弹窗（见第 3.3 节通告）；英语/日语全量回归与打包（待用户确认后由主窗口执行）。
- 共享层请求：见第 3 节；`module-manifest.json` 的改动本语种侧不能直接生效，需主窗口合并并回归后再将共享清单标记为德语单词模块可用；`web/framework/language-switch.js` 已按用户明确要求完成德语登记并验证，请主窗口保留并纳入共享回归。
- QA 服务已停止，未占用其他窗口端口，未触碰真实 `data/`。


---

## R4（续作）—— 德语 R4 / R3-AI 交付报告（本轮继续任务）

日期：2026-12-18（Asia/Shanghai）
范围：仅改德语 owned 文件；共享 `web/framework/language-switch.js`、共享 CSS/JS/AI 运行时未改。

## 0. 本轮目标

按用户要求把德语书本内容补充到**至少 8 本英语级词书**并完善语法、阅读、AI 模块，不再返修；此前 R2 已验证项保持通过（R2 旧测试对 48 词数据硬编码，已被 R4 全量 QA 取代；R4 回归覆盖词/语法/阅读/AI 核心流程）。

## 1. 已实现并验证（证据）

### 1.1 词书与内容数据（真实构建）

- 脚本：`.lang-dev/de/build_de_content.py`（词库）与 `.lang-dev/de/build_grammar_reading.py`（原创语法/阅读草稿）。
- 最近一次构建：`python .lang-dev/de/build_grammar_reading.py && python .lang-dev/de/build_de_content.py`（日志 `.lang-dev/de/r4-build.log`，exit=0，126.2 s，输出 9,532,478 bytes）。
- 产出：
  - `web/framework/languages/de-content.js`：5142 个德语词条、10 个条目（8 本独立词书 + 2 项拓展）、36 个语法点、18 篇阅读。
  - 8 本书：`de-a1` 453 / `de-b1` 4183 / `de-alltag` 506 / `de-g1` 429 / `de-g2` 482 / `de-g3` 1255 / `de-g4` 1153 / `de-g5` 1775；拓展 `de-all`（5142 合集）、`de-aufbau`（17 历史保留）。
  - 数据来源：`@langle/de`、`@langle/de-zh`（CC BY-SA 4.0）、Tatoeba（CC BY 2.0 FR）、OpenThesaurus（CC BY-SA 4.0）；规则补全与语法/阅读草稿标注未核验。逐书字段覆盖率与许可详见 `docs/languages/de/de-NOTICE.md`。
- 结构校验：`build_grammar_reading.py` 断言 A1/A2/B1 各 12 语法点、各 6 篇阅读，每题 4 选项且答案索引合法、每篇 6 句双语。

### 1.2 owned 页面与适配器

- `web/framework/languages/de.js`：
  - 适配 8 书 + 2 拓展的新结构，`extension` 标记为拓展；词书元数据/名称/描述与来源。
  - `content.groups` 修为 `[{ id:'all', name:'德语词库', words: lookupWords }]`，修复阅读点词查词为空的问题（阅读页现能查到 `Ich /ɪç/ 我；自我`，不再显示“未找到对应词条”）。
  - 保留字段级来源、规则推导提示、语法/阅读数据适配。
- `web/de-word.html`：R2 已有页面继续使用共享 `word-page.js` + `de-shell.js` + 新 `de-content.js`/`de.js`。
- 新增 `web/de-grammar.html`、`web/de-reading.html`：薄壳，直接加载共享 `grammar-page.js` / `reading-page.js`，只在 `de-shell.js` 中配置德语标签、教材/分级映射与主题；无复制共享页面/状态机。
- 新增 `web/de-ai.html` 与 `web/framework/ai/ai-de.css`：德语薄壳，声明 `window.DSAI_PAGE = { lang:'de', ... }`，只加载共享 AI 运行时 `ai-app.js`；德语提示词/无英语词表约束由共享 AIProfile 契约与页面参数表达，无德语私有模型调用，无 `lang==='xx'` 分支。
- 更新 `web/framework/languages/de-shell.js`：为词/语法/阅读/AI 页面统一提供侧栏/存储/共享 `DSShared` 引导及德语映射；不改共享文件。
- 更新 `web/framework/languages/de-content.js` 内书单名称与描述为用户可读文案（不出现“当前 N 词/1/5”等内部字样）。

### 1.3 真实浏览器回归

- 环境：隔离 QA 服务 `http://127.0.0.1:8956`，独立 `DEEPSPACE_DATA_DIR=.lang-dev/de/r4-data`（未碰真实 data/），仅本人端口。
- 命令：`node .lang-dev/de/qa-de-r4.mjs > .lang-dev/de/r4-qa.log 2>&1`
- 结果（最新）：`R4 QA PASSED — 67 checks, 0 failed`（`PASS=67 FAIL=0`；`.lang-dev/de/r4-result.json` passed=true，pageErrs/errors 为空）。
- 覆盖（真实 Edge headless，桌面 1440×920 / 390×844，浅色与深色）：
  - 词：8 书/2 拓展可切换；词数正确（453/506/4183/429/482/1255/1153/1775/5142）；搜索；词条详情、多词性释义、IPA、词形与来源提示、例句/短语/近义词；收藏/已学/进度刷新持久化；共享学习账本（`practice_session` 等）写入。
  - 词：今日词卡、学习、复习、随机/自由练习、翻译、拼写（含 IME 合成保护逻辑，自动化验证，不冒称真实系统 IME 人工测试）、错题、朗读调用（未人工听音）。
  - 语法：默认直接展示书本知识；36 点可切换；A1 做对/做错即时巩固；刷新保留已学/错题；账本写入 `grammar_learned`、`grammar_reviewed`、`grammar_wrong`。
  - 阅读：书架 18 篇；进入文章、点词查词（Ich 示例）、理解题对/错、重试、账本写入 `reading`；双语/字号/朗读按钮真实可用；无横向溢出。
  - AI：`/static/de-ai.html` 不跳英语；`DSAI_PAGE.lang=de`、`DSAIProfile` 解析为 de；标题/侧栏/内容全德语，无英语教材名；状态由共享显示“已接入 · 测试通道”；共享“全局设置 → AI 接入配置”入口可打开真实 AI 配置弹窗（测试通道状态、API Key 密码输入、清除/保存/测试连接控件）；不发起外部模型调用、不伪造生成成功。
  - 主题：`#themeBtn` 切换共享深色并切回浅色，`data-theme-pack=bauhaus-berlin` 保持；桌面深/浅截图与 390 移动端浅色截图。
- 截图（`.lang-dev/de/r4-shots/`）：`r4-01-word-desktop-light.png`、`r4-02-grammar-desktop-light.png`、`r4-03-reading-shelf-desktop-light.png`、`r4-04-reading-article-desktop-light.png`、`r4-05-reading-wordcard-desktop-light.png`、`r4-06-ai-desktop-light.png`、`r4-07-ai-config-modal-light.png`、`r4-08-grammar-desktop-dark.png`、`r4-09-ai-desktop-dark.png`、`r4-10-reading-article-desktop-dark.png`、`r4-11-word-mobile-light.png`、`r4-12-grammar-mobile-light.png`、`r4-13-reading-mobile-light.png`、`r4-14-ai-mobile-light.png`、`r4-15-grammar-mobile-sidebar-light.png`、`r4-16-word-mobile-sidebar-light.png`。

## 2. 仅实现/未验证项

- 真实大模型端到端生成/评分：未用用户真实 API Key 发请求实测（本轮仅验证 AI 薄壳、德语 profile、无英语串页、共享配置弹窗可打开）；输出质量与“仅作练习参考、未经人工核验”样式未做真实生成回归。
- 真实系统输入法（Windows 德语/中文 IME）人工拼写：仅自动化模拟 composition 事件验证合成期不判错，未做人工系统 IME 操作。
- 音频人工听音：未审听 Web Speech 德语语音实际音质/可用性（无人工录音）。
- 全量 5142 词逐条页面点击：只验证抽样词条（Haus/Ich 等）与全书数/字段审计；未逐条人工校对语义/变格。

## 3. 内容/许可缺口（如实）

- 8 本书每本 100% 字段仅限：中文释义、IPA、词形、例句、来源；**例句中译、短语、近义词未全覆盖**（例句中译 43.5%–97.0%，短语 45.0%–84.6%，近义词 74.0%–84.4%，逐书数字见 `docs/languages/de/de-NOTICE.md`）。缺失时按规则整块省略；规则补全词形/例句为未人工核验；全部 5142 词未经母语者逐条审校。
- 语法 36 点、阅读 18 篇为项目原创草稿（CC BY 4.0，未经独立人工审校）；作者答案虽经结构校验，但非外部审题；未外聘母语专家复核。
- 构建跳过候选统计：词形异常 173、中文缺失 70、名词性别不足 135、例句不足 250、IPA 缺失 37、词性/词形组合 32（筛选后 5142 条入选）；被跳过候选未强行伪造补入。
- AI 输出核验状态为未人工核验；测试通道仅开发/测试环境，发行版必须用户自配 Key。

## 4. 尚未完成与共享层请求（德语侧无法直接生效）

共享文件由全局层统一负责，本轮未改。只读检查 `web/framework/language-switch.js`（最近 18:39 版本）仍存在：

1. `ROUTES` 未包含 `de-grammar.html`、`de-reading.html`；共享选择器在语法/阅读页回退显示 `English · CET-4`。请求全局层登记这两个路由并保留 `/static/de-*.html` 前缀。
2. `DE_WORD_BOOKS` 仍仅 `de-a1`（24 词）、`de-alltag`（24 词，旧描述）；请求替换为 8 本准确 id/名称/描述/词数（至少：de-a1 453、de-b1 4183、de-alltag 506、de-g1 429、de-g2 482、de-g3 1255、de-g4 1153、de-g5 1775）；`EXTENSION_PACKS.de` 更新为 `de-all`（德语综合词库 · 5142 词）与 `de-aufbau`（德语 · 旧版辨析补充 17 词）；`DE_BOOK_META`/默认教材如存在须同步，且教材列表只列 8 本书、拓展单列不混入。
3. 共享 AI 配置入口本轮已从 `[data-act="open-ai-config"]` 迁移到 `#dsSharedFab → 全局设置 → #dssAiConfigBtn`；德语已适配并验证，请全局层在变更时保持 `window.DSAIConfig.open()` 契约。
4. 移动端词页侧栏 drawer 只渲染单词导航，语法/阅读/AI 入口仅在共享底部 rail；如需在 drawer 内也提供五模块入口，属共享 `word-page.js`/侧栏模板范围，请全局层统一评估；德语未复制私有入口。

→ 以上共享项生效前，德语侧测试通过不等于共享入口/选择器已完全集成；待全局层改动通知后需回归德语选择器 8 书/2 拓展与语法/阅读页标签。

## 5. 本轮改动文件（owned）

- `web/de-word.html`（R2 已有，本轮随 R4 字数/元数据自然生效；未复制共享页）
- `web/framework/languages/de.js`
- `web/framework/languages/de-content.js`
- `web/framework/languages/de-shell.js`
- `web/framework/theme/de-bauhaus.css`（R2 修复保留）
- `web/framework/ai/ai-de.css`
- `web/de-grammar.html`
- `web/de-reading.html`
- `web/de-ai.html`
- `docs/languages/de/de-NOTICE.md`
- `docs/handoffs/de-integration.md`（R4 续作章节）
- `.lang-dev/de/**`（构建/QA 脚本、日志、隔离数据、截图；均 gitignored）

范围检查命令与结果见交付消息（`node scripts/framework/check_parallel_scope.mjs --lang de --files ...`）。共享文件不在本清单内。
