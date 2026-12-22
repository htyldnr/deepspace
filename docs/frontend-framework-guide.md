# 深空前段框架与语种开发手册（全量模块规格与最终施工版）

> 版本：4.2（最终开发版 · 明确共享边界、模块独立、语种接入；第 16 章为彩蛋 UI 专章，第 17 章为多窗口并行开发与避坑契约；Logo 动效后续独立处理）  
> 日期：2026-12-18  
> 对应代码：英语单词模块重构后的工作区（基于 `dc06bf1`，未提交、未打包）  
> 适用范围：准备新增或迁移一个语种的前端、内容、测试开发人员。

> **2026-12-19 当前实现（AI 资源 r53，外壳收尾 r54）：** 重型独立 `ai-workbench.js/css` 已删除退役。七个 AI 入口继续只加载原持久深空壳 `ai-shell.js` + 旧助手 `ai-app.js`（`?legacy=1` 可回到纯旧助手），并由 `ai-studio.js/css` 在**原有 AI 内容区内部**渐进接管：单一自然语言 AI 对话、真实成果书架、普通连续双栏阅读器、可独立开口的对话演练和可收起「AI 对你的了解」。它不是新 window，不新增侧栏，不改变外层学习 rail。未接入/无 Key 时只走原 `/api/aichat` 配置入口，不伪造回答或文章；阅读使用真实 `/api/ai/workbench/artifacts` 数据，朗读复用 `DSVoice`。旧 `ai-insight.js` 仍作为 legacy 的轻量画像卡片，studio 模式下由 `DSAIStudio.active` 防重复启动。外壳资源为 `20261219-r54`，并透传显式 `?legacy=1`；`/static/*.js|css` 带 `Cache-Control: no-cache, must-revalidate`，`.html` 带 `no-store`，防止旧德语等入口缓存回归。详见 `docs/ai-workbench.md` 顶部当前章。

## 0. 先看结论：现在能做什么，不能做什么

### 0.0 4.0 最终开发版：开发前先记住三句话

1. **不是所有东西都要公用，也不是每个语种都要重写一套。** 判据是“语义和规则是否真的相同”：同语义、同状态机的业务内核与基础组件只维护一份；语言相关规则、内容教材、模块特有交互、服务端领域逻辑各自拥有。
2. **共享框架提供能力、约束和基础设施，不替开发者做语言决策。** 语言包/内容包/少量模块视图扩展可以按语种新增，不应该为了“纯配置”把词典、语法、评分规则硬塞进一个万能 JSON。
3. **文档是施工契约与验收基线，不是“已经实现”的证明。** 每接一个语种，以该语种的 adapter、真实内容、可复现测试、深浅/桌面/窄屏截图和诚实能力矩阵交付；未实现/未验证只能标待办。最终共享边界与接语种流程见 **第 15 章（先读）**，第 1–14 章是单词参考实现与各模块功能规格。

### 0.1 共享/不共享速查（最终口径）

| 归属 | 应该共享 | 不应该强行共享 | 决策规则 |
|---|---|---|---|
| 应用基础 | 路由/生命周期/错误模型/主题切换/设置存储/i18n 机制/Toast/Dialog/焦点/加载空错态/API 客户端/日志与测试工具 | 营销原型页的特殊演示、语言原生装饰与图案、只服务单一模块的实验性布局 | 两个以上模块出现同语义需求才上升为公共组件；不要因外观像就抽象 |
| 学习业务 | 单词状态机与选词/复习算法、语法答题引擎（choice/fill/order 公共判定/会话/FSRS）、阅读交互状态机、通用步骤进度/防重复提交 | 各模块内容 schema 的学科解释、语言特例评分、AI 对话/通用聊天各自的会话业务 | 同状态机共享；语言差异走明确 adapter 钩子；独立产品保留自己业务边界 |
| 界面 | 壳（仅学习类页面统一）、按钮/输入/Radio/Progress/AudioButton 等基础组件、主题 semantic tokens | 每语种一套 CSS/HTML；每模块一套重复按钮；把通用聊天改造成教师界面 | 颜色只走 tokens；模块私有不强行复用；语种差异通过变量、字体栈和可选渲染器 |
| 语言 | locale/语言检测/动态消息/日期数字 API/字体回退基础设施、输入法组合事件处理、grapheme/cursor 工具 | 把界面语言与学习语种混成一个开关；用一个英语正则或空格分词服务全部语言；所有语种共用一套音色/罗马字 | 语言能力显式声明；不支持的能力必须可降级并解释；新语种可独立扩展规则 |
| 内容/教材 | 内容 schema/导入器/校验器/来源与许可字段/版本/书课关联结构/发布缓存 | 词表、语法讲解正文、例句、翻译、音频文件、语种文化皮肤、未审 AI 文案 | 内容与代码分离；逐书逐课校验；缺失/候选/已审三态，不编造、不冒充 |
| 后端 | HTTP 框架、认证/错误映射、数据库迁移与事务工具、通用 LLM/STT/TTS 提供商适配与用量、备份引擎/取消与超时模式 | 各领域表结构（单词/语法/教师会话/通用聊天/日历）、模块提示词与输出 schema、评分维度、课程规则、缓存策略 | 基础设施共享；领域 service 各自拥有；禁止一个万能 `content` 表糊弄所有模块 |
| 存储/运维 | 命名空间约定、schemaVersion、迁移/回滚、导出加密、原子写、健康检查、自动化流水线 | 统一把所有状态塞进一个全局 store；强行共用同一缓存 key/音频 key | 数据所有权清晰：全局设置仅全局项，模块设置和进度由模块拥有，可用同一存储引擎 |

> **一句话：先分“同语义的公共能力 / 模块自己的业务 / 语言自己的规则 / 内容自己的数据”，再决定复用。过度共享和重复造轮子同样都是缺陷。**

这份手册不再只讲目录和原则，而是按“数据 → 核心 → 适配器 → 页面 → 输入 → 存储 → 验证”的顺序写清每个模块的输入、输出、内部逻辑和边界条件。

但必须先把现状说死，否则照着做一定出错：

| 能力 | 现状 | 能否直接用于新语种 |
| --- | --- | --- |
| 语言适配器注册表、事件、工具 | 已实现并有单测 | 可以 |
| 单词学习引擎（每日选词、掌握、错题、FSRS 结构） | 已实现并有 6 项单测 | 可以，规则唯一 |
| 英语音标转换、分词、答案规范化 | 已集中在 `languages/en.js` | 仅作范例，其他语言要自己实现 |
| 英语单词页（总词表/详情/今日卡包/学习/复习/随机/近期/自由/拼写/设置） | 可运行，已做真实浏览器回归 | **只对英语成立** |
| 将 `word-page.js` 原样复制并只加 `ja.js` | **不允许** | 会复制出第二个英语假设的页面和一套新 bug |
| 英语语法、AI 对话、听力 | 仍是原独立页面，未接入此框架；完整行为与多语种目标规格见第 13、14 章 | 否 |
| AI 阅读 | 旧英语独立页 `web/ai-module.html` 可运行；完整行为、目标契约与迁移步骤见第 10 章。**尚未迁入新框架，也没有多语种新实现。** | 否 |
| 通用 AI 聊天 | `web/ai-chat.html` 独立产品，自定义 OpenAI 兼容模型、附件、联网搜索；与英语教师不是同一模块。见第 14.5 节 | 否 |
| 学习日历/学习档案/首次引导 | `web/study-calendar.html`、`/api/learning/*`、`/api/study/*` 存在；**首次引导前端向导并不存在，Hub 是静态原型**，见第 12 章 | 否 |
| 全局设置、主题、语音服务 | `DSShared`/`DSVoice` 已有成熟运行时，未成为框架服务；多语言 i18n 运行时文件不存在。见第 12 章 | 部分运行时可用，不能直接当多语种完成 |
| 日/韩/法/德/西完整页面 | 本轮没有交付；之前的实验页已撤回 | 否 |

> **3.0 版新增的关键审计结论（先读）：** 仅靠 2.1 版手册不能重建“现在英语程序的所有功能”，更不能保证其他语种自动获得这些功能。原因是：(1) 新代码框架实际只落了英语单词页，语法/音标、AI 教师、通用聊天、学习日历、全局设置/语音仍是独立旧实现；(2) 2.1 版只有单词页详规与 AI 阅读规格，没有其余模块的目标状态机、数据契约、逐语种规则和验收门；(3) 旧英语自身存在硬编码英语/中文、i18n 缺失、接口与存储割裂、部分界面被隐藏等欠账。本版第 11–15 章补齐功能账本、剩余模块规格、目标模板边界与可执行迁移门禁。**这些章节是规格与现状账本，不等于相应新模块已经实现。**

**因此“开发一个语种”分两种任务：**

- **任务 A：在现有英语页面上继续加功能。** 按本手册第 3～6 节修改唯一落点，再跑回归。
- **任务 B：真正新增一个语种。** 先按第 2 章阶段 3 与第 4 章写适配器并补单测，再完成第 2 章阶段 4 列出的“页面控制器去英语化清单”，最后按第 2 章阶段 6、9 与第 5～6 章逐项验收。**只新增适配器文件不够，现状下新语种不能自动达到英语完整度。**

---

## 第一部分：单词模块参考实现（第 1–9 章）

> 这部分记录英语单词页已落地/正在抽离的实现细节，其他语种和模块可以参考其工程约束，但**不要把单词页的类名、存储键或英语分词实现当成全站公共接口**。全站分层与接语种方法看第 15 章。

## 1. 模块依赖与一次页面生命周期的全貌

```text
浏览器
  │
  ├─ web/word-module.html（壳：只有语义容器、主题初始化、加载顺序）
  │     ├─ framework/theme/tokens.css      设计变量
  │     ├─ framework/styles/word.css       全部公共外观与响应式
  │     ├─ framework/core/deepspace-core.js   无 DOM、无语种名
  │     ├─ framework/languages/en.js          英语唯一差异包
  │     └─ framework/pages/word-page.js      页面控制器（当前仅英语）
  │
  ├─ DSShared（web/ds-shared.js）          主题、设备、朗读、开包动画偏好等全局服务
  ├─ DSVoice（若存在）                      发音服务；不存在时走 /api/word-module/speak 或 SpeechSynthesis
  └─ /api/word-module/...                  英语单词模块后端（仅英语）

加载结果：
window.DSFramework.languages.get('en') → LANG
FW.wordEngine.create({ words, today, dayShift }) → WORD_ENGINE
```

一次访问的时序：

```text
加载脚本 → 读取 LANG → store=loadStore() → IIFE: await bootServer() → initApp()
initApp: applyTheme → 窄屏默认收侧栏 → 校验/补建当前词书进度 →（today 则 enterToday）→ render()
用户操作 → 事件委托 → 修改 store/session → save()/pushSettings()/applyAnswer API → render 或稳态局部刷新
```

约束：

1. `deepspace-core.js` 不出现英语、书名、DOM 查询、`localStorage` 具体业务键。
2. `word.css` 只依赖 token 与语义 class，不写 `if(lang)` 或按语种覆盖的补丁。
3. 控制器通过 `LANG` 取差异，不直接写 `if(code==='ja')`。
4. 只有 `en.js` 可出现英语字母表、英语音标规则、英语大小写规范化、`en-US` 语音区域。

---

## 2. 从开始到结束：新增语种的 10 个阶段

每个阶段有输入、产物、退出门禁。后一阶段不得在前一阶段门禁未过时假装完成。

### 阶段 0：范围与基线冻结

- 记录当前提交、改动文件、数据库/词库校验和。
- **并行开发按第 17 章执行：** 多窗口可以同时开发不同语种，但必须按 `web/framework/ownership.json` 做路径归属：语种窗口只写本语种文件，共享层/后端/全局设置/清单只由主窗口（集成者）串行修改。当前工作树未提交时不要擅自建分支、切分支或用 `git stash/checkout/reset` 保护现状。
- 确认本阶段交付哪些页面。若是单词页，必须包含：选书、总词表、词详情、今日学习（卡包/学习/巩固/完成）、复习、近期、随机、自由练习、拼写、设置、错题。
- **门禁：** 有一张“本次交付/不交付”表；不把实验页面或旧代码算进成果。

### 阶段 1：课程与内容清单（不写 UI）

每本书建立不可变的 `bookId`（ASCII、小写、稳定，如 `ja-n5-core`），并提供：

| 字段 | 说明 | 禁止事项 |
| --- | --- | --- |
| `id` | 稳定主键，进度按它分桶 | 改名会让旧进度丢失 |
| `name/desc` | 作者定义的书名与说明 | 不把机构名/等级当已获授权 |
| `language` | 与入口 `data-lang` 一致 | 一个包混装多语种词条 |
| `source` | 上游名称、版本、URL/文件、校验和 | “网上找的”不算来源 |
| `license` | 许可证与义务（署名/传染/非商业等） | 不把 GPL/非商业素材标成自有 |
| `verification` | 已逐条校验/机检/未校验及日期 | 不把脚本转换成功写成人工校验 |
| `units` | 单元、课次、顺序、可选标签 | 不伪造教材课次对应 |
| `focus` | 课程侧重：语法大纲、发音重点、短语/阅读话题、AI/练习重点及来源状态 | 不能只换词表却宣称切换了课程 |

**产物：** `docs/` 下的内容清单与许可清单，或后端可读 manifest。  
**门禁：** 每个 `bookId` 有来源/许可/校验状态；缺失内容有明确 `missing/pending` 标记，不补假数据。

### 阶段 2：词条数据契约与导入校验

推荐的新语种规范词条（逻辑模型；当前旧接口需映射到它）：

```json
{
  "id": "ja-ocha",
  "bookId": "ja-n5-core",
  "headword": "おちゃ",
  "display": "おちゃ",
  "roman": "ocha",
  "readings": [{ "kind": "kana", "value": "おちゃ" }],
  "levels": ["N5"],
  "senses": [
    { "pos": "noun", "order": 1, "glossZh": "茶", "definitionTarget": "茶を入れた飲み物" }
  ],
  "forms": [{ "kind": "plain", "label": "辞书形", "value": "おちゃ" }],
  "examples": [{ "target": "おちゃを飲みます。", "translationZh": "喝茶。", "source": "authored", "verified": true }],
  "phrases": [{ "target": "おちゃをどうぞ", "translationZh": "请喝茶。" }],
  "tags": ["饮食与点单"],
  "provenance": { "source": "手工撰写", "license": "项目原创", "checkedAt": "2026-12-17" }
}
```

强制规则：

1. 主键唯一；词目显示文本与判等文本分离，避免把“例句高亮”“拼写答案”“查词键”混成一个字段。
2. 每个义项有独立 `pos` 与顺序；`senses[0].glossZh` 是列表摘要，但翻译练习正确答案必须来自同一份判题规范，不能列表显示 A、选项判 B。
3. `forms` 必须是已核对的词形；**禁止把规则猜测写成事实**。英语现有 `forms.generated` 只是旧辅助，不得冒充词典校验结果。
4. 例句缺译文时数据层保留 `missing/pending`，界面**不堆空占位**：可选板块（近义词、短语、音调、活用等）没有合法数据就整个板块不渲染；不适用时只给一句客观说明；核心能力缺失必须明确提示/禁用或提供替代，不能伪造。不要复制原句或机器翻译后假装人工校对。
5. 读音/音标没有时不得用罗马字冒充音标；数据仍标明缺失。可选字段的界面呈现遵守上一条“无数据不显示空壳”，核心读音/拼写能力缺失则明示或禁用。法语 `f/le/la` 这类语法标签应放 `gender/article`，不要塞进 `roman`。
6. 文本统一 Unicode NFC；中文释义、目标语例句、短语、标签分别校验字符集/长度/重复。
7. 校验脚本至少检查：必填、唯一、枚举、孤立引用、同形异义、空串、控制字符、长度、重复短语、例句是否真的含词目或已登记词形、许可字段完整。

**当前英语接口映射（很重要）：**

- 在线后端 `bootstrap()` 返回 `{books, words, extras, states, ...}`，控制器把 `words[bookId]` 覆盖到 `RAW`，`extras` 覆盖到 `EXTRAS`。
- `RAW[id]` 每行是 `[w, uk, meaning, posCode, lv]`；`allWords(id)` 转成 `{w,uk,us,m,pos,lv,extra}`。
- `EXTRAS[词目]` 支持：`{uk,us,means:[[词性标签,释义]],ex:[[目标句,译文]],ph:[[短语,释义]],syn:[[词性,释义,同义词串]],forms?}`。
- `EXTRAS` 目前以词目字符串为键，跨书同形词会冲突；新语种/多书同形必须先改为 `bookId + wordId`。
- 当前 `wordCardHTML` 只读上述结构。新规范数据必须转换到页面能消费的结构，或同步重构控制器；不能两边字段名各写各的以为能通。

**门禁：** 导入 0 错误；每类字段有计数；缺失项有清单；抽检真实条目与来源一致。不得用合成词库跑通就宣称真实书籍完成。

### 阶段 3：实现语言适配器 `web/framework/languages/<code>.js`

模板（**这是目标契约；实际接线情况见第 4.1、4.2 节，不要以为写全对象就自动生效**）：

```js
(function (root, factory) {
  var adapter = factory();
  if (typeof module === 'object' && module.exports) module.exports = adapter;
  if (root && root.DSFramework) root.DSFramework.languages.register('ja', adapter);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // 只放日语规则：POS 到本语种教学标签的映射、字符规范化、输入是否等价、读音标签、语音区域、分词/查词等
  return {
    language: 'ja', displayName: '日本語', direction: 'ltr',
    labels: { /* 页面需要的全部可见文案；优先级高于硬编码中文 */ },
    pos: { labels: {noun:'名词',verb:'五段动词／一段动词等，由数据给出具体标签'}, colors: {noun:'var(--pos-noun)'}, order: ['noun','verb','adj'] },
    levels: { N5:1, N4:2, N3:3, N2:4, N1:5 },
    phonetics: { modes:['reading'], variants:[{key:'reading',tag:'ja-JP',short:'读音',speechLabel:'日语'}], toUS:function(p){return p;} },
    forms: { labels: [/* [字段键, 本语种标签] */], generated: function(){ return []; } },
    tokens: { variants:function(hw){ return new Set([hw]); }, tokenize:function(text){ /* 目标语分词，须保留原文 */ } },
    input: {
      nativeTextInput: true, overlay: true,
      normalize:function(s,opts){ /* NFC/大小写/可选浊音等，必须明确规则 */ },
      matches:function(input,target){ /* 与 normalize 一致的全词判等 */ },
      charEquals:function(a,b){ /* 单槽位比较，必须与长度/分段规则一致 */ },
      acceptsComposition:true
    },
    speech:{ defaultTag:'ja-JP', sentenceTag:'ja-JP' }
  };
});
```

适配器最小要求：

- 用唯一语种代码注册；重复注册会抛错。
- 不在适配器里保存学习进度、操作 DOM、发起网络请求。
- 规则必须写测试，尤其是分词、标点、大小写、变音符号、长音/促音、全半角、异体字。测试输入来自真实数据，不凭想象。
- 若目标语没有英语式 `forms.generated`，返回 `[]`，不要硬凑。

**门禁：** `node --check` 通过；新增适配器单测；对照真实词条打印规范化/判等/分词结果并人工抽检。

### 阶段 4：页面控制器参数化（当前新增语种前必须做的重构）

打开 `web/framework/pages/word-page.js` 前先知道：它目前虽读取 `LANG`，但还遗留大量英语假设。新增语种前逐项完成：

| 控制器现状 | 风险 | 必须改成 |
| --- | --- | --- |
| 文件内嵌 `BOOKS/RAW/EXTRAS` 示例英语数据 | 新语种离线模式混入英语词 | 示例数据移测试夹具；运行时只来自内容接口/适配器 |
| 大量中文硬编码按钮/说明/提示 | 新语种界面混杂或漏翻 | 抽 `labels/messages` 字典或统一 i18n；适配器供文案，组件只取 key |
| `STORE_KEY='ds-word-module-v6'` | 语种共享进度或迁移冲突 | 带语种/模块命名空间，如 `ds-fw-word-v1:<lang>`；写迁移方案 |
| `/api/word-module/...` 固定 | 新语种读写英语库 | API 加 `lang`/路由到对应模块，返回同一 DTO；或先做独立适配层 |
| `phonBtn/phonPairHTML/phonSeg` 硬编码 `en-GB/en-US/英/仅美` | 日/韩/法/德/西音标或读音显示错误 | 由 `LANG.phonetics.variants/modes` 驱动标签、区域与切换 |
| `openDetail`、`speakBtn`、拼写“听发音”固定 `en-US` | 用英语语音读外语 | 必须用 `LANG.speech.*` 或词条读音区域 |
| `openWordPop` 用 `^[^A-Za-z]+|[^A-Za-z]+$` 清洗并 `toLowerCase` | 吞掉日文/带重音词，查词键错误 | 适配器提供 `tokens.tokenize`、`input.lookupKey/normalize`；缓存键含 book/lang |
| `wordTokens` 把每个拉丁词包成可点、查英语词典 | 日文无法分词、虚词误查、法语教学假象 | 按适配器 token；仅可验证内容可点；查不到显示“未收录”，虚词不伪装词典结果 |
| `wordCardHTML/formsBlockHTML` 只认英语 `FORM_LABELS` 键（past/plural…） | 日语活用/韩语变格显示不出来 | 表单化为 `forms: [{label,value}]` 或适配器提供渲染模型；多义按 `senses[]` |
| `sessionOpts/spellHasError` 用 `pos` 与 `m`、按 UTF-16 下标比较 | 同形多义、组合字符、代理对、变音等判错 | 翻译正确答案取词条稳定 `senseId`；拼写槽按适配器 `input.graphemes()` 分段，或用可编辑输入框+归一化反馈 |
| `defaultUi` 里 `phonetic:'both', packAnim:true, spellPhon:true…` | UI 默认值是英语能力 | 通用 UI 偏好留 core；语言默认值放适配器；不得保存会破坏别语种的值 |
| `styles/word.css` 含英语专属资产/背景/卡包皮肤 | 换色后仍像英语 | 主题预设按语言 token 化；资产须有许可 |
| 文案写死“英 → 中”“逐字母拼写” | 对日/韩是事实错误 | 任务类型/方向/输入粒度由适配器声明并由组件渲染 |

**门禁：** 用 grep 证明控制器不再出现目标语以外的语种常量；至少做“伪语种/第二语种空壳”烟雾测试，确认只加注册能进入并正确取文案，不会回退英语或报 `undefined`。未完成此阶段就进入写日/韩页面，就是之前失败的根因。

