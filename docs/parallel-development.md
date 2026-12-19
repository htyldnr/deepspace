# 多窗口并行开发与共享文件防冲突手册

> 适用：在同一工作区同时开多个对话/窗口开发不同语种（如 `ko`、`fr`、`de`、`es`）。
> 配套契约：`web/framework/ownership.json`、`scripts/framework/check_parallel_scope.mjs`、`docs/handoffs/language-integration-request.template.md`、`docs/frontend-framework-guide.md` 第 17 章。

## 1. 一句话规则

**语种窗口只写自己语种的文件；共享/全局文件只有主窗口（集成者）能改。**
需要共享层改动时，语种窗口写交接单，不直接动共享文件。同一文件同一时间只能有一个写入者。

## 2. 角色与路径归属

| 角色 | 可以做 | 绝对不能做 |
|---|---|---|
| 主窗口 / 集成者 | 修改共享层、共享样式、全局设置、后端、迁移、公共文档与清单；审核并合并各语种交接单；运行全语言回归 | 把某个语种的业务分支写进公共组件；为了一个语种复制公共页面；用 `git add -A` 把其他窗口未完成文件一起提交 |
| 语种窗口（`<code>`） | 只新增/修改本语种 owned 文件、本语种测试/截图、本语种交接单 | 修改 `web/framework/pages/*`、`core/*`、`styles/*`、`tokens.css`、`ds-shared.js`、`language-switch.js`、`module-manifest.json`、`app/*`、`migrations/*`、其他语种文件；运行 reset/checkout/stash/clean；声称共享改动已生效 |

### 语种窗口默认拥有的路径（`{code}` 替换为 `ko`、`fr`、`de`、`es` 等）

- 语言适配器与内容：`web/framework/languages/{code}.js`、`{code}-*.js`、`{code}/**`
- 主题与语种样式：`web/framework/theme/{code}-*.css`、`theme/{code}/**`、`web/framework/ai/ai-{code}.css`
- 本语种入口 HTML：`web/{code}-*.html`、`web/{code}/**`、`web/assets/{code}/**`
- 内容/构建脚本：`scripts/framework/*_{code}_*.py`、`scripts/framework/*_{code}_*.mjs`、`scripts/content_pipeline/{code}/**`
- 文档与交接：`docs/languages/{code}/**`、`docs/handoffs/{code}-integration.md`
- 本语种测试与截图：`tests/{code}/**`、`.lang-dev/{code}/**`
- 日语历史测试目录 `.ja-dev/**` 仅属于 `ja`；新语种不要复用别人目录。

### 当前只能由集成者改的共享点

- `web/framework/language-switch.js`：语言元数据、书单、路由、左侧「学习语言 · 教材」入口、跨语种切换与进度隔离。
- `web/framework/pages/*`、`web/framework/ai/ai-app.js`、`web/framework/runtime.js`：共享页面与运行时。
- `web/framework/styles/*`、`web/ds-shared.js`、`web/ds-shared.css`：全局设置、主题 tokens、共享样式与动效三档。
- `web/framework/module-manifest.json`、`docs/frontend-framework-guide.md`、中文副本、`docs/prompts/**`：契约与验收账本。
- `app/**`、`migrations/**`、`main.py`：后端服务、AI/账本接口、数据库迁移。
- `web/word-module.html`、`web/grammar-module.html`、`web/ai-module.html`、`web/ai-chat.html`、`web/study-calendar.html`：英语参考页面与共享薄壳。

完整机器可读规则在 `web/framework/ownership.json`。未分类路径按“不允许语种窗口修改”处理：先让集成者归类，不要先改再问。

## 3. 同一工作区的并行流程

1. **保护当前工作树。** 现有未提交/未跟踪改造是基线，任何人不得 `git reset`、`git checkout`、`git stash`、`git clean`、`git pull`、`git restore` 或覆盖别人文件。需要看旧版本用 `git show` 或只读 worktree。
2. **固定路径后再开工。** 每个语种窗口在开工报告里列出计划新增/修改的文件，先跑一次范围检查示例确认路径归属。
3. **只写自己目录。** 语种窗口不要改共享注册表；把集成请求写入 `docs/handoffs/<code>-integration.md`。
4. **主窗口串行应用共享改动。** 主窗口一次只合并一个语种请求的最小公共改动，改完立即跑英语/日语/提交语种的回归，避免多个语种同时改同一共享函数。
5. **显式列出改动再验收。** 共享工作区里 `git status` 会混入其他窗口的文件，语种窗口必须把自己实际改动的路径显式传给范围检查：

```bash
node scripts/framework/check_parallel_scope.mjs --lang ko \
  --files web/framework/languages/ko.js web/ko-word.html docs/handoffs/ko-integration.md
```

也可以从文件或管道传入（每行一个路径）：

```bash
node scripts/framework/check_parallel_scope.mjs --lang ko --files -
```

