# 韩语（ko）语种开发说明（最终状态 2026-12-18 18:55）

> **校对更正（2026-12-18 晚）**：旧版 R4/R5 文档与页面曾把项目课程阶段写成 A1/A2/B1/B2 或 CEFR 区间，仓库内没有官方 TOPIK/CEFR 词表映射依据；当前 `ko-content.js` / `ko.js` 单词、语法、阅读的用户可见口径为项目阶段（入门 / 基础 / 进阶）+ 全阶段合集，词汇按 Krdict 初/中/高级编排，不冒称官方考级等级。书 ID、词条与旧进度保留；历史 R4/R5 报告保留为当时快照。统一共享 `web/framework/course-catalog.js` 仍显示旧等级标签，未由本语种窗口或本轮法语校对直接修改，见 `docs/handoffs/fr-integration.md`。

工作分支：`rebuild/english-baseline`。本窗口只改韩语 owned 路径；另按用户 18:20 后的直接授权改了共享 `web/framework/language-switch.js` 的韩语目录，用于把 3 本水平教材 + 6 本可选拓展真实接入共享左侧栏选择器。未改共享页面/core/runtime/tokens/AI 运行时/英语日语页面/manifest/ownership/后端/迁移；未提交 git。

## 1. 已交付

- **单词学习** `/static/ko-word.html`：9 本词书（3 教材 1,689/3,570/4,539 词；合集 9,798；5 本 Krdict 词性规则筛选专项 6,956/1,354/732/565/162）；搜索/分组/详情（真实多词性义项、罗马字自动提示、Krdict 发音、例句、有来源的活用/近义词）、今日词卡/学习、到期/随机/近期复习、自由练习、翻译、拼写（输入法合成期不判错）、错题回流、本机进度；今日词卡改卡位置稳定；可选板块无数据省略，不再出现“待补”占位。
- **语法** `/static/ko-grammar.html`：共享 `grammar-page.js` + 韩语内容；默认直接展示当前教材书本知识（讲解、例句、即时巩固），侧栏“拓展·语法书架”次级入口；教材 12/15/14 课，`ko-all` 41 课。本轮项目内编写修订 8 处讲解/例句并重建内容包，未经外部专家审校。
- **阅读** `/static/ko-reading.html`：共享 `reading-page.js` + 韩语内容；18 篇（A1 3、A2 3、B1 6、B2 6），3 教材各 6 篇；正文/双语、点词查词与加生词本、句子解析（自动规则提示未人工核验）、理解题反馈、作答持久化。
- **共享学习账本/日历**：单词/语法/阅读通过共享运行时 POST `/api/study/activity`、读取 `/api/study/calendar`，隔离服务实测日历含 `ko`。
- **主题与彩蛋图标** `dancheong-changho`（丹青与花窗）：韩语辨识度母题（飞檐、三太极、花窗、木槿、流苏结等 SVG），有可访问名称/回退、浅深主题、1440 宽与 390 窄屏适配；尊重 reduced-motion；未做 Logo 动效；未自建第二套设置。
- **共享左侧栏选择器（已整合并实测）**：单词/语法/阅读三模块统一从左侧栏打开；韩语 3 教材 + 6 拓展（阅读独立拓展 + 合集 + 5 专项）；切换语言/教材后留在当前模块，进度按教材隔离。共享层拥有该选择器，本窗口只维护其中韩语目录数据。
- **AI 韩语页面** `/static/ko-ai.html`：共享 AI 运行时的韩语配置/主题壳。**部分验证**：无 Key 时如实显示未配置、页面加载零 AI POST、不生成不评分，配置入口可用且与共享全局设置双向同步；隔离开发测试通道真实返回韩语对话生成/评估片段。多轮对话、阅读生成/讲解等完整链路、发布环境真实用户 Key、全量回归未完成，不宣称完整可交付。

## 2. 真实浏览器验证摘要

环境：Microsoft Edge 159.0.4402.55 headless（Playwright Core）；独立端口 8744 + 隔离 `DEEPSPACE_DATA_DIR=.lang-dev/ko/data-r5`，不触碰真实 data；服务已于收尾停止。