### 阶段 5：主题、字体、排版与资源

- `tokens.css` 定义通用语义色；语种只在主题预设覆盖强调色、字体栈、卡片纹理等，不修改公共组件结构。
- 字体必须覆盖目标字符集（日文假名/汉字、韩文音节、越南/法语变音等），检查缺字方框与行高；字体许可要记录。
- 颜色不得是区分正确/错误的唯一手段：保留 ✓/✗、文字提示、`aria` 语义；深浅主题都要验对比度。
- 背景/卡包装饰不是核心逻辑，可先用中性样式上线；不得用未授权素材。

**门禁：** 目标字符在浅深主题、桌面/窄屏真实截图无豆腐块、截断、溢出。

### 阶段 6：真实键盘与系统 IME（高风险模块）

输入路径只能有一个：

```text
真实 <input> 接收原生键盘/系统输入法
   ├─ compositionstart → 标记 composing=true；不判题、不清空、不丢弃候选、不重渲染输入框
   ├─ input(isComposing) → 忽略
   ├─ compositionend → composing=false → 读取 input.value → adapter.normalize → 判等/反馈
   ├─ input(非组合) → 读取 input.value → 判等/反馈
   └─ Enter：已判定则下一题；Tab：未判定则跳过；Esc：退出会话
```

规则：

1. 禁止在 `keydown` 里把按键 `e.key` 写进自绘格子；那会截断 IME。
2. `preventDefault` 只能在明确已处理的导航键（Enter/Tab/Esc 等）上；不要拦截字母、数字、Process、Unidentified。
3. 组合期间只能允许缓冲显示由浏览器原生输入框负责；若另画候选/槽位，不得用拼音串判错。`compositionend` 后以最终 `input.value` 为准。
4. 规范化与判等由适配器单点决定。法语 `é` 是否允许 `e`、德语 `ß` 与 `ss`、日语全半角/大小写等必须产品明确并写测试；不接受变体就明确提示重音/输入法状态，不要模糊匹配冒充准确。
5. 槽位比较粒度不能默认代码单元。法语 NFC 预组合 `é` 是一码点，NFD 是两码点；emoji/扩充汉字是代理对；若用 `value.length`/`target[i]` 会错。新语种应让适配器提供 `segments()` 并让输入层按同一分段显示与比较；长音、促音、收音/复合元音规则需专项测试。
6. 拼写反馈只用槽位下划线变色（`.slots.bad/ok/skip`）；禁止再加独立进度线/第二个 X 浮层。错字类名必须带模块前缀（本次 `.pop → .sp-pop` 修复），不得用会与全局浮层冲突的通用类。
7. 输入变化用稳态局部更新；不得每次输入重绘整页。保留 `#content.scrollTop` 与卡片顶部；窄屏 `<input>` 自动聚焦不得把卡片滚出上方。不要用 `preventScroll` 后假设滚动位置不变，必须实测。
8. `inputmode/autocapitalize/autocorrect/spellcheck/autocomplete` 明确设置；语音输入/粘贴是原生输入正常能力，不应被键盘拦截破坏。
9. 组合输入至少测试：平假名→汉字转换、韩文收音组合、取消候选、直接提交、半角/全角、切换输入法、Backspace 修改、多字提交、最后一词完成。必须注明自动化模拟事件与实体系统输入法人工验收的区别。

### 阶段 7：发音与音频

- 适配器声明每条读音的 `tag`、对应 TTS/录音资源、是否人声录音、是否只是读音提示（不能标成 IPA）。
- 朗读入口统一走 `speak(text, lang, opts)`；拼写未揭晓时 `hideText`/隐藏迷你播放器答案。不要每个页面各写一个 `speechSynthesis`。
- 支持设备/系统默认输出、失败降级、停止/暂停；音频缺失要显示“暂无音频”，不要用另一语种声音冒充。
- 浏览器自动播放限制：首次必须由用户手势触发；不要假设打开页面就能自动发声。

### 阶段 8：存储与后端契约

- 每语种/模块/词书分桶；禁止不同语言共用 `learned["word"]` 这种裸词键。
- 推荐服务端为唯一权威；前端先写本地仅作乐观 UI，收到服务端响应后按 `syncAnswerToStore` 合并。离线本地模式与在线模式规则必须一致，且不能把 QA 数据带入正式库。
- DTO 要有版本号与迁移函数；词形/课程侧重等新字段扩展时旧客户端可忽略而不是读错。
- 更新词表内容后回放：已有进度按稳定词条 ID 关联并报告失效 ID；不要按显示文本悄悄迁移。
- “已学/今日达标/复习到期”若由前后端共同写，必须只留一处规则源（当前英语页存在前端 `applyAnswer` 与后端 `/sessions/:id/answers` 双写/对账，迁到新语种前应把规则下沉服务端或明确幂等协议，不能让两套规则各自判断）。

### 阶段 9：测试门禁

至少三层：

1. **纯函数单测**（Node，无 DOM）：core 引擎、适配器规范化/分段、状态迁移、日期边界、反例。
2. **契约测试**：词条校验、DTO 迁移、前后端字段一致、旧数据迁移；真实内容集至少跑全量结构校验。
3. **真实浏览器测试**：本机安装的 Chromium/Edge/WebKit 中至少两种引擎，禁用扩展；覆盖正常/错误/边界/恢复路径和真实截图。模拟输入法事件只能证明事件处理不误判，实体 IME 必须人工清单签收。

必备矩阵：

| 维度 | 最低覆盖 |
| --- | --- |
| 语种 | 全部宣称支持的语种，不只英语 |
| 主题 | 浅色、深色；系统切换/全局设置同步 |
| 视口 | 1902×1191 宽屏、1280×800 桌面、390×844 窄屏；可加 360/768 边界 |
| 单词页 | 总词表（筛选/排序/布局/搜索/分组）、已学词、词详情、切换词书、设置、学习计划 |
| 今日 | 完整开包拖动/空格/点击、保留卡包、关闭；学习逐词、已看判定、未看完不可完成；翻译/拼写巩固；两项都过才自动已学；手动已学覆盖；完成态；刷新恢复 |
| 复习 | 空池、生成、继续未完成、学习/翻译/拼写、错词重练、评分类别统计 |
| 随机/近期/自由 | 到期排序/换一批、近 7 天自然日边界、自由分组多选不计今日/已学、仅错词计数 |
| 拼写 | 空、错、退格改对、对、跳过、完成、词长变化、标点/重音/大小写、组合输入、窄屏不跳、无额外反馈线 |
| 数据/异常 | 空词库、缺字段、接口失败、本地/在线恢复、无音频权限、非法 URL、重复操作幂等 |

**门禁：** 失败先修公共层并重跑；报告写实际通过项，不把“未执行”写成通过。全量验证/打包按约定等用户最后确认。

### 阶段 10：交付与演进

- 交付清单：源文件、内容许可/校验清单、测试命令与原始结果、截图索引、已知限制、回滚开关。
- 版本化适配器/内容 schema；每次只迁一个模块，保持可运行。
- 收尾：临时 QA 脚本、profile、生成缓存与未跟踪测试产物清理；不提交用户数据。

---

## 3. 公共核心 `deepspace-core.js` 逐项规格

### 3.1 工具

| 函数 | 输入 → 输出 | 关键逻辑/边界 |
| --- | --- | --- |
| `esc(value)` | 任意 → 转义字符串 | 转义 `& < > " '`；所有插入 HTML 的文本先过它，不能用它替代富文本安全策略 |
| `pad2(n)` | 数字 → 两位串 | `String(n).padStart(2,'0')` |
| `dateKey(d)` | Date → `YYYY-MM-DD` | 本地时区自然日；非 UTC。测试用 `new Date(2026,11,7)` |
| `dayShift(key,n)` | 日期串、整数 → 日期串 | 本地日期加减，跨月/年/闰年由 Date 归一 |
| `shuffle(items,rng)` | 数组、可选随机函数 → 新数组 | Fisher–Yates，不改原数组；可注入 rng 做确定性测试 |
| `clamp(n,min,max)` | 数字 → 夹紧值 | 不负责验证 NaN；调用方先校验 |
| `clone(v)` | JSON 可序列化 → 深拷贝 | 不可用于含函数/循环引用对象 |
| `stripTags(html)` | 字符串 → 去尖括号标签 | 简单正则，不是 HTML 解析器；不可作安全边界 |

### 3.2 `storage`

- `readJson(key,fallback)`：localStorage 读并 JSON.parse；任何异常返回 fallback，不抛错。
- `writeJson(key,value)`：写入并返回 true；配额/禁用等异常吞掉返回 false。
- `remove(key)`：失败也无副作用。
- 只是浏览器存储封装；Node 导入时未调用不会访问 localStorage。

### 3.3 `createEmitter()`

- `on(name,fn)` 返回取消函数；`off` 移除；`emit` 复制监听数组顺序调用，异常被吞。
- 无持久化、无通配符；业务不要依赖它做同步关键路径。

### 3.4 `languages`

- `register(code, adapter)`：缺 code/adapter/非对象抛 `Invalid language adapter`；重复抛 `Language already registered: <code>`；把 `adapter.code=code` 写在对象上并 `Object.freeze` 后保存。注意是浅冻结。
- `get(code)`：未知抛 `Unknown language adapter: <code>`；**不会回退英语**。
- `has/list`：判断/列出。

### 3.5 状态默认值

`defaultUi()`（目前仍是英语页面共享 UI 偏好）：`display:'all', sort:'level', groupSize:20, bigGroups:10, layout:'single', phonetic:'both', spellPhon:true, packAnim:true, sideCollapsed:false, search:'', listTab:0, freeGroups:[0], freeMode:'spell', popOpen:false, theme:'light', audioOutput:''`。

`defaultProg()`：

```json
{ "startIndex":0, "perDay":10, "reviewTotal":30, "learned":{}, "learnedAt":{}, "learnedBy":{}, "wrong":{}, "wrongAt":{}, "fsrs":{}, "daily":null }
```

- `learned`: `{ [wordId]: true }`
- `learnedAt/learnedBy`: 日期串 / `manual|auto`（代码也有直接传值，文档统一建议这两个）
- `wrong`: 次数；`wrongAt`: 最近错误日期
- `fsrs`: `{ [wordId]: { due:'YYYY-MM-DD', stability:number } }`（当前是轻量间隔，不是完整 FSRS 算法）
- `daily`: 见下

`defaultStore()`：`{book:'cet4', view:'wordlist', ui:{...}, books:{}, session:null, detailWord:null, returnView:'wordlist'}`。`book:'cet4'` 是英语遗留默认，新语种必须参数化。

`mergeStore(saved)`：顶层浅合并默认值；`ui` 再浅合并；`books` 保留引用/空对象。不深合并每个书的 prog，不校验类型；`normalizeProg` 补数组/数字默认，但不修复错误类型。

`newDaily(date,words)`：`{date, words, viewed:{}, transOk:{}, spellOk:{}, phase: words.length?'new':'done', reviewWords:null, randomWords:null, torn:false, i:0}`。

`createSessionRecord(overrides)` 与会话结构见 3.7；`recordAnswer(session,word,ok)` 同一词只记第一次（有 `answers[word]` 即返回），`wrong` 取当前 `wrongThis`。

### 3.6 `wordEngine.create(deps)` 的精确算法

`deps.words(bookId)` 必须返回 `[{w,...}]`；可注入 `today()`（默认本地 dateKey）与 `dayShift(key,n)` 便于测试。

| 方法 | 逻辑 | 边界/开发者注意 |
| --- | --- | --- |
| `pickNew(id,p)` | 从 `max(0,p.startIndex||0)` 遍历词表，跳过 `p.learned[w]`，凑够 `p.perDay`（含）即停 | `perDay` 非正数会立刻凑够导致空/异常，保存设置时必须夹紧；`learned` 手动优先，已学词不会再被选 |
| `ensureDaily(id,p)` | `p.daily` 不存在或 `date!==today` 新建；补 missing 映射；若 `words` 不是数组，或 `words` 为空而词表非空，用 `pickNew` 补一次；补 `i=0,torn=false`；非终态且空词→`phase='done'` | 同一天绝不重抽；异步词表晚到可补；若词表真空则 done；不返回拷贝，直接改 p |
| `reconcileToday(p)` | 全批已学→`done`；否则若 `done` 且全 viewed→`learned`；否则若未 `learned` 且全 viewed→`learned` | 只向下修正“未完成”：部分取消已学后从 done 回到 learned/new；空批直接返回 |
| `markLearned(p,w,by)` | 若已学且 `by==='auto'` → 直接返回（不覆盖手动/时间）；否则写 learned/learnedAt=today/learnedBy=by；无 fsrs 时建 `{due:today+1,stability:1}` | 手动（by≠auto）可覆盖已有状态并刷新日期；不会增加 wrong |
| `markWrong(p,w)` | wrong[w] 自增 1，wrongAt=today | 仅计次数，不自动取消已学 |
| `autoLearnToday(p,d,w)` | `d.transOk[w] && d.spellOk[w] && !p.learned[w]` 才 `markLearned(p,w,'auto')` | 两个布尔必须都为 true；一次只处理该词；不会自动清除错词次数 |
| `stateOf(p,w)` | 已学→`['已学','st--ok']`；否则 wrong>0→`['错词','st--wrong']`；否则 `['未学','st--none']` | 仅展示用，非权限校验 |
| `todayLabel(p)` | 今日无词→完成；phase done→完成；learned→继续学习；否则今日学习 | 依赖 p.daily 存在；`getProg` 保证有 |

**阶段机（唯一权威图）：**

```text
new（卡包/学习）
   │ 每个词首次在 viewStudy 且非开包动画时置 viewed，全部 viewed
   ▼
learned（巩固：翻译、拼写；两者共用 daily）
   │ 任意顺序；autoLearnToday 仅当同一词 transOk && spellOk
   │ 全批 p.learned 都为真（自动或手动）
   ▼
done（今日完成；次日 date 不同 → ensureDaily 新建 new）
```

补充：

- `viewStudy` 先翻到某词即标 `viewed` 并调后端 `/today/view`；开包动画背景渲染期间 `openingActive` 为真，不标已看。
- `applyAnswer` 在今日答对更新 `transOk/spellOk` 并 `autoLearnToday`；答错把对应项设 false并 `markWrong`；接着若全批已学立即 phase done。自动已学后不会因取消某词自动降级，需进入今日 `reconcileToday` 纠正。
- 手动 `记作已学/取消`、学习自评“认识/不认识”：认识=manual markLearned，不认识=markWrong；它们直接改变掌握，不要求翻译拼写双过。
- 今日翻译/拼写会话完成后 `finishSession` 依 learned/viewed 重算 today phase，但不会提前把“只译过没拼过”的词设为已学。

### 3.7 会话数据结构与首次作答

```js
{
  id:null, _server:false, localOnly:false, groups:null, group_size:null,
  kind:'today',           // today | review | recent | random | free
  mode:'translate',       // study | translate | spell
  words:[], label:'练习', back:'wordlist',
  i:0, answers:{},        // {word:{ok:boolean,wrong:答错时计数}}，只记第一次
  sel:null, revealed:false, typed:'', wrongThis:0, skipped:false,
  done:false, startedAt:Date.now(), elapsedMs:0,
  _answered:{}, _optWord:null, _opts:null,
  // 输入扩展：composing, spellError；服务端恢复时可能无这些字段，默认为 undefined/falsy
}
```

`recordAnswer` 与 `applyAnswer` 均有“已答过就不再写”的保护；`applyAnswer` 只执行一次 `_answered[w]`。服务器会话恢复时 `answers` 从服务端 correct/skipped 映射，`i` 跳到第一个未答词，否则最后一个，已答的保留。

---

## 4. 语言适配器实际消费表

### 4.1 控制器真正读取的字段（当前代码事实）

| 字段 | 实际调用处/用途 | 新语种必须提供？ |
| --- | --- | --- |
| `pos.labels` | `POS_CN`，按词条 `pos` 枚举取标签 | 是，且词条 pos 必须是对应键 |
| `pos.colors` | 行/词卡 `--pos`；缺失回退 brand | 建议覆盖所有 pos |
| `levels` | `LEVEL_ORDER` 排序/等级 | 是，至少空对象但排序会退化需改 |
| `phonetics.toUS` | `allWords` 对原始英式音标生成美式 | 英语专用；其他语种应改为无操作并按阶段 4 重构 |
| `forms.labels` | `[字段键,标签]` 决定 `formEntries/formValues` | 当前是英语键；其他语种必须改 forms 契约 |
| `forms.generated` | `generatedForms(word)` | 可选，但英语规则不能用于其他语种 |
| `tokens.tokenize` | `wordTokens` 例句/短语/近义词高亮与可点片段 | 必须实现目标语分词 |
| `tokens.variants` | 单词变体集合 | 必须实现并用真实词形 |
| `input.normalize/matches/charEquals` | 拼写输入归一化、整词判等、逐槽比较 | 必须实现且互相一致 |

### 4.2 已声明但当前控制器**没有真正使用**的字段

`language/displayName/direction/labels/pos.order/phonetics.modes/phonetics.variants/speech.*/input.nativeTextInput/input.overlay/input.acceptsComposition` 在 `en.js` 中声明了，但当前 `word-page.js` 没有完整消费。例如：

- 界面文案仍大量是中文硬编码，`labels.title` 改了不会翻译页面。
- `phonBtn/phonPairHTML` 仍固定 `en-GB/en-US` 与“英/美”标签，不读 `phonetics.variants`。
- 拼写与详情调用 `speak(...,'en-US')`，不读 `speech`。
- native input/组合处理是控制器固定实现，不按 `input.nativeTextInput` 分支；所以新语种即使写 `false` 也不会变成其他输入方式。
- `input.normalize` 在 `commitSpellInput` 用 `{trim:false}` 调用；`matches` 内部又会 default trim。两者行为必须按契约写测试，否则首尾空格等边界不一致。

**结论：适配器字段是目标契约 + 部分已接线。阶段 4 的控制器参数化是实打实的开发任务，不做就会“写了配置但页面不生效”。**

### 4.3 英语规则的具体含义

- `toUSPhonetic`：`ɒ→ɑː`、`əʊ→oʊ`、`ɜː→ɝː`、词尾 `ə`（后接可选 `/` 或行尾）→`ɚ`。例：`/hɒt/→/hɑːt/`、`/ɡəʊ/→/ɡoʊ/`、`/bɜːd/→/bɝːd/`、`/ˈtiːtʃə/→/ˈtiːtʃɚ/`。这是有限规则转换，不是逐词发音词典。
- `generatedForms`：`e` 结尾加 s/d/去 e+ing；辅音+y 变 ies/ied/+ing；其余 +s/ed/ing。仅辅助，不规则动词、双写辅音等不保证；不得作为“已核对词形”展示为权威。
- `WORD_RE=/[A-Za-z]+(?:['’][A-Za-z]+)*(?:-[A-Za-z]+)*/g`：英文词，支持所有格撇号/连字符；其他语种不适用。
- `wordVariants`：小写化后合并 headword、generated forms、额外 forms；粗粒度，不区分不规则已核对与猜测。
- `normalizeAnswer`：NFC，默认 trim，保留大小写；`answersMatch` 两侧 normalize 后小写比较。`charEquals` 也小写比较。
- `en.input` 的 overlay/native 等是能力声明，行为由当前控制器固定提供。

---

## 5. 页面控制器逐模块逻辑（现有英语实现）

这一节说明代码真实做什么；阶段 4 是把其中语言相关部分参数化的依据，也是写回归的规格。

### 5.1 启动、服务器模式与本地回退

- `bootServer()`：仅 http/https；`GET /api/word-module/bootstrap`；校验 `books` 非空；用服务端书籍/词表/extras 覆盖默认演示数据；`serverMode=true`。
- 读取本地 `prevLocal=loadStore()`，构造 `store=defaultStore()`；`ui` 合并服务端快照 `snap.ui` 或本地；书 id 优先快照有效值→服务端 `d.book`→第一本。`books={}` 后只加载当前书进度，其他书按需。
- `progFromServer(id,settings,todayData,states)`：settings 映射 `per_day/review_total/start_index`；states 每词 `learned/learnedAt/learnedBy/wrong/wrongAt/fsrs`；today 映射 daily；无 today 则建 `_missing` 的 done（避免把缺数据误当新词）。`_serverLoaded=true`。
- `applyServerPrefs`：写 ui 的 `phonetic/spellPhon/theme/audioOutput` 并 `applyTheme()`。
- `restoreActiveSession(book, prevLocal.view==='practice')`：`GET /sessions/active?book_id=`；有未完成会话则恢复并把 view 设 practice（仅当之前本地视图是 practice）；否则保留 allowedViews 中旧视图。
- 顶部状态徽章改“本地词库 · 已连接”，侧栏提示“数据来自本地离线词库…”。
- 返回 false：`initApp()` 用本地默认演示数据/本地存储运行。本地模式 `getProg` 对 cet4 会种演示用已学；这只用于离线演示和测试，不代表真实用户数据。
- `loadServerBook(id)`：并行 `GET books/:id/words`、`GET settings?book_id`、`GET books/:id/today`；更新 RAW/EXTRAS/store.books[id]/settings。
- `ensureBookData(id)`：本地已有 RAW 或非 server 模式直接返回；否则先拉词表。
- `save()`：同步写本地 `ds-word-module-v6`；serverMode 下 500ms 防抖 `PUT /api/word-module/state`，**只存 `{book,ui}`**，学习进度由各业务接口落库，不能用旧快照整包覆盖进度。
- `pushSettings()`：本地模式 no-op；在线 `PUT /api/word-module/settings` 携带 book_id、per_day、review_total、start_index、phonetic_pref、spell_phonetic、theme、audio_output；以返回为准回写 store。
- `applyDailyFromServer(id,t)`：保留当前 `i` 对应词位置；保留 reviewWords/randomWords；已 viewed 的标 _sentViewed 防重复上报。

### 5.2 主题、侧栏、壳渲染

