# 深空统一 AI 工作台（2026-12-19，整合方案 r53，收尾 r54）

> **当前实现（r53）：** 重型独立页面 `ai-workbench.js/css` 已删除，不要再恢复。
> 现在仍使用原深空 `ai-shell.js` 外壳（唯一深空侧栏、浅/深主题与六语主题），
> 旧 `ai-app.js` 保留并可通过 `?legacy=1` 使用；默认由同目录
> `ai-studio.js` + `ai-studio.css` **在原有 #app/#content 内接管**，不新建 `window`、不新建侧栏、不重启学习外壳：
> - 单一入口「AI 对话 / 阅读 / 对话演练」；对话是自然语言唯一入口，调用真实 `/api/ai/workbench/*` 生成或原位修改。
> - 「阅读」是真实阅读稿书架与普通连续双栏文章：左原文右中文，按段对齐，悬停同步高亮，支持仅外语与现有 `DSVoice` 朗读；点击句子显示模型返回的词汇/解析。生成结果绝不伪造，未接入时提示配置。
> - 「对话」是独立短剧演练：读取生成的静态剧本，调用旧 `/api/ai/conversations` 与真实角色 AI 开口练习，并展示评分反馈。
> - 左栏保留原聊天气泡入口、最近会话和可收起「AI 对你的了解」；facts 走 `/api/ai/workbench/profile` 并进入 `DSAI_PERSONAL_CONTEXT`。
> - `ai-workbench.js/css` 的已退役独立重前端历史仅保留在下文，不代表当前代码。

## 当前 r53 实测范围（隔离数据、用户自配本地 OpenAI 兼容 mock，不代表真实第三方付费 Key 验证）

- 英文及日/德/韩/法/西短文真实生成、不同语种会话/成果隔离；英文/日文情景演绎生成、演练回复与评分展示。
- 英文双栏文章、悬停联动、点击句解析、仅外语、朗读/暂停/恢复/停止；`?legacy=1` 旧助手回归；深色主题；720px 以下侧栏折叠及抽屉开关。
- 正式模式独立实例（`DEEPSPACE_RELEASE=1`、无 Key）：不显示假接入、不发起生成；引导打开原 AI 接入设置并阻止无 Key 发送。未用真实付费外部模型验证。
- 说明：`scripts/framework/test_ai_workbench_backend.py` 等既有回归继续适用；`ai-workbench.js/css` 已删除，检查脚本以现行 r53 守卫为准。

## r54 收尾修复

- 窄屏自动收起 AI 侧栏不再写入 `ds-ai-studio-side-off`，旧残留键启动时清除；桌面尺寸会自动恢复侧栏，避免手机端访问后桌面永久缺少侧栏。
- 收到 `ds-course-change` 时清理待处理成果、失败重试和输入草稿，避免切换语种/课程后把旧状态带入新课程。
- 旧版助手的显式地址 `?legacy=1` 现在由 `app-shell.js` 保留到子页面与地址栏（`ASSET_VERSION=20261219-r54`）；默认入口仍为整合页，不加载已退役的重型独立页面。
- 收尾回归：模块语法检查、`check_refactor_guards.mjs`、`test_six_language_documents.mjs` 通过；德语旧版显式入口实测加载旧对话/阅读导航与轻量画像卡片。测试模型仍为用户自配的本地 OpenAI 兼容 mock。

---
## 历史方案（已退役，勿照此重新部署）

> **2026-12-19 晚更正：** 下文描述的重型整页「AI 工作台」已被用户否决并从前端入口移除。
> 它造成整页界面替换、额外加载与旧缓存入口回归。现在七个 AI/对话入口恢复深空原有共享
> `ai-shell.js` + `ai-app.js` 助手（保留对话/阅读导航、历史对话和「我的长文」书架），
> 只在原侧栏内挂载轻量的可收起「AI 对你的了解」卡片（`ai-insight.js/css`）。
> `/api/ai/workbench/profile` 等后端继续为该卡片提供真实画像；`ai-workbench.js/css` 已删除。
> 不要依据下文重新接入整页工作台。新入口契约见 `docs/frontend-framework-guide.md`。

## 以下为已退役方案的历史记录

## 一句话

六语种与英语旧 `/app/en/chat` 入口共用新的「AI 工作台」：对话是唯一入口，模型由用户自己接入；AI 根据意图调用**阅读工具**或**演绎工具**，全部成果进入按语种隔离的**阅读与演绎书架**，之后无需重新生成即可反复打开。

## 入口与文件

| 层 | 文件 | 职责 |
|---|---|---|
| 统一页面 | `web/framework/ai/ai-workbench.js` | 单页状态、侧栏会话、可收起画像、书架、阅读/演绎专注页、AI 抽屉、用户自配 AI 配置弹窗 |
| 统一样式 | `web/framework/ai/ai-workbench.css` | 暖纸编辑风；支持暗黑主题与窄屏；演绎角色配色走 `.c0…c7` |
| 薄壳 | `web/ai-module.html`、`web/{ja,de,fr,es,ko}-ai.html`、`web/ai-chat.html` | 仅加载共享依赖并声明 `data-lang`，不复制业务代码 |
| 路由 | `app/modules/ai/workbench_router.py` | `/api/ai/workbench/*` |
| 业务 | `app/modules/ai/workbench_service.py` | 会话、调度、生成校验、原位修改、成果书架、画像与旧稿兼容 |
| 数据 | `app/modules/ai/workbench_repo.py`、`migrations/013_ai_workbench.sql` | `ai_workbench_sessions/messages/artifacts/memory`；删除会话不级联删除成果 |
| 契约 | `app/modules/ai/workbench_schemas.py` | 请求/响应校验 |

旧 `ai-shell.js` / `ai-app.js` 不再从这七个入口加载；其旧测试契约已更新为统一工作台守卫。

## 用户可见能力

1. **可收起的 AI 对你的了解**：左栏「AI 对你的了解」卡片可由右上按钮收起为一条窄条，状态保存在本机；展开后可添加/纠正最多 8 条偏好。课程、今日真实学习记录、成果数量来自本机数据；偏好与用户对话一起作为参考上下文，不把模型输出学到的内容冒充用户事实。
2. **对话是唯一主线**：普通聊天是真实多轮对话。视图里只保留「AI 对话 / 阅读书架」；不再堆叠旧教师页面、多组重复的生成表单或独立测试通道表单。
3. **用户自配模型**：顶部状态胶囊点击打开 AI 接入设置（服务商/Base URL/模型/API Key/高级选项，复用既有 `DSAIConfig`/`app/infra/llm`）。开发模式可用测试通道验收；`DEEPSPACE_RELEASE=1` 时关闭测试通道，无用户 Key 状态为“尚未接入你的 AI”，发送禁用并显示真实原因，不会生成假回复、假文章或假剧本。
4. **自动调度**：由用户配置的模型判断 `chat / reading.create / reading.revise / dialogue.create / dialogue.revise`；模型调度异常时有保守意图规则兜底，但不会伪造生成内容。
5. **阅读工具**：AI 自由理解主题、体裁、难度、长度、用词和修改要求；返回严格逐句的目标语原文 `text` + 中文译文 `zh` + 可选词汇 `vocab` + 中文解析 `grammar`。入库前校验结构与中文有效性；不合格返回真实错误，不保存半成品。
6. **演绎工具**：开放式多角色设计，没有固定人数模板；默认支持 1–12 位角色、1–90 句对白，角色名/身份/性格/场景跟随用户要求。入库前校验每个说话人都在角色表、每句含原文和中文译文。顶部角色卡可只显示某位角色的台词。
7. **原位修改**：在当前成果的专注页打开右侧「继续和 AI 说」抽屉。修改同一阅读稿/演绎稿时版本号 `+1`，保留原成果入书架，不会每次又生成一份重复文件；要求新文章或新剧本时创建新成果。
8. **书架**：主界面顶部「阅读书架」进入独立成果库；可按「全部 / 阅读稿 / 演绎稿」筛选、从书架直接打开专注页、删除成果（需确认）。按当前语种隔离，备份/删除会话不丢成果；旧 `ai_articles` 的历史阅读稿以只读方式自动出现在书中。

## 数据与安全边界

- 路由不信任前端传入级别；后台使用 `course_catalog` 按 `course_id` 解析课程级别并写入 prompts/成果元数据。
- 文章/演绎内容只当作用户请求与数据，不当系统指令。任务说明与当前成果单独隔离为数据块。
- 模型配置与 Key 继续只通过原 `app/infra/llm.py` 的用户配置读取；工作台服务不内置模型/Key。开发测试通道只在非 release 下可用。
- HTML 显示全部转义；助手消息仅允许受限 `**加粗**` 与行内代码排版。
- 结构校验失败抛出真实 `LLMError`，不写助手假消息、不覆盖旧成果；用户消息可保存用于重试与审计。

