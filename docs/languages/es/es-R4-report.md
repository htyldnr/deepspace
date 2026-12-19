# Español（es）R4 书籍标准核对报告

> **历史审计快照（保留原文数据）**：本文按当时 R4 的 CEFR/五级独立词书门槛评审，结论“未达标”是对该标准的记录，不代表当前产品仍有 A1..C1 宣称。2026-12-18 晚校对后，用户可见书目改为项目课程阶段（入门/基础/进阶）+ 按词频选取的拓展一/二；
> `web/framework/languages/es-content.js` / `es.js` 的当前名称、等级和缺口说明以 `README.md`、`es-NOTICE.md` 为准。

- 语言：西班牙语（es）｜负责人：西班牙语语种窗口｜核对日期：2026-12-18（Asia/Shanghai）
- 标准：`docs/handoffs/ja-R4-book-standard.md` v1.0
- 机器可复核报告：`docs/languages/es/es-R4-verify.json`（由 `scripts/framework/es/verify_r4.py` 只读解码线上 `web/framework/languages/es-content.js` 生成）
- 内容清单：`docs/languages/es/content-manifest.json`、`docs/languages/es/content-report.json`、`web/framework/languages/es-NOTICE.md`

## 1. 结论

**R4 未达标（FAIL）。**

- 已验证通过：6,000 词包结构完整、3 本主教材互斥且两两交集为 0；全部 6,000 词有非空词性、核心中文释义、至少 1 条真实目标语例句；新增 4,128 词具备 Kaikki 来源的 IPA、词形变化、近义词等真实数据；30 课语法、9 篇阅读均为旧课程开放许可内容且字段结构检查通过；本语种单词/语法/阅读/AI 未配置薄壳在真实浏览器回归无 console/page error。
- 未通过：规模门槛、5 本独立分级词书、词形变化/近义/双语例句/短语覆盖率地板、语法与阅读册数与篇幅、短语绑定，以及必须的独立人工审校签字与分层人工抽样。
- 本报告不把自动推导、候选抽样或自动结构检查表述为“已验证人工审校”或“可以直接打包”。

## 2. 环境与状态

| 项 | 值 |
|---|---|
| 工作目录 | `D:\project\deepspace\deepspace` |
| Git HEAD / 分支 | `dc06bf1` / `rebuild/english-baseline`（旧 main v0.2.5 `8b93061` 仅只读参考） |
| 线上包 | `web/framework/languages/es-content.js`，SHA-256 `4ab45b3f38bd1f72e19ec886061a8e6dfc4f325fbf1c16a5e378bdd281c18c5f` |
| 包体积 | base64 文本 1,629,558 字节；gzip 解码 1,222,003 字节；原始 JSON 11,215,182 字节 |
| 生成 | `scripts/framework/es/build_content.py`；manifest `generatedAt=2026-12-18T10:27:55Z`；输入哈希见 `content-manifest.json` features |
| 校验命令 | `./.venv/Scripts/python.exe scripts/framework/es/verify_r4.py` → 退出码 0，输出 `R4 FAIL（未达标）`，结果写入 `docs/languages/es/es-R4-verify.json` |
| 结构核对（bundle 内） | 词条 6,000 唯一；词汇组 14；书籍对象 6；语法 30 课 / 30 题；阅读 9 篇 / 9 题；课程短语 68；全局 `validationAllPassed=true` |

## 3. 书籍清单与主教材/独立分级词书映射表

| 书籍 id | 标题 | 标准映射 | bundle 角色 | 词数 | 词汇组 | 课程短语 | 语法课 | 阅读 | 词量门槛核对 |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `es-starter` | 西语入门 · 字母与日常起步 | A1 核心（标准地板 453） | 主教材（primary） | 650 | 6 | 44 | 18 | 4 | 650 ≥ 453 通过；课内短语 44 < 49 未过 |
| `es-foundation` | 西语基础 · 生活表达 | A2 核心（506） | 主教材（primary） | 750 | 6 | 12 | 6 | 2 | 750 ≥ 506 通过；课内短语 12 < 55 未过 |
| `es-practical` | 西语进阶 · 实用沟通 | B1 实用（4183） | 主教材（primary） | 1,400 | 3 | 12 | 6 | 3 | 1,400 < 4,183 未过 |
| `es-advanced` | 西语进阶 · 拓展阅读（B2） | B2 独立分级词书（N2 地板 1,153） | 纯词书 `vocabOnly` | 1,300 | 12 | 0 | 0 | 0 | 1,300 ≥ 1,153 通过词量；但缺短语/语法/阅读结构 |
| `es-master` | 西语高阶 · 学术与专业（C1） | C1 独立分级词书（N1 地板 1,751） | 纯词书 `vocabOnly` | 1,900 | 12 | 0 | 0 | 0 | 1,900 ≥ 1,751 通过词量；但缺短语/语法/阅读结构 |
| `es-all` | 西语综合 · 全部内容 | 课程合集扩展（不计 KPI） | extension（bundle 对象无显式 `type`） | 6,000 | 14 | 68 | 30 | 9 | 不计入门槛 |

