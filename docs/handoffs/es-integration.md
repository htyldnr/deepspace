# 西班牙语（es）接入交接单

> 更新：2026-12-18（R2/R3 薄壳已交付；R4 已按 `ja-R4-book-standard.md` v1.0 自查，结论 **R4 未达标**，详见 [`es-R4-report.md`](../languages/es/es-R4-report.md) 与 [`es-R4-verify.json`](../languages/es/es-R4-verify.json)）

## 1. 基本信息

- 语种代码 / 显示名：`es` / `Español`（西班牙语）
- 负责窗口：西班牙语语种窗口；只写 owned 路径，未改任何共享文件。
- 已接入的共享能力：
  - 单词/语法/阅读共享页面 `word-page.js` / `grammar-page.js` / `reading-page.js`，其学习流程状态机、反馈控件、存储、音频、开包动效保持共享；
  - 共享 `language-switch.js` + `language-switch.css`（六语种选择器；3 本主教材 `es-starter/es-foundation/es-practical`、`es-all` 作为 word 拓展；阅读为可选拓展开关 `ds-shared-extensions-v1` / 事件 `ds-shared-extensions-change`）；
  - 共享 `DSShared` 全局设置（主题、开包动画三档、音量/设备/语音）；主题按钮与全局设置双向同步并更新无障碍名称；
  - 共享学习账本 `runtime.reportActivity` → `POST /api/study/activity`（并通过共享 `/api/study/calendar|day` 可读）；
  - AI 薄壳 `web/es-ai.html` 复用共享 `ai-profile.js` / `ai-app.js` / `ai-app.css` / `language-switch.js`（`window.DSAI_PAGE={lang:"es"}` 仅传语种参数）；无本地 AI 逻辑、无语言分支、未配置模型时不生成/评分并显示配置入口；AI 输出标“仅作练习参考、未经人工核验”。
- 未交付：听力页面（共享听力模块/接口尚未定义）、真实录音音频文件（仅浏览器 `es-ES` 语音点读）、AI 真实模型生成/评分（未配置 Key 的 QA 环境不发起请求，无可用 Key）、全量回归与打包（留待用户最后确认，由主窗口执行）。

## 2. 本语种 owned 改动文件

```text
web/framework/languages/es.js                 # LanguageAdapter：主题图标 SVG、文案、西语解析/输入/点读/分词、阅读词条映射、R4 富字段（IPA/词形/近义/来源）
web/framework/languages/es-content.js         # 生成产物（gzip+base64，6,000 词/6 书/30 语法/9 阅读/68 课程短语）
web/framework/languages/es-NOTICE.md          # 生成产物：逐字段来源/许可/核验状态
web/framework/theme/es-flamenco-fan.css       # 主题包 CSS（含 390 窄屏词表两行重排与顶栏收敛作用域补丁）
web/framework/ai/ai-es.css                    # 西语 AI 薄壳样式（仅语种外观，无第二套偏好开关）
web/es-word.html                              # 西语单词入口（共享 word-page.js + 共享 language-switch）
web/es-grammar.html                           # 西语语法入口（共享 grammar-page.js + 共享 language-switch）
web/es-reading.html                           # 西语阅读入口（共享 reading-page.js + 共享 language-switch）
web/es-ai.html                                # 西语 AI 薄壳入口（共享 ai-profile.js/ai-app.js/language-switch.js）
scripts/framework/es/build_content.py         # 内容构建脚本（旧课程快照 + Tatoeba + ECDICT + Kaikki 筛选/派生）
scripts/framework/es/verify_r4.py             # R4 只读核对脚本（输出 es-R4-verify.json）
docs/languages/es/content-manifest.json       # 内容包文件哈希/生成清单
docs/languages/es/content-report.json         # 生成统计/核验清单
docs/languages/es/README.md                   # 语种包说明、来源许可表、入口与 QA
docs/handoffs/es-integration.md               # 本交接单
docs/languages/es/es-R4-report.md            # R4 报告（含未达标项、抽样清单说明、回执文本；受 ownership 约束落在 owned 目录）
docs/languages/es/es-R4-verify.json          # R4 机器核对结果（verify_r4.py 输出）
.lang-dev/es/qa/*                             # CDP 真实浏览器 QA（cdp/smoke/flow/ui/grammar-reading/r4/probe-*）
.lang-dev/es/shots/*                          # 真实截图与遥测（不含他人目录）
.lang-dev/es/*.log                            # 本语种测试/服务日志
.lang-dev/es/source_es_books_v025.json        # 旧 main(8b93061) 只读导出的旧内容数据快照（仅数据）
.lang-dev/es/kaikki/*                         # R4 来源获取脚本/数据缓存（不进共享发布）
.lang-dev/es/data* / edge-profile*            # 隔离 QA 数据/配置（不触碰真实 data/）
.lang-dev/es/feedback-docx/                   # 用户反馈文档只读解析产物
```

