# R5 AI 学习语种一致性修复报告（收尾版）

生成时间：2026-12-18 17:33（Asia/Shanghai）。对应群任务：R5「AI 必须知道用户在学什么语言，韩语任务不得输出日语/英语」，并合并 R3 关键交付收尾。

## 一、结论（只分“已验证可交付”与“未达标/未实测”）

### 已验证可交付
1. **韩语真实模型端到端 13/13 通过**（开发/测试环境测试通道 deepseek-account，真实模型 `deepseek-chat`，执行脚本 `.tmp/r5_real_e2e.py`，原始证据 `docs/handoffs/ai-R5-real-evidence.json`）：
   - 韩语·用错词造句（`/api/ai/assistant/generate` task=sentences）：HTTP 200，返回 3 条韩语例句，全部含谚文、无假名，如 `아침마다 사과를 하나씩 먹다.` / `오늘은 날씨가 정말 좋아요.` / `도서관에서 조용히 공부했어요.`，`lang=ko`。
   - 韩语·对话工坊生成：HTTP 200，6 行对白全为韩语 `ko` 字段。
   - 韩语·AI 助手会话创建+对话：会话 `lang=ko`，回复含谚文、无假名；评分与纠错句正常；回读会话已持久化（3 条消息）。
   - 韩语·AI 阅读生成：HTTP 200，9 句全部含谚文、无假名，文章 `lang=ko`。
   - 韩语·句式讲解：HTTP 200，中文讲解 + 韩语例句，`lang=ko`。
   - 韩语·对话工坊评判：HTTP 200，score=92，订正句为韩语。
   - 韩语·AI 对话页 `/api/aichat/conversations/{id}/messages`：HTTP 200，真实回复含谚文、无假名。
   - 缺语种不默认英语：`assistant/generate`、`dialogue/generate` 不带 `lang` 时返回 HTTP 400「无法确定当前学习语种（学习档案未设置 learning_language）…」；`lang=ru` 返回 HTTP 400 明确“不支持，不回退英语”。
   - 输出守卫：韩语任务若模型返回日语 `図書館で本を読みます。`，`wrong_reason` 判为“混入了日语假名”并拦截。
2. **其余五语种真实模型回归 5/5 通过**（脚本 `.tmp/r5_real_langs.py`，证据同文件 `other_languages`）：en / ja / fr / de / es 各测“用错词造句 + 对话工坊生成”真实调用，全部返回对应语种、文字系统正确（ja 含假名；其余为拉丁字母且无假名/谚文）；样本如 fr `Je vais à la bibliothèque pour lire.`、de `Ich gehe heute in die Bibliothek.`、es `Voy a la biblioteca por la tarde.`、ja `図書館で本を読みます。`、en `I read books in the library.`。说明：fr/de/es 的停用词启发式对“目标语言停用词=0 且英语停用词≥2 且词数≥4”的整句英语判定为串语；真实回归仅覆盖上述两项能力，并非六语种×全部能力×全部页面的完整矩阵。
3. **根因修复已落盘**：
   - `app/modules/ai/languages.py`：`normalize("")` 不再默认 `en`，明确报错不回退；`app/modules/ai/schemas.py`、`assistant.py`、`service.py` 各入口默认 `lang` 由 `"en"` 改为 `""`，缺失语种返回 400 中文提示。
   - `app/modules/ai/lang_guard.py`（新增）：目标语种文字系统校验。ko 必须含谚文且不得含假名/用中文或拉丁文本冒充；ja 必须含假名或短汉字（无假名长中文句拦截）且不得含韩文；en/fr/de/es 不得含假名/韩文、中文不能多于拉丁字母，fr/de/es 增加英语停用词启发式。`complete_json_checked` 用于 chat / dialogue_generate / dialogue_evaluate / reading_generate，不合格带纠正指令重试一次，仍不合格抛 `LLMError(code="wrong_language", HTTP 502)` 中文提示且不落库、不返回错语种；ai-chat 回复串语种先纠正重试一次，仍错抛 `AIChatError(wrong_language)` 并回滚刚写入的用户消息；assistant 四个任务生成后同样校验（不写 `ai_cache`）。
   - `app/modules/aichat/service.py`：`send_message` 的 `lang` 默认值由 `"en"` 改为 `""`，空/不支持语种走明确 `unsupported_language` 中文错误，不再静默按英语作答。
   - 前端共享运行时 `web/framework/ai/ai-profile.js`：加载时同步 `GET /api/learning/profile`，以 `learning_language` 为唯一权威语种覆盖页面声明的 `DSAI_PAGE.lang`；档案缺失、读取失败或语种不支持时构建 `unsupported` profile；不再 `|| packs.en` 静默回退英语。`web/framework/ai/ai-app.js`：`L.unsupported` 时渲染“不支持当前学习语种/无法读取学习档案”的中文阻断卡片且 boot 直接返回、不调用任何 AI 接口；页面声明语种与学习档案不一致时自动跟随档案并显示提示条。因此 `ai-module.html` 虽内联 `DSAI_PAGE en`，运行时实际语种由学习档案决定（ko 即韩语），不再写死英语/日语。
   - `web/ai-chat.html`：`currentLangCode()` 改为读取脚本启动时同步从 `/api/learning/profile` 得到的 `LANG_STATE`（唯一权威源）；档案缺失/读取失败/不支持语种时 boot 显示明确中文阻断横幅，不发请求、不回退英语。
