# 德语（de）R2 整改与回归报告

日期：2026-12-18　分支：`rebuild/english-baseline`（`dc06bf1`）　负责对话：德语

范围：只改德语 owned 文件（`web/de-word.html`、`web/framework/languages/de*.js`、`web/framework/theme/de-bauhaus.css`、`docs/languages/de/**`、`docs/handoffs/de-R2-report.md`、`.lang-dev/de/**`）。本轮 R2 未改任何共享文件、英语或他语种文件；共享文件当前变动来自「全局共享层整改」对话。

## 1. 文档 10 条反馈逐条核对（德语）

| # | 反馈 | 德语是否适用 / 处理 | 根因 → 修改 → 回归证据 |
|---|---|---|---|
| ① | 六语种入口缺两个 | 入口/选择器属共享层。全局对话已在 `web/framework/language-switch.js` 统一登记 en/ja/de/fr/es/ko；德语侧只提供 adapter 元数据并回归。 | 证据：`r2-shots/r2-06-desktop-light-hover-picker-book.png`、`r2-12-mobile-light-picker.png`（六语种 2×3 排列）；`qa-de-shared-picker.mjs` 17 checks PASS（英语页/日语页 ↔ 德语往返）；`qa-de-r2.mjs` 检查德语默认选中及教材/拓展区。 |
| ②③ | 拓展混入教材列表，需与书籍区分 | 适用。德语原 4 项里 `de-aufbau`（辨析补充 17 词）、`de-all`（48 词去重综合）是项目拼接拓展，不是原书；`de-a1`、`de-alltag` 是两本原创示例教材。 | 根因：`de-content.js` 无 `kind`，adapter 无分区元数据。修改：`de-content.js` 为 4 项写明 `kind/kindLabel/source/desc`（2 教材 + 2 拓展，数据不删、ID 不变）；`de.js` 暴露 `content.catalog`、`content.books[*].isBook/isExtension`、`runtime.books/extensions` 及提示文案。证据：共享选择器实测教材区只有 `de-a1/de-alltag`、拓展区只有 `de-aufbau/de-all`；`r2-06`/`r2-12` 截图；`qa-de-r2.mjs` 教材/拓展分区与默认书断言 PASS。**注意：两本“教材”仍是 24 词项目原创示例，内容规模不足，已在 R4 追踪升级。** |
| ④ | 点击时页面跳动 | 适用（德语页）。 | 复现：`.lang-dev/de/docx-audit/frames/rec2-{0,2,3,4,6,8}.png` 中侧栏条目 hover/点击时整块移动。根因：共享基础样式 hover 使用 `transform/box-shadow` 位移动效，德语主题继承。修改：`theme/de-bauhaus.css` 对德语主题下 `.nav__item/.rail__item/.tab/.wrow/.srow/.dss-pick-lang/.dss-bk/.dss-pick-btn` hover/active 设 `transform:none`，并去掉 hover 阴影弹跳；`.wrow` 点击保持卡片位置。证据：`qa-de-r2.mjs` 实测各控件 hover 前后 `Δxywh=0.00px`、`transform=none`、CLS<0.01；`r2-01/02/03/04/05/06/08` 截图。 |
| ⑤ | 单词发音图标外多套一圈 | 适用，文档 `image5.png` 即德语 `Haus` 行。 | 复现：`.lang-dev/de/docx-audit/image5.png`，IPA 旁 `.spk` 外有 30px 圆框+阴影。根因：德语主题曾给 `.phon .spk/.ph .spk` 加了圆形底、边框、阴影；hover 又加圆角底块。修改：`de-bauhaus.css` 将 `.phon .spk/.ph .spk` 统一为 15px 图标、`background:transparent;border:0;box-shadow:none`，伪元素不画环；`.phon:hover/.ph:hover` 仅变图标颜色且背景保持透明；列表行与详情共用。证据：`qa-de-r2.mjs` 实测列表/详情 `.spk` 无边框/阴影/圆环伪元素、hover 后仍透明且无新增圆；截图 `r2-07`（浅）/`r2-09`（深）桌面、`r2-13/14` 390px。 |
| ⑥ | 点击/悬停发白 | 适用。 | 复现：`.lang-dev/de/docx-audit/frames/rec2-2/3/4.png`，侧栏“今日学习/复习”hover 变整块近白。根因：共享 hover 取 `--surface-2`，德语暖纸色主题下该变量接近白色。修改：`de-bauhaus.css` 在德语主题作用域定义暖色 `--de-hover/--de-hover-strong/--de-press`，覆盖侧栏 nav、左侧 rail、工具栏按钮、词表行、标签页、共享选择器语言 tab/教材/拓展/取消按钮 hover/active，均用暖色或深色半透明 tint，不再整块泛白；激活态渐变保留。证据：`qa-de-r2.mjs` 浅/深主题 computed style 逐控件断言背景非白/非纯透明、为暖色 tint，且 `:active` 不闪白；截图 `r2-01/02/06/08/11`。 |
| ⑦ | 阅读与 AI 阅读重复；阅读应为可选拓展 | 德语当前页面没有阅读入口（未实现阅读），不存在重复的 AI 阅读/阅读栏目；侧栏只保留单词学习。德语阅读由 R4 作为独立拓展内容补齐，是否默认显示/从左侧栏移除由共享层统一按“可选拓展”开关处理；本轮未私自加回阅读。 | 证据：`de-word.html`/adapter 无阅读 rail 项，`qa-de-r2.mjs` 断言侧栏无“阅读”项 PASS；R4 将新增 `de-reading.html`（共享 `reading-page.js`）并请全局登记为可选拓展。AI 阅读未实现（见 ⑧），不伪造。 |
| ⑧ | 学德语点 AI 却跳英语 / 按英语理解 | 德语侧不存在可用 AI 入口：左侧栏 AI 为禁用 `待接入` 占位，无可点链接，因此德语页不会跳到英语页。德语 AI 对话/讲解/评分尚未实现；共享 AI 德语注册、提示词与用户自配 Key 由 R3「AI接入与功能完善」与共享层负责，本语种不复制英语 AI 页面、不伪造成功。 | 证据：`qa-de-visual.mjs`/`qa-de-r2.mjs` 检查德语 rail 的 AI 为禁用占位且页面无 `ai-chat.html`/英语 AI 跳转；全流程无向外跳转。**未验证项：德语 AI 真实生成/评分与跟随德语尚未接入，不得宣称可用。** |
| ⑨ | 崩溃并拖慢其他应用 | 未能在隔离 QA 中复现真实崩溃/卡死；做了德语侧性能风险审计并修复确定项。 | 发现：德语包豪斯背景/卡片装饰动画在标签页隐藏后仍持续运行。修改：`de-shell.js` 监听真实 `visibilitychange`，隐藏时给根元素加 `data-de-idle="1"`、可见时移除；`de-bauhaus.css` 在 idle 状态暂停装饰动画；`prefers-reduced-motion` 已有降级规则。证据：`qa-de-r2.mjs` 用真实页面 + 受控 visibilitychange 模拟隐藏/恢复，断言 idle `1→0`（日志 `visibilityMode=simulated-visibilitychange-headless`）；`qa-de-flow.mjs` 109 checks 0 console/page error，`qa-de-visual.mjs` 51 checks 0 errors。**限制：headless 无法真实切换桌面标签可见性，未做多应用同时运行/内存/长任务实测，真实崩溃根因未定位；不能宣称稳定性问题已全部解决。** |
| ⑩ | 学习语言·教材按钮放最左 | 适用（共享层组件，由全局对话改 `language-switch.js/css`；德语主题只做适配不复制选择器）。 | 证据：桌面 `r2-06` 显示选择器入口在左侧 rail 底部最左栏并弹出共享 picker；390px `r2-11` 侧栏展开、`r2-12` 选择器完整适配 6 语言和德语教材/拓展分区；`qa-de-r2.mjs` 断言入口位于 rail 内、不在顶栏；`qa-de-visual.mjs` 51 checks PASS。 |