已删除的首版临时文件：`web/framework/languages/es-switch.js`、`web/framework/theme/es-switch.css`（已改用共享 `language-switch`）。

范围检查命令（提交前实际运行，结果见最终交付汇报）：

```bash
node scripts/framework/check_parallel_scope.mjs --lang es --files <以上 owned 改动路径>
```

## 3. 共享层缺口与请求（需主窗口集成，语种窗口无法直接生效）

| 共享文件/函数 | 期望行为 | 现状与证据 | 影响范围 |
|---|---|---|---|
| `web/framework/pages/reading-page.js` `tokenizeSentence` / `lookupWord` | 拉丁空格分词语言按词边界切分（去标点、保留重音、大小写归一），支持 adapter `tokens.cleanLookupWord`/`variants`；不把 `Camila` 拆成 `Ca`+`mil`+`a`；功能词/变位词可查到对应词条或词形说明。 | 共享分词器仍按贪心子串切分；西语 adapter 已补充句首大写别名及词形变体映射，但句首/专名与部分变位形式仍可能显示碎片或“未找到对应词条”。证据：`.lang-dev/es/shots/r2e-*`、`.lang-dev/es/qa/grammar-reading.mjs`。 | 所有空格分词语种（es/de/fr 等），需保持 ja 整句分词。 |
| `web/framework/pages/reading-page.js` `wordCardHtml` | 可选字段「词形变化 / 读音 / 释义」无可追溯数据时整块省略，或使用 adapter 的客观短说明；不要固定渲染「未收录（待补）」行。 | 西语无数据词条仍固定出现「词形变化：未收录」「读音：未收录」等行；R4 已为部分词条提供真实数据，但未覆盖词条仍需按规则省略。 | 所有语种，尤其无活用/音调语言。 |
| `web/framework/pages/word-page.js` 详情页副标题/能力标签 | 由 adapter 提供按实际字段生成的摘要（或仅列实际存在来源的字段）；「音标/读音」标签不要硬编码假名/音标。 | 当前硬编码「单词 + 音标 + 读音 + 释义 + 例句 + 短语 + 近义词」；西语无逐词短语时仍出现在副标题（详情可选板块本身已按数据省略）。 | 全部语种。 |
| `web/framework/language-switch.js` `ES_BOOK_META`（R4 元数据） | 由主窗口更新为 R4 后书籍词数/描述/`kind`（主教材/独立分级词书/拓展合集），并重新生成语法/阅读拓展入口。 | **实测 R4 收尾时共享选择器西班牙语仍显示旧元数据**（`es-starter` 标签“624 词”，R4 实际 650；`es-all` 1872 而实际 6000），且只列 `es-starter/es-foundation/es-practical/es-all`，没有新增纯词书 `es-advanced`（B2）/`es-master`（C1）。证据：`.lang-dev/es/shots/r2c-02-desktop-light-picker.png`、`ui-r4.log`。 | es 全部入口的选择器；不影响已渲染词表实际 650 词/切换后 foundation 750 词与进度隔离。 |
| `web/framework/language-switch.js` `ES_GRAMMAR_BOOKS` / `ES_READING_BOOKS`、`TABS` | 语法/阅读选择器补齐六语种 tab，并把 `es-all` 拓展纳入语法/阅读可选清单（与 word 一致）。 | 共享 `ES_GRAMMAR_BOOKS`/`ES_READING_BOOKS` 无 `es-all`，语法/阅读选择器 tab 与 word 不完全一致。 | 全部语种选择器。 |
| `app/modules/study/router.py` / `web/framework/runtime.js` | 用户口径提到 `/api/learning/activity`，实际共享接口为 `POST /api/study/activity` 与 `GET /api/study/calendar|day`；如需改名由共享层提供别名，语种不自建接口。 | 本语种复用共享 `runtime.reportActivity`，已真实写入隔离 data 并能从共享日历读取 es 活动。 | 全部语种与共享日历。 |
| 共享 AI 运行时（R3） | 将西班牙语页面注册到共享 AI 导航/路由/提示词注册表，确保正式共享入口直达 `es-ai.html` 或等价路由。 | 本窗口仅交付薄壳 `web/es-ai.html`（复用共享 `ai-profile.js`/`ai-app.js`/`language-switch.js`）；**共享 AI 首页/导航/路由未由本窗口修改，不能宣称“已从共享主入口生效”**；开发测试通道 QA 只验证了状态显示与配置弹窗。 | 全部语种 AI 入口与共享导航。 |
| 共享听力模块 | 定义共享听力页面/音频资源契约后再接 es 资源。 | 框架尚无共享听力模块/API；本语种未交付听力。 | 全部语种。 |

