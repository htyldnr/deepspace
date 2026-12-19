# R3 AI 接入与功能完善报告（收尾摘要）

完整问题分析、改动与证据见同目录 `ai-R5-report.md` 与 `ai-R5-real-evidence.json`；本文件仅留索引，避免重复。

## 已落盘且经自动化测试验证（tests/test_ai_r3.py，7/7 OK）
- 用户自配 API Key：应用内「AI 接入设置」弹窗（填/换/清 Key、服务商预设、Base URL、模型、温度、系统提示词）；`PUT/GET /api/aichat/config`、`POST /api/aichat/config/test`；保存到本机 `data/aichat.json`，接口/页面只回显 `api_key_mask`，错误文本替换 Key，无日志打印完整 Key。
- 测试与发行分离：`app/infra/llm.py` 用户 Key 优先；发行模式（frozen 或 DEEPSPACE_RELEASE=1）忽略 DSH 凭据/环境变量，无用户 Key 报明确中文引导；测试环境无用户 Key 才用测试通道；不硬编码密钥。由发行模式 mock 测试验证。
- 错误中文提示：未填 Key、401 Key 无效、402 余额不足、429 限流、5xx 上游、超时、网络、坏 JSON 均有明确提示；ai-chat 失败回滚不残留用户消息；非 AI 功能不依赖 AI。由 mock 测试验证。
- AI 助手/工坊/阅读/朗读（ai 模块）与 ai-chat 附件/联网搜索/单词范围：mock 自动化测试覆盖；真实模型本次完成韩语 7 链路 + 其他五语种×2 能力回归（见 R5 证据）。
- 六语种后端：`app/modules/ai/languages.py`、`languages_more.py` 支持 en/ja/ko/fr/de/es，规范化缺省不再回落英语；目标语种输出守卫 `lang_guard.py` 已接入。

## 未完成 / 未实测（不得视为 R3 全部达标）
- M9 学习助手四个按钮前端未接入页面（后端可用，页面未展示、无假按钮）。
- 发行包（PyInstaller dist）在真实干净 Windows 用户环境下用“用户自配真实上游 Key”完成首次配置→测试连接→各 AI 能力真实调用成功的截图/命令证据尚未形成；现有真实调用全部经测试通道（deepseek-account）完成，发行隔离仅自动化 mock 证据。
- 前端 `ai-profile.js`/`ai-app.js`/`ai-chat.html` 语种跟随与阻断卡片本次仅 `node --check` 静态检查，未重新浏览器逐页回归。
- 六语种×全部 AI 能力×全部入口的完整真实矩阵、语种专属页由各语种负责的回归未全部实测。