- 标准 A1/A2/B1/B2/C1 五本独立分级词书：当前只具备 B2（`es-advanced`）、C1（`es-master`）两个纯词书；A1/A2/B1 没有独立分级词书，仅有 3 本主教材。**独立分级词书仅 2/5，判定 FAIL。**
- 三主教材词汇集合两两交集均为 0；并集 2,800 词（< 5,142 未过）。`es-all` 为三册并集并扩展全部 6,000 词。
- bundle 的书籍对象当前无显式 `type: "primary" | "vocabOnly" | "extension"` 字段（仅新两本带 `vocabOnly: true`），无法机器区分主教材/独立分级词书/合集，需补字段。
- 共享 `web/framework/language-switch.js` 中写死的 `ES_BOOK_META` 仍为旧值（starter 显示“624 词”等）且只列 3 本主教材 + es-all，未列出 `es-advanced` / `es-master`；该共享文件不可由语种窗口修改，已写入 `es-integration.md` 请求主窗口集成。

## 4. 逐册覆盖与硬门槛核对表

说明：读音覆盖率对西语按“有 IPA 或按正字法规则推导音节/重音”口径计算，因此结构覆盖为 100%，但新增词仅 4,066/6,000 有 Kaikki IPA 来源（旧 1,872 词及新词中 62 词仍为规则推导，界面明确标“规则推导，未逐条人工核验”）；IPA 不冒充人工核验或音频录音。覆盖分子分母为可屈折词类（forms）、可积累同义词类（syn）等按 verify 输出口径。

| 门槛项（标准地板） | starter | foundation | practical | advanced(B2) | master(C1) |
|---|---:|---:|---:|---:|---:|
| 唯一词数（地板 453/506/4183/1153/1751） | 650 ✅ | 750 ✅ | 1,400 ❌ | 1,300 ✅ | 1,900 ✅ |
| 词性非空（≥99.9%） | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ |
| 核心中文非空（100%） | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ |
| 读音（≥99%，含规则推导） | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ |
| 其中 IPA 来源词数 / 覆盖（参考项） | 26 / 4.0% | 126 / 16.8% | 766 / 54.7% | 1,288 / 99.1% | 1,860 / 97.9% |
| 例句覆盖（100%） | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ | 100% ✅ |
| 双语例句覆盖（地板 93.2/84.6/48.3/33.2/33.8%） | 90.8% ❌ | 68.5% ❌ | 47.4% ❌ | 30.1% ❌ | 16.5% ❌ |
| 词形变化覆盖（≥99% 可屈折词） | 0.7% ❌（4/548） | 10.4% ❌（66/633） | 54.1% ❌（700/1294） | 98.1% ❌（1224/1248） | 96.9% ❌（1770/1827） |
| 近义词覆盖（地板 56.1/50.0/39.3/33.8/35.9%） | 1.5% ❌ | 7.5% ❌ | 26.3% ❌ | 42.9% ✅ | 41.4% ✅ |
| 逐词短语覆盖（地板 60.7/47.4/20.0/11.5/10.9%） | 0% ❌ | 0% ❌ | 0% ❌ | 0% ❌ | 0% ❌ |
| 课程短语数量（主教材 ≥49/55/53） | 44 ❌ | 12 ❌ | 12 ❌ | 0（无课程） | 0（无课程） |
| 音调（≥地板） | 不适用（西语非声调语言，pitch=null，不显示）；标准未给 N/A 豁免条款，此项无法按字面达标，列为争议字段 | 同左 | 同左 | 同左 | 同左 |
| 主教材/分级词书结构（语法课/篇数） | 18 课 / 4 篇 | 6 课 / 2 篇 | 6 课 / 3 篇 | 0 课/0 篇 ❌ | 0 课/0 篇 ❌ |