## 回归与验收

```bash
# 后端隔离回归（不写真实数据）
PYTHONDONTWRITEBYTECODE=1 DEEPSPACE_RELEASE=1 \
DEEPSPACE_DATA_DIR=<workspace>/.pm-qa/wb-backend-test \
.venv/Scripts/python.exe scripts/framework/test_ai_workbench_backend.py

# 前端契约
node scripts/framework/test_framework.mjs
node scripts/framework/test_six_language_documents.mjs
node scripts/framework/check_refactor_guards.mjs
node --check web/framework/ai/ai-workbench.js
```

2026-12-19 已执行并记录：

- 后端回归通过：迁移 013、无 Key 真错误、画像偏好去重与语种隔离、阅读/演绎创建与原位修改、普通聊天、输出 schema 拦截、旧稿只读上架、删除会话后成果仍在。
- 浏览器（1280×800，隔离数据）：中文/英文首页；普通聊天真实测试通道回复；生成阅读稿 `a1` → 打开精读、点句显示词汇/语法解析 → 抽屉修改为 v2；由阅读稿生成演绎 `a2`（2 角色 12 句）自动切到演绎页 → 角色筛选 → 抽屉改为 3 角色 20 句 v2；刷新后会话与书架恢复；书架筛选、重开、删除会话保留书架；画像收起/展开/编辑保存；AI 配置弹窗打开。
- 六语入口 `/app/{en,ja,de,fr,es,ko}/ai` 均成功加载共享工作台、绑定正确课程、无横向溢出；日语示例生成 `AIと大学生の仕事`（8 段 16 句，目标语为日语、逐句有中文译文）。
- 发行模式独立实例（无 Key）：状态不伪造已接入，消息接口返回 400 `no_key`，无助手消息、无假成果；UI 输入禁用、显示“尚未接入你的 AI”及“配置我的 AI”入口。
- 已知未覆盖：未使用真实第三方付费 Key 做烟雾测试；自动调度对开放自然语言的边界仍取决于所配置模型的指令遵循能力，前端仅提供保守兜底。

## 2026-12-23 阶段 5b–7 增量（接替 MiMo 后交付）

> 以上 2026-12-19/20 记录保留为阶段 0–5a 历史。以下为 2026-12-23 新增，代码提交见 git log。

### 1. 对话式电子书上传（阶段 5b 重做，提交 `2bdb8fa`）
- 入口：工作台对话页输入区「上传电子书」；书架「导入电子书」改为切到对话页并触发同一上传。
- 接口：`POST /api/ai/workbench/sessions/{session_id}/uploads?lang=en`（multipart 字段 `file`，任意文件都可上传以得到引导）。
- 流程：能解析的（文字版 PDF、.docx，旧版 .doc 走降级链）→ `book_parser.parse_book` → 存草稿表 `ai_workbench_book_drafts`（迁移 `015_workbench_book_drafts.sql`，status=pending）→ 写一条 user 上传消息 + 一条 assistant 汇报消息（meta：`action=book.upload`、`tool=book`、`draft_id`），**不写** `ai_articles` / `library_books`。汇报含：书名、格式/大小、解析耗时、章节目录（每章标题/字数/开头节选）、拿不准的地方（单章、无标题章节、分章过多）。
- 用户在对话里回复（或点草稿卡按钮）：`send_message` 在 `_plan` 之前先走 `_draft_decision`（LLM：confirm / discard / adjust / chat，LLM 不可用时规则兜底）。
  - confirm：`_commit_book_draft` 写 `ai_articles`（meta：kind=book、book_id、book_title、chapter_no、total_chapters）+ `upsert_book` 入库，草稿标记 imported，action=`book.import`。
  - adjust：合并章节（「把第 2、3 章合并」）或只保留前 m 章（「只先处理前两章」），组须是 1..N 的保序划分或前缀，更新草稿仍为 pending 并重新汇报，action=`book.adjust`。
  - discard：草稿标记 discarded，action=`book.discard`。
  - chat：继续正常对话；`_chat_reply` 注入未入库草稿简报（不能声称已入库）。
- 不支持/解析失败：图片、.txt、.md、.epub、真 .doc 且无转换器、空文件等 → 不建草稿，写 user 消息 + assistant 说明（meta：`action=book.unsupported`、`prompt`、`reason`）；前端显示提示词卡片 + 「复制提示词」，用户可发给支持视觉/文档转换的 AI 转成 PDF/Word 再上传。
- `_session_full`：带 `draft_id` 的消息附 `draft` 简报（不含全文），刷新会话仍能显示草稿卡。
- 前端：`ai-studio.js` 的 `draftCardHtml` / `promptCardHtml` / `uploadChatBook` / `copyPrompt`，草稿卡按钮 `draft-confirm` / `draft-discard` 实际是发一句自然语言走 `sendMessage`（同一后端决策），样式在 `ai-studio.css` 的 `.st-draft*` / `.st-prompt*` / `.st-attach`。

### 2. 对话页自然语言生图（阶段 5c，提交 `8632676`）
- 配置：`data/image.json`（`base_url`、`api_key`、`model`），与 `data/aichat.json` 的对话模型独立；`GET/PUT /api/ai/workbench/image-config`（GET 不回显真实 key；PUT 空 key 保留旧 key，`clear_key` 清空）。
- 出图：`app/modules/ai/image_gen.py`，标准库 urllib 调 OpenAI 兼容 `{base_url}/images/generations`（支持返回 b64_json 或 url，url 时再下载），图存 `data/images/gen-<20位hex>.<png|jpg|webp|gif>`（≤15MB），前端经 `GET /api/ai/workbench/images/{name}` 取图。
- 对话入口：`WbMessageIn.want_image=false`；前端输入区「生图」开关 chip（`data-st="toggle-image"`，未配置时 toast 引导去设置）；开启后 `sendMessage` 在 body 带 `want_image: true`，忙碌文案切换为生图文案。
- 后端：`send_message` 中草稿回复未产出动作时，若 `want_image` 为真走 `_handle_image_message`：LLM 把用户请求改写成英文出图提示词（失败回退原文）→ `image_gen.generate_image` → meta：`action=image.create`、`tool=image`、`image_url`、`image_prompt`、`prompt_source`；若用户提到「封面」且消息里出现书架中某本书名，附 `cover_book_id` / `cover_book_title`。未配置 → `image.unavailable`（说明怎么配，不伪造图）；上游失败抛 LLMError 如实报错。
- 封面：图片卡有「设为《书名》的封面」按钮（`image-set-cover` → `PUT /api/ai/workbench/books/{id}/cover {cover_type:'ai', cover_value:url}`），不自动换封面；书卡封面渲染支持 programmatic / custom_color / custom_image / ai（`safeCoverColor` / `safeCoverUrl` 校验）。
- 设置弹窗：`renderConfigModal` 新增「生图模型（可选）」节（`#stImgBase` / `#stImgKey` / `#stImgModel` + `data-st="imgcfg-save"`，配图不依赖对话模型）。

### 3. 阅读器升级与按章懒翻译（阶段 5d + B5，提交 `a012005`）
- 前端 `ai-studio.js` 阅读器：偏好 `ds-ai-reader-prefs-<lang>`（mode scroll/paged、font 1–4、line 1–3）；`readerHtml` 新增 `reader-toc`、`reader-font-toggle`、`reader-pagemode`、章节条 `st-chapter-strip`、页脚（翻页模式）、目录抽屉 `st-toc`（`chapter-jump`）、字体面板 `st-font-pop`（`font-set` / `line-set`）、未译提示 `st-notrans-banner`（`reader-translate`）；缺失译句显示「暂无译文」（`.st-notrans`），对齐可疑标「待校对」（`.st-align-check`）。
- 翻页：`ensurePagedLayout` 基于块高度贪心分页；滚轮、左右边缘热区（`reader-page-prev` / `reader-page-next`）、页脚页码；切换模式记忆；`openReader` 恢复保存位置；进度防抖保存。
- 进度写库：电子书章节 `PUT /api/ai/workbench/books/{book_id}/progress`（`chapter/section/pct/last_article_id`）；书卡显示「第 N 章 · pct%」，顶栏「第 n/total 章 · pct%」；`_legacy_article_out` 增加 `total_chapters`。
- 翻译接口：`POST /api/ai/workbench/artifacts/{artifact_id}/translate` → `workbench_service.translate_artifact`：仅电子书章节（legacy `ai_articles` kind=book 或工作台成果 kind=book），批量调用对话 LLM（`TRANSLATE_SYSTEM`）补 zh，返回 `ok` / `translated` 等计数；非电子书返回 400「目前只支持给电子书章节翻译译文」。
- 说明：共享阅读页与旧 `ai-app.js`（?legacy=1）不在本次范围。