## 2. 额外自查发现与修复

| 问题 | 根因 | 修改 | 证据 |
|---|---|---|---|
| 发音按钮无德语可访问名称，重复 `.spk` 子元素暴露给读屏 | 共享页面内联 SVG 输出不带语种化 aria-label | `de-shell.js` 在渲染后为 `[data-act="speak"]` 动态补 `aria-label/title`（列表 `朗读德语词条：<词>`、例/短句 `朗读德语：<词>`），`.spk` 标 `aria-hidden=true` 去重复标题 | `qa-de-r2.mjs` 逐按钮断言可访问名；`r2-07/13` 可见图标无嵌套装饰圈 |
| 顶栏主题按钮只显示通用“切换浅色或深色主题”，与共享全局设置无同步名称 | 页面按钮未镜像 DSShared | `de-shell.js` 只读监听/同步 DSShared 主题值到 `#themeBtn` 的 `aria-label/title/aria-pressed`，不新建偏好、不存第二份设置 | `qa-de-visual.mjs` 浅/深两向同步与无障碍名称 PASS；`qa-de-r2.mjs` 深色切换后断言 |
| 共享选择器在 390px 六语种 tab 可能挤压溢出 | 德语主题旧 tab 固定 min-width/padding | `de-bauhaus.css` 为 `.dss-pick-lang` 设 `min-width:0`、省略号、小屏 6 列按两行 3 列排布；`.dss-picker__box` 等主题适配 | 390px `r2-12` 截图无横向溢出、六个 tab 均在弹窗内；`qa-de-r2.mjs` / `qa-de-visual.mjs` 断言 `scrollWidth<=clientWidth` |
| 教材/拓展分类与来源表述不透明 | 旧 adapter 只给 4 本书无 kind、无逐字段来源透传，文案混称教材 | `de-content.js`/`de.js`/`de-NOTICE.md` 明示 2 本原创示例教材 + 2 项非原书拓展，保留逐字段 `fieldProvenance/license/reviewStatus`，页面侧栏与详情来源区展示“示例数据/未审校”；不删除数据 | `qa-de-r2.mjs` 检查 adapter 4 书分类、48 词许可/未核验状态、38 词有规则推导 forms + 10 词无适用 forms 字段为空；截图 `r2-06/07/13` |
| 词行键盘激活缺口（共享层，非德语可修） | `web/framework/pages/word-page.js` 的 `.wrow[role=button][tabindex=0]`/`.srow` 只绑定 click，无 Enter/Space keydown | 未私改共享页；已报「全局共享层整改」并在 R4/交接单继续跟踪。德语侧不绕过 | 实测聚焦 Haus 行按 Enter 不打开详情；键盘 QA 暂以点击词头进入详情（未放宽视觉/状态断言） |