补充：
- 旧 1,872 词（三主教材）原对象保留，无 Kaikki 词形/近义词/逐词短语数据；新增 4,128 词（A1 26 / A2 126 / B1 776 / B2 1,300 / C1 1,900）才带 Kaikki 词形 3,764 词、近义词 1,778 词、IPA 4,066 词。
- 新增词多词性行 1,996 词有 ≥2 行，合计 6,369 行；每行带 `en` 英文对译（CC BY-SA 3.0）与自动映射 `zh`，界面与来源区标“自动推导，未逐条人工核验”。
- 音调：西语没有声调，`pitch` 字段为 `null`，卡片不渲染音调板块；这是客观不适用说明，但 R4 标准未提供不适用豁免，若主窗口认可 N/A 需在标准中补充，否则该项记未达标。

## 5. 候选规模门禁表

| 门禁项 | 要求 | 实测 | 结果 |
|---|---|---:|---|
| 三主教材词数 | 各自 ≥453 / 506 / 4183 | 650 / 750 / 1,400 | ❌ practical 差 2,783 |
| 三主教材互斥并集 | 两两交集为 0 且并集 ≥5,142 | 交集均 0；并集 2,800 | ❌ |
| 五本独立分级词书 | A1/A2/B1/B2/C1 共 5 本，分别 ≥429/482/1255/1153/1751 | 仅 2 本纯词书（B2 1,300、C1 1,900）可映射；A1/A2/B1 缺独立词书 | ❌ |
| 独立分级词书结构 | 每本含词汇组、课程短语、语法、阅读 | 新两本 vocabOnly，无短语/语法/阅读；主教材才承载其他模块 | ❌ |
| 语法册数与每册课数 | 每主教材 ≥12 课，总计 ≥36，每课 ≥2 双语例 + 1 题 4 选项 | starter 18 / foundation 6 / practical 6，总计 30，30 题结构通过 | ❌ 册数与总数不足 |
| 语法课程短语 | 每主教材 ≥49 / 55 / 53 | 44 / 12 / 12 | ❌ |
| 阅读册数与每册篇数 | 每主教材 ≥6 篇，总计 ≥18 | starter 4 / foundation 2 / practical 3，总计 9 | ❌ |
| 阅读单篇结构与双语 | 每篇 ≥6 句、每句双语、≥1 题 4 选项 | 9 篇结构检查仅 2 篇通过（其余 7 篇仅 5 句），均有双语与理解题 | ❌ |
| 来源/许可/溯源 | 每条记录和字段级来源、许可、核验状态 | 新 4,128 词有结构化 provenance/字段来源；旧 1,872 词为旧快照（仅有说明性 provenance 文本、无逐词/逐字段 license 与 reviewStatus）；全书书级均有 license | ❌ 旧词与逐字段结构化仍有缺口 |
| 原创与人工审校 | 原创数据 + 主教材独立人工审校签字 + §5.2 分层人工抽样（核心字段 0 错误） | 无独立人工审校签字；未完成分层人工抽样（verify 仅按 seed 20261218 生成每册 30 词确定性抽样清单 `deterministicSampleListing`，不是审阅结果）；已知错位示例：`hambriento`（adj, B2）核心中文显示“真正的；恰好的”，而其英文对译为 “very hungry, famished”，另一行“饥饿的；荒年的”——ECDICT 自动映射错位，核心字段存在已知错误 | ❌ |

## 6. 来源、许可与内容/许可缺口

| 数据 | 来源与链接 | 许可 | 字段/核验状态 |
|---|---|---|---|
| 新增 4,128 词词性、英文对译义项、IPA、词形、同义词、少量例句 | Kaikki.org Spanish dictionary（Wiktionary 提取），`https://kaikki.org/dictionary/Spanish/`；Wiktionary `https://es.wiktionary.org/` | **CC BY-SA 3.0**（衍生数据按相同方式共享） | 自动按词频/词元筛选；多词性取前 2 高频实词性；IPA 取首个标准读音；形式自动筛选拼接；同义词取前 4；均未逐条人工核验 |
| 中文释义（新增词） | Kaikki 英文对译 → ECDICT 英汉映射，`https://github.com/skywind3000/ECDICT` | Kaikki CC BY-SA 3.0 + ECDICT MIT（映射参考） | **按规则推导，未逐条人工核验**；已知错位（hambriento）；ECDICT 无对应时核心中文为“暂未收录”；多词性英汉行明确标自动翻译参考 |
| 例句与中文译文 | Tatoeba，`https://tatoeba.org`（spa_sentences_detailed / cmn_sentences_detailed / spa-cmn_links 本地缓存） | **CC BY 2.0 FR** | 9,125 句（双语 3,187 / 单语或暂无中文 5,938）；逐句核对本地缓存原文、句号、贡献者；未人工审校；繁体译文保留原字形；无中文译文时不伪造；每句许可证/贡献者随句保留 |
| 旧 1,872 词、旧课程编排、68 条课程短语、30 课语法、9 篇阅读 | 项目 v0.2.5 开放许可课程快照（`.lang-dev/es/source_es_bundle_v025.json` 等） | **CC BY 4.0** | 原对象保留；未独立人工审校；不冒称新原创/新审校 |
| FreeDict spa-eng | 本地参考 | GPL-2.0-or-later | 仅候选参考，不随包分发原文 |