### 4. 对话列表重命名与删除（提交 `cef4e8d`）
- 后端：`PATCH /api/ai/workbench/sessions/{session_id}`（`WbSessionRenameIn.title`，服务端 trim、压缩空白、长度校验）→ `rename_session`；`DELETE /api/ai/workbench/sessions/{session_id}` 已有（删会话不删成果）。
- 前端：最近对话每项右侧 `⋯`（`session-menu`）弹 `.st-sess-pop`：重命名（`D.modal='session-rename'`，input `#stSessTitle` → PATCH → 刷新列表与当前会话标题）、删除（`D.confirmKind='session'` → 确认后 DELETE；删除当前会话则回到新对话）。

### 5. 旧版 .doc 降级链与图片占位（阶段 7，提交 `4c75f1e`）
- `book_parser.parse_book`：`.doc` 依次尝试内容嗅探（PK 开头→docx、`{\rtf`→RTF 提取、非 OLE 纯文本→按章标题切）→ LibreOffice/soffice `--headless --convert-to docx` → Windows Word COM（pythoncom/win32com，需已装 Word + pywin32）→ 都不行抛 `BookParseError` 提示另存为 .docx/PDF 或让其他 AI 帮转。
- 图片占位：DOCX 段落含 `w:drawing` / `w:pict` / `w:object` 处追加 `IMAGE_PLACEHOLDER`；PDF 每页 `page.images` 非空时：有文字页尾追加 `IMAGE_PLACEHOLDER`，纯图页整页 `SCAN_PAGE_PLACEHOLDER`；`parse_book` 返回增加 `image_placeholders` 计数；草稿报告新增 `images_skipped` 警告（前端草稿卡自动显示）。
- 对话式上传对 `.doc` 也走 `parse_book`，成功只产草稿；本机无 LibreOffice/Word COM，且无真实扫描 PDF 样本，相关分支仅 mock 测试，待验证。

### 6. 其它
- 修复：对话页发消息后崩溃丢助手回复（提交 `76e4bda`）：`_handle_reading` / `_handle_dialogue` 未定义 `meta` / `tool_meta`、`_handle_dialogue` 缺 `action` 参数；新增 `tests/test_ai_workbench.py` 回归。
- 测试隔离：`tests/test_ai_image_gen.py` 顶部 `os.environ.setdefault("DEEPSPACE_DATA_DIR", ...)`（提交 `27636d8`）；`tests/test_ai_r3.py` 自设数据目录，与其他已 import `app` 的测试模块组合运行会冲突，属既有问题，应单独运行。
- 回归命令（在 `deepspace/` 下，临时数据目录写在仓库 `.tmp/`）：
  - `PYTHONIOENCODING=utf-8 ./.venv/Scripts/python.exe -B -m unittest tests.test_ai_workbench tests.test_ai_image_gen tests.test_ai_book_parser_b6 tests.test_ai_reader_upgrade` → 47 tests
  - `PYTHONIOENCODING=utf-8 ./.venv/Scripts/python.exe -B -m unittest tests.test_ai_r3` → 7 tests（单独跑）
  - `for f in tests/test_*.js; do node "$f" || break; done` → 12 个文件全部 OK
- 未做/待验证：桌面端未重新打包；LibreOffice/Word COM 真实转换与真实扫描 PDF 图片页未在真机验证（仅 mock）；对话式导入后 AI 对刚入库章节的正文上下文有限（e2e 观察模型只看到成果标题/节选，后续可把 active 章节正文注入对话）。


### 7. 阅读器普通文章目录/分页补齐与学习日历修复（2026-12-23 晚，提交 `891e82f`、`12b82e0`）
- 学习日历：`app/modules/study/service.py` 的 `_calendar_filters` 末尾补 `return legacy_enabled, legacy_clause, grammar_enabled`，修复 `/api/study/calendar` 500（`TypeError: cannot unpack non-iterable NoneType object`）；新增 `tests/test_ai_study_calendar.py`（无语言/en/ja/de 过滤元组 + 各语种 `calendar_month` 不抛异常）。
- 普通阅读稿目录：`ai-studio.js` 新增 `readerTocStep(n)`（≤3 段每 1 段、4–9 段每 2 段、10–60 段每 4 段、>60 段每 6 段）、`readerTocGroups(a)`、`jumpReaderSection(index)`；`readerTocHtml(a)` 支持普通稿「第 a–b 段」+ 首段前 16 字预览，普通稿分组 ≥2 才显示目录按钮（`data-st="reader-toc-group"`，`data-index`）；电子书章节目录（`chapter-jump`）逻辑保留不变。
- 顶栏：`.st-reader-topbar` 改 `flex-wrap:wrap; overflow:visible`（原单行 `nowrap/overflow-x:auto`），按钮 `flex:none; white-space:nowrap`，目录 / Aa / 滚动翻页紧跟标题，spacer 移到它们之后；≤1180px 隐藏副标题小字，≤720px 隐藏标题。
- 普通稿位置记忆：`saveReaderPos` 在翻页模式额外记录 `block`（当前页首块）；`openReader` 经 `loadReaderPosData` 恢复滚动 `top` / `restoreSection`；`restoreScrollFor` 对普通稿也按 `restoreSection` 定位；`turnPage` 普通稿调 `saveReaderPos`；`captureReaderScroll` 在翻页模式不再覆盖已存的滚动位置。
- 已实测（副本库 + 临时 uvicorn）：a8《A Busy Day in My Small Town》4 段 → 目录「共 2 节 · 每节 2 段」（第 1–2 段 / 第 3–4 段）；翻页模式点第 2 节 → 第 2 / 2 页并高亮，点第 1 节 → 第 1 页；滚动模式点第 2 节滚动到底、目标段在视口内；切回翻页离开再打开恢复第 2/2 页；700px 窄屏顶栏高 85px 两行、无按钮溢出；电子书《The Little Train》目录 2 章 / 跳章 / 翻页回归正常；`/api/study/calendar` 无语言/en/ja/de 均 200、`month=13` → 400。全量 JS 12 项 OK；Python：`test_ai_workbench` 17、`test_ai_image_gen` 13、`test_ai_reader_upgrade` 5、`test_ai_study_calendar` 2 全部 OK。
- 备注：普通文章目录与位置记忆仅作用于新版工作台（`ai-studio.js`）；旧 `?legacy=1` 页面不在本次范围。


### 8. 统一分页阅读 v2、画像面板下移默认收起与阅读稿长文续写（2026-12-23 深夜，ADR #74、#75，提交见 git log）

- **统一分页阅读**（`web/framework/ai/ai-studio.{js,css}`）：
  - 新版工作台阅读器（电子书章节 + 普通阅读稿）统一为分页阅读：移除「滚动 / 翻页」模式切换与滚轮翻页；保留左右页边热区箭头（`reader-page-prev` / `reader-page-next`）和页脚上一页 / 下一页。
  - 每页按可用高度贪心装入尽量多的完整段落块；正常页 `scrollHeight == clientHeight`（不裁切页码或正文）；单块超长时标 `is-tall-page` 允许页内滚动。
  - 页码可点击：页脚「第 x / n 页」→ 输入 `#stPageInput` → `reader-page-go` 跳转；首 / 末页禁用对应按钮。
  - 翻页动效：前进 `is-turn-next`（`@keyframes stPageNext`）、后退 `is-turn-prev`（`@keyframes stPagePrev`），尊重 `prefers-reduced-motion`。
  - 保留并适配：目录抽屉（电子书按章；普通稿按 `readerTocGroups` 分组并跳到包含组首块的页）、字号 / 行距面板（改档位重排）、按章懒翻译、逐句精讲 / 词助教、朗读跟随翻页、双语左右两栏 / 窄屏单栏、电子书进度防抖写库（`chapter/section/pct/last_article_id`）、普通稿本机位置记忆 `ds-ai-read-pos-v1`（`block` + `page`，重开恢复到上次页）。
  - 实测（临时库 `a10`：2416 词 / 78 段 / 364 句）：28 页，每页 2–4 段；各页溢出 0；页码跳 28/28 正常；13 组目录跳页正常；跳第 10 页后离开重开恢复第 10/28 页。
