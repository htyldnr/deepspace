# 全局/共享层 R2 整改与交接报告

> 基线：进入本轮时工作树已有 43 项未提交改动，全部保留，不回滚、不覆盖。共享层只修改下列共享文件；各语种专属页面/数据由其负责人修改并另行验收。本报告只把实际跑过、看过的记为“已验证”，AI 真实生成与跨设备性能等未验项明确列出。

## 1. 六语种共享入口

- **复现/根因**：`web/framework/language-switch.js` 的 `LANG_META` 原仅 en/ja/de/fr，ES、KO 无选择项；`ROUTES` 与 `defaultBooks` 也未接入，导致西语/韩语页面无法从统一入口切换与回退。
- **修改**：
  - `language-switch.js`：`LANG_META` 增 `es`（Español · 西语）、`ko`（한국어 · 韩语）；`ROUTES` 接入 es/ko 的 word/grammar/reading/ai 路由；`defaultBooks` 接入 ES/KO 三册书单与阅读书单；`guessCurrentBook` 按各语种独立存储 key 恢复当前教材。
  - `module-manifest.json`：ES、KO 标记 `sharedPicker.status=registered`，登记模块、教材与拓展（ES/KO `es-all`/`ko-all` 仅列拓展区）；FR/KO 的 `sharedPicker.modules` 补 `ai`，备注如实写明“AI 薄壳已显示语种，真实生成与透传待 AI R5 验收”。
- **已验证证据**：
  - 浏览器实测西语页 `#dssPicker`：六个语种按钮全部可选，ES 页默认选中 `es-foundation`；韩语页六项可选，KO 页显示 `ko-starter` 并可从入口显示 `韩语综合 · 全部内容`。截图：`docs/qa-screenshots/global-r2-03-ko-picker.png`、`global-r2-08-es-word-picker.png`、`global-r2-13-es-grammar-picker-six-tabs-de-honest.png`。
  - `module-manifest.json` Python JSON 解析通过，六语种键齐全；`node --check framework/language-switch.js` 通过。
  - 保留英语/日语/德语/法语既有路由与书单，未删除任何条目；英语回退 `EN_*_FALLBACK` 逻辑未改。
- **未验/边界**：未做六语种×七模块全量真机矩阵；各语种最终可用性以各自 R2/集成报告为准（如德语仅单词、无语法/阅读/AI；ES/KO AI 页面不等于真实生成已通）。

## 2. 教材与拓展区分（共享层）

- **根因**：`JA_WORD_BOOKS` 混入 `ja-theme-basic`/`ja-theme-life`，`JA_GRAMMAR_BOOKS` 混入 `ja-grammar-talk`；`fr-all`/`es-all`/`ko-all` 也出现在教材主表；选择器只有一个列表，无法区分“书”与拓展。
- **修改**：
  - `language-switch.js` 新增 `EXTENSION_PACKS` 与 `extensionPacks()`：日语 word 的 `ja-theme-basic`/`ja-theme-life`、grammar 的 `ja-grammar-talk`；德语 word 的 `de-aufbau`/`de-all`；法语/西语/韩语的 `*-all`（word/grammar/reading）全部移入拓展区，教材数组只保留正式三册；`defaultBooks` 统一标记 `kind:'book'`，`selectableItems` 将教材与拓展合并用于选中校验与 URL book 恢复，**不删除任何内容**。
  - 选择器模板拆为两个区域：`.dss-picker__books`（正式教材）与 `.dss-picker__books--ext`（拓展，独立标题“拓展·可选”与 `data-book-kind`），另设“阅读 · 独立拓展”开关；`DSLanguageSwitch.extensions` / `DSLanguageSwitch.catalog` 提供公开查询接口。
  - `EXT_KEY=ds-shared-extensions-v1`，按 `{module:{lang:true}}` 持久化；`syncRailExtensions()` 依据当前语言控制最左侧栏阅读链接显隐，并监听 `ds-shared-extensions-change`、`storage` 与 `ds-learning-book`；进入该语种阅读页视为显式启用。`reading-page.js` 监听 `ds-learning-book` 切换教材；`word-page.js` 支持点击/键盘进入及拓展 `*-all`。