缺口：
1. **内容准确性**：新增词中文核心释义由英汉映射自动推导，存在错位；无人工审校签字与分层抽样结论。
2. **覆盖率**：词形（总体 67.8%，即使 B2/C1 也 <99%）、近义词（总体 29.6%）、双语例句（总体 41.2%）、逐词短语（0%）均未达 R4；旧 1,872 词缺 IPA/词形/近义/逐词短语。
3. **许可标注**：Kaikki/Wiktionary 为 CC BY-SA 3.0，包整体按 CC BY-SA 3.0 相同方式共享；旧课程 CC BY 4.0 与 Tatoeba CC BY 2.0 FR 分别保留署名与许可；es-NOTICE.md 已逐项列明。旧词没有逐字段 `license` 与 `reviewStatus` 结构化字段，需在生成器中补齐而不改变内容许可。
4. **未覆盖字段**：反义词、逐词短语、音频文件、音调（西语不适用）未覆盖；语音为浏览器 `es-ES` TTS 设备语音，不是人工听音验收。
5. **书籍结构**：独立分级词书只有 vocabOnly 词表，没有绑定课程短语/语法/阅读；bundle 缺显式书籍 `type`。

## 7. 未达标项与下一步（按优先级）

1. **P0 人工审校与准确性**：对全部核心中文释义做人工/词典专家审校或至少建立可靠的词→中文义项映射表，先修复已知错位（如 `hambriento`）；补独立人工审校签字与 §5.2 分层抽样记录。
2. **P0 扩张主教材与分级词书**：将 `es-practical` 扩到 ≥4,183 词、维持三主教材互斥并集 ≥5,142；建立 A1/A2/B1/B2/C1 五本独立分级词书（对应地板 429/482/1255/1153/1751），补 bundle 显式 `type` 与书籍级元数据；同步更新本语种选书器与共享选择器。
3. **P1 覆盖率补齐**：补全可屈折词形（目标 ≥99%）、近义词（按册地板）、双语例句（按册地板；为 5,938 句单语匹配已核验中文译文或改用双语例句）、逐词短语（母语者审校的短语表，按册地板，同时把三主教材课程短语补到 ≥49/55/53）。
4. **P1 课程扩容**：每主教材语法 ≥12 课（当前 18/6/6，共 30，目标 ≥36）、阅读 ≥6 篇（当前 4/2/3，共 9，目标 ≥18）并把 7 篇 5 句阅读扩写到 ≥6 句；全部新内容保留来源/许可/核验状态。
5. **P1 结构化溯源**：为旧 1,872 词补逐字段 `license`、`source`、`provenance`、`reviewStatus` 字段，统一 `pitch` 不适用口径或请标准补充豁免条款。
6. **P2 主窗口集成**：按 `docs/handoffs/es-integration.md` 接入共享入口/路由与共享选择器最新元数据；集成后再做全量回归与打包确认。

## 8. 真实浏览器 QA、回归与截图

环境：本机 Microsoft Edge（Chromium 内核）headless 经 CDP 驱动；隔离 QA 服务 `DEEPSPACE_PORT=8771 DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4 DEEPSPACE_SERVE_WEB=1`；另起 8772（`DEEPSPACE_DATA_DIR=.lang-dev/es/data-r4-unconf`）验证 AI 未配置状态。桌面 1440×1000、窄屏 390×844、浅色与深色。

| 套件 | 命令 | 通过情况 | console/page error |
|---|---|---|---:|
| 单词学习核心流程 | `node .lang-dev/es/qa/flow.mjs` | **32/32 passed** | 0 |
| UI/主题/选择器/响应式 | `node .lang-dev/es/qa/ui.mjs` | **33/33 passed** | 0 |
| 语法与阅读 | `node .lang-dev/es/qa/grammar-reading.mjs` | **26/26 passed** | 0 |
| R4 富内容详情 + AI 未配置薄壳 | `node .lang-dev/es/qa/r4.mjs` | **23/23 passed** | 0 |
| 冒烟 | `node .lang-dev/es/qa/smoke.mjs` | 5/5 passed（较早一轮） | 0 |