- `toggleTheme`：唯一入口读 `DSShared.get().theme`→next→写 store.ui.theme、`DSShared.save({theme})`、`applyTheme()`、`save()`、`pushSettings()`。禁止直接改 `store.ui.theme` 后只 render。
- `applyTheme`：若 DSShared 存在以它为准；写 `<html data-theme>`、切按钮图标/title、写旧键 `ds-word-theme`。
- `render(opts)`：关闭词词典浮层；记 scrollTop；按 `store.ui.sideCollapsed || narrowSideDefault` 加 `.side-off` 切开关按钮；更新导航词书/已学数/今日标签与 active：practice 高亮来源，detail 高亮来源 view；back 按钮；生成面包屑 `crumbHTML`；`viewHTML()` 按 view 分发；`opts.steady` 时恢复 scrollTop 给 `.page` 加 `.page--steady`，否则滚到顶；`renderPop()`、`postRender()`。
- `nav(view,optsNoResume)`：取消开包；若来源 view 有同 kind 未完成 session 且不是禁止恢复→改去 practice；压历史（最多30）；today→enterToday；改 view/save/render；在线进入 review/random 时再拉计划并重渲染。
- `back`：取消开包；弹历史；today enterToday；save/render。
- `openDetail(w,from)`：记 detailWord/returnView，nav detail，60ms 后自动读 `en-US`（语言硬编码待参数化）。
- `openSession`：push 历史 → 设置 session/view practice → save/render。

### 5.3 总词表 / 已学词 / 词书

- 词表状态 `display all/unlearned/learned/wrong`、排序（等级/字母等）、布局单列/多列、分组大小、大组 Tab；这些 UI 偏好影响 `viewWordlist/wlFiltered/wlRenderBody/wlGroups`。搜索按词目/中文/音标等，需按语言调整折叠/分词规则。
- 已学词 `viewPool`：只列 `p.learned`，按 learnedAt 降序，统计总数、近7日、曾错。
- 词书 `viewBooks`：每本显示已学/未学/每日新词，按钮 `select-book`；在线先 `loadServerBook` 再切换；重置学习进度是 QA/演示按钮，生产需权限/二次确认。
- `wordCardHTML`：等级/书名/词性 chips + 手动已学按钮 + 词目 + 音标栏（phonPairHTML+phonSeg）+ 释义（extra.means 优先否则 pos标签+m）+ 懒加载词形区 + 例句/短语/近义词（wordTokens渲染可点词）+ 全无则显示暂无。`hydrateWordForms` 异步 `fetchLookup(w)` 补词形，重写例句分词 extraForms。
- `wordOf/allWords`：RAW+EXTRAS 组装；EXTRAS 缺省 uk 原始音标、us 由 toUS；缺省 pos='noun' lv=''；字段缺失不抛错但可能误导，新数据必须校验。

### 5.4 例句/短语查词浮层

- `fetchLookup(word)`：缓存以英文小写为键；本地模式返回本地词条或 null；在线先 `GET /api/word-module/lookup?word=`，失败回本地，再失败 null。缓存缺 book/lang 维度，是阶段 4 要改的。
- `openWordPop(raw,anchor)`：当前仅清洗 ASCII 字母；显示 loading/定位；token 防止过期响应覆盖新浮层。`wordPopHTML` 展示词、被点变形→原形提示、按偏好英/美音标、最多4释义、词形、最多2例句/3短语/2近义。`placeWordPop` 水平夹在视口10px边距内，优先anchor下方8px，空间不足放上方；窗口 resize/scroll 捕获关闭。无结果给空结构显示暂无释义。
- `hydrateWordForms`、`wordLookupCache` 均为英语数据假设，新增语种必须替换查词键/分词/缓存。
- **滚动边界（r69 回归）**：`.wpop` 自身是 `overflow:auto` + `overscroll-behavior:contain`；`window` 的捕获 `scroll` 监听必须先用 `isWordPopScroll(target)` 放行 `#wordPop` 及其内部节点，只有背后页面滚动才调用 `closeWordPop()`。否则滚轮滚浮层正文会派发 scroll 并误关浮层；到顶/底的滚动链穿透背景也会误关。改动见 `tests/test_word_popover_scroll.js` 与 `test_word_popover_highlight.js`。

### 5.5 今日学习全流程

`viewToday` 顺序：`reconcileToday(p)`：无词→通用 viewDone“全书学完”；phase done→今日完成；learned→巩固首页；!torn→卡包；否则词卡学习。

1. **卡包 `viewPack`**：读当天同书 `store.ui.packTear` 0..252px，渲染按钮、封口线、拉环。`bindPack` 支持拖动（超过阈值/松手完成）与点击/空格；`store.ui.packAnim` 为 `true/full` 播完整开包，`'off'` 跳过，`'pack'` 保留撕开但不逐词飞出；完成后 `d.torn=true`、清 tear、服务端上报 tear、save/render 或动画转场。动画期间视图是学习背景但不提前标已看；可取消/跳过，定时器/动画需清扫防泄漏。跨天/换书不继承旧撕开。
2. **学习 `viewStudy`**：索引夹紧；首次看词写 viewed（全看完 phase learned）并 POST today/view（去重 _sentViewed，响应 applyDailyFromServer 保持 i）；右侧词表显示每词音标/喇叭/已看；底部上/下一个按边界禁用、全部已看才启用“完成学习去巩固”；键盘 ←/→ 切词 Esc 回词表。
3. **巩固 `viewConsolidate`**：显示已学数、翻译正确数、拼写正确数；两模式卡片“开始/继续”；未完成会话可继续；点词进详情；底部提示手动标记覆盖自动。
4. **完成 `viewTodayDone`**：显示完成文案、今日词 chips、去复习/词表/已学词入口。

### 5.6 会话构建、作答、结算

- `startSession(o)`：合并默认 session；在线非 localOnly POST `/sessions`（today/review/random/recent 由后端定词；free 还带 groups/group_size），成功回填 id/_server/words/label/back；openSession。
- 会话词表：today 用 d.words；review 用服务端 plan 或本地 ensureReviewWords；random 服务端或本地到期；recent 服务端或近7天已学；free 用所选组拼词。
- 复习 `composeReview`：总数 clamp 5..100（默认 reviewTotal）；20% 今日新学（round total*0.2 取前N）→20% 错词按次数降序→其余按“昨天错优先、learnedAt旧优先”的 V1 规则补全体已学；去重，不足自动补齐。`mixStats` 页面三段数字仅是当前选取词的构成统计。`ensureReviewWords` 当日缓存，换书/跨天/调整总数会失效。服务端应提供同口径 plan。
- 随机 `ensureRandomWords`：已学池；取无 fsrs 或 due<=today，按 due 升序（无 due 视为最早）；若都未到期则 shuffle 全池；取 clamp 5..100（reviewTotal）；“换一批”清空 randomWords 再生成。当前 `fsrsDueCount` 只统计已有 fsrs 且到期，不含无 fsrs。
- 近期：已学且 learnedAt 在 [today-6,today] 自然日含今天，learnedAt 降序。
- 自由 `viewFree/startFree`：按 `wlGroups` 分组，UI 可多选组；合并去重；未选报错 toast；会话 localOnly?（free 服务端也创建但只记错词）。
- 翻译 `sessionOpts`：当前词缓存 `_optWord/_opts`；优先同 pos 且 m 不同的其他词，不足退为任意不同 m，shuffle取3+正确共4；按 m 文本判正确，多义/同义会有风险，新语种应使用义项 ID。`setSel(i)` 仅未揭示/未完成可设；对齐后 revealed true，recordAnswer，applyAnswer，save，`refreshPracticeAnswer`。
- 拼写 `commitSpellInput` 详见第 5.7 节。`skipQuestion` 记错并揭示；`nextQuestion` 到最后 finishSession，否则 i++ 清空答案状态再 `render({steady:true})`。上一题/跳题（侧栏/键盘）清理状态，跳题不记作答；需明确哪些入口用于测试/用户。
- `applyAnswer(s,w,ok)`：同一词第一次有效（_answered）；正确时：today→设 transOk/spellOk、autoLearnToday；非今日的翻译/拼写→若 random/review/recent 则更新轻量 FSRS：st=f?stability+1:2，days=[1,3,7,15,30,60][min(st-1,5)]，写 due=today+days。错误时：today→相应布尔 false+markWrong；非 free 且非 today→markWrong；random/review/recent 重置 due=明天/stability=1；free 只 markWrong。今日全已学则 phase done。后端在线同步对应 session answer 或 book answers，返回 learned/wrong/fsrs/daily 由 syncAnswerToStore 合并。**本地先改+后端后返回存在两套判定，新语种迁移优先将其服务端权威/幂等化。**
- `finishSession`：幂等 s.done=true，记录 elapsedMs、i=len；today 重算 phase；在线 POST /sessions/:id/finish 校正耗时；save/render。结果页统计总数/一次通过率/错词/耗时；错词按钮 localOnly 重练错词，再来一轮同词表；都不是新知识判定。
- 说明：`study` 模式自评“认识/不认识”直接调用 manual markLearned/markWrong 并通过 apply 逻辑上报，一次后 next；不点自评直接下一个只算看过，不算已学。

### 5.7 拼写稳态更新（本次修复的核心逻辑）

- `viewPractice` 为 spell 渲染：`pcard` 内有级别/词性、中文释义；工具条“听发音”等；`spellEntryHTML` 一个真实 `<input id="spellInput" maxlength=target.length>` + 等量 `<span class=slot>`；input 视觉透明只接收键盘/IME，槽位显示已输入字符；原生 `value` 是缓冲真源。
- `bindSpellInput`：聚焦不滚动 `focus({preventScroll:true})`；`compositionstart` 置 composing；`compositionend` 清并 commit；`input` 若 e.isComposing 或 composing 忽略；Enter/Tab/Esc 导航。普通键盘绝不直接写 s.typed。
- `commitSpellInput(raw)`：用适配器 normalize({trim:false})，存 s.typed；composing=false；`spellHasError`（不揭示时任一已输入槽与目标不等，或超长）；`matches(val,w)` 且长度相等且无错才揭示答对→recordAnswer+applyAnswer；update save；稳态刷新。
- `spellHasError`：已揭示或空串 false；超长 true；逐位 charEquals。`spellEntryHTML` 初始/整页渲染同一套 class：`slot [filled] [bad] [cur]`；容器 `slots [ok|skip|bad]`。
- `refreshPracticeAnswer()`：不重绘页面，只改现有槽：更新文字/class，新输入最后槽短暂 `.sp-pop`；容器 ok/skip/bad；提示文字与色；移除任何 `.fb`（不再加额外线）；控制 input readOnly、焦点；替换底栏按钮与侧栏当前 row；翻译则直接切选项 class ok/bad/dim 并插入/更新原有 `.opt-wrap` 下的 `.fb`。
- CSS：错字/正确/跳过只通过 `.slots.ok .slot / .slots.bad .slot / .slots.skip .slot` 下划线色；`.slot.bad` 字色同步；输入框 `opacity:0; color:transparent; caret-color:transparent` 不显示系统键入串/红框；`spellentry` 固定高度/字幕 min-height 防抖；`.sp-pop` 是独立缩放动画（旧 `.pop` 与全局设置浮层同名造成 X 飞出）。深色主题单独 token 保证对比。
- 限制：`spellHasError`/`spellEntryHTML` 按代码单元索引。英语音标外的 NFC 预组合重音大多一码点可工作，但 NFD、代理对、组合元音/谚文 jamo 输入、泰语等需适配器提供分段并在控制器按段渲染；当前没有通用 grapheme 层。
- 会话恢复：`restoreActiveSession` 只在启动阶段（init 内）恢复，不持久化前端未提交的半输入 `typed`；线上恢复只保留服务端 answers。切走再回来未完成会话仍在 store.session/服务器；刷新后依赖服务端 active 接口。

### 5.8 设置、事件委托、响应式

- `openSettings/closeModal/saveSettings`：学习计划模态设置每日新词1..50、复习总数5..100、起始下标0..len-1、拼写显示音标、开包动画。在线先 PUT settings，再 GET today 重载，再 save/关闭/render；本地重算 daily 词表保留仍在词表内的 viewed/ok 映射并清 review/random。全局设置 `DSShared` 负责主题/设备/开包三档等；`ds-shared-change` 同步开包/主题。
- 事件为 document 点击委托 `[data-act]` 与 `[data-nav]`，另有 document keydown 全局快捷键：数字/字母仅对应模式，Tab跳过，Enter下一题，Esc返回；输入法组合期间全局键处理须谨慎（英文数字1-4不会出现在真实输入，拼写模式只处理焦点不拦截字符）。
- 响应式：>720px 三栏（icon rail / side / main）；≤720px rail 固定底部五项、侧栏成抽屉且首次进入默认收（`narrowSideDefault` 仅内存，不改桌面偏好）、顶栏隐藏连接徽章、top 栏文字 nowrap；≤340px rail 更紧凑；窄屏全局设置浮层避让“选择学习内容”。
- 滚动：`render({steady:true})` 保持 content.scrollTop；初次/切换视图归零。窄屏拼写卡片可见且无横向溢出是回归红线。

---

## 6. 新增一个语种的完整操作顺序（可直接当工单）

> 以下每一步验收通过才进入下一步；如果一个 PR 只做其中一部分，明确标注未完成。

### Step 1 内容准入

1. 确认来源、许可、可再分发范围；GPL/非商业/需署名分别记录义务，不满足就不进包。
2. 建 book manifest + 词条规范 JSON + 来源文件哈希。机检+人工抽检结果落盘。
3. 不从旧多语种模板/cache 直接搬缺校验数据；实验内容放 `pending`，不冒充可用。

### Step 2 写适配器并单测

1. 新建 `web/framework/languages/<code>.js`，代码注册 `<code>`；仅规则不 DOM/网络。
2. 列出该语种 POS 集合→教学标签/颜色；等级顺序；读音类型/标签/语音区域；输入规范化/整词判等/分段规则；词形模型。
3. 单测正例+反例（空值、全半角、组合字符、标点、异体/变体、超长、带空格、大小写语言规则如德语名词大写/Turkish i 等不可 English lowercase 套用）。
4. Node 导入适配器无浏览器依赖验证，必须确认注册不覆盖 en 且单文件独立加载。

### Step 3 控制器/接口去英语化

按 4.1～4.2 与 5 节逐项改：数据从内容仓储取、文案字典、主题预设、音标切换、speech、lookup、forms/senses、grapheme 输入、存储命名空间、API 参数化。每改一项运行英语现有回归防回退。

### Step 4 页面集成与数据链路联调

1. 新入口 `<html data-lang="<code>">` 加载相同 core 和公共样式 → 该适配器 → 同一控制器（或控制器的公共配置）。
2. 选书→词表→详情→今日→review→random→recent→free 全路径真实数据走通；空/异常状态显示本地化文案。
3. 在线 DTO 与离线同 schema；数据库进度分桶；切换语种不污染英语、切回不丢进度。

### Step 5 输入法验收

- 桌面：物理键盘、系统自带 IME、微软/Google/Apple 输入法至少各自目标平台代表；全角半角、候选取消、确认、长按音变、退格修改、标点、切换中英输入状态。
- 窄屏：触摸弹出键盘不遮挡输入/提交；聚焦不把卡片滚出屏幕；组合候选条不截断。
- 验收记录写“环境+输入法版本+输入序列+期望/实际截图或录屏”；只做事件模拟必须写“未做实体验收”。

### Step 6 视觉与回归

按阶段 9 矩阵跑，每天修复后重跑整个矩阵，不挑一项。截图按 `docs/qa-screenshots/<step>/<lang>-<view>-<width>-<theme>.png` 命名。发现公共问题只改公共模块+全语种重跑。

### Step 7 完成定义（DoD）

- 内容：每本交付书来源/许可/校验状态/缺口明确；没有假音标、假活用、假译文。
- 结构：core 无语种分支；控制器无 `if(code===...)`；新语种没有复制控制器。
- 功能：所有入口清单通过；今日双达标/手动覆盖/跨日/刷新恢复符合规则；错词和复习到期一致。
- 输入：真实键盘+目标语系统 IME 人工验收签收；反馈只改槽位下划线；切换不跳。
- 视觉：两主题、三视口、全部页面无溢出/遮挡/缺字；真实截图留档。
- 工程：单测/契约/浏览器结果真实；无临时 QA 数据/脚本进版本库；文档写明未完成与下一步；未获确认不打包。

---

## 7. 常见错误清单（发生一次就返工）

1. **只加 `xx.js` 就以为新语种可用。** 当前会得到中文硬编码界面、英语音标、`en-US` 朗读、英语查词与存储；必须完成 Step 3。
2. **复制 `word-page.js` 改成日文页。** 立刻重新产生多份业务；错词/已学/IME 修复不再共享。应当参数化或拆组件。
3. **把会话总数、今日新词数、FSRS 间隔写在新适配器。** 这些在 core/引擎/后端，重复会分裂规则。
4. **直接 `store.ui.theme='dark'; render()`。** DSShared 仍是旧值，下次被盖回；必须 `toggleTheme`/统一主题服务。
5. **在 `keydown` 填字符或用 `keyup` 判对。** 会截断 IME；由真实 input 的 input/compositionend 提交。
6. **每次输入 `render()`。** 页面滚动、焦点、动画重播导致跳动；仅稳态局部更新，保留 scroll/卡位。
7. **在 `compositionend` 前判错/显示红色。** 用户还在选候选，误伤且清空输入。
8. **错字再加一条反馈线或通用 `.pop`。** 前者重复反馈，后者撞全局定位；只变槽位下划线并使用模块前缀类名。
9. **按 JS `length`/字符串下标假定字符数。** 对 NFD、代理对、组合记号出错；适配器分段/控制器按段渲染或限制并说明。
10. **把罗马字/性别/音标/释义拼在一起当同一种字段。** 会显示“法语发音 f”“日语音标 Chinese”这类错误；数据建模分开，缺则缺。
11. **查词只允许 A–Z。** 会吞字、查错形；按目标语分词并保留原始位置。虚词没有词典条目要显示未收录/仅语法说明，不把同音词像“二”当助词“に”。
12. **自动生成词形/例句/译文并当人工校验。** 只能标为规则推导/待校验；界面与内容清单必须可区分。
13. **只验证浅色桌面或只验证截图。** 必须键盘/组合事件/刷新恢复/窄屏/深色/空态与错误态。
14. **测试把真实进度写成已学完成然后留给用户。** 用隔离 profile/库并清理；验收数据与产品数据分开。
15. **把模拟 IME 测试写成实体输入法通过。** 只能写事件级通过；实体系统输入法仍需人工签收。

---

## 8. 本次英语重构已做到与尚未做到

### 已实际做到（可复现）

- 新建/接入：`web/framework/core/deepspace-core.js`、`web/framework/languages/en.js`、`web/framework/pages/word-page.js`、`web/framework/styles/word.css`、`web/framework/theme/tokens.css`、`web/word-module.html` 壳；核心与英语适配器有 UMD 导出，Node 可直接测试。
- `node scripts/framework/test_framework.mjs`：6 项通过（工具、注册表、英语音标/分词/规范化、每日选词与次日跳过、双达标自动已学与相位恢复、默认值隔离）。
- 真实 Edge 回归：1280×800、1902×1191、390×844；浅/深；正确/错误/退格/下一词/不同长度；`compositionstart/input/compositionend` 缓冲不误判；稳态 `card.top=171.19` 恒定、`scroll=0`、无额外反馈元素；页面无横向溢出。
- 修复主题按钮、英语音标尾 ə 转换、.pop 冲突、拼写跳屏/额外线、窄屏侧栏/rail/徽章/全局设置遮挡。
- 证据见 `docs/qa-screenshots/en-rebuild-round1/`。

### 没做到（不要把目标契约误当已实现）

- 仅英语单词页走此框架；**zero other languages migrated**。
- `word-page.js` 仍 ~2700 行、英语/中文硬编码多、API 英语固定、适配器字段未全接线（第 4.2 节）；它是一个“正在成形的参考实现”，不是多语种即插即用 SDK。
- 新语种当前无支持的分段/grapheme 输入层、无通用 senses/forms 渲染、无通用查词浮窗、无通用语音标签选择。
- 前后端部分判定仍两套（本地 applyAnswer + 在线接口回写），迁新语种前必须收敛。
- 未提交、未打包、未执行全量 Python/打包验证；按用户要求留到最后确认。

## 9. 下一步实施顺序（工程拆解）

> **3.0 更新：** 本节是单词页专项的早期拆解草案；全站优先级、模块依赖、真实缺口与完成门以 **第 11、15 章**为准。特别是“第二语种试点”不能先于共享 i18n/公共壳与其他模块建成，否则会把英语硬编码复制出去。

1. **先补手册对应测试：** 为 `defaultUi/defaultStore` 默认值、`composeReview`、轻量 FSRS 间隔、`applyAnswer` 首次作答保护写纯函数测试（后两者目前在控制器内，需先抽到 core 或独立会话模块）。
2. **拆控制器：** 会话引擎（start/answer/skip/finish/FSRS/retry）→ core；DOM 渲染成 `word-view`/`practice-view` 等组件；存储/API/语音各自 service；事件委托薄层只绑定。
3. **适配器全接线：** labels/messages、phonetics.variants、speech、input 分段、lookup token；把剩余英语假设变为 adapter capability 或独立 en 主题资源。
4. **英语其他模块接入壳：** 语法、AI 对话/阅读先共用主题、导航、设置、状态服务，再谈共享组件。
5. **第二语种试点（建议日语，IME 最复杂）：** 先真实书数据+适配器+单测，再完整端到端；证明不会复制控制器；之后韩/法/德/西按同一清单迁移。
6. **每步截图+测试记录，最后才全量验证与打包。**

---

## 10. AI 阅读模块完整规格（逐功能、状态、数据与验收）

> **先标明边界，禁止把目标规格当成已交付代码。**
>
> - **【旧英语事实】**：以下标为“旧英语事实”的内容，来自对现有独立页面 `web/ai-module.html` 的源码审计，是当前可在英语旧页复现的行为；它没有使用 `deepspace-core.js` / 新单词页框架。
> - **【新框架目标】**：以下标为“目标”的内容是迁入新框架、并支持英/日/韩/法/德/西时必须满足的统一契约。**当前尚未实现**，任何语种都不能宣称已具备。
> - **【历史实验，不算交付】**：此前验收过的日语 AI 阅读只是已撤回的原型，其内置短文、手写逐句提示、理解检查不能写成现有功能。它们只能作为内容与交互样例，不能冒充英语现状或新框架成果。

### 10.1 模块定位与不可删减的用户闭环

AI 阅读不是“生成一段文章显示出来”，而是可理解输入（comprehensible input）学习闭环。完整模块至少串起八件事：

