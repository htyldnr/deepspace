# 法语语种模块 · 内容来源与许可说明（R4 更新：2026-12-18）

本模块的基础课程内容从只读提交 `8b93061`（DeepSpace v0.2.5）的 `app/modules/learning/data_fr_books.json` 迁移，旧 main 只作内容来源，不复制旧页面或共享运行时。基础词表/短语/语法/阅读构建输入为该文件的展开结果，由 `scripts/framework/build_fr_content.mjs` 生成 `fr-content.js`，摘要见 `docs/languages/fr/content-build.json`。**2026-12-18 晚间校对**按用户最后确认的展示口径，把学习者可见的课程名统一为纯语种＋级别简称：`法语 A1`、`法语 A2`、`法语 B1`、`法语 A1–B1`；它们沿用项目原有阶段划分，只是导航简称，不代表 DELF/DALF、官方考试认证或逐条对照官方考纲。只改课程名、阶段展示与说明，不改词条数、排序、学习进度键或释义/例句内容。当前 payload sha256 `483a300ee6426b1e3aeffb6281f7f66eb0aa5b3888e6ff9f10a90e0ae1da92de`（1,461,675 字节；9 组 1872 词、65 短语、30 语法、9 阅读、4 册），最近改写脚本 `.lang-dev/fr/qa/apply-course-labels.mjs`；相同口径已写入构建器。此前记录于 `.lang-dev/fr/qa/fix-fr-grades.mjs` 的中间阶段名已被本轮最终展示口径取代。

R4 新增富词条覆盖层 `web/framework/languages/fr-r4-content.js`，由法语自有脚本 `scripts/framework/fr/build_r4_content.py` 从 `scripts/framework/fr/data/` 中可追溯的自动抽取结果生成；结构/来源验证器 `scripts/framework/fr/validate_r4_content.py` 通过 33,338 项不变量检查（日志 `r4-validation.txt`，构建统计 `r4-build-stats.json`）。抽取脚本、原始下载日志与命中数据保存在 `.lang-dev/fr/r4/`。

**重要边界：以下全部为按规则自动抽取/匹配/构建，未逐条人工核验、未经过独立法律审查，没有任何词条或字段被标为「已验证」。**

## 一、R4 词条覆盖统计（`verify-r4-run.log` 与构建统计一致）

| 字段 | 覆盖 | 来源与说明 |
| --- | --- | --- |
| 词条总数 | 1872 / 1872 | 原课程全部词条，无新增/删除；与 FreeDict 抽取目标 940 词（实际中文覆盖 938 条）和 Kaikki 匹配 1871 条合并 |
| 中文有据释义 | FreeDict 938 词；旧映射兜底 934 词 | `FreeDict中义` / `词性·FreeDict`（FreeDict fra-zho）；无对应条目的 934 词只保留旧流水线中文并明示「旧映射机译…未核验」，不冒充 FreeDict，不用 Kaikki 英语顶替 |
| 多词性英文释义 | 1871 词 | Kaikki（英文维基词典）分词性义项，标签 `名词·Kaikki`、`动词·Kaikki` 等；英语只是词典英文释义，不冒充中文 |
| 音标（IPA） | 1869 词 | Kaikki `sounds`/IPA；3 词无来源时显示「词典未收音标」，不补造、不用旧版 `m/f` 性别标记冒充读音 |
| 词形变化 | 1696 词（动词 347 / 名词 1093 / 形容词 256） | Kaikki 词形表原始列出的变位/复数/阴阳性；只展示有来源字段，未收录或不适用时省略空壳，不用规则伪造完整变位；来源行注明自动抽取、未逐条人工核验 |
| 近义词 | 502 词 | Kaikki `synonyms` 同义关系，标签「Kaikki 同义关系（英文维基词典，未人工核验）」；无来源整块省略 |
| 反义词 | 抽取并随数据保留 149 词 | Kaikki `antonyms` 写入 `ant` 字段；**共享 `word-page.js` 当前没有读取 `extra.ant` 的渲染分支**，因此法语详情页暂未展示反义词板块（不伪造成近义词，也不写待补占位）。已作为共享泛化请求写入交接单 3.5 |
| 例句 | Tatoeba 自动配对 1613 词；旧课程兜底 259 词 | Tatoeba 只用法语-中文真实翻译链接，保留 fr/zh 句子 ID；未做机器翻译。语言匹配敏感词规避后回退旧课程例句。旧课程例句未补造中文；无来源时不显示空壳 |
| 按词条短语 | 0 词 | 本轮未接入有来源的短语字段，不渲染空板块 |
| 已人工核验 / 已验证 | 0 词 / 0 字段 | 全部保持 unreviewed；页面明示「全部词典/例句字段均未逐条人工核验」 |

R4 前后保留的基础课程量：词表 1872 条（原入门/基础/进阶编排各 600 核心 + 72 旧主题词）、短语 65 条、语法 30 条、阅读 9 篇；适配器提供 3 本按项目课程编排的主教材与 1 本综合合集（共 4 本），按 `fr-starter / fr-foundation / fr-practical / fr-all` 分组。**名称口径演进（2026-12-18 晚）**：此前 `fr-conversation`、`fr-delf-a1/a2/b1` 是按分组猜名、没有 DELF 官方考纲或真题依据的自造补习册，已从 `web/framework/languages/fr.js` 与运行时书单移除。随后按用户最终指示，不再在界面使用“字母与日常起步 / 生活表达 / 实用沟通 / 全部内容”等营销副标题，而是统一显示 `法语 A1 / A2 / B1 / A1–B1`。这些级别简称仅描述项目已有阶段，不等于官方 CEFR/ACTFL 评定，也不表示已逐条对照 DELF/DALF 考纲；内部 `level/aiLevel` 仅作既有学习难度键。已学词与进度键不改，历史数据仍可读取。旧版 26 条 `roman` 实为 `m / f / m pl / f pl` 语法性别标记，不是音标/罗马音；不当作读音。

