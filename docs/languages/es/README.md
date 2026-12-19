# Español（西班牙语）语种包

> **校对更正（2026-12-18 晚）**：旧版曾把按词频分数选取的扩展组写成 A1/A2/B1/B2/C1 甚至“CEFR 分级词书”，仓库内没有官方考纲/CEFR 词表映射依据，不能这样宣称。当前 `es-content.js` / `es.js` 与统一页面显示的是项目课程阶段（入门 / 基础 / 进阶）+ 按词频选取的拓展词组（拓展一 / 拓展二）；书 ID、词条、造句与旧进度不变，只更正名称/阶段/说明。R4 机器报告与 es-R4-report.md 保留为当时审计快照，其中“A1..C1 分级词书”是历史评审口径，不代表当前产品。统一共享 `web/framework/course-catalog.js` 仍显示旧 A1/A2/B1 标签，未由本语种窗口或本轮法语校对直接修改，见 `docs/handoffs/fr-integration.md`。

> 由西班牙语语种窗口在共享框架上开发。共享入口/共享弹窗元数据、共享 AI 导航注册、听力与全量回归仍待主窗口集成，详见 [`docs/handoffs/es-integration.md`](../handoffs/es-integration.md)。R4 书籍标准核对结论：**未达标**，逐项证据见 [`docs/languages/es/es-R4-report.md`](./es-R4-report.md) 与 `docs/languages/es/es-R4-verify.json`。

## 已交付入口（本语种可独立运行，通过共享页面/运行时渲染）

| 模块 | 入口 | 说明 |
|---|---|---|
| 单词学习 | `web/es-word.html` | 总词表、已学词、词条详情（IPA/词形变化/近义词/来源）、今日词卡开包、今日学习、复习、随机复习、自由练习、翻译、拼写、错题池、浏览器西语点读、学习计划、进度持久化 |
| 语法学习 | `web/es-grammar.html` | 默认展示当前教材书本知识（讲解、例句、即时巩固）；语法书架为左侧栏次级「拓展」入口；选书只切教材编排 |
| 阅读 | `web/es-reading.html` | 阅读书架、双语阅读器、点词查询卡片、句子选择/结构提示、理解题、朗读、生词保存 |
| AI 助手 | `web/es-ai.html` | 薄壳复用共享 `ai-profile.js` / `ai-app.js` / `ai-app.css` / `language-switch.js`；未配置时显示连接状态与配置入口，不生成/评分；AI 输出标“仅作练习参考、未经人工核验” |

语言/教材入口只放在最左侧 rail（共享 `language-switch.js` / `language-switch.css`）；无顶栏切换按钮。选择后留在当前模块，不跳书架；进度按语言/教材隔离（`ds-word-module-es-v1`、`ds-grammar-module-es-v1`、`ds-reading-module-es-v1`）。学习活动由共享 `runtime.reportActivity` 写入共享学习账本 `/api/study/activity`。

## 主题与彩蛋

- 主题：`flamenco-fan`（弗拉门戈 · 折扇与橙花），样式 `web/framework/theme/es-flamenco-fan.css`，图标/母题在 `web/framework/languages/es.js`（内联 SVG，带可访问名称与回退，深浅主题自适应，尊重 `prefers-reduced-motion`）；无 Logo 动效。
- AI 页面样式 `web/framework/ai/ai-es.css`。
- 开包动画三档（完整/轻量/关闭）、主题、音量/设备/语音等均只走共享 `DSShared`；页面按钮与全局设置弹窗双向同步。
- 390 窄屏下本语种主题作用域重排词表为两行卡片并收敛共享顶栏重复菜单按钮（共享层修复项见交接单）。

## 内容、来源与许可（R4 升级后）

完整机器报告：`docs/languages/es/content-report.json`；标准核对：`docs/languages/es/es-R4-verify.json`；逐字段来源/许可：`web/framework/languages/es-NOTICE.md`；生成脚本 `scripts/framework/es/build_content.py`（产出 `web/framework/languages/es-content.js`，gzip+base64 离线包，解码后 11,215,182 字节）。

