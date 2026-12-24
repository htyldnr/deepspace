# DeepSpace · 深空

**面向多语种学习者的本地优先智能学习空间** · Windows x64

DeepSpace 将词汇、语法、阅读、听说训练与 AI 辅助整合为连贯的学习路径，覆盖英语、日语、韩语、法语、德语与西班牙语。从语境中理解一个词，在阅读中积累表达，再通过复习与输出巩固所学，让每一次学习都有迹可循。

## 产品理念

- **语境驱动**：词语、例句、阅读与真实表达相互关联，让语言学习不止于孤立记忆。
- **因语制宜**：尊重不同语言的书写系统、语音规律与表达习惯，为每种语言提供适配的学习体验。
- **本地优先**：学习记录与个人内容保存在本机，支持完整迁移与备份，不以云端账户作为使用前提。
- **智能辅助**：将 AI 融入阅读解析、情景对话与口语复盘，辅助理解与练习，同时明确标注能力边界。

## 反馈与联系

使用中遇到问题、发现内容错误或有改进建议，欢迎发邮件到：**[deepspacesuper@163.com](mailto:deepspacesuper@163.com)**。

为便于定位问题，邮件中请尽量注明：

- DeepSpace 版本号与 Windows 版本；
- 问题类型（安装/更新、启动、功能异常、内容错误、发音听辨或建议）；
- 复现步骤、期望结果与实际结果；
- 如有截图或报错日志，可一并附上。

请勿发送密码、API Key、证件信息或未获授权的他人录音等敏感内容。

## 功能概览

- **首次引导**：第一次打开根据系统语言推荐界面语言，选择学习语种、学习目标、当前水平；之后可在左下角「全局设置」里随时修改。
- **多语种学习空间**：为英语、日语、韩语、法语、德语与西班牙语分别构建适配的学习界面与内容体系，涵盖文字与发音入门、核心词汇、场景表达、语法要点及学习方法。各语种既保持统一的学习流程，也保留符合自身语言特点的交互方式。
- **英语模块**：
  - 单词（`/word-module.html`）：词卡学习、复习、自由练习、词形变化、点词查词、近义词/短语/例句。
  - 语法与音标（`/grammar-module.html`）：分阶段语法讲解与练习、48 个英式音标及真人/合成音频。
  - AI 学习（`/ai-module.html` 及六语种入口）：英语、日语、韩语、法语、德语、西班牙语的 AI 对话与阅读；情景/剧本多角色对话、语音输入与朗读、点词查词、句子解析、悬停同步高亮、朗读进度高亮。
  - 口语教练：自然角色对话（不逐轮打断评分），保存录音证据，结束后生成个性化复盘讲义与原音回放。表达由文本反馈；口语结束后另用本地模型对录音做**发音听辨参考**（英/日/韩/法/德/西），逐词标出听出的音与转写预期的差异、提供原音与示范跟读。该参考分是模型听辨匹配度，不是专业发音认证；无录音、静音或纯文字轮不出分。
  - AI 对话（`/ai-chat.html`）：用户自选模型 / Base URL / API Key 的通用聊天窗口，对话历史保存在本机。
- **全局设置**（左下角按钮）：界面语言、学习语种/目标/水平、主题、朗读输出设备、麦克风输入、全局语速、扬声器/耳机分档音量与限幅保护、多语种朗读（六语种各自角色音色、语气、音高、语速、分饰多角）、备份与迁移。
- **分层多语种语音**：默认 Edge 神经语音（自然音质，在线），点词等短句可走纯 CPU 的 Supertonic 3 本机神经快档（离线、缓存，Edge 失败时自动回退）；两种引擎均支持英/日/韩/法/德/西六语种角色区分。
- **数据与备份**：所有数据位于程序根目录第一级 `data/`；全局设置中可开启「自动备份」（默认关闭），选择目录后定期打包核心数据为 zip；直接拷贝整个 `data/` 到新设备即可迁移。
- **动态端口**：桌面端自动选择空闲端口（优先 8000，被占用则自动换端口），不会与别的程序冲突。

## 开发运行