**共享入口现状（与法语 owned 适配器分开）**：统一课程壳里的 `web/framework/course-catalog.js` 属于共享文件，不属法语 owned 范围。此前它显示旧“营销副标题＋考级阶段”，是用户实际看到仍没变化的直接原因。用户 m04842/m04843 明确要求直接完善当前可见入口后，本窗口仅按该指示把其中 fr/de/es/ko 的课程名、阶段标记与描述更新为纯语种＋级别简称，未改 en/ja，亦未改共享选择器业务逻辑；同时升级相关页面缓存引用到 `v=20261218-r20`。真实 Edge 浏览器证据、修改清单与仍需主窗口确认的共享层改动见 `docs/handoffs/fr-integration.md`。共享层改动虽然已在隔离 QA 服务真实生效，仍不等同于主窗口 review、全仓回归或发布验证。

## 二、逐来源、许可与核验状态

| 来源 | 用于字段 | 许可/署名 | 核验状态 |
| --- | --- | --- | --- |
| FreeDict+WikDict `fra-zho`（2024.10.10，dict-freedict-fra-zho） | R4 中文分词性义项/中文短义（938 词） | CC BY-SA 3.0；见 `https://freedict.org/downloads/` 与 `.lang-dev/fr/r4/sources/` 下载日志 | 自动抽取合并，未逐条人工核验 |
| Kaikki.org 法语词条（英文维基词典提取） | R4 IPA、词性、英文多词性释义、词形表、近/反义关系（1871 词） | CC BY-SA 4.0；`https://kaikki.org/dictionary/French/`；来源 sha256 见下载日志 | 自动抽取；同义/反义关系本身未人工核验 |
| Tatoeba `fra_sentences` / `cmn_sentences` / `links` | R4 法语例句与真实中文译文（1613 词，保留句子 ID） | CC BY 2.0 FR；`https://tatoeba.org/en/downloads` | 仅真实翻译链接，自动匹配未审校；未做机器翻译 |
| DeepSpace v0.2.5 法语课程资料 | 基础词表/短语/语法/阅读；R4 中无 FreeDict 时的旧中文兜底（934 条）、旧课程例句兜底 | 项目课程 CC BY 4.0 | 项目整理，未经独立人工审校 |
| 旧流水线派生词库（仅历史基础词表/兜底字段） | 旧 `zh` 兜底、旧英文提示、例句/译文与 `example_id` | 沿用前期披露：FreeDict `fra-eng` GPL-2.0-or-later、hermitdave/FrequencyWords（OpenSubtitles 频率）MIT、Honey 条件署名、ECDICT MIT；旧主题 72 词无逐字段出处按项目原创 CC BY 4.0 处理 | 旧自动流水线/机器转译，未逐条人工核验 |

许可合规提示：CC BY-SA（FreeDict/Kaikki）署名与相同方式共享义务、Tatoeba CC BY 2.0 FR 署名、旧 GPL 衍生映射边界、旧 Honey/ECDICT/FrequencyWords 署名要求均需主窗口/合规审核最终确认。本项目仅保留来源、许可文本与抽取记录，不声称已通过法律审查。

## 三、明确缺口与展示边界

- **未审校、无 verified**：R4 全部来源为自动抽取/匹配，非人工核验；页面与数据不出现「已验证」字段；AI 未接入真实可用生成/评分（见交接单 3.4）。
- **查询受限**：`pas cher` 无 Kaikki 词条/FreeDict 中文（仅旧映射、词性/音标未收）；`légumes` 为屈折形式，仅取其映射词条的 Kaikki 释义与 Tatoeba 例句，无 IPA/词形/同义（整块不显示）。
- **词形只来自 Kaikki 所列内容**：未用规则补全未列时态或变位；无可追溯词形时不显示空壳，不把「未收录」堆成占位。
- **无来源字段**：按词条短语（withPhrases=0）、真人录音、重音/语调、词源、完整语用标注均未覆盖；全文 TTS 是浏览器 `speechSynthesis`，不等同人工听音或已审校录音。
- **旧课程例句**：259 条兜底中部分没有中文译文，界面不编造、不拿英语顶替；未自动翻译。
- **共享阅读层仍可能显示共享占位**：本窗口不改共享阅读页，法语侧只以自有数据与主题渲染；共享阅读缺陷见 `docs/handoffs/fr-integration.md` 3.3。
- **法律与人工验收**：来源/许可/核验状态逐字段保留，但最终合规与人工音标/释义听读审校未完成。

## 四、验证边界

- 本语种入口/适配器/主题/内容/R4 构建与验证脚本/测试为法语自有范围；共享入口弹窗历史改动 `web/framework/language-switch.js` 是用户明确要求且已由全局层接管，本窗口 R4/R3 未改，须主窗口确认保留。
- 真实浏览器证据仅为 Windows + 本机 Microsoft Edge headless（1440×1000、390×844，浅/深色，新 profile 隔离数据）。拼写 IME 仅通过 CDP 合成事件模拟，未用真实系统输入法语/中文输入法实测；未人工听音，未做 AI 真实调用，未做全量仓库回归或打包。
- R3 `fr-ai.html` 薄壳仅实现未完成真实浏览器验收；R4 内容/浏览器回归结果以 `docs/handoffs/fr-integration.md`、`.lang-dev/fr/qa/*-run.log` 与截图为准。
