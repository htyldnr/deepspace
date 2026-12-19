# 韩语（ko）R2 整改与共享层联调报告

日期：2026-12-18　分支：`rebuild/english-baseline`　范围：仅韩语 owned 文件；共享层由「全局共享层整改」窗口落地。

## 1. 本轮真实缺口与改动

1. **共享语言/教材切换入口未接入**：此前韩语三页只有静态侧栏。共享层落地 `web/framework/language-switch.js` 与 `styles/language-switch.css` 后，本语种在自有 `web/ko-word.html`、`web/ko-grammar.html`、`web/ko-reading.html` 引入二者，删除旧“待共享层接入”开发提示。没有复制共享选择器、存储或语言分支。
2. **选中导航文字加载时发暗**：Playwright 实测 active 导航的 `color` 曾为 `rgb(72,101,127)`（来自共享 `.nav__item` 的 color transition 起始帧），背景却已是青绿渐变；截图 `mobile/desktop light` 都可见。已在 `web/framework/theme/ko-dancheong.css` 对韩语主题的 active 导航/最左栏选中项加 `transition:none!important`，首帧即为浅色 `rgb(255,250,240)`。
3. **点击页面缩放弹回 / 选中项 hover 变白**：韩语主题对 `.page` 禁动画/变换，并对单词行、侧栏、按钮、共享选择器等取消 hover/active 位移；active 导航与最左栏选中模块在 hover/focus 时保持品牌饱和面板。点击展开词条详情时记录 page/sidebar 几何与 `getAnimations()`，两帧内无 transform、无动画、无尺寸位移。
4. **发音多圈**：韩语主题把 `.ph .spk`、`button.speak`、`button.spk` 的边框/背景/阴影收为单个轻图标；保留可访问名称（`button.speak` 实测 26×26、`aria-label=播放发音`，装饰性 `span.spk` 14×14）。未改共享音频运行时，也未做人工听音。
5. **无来源活用/例句译文不再显示占位（R4 部分整改，17:04 更新）**：`web/framework/languages/ko.js` 对 Krdict 未给活用字段的 106 个谓词省略整个活用板块（不写成“无活用”或“已核验”，也不显示“待补”）；名词保留客观短说明；Krdict 未提供的例句中译不再可见地写“未收录（待补）”，只显示有来源的谚文原句并在来源说明中注明未提供译文；未提供的音调/近义/短语同样省略。无来源内容不伪造。R4 完整内容升级仍未完成，见第 4 节与 `R4-audit.md`。
6. **390 窄屏词表布局**：先前桌面 `.wrow` 网格规则优先级高于移动覆盖，导致行内音频/释义重叠、点击行被发音控件截获。韩语主题已把桌面列模板限定到宽屏，390 下每行显示序号、词条、罗马字、单发音图标、词性/义项与学习状态，无横向溢出。该修复仅在 `theme/ko-dancheong.css`，未复制共享单词页。

本轮主要改动文件：

```text
web/framework/languages/ko.js
web/framework/languages/ko-content.js
web/framework/languages/ko-NOTICE.md
web/framework/theme/ko-dancheong.css
web/ko-word.html
web/ko-grammar.html
web/ko-reading.html
docs/languages/ko/README.md
docs/handoffs/ko-integration.md
docs/languages/ko/R2-report.md
.lang-dev/ko/**（QA 脚本、报告、隔离数据、R2 资料解包与截图）
```

## 2. 已验证通过（真实浏览器）