1. **定输入**：按语种、级别、主题、体裁、篇幅、可选目标词生成或选择文章；书籍学习时还要受当前书/课次的课程侧重约束（10.6）。
2. **读得懂**：原文、双语、译文三种阅读模式；保留标题、副题、级别、主题、体裁、句数等上下文。
3. **听得到**：朗读全文、朗读所选多句、暂停/继续/停止；正在读的句子有可见高亮并自动滚入视野。
4. **查得到词**：目标词高亮；点击任意可查词（中文/目标语言文本只作用于目标语言一侧）查询原形、音标（仅在有可靠数据时）、词性与词义、词形变化、例句；查不到给明确空态/错误，绝不拿错误同音词顶替。
5. **拆得开句**：点击一句选中/取消，支持跨段多选；点击“解析”查看整句翻译、结构拆解、知识点、高亮对应词、例句；可悬停/固定知识点并联动高亮原句片段。
6. **答得出理解题**：每篇至少检查主旨/细节/推断之一；作答给出正误、正确答案、依据定位。**旧英语独立页审计未见独立理解题实现，此项是新模块必须补的缺口，不得引用旧页冒充已有。**
7. **有可信标记**：内置原创、AI 实时生成、人工精编讲解、自动规则提示、AI 生成解析必须可区分；未校验的就是未校验，失败或缺失就显示缺失。
8. **能回流练习**：生词可进入生词本/复习；答错的理解题与相关语法/词汇回流错题与复习优先级；AI 对话/写作可复用本文目标词和课程侧重。旧独立页未见完整复习回流，这是目标。

非目标与边界：不能用 AI 生成替代已校验教材词汇、语法、音标；不能让 AI 编造音标、词形、课次对应；不能把译文/讲解当标准答案而不标注；不能保存未转义的模型 HTML。

### 10.2 现有旧英语页的可复现行为（基线，不是目标全集）

下表就是迁移时“不能删减的正常功能”；新框架应逐项迁移或用更好的等价交互替代，并补目标缺口。

| 功能 | 旧英语事实（`web/ai-module.html`） | 新框架目标 |
| --- | --- | --- |
| 状态与存储 | `S.view/chatTab/theme/sideCollapsed/status/statusErr/audioDevice/devices`；阅读字段 `article/rdBusy/rdTopic/rdLevel/rdGenre/rdLength/rdWordSource/rdWords/showZh/readMode/sel/speaking/speakingIdx/activeSent/explainFor/explain/explainBusy/explainErr/explainCache/explainHover/pinnedPoint/explainCollapsed/exSeq/_scrollSent/readForms/readFormsBusy/wpSeq/autoSpeak/recording…` | 阅读状态独立成 `reading` 域；不得与对话/录音状态混在一个全局对象；每语种/每 profile 隔离持久化 |
| UI 偏好 | `DS_AI_UI='ds-ai-ui'` 等旧 localStorage key | 迁移到统一设置/存储；旧值只做一次迁移并保留回退 |
| 主题 | 自己写 `ds-word-theme` 与 `data-theme`；`toggleTheme` 另调 `DSShared.save({theme})` | 唯一主题源是 DSShared；不得出现旧页一套、框架页一套主题 |
| 级别 | `A1..C2` 六级，标签入门/基础/中级/中高级/高级/精通 | 级别表由语种适配器提供；同一 UI 使用 CEFR 或 JLPT/TOPIK/教材分级映射，不把 CEFR 当所有语言唯一标准 |
| 体裁/篇幅 | 故事/日常/科普/旅行；short/medium/long，提示约 5/8/12 句 | 适配器可给体裁、长度范围与说明；生成后按真实 `paragraphs` 统计句数 |
| 词源 | `learned` 已学尽量复用、`today` 今日单词、`none` 不使用词表 | 接入统一学习状态服务；书籍模式再叠加当前课次目标词/复现词；无数据不得伪装已使用 |
| 生成表单 | 主题、级别、体裁、篇幅、可选目标词、词源、生成中状态、错误 toast | 表单值双向绑定可持久化；生成失败在页面内保留错误与重试；旧文章不因失败丢失 |
| 生成 API | `POST /api/ai/reading/generate` body `{topic,level,genre,length,words[],word_source}`；`words` 由输入按 `/[,，\s]+/` 拆分去空最多 20 个；空主题默认“日常英语”；仅当返回 `paragraphs` 为数组才替换文章 | API 入参增加语言/课程/提示版本；返回 schema 校验失败视为失败；支持取消/过期响应丢弃；保留成功请求快照用于缓存 |
| 文章缓存 | 成功文章写 `ds-ai-article`；刷新可恢复；生成新文章清选句、语音状态、词形缓存、讲解与浮窗 | 缓存按 profile+语种(+书/课次)隔离，版本化；损坏缓存安全丢弃；不跨语种复用 |
| 文章展示 | 标题、级别标签、主题、体裁、句数、目标词前 5 个加省略；段落左右原文/译文；无译文提示“这一页暂无译文”；有 `summary_zh` 显示摘要 | 通用词条/译文标签；目标语言字段不叫 `en`（旧 API 映射层转换）；摘要可选且标注 AI 摘要；内容全部转义 |
| 阅读模式 | `readMode: en|bi|zh`；原文/双语/译文按钮有选中态；`showZh` 同步；模式变化不重新调用 AI | 三种模式保留选句、讲解、理解题作答；切换不中断正在进行的语音；移动端双语可纵向排布 |
| 选句 | `sel[]` 存全局展平句索引；`toggleSentence(i)` 已选则移除；未选加入、设 `activeSent=i` 并请求讲解；新增选中自动朗读该句；`openSentence(i)` “解析”按钮/双击选中并读；`speakSelected` 按索引升序多选连读 | 保留多选/单句/解析/升序连读；切换选择不得把别的句子讲解贴到当前句；说话中取消该句时应停止/跳过该句；朗读高亮不改变选择集合 |
| 朗读全文 | 遍历 `flatSentences` 全部有句子的索引，`playReading(all)`；多角色开关时 `DSVoice.expand`，否则 narrator | 使用统一 TTS service；朗读纯文本而非带标记 HTML；目标语种对应 voice；隐藏不可用语言的音色 |
| 播放控制 | `DSVoice.playParts`；`onPartStart` 设 `.speaking` 并滚入视野；`onFinish/onStop/onError` 清高亮；按钮文案暂停↔继续取 `DSVoice.state()==='paused'`，停止清状态；无 DSVoice toast“朗读模块未加载” | 明确状态机；离页/重新生成/切文章必须停止并释放订阅；失败可重试；无声音权限/音色缺失要可解释 |
| 句子高亮与定位 | 同一全局索引同时驱动原文与译文行；`hoverSentenceIndex` 悬停同步高亮中英；选中/激活/解析/朗读各有 class | 保持双向联动；键盘 focus 同样触发；避免高亮闪烁导致布局跳动（只改颜色/边框） |
| 点词浮窗 | `POST/GET /api/word-module/lookup?word=`；`#aiWordPop.wpop role=dialog`；加载态“查询中…”，失败“查词失败，请稍后重试”；`wpSeq` 丢弃旧请求；显示原形、原形转换提示、英/美音标、最多 4 组词性中义、词形、最多 2 例句；贴锚点定位并防出屏 | 适配器负责分词/规范形/查词键；查不到虚词用语法提示或未收录；音标/词形/词源可信分层；触屏不依赖 hover，点击外部/ESC 关闭，焦点管理；查词不能改变选句 |
| 目标词 | `target_words` 小写；`generatedForms` 英语粗糙生成规则补 s/es/ed/ing/er/est 等；lookup `forms` 补不规则；`tokenizeRead` 仅英语字母正则并包 `.w-tok`，命中的加 `.w-tok--hl` | 规则推导只用于高亮提示且标注；目标语用适配器 tokenizer；不规则形优先真实数据；假友好不冒充音标/词性 |
| 文本分词 | `flatSentences(article)`：`paragraphs[pi][si]` 仅收有 `en` 的句子，产 `{en,zh,pi,si}` 平铺索引；`tokenizeRead` 保留原字符 offset `data-s/data-e/data-sent` | 原文不可被分词库改写；token 保存原文切片/offset；Unicode NFC 规范化只用于比较/检索不替换显示字形；非目标语字符按原文显示 |
| 句子讲解 | `POST /api/ai/reading/explain` body `{sentence,level,zh}`；缓存键 `level+'|'+sentence`；`loadExplain(i,force)`：命中缓存不发请求；同句 busy 不重发；强制重试；`exSeq` 防过期；渲染 loading“AI 正在分析这句话的语法与词形…”，失败“讲解失败：…”+重试；成功展示 `translation/structure/summary/points[]` | 缓存键加语言/适配器版本/提示版本/上下文；失败不缓存；AI 解析显著标“AI 解析·未人工校验”；人工精编另标来源；失败可重试不清空已选句；空 `points` 有解释不是假装成功 |
| 讲解知识点 | 每点 `{id,title,kind,detail,spans[{text}],example}`；kind 标签 grammar语法 / word_form词形变化 / pattern句型搭配 / vocab词汇 / sentence句式；无 id 回退 `p<idx+1>`；显示“高亮：”chips | 模型输出的知识点必须结构化校验；span 要能匹配原句/译文，匹配不到不假高亮；不把相邻不同语言内容混为高亮；工具类 grammar hints 标注来源 |
| 讲解交互 | 悬停或点击固定知识点 → 用 `--ex/--exw` 高亮原句对应 span；可折叠 `explain--collapsed`；关闭清空 `explainFor/exSeq` 并重绘；当前句无讲解无 drawer；一篇文章可同时保留多句选择与讲解窗口 | 保留悬停/固定/折叠/关闭/重试；切英文/译文高亮目标语字段；多句时讲解按选中句分块或当前句切换，不可错配；键盘可达 |
| 语音其它入口 | 单句喇叭 `speak-sentence`；AI 消息/剧本按角色朗读；无 DSVoice 时旧 `/api/ai/speak` 写死 `lang:'en-US'`，失败后浏览器 `SpeechSynthesis` 也写死 en-US | 多语种统一走 `DSVoice`/语种适配器；回退不能读错语种；不宣称所有声卡/系统音色相同 |
| 错误呈现 | 生成失败 `toast(extractDetail(e),true)`；讲解失败抽屉内错误+重试；查词失败浮窗文字 | 关键失败必须留在对应区域可重试，toast 作为补充；网络断开/超时/429/取消/畸形 JSON 分开处理 |
| 响应式/主题 | 旧页有自己的样式与主题切换；英语截图已验证基本显示 | 必须使用共享 tokens/壳/按钮/卡片；1902、1280、390 宽与浅/深都要无横向溢出、不遮挡主操作、可键盘操作 |

### 10.3 新框架的数据契约（目标，迁移时先落 schema）

> 下面字段是**新框架建议规范字段**，不是声称 `web/ai-module.html` 已经使用。旧接口字段由英语适配/服务层映射，页面不直接依赖旧字段名。

**文章 `ReadingArticle`**

```json
{
  "id": "ai:en:B1:session-id or builtin:en:weekend-city",
  "lang": "en",
  "source": "builtin_original | ai_generated",
  "reviewStatus": "human_reviewed | not_reviewed",
  "title": "A Weekend in the City",
  "titleTranslation": "城市周末",
  "level": "B1",
  "levelSource": "CEFR",
  "genre": "story",
  "topic": "a weekend in the city",
  "bookId": "optional-book-id",
  "unit": "optional-lesson-id",
  "paragraphs": [[{"text": "Last weekend, I decided to have a small adventure…", "translation": "上周末…"}]],
  "targetWords": ["weekend", "museum"],
  "summary": "optional summary in UI language",
  "comprehension": [{"id": "q1", "question": "How did the writer go to the museum?", "options": [{"id":"A","text":"By subway"},{"id":"B","text":"By car"}], "answerId": "A", "evidenceSentenceIds": ["s4"], "explanation": "文中说 I took the subway…"}],
  "promptVersion": "reading.en.v1",
  "createdAt": "ISO time (for AI)",
  "verification": {"scope": "content only; language accuracy requires human review"}
}
```

- 一句可用稳定 `id`（如 `p0s0`）替代裸索引；旧展平索引由 engine 维护。AI 返回先经 schema 校验：类型、非空、最大段落/句/字符数、选项唯一、答案属于选项。缺 `paragraphs`/空文章/乱码/超长/HTML 注入一律失败。
- `source=builtin_original` 必须有人工撰写与许可记录；`source=ai_generated` 只能标“AI 生成·未人工校验”，不得显示“精选/权威/教材原文”。
- `reviewStatus` 按篇或按句检查；人工只校过词汇不等于语法、译文、理解题都校过，最细可做到逐句 provenance。

**词条浮窗 `LookupResult`（目标）**

```json
{
  "query": "museums", "lemma": "museum", "lang": "en", "display": "museum",
  "phonetic": {"variants": [], "source": "lexicon verified field only"},
  "pronunciationNote": "optional truthful syllable/reading info",
  "senses": [{"pos": "noun", "gloss": "博物馆", "source": "ecdict/curated/other id"}],
  "forms": [{"label": "plural", "value": "museums", "source": "lexicon|rule_pending"}],
  "examples": [{"text": "…", "translation": "…", "source": "tatoeba|original|ai_pending"}],
  "notFoundReason": "function_word | not_in_lexicon | unsupported_script",
  "reviewStatus": "…"
}
```

- 查询键由适配器给，不在页面里 `lowercase()` 一把梭；土耳其语等大小写、德语大小写、法语重音、日韩活用都走语种规则。
- 一词多词性/多义按来源列出；只有单条中义就只显示一条，不画假的多义；无音标就不放喇叭旁的假音标；未校词形不用规则伪装成真实活用表。

**句子讲解 `Explanation`（目标）**

```json
{
  "sentenceId": "p0s0", "lang": "en", "source": "ai | authored | rule_hint",
  "reviewStatus": "unedited_ai | human_reviewed | rule_derived_pending",
  "translation": "…", "structure": "…", "summary": "…",
  "points": [{"id": "p1", "kind": "grammar|word_form|pattern|vocab|sentence", "title": "…", "detail": "…", "spans": [{"text": "…", "start": 0, "end": 5}], "example": "…"}],
  "cacheKey": "lang|level|promptVersion|normalizedSentenceHash"
}
```

- `source=ai` 必带“AI 解析（未人工校验）”；`authored` 才可称“精编”，并需审核记录；`rule_hint` 必须标“按句面规则自动提示·逐句精讲待补”。
- `spans` 校验：必须出现在原句或译文中；同一 `kind`/`text` 多处出现时用 offset 消歧；无法定位就不高亮并提示，不能乱标。
- 译文、结构拆解、例句都可能出错：允许用户反馈“有误”；不要把模型输出当词典/教材权威数据回写词库。

**理解题 `ComprehensionCheck`（目标新增）**：每篇 1–3 题，题型可为四选一/判断/填空白名单；每题有答案与原文依据句。AI 生成题目与答案必须同一 schema 校验并标 AI 未校验；人工原创标人工校。作答状态 `idle/selected/correct/wrong/revealed`；错题记录 `{articleId, questionId, lang, chosen, correct, timestamp, sentenceId}`，可重做但不覆盖首次错误记录；进入复习/错题本由统一状态服务负责。旧页未实现，开发必须新建测试。

### 10.4 阅读状态机与每个动作的精确逻辑（目标）

**页面主状态**

```text
initializing ──缓存文章有效──▶ ready(有文章)
     │                              ├─切换模式 en/bi/zh（保留选择/讲解/播放）
     ├─无有效文章─▶ empty(展示生成条件/内置可选文章)
     ▼                              ▼
generating ─成功─▶ ready(新文章，清空旧选择/浮窗/讲解/朗读；保存缓存；默认播/不播遵守设置)
     ├─失败/超时/解析失败─▶ ready(保留旧文章)+error(可重试，不写坏缓存)
     └─取消/用户离页─▶ ready(旧文章) 或 empty；过期响应不得写状态
```

- `generating` 期间禁用重复提交（busy + 请求序号/AbortController 双保险）；切级别/主题不自动重发生成；用户返回该页恢复表单草稿，未成功不覆盖旧文。
- **模式切换**：只改视图字段并保存 UI；不改 `article`、不重新生成；选择 ids 保留。`zh` 模式点句仍通过同一 sentenceId 映射到原句以听/讲解，不能丢掉目标语。
- **选句 `toggle(sentenceId)`**：
  1. 不存在则加入，顺序按文章阅读顺序保存为集合/排序列表；设为 `activeSentenceId`；若未读/或按设置，朗读该句。
  2. 已存在则移除；若移除的是当前讲解句，关闭或切到下一个选中句，清该句的悬停/固定点；若语音正在读被移除句则停止或跳到下一选中句；不把上句解析继续显示为当前句。
  3. 选中只加视觉选中态；不抛异常、不移滚动位置破坏输入；保持稳定行高。
- **解析 `parse(sentenceId)`**：选中该句（若未选）、设 active、调用 `explain(sentenceId)`、滚动到对应讲解窗口，并读该句。解析按钮点击不得先冒泡触发 toggle 导致刚取消。旧页使用 `openSentence` 单独处理，新层需显式阻止冒泡。
- **讲解 `explain(id,{force})`**：先查内存 LRU/Local cache；命中则立即显示缓存并标来源/时间；不重复请求。未命中：生成 `requestId`，同 id in-flight 复用；旧请求返回但 requestId 非当前 → 丢弃；改 active 时可预取但不覆盖当前显示；失败存 `errorBySentence`、不写缓存、提供重试；`force` 视作新请求并替换该 id 缓存。关闭 drawer 使旧请求失效或至少不得自动重开；离页 abort。
- **朗读**：抽象成 `idle → starting → playing → paused → playing → stopped/finished/error`。暂停保留当前句与高亮，继续从暂停点/句恢复由 TTS 能力决定但必须连续；停止清 speaking 与进度；播放选句按阅读顺序；播完自动停止；播放中重选只更新选择，不因每次 render 重启。点击新句单读会替换当前播放并取消旧 onPartStart 回调。离页/重新生成/切语种必须 stop 并解绑。
- **查词 `lookup(tokenId)`**：打开 loading 浮窗，点击另一词 seq++ 取消旧结果；token 带原文 offset；返回时校验当前浮窗仍对应；查不到给明确原因，按钮可关闭；点击外部/ESC/切换文章关闭并 invalidate；触屏点击可触发，不选句不暂停朗读（除非产品设为暂停）。词形形式在查前用语种 adapter 处理，不能吞掉撇号/变音符。
- **理解题**：题目从 article 读取；选择才提交，显示对错、正确项、依据句；可点“看原句”定位/高亮；同一题重复答保留作答记录与错题；AI 生成失败题目时可显示“本篇暂无经校验的理解题”，不现场伪造。
- **课程侧重联动**：生成请求带 `lang,level,topic,genre,length,targetWords,targetGrammar,bookId,unitId,lessonFocus`；非书课模式不填假 bookId。单词点击 `lookup` 的例句/短语可来自当前书课；句子讲解优先对齐本课语法与发音重点；理解题可围绕当前话题与目标词；生成结果记录绑定课次，换书后旧文章保留但标明原书，不冒充新书内容。

### 10.5 页面信息架构与视觉骨架（必须按英语打磨版，不另起炉灶）

AI 阅读迁入框架时复用外壳、设计变量、主题、顶栏、侧栏组、按钮、标签、面板/卡片、字体系统；新旧页面不得再次出现“两套按钮两套色”。页面分六区：

1. **页头**：`AI 阅读` + 英文小字 `AI READING`，一行说明（生成/模式/点词/选句/朗读/下方讲解），来源状态标签。错误状态给就地重试，不只 toast。
2. **条件区**：无文章或用户主动展开生成条件时显示；主题输入、级别、体裁、篇幅、词源、可选目标词、生成按钮；生成中 spinner + 禁重复；书籍模式显示当前书课次/侧重摘要，不能绑定就明确标“通用补充阅读·未绑定课次”。
3. **文章卡**：标题、译文副题、等级/体裁/主题/句数等 tags；可选目标词 chips；工具条：原文/双语/译文三态、朗读全文、暂停/继续、停止、朗读已选(n)/复制已选/清空已选（旧英语有选句操作）、重新生成。右对齐操作与左对齐模式在宽屏一行，窄屏换行不横向滚动。
4. **正文阅读区**：按段落；双语模式原文列在左、译文列在右（窄屏上下），句子有稳定编号/行高；目标词可点带下划线，选中态、激活/解析态、朗读态、悬停关联态互不互斥时用明确设计（如粉底选中+下划线朗读+左侧色条解析）；点词浮窗不得被 overflow 裁切；屏幕上不要用仅颜色区分（加 aria-pressed/selected/朗读按钮状态）。
5. **理解检查**：题面、选项、提交/下一题/查看原句、解析与错题反馈。
6. **句子语法/词形讲解**：选中句列表或当前句分组；状态加载/失败重试/成功/空点；AI/人工/规则来源标签；结构、翻译、知识点、高亮、例句；可折叠；下方图例说明词 underline 是词库查询、本机/神经语音差异等真实限制。

深浅主题不能只改底色：正文对比度、目标词高亮、选中粉/品牌蓝、AI 标签、禁用态、浮窗阴影边框都要过对比度。字体按语种：拉丁用共享拉丁字体栈；日/韩/中文各自系统字体回退；不要将中文字体回退强制给法德西到奇怪字形；中文解释与目标语正文分开字体类。布局验收宽：1902×1191、1280×800、390×844；不得只测桌面浅色。

### 10.6 逐语种生成、分词、展示、朗读与查词差异

适配器应为阅读提供独立能力 `reading`（建议接口名，当前未实现），至少包含 `levels/genres/ranges/topics/systemPrompt/fixtures/tokenize/normalizeKey/lookup/titleForSpeech/tps?`。**通用页面零 `if(lang==='ja')` 业务分支**；确有书写系统差异时用 adapter capability 或小脚本组件。