| 数据 | 条数/字段 | 来源 | 许可 | 核验状态 |
|---|---|---|---|---|
| 总词表 | 6,000 词 / 14 组 / 6 本教材·词书（旧 1,872 词对象原样保留 + 新增 4,128 词：入门扩展 26 / 基础扩展 126 / 进阶扩展 776 / 拓展一 1,300 / 拓展二 1,900；按词频分数选取，不是 CEFR 等级） | 旧课程快照 + Kaikki.org 西语 Wiktionary 提取 | CC BY 4.0 + CC BY-SA 3.0（整体含 CC BY-SA 3.0 衍生内容，按相同方式共享） | 均未经逐条人工审校 |
| 教材/词书 | `es-starter` 650、`es-foundation` 750、`es-practical` 1,400（三主教材互斥，并集 2,800，对应项目入门/基础/进阶）；`es-advanced` 1,300、`es-master` 1,900（“拓展一/拓展二”高频词汇词组，仅单词 vocabOnly，不代表 B2/C1）；`es-all` 6,000 合集 | 课程编排 + 按词频筛选的拓展词组 | CC BY 4.0 / CC BY-SA 3.0 | 未经人工审校；高频词组不对应官方考级等级或考纲词表；R4 历史规模/5 本分级门槛见审计快照 |
| 词性 | 6,000/6,000 非空；旧 1,872 保留课程/ECDICT 推导，新增 4,128 取 Kaikki 最高频实词词性 | 课程快照 / Kaikki | CC BY 4.0 / CC BY-SA 3.0 | 新增自动推导，未逐条人工核验 |
| 中文释义 | 6,000/6,000 核心中文非空；新增 4,128 核心释义由 Kaikki 英文对译经 ECDICT 英汉映射自动推导；多词性行合计 6,369（新增词 1,996 词有 ≥2 行） | Kaikki 英文对译 + ECDICT | CC BY-SA 3.0 / MIT | **按规则推导，未逐条人工核验**；开发中发现自动映射错位（如 `hambriento` 核心义显示错误），准确性未达标 |
| 读音 | 新增词 4,066 个有 Kaikki IPA；旧 1,872 词及无 IPA 新词使用西语正字法规则音节+重音推导（`ˈ` 标重读；不是 IPA）；点读调用浏览器 `es-ES` 语音，无音频文件 | Kaikki / 规则推导 / 浏览器语音 | CC BY-SA 3.0 / 规则推导 | IPA 自动取首个标准读音，未核验；规则推导未逐条人工核验；未人工听音 |
| 词形变化 | 新增词 3,764 个有 Kaikki 形式（按词性自动筛选拼接）；旧 1,872 词无活用数据，界面省略或用「该词性无活用/名词无活用」等短说明 | Kaikki.org / Wiktionary 词形表 | CC BY-SA 3.0 | 自动筛选，未逐条人工核验；可屈折词性覆盖率不足 99% |
| 近义词 | 新增词 1,778 个有 Kaikki 同义词，每词取前 4 个；无数据整块省略 | Kaikki.org / Wiktionary | CC BY-SA 3.0 | 自动选取，未逐条人工核验；覆盖率不足 R4 门槛 |
| 逐词短语 | 0 词绑定；保留旧课程短语 68 条（44/12/12 教材），词卡不展示来源不明的逐词短语 | 课程快照 | CC BY 4.0 | R4 短语覆盖与每册课内短语数量均未达标 |
| 音调 | 不适用（西语非声调语言；词重音由 IPA/规则重音标记承载），`pitch` 为空，不显示板块 | — | — | 客观不适用 |
| 例句 | 6,000/6,000 词至少 1 条目标语例句（总 9,125 句：双语 3,187 / 单语或暂无中文 5,938）；新增 4,128 词：双语 2,019 句、单语 5,234 句，有双语句的新增词 1,303 个；旧 72 核心词例句为 Tatoeba 真句 | Tatoeba `spa_sentences_detailed` / `cmn_sentences_detailed` / `spa-cmn_links` + 旧课程 | CC BY 2.0 FR / CC BY 4.0 | 逐句核对本地缓存原文/句号/贡献者；未逐句人工审校；单语不伪造中文译文；繁体原字形保留 |
| 语法 | 30 课（starter 18 / foundation 6 / practical 6；每课 1 题 4 选项 + 2 例句，结构检查 30/30 通过） | 项目 v0.2.5 课程快照 | CC BY 4.0 | 未独立人工审校；总课数与每册课数未达 R4 ≥36 / 每册 ≥12 |
| 阅读 | 9 篇（starter 4 / foundation 2 / practical 3；全部双语；结构检查 2/9 通过：7 篇仅 5 句 <6 句） | 项目 v0.2.5 开放许可阅读资料 | 项目开放许可 | 理解题自动规则提示，未人工校验；未达 18 篇 / 每册 ≥6 / 每篇 ≥6 句 |
| 未完成/未审校 | 独立人工审校签字、分层人工抽样、5 本独立分级词书、完整短语/音调/反义词/逐词短语、音频文件、系统 IME 实测 | — | — | 不虚构、不标已验证；见 `es-R4-report.md` |

## 本语种开发期 QA（隔离数据，不触碰真实 `data/`；结束时停止本语种服务）

- 服务：`DEEPSPACE_PORT=8771`、`DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4`、`DEEPSPACE_SERVE_WEB=1`；另以干净环境变量启动 8772（`DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4-unconf`）验证 AI 未配置状态。
- 测试脚本：`.lang-dev/es/qa/{flow,ui,grammar-reading,r4,smoke}.mjs`，通过 CDP 驱动本机 Microsoft Edge headless 真实浏览器（Chromium/Edge，1440×1000 桌面与 390×844 窄屏，浅/深主题）；截图与遥测在 `.lang-dev/es/shots/`。
- 最新结果（R4 收尾）：`flow.mjs` 32/32、`ui.mjs` 33/33、`grammar-reading.mjs` 26/26、`r4.mjs` 23/23，全部 `consoleErrors=0`；`smoke.mjs` 5/5（较早一轮）。日志在 `.lang-dev/es/*.log`。
- R4 结构核对：`./.venv/Scripts/python.exe scripts/framework/es/verify_r4.py` → `docs/languages/es/es-R4-verify.json`，**R4 FAIL（未达标）**。
- 自动化合成 IME 事件不等同真实系统输入法验证；语音未做人工听音；AI 仅验证未配置/开发测试通道状态显示与配置入口，未发起模型生成请求。