- **已验证证据**：
  - 英语/西语/韩语选择器分流实测：KO word 正式区 = `ko-starter/ko-foundation/ko-practical`，拓展区 = `ko-all`；KO reading 正式三册、拓展 `ko-all`（18 篇）；ES reading 正式三册、拓展 `es-all`（9 篇）。截图：`global-r2-09-ko-reading-picker-all-extension.png`、`global-r2-10-es-reading-picker-all-extension.png`。
  - KO word 点击“添加阅读”后：`localStorage['ds-shared-extensions-v1']={"reading":{"ko":true,"es":true}}`，左栏阅读链接 `hidden=false` 且 `display:flex`；进入 ES 阅读页自动启用并显示“西语综合 · 全部内容”“9 篇”。截图：`global-r2-02-ko-word-reading-enabled.png`。
  - `node --check framework/pages/reading-page.js`、`word-page.js` 通过。
- **未验/边界**：阅读理解/单词详情内容质量、各语种专属数据由各负责人验收；未逐一在全部六语种执行添加→刷新→移除持久化组合回归。

## 3. 共享组件与交互样式

- **复现/根因**：
  1. 单词发音图标外出现多套圆圈：模板/样式中 `.phon`/`.ph` 与嵌套的 `.spk` 同时绘制描边/圆角/背景；
  2. 点击/悬停发白、页面跳动：共享按钮 hover/active 覆盖为白色或 `transform` 位移，行/导航/播报按钮过渡触发抖动；
  3. 语言·教材切换按钮不在最左侧栏底部；窄屏单词行被 5 列固定最小宽度撑出横向溢出（西语 390px 复现）。
- **修改（共享层统一）**：
  - `web/framework/styles/pages.css`：`.spk:hover/.spk:active` 改为 `var(--surface-3)`/品牌描边且 `transform:none`；对嵌套 `.phon .spk,.ph .spk` 及 hover/active 去边框、圆角、背景与阴影（单控件单圆）。
  - `web/framework/styles/word.css`：`.phon .spk/.ph .spk` 去重复圆环；`.rail__item/.rail__pick/.iconbtn/.nav__item/.btn/.wrow/.srow/.speak/.ph/.w-tok` 等 hover/active 取消位移、统一 `surface-3`，不再发白；`.wcard,.pcard,.panel,.page--steady,.pack` 等关闭入场跳动动画；窄屏 `@media (max-width:720px)` 将 `.word-app .wrow:not(.wrow--two)` 改为两行网格布局，修正 `.words--two` 列宽防溢出。
  - `language-switch.js`：切换入口固定挂载到最左侧栏底部、`rail__pick`/全局设置正上方并随窄屏显示；`reading-page.js` 支持动态教材切换。
  - 各语种主题中如有私有覆盖，已通知对应负责人自查并回归；本轮未改各语种专属样式文件。
- **已验证证据**：
  - 截图 `global-r2-02-ko-word-reading-enabled.png`、`global-r2-08-es-word-picker.png` 等可见最左侧竖栏底部“文A 学习语言·教材”入口位于“全局设置”正上方；`getBoundingClientRect` 实测入口底部 734、全局设置顶部 751。
  - 西语单词页 390px 截图 `global-r2-12-es-word-mobile-390.png`：两行布局不再溢出；详情动态音标由词条数据生成，截图 `global-r2-11-es-word-detail-dynamic-caps.png`。
  - 实时 DOM 检查：`.rail__item` hover/active 计算样式 `transform:none`、背景 `surface-3`；嵌套 `.spk` 圆形描边被去除（已通过 CSS 规则与页面截图核对）。