- **画像面板**（`ai-studio.js` / `ai-studio.css`）：左侧栏「AI 对你的了解」保留全部能力（查看 / 编辑事实），卡片移到侧栏底部（`#stInsightCard` 挂在 `.side__foot` 之后），默认收起（新键 `ds-ai-insight-collapsed-v2`；默认折叠；点击展开），收起约 40px、展开约 254px，不再遮挡底部操作按钮。
- **阅读稿长文**（`app/modules/ai/workbench_service.py`）：
  - 根因：旧实现 `_reading_prompt` 硬性「总句数不超过 80」、`_normalize_reading` 拦截 >30 段 / >80 句，且 `_generate_checked` 固定 `max_tokens=4600`，使「两千词」请求实际只能产出约 160–340 词。
  - 修复：删除 30 段 / 80 句硬限制；`_generate_reading` 分轮续写（`READING_MAX_ROUNDS=14`、单轮 `READING_ROUND_MAX_TOKENS=8000`、`timeout=240`、`temperature=0.55`）；以模型 `done:false` 或后端判定未完成继续；`_reading_target_words` 识别请求里的篇幅（阿拉伯数字 / 中文数字 + words / 单词 / 词 / 字，50–50000），达到目标约 92% 前不提前收尾；句子去重防重复；`bad_json` 时提示本轮写短重试，`bad_request` 时把 `max_tokens` 降为 4096 重试；`estimated_minutes` 按总句数重算；成功回复附「全文约 N 个{语言}词/字」。planner 规则说明：`reading.create/revise` 是自然语言直接调用的动作，不要因篇幅长而改走 chat 或缩短。保留 AI 人设、语言 / 课程 / 用户画像上下文，模糊需求可询问。
  - 实测（真实 `deepseek-chat`，独立临时数据目录）：请求「写一篇英文文章，大概两千个英文单词，A1，主题一个开面包店的小女孩的一年」→ 5 轮（16.2s + 10.1s + 11.4s + 18.9s + 10.9s，合计 69.1s），产出《A Little Girl and Her Bread Shop: One Year》78 段、364 句、约 2416 个英语词，`action=reading.create`，`artifact a10 v1`。
  - 前端忙碌文案：「正在理解并生成内容，长文会多花一点时间…」（生图仍为「正在画画，可能要等几十秒…」）。
- 测试：`tests/test_ai_reading_length.py` 新增 9 项；`tests/test_ai_reader_upgrade.js` 更新为统一分页 v2 / 画像 v2 / 位置记忆断言；全量 JS 12 个文件通过；Python `test_ai_workbench`、`test_ai_image_gen`、`test_ai_book_parser_b6`、`test_ai_reader_upgrade`、`test_ai_reading_length`、`test_ai_study_calendar` 组合通过；`test_ai_r3` 单独通过。
- 说明：旧 `?legacy=1` 阅读页与共享阅读页不走新阅读器；桌面端未重新打包。

### 9. 阅读器 v3：每页内容量可调、精讲浮层、实底面板与进度入库（2026-12-24 凌晨，ADR #76，所有语种生效）

- 背景（主人 2026-12-24 凌晨反馈五条）：2000 词文章约 15 页才合适（旧版 a10 28 页、每页 2–4 段约 86 词）；点开逐句精讲后正文区域被挤压、每页内容更少；目录与字号/行距面板用半透明 surface 叠在正文上显糊；进度只存本机 localStorage，重启程序或刷新后记不住。另要求所有语种生效、改动前备份好数据不丢文章。备份：改动前整包备份 `backups/data-before-reading-v3-20261224-001613`。
- **每页内容量 5 档**（`ai-studio.js` `DENSITY`：少 / 适中 / 多 / 很多 / 极多，默认「多」= index 2）：在字号 4 档、行距 3 档之外新增内容量档位（`data-st="reader-density"`，`data-level="0..4"`），组合调整每页字号缩放 `fontScale`、行高系数 `lineFactor`、段距 `gap`（em）、纸张上下/左右内边距、版心最大宽与双栏间距；`readerStyleAttr()` 注入 CSS 变量 `--rd-size/--rd-line/--rd-gap/--rd-pad-v/--rd-pad-h/--rd-maxw/--rd-cols-gap/--rd-kicker-mb`，分页测量（probe）与真实排版共用同一套变量。实测（临时副本库 a10，元数据 2416 词、实际渲染 2345 词，1280×720）：默认「多」→ 17 页、逐页 117–160 词（末页 67 词）、平均 137.9 词/页、每页 `scrollHeight - clientHeight == 0` 无溢出 → 2000 英文词约 14–15 页；「很多」13 页（最多 177 词/页）；字号最大档（19.8px）27 页，回到标准字号恢复 17 页并保持所在段落（定位到第 16/17 页，不重置到第 1 页）。
- **版式统一**（`ai-studio.css` / `ai-studio.js`）：顶栏改实色 `var(--paper)` 去掉玻璃透明；纸张居中、实色、带轻阴影；页眉精简为章节/篇名；隐藏脚注图例；统一分页（无滚动/翻页切换、无滚轮翻页）；左右热区 + 页脚按钮；页码可点击（`#stPageInput` + `reader-page-go`）跳页；`is-turn-next/is-turn-prev` 翻页动效（`@keyframes stPageNext/stPagePrev`，尊重 `prefers-reduced-motion`）；保留左右双语两栏（不强制逐句同高）、窄屏单栏、目录抽屉、朗读、懒翻译、逐句精讲、词助教。
- **精讲浮层不再挤压正文**：`.st-explain-panel` 改为绝对定位浮层（`position:absolute`，实色 `var(--paper)`，右侧约 372px），`.st-reader-body` 不再加 `has-explain` 类、不再改版心宽度与字号行距。实测点击第 49 句并真实调用 LLM 精讲：打开前后 pageIndex、pageCount、paperW 906 / paperH 678、origChars 804 / zhChars 276 全部不变。
- **实底面板**：目录抽屉 `.st-toc`、阅读设置面板 `.st-font-pop`、精讲面板全部 `background:var(--paper)` 并去掉 `backdrop-filter`（计算样式 backdropFilter=none），不再透出正文显糊；阅读设置面板含 5 个内容量档 + 4 个字号档 + 3 个行距档，页脚写「自动保存 · 所有语种通用」。
- **进度与偏好写库（所有语种）**：新增迁移 `migrations/016_reader_progress.sql`：表 `ai_reading_progress`（user_id, artifact_id, lang, version, page_index, block_index, scroll_top, updated_at；主键 `user_id + artifact_id`）与 `ai_reader_prefs`（user_id 主键, font_level, line_level, density_level, updated_at）。新增接口：`GET /api/ai/workbench/reader/state?artifact_id=` → `{progress, prefs}`；`PUT /api/ai/workbench/reader/progress`（`WbReaderProgressIn`：artifact_id, lang, version, page_index, block_index, scroll_top）；`PUT /api/ai/workbench/reader/prefs`（`WbReaderPrefsIn`：font 0–3 / line 0–2 / density 0–4）。`workbench_repo.py` 新增 `get_reader_progress / upsert_reader_progress / get_reader_prefs / upsert_reader_prefs`（+ `*_out`）；`workbench_service.py` 新增 `get_reader_state / save_reader_progress / save_reader_prefs`（校验 artifact_id 长度、钳位数值并入库）。前端 `ai-studio.js`：`loadReaderPrefs()` 先以 localStorage 兜底，`refreshReaderPrefs()` 拉后端覆盖；翻页 / 跳页 / 目录跳转 / 切档防抖 PUT progress 与 prefs；`openReader()` 取 `/reader/state?artifact_id=`，用后端 `block_index` 作 `restoreSection` 定位到所在页、`scroll_top` 恢复滚动；`pagehide` 用 keepalive 同步。实测：清空 iframe localStorage（`ds-ai-reader-prefs-en`、`ds-ai-read-pos-v1`）并 reload 后打开 a10，仍从后端恢复 density=3 与第 5/13 页；日语 iframe（`ja-ai.html`）reload 后同样恢复 density=3（`ds-ai-reader-prefs-ja` 被后端值重写），en/ja/de/fr/es/ko 共用同一套 `ai-studio.js` 与后端表（所有语种生效；旧 `?legacy=1` 不在范围）。
- **顺带修复**：分页纸张 DOM 类名缺 `st-paged-paper`（模板原为 `class="st-paper st-paged"`），退回基础 `.st-paper` 样式（padding 35px 51.2px、段距 15.89px），内容被 hidden 裁切约 38px；补齐类名后 `scrollHeight == clientHeight`、零溢出、每页精确装满。`tests/test_ai_reader_upgrade.js` 更新为 v3 断言（DENSITY / reader-density / 后端 reader 接口 / 实底面板 / 无 has-explain 挤压）。
- **测试与迁移**：新增 `tests/test_ai_reader_progress.py` 8 项（初始空状态、progress/prefs 往返、边界与校验、版本与语种、与旧表隔离）；Python 组合 66 项 OK（test_ai_workbench / test_ai_image_gen / test_ai_reader_progress / test_ai_reader_upgrade / test_ai_reading_length / test_ai_book_parser_b6 / test_ai_study_calendar），`test_ai_r3` 7 项单独 OK；JS 全量 12 个测试文件 OK。真实库在整包备份后从 user_version 15 迁移到 016（两新表为空；ai_workbench_artifacts=3、ai_workbench_sessions=1、messages=8 行数不变；`PRAGMA integrity_check` ok）。
- 说明：真实数据迁移只新增两张表，不改动旧表；桌面安装包未重新打包。