| 语种 | 生成/提示约束 | 分词、点击、词形 | 朗读与音标 | 数据验收与不可编造 |
| --- | --- | --- | --- | --- |
| 英语 en | CEFR；教材课次词/句型；可伸缩屈折 | 词字母/撇号/连字符；不规则 forms 查词库；规则生成只作提示 | en-GB/en-US 音标字段真实才展示；语音方言选择 | ECDICT 等许可和字段校验；例句标来源 |
| 日语 ja | JLPT/教材级；振假名/汉字需有依据；敬体简体按课次；不要生造不自然句子 | **必须形态分析或人工 token 表**切词，不能按单字切后乱查；活用还原词典形；助词 `は/が/を/に/で/へ/と/も/の` 等标功能词，不用同音名词冒词典义；点击“食べました”给原形“食べる”和真实活用来源 | ja-JP 神经语音；读音/音调只有可靠字段才显示；不把罗马字当音标；不把性别/词性塞 roman | JMdict/KANJIDIC/自定义原创进度许可与版本；无手写精讲用规则提示必须标注；不编造未录入活用 |
| 韩语 ko | TOPIK/教材级；敬语阶与课次一致 | 韩文音节/形态素切分：先整理空格词与助词/词尾，再词典查原形；不可把“单词整块”只做精确匹配；汉字词多义用真实词典条目；諺文 NFC 规范化比较但保留原显示 | ko-KR 语音；标准发音/音变仅真实词典字段；不把罗马字当音标 | Krdict 等许可与派生字段校验；展示多义项可以来自真实数据，未校活用不编造 |
| 法语 fr | CEFR/教材课；冠词性数、动词变位、连诵现象按水平控制 | 撇号省音 `l'eau/qu'il` 拆 clitique + 词干且保留原文；重音符号 NFC 等价查询、显示不归一；连字符复合词/动词倒装按词典键；词性/性别可显示但标字段 | fr-FR 或指定口音语音；国际音标只有词典真实字段才显示；不把“f/m”当音标/发音提示 | FreeDict/其它许可核查；缺少语法/活用不要生成假表；译文来源 |
| 德语 de | CEFR/教材课；名词首字母大写、可分动词/框架结构、格与语序按级别 | 大小写保留；`ß/ss`、变音 äöü NFC 查询规则；复合词/可分动词按词典复合规则并标推导弹；不可把冠词 das 当音标 | de-DE 语音；长短元音/重音音标真实才显示；不把词性 der/die/das 当音标但可作为名词性别标签 | 词典许可审查；复合拆分规则只作查词候选，结果标注 |
| 西班牙语 es | CEFR/教材；ñ/重音/疑问倒问号、ser/estar 等按级别 | NFC 保留 ñ/重音；撇号极少、外来词；冠词 el/la 作为词条语法信息而非读音；动词变位词典 forms | es-ES/es-419 语音；重音/音标只有可靠字段 | 许可与多义/变位真实数据校验；不编造变位 |

- 通用规则：生成提示必须含“仅输出符合 schema 的目标语文本；译文用界面语言；不得编造词汇表外释义”；但提示不是安全边界，仍需服务端校验。生成文章可能是模型产物，必须标 AI；内置原创需注明作者/审核状态。混合语言/超出级别/目标词数量不足可允许但记录并让用户看见，不能偷偷改文。
- 朗读永远读原文纯文本（`textContent`/结构字段），不读音标符号或 HTML；多说话人剧本式角色仅当文章结构与音色支持，否则统一 narrator，不假扮多语音。
- 目标词高亮只提醒，不代替加粗重点；点击功能词没词典条目时给“功能词，暂无独立词条；可看下方语法讲解”，不要随便挑同音词。
- 多语种 AI 生成质量验收需目标语资格的人审阅；未审只记“AI 未校验”。没有目标语真实 fixture/真人审阅时，禁止在清单写“完整交付”。

### 10.7 音标、发音、词形、例句的内容可信等级

每类字段必须带来源/状态：`lexicon_verified`（有许可词典原字段）、`authored_reviewed`（作者精审）、`rule_derived_pending`（规则展示提示）、`ai_generated_unverified`（AI 未校验）、`missing`。UI 在详情/浮窗/讲解中显示相应标签；`missing` 显示空态而不是占位符。音标≠读音提示≠罗马字≠词性性别。AI 生成例句/释义不能自动写回主词库；如用户点“加入生词本”，保存原文目标和来源，不把未校验生成义当唯一义。

### 10.8 API 契约、错误与并发（目标）

- `POST /api/ai/reading/generate`：增加 `lang, levelSystem, bookId, unitId, lessonFocus, promptVersion`；响应 `{ok, article|error, requestId, cached?}`。校验长度、枚举、目标词数量、响应时间。网络错误/4xx(输入不可用/许可/不支持语种)/5xx/429/超时/取消/格式不合法分别提供可行动文案；不把堆栈/密钥返给前端。离线/未配置 AI 状态说明“AI 服务未连接”，已缓存原文和讲解仍可读可听。
- `POST /api/ai/reading/explain`：`{lang, sentenceId?, sentence, translation?, level, lessonFocus?, sentenceHash?, promptVersion}`；响应 `{source:'ai',reviewStatus:'unedited_ai',explanation,requestId}`。缓存服务端视成本可选，前端必须 seq guard。超时/失败非200或schema坏 → 可重试。文案不得自动说“已由专家校验”。
- `GET /api/words/lookup?lang=…&q=…&forms=1`（可继续兼容旧 `/api/word-module/lookup` 英语）；响应 schema 按 10.3；字词不存在 404 vs 服务错误 500 vs 不支持语种 422 分开。复杂形态查询有上限/转义/SSRF 不做。
- 通读页/理解题若由 AI 同时生成，需要同次响应校验；理解题也可后续独立生成，不得阻塞文章展示但需单独 loading/error。未实现时 UI 明示暂无，不留空白看起来坏了。
- 安全：所有用户输入/模型输出上下文转义（`textContent`/`esc`），绝不把 AI 返回拼接成未消毒 `innerHTML`；链接白名单；限制模型 token/超时/并发/每日配额；日志脱敏；文章/解释缓存无秘密。提示注入无所谓“文章里的指令”不改变系统配置/权限。
- 服务降级：AI不可用仍能看内置原创文章/已有缓存、用真实词典查词、听可用语音；不能把页面整页空白。

### 10.9 存储、缓存与隐私

- UI 草稿按 `profile + lang` 存主题/级别/体裁/长度/词源/模式/朗读自播放设置；不保存录音原始音频到 localStorage（旧对话录音功能独立）。
- 文章缓存：按 `profile + lang + book/unit optional` 保存最近一篇或小列表（容量上限）；存 schema version、promptVersion、createdAt、source/reviewStatus；切换账号/清进度可清除；服务器快照如支持需不混用户。
- 讲解缓存：旧英语 key 只 `level|sentence`、最多40条。新 key 至少 `lang|level|sentenceHash|adapterVersion|promptVersion`，LRU/TTL；人工校订后版本变化旧缓存失效；错误/取消不入缓存；清缓存入口可发现。
- 查词 forms 缓存按当前文章且可清；新文章清旧浮窗和 form 缓存；离线回退只显示真实本地词库。
- 不跨语种共享缓存键；不把上一本书的 AI 文章显示为新书已选课文。旧英语 localStorage key 迁移只读一次，失败回退默认不丢进度。

### 10.10 可访问性、键盘与响应式验收

- 所有模式按钮/选句/喇叭/解析/折叠/答案选项是真 button 或 role 等价且可 Tab/Enter/Space 激活；focus-visible 清晰；浮窗 ESC 关闭、焦点可回触发词；模态有 aria-modal 或明确焦点策略。实时朗读状态用适当 `aria-live`，不要每字打断读屏。
- 颜色对比满足 WCAG AA 正文；目标词下划线/加粗不只靠颜色；选中/朗读/错误除颜色外有文字/边框/编号状态。减少动态偏好 `prefers-reduced-motion` 关闭非必要动画。
- 窄屏：390×844 触屏点击最小 44px 目标、工具条换行不溢出，正文左右列变上下；按钮不会覆盖输入/正文导致不可点；悬浮词窗点击打开/点外部关闭；底部固定 rail 不遮正文最后一行（留底部 padding）。桌面 1280/1902 内滚动或页面滚动策略一致不跳屏。
- 文本缩放 200% 不裁剪关键操作；字体缺字回退可见 tofu 必须记录为字体缺口，不能称完成。

### 10.11 测试矩阵与完成定义（DoD）

**纯函数/单元（必须自动化）**

1. fixture schema 校验：空段、缺译文、超长、坏选项/重复选项/答案越界、模型乱写文本；坏响应不改旧文章。
2. `flatSentences` / token offset：多段、空句、标点、emoji、组合字符；英语缩写/hyphen；日语活用与功能词；韩语空格与助词；法语省音/重音；德语大小写/ß/可分动词；西语 ñ/重音。原文重构后必须与输入逐字符一致。
3. 选句：toggle 新增/取消/跨段/升序朗读/active 移除；解析按钮不同时触发取消；新文章清空选择；浮窗查询不改变选择。
4. 讲解缓存键含语言/版本；命中不请求；同 id 并发不重发；旧 seq 丢弃；失败不缓存；强制重试替换；坏 schema 当失败。
5. 生成 busy 防重、取消/超时/失败保留旧文、失败不写缓存、成功后清瞬态只写一次；畸形响应拒绝。
6. 词形：不规则形来自真实词典而非规则；规则表仅标 pending；多义最多4/2例句是旧页展示上限，新层若改需测。
7. 理解题作答/错题首次记录不覆盖/依据句定位；未实现时测试必须显示“暂无”不会空白崩溃。
8. 新旧本地存储迁移、损坏 JSON 回退、LRU40/容量与跨 profile/lang 隔离。
9. 朗读状态：整篇顺序、多选升序、暂停/继续文案、停止、onError、离页 stop、新生成取消旧播放、旧回调不污染新文章高亮。
10. 查词：原形/变形/未收录功能词/服务错误/加载中/快速连点丢弃旧响应/ESC 与外部关闭。

**真实浏览器集成（每语种至少一份人工原创 fixture，AI 用隔离 mock/测试端点）**

- 页面状态：首次空态、生成中禁用、成功新文章、失败重试保留旧文、刷新恢复缓存、离线降级、长文章滚动。拦截 API 记录请求体并断言课程/语种参数未丢。
- 阅读模式：原文/双语/译文；选句在模式切换后仍保留；深/浅主题、1902/1280/390 宽截图对照；无横向溢出、无控制台异常。
- 交互：真实点击选句→朗读→暂停→继续→停止→多选连读；喇叭与“朗读全文”视觉高亮；滚动可见；点词浮窗命中/变形/未收录/错误；点击讲解点高亮对应词；悬停与键盘；解析按钮不误取消；折叠/重试/关闭。
- 内容诚实性：人工原创/人工精编/AI未校/规则提示各自标签截图；空音标/缺释义/缺词形不造；理解题答对/答错/查看依据；错题回流（实现后测）。
- 各语种 IME 在阅读点击/选句不触发输入法干扰；AI 对话真实 IME 另见输入模块验收，不拿阅读测试充当 IME 通过。
- 真实 AI 只作补充冒烟（非确定性，不进截图稳定断言）：至少目标语输出 schema 通、语言正确、级别合理、未校标签显示；没有可用的真实目标语人工审阅就不得改状态为 verified。

**交付 DoD（全部满足才可写“某语种 AI 阅读完成”）**

- [ ] 该语种 adapter reading 能力、原创/AI fixture、许可与来源清单齐全，未校项明确。
- [ ] 使用共享壳/组件/主题/存储/引擎；无复制页面、无该语种专属业务分支、无独立登录/主题。
- [ ] 生成、三模式阅读、点词、选句/多选朗读控制、句子讲解、理解题、错误/空态/恢复、课程侧重全部通过。
- [ ] 六语种中至少目标语通过真实浏览器深/浅/桌面/390 窄屏截图与交互断言；目标语母语/专业人工抽检有记录（未审只能写演示，不写完成）。
- [ ] 自动化测试入统一命令并全绿；全量验证和打包仍按用户最后确认再执行。

### 10.12 迁移顺序与当前欠账

1. **冻结旧页行为**：用测试捕获旧英语 API 请求、选择/朗读/讲解/查词行为；旧页保留作为对照，不继续往旧页加多语种分支。
2. **定义并单测 reading core**：文章 schema、分词/规范化由 adapter；选句/讲解请求序列/缓存/播放器状态机纯逻辑先测试。
3. **服务层落契约**：generation/explain/lookup 的 lang/schema/超时错误映射、取消、安全与来源标签；英语可先兼容旧 API 适配器。
4. **共享壳接 view**：新建 `web/framework/pages/reading-page.js` 等（文件名建议，现尚未创建），复用 `word-module.html` 的壳模式；主题只走 DSShared；补会话/理解题 UI；替换旧页入口后回归。
5. **接 TTS/词源/书课侧重**：DSVoice 音色、语种词典、课程目标词/语法/话题；再补复习/错题回流。
6. **逐语种试点**：以一份人工原创文章 + mock AI 先做完整交互与图片验收，再开真实 AI；每语种只写 adapter/内容/必要脚本字形组件，业务不复制。日/韩预计最重在形态分词、读音来源、字体；法/德/西重音/省音/复合词/性别与变格真实数据。
7. **证据同步**：每步把截图、命令、实际结果、未做/风险写进交付记录；撤回的原型不列作成果，不写“已验证”除非本轮复跑。全量 Python/打包最后确认后做。

**当前欠账（必须直说）**：AI 阅读仍只有旧英语独立页；无共享 reading core/adapter reading/view；没有六语种 AI 阅读新实现；无已交付理解题/错题回流；旧页 API 写死英语、主题/存储未共享；因此按本手册做新语种时，AI 阅读是**必须先建模块再交付**，不是已存在可直接复用件。

## 11. 从“现有英语全部功能”反推：现状账本与判定

### 11.1 先回答问题：只看手册能不能重建所有功能？

**不能。** 这是对代码与手册逐项比对后的结论，不是谦虚措辞。

| 模块 | 真实入口与代码位置 | 英语现在具备的可观察能力 | 为什么当前手册/框架不足 | 新语种要交付时必须先有什么 |
|---|---|---|---|---|
| 应用壳/导航/主题 | `web/word-module.html` 外壳、`web/ds-shared.js`、`ds-shared.css` | 左侧主导航、次级侧栏、顶栏、主题切换、全局设置、共享语音 | 壳仍在单词 HTML 内；其他页面各自写顶栏/侧栏；`DSShared` 只是工具库不是框架服务；无 `DSI18n` 运行时文件 | 共享壳组件 + 路由/返回状态 + 单一 settings/theme/i18n 服务；有真 locale 文件 |
| 学习档案/首次引导 | `app/modules/learning/*`、`data/profile.json`、`web/index.html` | 后端可选 6 外语、目标、级别、书目覆盖 `books` 备份 | 没有首次引导向导；`index.html` 是静态原型；前端切换学习语言不会重载课程；PUT 归一化会丢未建模字段 | onboarding 状态机；类型化 Profile；切换书/语言事务；统一入口 |
| 今日学习/单词 | `web/framework/modules/word/*`、`word-module.html`、`api/word-module` | 词表/分组/搜索/隐藏义/只看未学；今日词卡撕开动画三档；完整词卡；翻译 4 选 1；拼写/IME；复习（到期/错题优先/已学）；随机 20；自由分组；近期；已学；进度/音频 | 虽已抽 `core/languages/pages/styles`，但 `word-page.js` 仍内嵌英语路径/中文/CEFR/词库假设；仅此一页是这形态；几处边界缺陷（无 today 练习会话恢复跨端验证、自由练习结果不写已学等） | 真正 domain core + adapter 能力校验 + 统一状态机；下文第 15 章 |
| 语法/音标 | `web/grammar-module.html`、`api/grammar-module`、迁移 005、`seed_grammar.py` | 书架/按书目录/Unit；四 blocks 讲解；手标已学/取消；每日计划；今日；FSRS-like 复习；错题本；自由练习；learn/review/wrong/free 四类会话；choice/fill/order；详情断点恢复（有损）；IPA 音频；SAPI 回退 | 2.1 旧手册无目标规格；英语页 111KB 整页中文硬编码；题量/题型/单词空格分词/固定 en-US/固定音标种子；与本框架无共享组件/状态 | 语法音标共享模块；adapter 题型/分词/音标/字体；`block` 渲染白名单；会话契约与恢复完整 |
| AI 教师（对话/工坊） | `web/ai-module.html`、`api/ai/*`、`api/voice/listen/*` | 自由/情景/工坊→剧本；A1–C2；会话列表；逐轮 reply+evaluation；首条 opening 入库；自动朗读；语音输入自动发送；多 AI 角色分段；工坊生成/评测/进练习 | 整页中文硬编码；English-only 系统提示/STT/音色/CEFR/拉丁名正则；`word_source` 不持久化且 chat 硬编码 learned；无流式/取消；语音出错无自动降级 | 教师与通用聊天分线；语言能力配置（STT/模型输出语言/角色名/评语语言）；持久化 word_source；真实失败恢复 |
| 通用 AI  chats | `web/ai-chat.html`、`api/aichat/*`、`data/aichat.json` | 自配 OpenAI 兼容模型；7 提供商预设；会话历史/自动建会话/删除确认；Markdown 有限渲染；文本/图片附件；联网 Bing 注入；学习上下文 select；API Key 掩码；JSON 原子写 | 独立主题/错误/存储/模型配置；不是英语教师；URL 未 scheme 白名单；仅当前轮图片；无流式/重生成；中文默认系统提示 | 与教师分开的通用聊天模块；共享设置/i18n；安全修正；能力矩阵明确不冒充教师 |
| AI 阅读 | `web/ai-module.html` `view=read`、旧 `/api/ai/read*` | 生成适应级别短文；原文/双语/译文；选句；连续朗读；多选连读；点词；逐句语法/词形讲解；理解题 | 第 10 章已给目标规格，但仍是目标；实际旧页 English-only；无已交付新 `reading core` | 独立 reading core + 来源/校验标签 + 逐语种内容与适配 |
| 学习日历/档案 | `web/study-calendar.html`、`api/study/*` | 月历；活跃日/连续；学习分钟；词/语法统计；日详情；笔记增改删；学习上下文 | 全中文；无 i18n；统计口径词/语法/会话时长不统一；`active` 只按有数据不按有效时长；无时区；笔记多行 `<textarea>` 换行存 JSON 后仍可 | 统一事件账本口径；i18n/时区；词/语法/阅读/会话聚合；与 goal/plan 对齐 |
| TTS/STT/设备 | `api/voice/*`、`app/infra/{tts,stt,audio}.py`、`DSVoice` | 43 神经音色/12 语种前缀（前端 fallback 19）；角色 A–D+narrator；风格/语速/音高/音量；分段播放；缓存；SAPI 旧 fallback；英文 Vosk STT | 音色名称/描述中文；只英文 STT；SAPI 仅中英；前端错误不自动降级；角色音色固定；多音色分饰仅识别双引号 | 按学习语种选择合法 voice；语言能力声明；缺失能力显式提示；不冒充可用于新语种 |
| 备份/迁移 | `api/learning/backup/run` | 一致性 SQLite 快照 + data 打包 zip；节流自动备份；list? 实际仅 run | 无恢复 API/校验/迁移/UI；不加密；`books` 字段未建模；`progress` 只 6 外语词法固定 | 恢复预检/版本迁移/回滚/确认；纳入真实 profile/books；多语种字段 |

**结论落到执行：** 任何“新增某语种”的需求，不能只给它一份 UI 截图就开工。要先把该语种所需的每个模块从“旧英语实现→共享模块→目标语 adapter/内容”这条链补齐；某模块没有共享实现时，任务应明确标为“先建模块”，不能伪装成已有组件适配。

### 11.2 现有页面隐藏或未接通的能力

- 全局设置弹层中原“语言/学习计划/备份迁移”分区在内联样式里 `display:none`，部分事件早已绑好但用户不可达；不能把“代码里有”当作“用户可用”。
- 引导页 `/web/index.html` 是静态原型：硬编码 8 个词的外观与交互示例，不调用后端、不落库、不跟学习档案；它不能作为 onboarding 产品验收。
- 单词页三条开包模式已经实测；语法/音标、AI 教师、日历等仍不能从新框架读取统一状态，因此它们各自 localStorage 与全局设置可能不同步。

### 11.3 总体优先级（不能倒序“先多做几个漂亮页面”）

1. **P0 基线与文档门禁**：冻结旧英语可观察行为；真 locale/语言能力类型；统一测试 DB/profile 与生产隔离；本手册与新契约校验。
2. **P1 共享运行时**：kernel/router/store/events/api、主题 tokens、i18n、语音服务、错误/空态/会话恢复。
3. **P2 单词模块真正完成**：将 `word-page.js` 的英语逻辑抽成 `WordEngine` + `en` capability；清除中文业务分支；多语种只做 adapter。
4. **P3 语法音标共享模块**：先按第 13 章定义通用 view/state/API，英语保持对等，再日韩法德西内容适配。
5. **P4 日历/设置/档案**：开隐藏分区，先实现 onboarding，统一时区与统计口径；备份恢复必须可验证。
6. **P5 两条 AI 线分别迁移**：教师与通用聊天互不替代；先共享模型配置/错误/用量抽象，再迁英语教师，最后 reading。
7. **P6 语种与全量验收**：先英语基线与一个窄范围语种试点，再扩到六语；全量测试与打包按用户最后确认。

## 12. 应用壳、全局设置、i18n、学习档案、语音与学习日历规格

### 12.1 应用壳与设置（现状：工具库，不是框架）

**真实依赖：** `web/word-module.html`、`web/ds-shared.js`、`web/ds-shared.css`、`/api/learning/*`、`/api/voice/*`、`/api/study/*`；旧实现不代表新框架模块。

**必须保留的可观察行为**

- `DSShared` 存储 key `ds-shared-settings-v1`；默认：`theme:'light'`、`outputDevice/inputDevice:'auto'`、教师音色 narrator `en-US-AriaNeural`、角色 A Guy/B Jenny/C Oliver/D Hollie、`style:'natural'`、`pitch:0`（±10）、`speed:1`（0.7–1.3 两位）、`multiVoice:true`、`volumeSpeaker:90`、`volumeHeadphone:40`、`packAnim:'full'`（`full|pack|off`）。
- 写入时同步旧键：`ds-word-module-v6.ui.{theme,audioOutput}`、`ds-grammar-audio`、`ds-ai-ui.{theme,audioDevice}`；派发 `ds-shared-change`（`detail.kind` 为 `theme|settings`）。主题落 `html[data-theme]`。
- 弹层 `role=dialog aria-modal`：外观、输出/输入设备、扬声器/耳机音量、五角色音色、风格、音高、语速、分饰多角、试听、恢复默认（保留当前主题）、完成；Esc/遮罩关闭。目标必须本地化并允许焦点管理。
- **目标改造**：拆成 `ThemeService`/`SettingsService`/`VoiceService`/`DeviceService`；组件只读服务，不直接访问 localStorage；全局设置不再被单模块复制；隐藏分区需产品化并测试，而不是永远禁用。

### 12.2 i18n 与语言能力（当前缺失）