4. **自动化测试**：`tests/test_ai_r3.py` 7/7 通过（`.venv/Scripts/python.exe -m unittest tests.test_ai_r3`，最后运行 2026-12-18 17:31 左右，结果 `Ran 7 tests ... OK`）。为适配“目标语种输出校验”，mock 模型按请求语种返回对应语言（en/ja/ko/fr/de/es）的 reply/opening/corrected/title/造句等本地化样本；不支持语种断言由旧 422 改为明确的 400 中文提示。测试覆盖：发行版干净用户环境（DSH 环境变量与假凭据文件存在也绝不使用）、保存/换 Key/清 Key/掩码、测试连接及 401/402/429/500/超时/网络/坏 JSON 中文提示、ai-chat 六语种与 ai/assistant 四任务、附件/联网搜索/上下文、六语种全能力 mock。
5. **无 Key 降级与发行隔离**：沿用并保留 R3 实现（`app/infra/llm.py`、`aichat/service.py`）：`release_mode()`（`sys.frozen` 或 `DEEPSPACE_RELEASE=1`）下不读取 DSH 凭据/环境变量，无用户 Key 时返回明确中文引导；测试环境无用户 Key 才回退测试通道；非 AI 功能不经过 AI 入口。该路径由 `tests.test_ai_r3` 发行模式用例验证（本次仅跑自动化，未重新截图 UI）。

### 未完成 / 未实测 / 风险（如实列明）
1. **M9 学习助手四个按钮前端（换一篇更简单的 / 解释这句 / 用我的错词造句 / 为什么错）尚未接入页面**：后端 `/api/ai/assistant/*` 已真实可用并经韩语等真实模型验证，但页面上未展示按钮，不属于“已交付入口”；按“未开放”处理（无假按钮、无占位）。这是 R3 验收第 4 条未闭合项，**不能宣称全部 AI 能力前端已完善**。
2. **前端改动仅做语法检查（`node --check` 通过），本次收尾未重新跑浏览器端到端 UI 截图**：`ai-profile.js` 同步 XHR 读取学习档案→覆盖 `ai-module.html` 语种、`ai-chat.html` 阻断横幅、页面声明与档案不一致提示条均为代码落盘+静态检查，未在浏览器中逐页实测；`ai-chat.html` 里 `LANG_STATE` 的失败分支（档案读不到/不支持语种）也未经页面实测。
3. **语种校验覆盖边界**：句式讲解（`reading/explain`）的 `example`/引文、ai-chat 的联网搜索结果摘要、`_opening_for` 角色扮演开场白未走严格重试（开场白串语种时丢弃模型结果退回本语种本地模板）；fr/de/es 短句（<4 词或恰好与英语同形）与仅 1 个英语停用词的英语整句无法可靠识别；ja 全汉字短句（≤9 个汉字）可能无法区分中文；上述启发式属尽力拦截，不保证 100%。
4. **真实模型回归范围**：韩语覆盖 7 条业务链路（造句/工坊生成/会话+聊天/阅读生成/句式讲解/工坊评判/ai-chat 回复）；en/ja/fr/de/es 仅真实调用“造句 + 工坊生成”各 1 次，未逐能力、逐页面再测；未测用户自配第三方 Key 的真实上游（真实回归走的是测试通道 deepseek-account，用户自配路径只有 mock 自动化证据）。
5. **R3 遗留**：用户首次配置自己 Key 的真实发行包（PyInstaller dist）端到端实测与截图、六语种真实入口逐页 UI 回归（ja-ai/fr-ai/ko-ai/de/es/ai-module/ai-chat）未在收尾时重新执行；R3 完整报告未单独成文，以本报告与 `tests/test_ai_r3.py`、`docs/handoffs/ai-R5-real-evidence.json` 为准。此前群内已通报由全局层/各语种负责的入口（ko-word/grammar/reading 左栏 AI 入口、语种专属页接入共享 AI）不在本次 AI 运行时修改范围内。
6. 无开发者凭据的发行干净环境真实调用证据：本次真实回归运行在 `DEEPSPACE_RELEASE=0` 测试通道，**不是**“零 DSH 凭据 + 用户自配 Key 真实上游”实测；发行隔离仅有自动化 mock 测试证据，不能声称发行包真实调用已实测通过。