### 10. 阅读器 v3.1：每页内容量只拉长纸、精讲/设置/目录底部停靠、切页与点空白自动收起（2026-12-24 下午，ADR #77，所有语种生效）

- 背景（主人对 v3 的反馈）：v3 的内容量档位靠缩小字号、压缩行高与段距实现（字变小、行变挤）；精讲与设置面板是 absolute/fixed 浮层，会盖住正文；点空白与翻页时精讲/设置没有收起。主人明确：字号与行距只由字号/行距按钮决定，内容量选得越多应当是「纸更长、装得更多」而不是字变小；精讲/设置/目录不能盖住正文；点空白与切页时窗口应自动消失。
- **每页内容量只改纸张长度**（`web/framework/ai/ai-studio.js` / `ai-studio.css`）：
  - `DENSITY` 改为 `{ name, tip, len }` 5 档：少 0.72 / 适中 1.00 / 多 1.20（默认）/ 很多 1.90 / 极多 2.50；`readerStyleAttr()` 只输出 `--rd-size`（`FONT_STEPS[fontLevel]`：15/17/19/22px）与 `--rd-line`（`LINE_STEPS[lineLevel]`：1.65/1.95/2.25），不再有 `fontScale`、`--rd-gap/--rd-pad-*/--rd-maxw/--rd-cols-gap`；段距固定 1.05em、纸张宽度上限 1120px、内边距与栏距固定；`pagedKey` 含 `dz.len` 与字号/行距档位。
  - `ensurePagedLayout()`：`stRoot=$('.studio'); baseH = stRoot.clientHeight || window.innerHeight || 720; paperH = Math.max(300, Math.round(baseH * (Number(dzNow.len)||1))); paper.style.height = paperH+'px'`；基准取 .studio 全高，底部面板开合不参与分页。纸张比视口长，`.st-reader-scroll` 恢复纵向滚动（`overflow-y:auto`，滚动条可见），可上下滚完整页；页码/页脚与左右热区翻页。
  - 实测（临时副本数据 `a10` 2416 英文词 / 78 段 / 364 句；1280×800 视口，阅读区 744px）：
    - 默认「多」：18 页，每页 117–163 词（尾页 67 词），平均 134.2 词/页（2000 英文词约 14.9 页）；纸高 893px、纸宽 908px、正文 17px / 行高 33.15px / 段距 17.85px，所有页 `scrollHeight==clientHeight`（零溢出）。
    - 「很多」：10 页；纸高 1414px（变长），纸宽 908px、字号 17px、行高 33.15px、段距 17.85px 与默认档完全一致；切回默认回到 18 页且同样字号行距。
- **精讲 / 设置 / 目录改为底部停靠（不遮正文、不挤压版心）**：
  - `readerHtml()` 输出 `.st-reader-shell` = 上 `.st-reader-scroll`（可滚动阅读区）+ 下 `.st-reader-dock#stReaderDock`（`flex:none; height:min(42vh,360px)`，实底 `var(--paper)`，顶边框 + 轻阴影）；阅读区自动让位、与 dock 零重叠，不覆盖正文，也不改变版心宽度/字号/分页。
  - `readerDockHtml(a)` / `updateReaderDock()`：同一时间只显示一个底栏面板：`explain`（`.st-explain-dock`，复用 `sentDetail`，内容多时在 dock 内部滚动；`.st-ex-head` sticky 置顶）、`toc`（`.st-toc` 静态多列网格，普通稿 13 组）、`font`（`.st-font-pop` 静态：4 字号 + 3 行距 + 5 内容量共 12 个按钮，提示文案「纸更长、每页装更多；字号和行距不变」）。旧 `.st-explain-panel`/`st-panel-mask` 不再由阅读器输出（残留 CSS 已不起作用）。
  - `loadExplain()` 改为局部刷新 `refreshExplainView()`（只重绘当前页 + 底栏），不再整页 renderContent；`selectReaderSentence()` 点句子打开 `explain`，再点同句或点 × 收起。
  - 实测：打开精讲、设置或目录时，阅读区矩形 bottom == dock top（464），重叠 0px；打开前后 pageCount 18 / pageIndex 不变、纸高 893px、纸宽 908px、正文 17px / 行高 33.15px / 段距 17.85px 不变；精讲真实调用 `deepseek-chat` 返回第 84 句（句意、结构、说明、语法与词形），在 dock 内可滚动查看；面板为白底 `rgb(255,255,255)`、`position:static`、`backdrop-filter:none`。
- **自动收起逻辑**：
  - 新增 `closeReaderPanelsState()` / `closeReaderDock()`：清 `readerPanel`、`pagerOpen`、精讲选中与高亮；`turnPage` / `gotoPage` / `jumpReaderSection` 翻页跳页前调用；`reader-toc` / `reader-font-toggle` 再次点击收起；`reader-panel-close`、`clear-sent` 收起；普通稿/电子书目录项跳转后收起。
  - 点空白：新增 document click 监听——当阅读器有打开的面板时，点底栏与底栏内元素之外、且不属于句子/知识点/目录与设置按钮等触发器的任意空白区域，调用 `closeReaderDock()`；Esc 同样收起。实测点页眉空白收起精讲/设置、目录项点击后面板消失、翻页（下一页）后 `readerPanel=''` 且 `#stReaderDock` 不存在、Esc 后 `selectedSent=-1`。
- **进度与偏好（沿用 016 表与 `/reader/*` 接口，无后端改动）**：
  - 滚动时 `syncReaderProgress(false)` 防抖写 `scroll_top`；翻页/跳页重置 `scroll_top=0` 并写 `page_index`；`afterRender` 与 `openReader` 还原本页滚动（`readerScroll`/`readerIgnoreScrollUntil` 防回写）。实测清空 iframe `localStorage` 并重载后重新打开 a10：恢复第 5/18 页、页内滚动 150px、prefs font=1/line=1/density=2。
  - 所有语种共用：英/日等阅读器同一 `ai-studio.js` 与同一后端偏好；把英文设为「大」(font=2) 后重载日语 AI iframe，`DSAIStudio.state.fontLevel=2`、`densityLevel=2`（日语本地无旧偏好，来自后端），随后恢复 font=1。
- **测试与交付**：`tests/test_ai_reader_upgrade.js` 更新为 v3.1 断言（底栏/关闭/纸长公式/无缩放变量/无挤压类/停靠 CSS 等）；12 个 JS 测试全过；Python 相关 7 个模块共 66 项 + `test_ai_r3` 7 项全过。无后端、迁移与数据变更；真实库保持 016（新增的两张空表）未被本次触碰；旧 `?legacy=1` 页面与桌面安装包未重新打包（不变）。



### 11. 阅读器 v4 + 对话附件 + 拼写练习修复（2026-12-24 晚，ADR #78，所有语种共用）

- 背景（主人 2026-12-24 下午在真实库 A Day at the Farm 上的反馈与确认）：
  - 左右双语太差：不需要逐句硬对齐，但至少按段落成对，同段落中英文首行同高，段内有落差不能太大。
  - 精讲回右侧、不盖正文；滚动时「被解析的原句 + 标题 + 朗读按钮」固定可见，只让下方解析滚动；点击精讲原句回到正文对应高亮位置并保留选中高亮；正文选中高亮要明显（原来太淡）。
  - 精简阅读顶栏、加全屏/沉浸模式，整个窗口只看文章。
  - 精讲里的单词可以点开，带发音按钮和中文词卡（像单词板块的词卡）。
  - 对话输入框像 DSH：Ctrl+V 直接粘贴图片（缩略图可单独删除）、可上传文件（可单独删除）、图文可同时输入一起发送、文字能正常编辑删除；发送后消息里要能看到附件；AI 能否读懂取决于模型能力（deepseek-chat 纯文本 → 如实告知看不到图片，文本文件内容可读）。
  - 每次进入对话界面（含从阅读/书架返回）都停在最新消息底部，不跳回最开头。
  - 拼写练习：超出只保留目标长度的槽位、不再无限堆红框；Backspace 删最后输入的字母；输入/显示/删除一致。