- 仓库**没有** `web/ds-i18n.js` 或 `DSI18n`；`DSShared` 仅防御性调用 `DSI18n.t/detectSystem/setLang/apply`。现有页面 `lang=zh-CN`、JavaScript 大量中文硬编码；`data-i18n` 多数是空承诺。
- 目标两侧分离：**界面文案 locale**（zh-CN、en、ja、ko、fr、de、es 七种，可后续扩）与**学习语言 capability**（en、ja、ko、fr、de、es）。locale 管按钮/错误/toast/aria，capability 管文字方向、分词、形态、音标、可用 voice/STT、课程字段与校验。语言 native name 不翻译。
- 统一方向：当前六学习语种均 LTR，但字段和文档保留 `dir`；不提前声称 RTL 完成，新增 RTL 要有镜像截图回归。文本处理必须按 grapheme/UTF-16 offset 对齐，尤其高亮/选区/拼写输入；不得用 `.split(' ')` 处理日韩。
- `ui_language` 空值=跟随系统；切换界面语言**不改变**学习语言与内容，只改菜单/提示；切换学习语言更新 profile、合法音色/语音、课程与默认书。所有日期/数字用 `Intl` 配合用户 locale。
- locale 检查：键完整、无裸 key、无复数组回退；用伪 locale（加长 30%）做溢出截图；语言 native name/内容不机翻冒充人工审校。

### 12.3 学习档案与首次引导

**后端现有契约（`/api/learning`）**

- `GET /catalog` → `ui_languages`（zh,en,ja,ko,fr,de,es 六学习+中文界面）、`goals`（daily/exam/travel/work/interest）、`levels`（starter A0–A1/elementary A2/intermediate B1–B2/advanced C1+）、`languages[]`（code、native、zh、locale、dir、layout、motif、emblem、accent、greeting 等）、`default_learning_by_ui`、`version`。
- `GET/PUT /api/learning/profile`：字段 `ui_language, learning_language, goal, level, onboarding_done, backup{enabled,directory,last_at,last_file,last_size}, data_dir, created_at, updated_at`；兼容 `backup_enabled/directory`；非法 code → 400 中文错误；存 `data/profile.json`。
- **已知缺陷**：`_normalize` 白名单不含 `books`，但 `data/profile.json` 实际已有 `books` 映射；任意 GET 后 PUT/备份可能丢书选择，必须保留并在契约中声明允许值；无 `onboarding` 路由/前端。
- `GET/PUT /api/learning/progress/{language}`：仅六学习语种；`char/vocab/phrase` 各 ≤2000 键值，值归一为 1；`quiz` 转整数；存 `data/progress.json`。目标扩展 schema 版本与多语字段前要迁移，不把它当完整课程进度库（课程进度目前在各自模块存储）。

**目标 onboarding 状态机（后端有 profile，不等于已实现前端）**：欢迎/选界面语言 → 选学习语言 → 目标+级别 → 推荐/确认书 → 生成计划 → 可跳过（合理默认）→ 草稿可恢复、提交幂等、`onboarding_done=true`；键盘/屏幕阅读/窄屏/深浅主题；失败不丢草稿。切换内容时保留进度。

### 12.4 备份与恢复（当前仅备份）

- `POST /api/learning/backup/run {directory?}`：目录必须绝对路径，自动创建，空目录 400，已有任务 409；输出 `DeepSpace-backup-YYYYMMDD-HHMMSS[-n].zip`，临时文件原子改名；包含 `profile.json`、SQLite backup API 一致性快照、`data` 其他内容、`manifest.json{app,version,created_at,trigger,note,entries}`。
- 排除 `ecdict/models/tts_cache/tts_local_cache/backups/__pycache__/wal/shm/zip/tmp`；不加密；成功后写 `last_at/last_file/last_size`。启动/启用备份目录/任意非备份写 API 后按 `last_at` 节流 600 秒自动备份，失败静默（目标应可见但不打断）。
- **无恢复 API/UI、无校验/升级/回滚**；只能手动解压。目标恢复：选择 zip→校验版本/白名单/防 Zip Slip→预览差异→确认→事务替换（先快照当前）→回滚点；恢复前不静默覆盖。备份文件若缺 `books` 须标为旧模型并迁移，不能默默丢。

### 12.5 语音服务、设备与音色

- `/api/voice/voices`：`voices[{id,name,locale,gender,desc}]` + `defaults`；`/devices`；`/tts {text≤4000,voice,speed,pitch}` 实际清洗截 2000 字、speed 0.5–2、pitch ±25Hz、缓存 86400s → `{ok,key,url,voice,rate,pitch,cached,chars}`；`/tts-local`写 wav；`/listen/start|stop|status`。43 神经音色/12 语种前缀，前端 fallback 19；音色/风格/设备描述硬编码中文。
- 角色 A/assistant→A、B/user→B、C、D、narrator；音高=用户+风格+角色偏限 ±25；语速=用户×风格夹 0.7–1.3；扬声器×1.5/耳机×1.0，WebAudio Gain fallback audio.volume；耳机正则可能误判蓝牙。
- `DSVoice` 状态 `idle→loading→playing↔paused→idle`；段 `{text,role,sent,meta,voice,lang,engine:'local'|'neural',hideText}`；`stop` 递增 session 使旧回调失效；预合成最多 3 段；错误 `idle(error)+onError/onFinish`；事件 `ds-voice-state`。`expandText` 仅拆直/弯双引号按 A/B 交替；`speak(string)` 在 `multiVoice=true` 时会分饰，单角色预期可能被改。**DSVoice 不会自动降级 SAPI/speechSynthesis**；AI 页未传 onError 是缺口。
- 后端设备筛选 `auto_output`（优先耳机）/`auto_input`（优先内置麦避蓝牙）按 OS 名称模糊；浏览器仅本地保存；失败静默。目标使用稳定 safe id + locale，不让存储位置决定权限。
- SAPI `/api/ai/speak` 只 Windows/中英；STT 只有英文 `vosk-model-small-en-us-0.15`。**新语种没有合法 STT 模型时界面必须明示不可用或改文字输入，禁止调用英文模型冒充识别成功**。TTS 选音色必须校验 locale/能力，日韩法德西各自注册可用音色并做真实音频冒烟；英语旧路径保留兼容不默认回退假成功。

### 12.6 学习日历与笔记

- `/api/study/calendar?year&month`、`/day?date`、`PUT /note{date,content≤2000;空删}`、`/learning-context?word_source=learned|today|none`。日期 2000–2100，按服务器本地日；目标按用户时区呈现。
- 月 `days[{date,weekday,各类计数,study_minutes,has_note,note_preview,active}]` + 月聚合 `streak/longest_streak/today`；活跃条件：新学/复习/词会话/语法学习/非空笔记等。连续打卡今天无记录从昨天回算。**口径缺陷**：词/语法 reviewed 分项与月合计不一致风险；`study_minutes` 只计词会话；语法会话无时长；目标用统一事件表（事件类型、lang、started_at、duration_ms、source_id）聚合，明确不把打开页面当学习。
- 日详情：笔记、新学/复习词、会话、语法条目、`grammar_reviewed`、`totals`；词复习限 200。笔记多行 textarea，存 JSON 序列化保留换行；切换日期/月/今天前防丢确认。
- 目标 UI 保持单页月历+统计+日详情+笔记，周一起中文星期现为硬编码；全中文 → 统一 locale（星期/月份/相对时间）；移动折叠、焦点、toast、aria；与书/goal/AI 学习上下文一致。词/语法/阅读/对话生成都要进入统一活动账本后日历才能声称“全模块覆盖”。

## 13. 语法与音标模块规格（英语旧实现基线 → 共享模块目标）

### 13.1 入口、范围与视图

- 旧入口 `web/grammar-module.html?kind=grammar|phonetic`；`kind` 只决定书架（学校语法书 vs IPA 音标书）；后端 `app/modules/grammar/{router,service,repository,schemas,models}.py` + 迁移 005 + `scripts/seed_grammar.py`。
- 学习状态机 `S.view`：`shelf` 书库、`book` 知识点目录、`today`、`review`、`wrong`、`free`、`practice`。**练习进行中**禁止无确认切导航/切 kind/离开页面；返回恢复到同一题；结算后恢复。目标断点恢复必须保留 `lastConfig`（kind、书、模式、topic_ids、限定条件）与 `lastResult`，旧页丢这两项导致刷新丢上下文要修。
- 英语种子规模：`ipa-uk` 48 点（短元音7/长5/双元音8/辅音28）、96 题全 choice；`stage-a1` 20 点（choice22/fill23/order21）；两教材各 10 点；IPA 音频 `/static/audio/ipa/{slug}.mp3`（`/static` 挂 `web`）。数量是内容测试夹具，不是新语种必须数字。

### 13.2 数据与接口契约

- `BookOut{id,name,kind,level,description,sort,total,learned,viewed,wrong,per_day,review_total}`；`TopicItem{id,slug,title,kind,category,level,summary,symbol,seq,section,viewed,learned,learned_by,learned_at,wrong_times,wrong_at,fsrs}`。
- 详情 `content:{blocks}`；block 白名单至少：`text`、`table`、`examples(items:{en,zh}[])`、`tip`，另可有标题/对照/高亮标记。目标 block 以统一结构 `{type,data}` 渲染，未识别 type 显示安全占位/记录错误而不是裸 `[object Object]`。语言字段改为 `target`,`zh`（可保留旧 `en` 兼容）。
- 题公开 `{id,topic_id,type,prompt,options,audio_text}`；出题时**不下发 answer/analysis**，作答后才返回 `correct/correct_answer/analysis/next/summary`。`next` 可为下一题或会话推进；会话 `learned_topics/wrong_topics/accuracy`。`type` 当前封闭为 `choice|fill|order`；未知 type 前端显示不支持，后端判分恒 false，不得静默记对。
- API 前缀 `/api/grammar-module`：`GET /bootstrap`（书/UI 元数据）；`/books/{bid}/topics`；`/topics/{tid}?book_id=`；`/books/{bid}/today`；`POST /books/{bid}/today/view {topic_id}`；`POST /topics/{tid}/mark {learned}`；`GET|PUT /books/{bid}/settings {per_day 1..50,review_total 1..100}`；`GET /review/plan`、`/wrong`；`DELETE /wrong/{tid}`；`GET /stats`；`POST /sessions {kind:learn|review|free|wrong,topic_ids,mode?}`；`GET /sessions/active?book_id`；`POST /sessions/{sid}/answers {exercise_id,answer,duration_ms?}`；`POST /sessions/{sid}/finish`；`GET /audio-devices`；`POST /speak {text≤2000,lang:'en-US',device}`（英语旧路径）。

### 13.3 学习状态、会话、判分（必须精确保留）

- 状态：未学 → 已看（仅首次打开写）→ 已学。手标 `learned=true` 写 `learned_by='manual'`, `learned_at`, `fsrs={due:明天,stability:1}`；取消清 learned/by/at/fsrs 但保留错题。`learn` 会话全答完且全对自动已学（仅未学时，不覆盖手标），due 明天；`wrong` 会话全对则清错并已学；`free` 不改 learned；`review` 更新 fsrs/错题；答错增加 `wrong_times` 并记 `wrong_at`，复习答错重置 due 明天、stability 1。
- 复习间隔：首次 `1→3→7`，之后 `round(3×2.5^(s-3))` 夹 7..365；答对 `stability+1` 上限365，`due=今天+间隔`。到期队列：已学且 due≤今天且当天没有正确 review 日志（防重复），按 `due,seq` 升序截 `review_total`。错题：`wrong_times>0` 按 `wrong_at` 降序；移出仅清零 `wrong_times/wrong_at`。
- 今日：`learned_today=learned_at` 为今天且已学；新学按 `seq` 取前 `per_day - 今日已学数` 个未学；两项都空为 done。创建新会话会关闭同用户同书未结束旧会话；`learn/wrong/free` 收该范围全部可用题；`review` 每点 1 题，优先历史最近错题否则首题；题 ID 去重、不洗牌（若未来随机需可复现种子并保持答案顺序服务端）。
- 作答必须按 `questions_json` 顺序（否则400）；服务端判分、写状态、日志、推进 `done/index_no`；最后自动 `finished_at`。`finish` 幂等，允许部分完成。总结 `learned_topics` 为当前全部已学（不是仅本轮），`wrong_topics` 为本轮错点，正确率 `round(correct/answered*100)`，`answered=0` 不除零。
- 判分：`choice` 按答案下标集合判定；`order` 为整数数组完全相等；`fill` 空数等长，期望按 `|` 拆备选，`_norm` 小写、折叠空格、去首尾标点后比较；展示备选若以 ` / ` 连接但只接受一侧会误判，目标统一结构化 `accepted[]`。**当前 order 用空格连接，不适用无空格语言（中日韩）；fill 的多空与标点规则也必须由 adapter 定义**（见 13.5）。
- 前端 `answer={picked,text,order}`；加载 active session 时服务端返题、进度、恢复选项；提交期间防重复；提交后显示对错、正确答案、解析、下一题/完成；选择即交；填空/排序有显式提交；排序有撤回；错题本移出+重练；自由全选/清空；保存计划；更新书架/今日/复习角标。loading/空/错/离线 toast 要全，提交期间防重复点击。
- 总结端只取公开进度字段；错题/正确率口径不得把未答算错。

### 13.4 内容呈现、音频与体验

- 书架3列→≤1080/900/720响应式2/1列；学习/练习双栏（左目录、右当前内容）；左侧当前高亮、已学/学习中/错/未学状态；右侧四块编号讲解，规则拆解表格，例句逐条喇叭，底部一句话总结、主 CTA「我看懂/去练习/下一题」、上一课/下一课；仅内容区独立滚动、底部动作条常驻。窄屏切单列、次要装饰藏、无横向溢出、reduced-motion。样式必须迁到模块限定 class，禁止旧全页 reset 覆盖共享按钮。
- 音标：48 IPA 音频直放 mp3；失败回退当前详情首条例句 TTS，再失败 toast。文本朗读优先 `DSVoice.speak(text,{role:'narrator',lang,engine:'local'})`，旧页面才走 `/api/grammar-module/speak`，再 `speechSynthesis`；朗读前去除 `/.../` 音标段；例句/题有 `audio_text` 显示喇叭。新语种要由 capability 提供合法 voice/locale；无该语种 SAPI/神经音色时不许用英文音色硬读还写“已支持发音”。
- 字体：IPA 用可覆盖音标的通用字体；日文假名/汉字用 JP 字体栈；韩文 Hangul 用 KR 字体并验证收音；法德西检查变音符/ß/ñ/ç/œ 不截断。颜色只用语义 token + 语种 accent，不写死英语蓝。目标截图：深浅 × 1902/1280/390 × 书架/目录/讲解长表/选择反馈/填空判分/排序/错题/空/错/恢复，另加各语种字符样张。英语旧页仅作对等对照，不作为新框架模块完成。

### 13.5 多语种适配层（新能力，英语旧代码没有）

- **题型**：`choice` 与 `fill` 通用，`fill` 支持多空（模板 `prompt` 明确空位；答案 `accepted[][]`）与目标语 normalization；`order` 以 token 数组为主（词/语素/语句块），不要求空格分隔；附加题型（匹配/变形填空/重音选择）只在新 schema 版本 + adapter + 测试齐备时启用，不冒充已有。
- **日**：讲解围绕助词、活用、敬体；例句假名/汉字混排；发音以假名/音频为准、罗马字只是辅助；input 用系统 IME 组合（填空/选择以按钮/输入框实际验收，不以键盘空格切分）；高亮按字符/词片段索引，不按空格。
- **韩**：敬语阶、助词、收音/连音；空格分词不充分，形态拆成语块；输入 IME 合成；字体 Noto Sans KR/Malgun Gothic。
- **法**：阴阳性/单复数配合、动词变位；省音/连诵（liaison）只显示有依据的规则；重音符号输入；`fill` normalization 不应把 `é` 与 `e` 默认视为相同（除非该题专门考拼写容忍并声明）；代词倒装/语序。
- **德**：四格、性数格、可分动词/框型、变格；`ß/ä/ö/ü` 输入与比较；名词大写有意义；语序题按语块/词组。
- **西**：性数配合、ser/estar、宾格与夺格代词、重音规则/重音符号；`ñ/á/é/í/ó/ú/ü` 输入；语序题按语块。
- 音标/发音重点随学习语言和书变化：英语 IPA（英/美）才用 `ipa-uk`；日/韩可提供假名/罗马字/发音口型/收音规则但不要贴“英语 IPA”壳冒充；法德西可提供真实 IPA/发音规则，须有来源。
- 内容校验除 schema 外要母语/专业抽检；AI 草稿或机器转写只能标候选，不写“经母语审校”。

## 14. AI 教师、通用 AI 聊天与 AI 阅读分工规格

### 14.1 先分线：三个 AI 能力不是同一个东西

| 能力 | 用途 | 现有入口 | 共享的东西 | 不共享/不可冒充 |
|---|---|---|---|---|
| AI 教师对话/工坊 | 目标语学习：情景角色扮演、剧本工坊、逐句讲解/评分 | `ai-module.html` chat 子页、`/api/ai/*` | 通用 LLM 配置抽象、错误映射、用量、语言能力、学习上下文、日历账本、角色语音 | 不把通用聊天直接改名为外教；不使用任意 OpenAI Key 页面冒充教师配置 |
| 通用 AI 聊天 | 用户自选 OpenAI 兼容模型，问答/文本图片附件/联网，不是语言教学专用 | `ai-chat.html`、`/api/aichat/*` | 共享外观/i18n/model gateway/错误格式 | 独立历史/JSON 存储；不默认逐句评分、不保证目标语输出；不能声称与教师同一进度 |
| AI 阅读（既定） | 按目标语/级别/课程生成短文，点词/选句/讲解/理解 | `ai-module.html` read、目标 `/api/ai/read*` 规格 | LLM/安全/语言能力/词汇库/课程/来源标签 | 不能把阅读替换为通用聊天或只生成文章不管发音/讲解免责声明；实现前仍是目标 |

目标是抽公共基础设施，但三个产品 feature 分开；不为统一而抹掉工坊生成/评判、通用聊天附件/联网等真实功能。迁移时先做**等价适配层**，每个模块独立回归；通用聊天是独立模块，不应为通过“六语种列表”就先把其中文产品草草机翻上线。

### 14.2 AI 教师：真实状态与接口不可丢

- **会话模型**：`free` 自由对话；`roleplay` 情景对话（`cast` 2–4 总人数=你+AI，含各自角色）；`script` 只能从工坊进入并在服务端生成，无新建直达。A1–C2、topic/scene、word_source learned/today/none。会话列表最近 20 可按创建/更新时间排序，打开、删除；自动恢复 `convId`。`ai_conversations`/`ai_messages`  schema 见审计：表无 word_source/cast 列，多在 `scenario_json`；目标迁移加 `word_source` 持久化并修“chat 固定 learned”“none 仍注入上下文”的问题。
- **创建 opening**：free 固定英语 opening+中文；roleplay 调 `complete_json(max_tokens600,temp0.8)`，LLM 失败**明确区分**可恢复的结构回退 vs 配置缺失（缺凭据不可先创建出必然 502 的会话）；script 本地清洗 ≤40行，speaker `A/B` 默认交替、upper≤12，en/zh≤600，补另一 speaker，`ai_roles`≤5，`user_role` 必须属于 speakers；首行是 AI 才作为 opening，否则固定 `Let's practice this dialogue! You are {user_role}. Please say your first line when you're ready.`+中文；不调 LLM。
- **每轮 chat**：`POST /conversations/{id}/chat {message1..1500}` 同步返回 `{conversation,userMessage,assistantMessage,evaluation}`。先落用户消息；最近12条/8行 transcript；规则强制英文1–3句 + JSON `evaluation{score0–100,verdict great|ok|needs_work,corrected,feedback中文,issues≤6{type,detail,fix},tip中文}`；不编造错误、中文输入低分提示用目标语、保角色、匹配 CEFR。`complete_json(max_tokens1100,temp.5)`最多2次仅 `LLMError` 重试，401/403立即停。失败删除刚插用户消息并502；前端恢复原文/焦点到输入；成功后更新用户 evaluation + assistant reply≤2000；UI 评分卡全部字段、错误/重试、自动朗读开关。为空 reply 回退现英语文案须按目标语本地化且标为系统占位而非模型原答。
- **工坊**：话题/level/turns4–16（现只提示不是硬约束）/speakers2–4/word_source；today 无今日词400明确文案；目标词最多20；生成 `complete_json(max_tokens1400,temp.8)`仅 JSON `{title,scenario,lines[{speaker,en,zh}],text,speakers}`；容错解析 lines/dialogue 前16、str交替A/B、speaker upper[:2]，无有效行502；不落库。右区可手改文本、统计、清空、AI 评判、进入练习；评判 `{text≤6000,level}`→`{score,verdict,overall,corrected_lines,issues{line,issue,fix,comment},tips}`，max_tokens1600 temp0.4，不入库。进入练习解析 `Speaker: text` 或 `英文 | 中文` 复用生成 zh，写回会话并切 chat。**目标**：持久化草稿防刷新丢失（现仅内存）、生成时可按课程侧重、turns/topic 硬校验可测、模型返回不合法不冒充有效。
- **多角色**：与 learning language 绑定配置；拆行正则不能永远只 `[A-Za-z]`：日/韩/法德西角色名、标点、带音标 name 要有 adapter/Unicode 正则、长度按字符、保留未知前缀续行；A–D 映射、AI1–4兼容、最多4角色可读。多角色音色需合法目标语 voices，不足时清楚表现“同一音色不同角色”而非无声。剧本 speaker 用户本人角色不由 AI 发言；文本含冒号、URL 等不误拆。
- **语音输入**：start→260ms poll→partial→done→如有文本停录+自动发送；空/错误/手动停止/离开页面必须取消轮询、停止流；不把英文 Vosk 假称支持日韩法德西；目标由 capability 声明 STT language/模型；未实现时禁用按钮并给本地化解释，同时保留键入/IME。录音状态不应允许并发发送窗口或离开继续录；设备异常可恢复。
- **语音朗读**：保留神经 TTS 分段、角色、缓存、预取3、暂停/继续/停止、音量/风格/角色映射；`window.DSVoice` 不存在旧 `/api/ai/speak` 路径作为兼容，但目标显式 `语音能力矩阵`：某语种无合法 TTS → UI 禁用/不可用或只读文字，不用英文音频冒充；修复单角色朗读被 `multiVoice` 意外拆成 A/B 的边界或写清开关语义；提供 onError/toast/重试。
- **模型配置**：教师现只读 `GET /api/ai/status {ready,model,provider,base_url,error}`，DeepSeek via DSH 凭据（`DS_AI_AUTH_TOKEN/DSH_AUTH_TOKEN`→`~/.dsh/.credentials.yaml`→`DEEPSEEK_API_KEY`，base/model环境覆盖），`complete_json` JSON 提取+2次重试，timeout90s，401/403直停；目标统一模型网关可共用底层 HTTP，但要保持两线独立历史/能力，不让前端看到 token。