环境：Windows 10/11 x64，Python 3.12+，[uv](https://github.com/astral-sh/uv)。

```powershell
uv sync
.\.venv\Scripts\python.exe .\desktop.py      # 桌面窗口方式启动
# 或浏览器方式
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

首次运行前需要准备运行资源（体积较大，不存入 Git，运行时直接读 `data/`）：

- `data/ecdict/stardict.db`：ECDICT 离线词典库（单词查询、词形变化）。
- `data/models/vosk-model-small-en-us-0.15/`：Vosk 小模型（英语语音输入）。
- `resources/tts/model/` 与 `resources/tts/vendor/`：Supertonic 3 int8 离线神经语音模型与 vendored sherpa-onnx CPU 运行时（约 170 MB，不进 Git；缺失时本机神经快档不可用，在线朗读不受影响）。获取方式、六语种适配、口语能力边界见 [`docs/语音朗读与口语.md`](docs/语音朗读与口语.md)。
- `resources/pronunciation/models/` 与 `resources/pronunciation/vendor/`：口语复盘的本地声学听辨模型（三个 ONNX 权重约 1.9 GB）及随包运行时（约 533 MB，不进 Git）；缺失时对应语种明确显示“本轮不评分”。无需 GPU，也无需安装 Torch。
- `seed_data/deepspace.db`：仓库中提供的干净初始库（词库、语法库、音标内容），首次启动会自动复制到 `data/deepspace.db`。

> 应用的所有用户数据（`data/`）、虚拟环境（`.venv/`）、测试临时目录（`.tmp/`）均被 `.gitignore` 忽略。AI 服务的 API Key 只保存在本机 `data/aichat.json`，不会提交到仓库。

## 目录结构

```
app/
  core/        配置（动态路径/端口/初始库）、数据库迁移、系统页面路由
  infra/       语音合成（Edge / Supertonic / SAPI）、语音识别（Vosk）、大模型适配
  modules/     word / grammar / ai / aichat / voice / learning / study 业务模块
  studay/      学习日历等历史模块
web/           静态前端页面（welcome / hub / lang/* 独立语种页 / word-module / grammar-module / ai-module / ai-chat）
migrations/    SQL 迁移
scripts/       数据导入与发行构建脚本
packaging/     PyInstaller 与 Inno Setup 打包配置
resources/      离线 TTS 与发音听辨模型/运行时/许可（大文件不进 Git，发行时随包）
seed_data/     初始数据库
data/          运行数据目录（运行后生成，不入库）
```

## 发行构建

详见 `docs/发行与迁移.md`。简要步骤：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build_release.ps1
# 已安装 Inno Setup 6 时生成安装程序：
powershell -ExecutionPolicy Bypass -File scripts\build_release.ps1 -Installer
```

## GitHub 仓库与发布

- 私有开发仓库：`htyldnr/deepspace-private`（本地远端 `origin`）—— 日常开发、测试代码、实验分支都推到这里。
- 公开正式仓库：`htyldnr/deepspace`（本地远端 `public`）—— 只发布经过验证的正式版本，`main` 上每个提交对应一个 `v<版本号>` 标签。

日常提交只推私有仓库 `git push origin HEAD`；正式发布时先提交并推送私有仓库，再运行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\publish_public.ps1
```

发布脚本以当前已提交的 `HEAD` 生成干净快照（不携带私有仓库历史、运行数据和缓存），追加提交到公开仓库 `main` 并打标签。完整流程与注意事项见 `docs/GitHub发布流程.md`。

## 在线更新检测

- “全局设置 → 检测更新”只读取公开仓库随正式版本发布的静态清单 `update/stable/feed.json`，不会上传学习数据，也不会自动下载或安装程序。
- 正常通过 `main.py` / `desktop.py` 启动时，未设置环境变量会自动通过 GitHub Contents API 直接读取 `main` 分支的 `update/stable/feed.json`（`Accept: application/vnd.github.raw+json`）；主源不可达时依次回退到 `raw.githubusercontent.com`、`cdn.jsdelivr.net`、`fastly.jsdelivr.net` 上的同一公开清单，并在结果中提示使用了备用源。可用 `DEEPSPACE_UPDATE_FEED_URL` 覆盖为自己的 HTTPS 源（覆盖后不会回退到官方镜像），显式设为空值可关闭在线检测。
- 当前正式版为 **v1.0.6**（Windows x64）：安装包与校验信息见 [GitHub Releases](https://github.com/htyldnr/deepspace/releases/tag/v1.0.6)。安装包较大，请走 Release 页面下载，不要从源码快照或 Git 历史中获取。
- 更新检测只负责提示版本和展示发布说明/安装包信息，**不会自动下载、执行或安装**。请先核对下载文件的 SHA-256，按应用内提示备份并验证学习数据，再手动运行安装包。清单格式、签名边界和发布步骤见 `docs/更新发布与备份格式规范.md` 与 `docs/GitHub发布流程.md`。

## 许可与素材

- 本仓库当前未附带 `LICENSE` 文件：源码公开可见，但不代表已授予复制、修改或再分发许可；如需开源复用，请由发布方选定许可证后补充。
- 英语词书中的补充词组：随包种子 `scripts/phrase_seed/en.json` 共 4260 条，其中 4230 条选目改编自 [2ndLA/english-phrases](https://github.com/2ndLA/english-phrases)（CC BY-SA 4.0）并只取本地 ECDICT 精确匹配的中文释义、音标，另有 30 条 DeepSpace 原创日常整句。上游署名、许可全文、固定版本及改动说明见 `scripts/phrases/2ndLA/`；对外再分发衍生词组数据时须遵守 CC BY-SA 4.0 的署名与相同方式共享要求。维护与覆盖范围见 `docs/词组覆盖与维护.md`。
- 部分词组的英文释义、英文例句与近义词来自 [Free Dictionary API](https://api.dictionaryapi.dev/) 所取用的 [English Wiktionary](https://en.wiktionary.org/) 内容，按 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 使用并保存在 `scripts/phrase_details/en.json`；改动仅为摘取并结构化定义、例句与近义词。原例句没有可靠中文翻译时留空并标注为英文释义，不冒充中译；对外再分发这部分内容须保留署名并遵守相同方式共享要求。不是所有词组都有上游拓展条目，没有的词组仍可点读、学习与复习。
- 音标音频来源与授权见 `web/audio/ipa/CREDITS.md`。
- 离线语音：Supertonic 3 模型权重为 CreativeML Open RAIL-M（许可文本见 `resources/tts/model/LICENSE`），sherpa-onnx 运行时为 Apache-2.0（许可随 `resources/tts/vendor/sherpa_onnx-2.0.4.dist-info/licenses/LICENSE`）。
- 发音听辨参考：`resources/pronunciation/licenses/` 保留了日语 TylorShine/wavlm-base-plus-hiragana-ctc（CC-BY-SA-3.0）、韩语 Kkonjeong/wav2vec2-base-korean 模型卡（标注 Apache-2.0）、英/法/德/西共享的 `facebook/wav2vec2-lv-60-espeak-cv-ft` 模型卡（标注 Apache-2.0）、phonemizer-fork（GPL-3.0）、pyopenjtalk-plus（MIT）与 onnxruntime 的许可文本。对外再分发前仍须由发布方复核各模型权重及 GPL 组件随包分发的义务。本项目“听辨参考分”只是模型输出匹配度，不宣称考试级或临床级准确性。