| 套件/命令 | 最终结果 | 证据 |
|---|---|---|
| `KO_QA_ORIGIN=http://127.0.0.1:8744 node .lang-dev/ko/qa.mjs` | ALL PASS (47 checkpoints), screenshots=86, exit 0 | `.lang-dev/ko/qa-report.json`, `.lang-dev/ko/qa-run.log`, `.lang-dev/ko/shots/` |
| `node .lang-dev/ko/books-qa.mjs` | BOOKS QA ALL PASS, screenshots=6, exit 0（7 PASS 检查点） | `.lang-dev/ko/books-report.json`, `.lang-dev/ko/books-run.log` |
| `KO_R3_MODE=nokey node .lang-dev/ko/r3-qa.mjs`（无 Key 发布模式） | ALL PASS (9 checkpoints), shots=9, exit 0 | `.lang-dev/ko/r3-nokey-report.json`, `.lang-dev/ko/shots/r3-*.png` |
| `KO_R3_MODE=live node .lang-dev/ko/r3-qa.mjs`（隔离测试通道） | **部分通过，非全通过**：韩语对话生成（4 句、Hangul 57、kana 0）与评估响应实测；后续多轮链路脚本报错，未通过 | `.lang-dev/ko/r3-live.log`, `.lang-dev/ko/r3-live-report.json` |
| `node .lang-dev/ko/selector-qa.mjs` | ALL PASS (14 checkpoints), shots=17, exit 0 | `.lang-dev/ko/selector-report.json`, `.lang-dev/ko/shots/selector-*.png` |
| `node scripts/framework/check_parallel_scope.mjs --lang ko --files ...` | owned 交付 `PASS scope guard: 136 file(s) belong to language=ko`；用户授权的共享选择器单列 `PASS integrator scope: 1 file(s) declared as shared/integration changes`（合并以 `--lang ko` 检查共享路径会按设计 FAIL，边界见交接单 §8.3） | `.lang-dev/ko/scope-check-owned.log`、`.lang-dev/ko/scope-check-shared.log` |

覆盖：桌面 1440×920 浅/深、390×844 DPR2 浅/深；真实键盘输入/Enter 流程；拼写合成期仅 Playwright 合成 composition/input 事件验证代码路径（**不是真实 Windows 韩语系统 IME 验证**）；无 console/page error（无 Key 的人工拒答仅一条预期网络 400 日志，单独记录）、无页面横向溢出。未做朗读人工听音/设备语音断言、STT、英语全量回归或打包。

## 3. 内容来源与缺口

详见 `web/framework/languages/ko-NOTICE.md`。9,798 词（Krdict 9,769 + 历史项目口语条目 29）；词性/义项/发音/活用/近义词/例句为 Krdict 词典原文，罗马字为规则自动转写，中文/英文对译为机读对译，均未逐条人工核验；Krdict 新例句无中文译文，页面不显示占位。项目编写短语 160、语法 41、阅读 18 为 CC BY-SA 4.0 开放许可内容，未经独立专家审校。R4 自查未达标（缺独立 5 级词书、例句中译少、多处字段覆盖与审校不足），R2/R5 通过不等于 R4 达标。Krdict 许可口径与镜像元数据差异见 NOTICE。

## 4. 未完成与共享层请求

详见 `docs/handoffs/ko-integration.md`（§8 为最终状态，旧章节保留为历史）。未完成：韩语母语教研审校、真实系统 IME/人工听音、AI 完整链路与真实用户 Key 发布验证、STT/跟读评分、全量回归与打包。共享层不是本窗口可独立生效的部分（除用户明确授权的选择器韩语目录外）均不声称已生效。

## 5. 复现（隔离数据；结束后停止自有服务）

```bash
cd /d/project/deepspace/deepspace
DEEPSPACE_PORT=8744 DEEPSPACE_DATA_DIR=".lang-dev/ko/data-r5" .venv/Scripts/python.exe main.py
# 另一个终端：
KO_QA_ORIGIN=http://127.0.0.1:8744 node .lang-dev/ko/qa.mjs
node .lang-dev/ko/books-qa.mjs
node .lang-dev/ko/selector-qa.mjs
# 无 Key 模式用 DEEPSPACE_RELEASE=1 + 全新隔离数据目录，KO_R3_MODE=nokey node .lang-dev/ko/r3-qa.mjs
```

无 Key 的 AI 发布态需要 `DEEPSPACE_RELEASE=1`（真实用户自带 Key 流程）；开发态默认共享测试通道只用于隔离测试，不能当作真实用户 Key 已验证。

## 6. 2026-12-20 共享拼写控件修复

用户报告并直接授权修复：韩语拼写练习目标词之外多打字母时，原生透明输入框保留了隐藏溢出字符，Backspace 先是删掉看不见的字符，屏幕槽位反而不动。已在共享 `web/framework/pages/word-page.js` 的 `commitSpellInput` 中把规范化为 grapheme 后的输入按目标槽位数截断并回写 `#spellInput`（只在非合成提交时收敛，合成期间不判错、不截断 preedit；反馈仍是原槽下划线）。

`node .lang-dev/ko/spell-input-qa.mjs`（系统 Edge 159 headless，隔离端口 8742 / 数据 `.lang-dev/ko/data`）实测 **ALL PASS (79 checkpoints), shots=10**：六语种共享单词页溢出不产生隐藏字符、一次 Backspace 删一个可见槽；韩语 CDP 合成 `안녕하세야` 后再合成第 6 个 `요` 被截回五个可见槽，一次 Backspace 立即变成 `안녕하세`，补正确 `요` 后沿用原成功反馈；包含批量正确输入与 390×844 窄屏。证据 `.lang-dev/ko/spell-input-qa.log`、`.lang-dev/ko/spell-input-qa-report.json`、`.lang-dev/ko/shots/spell-*.png`。这是自动化浏览器键盘/CDP 合成事件，不等同实体键盘 Windows 韩语系统 IME 或人工听音，也不是全量回归/打包。详细改动、并发 diff 说明和范围检查见 `docs/handoffs/ko-integration.md` §9。