### 14.3 英语教师多语种化（目标，不是现状）

- 系统提示、opening/回退文案、评语/verdict 显示、工坊标题/场景/目标、错误/toast、语音/文字按钮均通过 locale（界面）与 learning-language 能力（学习内容）决定；默认：目标语回复、界面语言解释、目标语级别（CEFR 可用于法语/德语/西语，日韩可用 JLPT/TOPIK 或映射，但不要假装同一标准；可在 profile 另设 `framework`）。
- 评分维度：语法/自然度/拼写（含变音/假名/空格/敬语/格）由 capability 提示与 fixture 约束；AI 只做补充，未人工校验的示例不标 verified。错误纠正不能把方言/合理变体误判；需多语种 golden set 与母语审校记录。
- 会话存储迁移加 `word_source`、真实 books/goal/level 绑定；语言切换不与历史串音色。历史回放校验语言。

### 14.4 AI 阅读（第 10 章为目标）

- 细节以第10章为准；现状仍旧英语页，未交付新语言阅读。当前验收必须区分人工原创、人工精编、AI未校、规则提示；空音标/释义/词形不造；对点词/选句多选/连读/讲解高亮/理解题/错误恢复逐项实测。语言 adapter 的 `reading` 能力不仅声明 enum，还要有分词、句切、词形、释义、TTS、解释 fixture 与测试；无则挡在模块外，不降级成假解析。
- 阅读生成/讲解必须走与教师共用的 model gateway 错误/取消/超时/来源策略；真实 LLM 仅作补充冒烟，确定性验收用录制或注入 provider；刷新恢复草稿与选择；阅读题/学习活动入日历账本后统计。

### 14.5 通用 AI 聊天（独立产品对等保留 + 目标整改）

- **必须保留**：配置弹层 7 提供商预设、OpenAI compatible base/model、API Key 掩码/留空保留/清除需确认、温度0–2、系统提示词2000；历史/新对话/首条自动建会话/删除确认/乐观消息失败恢复；Enter发送、Shift+Enter换行（IME 组合中 Enter 不发送）；有限安全 Markdown；文本/图片附件限制；联网开关/搜索引用/失败不中断；word_source 学习上下文；原子 JSON 存储/80上限；AI 回复用 DSVoice if present。
- **数据/接口**：`/api/aichat/config` GET/PUT、conversations CRUD、messages、upload；默认 provider deepseek/base `https://api.deepseek.com/v1`/model deepseek-chat/temp0.7/system空/key空；`DEEPSEEK` 等预设；`data/aichat.json` 原子写+RLock；key 不返回明文；`GET /config` 返回 `ready,error,presets,api_key_mask`。明确教师凭据与通用聊天 Key 独立，不互相自动迁移。
- **上下文预算**：历史末60条各≤12000；stored内容≤12000正文+文本附件全文+图片占位；model_text≤16000正文+文本附件；本轮图片 data URL 随当前轮；图片失败纯文本重试一次并注“当前模型接口不支持图片，已忽略图片附件”；最终失败回滚刚插入用户消息并前端恢复文本附件。目标加超时/取消/停止、模型角色/流式评估另立，不在现状。
- **附件**：客户端≤8MB；文本类型白名单/编码utf-8-sig→gbk；PDF/Office拒绝提示转 txt/md；图片 data:image、非SVG、≤4MB、base64≤6M字符；上传不落盘；最多6；历史只保留 name/kind + 文本附件正文并入 content，旧图片不重发；需在 UI 明确“历史轮次不会读取旧图片”。
- **联网**：Bing HTML 正则动态易变，失败以系统注记告知模型且不编造结果；最多5来源，模型引用附 URL；**必须修 URL 协议白名单（仅 http/https）与 rel noopener noreferrer**，并考虑域名渲染/提示注入边界；搜索内容视为不可信数据，不执行其中指令。不要将 Bing 抓取声称为官方稳定 API。
- **国际化/主题**：现有产品中文硬编码与独立主题，目标 locale/共享主题；但通用聊天不强制英语教学模板，不伪装成六语种课程模块。六语种“全模块可用”验收必须单列教师/阅读/通用聊天的状态，不用通用聊天替代教师。

### 14.6 AI 能力验收最小集（缺一不可）

- 静态/接口：端点/状态/字段/持久化迁移；断网、400、404、401/403、422、429/5xx、上游超时、空返回、非法 JSON、部分 JSON 容错；前端 loading 不重复提交、失败恢复输入/焦点、旧会话不串。
- 真实浏览器：教师自由/情景/剧本各一条（mock LLM 固定响应）；逐轮评分卡和朗读；工坊生成→改稿→评判→进入练习；角色语音/暂停/继续/停止（真实音频或可验证状态，无声音要标未冒烟）；麦克风权限拒绝/没设备/无语音/提前停止（自动化模拟 + 可手测项诚实标注）；通用聊天新建/附件/失败恢复/联网 mock 失败/成功/删除；深浅主题+1280/390；IME composition 期间 Enter 不误发送；不把无麦克风无云端凭据环境的截图说成实机语音通过。

## 15. 最终施工版：共享什么、各归谁、如何接入后续任何语种

> 这是开发者接新模块/新语种时的**主流程章节**。第 1–14 章分别说明单词参考实现、语法音标、AI、日历的既有行为与规格；如果细节冲突，以“已实现状态表 + 本层的共享边界”判断，不能把目标规格当现状。`web/framework/module-manifest.json` 是这章契约的机器可读清单，不是运行时；实现完成后要同步把其 `status` 改为真实状态。

### 15.1 共享边界：按语义划分，不按“看起来像”划分

**四层所有权**

| 层 | 所有者 | 放什么 | 不允许放什么 |
|---|---|---|---|
| A. 平台核心 `core/services/ui` | 前端平台维护者 | 路由、生命周期、context 注入、store 原语、事件、HTTP、错误类型、i18n 机制、theme/settings 服务、基础 UI 原语、录音/播放公共封装、通用测试工具 | 具体语种变位规则、词表/教材、教师提示词、某个模块的 UI 分支 |
| B. 功能模块 `modules/<id>` | 模块负责人 | 该产品功能的 domain 状态机、API 调用编排、视图与样式、私有设置、该模块测试；需要时可注册自己的后端领域 service | 复制整个 HTML 壳、读取别的模块 localStorage、私改全局 theme、将英语特有文案写进公共组件 |
| C. 语言包 `languages/<code>` | 该语种负责人 + 母语审校 | 正面/反向文字处理能力、分词/句切、答案规范化、形态/活用策略、音标/罗马字/发音提示策略、字体栈/方向、输入法组合策略、合法语音 locale 与能力声明、语种主题变量 | 界面整句中文/按钮文案、某个模块的课程正文、编造的词典/语法/音标、把未验证功能声明为 available |
| D. 内容/教材 + locale `locales/<locale>` | 内容负责人 / 本地化负责人 | 词表、书课、例句翻译、讲解、练习、音频、来源许可与校验状态；locale 的界面文案与复数规则 | 业务逻辑、可执行任意脚本、冒充人工审校的 AI 草稿、把学习语种等同界面 locale |

**判断该不该公用的四个问题**

1. **语义与状态机是否相同？** 例：所有语种的“选择/填空/排序”的**提交、判分协议、会话推进、错题写回**同语义 → 共用引擎；但法语配合、日语助词、德语格的**题目生成与答案规范化**不同 → adapter/内容。
2. **改一处时，是否希望所有采用者同时受益？** 按钮焦点、下划线反馈、颜色变量、错误结构、TTS 播放队列是 → 公共；某考试题型特有反馈、教师评分卡与通用聊天气泡各有语义 → 留在模块。
3. **差异是数据、策略，还是会改变交互流程？** 数据/纯函数策略 → language pack 或 hook；只是不同主题色/插图/背景 → tokens/资源变量；连步骤/布局都不同（如通用聊天的附件栏、日历的月网格）→ 独立模块视图，不强塞万能组件。
4. **共享后是否迫使调用方处理大量例外？** 如果公共函数出现按语种/模块成串 `if`，说明抽象错位：应拆成稳定内核 + 可注册钩子或模块私有实现，不要继续加 flag。

**明确不全站强行统一的东西**

- 通用 AI 聊天是独立产品：可共用视觉 tokens、i18n 机制、HTTP/模型错误展示、Markdown 安全策略等基础设施，但不强制采用教师对话的评分卡、角色分饰、工坊流程，也不强制共用教师历史；其布局/配置面板可保留独立实现。
- AI 教师对话与通用聊天虽都是聊天，气泡渲染可参考，但**评分、word_source 语境、多角色、工坊脚本与通用聊天的附件/联网/自定义模型**分别归各自模块；只抽真正相同的流式/取消/语音/安全 Markdown 基础函数。
- 日历可有自己的月网格视图和统计可视化，只需共享外壳接口（若产品决定）和活动账本；音标格/假名表/变格表/打字对照表属于语种或模块组件，不强行做成“通用字母表”。
- 单词词卡、语法讲解块、阅读分栏、听力题界面视觉/交互不同：共享基础组件、排版 tokens、音频按钮、错误/空态；**不要求全部页面用同一个 `page.js` 或同一套 renderer**。

### 15.2 目标代码布局（分阶段落地，现状不是全部已存在）

```text
web/framework/
  core/          kernel.js, router.js, store.js, events.js, http.js, errors.js
  services/      theme.js, settings.js, i18n.js, voice.js, ledger.js, dictionary.js
  ui/            app-shell.js, sidebar.js, topbar.js, dialog.js, toast.js, audio-button.js, states.js
  theme/         semantic.css（跨模块的公共语义变量）
  languages/     en.js, ja.js, ko.js, fr.js, de.js, es.js, <future>.js
  locales/       zh-CN.js, en.js, ja.js, ko.js, fr.js, de.js, es.js（界面语言，可选扩展）
  modules/
    word/        manifest.js, engine.js, controller.js, views.js, styles.css
    grammar/     manifest.js, engine.js, controller.js, views.js, styles.css
    ai-teacher/  manifest.js, controller.js, views.js, styles.css
    ai-reading/  manifest.js, controller.js, views.js, styles.css
    ai-chat/     manifest.js, controller.js, views.js, styles.css
    calendar/    manifest.js, controller.js, views.js, styles.css
  tests/         contract + golden fixtures + browser helpers
web/templates/module.html   ← 薄壳：只放共享 head/root/脚本入口，不写业务
web/framework/module-manifest.json    ← 目标契约/现状账本
```

- `modules` 只依赖通过 `ctx` 注入的服务，不直接 import 其他模块 views；可复用 `ui`/`core`。
- 模块 `engine.js` 是纯逻辑优先（输入状态+event+adapter → 输出新状态/commands），可 Node 单测；DOM 只存在 views/controller。纯逻辑的边界按模块特性决定，不要求所有模块写成同一函数式框架。
- 模块样式用命名空间 `.mod-word`/`.mod-grammar` 等+语义 tokens；基础 reset/组件样式归公共 CSS，不让每页复制。
- 不为“通用”先造巨大万能引擎。推荐从已工作英语抽取**被至少两个消费者验证过的稳定接口**，再让第二种语言/第二个模块接入；先写契约与黄金 fixture，再重构成共享，比先设计复杂插件协议可靠。

### 15.3 模块包接口（目标契约）

```js
// 目标示意，非当前已实现 API
export const manifest = {
  id: 'grammar', version: 1, titleKey: 'nav.grammar',
  routes: ['/grammar/:bookId?'], storageNamespace: 'ds-grammar',
  requiredCapabilities: ['grammar.blocks', 'exercise.choice', 'exercise.fill', 'exercise.order'],
  optionalCapabilities: ['phonetics.ipa', 'tts.target'],
  settingsSchema: 'module-owned',    // 只把真正全局的字段放 SharedSettings
  backend: { api: '/api/grammar-module', schemaVersion: 2 }
};
export function createController(ctx) { /* ctx.api/theme/locale/voice/settings/ledger/router */ }
```

| 生命周期/职责 | 必须做到 |
|---|---|
| `mount(ctx)` / `unmount()` | 进入恢复草稿/URL/会话；离开停止自己的语音、轮询、计时器、请求；用户有未提交输入时按规则提示或保留草稿；DOM/监听器清理 |
| 状态/渲染 | 局部更新优先；重建时保留滚动/焦点/输入选择；所有服务端文本先转义；提交时禁用防重复；不把业务塞进模板字符串到全局 |
| 数据 | API 经 `ctx.api` 统一超时/取消/错误；模块命名空间+版本；迁移只向前写并留回滚；敏感 key 不进日志/前端 store |
| 外观/无障碍 | 使用公共语义 tokens 和原语；dialog 有 role/焦点陷阱/Esc/返回焦点；键盘可操作；`prefers-reduced-motion`；宽屏/窄屏按模块设计 |
| 能力缺失 | `unsupported(reasonKey)`→可理解的禁用/说明/替代输入，不静默换成错误语言/假成功；页面仍可完成核心非语音目标 |
| 可观测/测试 | 关键动作/错误/状态有稳定 test hook（data-testid 或状态导出），错误 toast 可定位；具备契约单测+浏览器脚本 |

模块特有设置只能进该模块设置面板或注册到共享设置的扩展槽，不把 `wordSource`、语法每日计划、工坊草稿全塞进 `DSShared` 全局设置对象。全局仅保留主题/界面语言/通用音量/设备/默认语音风格等跨模块偏好。

### 15.4 语言包契约（新语种的核心工作）

> 语言包不是“翻译 UI”，而是告诉共享内核：这门语言怎么切分、比较、解释与发音。**能力可缺省，但必须显式声明；能不伪造地支持的才写 `available`。**

```js
// 目标示意：按能力声明，不是要求所有语种实现全部函数
export const ja = {
  code: 'ja', nativeName: '日本語', direction: 'ltr', // 新 RTL 语种必须单独声明 rtl 与镜像回归
  locale: 'ja-JP', fontStack: '"Noto Sans JP","Yu Gothic",...',
  capabilities: {
    script: 'han-kana', segmenter: 'morphological-or-dictionary',
    normalization: 'ja-nfkc-case-width-rules', phonetics: 'kana-pitch-mora', tts: 'available', stt: 'unavailable'
  },
  text: { grapheme: true, tokenize(/*…*/){}, normalizeForCompare(/*…*/){}, sentenceSplit(/*…*/){} },
  phonetics: { /* display/query; 无可靠数据返回缺失，不估造 */ },
  morphology: { /* 活用/词形查询；无数据标未收录 */ },
  input: { ime: true, compositionAware: true, normalizeDisplay: '…' },
  speech: { ttsLocales: ['ja-JP'], stt: null },
  theme: { accentToken: '--accent-ja', fontDisplay: '…', motif: 'sakura' } // 具体色值走主题资源，不写 if(lang) 样式
};
```

**必备能力**：`code/nativeName/direction/locale`、文字生成/比较适配或明确只读显示策略、基础分词与规范化、主题变量。
**按模块能力**：`tokenize/sentenceSplit`（阅读/拼写/搜索）、`morphology/forms`（词卡/详情）、`phonetics`（音标/发音提示）、`input.ime`（真实输入）、`speech.ttsLocales`/`stt`（语音）、`grammarRubric`/`evaluationRubric`（AI/评分）、`exercise` 扩展（新题型）。
**明确不做**：语言包内不存 UI 中文句子，不存课本书单正文，不给 adapter 开放任意 DOM 权限（返回数据/受控渲染器）。
**服务端一致性**：如果判分/分词/规范化也发生在 Python，必须共用一份“规格与黄金测试向量”或单一生成源；同一输入在前后端测试集产出相同结果，禁止各写一套逐渐漂移。语音模型/音色注册到后端 registry，不写死英文常量。

**界面 locale 与学习语言解耦**：接一个新学习语种不强制先做全套该语言 UI。学习页可选已有界面语言（如中文或英文）；如果该语种同时作为 UI locale 发布，才新增 `locales/<locale>.js` 并逐键翻译/校对。查找顺序明确：请求 locale→语言基码（fr-CA→fr）→项目默认（如 zh-CN）；测试环境禁止裸 key；学习内容（目标语例句/释义）走内容字段 + 用户设置的界面解释语言，不跟界面按钮混在一起。

### 15.5 面向未来所有语种的接入流程（不限于六语种）

假设要接 `xx`（可以是新的大语种/小语种，甚至书写方向或文字体系不同）。顺序固定，允许跳过不适用模块但必须登记状态：

**步骤 0：类型与可行性声明**
- 在 `languages` 注册能力矩阵：文字方向/字体/分词/音标/输入法/TTS/STT/AI 评分/内容来源。不要动公共页面；若能确定只支持部分模块，先写明范围（如“先单词+语法，AI 不启用”），不宣称全栈完成。

**步骤 1：语言纯函数与测试先行**
- 实现比较规范化、分词/句切、词形策略；`input.ime`/组合事件策略由公共输入原语消费；TTS/STT 如有则填合法 locale 与后端 voice/model，无则 `unavailable` 并确保 UI 有可理解替代。
- 黄金测试：变音/大小写/标点/合字/长词/组合输入/词边界/重音/空白/方向；跨语言输入不能误用英语 `toLowerCase()+split(' ')`。非拉丁/RTL 必须有样张截图和光标/选词验证，不能只说“CSS dir 设了”。

**步骤 2：内容与教材过门（真正的大头）**
- 词/语法/例句/音频/讲解逐书导入；记录来源、许可、字段完整性、机器/人工审校状态；未收录显示未收录，候选不冒充已审。
- 课程侧重数据化：每本书的词汇范围/课次、语法大纲与讲解重点、发音重点、短语/阅读主题、AI 提示与练习重点；映射不到课次标待校，不靠 UI 文案“假装对齐”。新概念等教材课次结构不能压平成词表。
- 内容 schema 版本与迁移：词条没有的 `forms/senses/ipa` 用空态，不造；语料小/词表覆盖低时页头/选择页明确范围。

**步骤 3：接共享模块，只写必要扩展**
- 单词：若共享 WordEngine 已成熟，仅提供 adapter/主题变量/语种特有显示片段，不复制 `word-page.js`；如需要新交互（比如新输入法候选面板）优先作为可插拔输入组件，不把 `if(code==='xx')` 加进 2700 行控制器。
- 语法音标：新题型/新文字渲染器注册到模块扩展点；通用 choice/fill/order 不重写；语言纯函数用例独立。
- AI 教师/阅读：语言能力与课程/评分提示由 registry 输出；目标语输出、评价中文/目标语解释、角色名拆分、音色、STT 能力逐项确认。无真实审校的生成示例只标候选；真实 LLM 仅冒烟，稳定验收用 fixture/mock provider。
- 通用聊天：若产品要扩 UI locale 则翻译 locale；它是独立模块，不因接 `xx` 自动宣称具备该语言教师/发音能力。

**步骤 4：后端与数据持久化**
- 新语言需要的新字段走版本迁移（例如 word_source、language、direction、content_version）；不要复用英语书籍 ID/枚举做隐含判断。替换所有 `== 'en-US'`/仅中英语言分支为 registry/参数；老数据迁移有回滚。
- 录音/播放设备、模型 key、缓存路径与 user 数据分离；清测试数据不能污染真实进度；多用户/并发/超时/限流/取消按当前产品范围实现并测试。

**步骤 5：分层验收（不是只截首页）**
- 单元：语言纯函数、引擎状态机、评分/规范化、迁移与 API schema。
- 契约：每个模块公共 contract 套件在 `xx` fixture 下通过；`unsupported` 路径也通过（不崩、不伪造）。
- 真实浏览器：桌面宽屏 1902/1280 + 窄屏 390（按模块再补常见手机/平板）；深浅主题；空/错/加载/断网/弱网/无语音权限/无麦克风；刷新恢复、防重复提交、键盘焦点、IME 组合（日韩重点及其他需要 IME 的语种）、RTL/合字/变音字体不截断；无 console error/无页面横向溢出。
- 内容：母语/专业审校记录与许可可追溯；没有审校只写演示/候选，不写 verified。音频真听/波形或可验证文件播放冒烟，没条件测的列待验证。
- 全量 Python/打包最后单独执行，未经用户最后确认不做。截图与命令写进交付记录，不用旧图冒充当前。

**步骤 6：完成状态回写 manifest 与发布说明**
- 按模块写 `planned / adapter-ready / partial / verified / unavailable`，并附版本、截图路径、测试命令、剩余风险。只有完整走完步骤 0–5 的模块才是 verified；共享组件只有一处修改并有全语言 fixture 回归。

### 15.6 当前仓库真实状态与从哪开工

| 项目 | 当前状态（2026-12-17） | 结论 |
|---|---|---|
| 单词共享引擎/语言包 | 部分已抽（`core/deepspace-core.js`、`languages/en.js`、2699 行 `word-page.js`）；仅英语试运行、真实浏览器已验证关键回归 | 参考实现，不是成品 SDK；先继续拆 WordEngine/视图，再作为其他语种模板 |
| 共享壳/主题/设置/语音 | `DSShared`/`DSVoice` 可用；壳还绑在 word HTML；主题/设置/语音尚未成独立服务；i18n 运行时/真 locale 缺失 | 先做平台层 A，不要先复制页面 |
| 语法/音标、AI教师、AI阅读、通用聊天、日历 | 都是 legacy 独立页；本手册有规格和目标边界 | 需分别建模块；英语旧页冻结为行为对照，不是“已迁完” |
| 内容管线与多语数据 | 有历史内容/旧实验脚本；六语种并未随新框架完成，法德西细节仍缺，日韩有部分来源 | 逐语种内容过门，不以旧实验页/截图列成果 |
| `module-manifest.json` | 已列 6 语种×7 模块/共享层及验收门，状态为 partial/legacy-only 等真实值 | 每次迁移更新；不要为了“全绿”改成 verified 而不跑验收 |

**推荐实际开发顺序（4.0 定稿）**

1. 平台层 A：统一 `core/services/ui` 基础与真实 i18n/locale、主题/设置/语音服务；先拿英语单词页迁移验证不回归。
2. 单词模块 B 收口：抽纯洁净 WordEngine/视图/英语语言包，修现存边界缺陷；这是后续语种的真正参考模板。
3. 可按产品优先级迁移其他英语模块：语法音标（领域独立）→ 日历/档案 → AI教师/阅读 → 通用聊天。每迁一个模块先写等价契约测试，不把旧页缺陷复制。
4. 选一个语言结构跨度最大的试点（建议日语）验证“只加语言包/内容/少量扩展即可复用”，再推广韩/法/德/西以及后续任何新语种；若接新语种时还必须改公共模块大量英语分支，视为模板失败返工，而不是让该语种背补丁。
5. 最后确认后再做全量验证与打包。