| 主窗口集成（R4 报告归档路径） | 将本语种 owned 的报告 `docs/languages/es/es-R4-report.md` 与 `docs/languages/es/es-R4-verify.json` 按标准归档/镜像到 `docs/handoffs/es-R4-report.md` 与 `es-R4-verify.json`（如需），并在共享入口注册后回填。 | R4 标准要求 `docs/handoffs/{lang}-R4-report.md`，但 `ownership.json` 的 `languageOwned` 只允许 `docs/handoffs/{code}-integration.md`，`check_parallel_scope.mjs` 会对 `docs/handoffs/es-R4-report.md` 判 FAIL；语种窗口按红线不保留越界路径，报告先落在 `docs/languages/es/`（owned），由主窗口归档。 | 仅报告归档位置，不影响运行。 |

## 4. 真实浏览器验证证据（当前 R4 代码状态）

- 环境：本机 Microsoft Edge headless（CDP 驱动真实浏览器，`1440×1000` 桌面 / `390×844` 窄屏，浅色/深色）；隔离 QA 服务 `DEEPSPACE_PORT=8771 DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4`，另起 8772（`DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4-unconf`）验证 AI 未配置；不触碰真实 `data/`。
- 最终回归（日志在 `.lang-dev/es/`）：
  - `node .lang-dev/es/qa/flow.mjs`：**32/32 passed，consoleErrors=0**（`.lang-dev/es/flow-r4.log`）
  - `node .lang-dev/es/qa/ui.mjs`：**33/33 passed，consoleErrors=0**（`.lang-dev/es/ui-r4.log`）
  - `node .lang-dev/es/qa/grammar-reading.mjs`：**26/26 passed，consoleErrors=0**（`.lang-dev/es/grammar-reading-r4.log`）
  - `node .lang-dev/es/qa/r4.mjs`：**23/23 passed，consoleErrors=0**（`.lang-dev/es/r4.log`）
  - 较早一轮 `smoke.mjs`：5/5 passed（`.lang-dev/es/server-r4.log` 等）。