## 3. 本轮改动文件（均为德语 owned）

- `web/framework/languages/de-content.js`：书籍分区/来源/描述元数据与许可说明；保留 48 词数据。
- `web/framework/languages/de.js`：adapter 暴露 `catalog/books/extensions`、`kind/isBook/isExtension`、来源与提示语，保留逐字段 provenance。
- `web/framework/languages/de-shell.js`：DSShared 主题按钮无障碍镜像、德语发音按钮可访问名、页面隐藏时暂停装饰动画（无第二套偏好、无共享逻辑复制）。
- `web/framework/theme/de-bauhaus.css`：去白/去位移 hover/active 暖色规则覆盖、单圈去装饰发音图标、共享 picker 主题适配、idle 暂停装饰、reduced-motion。
- `web/de-word.html`：加载 `de-shell.js` 的接线（如已有加载保持不变；R4 将扩展）。
- `docs/languages/de/de-NOTICE.md`：分类、来源与未核验状态说明同步。
- `.lang-dev/de/qa-de-r2.mjs`、`r2-qa.log`、`r2-result.json`、`r2-flow-qa.log`、`r2-visual-qa.log`、`r2-shared-picker-qa.log`、`r2-shots/r2-*.png`：复现、断言、日志、截图。
- `docs/handoffs/de-R2-report.md`：本报告。

## 4. 本轮真实回归结果

环境：隔离 QA 服务 `127.0.0.1:8945`，`DEEPSPACE_DATA_DIR=.lang-dev/de/r2-data2`；Microsoft Edge headless（Playwright Core）；桌面 1440×920、窄屏 390×844，浅色/深色。