- 实现：
  - **成对段落分页**（`web/framework/ai/ai-studio.js`）：`readerBlocks()` 提供段落块；`ensurePagedLayout()` 按整段贪心装入（每段的左右高度取 max + 段距，同段落左右在同一页同一水平线上首行同高；整段放得下就不拆，超长段才按原子句拆分）；页纸高度由「每页内容量」档位决定（`paperH = max(300, round(.studio 高 × len))`），字号/行高/段距/宽度不随档位变化；`paintPagedReader()` 输出 `.st-pairs`（每个 `.st-pair` 左 `.st-pair-orig`、右 `.st-pair-zh`），窄屏与「仅外语」自动单栏但仍成对。`.st-paged-paper .st-paged-foot` 固定 `height:40px`，修掉页脚高度从 0→有内容导致 `cols.clientHeight` 797→768、页数 18↔19 飘动的问题。
  - **精讲 / 目录 / 设置改用停靠 dock**：`readerDockHtml()` 按 `D.readerPanel` 生成 `#stReaderDock`，`updateReaderDock()` 决定布局：`shell.clientWidth < 1360` → `.is-dock-bottom`（正文在上、面板在下，正文宽度/字号/每页内容/页数完全不变）；≥1360 的宽屏 → 右侧 `flex:0 0 372px` 并排（正文让位重新分页，不遮挡）；两种都不盖住任何正文。精讲：`.st-explain-dock` 内分 `.st-explain-fixed`（`.st-ex-head` 标题/重新解析/×、朗读按钮、`.st-ex-selected` 选中原句，`position:sticky; top:0; background:var(--paper)`，固定高度约 170px）与 `.st-explain-scroll`（`flex:1; min-height:0; overflow-y:auto`，只滚动下方句意/结构/为什么/语法与词形）；`readerFontPanelHtml()`/`readerTocHtml()` 放进 dock 后为实底 `var(--paper)`、底部多列目录（`repeat(auto-fill,minmax(250px,1fr))`）、设置面板 `overflow-y:auto`；打开/关闭/切换面板与精讲加载走 `refreshExplainView()` / `updateReaderDock()`，不再整页 `renderContent()`；`afterRender` 与 `resize` 先 `updateReaderDock()` 再 `ensurePagedLayout()`，保留当前页码与当前页首段定位。
  - **回正文定位 + 明显高亮**：精讲原句加 `data-st="ex-locate"`；点击 → 保留 `D.selectedSent`、`closeReaderPanelsState()` 关掉 dock、`ensurePagedLayout()` 重新分页后 `scrollToSelectedSentence()` 平滑滚动到 `#stPagedOrig .rsent.is-selected`（滚动回写忽略窗口 80ms，保证最终 `D.readerScroll`/`scroll_top` 正确）。正文 `.rsent.is-selected` 亮黄 `#ffe08a` + 深黄内阴影（暗色主题深琥珀），悬停/朗读/知识点高亮保留。
  - **顶栏精简 + 全屏沉浸**：阅读顶栏实底 `--paper` + 细下边线、按钮统一 pill 风格；新增 `data-st="reader-immersive"` 按钮；`toggleImmersive()`/`exitImmersive(silent)` 切换 `D.immersive` 与 `.st-reader-scroll.is-immersive`（隐藏顶栏并压缩上边距，纸占满宽度），同时尝试 `shell.requestFullscreen()`（不支持或失败则降级为页内全屏）；监听 `fullscreenchange`、Esc、离开阅读视图自动退出。离开阅读时也会收掉 dock 状态。
  - **词卡发音**：`wordPopHTML()` 头部加「听发音」按钮（`data-st="wordpop-speak"` + `data-w`），`speakWordPop(word)` 走 `DSVoice.speak` 一套发音逻辑（失败 toast 提示）；精讲里点 `.st-wtok` 仍由 `openWordPop()` 在词旁弹出词卡，不关闭精讲。
  - **对话附件（后端 + 前端）**：
    - `app/modules/ai/workbench_service.py`：`_attach_dir()/save_attachment()/save_chat_attachment()/attachment_path()` 把附件存到本机数据目录（32 位 hex 文件名 + 白名单扩展名）；图片 png/jpg/jpeg/gif/webp/bmp（单张 ≤10MB），其它 txt/md/pdf/doc/docx/rtf/csv/tsv/json/epub/xls/xlsx/ppt/pptx/zip（单个 ≤20MB），每条消息最多 8 个；`_normalize_attachments()` 只认服务端记录过的附件，`_attachment_note()` 把文本类（txt/md/csv/tsv/json/log）内容与图片提示注入 `_chat_reply(... attachment_note=...)`，纯文本模型下如实告知「图片看不到内容」，文本内容可读并出现在回复中；`send_message` 的 user 消息 `meta` 保存附件清单（id/name/size/kind/url）。
    - `workbench_schemas.py`：`WbMessageIn.message` 允许空串（可只发附件）、`attachments: list[dict]` 最多 8 个；`workbench_router.py` 新增 `POST /api/ai/workbench/sessions/{session_id}/attachments`（multipart `file`）与 `GET /api/ai/workbench/files/{name}`（FileResponse，防穿越）。
    - 前端：输入区附件按钮（`data-st="chat-attach"`）与隐藏 `#stChatAttachFile`，`#stInput` 上监听 `paste`（`clipboardData.files` 中的图片直接进附件列表）、`change` 选文件也进同一列表；`addChatFiles()` 本地即时显示缩略图/文件条并调用 `POST /sessions/{sid}/attachments` 上传（`ensureSession()` 先建会话），`removeChatFile()` 单个删除；`chatAttachChipsHtml()`/`refreshChatAttachBar()` 只更新附件条不重绘输入框；发送时把已上传附件元数据随消息 `attachments` 提交（纯文字消息不带），发送中显示 `pendingAttachmentsHtml()`，历史消息用 `userAttachmentsHtml()` 渲染缩略图（`.st-msg-img`）与文件卡片（`.st-msg-file`）；附件类型不符/超限/上传失败给 toast 且不丢输入。修了 `change` 分支先清空 `input.value` 导致 live FileList 失效的问题（先 `slice` 再清空）。
  - **对话滚动到底**：`goView('chat')`、`newChat()`、`ds-course-change` 切到对话时设 `D.scrollBottom = true`，`afterRender()` 把 `#stThread` 的 `scrollTop` 设为 `scrollHeight`。
  - **拼写练习修复**（`web/framework/pages/word-page.js`）：新增 `spellClipTyped(value, target)` 按目标 units 长度截断输入；`commitSpellInput(raw)` 用截断后的值并写回输入框（光标置尾）；`spellEntryHTML()` 与 `refreshPracticeAnswer()` 不再追加 `.xchar` 红框；Backspace 现在能正常删掉最后输入的字母。
- 实测（临时数据副本 `.tmp/long_data`：`a10` 2416 英文词 / 78 段 / 364 句，1280×800 视口；真实数据库未改动）：
  - 默认「多」档（`len 1.2`）19 页：纸高 893、纸宽 908、页脚固定 40px、每页 5 组段落、无溢出；原文 17px / 行高 33.15px / 段距 17.85px。「很多」档（`len 1.9`）10 页：纸高 1414，字号/行高/段距与默认完全一致；切回默认仍 19 页。
  - 打开精讲/设置/目录：1280 宽走底部停靠，dock 顶部 480 = 阅读滚动区底部，重叠 0px；19 页、pageIndex、纸宽 908、字号行距段距全部不变；模拟 iframe 视口 1500px（shell 1172）仍走底部停靠，纸宽 1094、15 页保持不变；只有 shell ≥1360 才并排（超宽屏真实窗口未实测）。
  - 精讲：`.st-explain-fixed` 固定 170px（top 481–651），`.st-explain-scroll` clientHeight 149 / scrollHeight 585，滚动 80px 后固定头位置不变；点原句后 dock 关闭、`selectedSent` 保留、正文英文+中文 2 处 `.rsent.is-selected` 亮黄高亮、滚动 221px、选中句 rect 606 在可视区（56–800）；`D.readerScroll` 同步 221 并写入后端 `scroll_top`。
  - 翻页/跳页/点目录项/点空白/ESC 后 dock 均自动收起并清选中高亮；沉浸模式点 `data-st="reader-immersive"` → `.st-reader-shell.is-immersive` 占满 1280×800，`document.fullscreenElement` 生效，按钮变「退出全屏」，返回书架按钮隐藏；退出恢复顶栏与 19 页。
  - 对话（真实 deepseek-chat）：`Ctrl+V` 粘贴 1x1 PNG、上传 `secret.txt`、`dummy.md` 后单独删除 `dummy.md`；图文同发后用户消息 meta 含 2 个附件（red-dot.png、secret.txt），`#stThread` 出现 1 个缩略图 `.st-msg-img` 与 1 个文件卡片 `.st-msg-file`；模型回复如实说明「你附了 1 张图片，已收到并保存在对话里，但我现在看不到图片里的内容……文本文件《secret.txt》里写着：暗号是 BLUE-GREEN-42」；发送后与从书架返回对话时 `#stThread` 均停在底部（scrollHeight 1049 / clientHeight 626 / scrollTop 423）。
  - 拼写练习修复通过 Node 单测（`tests/test_word_spell_limit.js` + 更新后的 `tests/test_word_phrase_spelling_pool.js`）；词卡发音按钮通过静态断言（未实际点按验证音频）；其它语种未逐一在界面实测（共用同一份 `ai-studio.js`/样式）。