- 环境：`Microsoft Edge 159.0.4402.55`（Playwright-core，实际 launch/headless），隔离服务 `http://127.0.0.1:8741`，端口与 `DEEPSPACE_DATA_DIR=.lang-dev/ko/data` 均为韩语专用；桌面 1440×920、窄屏 390×844（DPR2）。未触碰真实 `data/`、其他语种截图目录或进程。
- 最终命令：`node .lang-dev/ko/qa.mjs` → 退出码 `0`，`ALL PASS (47 checkpoints), screenshots=50`。报告 `.lang-dev/ko/qa-report.json`（`ok:true`、`results.length=47`、`screenshots.length=50`、56 次共享活动 POST 全部 HTTP 200）。
- **单词主流程（1–29）**：adapter 启动、主题浅↔深与无障碍名称同步、词表搜索、词条 `사과` / `예쁘다` 真实多词性/例句来源、今日开包与键盘 Enter、5 词词卡学习→巩固、翻译练习、拼写错误下划线→Backspace 清除、compositionstart/end 合成期间不判错及合成结束自动判定、拼写 5/5、今日完成、刷新持久化、到期复习、随机复习、近期复习、自由练习 20 题与错题记录；共享 `POST /api/study/activity` 入账与共享日历 smoke。桌面浅/深和 390 浅/深 console/page error 均为 0，文档无横向溢出。
- **语法/阅读理解（25–28、35–36）**：韩语 adapter 驱动共享语法页与阅读页：课程展示→即时巩固答错→错题重练答对至 100%→刷新进度/共享活动保持；阅读文章→点词查卡并加入生词本→理解题答对→刷新持久化与活动入账。桌面和 390 的浅/深截图均检查。
- **R2 共享选择器（40–46）**：
  - 选择器位于最左 `rail` 底部（窄屏在底部导航最左），顶栏没有语言/教材切换按钮；入口可访问名称 `切换学习语言或教材`，显示 `한국어 · 韩语` 与当前教材 `韩语入门 · 谚文与日常起步`。
  - 语言页签列出 `en,ja,de,fr,es,ko`；教材区准确为 3 本 `ko-starter / ko-foundation / ko-practical`（`kind=book`），`ko-all` 只在拓展区且 `kind=extension`；切换页签到日语只更新草稿、不导航，切回韩语教材仍正确。
  - 阅读是可选拓展：新会话 `rail a[data-dss-extension="reading"]` `hidden=true / display:none`；选择器内“添加”后立即显示、`ds-shared-extensions-v1.reading.ko=true`、确认并刷新仍显示；移除后立即隐藏且刷新仍隐藏，不删除教材数据。
  - `Ko` 三页已由共享 `syncRailExtensions` 接管；`ko-reading` 进入时由共享层自动 opt-in，这是共享层行为，本窗口未改。
  - 桌面确认 `ko-foundation`：页面仍在 `/static/ko-word.html?book=ko-foundation`、同文档 marker 保留、导航条目仍 1 次，显示 3570 词/首词 `물`、已学 0；返回 `ko-starter` 后已学恢复 1、刷新仍为已学 1 且当前教材/入口一致，证明教材进度隔离且不丢进度。
- **R2 外观与交互（37–39）**：
  - 首帧 active 导航：`color=rgb(255, 250, 240)`、`backgroundImage=linear-gradient(135deg, rgb(31,113,109), rgb(46,146,140))`、`transitionDuration=0s`；悬停后颜色/渐变不变。最左栏 active 项 hover 前后 `color/backgroundImage/backgroundColor/borderColor` 完全一致。
  - 点开单词详情的即时帧和 140ms 后帧：`.page` transform `none`、animationName `none`、动画数 0；page 几何 `[left=360, top=80, width=1048]` 与侧栏 active 项 `[left=125, top=116.1875, width=190, height=36.796875]` 均与点击前一致。
  - 发音控件：详情 2 个单圈发音元素（装饰图标 `span.spk` 14×14 与 `button.speak` 26×26），二者 `border=0px`、背景透明、无背景图；`.speak` 有 `aria-label=播放发音`。共享蓝色按钮 `.spk`（语法/反馈控件）规则也已在韩语主题中设为无边框透明。
- **390 共享选择器（46）**：选择器入口 100×44 位于底部 rail 内（left 7/right 107/top 794/bottom 838），不越出 390；弹窗 `.dss-picker__box` 宽 355，left 10/right 365/top 10/bottom 834 在视口内；内部 `.dss-picker__body` 为 `overflow-y:auto`（clientH 498 / scrollH 647），实测滚动 `scrollTop=149` 后“阅读·独立拓展”按钮与 `ko-all` 卡片完整落在 body 内（底 734 ≤ footer top 742），元素命中为自身/子节点、未被 footer 遮挡。浅/深主题均截图，控制台 0 error。
- **R4 去占位正向/缺省对照（47）**：搜索并打开 `가져가다` 词条详情，`.wcard` 可见文本无“待补”；加载的 `ko.js` 运行时无“待补”；缺活用时 `.wf` 条目 0、3 条 Krdict 例句仍显示，各句译文节点只含零宽标记不显示占位；来源说明写明词典未提供例句中译、未提供活用不推定。搜索 `예쁘다` 对照仍显示至少 1 条来源为 Krdict 的活用（`예쁜`）。证据 `desktop-light-r4-omitted-optional-fields.png`。这只是 R4 的省略占位修补，不代表完整内容达标。
- **控制台**：desktop word、mobile word、R2 desktop、R2 mobile 四个错误收集器均断言空数组；所有主题/尺寸断言无横向溢出。

主要证据截图（全部 `.lang-dev/ko/shots/`，共 50 张真实浏览器 PNG）：