| 命令 | 结果 |
|---|---|
| `DE_BASE=http://127.0.0.1:8945/static/de-word.html node .lang-dev/de/qa-de-r2.mjs` | **PASS，172 checks，errors=[]**，`r2-result.json` `passed:true`，`finishedAt=2026-12-18T08:36:49.473Z`，`visibilityMode=simulated-visibilitychange-headless` |
| `DE_BASE=http://127.0.0.1:8945/static/de-word.html node .lang-dev/de/qa-de-flow.mjs` | **PASS，109 checks，errors=[]**；翻译/拼写/复习/随机复习/自由练习全流程，共享 `/api/study/activity`、`/api/study/day`、`/api/study/calendar` 均 200（详细请求体见 `r2-flow-qa.log`） |
| `DE_BASE=http://127.0.0.1:8945/static/de-word.html node .lang-dev/de/qa-de-visual.mjs` | **PASS，51 checks，0 errors**；桌面浅/深、全局设置双向同步、390px 抽屉/今日词卡/学习/巩固/拼写、共享 picker、无横向溢出、主题图标可访问名 |
| `DE_ORIGIN=http://127.0.0.1:8945 node .lang-dev/de/qa-de-shared-picker.mjs` | **PASS，17 checks，0 errors**；英语共享页 → Deutsch → 回英语，日语页 → Deutsch；键盘 ArrowRight/Shift+Tab、Escape 焦点返回；共享选择器内德语 4 书 |

证据文件位于 `.lang-dev/de/`：`r2-qa.log`、`r2-result.json`、`r2-shots/r2-01`…`r2-14`、`r2-flow-qa.log`、`r2-visual-qa.log`、`r2-shared-picker-qa.log`。自动化边界：拼写 IME 为 CDP 合成事件路径，不是 Windows 真实德语系统输入法人工实测；TTS 仅验证共享 `/api/word-module/speak` 请求/音频响应，未人工听音；`r2-result.json` 的可见性测试明确为模拟 `visibilitychange`。

## 5. 共享层请求（德语侧不能直接生效，需主窗口/全局对话处理）

1. **`web/framework/pages/word-page.js`**：为 `.wrow[role="button"][tabindex="0"]`、`.srow` 等自定义可聚焦行增加 Enter/Space 激活（忽略 `event.isComposing` 与内部 button/a/input 事件），使键盘可打开详情/选择词条。影响全部语言；证据：Haus 行聚焦 Enter 无反应。德语未私改共享页。
2. **R4 书单与新页面接线（待新德语内容落地后）**：共享 `language-switch.js`、`module-manifest.json`、`web/ds-shared.js` 的德语书单/名称/词量/默认 id/路由需从当前 48 词示例升级为新完整德语书（3 本主教材 + 可选综合拓展）并登记 `de-grammar.html`/`de-reading.html`；在共享侧保持“阅读默认隐藏、用户自选启用”的拓展开关。德语适配器/页面会按要求提供契约字段。
3. **R3 AI**：共享 AI 后端/提示词注册德语（目标语德语、界面中文、用户自配 API Key、无 Key 诚实降级），并把共享 rail AI 入口指向德语 AI 页后再启用；目前德语 AI 真实状态=未实现（占位禁用），非本语种侧伪造成可用。
4. 共享 `language-switch.js` 当前六语种与 `kind:book/extension` 契约已实测可用；后续如全局再改选择器/样式，请通知德语回归本报告 4 项脚本。

## 6. 尚未完成 / 未验证 / 已知不足

- **内容规模不足（R4）**：当前德语两本主教材各 24 词、拓展 17/48 词，均为项目原创示例且未经外部人工审校；无完整语法课程、阅读篇章、短语库；音标/词形/近义辨析为规则或编者整理未逐条核验。R4 已获用户认可，将按日语开发同步的《多语种书籍具体要求》升级为可追溯开放许可的完整德语书（词/短语/语法/阅读）并验证；本 R2 报告不宣称 R4 已完成。
- 真实系统德语 IME（composition）人工输入、人工听音、真实桌面标签切换/多应用压力稳定性未验证；仅自动化/CDP 路径与模拟 visibilitychange。
- 德语 AI 对话/讲解/评分/阅读未接入，不能生成/评分。
- 未做全仓回归、英语共享运行时完整回归、打包或发布；本语种侧与跨语言选择器通过，英语/日语/共享入口集成后的完整回归留待主窗口/用户最终确认。