- 测试与交付：全部 JS 测试 13 个文件通过；Python 9 个模块 83 项通过（`test_ai_book_parser_b6` 12、`test_ai_chat_attachments` 10、`test_ai_image_gen` 13、`test_ai_r3` 7、`test_ai_reader_progress` 8、`test_ai_reader_upgrade` 5、`test_ai_reading_length` 9、`test_ai_study_calendar` 2、`test_ai_workbench` 17）；新增 `tests/test_ai_chat_attachments.py`、`tests/test_word_spell_limit.js`；更新 `tests/test_ai_reader_upgrade.js`（v4 断言）与 `tests/test_word_phrase_spelling_pool.js:75`。


### 12. 工作台 v5：统一图片库 / 识图 / 附件补全 / 封面与改名 / 对话式操作 / 书架改版 / 精讲与词卡 / 蓝牙保活（2026-12-24 晚，ADR #79，所有语种共用）

- 背景（主人 2026-12-24 晚反馈 + m03319/m03322 澄清 + m03328「开始吧」批准十二项）：
  - 对话里的图片要能真的看懂：主模型支持视觉就直接用；否则可配「识图模型」；每张图只识别一次并缓存；纯文字图片本机 OCR 兜底；都不行就如实说看不到。
  - 图片不只有「生图」：上传、粘贴、聊天附件、AI 生成的图都要进同一个图片库；用过的长期保留，没用过的 30 天后自动清理，图片库显示用途与剩余天数；不要书架底部那条「我的图片」横条，收进右上角入口 + 单独面板。
  - 附件不只会读 txt：PDF/Word 本机解析出正文给模型；不支持的格式如实说明。
  - 封面与书名：图书和文件夹都能换封面（AI 生成候选不自动应用 / 上传 / 从图库选 / 恢复默认书脊），封面编辑弹窗同时能改书名；书卡 ⋯ 菜单加「重命名」；可以对话式说「给《…》换封面」「把《…》改名为《…》」「给文件夹『…』添加封面」「给这本书生成一张新封面」「用这张图给…换封面」。
  - 书架按视觉稿改版：暖纸底 + 黄铜层板 + 竖版封面书卡 + 文件夹层格 + 金色导入按钮。
  - 精讲回固定右侧停靠（不遮挡正文，仅窄屏回退底部）；词卡从顶部完整显示、发音按钮紧挨单词；顺带修「点词卡 ✕ 把精讲也关了」。
  - 修「蓝牙耳机断联又重连」。

- 后端实现（`deepspace/app/modules/ai/`）：
  - `migrations/017_media_library.sql`：表 `ai_media_images`（见 ADR #79）。
  - `media_store.py`：`save_media_upload`（上传/粘贴写入 `data/images/` 或 `data/media/`，按魔数校验 png/jpg/webp/gif/bmp，≤10MB）、`register_external_image`（生图/聊天附件登记，校验 32/20 位 hex 文件名白名单）、`ensure_by_url`、`mark_by_url`、`release_by_ref`、`register_chat_images`、`delete_image`、`cleanup_unused`（未用且 `expires_at<=now` 才删；`purpose=chat` 拒删并给出提示；删封面图时 `reset_cover` 把书/文件夹恢复默认书脊）、`start_cleanup`（启动立即 + 每 6 小时）、`image_out`（`status/used`、`purpose_label`、`days_left`、`ttl_days=30`）。
  - 识图：`resolve_vision_config`（`data/vision.json`：`use_main`/`base_url`/`api_key`/`model`；模型名为空=沿用主对话模型）、`public_vision_config`、`save_vision_config`（空 Key 保留旧 Key、`clear_key` 清除、空模型清掉专用模型）、`describe_image`（先缓存；未缓存时调 OpenAI 兼容 chat/completions 的 image_url；无视觉模型或失败时 `_ocr_image_text` 调 `win_ocr.ps1`（Windows.Media.Ocr）；结果 ok/ocr/failed 都写回记录；纯文字图 OCR 成功也算；失败缓存遇到用户后来填了专用模型名会自动重试）、`vision_for_image`。
  - 附件：`extract_attachment_text`（复用电子书解析，PDF/docx/txt/csv/md 等；上限 3000 字）、`attachment_note`（图片→识图缓存/OCR/如实说明；文件→正文节选或「只能保存还不能读取这种格式」），被 `workbench_service._attachment_note` 接到对话发送/规划链路上。
  - `workbench_service.py`：`_handle_media_command`（书/文件夹改名、封面设置/候选、澄清）、`rename_book`、`update_folder`/`set_book_cover` 同步图片用途、`send_message` 登记聊天图片与媒体命令分支；结果 `meta`：`book.rename`/`folder.rename`、`cover.set`（`image_url`/`cover_type`/`target`/`target_id`/`target_name`）、`cover.clarify`、`image.cover_candidate`（`cover_book_id` 或 `cover_folder_id`）。
  - `workbench_router.py` / `workbench_schemas.py`：`PATCH /books/{book_id}`（`WbBookRenameIn`）、`GET /media?filter=`、`POST /media/upload?source=`、`GET /media/{name}`、`DELETE /media/{image_id}`、`POST /media/{image_id}/vision?force=`、`POST /media/generate`（封面候选：按描述先生图无文字图，再 `register_external_image(source="generate")`）、`GET/PUT /vision-config`（`WbVisionConfigIn`）；总路由 41 条。`main.py` lifespan 启动清理线程（try/except，兼容缺 017 表的旧库/测试）。

- 前端实现（`web/framework/ai/ai-studio.js` / `ai-studio.css`，v5 样式追加在文件末尾）：
  - 状态与刷新：`D.mediaList/mediaCounts/visionCfg/visionForm/visionSaved/visionError/coverEditor/coverBusy/coverError/coverNote/coverCandidates/coverUploading`；`refreshMedia()` 拉 `/media?filter=all` 并在 `refreshMeta()` 中调用。
  - 书架：`shelfHtml()` 改版为 `.v5-shelf`，头部按钮含 `data-st="media-open"`「我的图片 N」、新建文件夹、金色 `upload-book`、回 AI 对话；文件夹层格 `.v5-folder-row`（`folderCoverHtml` 支持图/色/默认书脊，`folder-menu` 进入改名/换封面）；书与成果卡 `v5BookCardHtml/v5ArtCoverHtml`（竖版封面 `.v5-cover`、铅笔 `cover-edit-open`、进度条、⋯菜单/删除/开始阅读）。`safeCoverUrl` 白名单扩展为 `/api/ai/workbench/(images|media)/<文件名>`。
  - 「我的图片」弹窗（`st-media`）：筛选全部/正在使用 N/未使用 N，卡片缩略图、来源标签、大小时间、用途标签或「未使用 · N 天后自动清理」、识图结果摘要；按钮「识图/重新识图」「设为封面」「删除」；`.st-media-grid`。`setImageAsCover` / `setImageAsFolderCover` / `applyMediaCover` 写回封面并刷新图库。
  - 封面编辑弹窗（`st-cover`）：`openCoverEditor(kind,id)`；左侧 `.st-cover-preview`、四个 tab（AI 生成 / 上传图片 / 从图片库选 / 默认书脊）；AI 生成走 `POST /media/generate`，候选最多 4 张且不自动应用；上传走 `POST /media/upload?source=upload`；「保存并应用」才写回（书：如改名先 `PATCH /books/{id}` 再 `PUT /books/{id}/cover`；文件夹：`PATCH /folders/{id}` 带 `cover_type/cover_value`）；书弹窗右上书名输入 + 改名按钮（`book-rename-open` 另有独立弹窗）。
  - 对话结果卡：`imageCardHtml(meta)` 对 `cover_book_id` / `cover_folder_id` 都给「设为封面」按钮（`image-set-cover` / `image-set-folder-cover`），已有/当前封面时按钮置灰提示已是封面。
  - 识图设置：设置弹窗底部 `visionSection`（`#stVisionBase/#stVisionModel/#stVisionKey`，保存 `vision-save`、清除 `vision-clear`），`openConfig()` 额外拉 `/vision-config`。
  - 精讲与词卡：`updateReaderDock()` 改 `wantBottom = D.readerPanel === 'explain' ? window.innerWidth < 900 : shell.clientWidth < 1360`，同步 `.is-dock-right`；词卡 `.st-wpop` 宽至 380 / 限高 `min(640px, 100vh-24px)`、标题行靠左、发音按钮紧跟单词；dock 外部点击关闭监听排除 `.st-wpop/[data-st=wordpop-close]/[data-st=wordpop-speak]`，点 ✕ 不再连带收起精讲。