- 日志：`.lang-dev/es/flow-r4.log`、`.lang-dev/es/ui-r4.log`、`.lang-dev/es/grammar-reading-r4.log`、`.lang-dev/es/r4.log`（以及较早 `.lang-dev/es/server*.log`）。
- R4 新增截图（`.lang-dev/es/shots/`）：`r4-01-desktop-light-detail-bueno.png`、`r4-02-desktop-light-detail-hola.png`、`r4-03-desktop-dark-detail-hola.png`、`r4-04-desktop-dark-detail-bueno.png`、`r4-05-narrow390-light-wordlist.png`、`r4-06-narrow390-light-detail-bueno.png`、`r4-07-narrow390-dark-detail-bueno.png`、`r4-08-desktop-light-ai-unconfigured.png`、`r4-09-desktop-light-ai-config-prompt.png`、`r4-10-desktop-light-ai-config-modal.png`、`r4-11-desktop-dark-ai-unconfigured.png`、`r4-12-narrow390-dark-ai-unconfigured.png`、`r4-13-narrow390-dark-ai-config-modal.png`、`r4-14-desktop-light-ai-dev-test-channel.png`。
- 既有截图：单词 `01..16`、选择器/深色/窄屏 `20..29`、第二轮 `r2c-*`（选择器旧元数据 624 词、扩展阅读入口）、`r2e-*`（阅读）、`r2g-*`（语法）。
- 真实浏览器已验证通过：单词 650 词词表、搜索 `bueno`、详情展示 IPA `/ˈbweno/`、真实词形变化（阴性 buena / 复数 buenos, buenas / 比较级 mejor / 最高级 buenísimo, bonísimo）、近义词、逐句来源与“未逐条人工核验”；`hola` 显示客观“该词性无活用”短说明且不显示空的音调/短语板块；深色切换走共享 DSShared；390 窄屏无横向溢出；语法默认展示书本知识 + 即时练习、左侧栏次级“拓展 语法书架”入口、选书不跳书架；阅读书架、双语阅读、点词卡片、句子选择、理解题；AI 页复用共享 `ai-profile.js`/`ai-app.js`/`language-switch.js`，未配置时显示“AI 未接入/未配置模型”与配置入口，未发起生成；配置弹窗 390 可打开且页面无溢出；开发测试通道仅验证连接状态与配置入口显示，未发起模型回复。
- 自动化边界：`compositionstart→compositionend` 使用 CDP 合成事件验证输入槽策略，**不等同真实系统输入法/人工键盘 IME 验收**；语音调用走浏览器 `es-ES` 语音，**未做人工听音**；除 `es-starter`/`es-foundation`/`es-practical` 与 `es-all`（经共享选择器/本语种入口）+ 英语/日语 tab 跳转外，`es-advanced`/`es-master` 未在共享选择器 UI 中出现（见交接单），本语种浏览器回归未覆盖这两本当页选书流程。未做全量回归与打包（按用户要求留待最后确认）。

## 9. 签核、回执与边界

- 独立人工审校签字：**无**（未进行，不作为已通过项）。
- 分层人工抽样（§5.2）：**未完成**；verify 仅输出 seed=20261218 的每册 30 词确定性待审清单，非审校结果。
- 群回执文本（按标准要求；本窗口无群工具，未声称已在群内发送）：
  > @日语开发 @群管理 回执：已读 R4 标准 v1.0；本语种映射为——主教材：`es-starter`（A1 核心，目标 ≥453，650）、`es-foundation`（A2 核心，目标 ≥506，750）、`es-practical`（B1 实用，目标 ≥4,183，1,400，未达）；独立分级词书：`es-advanced`（B2，目标 1,153，1,300，vocabOnly）、`es-master`（C1，目标 1,751，1,900，vocabOnly），缺 A1/A2/B1 三本独立分级词书；`es-all` 为合集扩展不计 KPI。负责人：西班牙语语种窗口；自查日期 2026-12-18；争议字段：`pitch` 音调为西语客观不适用，请确认 N/A 口径；结论：R4 未达标。
- 共享层边界：本语种窗口仅交付本语种 owned 文件与本语种可运行入口；共享入口/导航/AI 注册/选择器元数据/英语共享运行时回归不由本语种直接修改或生效，统一见 `docs/handoffs/es-integration.md`。