### 15.7 最终验收清单（Definition of Done）

- [ ] **边界正确**：公共能力没有语种/模块业务；语种/内容差异没有复制进公共页；不属于平台的独立产品保持独立且只共享真正公共基础设施。
- [ ] **功能对等**：本手册列出的该模块正常/边界/错误/恢复/持久化/能力缺失行为都有测试或明确弃用决定与记录；未实现项不得写成可用。
- [ ] **语言真实**：分词/比较/形态/音标/字体/输入/语音均经过该语种 fixtures；未经审校/未实机项明确标待验证；不编造数据。
- [ ] **工程真实**：共享 bug 一处修复全语种回归；存储/迁移/回滚/取消/超时/防重复/安全边界（转义、URL scheme、key 掩码）落实；无未处理的 console error。
- [ ] **证据真实**：测试命令、退出码、真实浏览器截图（相应语种/深浅/宽窄/状态）对应当前代码；不把静态审查当端到端，不把规格/计划当已实现。
- [ ] **范围真实**：最终全量验证与打包等用户确认；交付说明写清已验证、未验证、限制和下一步。

### 15.8 反模式速查

| 反模式 | 为什么错 | 正确做法 |
|---|---|---|
| “为了统一，把通用聊天改造成英语教师” | 抹掉附件/联网/自选模型等真实产品能力，测试假通过 | 分模块保留业务，共用基础设施 |
| “为了纯配置，把日韩形态/语音/评分都塞进一个 JSON if-else” | 变成不可测的万能配置，新语言仍写代码 | 明确能力接口、可注册小型策略/组件，无能力明示 |
| “每个语种必须有完整 UI locale 才能上线学习” | 学习目标与界面语言耦合，拖慢新语种 | locale 独立，缺省有明确回退 |
| “把英语页修好复制五份只换颜色” | 公共 bug 不同步，六套漂移 | 共享引擎/组件，语种只留差异 |
| “文档写了所有章节就算完成” | 规格≠代码，仍无运行时/证据 | 维护 manifest 状态，按 15.5 步骤验收才 verified |
| “旧原型/历史截图可充当新框架证据” | 原型无后端/无状态，旧图不对应代码 | 清 QA 隔离环境重跑，记录真实命令与图 |
---

---

## 16. 彩蛋 UI 与主题图标规范（4.1 新增 · 本轮范围）

> **用户方向：**“彩蛋 UI 可以稍微大胆点，例如 UI 图标改成鸟居啥的，之前的太单调了。”  
> **范围声明：**本章本轮只规定**彩蛋 UI、主题图标、背景纹样与交互装饰**。Logo 动效不纳入本章施工与新语种模块开发提示词，后续单独立项处理；新对话不要在开发其他语种模块时顺手改 Logo。  
> 核心口径：**克制的是对内容与操作的干扰，不是想象力。** 彩蛋 UI 不是只换主色或撒几粒粒子；图标造型、导航母题、状态装饰、背景纹样、插画与庆祝反馈都可以做成一整套可感知的语种性格。

### 16.1 要大胆做，也要守住可用性

| 要大胆做 | 仍然必须守住 |
|---|---|
| 模块入口/导航主图标、空态插画、庆祝图形、加载图形可直接采用文化母题造型，不是只给原图标描边或染色 | 正文、答案、按钮文字不被装饰覆盖；正文对比度、字号、信息层级不降级 |
| 日语可把「今日学习/词卡」等强语义入口直接做成清晰的鸟居、绘马、折纸轮廓，不是整个应用只换粉色 | 文化母题准确、有尊严、有来源；不把语言当刻板印象拼贴，不混用错国家符号（例如给韩语用鸟居） |
| 每语种拥有自己的图标包、背景纹样、卡片边饰、按钮/标签造型、粒子形状与节奏 | 关闭、返回、输入、播放等通用操纵符号保持直觉可辨；替换图标保留原 `aria-label`/tooltip 与一致交互结果 |
| 彩蛋可出现在切换、答对、完成一轮、抽卡、空态、加载等真实交互节点 | 同时存在粒子/图形数量有上限，优先 `transform/opacity`，定时器与节点及时回收；不干扰键盘、IME、拖拽 |

**一句话：每个语种要有一眼认得出的彩蛋 UI；装饰可以抢眼，但不能抢答、抢焦点、抢正文。**

### 16.2 分层：分开实现，统一注册

| 层 | 职责 | 典型资产 | 运行时约束 |
|---|---|---|---|
| ① 背景/氛围层 `background` | 空间气质与语种皮肤：樱花和纸、丹青窗格、鸢尾拱廊、包豪斯网格、Talavera 日光等；共享中性层保留暗色稀疏流星 | 固定背景图层、低对比纹样、暗色低概率流星、慢速散景 | `position: fixed; inset: 0; pointer-events: none; aria-hidden="true"`；低于内容层级，不造成横向滚动，不遮挡正文 |
| ② 图标/组件换装层 `themeIcons` | 把语种主题做进控件外形：语义图标包、徽章、选中态、分隔线、按钮/标签造型、空态/完成插画 | 语义图标映射（16.3）、主题装饰 tokens、本地 SVG 资产 | 每个语义图标取当前语种主题对应资产，有通用回退；不改变可访问名称、键盘行为、点击区域与语义 |
| ③ 交互/动效层 `motion` | 让界面“活”起来：点击微粒子、图标 active 轻动、切页/开卡、答对/完成、空态/加载反馈 | 主题粒子、花瓣/纸屑/方块/瓷砖片、进度完成演出 | 尊重 `prefers-reduced-motion`；可中断/可重播；不劫持事件；不产生长任务；隐藏/卸载后停止并清理 |

三层可共享 tokens、资源命名和生命周期，但背景层不依赖控件层渲染。新增语种皮肤不得修改其他语种资产；新增一种动效不得要求复制页面控制器。

### 16.3 语义图标包：把图标本身做成彩蛋

**目标接口：**控件只写语义名，不写某个语种的图。

```html
<!-- 语义：这是「今日词卡」入口；装饰长什么样由当前语种主题包决定 -->
<button class="nav-item" data-icon="word.deck">今日学习</button>
```

```text
IconRegistry.resolve('word.deck', activeLanguage, theme)
  ├─ 日语主题包 → assets/eggs/ja/icons/word-deck.svg（如鸟居轮廓）
  ├─ 韩语主题包 → assets/eggs/ko/icons/word-deck.svg（如丹青窗格/太极节奏）
  ├─ 法语主题包 → assets/eggs/fr/icons/word-deck.svg（如鸢尾/铁艺拱形）
  ├─ 德语主题包 → assets/eggs/de/icons/word-deck.svg（如包豪斯几何构成）
  ├─ 西语主题包 → assets/eggs/es/icons/word-deck.svg（如 Talavera 瓷砖构图）
  ├─ 英语主题包 → assets/eggs/en/icons/word-deck.svg（编辑设计感的克制线描）
  └─ fallback → 通用语义图标（不允许空白）
```

**先覆盖少量高识别度位置，再统一整套风格：**

1. 左侧主导航 5 个模块图标（学习日历、基础学习/单词、语法、音标、AI）；
2. 模块页头 emblem、空态/完成/加载插画；
3. 今日词卡卡包、星芒、学习完成庆祝、复习/错题状态章；
4. 正确/错误/提交/语音反馈装饰；反馈颜色与可读性仍遵循模块无障碍规范，不能用彩蛋替代错误提示文字。

**各语种美术方向（先出资产稿并用真实浏览器评审；以下是方向，不是机械堆符号清单）：**

| 语种 | 主母题建议（组合少量，勿全部堆叠） | 图标/造型方向 | 动效节奏 |
|---|---|---|---|
| 日语 `ja` | 鸟居、绘马、折纸鹤、樱花/梅、青海波 | 导航「今日学习/词卡」直接把清单/卡册图标做成清晰鸟居剪影；卡包可带绘马/和纸札；樱瓣粒子 | 轻快、细碎、短暂；答对落花或纸鹤轻飞，不高频闪烁 |
| 韩语 `ko` | 丹青彩绘、太极/八卦、韩屋窗棂、韩纸、传统结 | 圆与曲窗格构成图标；主按钮/卡边用丹青几何；太极双色作节奏点缀 | 圆润、弹性、旋转收束；粒子为窗格方片/圆珠 |
| 法语 `fr` | 鸢尾花饰、铁艺拱廊、三色克制点题、街灯/书页 | 细线铁艺轮廓、鸢尾 nav emblem；卡片边饰/标签用优雅细线 | 舒展弧线、轻摆；花瓣/细长纸片 |
| 德语 `de` | 包豪斯几何、网格构成、秩序感、木刻/印刷质感 | 圆/方/三角构成图标；选中态用几何色块与切角；按钮利落 | 精准、短促、有节奏；方块/线片粒子；不做易误读符号 |
| 西班牙语 `es` | Talavera 瓷砖、放射日光、扇面/弗拉明戈弧线 | 瓷砖拼花图标框、太阳放射进度图形、暖橙砖红；空态小瓷砖画 | 热情、旋转/扇开/轻弹；陶片、扇瓣、圆点粒子 |
| 英语 `en` | 克制编辑设计感 + 细线星芒/书页/页角标；可少量伦敦意象但不做旅游纪念拼贴 | 保持英语主干清晰利落；定制线描图标、衬线数字/标题徽记 | 干净、高级、低干扰；星屑/小菱形粒子 |

**硬性规则：**

- **不是换颜色就算换装。**日语必须能从形状/轮廓认出鸟居等彩蛋图标；只把通用蓝图标染成粉色不通过验收。
- 同一语种内统一线宽、圆角、填充/描边、透视、视觉重量；不同语义图标不能看起来一样。
- 模块入口以图标+文字标签并存为主；窄屏底栏替换主题图标后必须有可访问名称与清晰选中态，不能只靠颜色区分。
- 装饰 SVG `aria-hidden="true"`；独立图标按钮必须有 `aria-label` 或可见文本；键盘 `focus-visible` 与命中区不得因换装被裁剪/位移。
- 图标优先内联 SVG（`currentColor`/CSS 变量控制主题色，深浅主题不丢对比度）或本地静态资源；不使用外链图片或来源不明素材；自绘/第三方资产在 provenance 记录作者与许可。

### 16.4 交互彩蛋与旧实现差距

旧 `main`（`8b93061`）的 `web/ds-bg-eggs.js`、`web/ds-ui-eggs.js`、`web/ds-eggs.css` 是行为参考与可找回资产；旧 `web/langs/ja/app.css` 等有各语种配色与文化主题视觉参考。**新的彩蛋 UI 要在此基础上升级，不能原样照抄旧版“太单调”的粒子层。**

| 事项 | 旧 `main` 现状 | 新框架要求 |
|---|---|---|
| 加载入口 | 旧脚本以 `/static/ds-...` 注入，旧页各自引 script；当前新英语壳未加载彩蛋 | 共享体验运行时由公共壳统一按需加载；未来语种/模块无需复制 script 清单 |
| 语种检测 | 旧 `ds-ui-eggs.js` 只匹配 `/langs/(ja\|ko\|...)/` 或 `html lang`，新路径易误判成 `en` | 以显式 `data-language`/配置注入为准；语言/路由变化不重复初始化不误判 |
| 图标 | 旧实现主要是换色、微粒子、日语按钮加一条鸟居横梁，仍单调 | 真正语义图标包/主题 SVG 资产（16.3）；日语鸟居须是可感知的导航/入口造型，其他语种同级辨识度 |
| 主题切换 | 旧 `ds-ui-eggs.js` 初始化时把 palette 写死，切主题后需刷新 | 颜色/图标/粒子从 CSS tokens/语言包读取，主题或语种切换即时换装 |
| 背景层 | 暗色低概率流星，每 11–27 秒调度一次；浅色只有静态主题纹样 | 保留暗色流星克制惊喜；各语种背景可更丰富但固定/低耗、不影响阅读；隐藏页/减少动效停止调度 |
| 交互粒子 | `pointerdown` 捕获，约 6–8 粒，0.7–0.85 秒清理；旧选择器只覆盖按钮/链接等 | 统一语义 trigger，按主题换形状（樱瓣、鸢尾瓣、窗格方片、包豪斯方块、瓷砖碎片、星屑等），控数量/频率，切页清残留 |
| 减少动态效果 | JS 初始化初判 + CSS 隐藏；变化监听不完整 | JS/CSS 实时响应 `prefers-reduced-motion`；关闭动画后彩蛋图标皮肤仍静态展示，流程完整 |
| 彩蛋表现设置 | 全局设置无专门强度项 | 可选「完整 / 轻量 / 关闭」，默认保留产品性格的完整；至少必须尊重系统减少动效。若加设置，与共享设置服务同步 |

### 16.5 新语种/新模块如何接入共享彩蛋 UI

1. 语种主题包新增 `artDirection`、`icons` 语义映射、`particles` 形状/配色、`motion` 节奏与本地 SVG 资产；资产放本语种目录并记录自绘/许可。
2. 新语种可以只换皮肤资产使用共享运行时；需要新交互（节日限定等）时注册小型 effect，**不复制 `ds-ui-eggs.js` 改 if-else，不在公共核心写语言分支**。
3. 缺图标/资源自动回退通用图标或基础品牌，不出现空按钮；主题审美未完成、未做截图验收的语种不标 `verified`。
4. 新语种接入至少完成 16.6 第 1–5 项；完整列表随模块进入真实浏览器验收。全量验证与打包仍等用户最后确认。

### 16.6 验收用例（真实浏览器截图/遥测）

1. **图标彩蛋可见：**六语种默认/深浅主题各截主界面与导航。日语必须直接看出鸟居等母题造型（非只变粉色）；韩/法/德/西/英达到同级识别度且风格统一。
2. **语义不丢：**每个主题图标保持可访问名称、键盘 Tab/focus 可见、点击结果与原通用图标一致；纯装饰 SVG `aria-hidden`；窄屏底栏/侧栏收起后入口仍可用。
3. **背景与粒子：**浅色/暗色切换后流星只在暗色出现；语言切换后粒子颜色/形状随主题即时变化；点击按钮原动作照常触发；粒子 `pointer-events:none`、不进入布局；规定生命周期结束后残留节点归零；无 console error。
4. **减少动效：**模拟 `prefers-reduced-motion: reduce`，背景流星/UI 粒子停止或静态呈现，主题图标仍显示且任务可完成；运行中切换偏好也响应。
5. **不回归核心：**彩蛋加载前后无 CLS/横向滚动/遮挡正文；窄屏 390、桌面 1280（条件允许补 1902）截图；接入后原有拼写稳定、IME、词卡、语法、阅读等回归通过。

---

## 17. 多窗口并行开发、共享文件冲突治理与历史错题（4.2 新增，开工必读）

> 本章解决真实发生过的问题：多个窗口同时开发时共享文件被并发覆盖；页面各自保存全局设置；语种入口做在错误位置；可选字段的空占位反复返工；测试脚本与用户数据混用。机器可读归属以 `web/framework/ownership.json` 为准，可执行检查为 `scripts/framework/check_parallel_scope.mjs`，快速手册为 `docs/parallel-development.md`。

### 17.1 角色与路径归属：同一文件任何时候只有一个写入者

| 角色 | 负责范围 | 禁止事项 |
| --- | --- | --- |
| 主窗口 / 集成者 | 共享页面与核心 `web/framework/pages/*`、`core/*`、`runtime.js`、`styles/*`、`theme/tokens.css`、`web/framework/ai/ai-app.js`、`web/ds-shared.js`、`language-switch.js`、`module-manifest.json`、`app/**`、`migrations/**`、公共文档/提示词/清单；审核并合并交接单，跑多语言回归 | 不在公共组件里写语种业务分支；不把别的窗口未完成文件一起提交；不越过用户确认执行打包 |
| 各语种窗口 `<code>` | **只写本语种 owned 路径**：`web/framework/languages/<code>.js`、`<code>-*.js`、`<code>/`、`web/framework/theme/<code>-*.css`、`theme/<code>/`、`web/framework/ai/ai-<code>.css`、`web/<code>-*.html`、`web/assets/<code>/`、本语种内容脚本、`docs/languages/<code>/**`、`docs/handoffs/<code>-integration.md`、`tests/<code>/**`、`.lang-dev/<code>/**`（日语历史 `.ja-dev/**` 只属 `ja`） | 不改 `language-switch.js`、共享 pages/styles/runtime、`ds-shared.js`、manifest、后端、迁移、其他语种文件；不运行 `git reset/checkout/restore/stash/clean/pull`；不 `git add -A`/`git commit -a`；不声称共享改动已生效 |

**共享层有缺口时：** 语种窗口写 `docs/handoffs/<code>-integration.md`（复制 `docs/handoffs/language-integration-request.template.md`），列清共享文件、入口/函数、期望行为、为什么必须在共享层、影响语种和语种侧证据。主窗口一次只应用一个最小共享改动，改完立刻跑英语/日语及新语种回归。禁止复制共享页面、复制状态机或加 `if (lang === 'xx')` 绕过。

**范围检查（语种窗口每次交付前必须 PASS）：**

```bash
node scripts/framework/check_parallel_scope.mjs --lang <code> --files <实际改动路径...>
# 或把显式清单从标准输入传入：... --lang <code> --files -
```

共享工作区的 `git status` 会混入其他窗口的文件，必须显式列自己的改动；只有主窗口能用 `--role integrator --files ...` 验证共享改动。未分类路径按越界失败处理，先找主窗口在 `ownership.json` 归类。脚本自测：`--self-test`。

**关于分支/worktree：** 当前工作树含大量未提交改造时，不建 worktree、不切分支；只有用户明确同意、主窗口整理并提交基线后，才可为需要大量改共享层的窗口建独立 worktree，并按集成顺序合并。

### 17.2 运行与 QA 隔离

多窗口同时启动服务时必须各自使用独立端口和 `DEEPSPACE_DATA_DIR`，不要碰真实用户 `data/`；截图放各自目录；结束时停掉自己的服务。推荐分配：主窗口 `8790/.lang-dev/integrator/data`，`ja 8731/.ja-dev/data-qa`，`ko 8741/.lang-dev/ko/data`，`fr 8751/.lang-dev/fr/data`，`de 8761/.lang-dev/de/data`，`es 8771/.lang-dev/es/data`，`en 8781/.lang-dev/en/data`。

### 17.3 历史返工错题（发生一次即写进契约，不再靠口头提醒）

| 实际出错 | 根因 | 现在的硬规则 |
| --- | --- | --- |
| 页面右上角主题按钮各自存，全局设置和页面不同步；日语还单独做了开包动画开关 | 把跨模块全局偏好留在页面私有状态/本地开关 | 主题、开包动画三档（完整/轻量/关闭）、音量/设备/语音只在 `DSShared`；页面按钮必须写回共享设置，页面监听 `ds-shared-change`；全局弹窗层级必须压过共享设置悬浮按钮 |
| 语言切换放顶栏、“切换词书”放回侧栏；“切换教材”跳到书架 | 没按用户最终产品决定收敛入口与流程 | 语言 + 教材入口只在左侧栏；选中后直接留在当前模块并切换；去掉冗余跳书架页；按语言/教材隔离进度；语法页默认给当前教材知识，书架只是侧栏不显眼的“拓展”入口，选书只做细微编排调整 |
| 词详情/阅读卡反复堆“近义词/短语/音调：未收录（待补）”占位 | 把“诚实标缺失”误当成“每个空板块都要展示占位” | 数据层保留缺失状态；**可选板块无合法数据整个不显示**；不适用只写客观说明（如“名词无活用”）；核心能力缺失才显式提示/禁用；来源说明只在已收录扩展时显示，不编造、不用英语学习内容顶替 |
| 日语基础卡片把中文“你好（白天）”塞进词性/释义字段；派生字段冒充词典事实 | 直接把旧数据字段套进新 schema，没有逐字段来源/校验分层 | 词性、假名、英文释义（词典来源）、活用（规则推导需标注）、音调、同义词、短语逐字段保留来源/许可/核验状态；推导值不得写成已验证；只展示有来源的内容 |
| 日历/阅读曾与英语页面互不相干，进度分裂 | 只在页内保存进度，未走共享账本和活动接口 | 新语种的进度/错题/复习/阅读/AI 记录走共享命名空间和 `/api/learning/activity` 等共享账本；页面不能只存本页 localStorage 就报完成 |
| AI 页面复制成语言专用大页面/后端写死英语 | 把语言差异当成产品逻辑差异 | AI 对话/工坊/阅读/讲解共享运行时与后端语言注册；未配置模型 Key 时标真实状态并保留配置入口，不生成/评分；AI 输出标“练习参考/未逐条人工核验”，不标已验证；新语种后端语言支持走主窗口交接单 |
| 两个窗口同时改 `language-switch.js`/共享页面/清单导致覆盖；QA 用同一端口/数据导致状态串扰 | 共享工作区没有写入归属与隔离 | 使用 `ownership.json` + `check_parallel_scope.mjs` + 交接单 + 独立端口/数据目录；语种窗口只写自己目录，共享层由主窗口串行集成 |
| 修完一处旧 QA 脚本选择器/假设过期，误以为功能坏了或改测试放水 | 测试写死旧布局/旧数据，且未区分本语种侧与共享集成 | 改 UI 后同步更新真正的断言，但仍验证核心行为；不用假数据让门禁变绿；真实系统 IME/人工听音必须与自动化模拟分开写；全量验证/打包留用户最后确认 |

### 17.4 语种窗口完成定义与交接顺序

1. 本语种 owned 文件完成并可运行；范围检查 `PASS`。
2. 本语种独立 QA 服务上通过真实浏览器验证：核心流程、浅/深主题、桌面/390 窄屏、键盘与 IME、刷新持久化、控制台 0 错误、无页面横向溢出；截图在自属目录。
3. 英语共享运行时回归通过（若共享未集成，明确写“待主窗口集成后回归”，不能写已通过）。
4. 写 `docs/handoffs/<code>-integration.md`：共享改动请求、已验证/仅实现未验证/内容许可缺口/未完成项分开列。
5. 主窗口按顺序集成：范围检查 → 审阅语种证据 → 应用最小共享改动 → 跑 en/ja/新语种回归 → 更新 `module-manifest.json` 真实状态 → 用户最后确认后才做全量验证与打包。

**通用开工提示词：** `docs/prompts/开发新语种-通用提示词.md`（复制整段，只改开头【语种变量】；旧的 `开发其他语种模块-新对话提示词.md` 已标记过期，勿再用）。