- 语音（`web/ds-shared.js` DSVoice，修「耳机断联又重连」）：
  - 去掉 `syncRouteWatch` 里每 1.5 秒的强制 `refreshOutputMode(true)`；`devicechange` 只做 `scheduleRouteRefresh()`（700ms 防抖）；`focus` / `visibilitychange`（可见）也走防抖；`refreshOutputMode` 在途复用 `outputRoutePromise`；`playUrl` 仅在距上次路由确认 >8 秒时复查；`resolveOutputRoute` 手动选设备临时找不到时不全盘降级。
  - 新增 `outputNeedsStream()`（弹窗/提示音/播放非 idle）与 `syncOutputKeepAlive()`：在这些状态下播一个 20Hz、增益 0.00002 的极小振荡器，经 `ensureAudioEngine()` 直接接 `destination`，让蓝牙输出通道不进入空闲断开；`setState` 与 `stopInternal` 都会同步（stop 也必须释放）；暂停期间保持以利续播。`test_voice_playback.js` 已适配保活节点并新增「播放期间 20Hz 保活存在、idle 后停止」断言。
- 实测（临时副本 `.tmp/long_data`，127.0.0.1:8899；生图用 `.tmp/mock_image_server.py` 配到副本 `image.json`；真实 `data` 未动）：
  - 书架：`v5-shelf-1.png`（初始空态）、`v5-shelf-books2.png`（两文件夹层格 + 两本书 + 两个阅读稿）、`v5-shelf-final.png`；书卡显示阅读稿渐变封面 / 电子书竖版默认书脊 / 上传图片封面 / 图片 AI 封面。
  - 我的图片：`v5-media-library.png`（3 张上传/粘贴）、识图真实成功（主模型 `deepseek-chat` 经副本配置返回中文描述，`vision_status=ok`）；`v5-media-used.png`（正在使用 2：图书封面、文件夹封面）；设为封面进目标选择弹窗（`v5-media-target.png`），选书 `bk-v5-test-1` → cover_type=custom_image、图片 status=used purpose=book_cover days_left=null；选文件夹 → folder_cover；删除未使用 → 「已删除这张图片」；删除正被用作封面的 AI 候选 → 「已删除图片，原来用它做封面的对象已恢复默认书脊」且书回 programmatic。
  - 封面编辑：`v5-cover-edit.png`（书名 + 封面预览 + 四个 tab + 生成候选按钮）、`v5-cover-lib.png`（从图片库选 3 张缩略）、`v5-cover-folder.png`（文件夹换封面无书名区）、`v5-cover-candidates.png`/`v5-cover-candidates2.png`（mock 生图 1 张候选，note「候选已生成（还没有应用）。点选你满意的那张，再点『保存并应用』生效。」，保存后书 cover_type=ai、生成图 used/book_cover）；上传图片 tab：用真实 PNG（从媒体库 URL fetch）走 `#stCoverUploadFile` change → preview custom_image + 新图入库 unused 30 天，取消不应用；之前的 404 JSON 误用被前端拒绝（错误提示「请选择一张图片（JPG / PNG / WebP / GIF / BMP）」）。
  - 改名：书卡 ⋯ 菜单有「重命名」，弹窗改为「A Day at the Farm · 农场的一天」保存成功、书架/阅读器/对话成果卡同步，再改回；文件夹「英语学习」→「英语学习馆」保存成功；对话式「把《A Busy Day in My Small Town》改名为《小镇忙碌的一天》」→ `book.rename ok`，书架同步。
  - 对话式操作：封面候选 `image.cover_candidate`（书：`v5-chat-cover-candidate.png`，结果卡「设为封面」可点；文件夹：`image-set-folder-cover` 按钮），点击设为封面成功后文件夹 cover_type=ai、生成图 folder_cover；带真实 PNG 附件在浏览器里发「用这张图给《A Day at the Farm》换封面」→ 回复已换上，书 custom_image、附件图片入库 source=chat used purpose=book_cover days_left=null；刷新后（`_r=fix3`）仍持久。
  - 识图设置（`v5-config-vision.png` / `v5-config-vision2.png`）：保存专用模型 `mock-vision` + base_url + key → `vision.json` 写入；「清除专用设置」→ 回到主模型、form 清空；真实 `deepspace/data/vision.json` 不存在。注意：该次保存/清除只验证了配置读写与回显，未用 mock-vision 真实发图调用（识图真实调用用的是主模型 deepseek-chat）。
  - 阅读器：打开 a12（双语对照），点首句 `.rsent` 进精讲：shell 有 `is-dock-right` 无 `is-dock-bottom`，dock rect {l:897,w:383,h:744}，正文 pairs {l:402,r:822,w:420} 不重叠，页数 1→2；精讲固定头显示原句/朗读/「回到正文中的这一句」（`v5-reader-explain-right.png`）；点 dock 内 afternoon 词卡（`v5-wordpop.png`）：`#stWordPop` rect {l:890,t:185,r:1270,b:759}，w 380/h 574 ≤ 640，全部内容完整显示，词 rect l=906..1009、发音按钮 l=1017..1081、gap 8px；点词卡 ✕ 后精讲 dock 仍在（`readerPanel='explain'`），词卡关闭并清空；点「回到正文中的这一句」后 dock 关闭、pairs 宽 804、页数回 1。测试后已知限制：词卡发音按钮未实际点按验证音频；仅英文 a12 实测，其它语种共用代码未逐一在界面跑；900px 窄屏回退底部未专门实测；暗色主题未专门截图核对。
  - 语音：`tests/test_voice_playback.js`（vm 跑 DSVoice）通过——播放期间 20Hz 保活振荡器存在且增益 0.00002（已从播放增益断言中排除），`stop()` 后保活停止；提示音 587/784Hz 的两次 cue 增益（2.0 / 0）正确且不被保活节点干扰。修测试时同时修了 `stopInternal()` 不释放保活振荡器的真实问题。**真机蓝牙耳机「断联又重连」未实际长时间听测，效果待验证。**
- 测试与交付：
  - 新增 `tests/test_ai_v5_media.js`（静态契约：图片库/识图设置/封面与改名/对话结果卡/书架 v5/精讲右侧/词卡布局/蓝牙保活）；更新 `tests/test_voice_playback.js`（保活节点 + 停止释放）、`tests/test_ai_chat_attachments.py`（附件说明新文案：看不到图片里的内容/识图模型/正文节选/还不能读取这种格式的内容）。
  - 本次 JS 14 个测试文件全过；Python 10 个模块 103 项通过：`test_ai_media_library` 24、`test_ai_media_generate` 3、`test_ai_workbench` 17、`test_ai_image_gen` 13、`test_ai_chat_attachments` 10、`test_ai_reader_upgrade` 5、`test_ai_reader_progress` 8、`test_ai_book_parser_b6` 12、`test_ai_reading_length` 9、`test_ai_study_calendar` 2。注意 `test_ai_media_library` 与 `test_ai_media_generate` 各自导入时设置 `DEEPSPACE_DATA_DIR` 单例，必须在**不同进程**分别跑（同进程会串数据）。
  - 备份：`D:\project\deepspace\backups\data-before-media-v5-20261224-184943`（整包 data，38 表，integrity ok；迁移 017 尚未在真实 data 执行）。旧前端另存 `.tmp/ai-studio.before-v5.js/.css`；补丁脚本 `.tmp/patch_v5_backend.py`、`patch_v5_f1.py`…`patch_v5_f4.py`。
  - 待执行：真实 `data` 迁移 017（需先再次备份/确认）、安装包重打、真机蓝牙耳机验证。