- 覆盖断言：单词 650 词词表/搜索 `bueno`/详情 IPA `/ˈbweno/`+真实词形变化（阴性 buena、复数 buenos/buenas、比较级 mejor、最高级 buenísimo/bonísimo）+近义词+逐句来源与未核验声明；`hola` 客观“该词性无活用”说明且不显示空板块；深色由 DSShared 驱动；390 无横向溢出；今日学习/复习/随机/自由练习/翻译/拼写/错题/持久化/共享活动账本；语法默认书本知识+练习、左侧栏次级“拓展 语法书架”、选书留页；阅读书架/双语阅读/点词卡片/句子解析/理解题；AI 未配置状态、配置入口弹窗（桌面/390/深色无溢出）、共享运行时加载证据、未伪造 AI 输出；英语/日语 tab 导航仍可用；选择教材后留在当前模块且进度隔离。
- 截图目录 `.lang-dev/es/shots/`：`r4-01..14`（R4 富详情/AI 未配置/弹窗/窄屏深色）、`r2c-*`、`r2e-*`、`r2g-*`、`01..16`、`20..29` 系列。
- 自动化边界：CDP 合成 `compositionstart→compositionend` **不等同真实系统输入法/人工键盘 IME 验收**；语音调用浏览器 `es-ES` 语音、**未做人工听音**；未做真实移动设备触控。

## 5. 仅实现未验证 / 内容与许可缺口（如实列明）

- 未验证项：真实 Windows 系统 IME 合成（仅 CDP 合成事件自动化）、人工听音/真实设备语音质量、真实移动设备触控、AI 真实模型生成与评分（无可用模型 Key，不假装成功；测试通道仅显示连接状态）、`es-advanced`/`es-master` 在共享选择器 UI 中的选书流程（共享层未列出，见 §3）、全量回归与打包（留待用户最后确认）。
- 内容/许可缺口（详见 `docs/languages/es/es-R4-report.md` §6 与 `web/framework/languages/es-NOTICE.md`）：
  - 新增 4,128 词来自 Kaikki.org / Wiktionary 西语提取，**CC BY-SA 3.0**（衍生数据按相同方式共享；不是 CC BY-SA 4.0）；IPA/词形/近义词自动筛选，未逐条人工核验；
  - 新增词中文释义由 Kaikki 英文对译经 ECDICT（MIT）英汉映射**按规则推导，未逐条人工核验**，存在已知错位（如 `hambriento`）；
  - 旧 1,872 词为项目 v0.2.5 课程快照（CC BY 4.0），读音为西语正字法规则推导，无 IPA/词形/近义/逐词短语来源，界面按规则省略可选板块；
  - Tatoeba 例句/译文 CC BY 2.0 FR，逐句核对本地缓存原文与贡献者，未逐句人工审校；单语例句不伪造中文译文；
  - 西语非声调语言，无 `pitch` 数据，不显示音调板块；
  - 无独立人工审校签字与分层人工抽样结果；R4 未达标项见 `docs/languages/es/es-R4-report.md`。

## 6. R4 状态

- 已按 R4 标准 v1.0 完成内容升级与只读机器核对：`./.venv/Scripts/python.exe scripts/framework/es/verify_r4.py` → **R4 FAIL（未达标）**。
- 未达标项（不与通过项混淆）：主教材 B1 词量 1,400 < 4,183；三主教材并集 2,800 < 5,142；独立分级词书仅 2 本（B2/C1 纯词书，缺 A1/A2/B1 三本）；词形/近义/双语例句/短语覆盖率地板未达；三主教材课程短语 44/12/12 未达 49/55/53；语法 30 课 < 36 且 foundation/practical 各 6 < 12；阅读 9 篇 < 18、每册 4/2/3 < 6，且 7 篇仅 5 句 < 6；旧 1,872 词缺逐字段结构化许可/核验状态；无人工审校签字与分层抽样。
- `es-all` 不计 KPI；回执文本与签核状态见 `docs/languages/es/es-R4-report.md` §9（本窗口无群工具，未声称已在群内发送）。