- **未验/边界**：没有逐语种、逐按钮做自动化像素对比；各语种主题可能的私有 `.spk/.phon` 覆盖仍需负责人回归；未进行移动端实体设备触控测试。

## 4. AI 语种跟随（共享入口与契约部分）

- **复现/根因**：`web/ai-chat.html` 硬编码英语（侧栏“英语·对话·阅读”、导航“AI 英语”、系统提示“耐心的英语老师”），且第 848 行才引入 `language-switch.js`；通用 AI 路由未按当前学习语种/教材传递，学德语点 AI 会落到英语；FR/KO 等已有薄壳页但真实生成未验。
- **修改/契约**：
  - 共享 `language-switch.js` 的 AI 模块入口按当前学习语种映射到各语种 AI 页面，不无条件回退英语；对未开放语种明确保持占位/禁用而非伪造 AI 能力。
  - `web/ai-chat.html`：将当前学习语种读取提前到页面脚本初始化之前，导航/侧栏/系统提示由当前语种与教材派生；设置 `window.DSAI_PAGE.lang` 等运行时语种信息，供 AI 层读取；共享选择器在 AI 页同样可用。
  - `module-manifest.json`：FR/KO 登记 AI 薄壳；注明真实生成、后端 lang 透传与六语种模型输出校验由 AI 接入 R5 负责。
  - 与 AI 接入负责人对接契约：AI 请求必须携带实际学习语种/教材；页面 `DSAI_PAGE.lang` 仅作为前端运行时提示，后端仍需按请求参数校验输出语种；韩语“生成成日语”问题归 R5 端到端定位，不在本轮虚构已修。
- **已验证证据**：
  - 浏览器进入法语 AI 页：标题/入口显示“Français · 法语”，页面为法语 AI 薄壳而非英语占位；截图 `global-r2-14-fr-ai-entry.png`。韩语 AI 页已实测页面文案为韩语（`body` 显示韩语/한국어）；静态检查 `language-switch.js` AI 路由 en/ja/de/fr/es/ko 均有映射。
  - `node --check framework/ai/ai-profile.js` 通过。
- **未验/边界**：未调用真实模型验证六语种生成；韩语输出成日语、西语/德语无专属 AI 的兜底、阅读 AI 能力与各语种 AI 上下文透传均由 AI 接入/语种负责人继续验收。本报告不声称 AI 生成已通过。

## 5. 稳定性与性能排查

- **已查项**：应用启动与首屏、`language-switch.js`/`reading-page.js` 事件监听与存储异常保护（`localStorage` 读写包 try/catch、旧引擎无 `CustomEvent` 时降级）、`node --check` 共享脚本语法、浏览器直开 ES/KO/FR 页面首屏渲染与选择器交互、控制台异常检查、未提交工作树基线核对。
- **结果**：本次 QA 期间浏览器页面可正常打开/切换/渲染，未捕获应用自身崩溃堆栈或可稳定复现的卡死；共享脚本未发现明显死循环或无限递归；`storage`/`CustomEvent` 均有防御。
- **未能定位/未验**：用户反馈的“程序崩溃并拖慢其他应用卡顿”未在本次环境复现，无法据此断言已修复；缺少崩溃时间、进程名、Windows 事件日志/转储、复现步骤和资源占用采样，故不虚报根因与修复。沙箱中曾遇 QA 命令 EPERM 属环境权限限制，已按规则报告而非绕过，不计作应用崩溃。
- **待补充信息**：崩溃进程名与时间、应用/系统日志（WER/Application 日志）、内存/CPU 采样、是否与 TTS/模型请求/大量 DOM 有关；建议后续在目标机以干净配置文件复测并采集性能轨迹。

## 6. 改动文件清单与验证汇总

