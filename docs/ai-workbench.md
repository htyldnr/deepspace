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