- 修复前后视觉复核：`desktop-light-wordlist.png`（首帧 active 白字青绿底）、`desktop-light-active-nav-hover.png`（hover 仍饱和）、`desktop-light-detail-annyeong.png`、`desktop-light-detail-apple.png`、`desktop-dark-detail-pretty.png`。
- 共享选择器：`desktop-light-shared-picker.png`、`desktop-dark-shared-picker.png`、`desktop-light-shared-picker-extension-on.png`、`desktop-light-wordlist-reading-enabled.png`、`mobile-light-shared-picker.png`、`mobile-light-shared-picker-extensions.png`、`mobile-dark-shared-picker.png`。
- 教材与窄屏：`desktop-light-foundation-inpage.png`、`desktop-light-wordlist-after-reload.png`、`mobile-light-wordlist.png`、`mobile-dark-wordlist.png`、`mobile-light-sidebar.png`、`mobile-light-today-pack.png`、`mobile-light-today-study.png`、`mobile-dark-today-study.png`、`mobile-light-detail-pretty.png`、`mobile-light-grammar.png`、`mobile-dark-grammar.png`、`mobile-light-reading.png`、`mobile-dark-reading.png`。
- 学习流程：`desktop-light-today-pack/study/today-study/last-card/complete`、`desktop-light-practice-translate/translate-result/spell-composing/spell-wrong/spell-result/review/random/recent/free-result`、`desktop-light-grammar(-practice-wrong/-practice-correct)`、`desktop-light-reading-lookup/comprehension`、`desktop-light-shared-calendar.png` 等。
- R4 对照：`desktop-light-r4-omitted-optional-fields.png`。

## 3. 仅实现未验证 / 自动化边界

- 拼写合成路径是用 Playwright 派发 composition 事件验证逻辑，**不是**真实 Windows 韩语系统 IME 人工输入；未做真机触屏手势、屏幕阅读器、人工听音/设备语音矩阵/STT。
- 朗读走共享朗读路径且拼音标识按 adapter 配置，本轮未断言实际有声音频质量，不能写“人工听音通过”。
- 真实浏览器证据只覆盖韩语独立入口及共享选择器联调；共享层全量六语种回归、英语回归、最终打包由主窗口在用户确认后执行，本轮不声称。
- R2 仅做图片/录屏复核与自动化断言，不代替真人逐项观看所有视频帧或内容审校。

## 4. 内容 / 许可缺口（沿用并按实际数据核对）

- 词表/词典字段来自 Krdict（한국어기초사전，국립국어원）再分发；许可元数据差异（镜像卡 CC BY-SA 3.0 vs 正文 Krdict 政策/本汇编 CC BY-SA 4.0）保留在 `web/framework/languages/ko-NOTICE.md` 待维护者/法务复核，本窗口不裁决。
- Krdict 字段：9,798 词（Krdict 9,769 + 历史原创 29）；词性/释义/活用/近义/例句是词典机读原文，**未逐条人工核验**。其中 600 词多词性、1,980 词有活用、2,248 词有近义、9,768 有英文对译参考；英文只是词典对译且标来源，不是人工核验释义。
- 全部 9,798 条罗马字为规则自动转写，只作读音提示，未逐条人工核验；汉语释义为词典机读对译，未逐条人工核验。
- 106 个谓词 Krdict 活用缺失：自 17:04 更新后整个活用板块省略，不推定、不伪造；名词无活用客观说明。Krdict 新增例句 0 条中译（历史 72 词有 `example_zh`），页面只展示谚文原句、来源说明注明词典未提供译文，不展示占位、不冒充翻译。160 条项目短语、41 语法点、18 篇阅读由项目原创并标 CC BY-SA 4.0、待独立审校；不适用/无来源的音调、短语、近义等板块省略，不堆占位。例句译文缺失规模与 R4 差口详见 `R4-audit.md`。
- 韩语 AI 生成/评分/讲解/阅读仍未由本轮接通，不伪造可用；STT 未实现。

## 5. 尚未完成项与共享层请求

- 韩语三页已实际改用共享选择器并通过；本轮**没有直接修改任何共享文件**。仍需主窗口在共享层处理/同步：`web/framework/module-manifest.json` 的 ko 状态与证据、共享日历从韩语活动恢复/跳转入口、共享 AI 运行时对韩语的提示词注册与模型配置入口/未配置状态，以及全量回归打包。详见 `docs/handoffs/ko-integration.md` 第 3 节（其中语言选择器条目已标为共享层落地、本窗口已联调）。
- 用户 16:38 新要求“各语种书籍要和英日一样准确详细”尚待日语开发同步具体清单；本报告不声称书目内容已达到英语/日语精细度。
- 交付后已停止本窗口 QA 服务（端口 8741），不影响其他窗口。