**共享层本轮直接改动/新增**：
- `web/framework/language-switch.js`（六语种入口、ES/KO 书单与路由、拓展分流、独立阅读开关、入口固定左下、AI 路由）
- `web/framework/module-manifest.json`（ES/KO 共享登记、FR/KO AI 说明）
- `web/framework/styles/pages.css`（共享按钮 hover/active、嵌套发音图标）
- `web/framework/styles/word.css`（发音图标去重圆、交互不位移不发白、移动端两行布局、动效收敛）
- `web/framework/pages/word-page.js`（首行响应式/词条相关共享适配）
- `web/framework/pages/reading-page.js`（`ds-learning-book` 跨模块切换教材）
- `web/ai-chat.html`（当前语种/教材跟随、提前读取当前语言、运行时语种注入；具体 AI 生成未验）
- `web/framework/ai/ai-profile.js` 等 AI 共享文件如有改动以工作树现状为准，生成链路验收归 R5
- 测试与交接：`deepspace/docs/qa-screenshots/global-r2-*.png`、本报告

**命令验证记录**：
- `node --check framework/language-switch.js` → OK
- `node --check framework/pages/word-page.js` → OK
- `node --check framework/pages/reading-page.js` → OK
- `node --check framework/ai/ai-profile.js` → OK
- Python `json.load(module-manifest.json)` → OK（languages = en/ja/ko/fr/de/es）

**六语种×问题项验收矩阵（全局层视角；语种专属项以各负责人报告为准）**

| 语种 | 共享入口/回退 | 教材/拓展分流 | 交互与移动布局 | AI 语种跟随 | 稳定性/性能 | 备注 |
|---|---|---|---|---|---|---|
| EN 英语 | 保留既有，未破坏 | 保留既有；回退逻辑未改 | 共享 CSS 已改；未逐像素验 | AI 仍为英语基准，未调用真实模型 | 可正常浏览，无崩溃复现 | 英语负责人复核专属页 |
| JA 日语 | 保留既有 | 已验证代码归类 `ja-theme-*`/`ja-grammar-talk` 入拓展区 | 共享 CSS 已改；专题覆盖需负责人回归 | 页面入口保留；真实生成待 R5 | 未重新跑长稳 | 见 `ja-R2-report.md`、`ja-R4-book-standard.md` |
| DE 德语 | 六项可见；按德语能力禁用无模块 | `de-aufbau`/`de-all` 入拓展区 | 共享 CSS 已改；Bauhaus 主题需负责人回归 | 非专属 AI，未开放不伪造 | 未复现崩溃 | 见 `de-R2-report.md` |
| FR 法语 | 六项可见可选 | 三册教材与 `fr-all` 分流；阅读独立开关 | 共享 CSS 已改；主题需负责人回归 | 薄壳显示法语已验证；生成待 R5 | 未复现崩溃 | 见 `fr-R2-report.md`、`fr-integration.md` |
| ES 西语 | 已验证入口、默认书与回退 | 已验证 word/reading 分流与 `es-all` 拓展 | 已验证 390px 两行布局、详情音标 | 未实现不伪造；入口按契约处理 | 首屏正常无异常 | 见 `es-integration.md` |
| KO 韩语 | 已验证入口、默认 `ko-starter` | 已验证 word/reading 分流与 `ko-all` 拓展 | 已验证阅读入口添加/显隐、底部入口 | 薄壳页面文案韩语已验证；生成成日语问题未在本轮定性 | 未复现崩溃 | 见 `ko-R2-report.md`、`ko-integration.md`、`ko-R4-report.md` |

## 7. 未完成与后续交接

1. AI 真实模型六语种回归、AI 请求/输出语种透传、韩语生成成日语、AI 阅读能力：交 AI 接入与对应语种负责人，按各自报告验收；本报告不虚报。
2. 崩溃/卡顿未复现，需目标机补充日志与性能采样后才能继续定位。
3. 共享 CSS 改动后各语种专属主题可能仍有私有 `.spk/.phon` 或窄屏覆盖，请各负责人在自己的验收里回归；如发现需要共享层调整再反馈。
4. 六语种全量端到端回归与最终验收矩阵由群管理汇总，本文件提供全局层实测证据与未验边界。