集成者验证共享改动时用 `--role integrator --files <共享路径...>`。脚本自测：`node scripts/framework/check_parallel_scope.mjs --self-test`。

6. **不要用整仓 Git 操作代替验收。** 不在并行期间执行 `git add -A`、`git commit -a`、`git stash`、`git checkout -- .`；提交/打包由用户最后确认后由主窗口统一处理。

> **关于 git worktree：** 当前工作树含大量未提交框架改造，直接建 worktree/branch 只会切到旧提交或丢现状。只有等用户明确同意、由主窗口把基线按语种归属整理提交后，才考虑为需要大量改共享层的窗口建独立 worktree；普通语种开发用“单工作区 + 路径归属 + 共享交接单”即可。

## 4. 运行与 QA 隔离（硬性）

同一仓库同时跑多个测试服务时，禁止共用端口与数据目录。每个窗口使用自己的端口与 `DEEPSPACE_DATA_DIR`，截图写入自己的目录（建议 `.lang-dev/<code>/shots/`）。

| 窗口 | `DEEPSPACE_PORT` | `DEEPSPACE_DATA_DIR`（相对仓库） |
|---|---|---|
| 主窗口 / 集成集成验收 | `8790` | `.lang-dev/integrator/data` |
| 日语 `ja` | `8731` | `.ja-dev/data-qa` |
| 韩语 `ko` | `8741` | `.lang-dev/ko/data` |
| 法语 `fr` | `8751` | `.lang-dev/fr/data` |
| 德语 `de` | `8761` | `.lang-dev/de/data` |
| 西班牙语 `es` | `8771` | `.lang-dev/es/data` |
| 英语回归 `en` | `8781` | `.lang-dev/en/data` |

不要复用真实用户数据目录；不要把 QA 进度、测试密钥、截图中的测试状态当交付内容；结束后停止自己启动的服务。全量验证与打包由用户最后确认后统一执行，语种窗口只做本切片真实验证。

## 5. 交接单怎么用

复制 `docs/handoffs/language-integration-request.template.md` 为 `docs/handoffs/<code>-integration.md`，至少写清：

- 共享路径与期望改动（文件、函数/入口、行为、为什么不能留在语种目录）；
- 已完成的语种侧文件与验收证据；
- 需要主窗口补的公共回归、路由/书单接入、后端语言注册；
- 内容许可/审校缺口与未完成项（不把待办写成已完成）。

主窗口合并顺序：范围检查 → 审核语种文件与证据 → 应用共享最小改动 → 跑英语和日语及新语种回归 → 更新 `module-manifest.json` 的**真实状态** → 最后才允许全量验证/打包（需用户确认）。

## 6. 历史返工错题（必须避免重复）

1. **全局设置不能各页各存。** 主题/开包动画三档等跨模块偏好只在 `DSShared` 保存；页面按钮必须写回共享设置，页面也要监听 `ds-shared-change`。禁止某语种自己加“仅本页开包动画开关”。
2. **语言与教材入口固定在左侧栏。** 顶栏不放切换语言；不新增“切换教材跳到书架”的冗余页面；选中语言/教材后直接留在当前模块并切换；进度按语言与教材隔离。这里以用户最终产品决定为准，不按旧稿自由发挥。
3. **默认先给知识，不先给书架子。** 语法页进入后直接看到当前书的讲解/例句/练习；语法书架是次级“拓展”入口，放在侧栏不显眼处；选书只做细微编排调整，不在正文反复提示“你选了什么语法”。
4. **没有数据的可选扩展不显示空壳。** 近义词、短语、音调、活用等只有有合法来源数据才渲染板块；没有近义词就整个板块省略；不适用时只写一句客观说明（如“名词无活用（不作词形变化）”），不堆“近义词：未收录（待补）”。缺失的原始元数据仍保留，核心能力缺失要明确提示/禁用，不能伪造或用英语学习内容顶替。
5. **AI 必须有真实模型 Key。** 未配置时显示真实连接状态、保留模型配置入口，不生成/评分、不假成功。新语种不得复制英语 AI 页面；加语言注册属共享层/后端改动，走交接单。
6. **内容诚实且可追溯。** 只使用许可明确资料；词性、假名、释义、音调、同义词、短语等逐字段保留来源/许可状态；自动推导（如 JMdict 规则）必须标“未经逐条人工核验”，不能冒称已审校；来源不明的数据不收。
7. **学习记录必须进共享学习日历/账本。** 新语种的进度、错题、复习、阅读、AI 等只走共享命名空间和活动账本接口，不写另一个孤立 localStorage 后自称完成。
8. **测试必须隔离、真实验证。** 模拟事件和真实系统输入法/人工听音要分开写；每步在浅/深主题、桌面与窄屏检查控制台零报错、无页面横向溢出并保存截图；修复后重跑受影响的旧脚本，旧断言过时就改测试，不用假数据让门禁变绿。
