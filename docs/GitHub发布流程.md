# GitHub 仓库与发布流程

## 1. 两个仓库的分工

| 用途 | GitHub 仓库 | 本地远端名 | 可见性 |
|---|---|---|---|
| 日常开发、测试代码、实验分支 | `htyldnr/deepspace-private` | `origin` | 私有 |
| 公开发布（正式版本或公开更新测试版）、在线更新清单 | `htyldnr/deepspace` | `public` | 公开 |

GitHub 同一账号下不能有两个同名的 `deepspace` 仓库，因此原私有仓库已改名为 `deepspace-private`；旧地址 `https://github.com/htyldnr/deepspace` 会自动跳转到新地址。公开仓库只保留正式版本的快照提交，不包含私有仓库的提交历史、实验分支或未发布改动。

## 2. 日常开发（只推私有仓库）

```powershell
git add <改动文件>
git commit -m "feat/fix: 说明"
git push origin HEAD
```

私有仓库的工作分支、测试分支、草稿提交都只留在 `origin`，不需要也不应该推送到 `public`。公开仓库可以发布用于验证更新链路的测试版，但它仍应是已经整理、版本号和清单一致、带 `v*` 标签的独立快照，不是日常开发分支。

## 3. 正式发布（先私有，后公开）

1. 确认测试通过，并同步更新版本号：`pyproject.toml` 的 `version`、`app/core/config.py` 的 `APP_VERSION`、`packaging/installer.iss` 的 `MyAppVersion`。版本号遵循 SemVer，不复用已经发布的版本号。
2. 构建安装包，并通过 GitHub Release 上传真实的 Windows x64 安装包（单个附件必须小于 2 GiB；GitHub 的 `sha256` 摘要校验字段可用来复核上传结果）。
3. 更新 `update/stable/feed.json`（正式版/公开测试版更新清单）：
   - `latest` 必须与新版本一致，`channel` 保持 `stable`，`schema` 为 `1`。
   - 写清 `published_at` 与 `release_notes`；`release_url` 指向本次 GitHub Release（`https://github.com/htyldnr/deepspace/releases/tag/v<版本号>`）。
   - `assets` 只登记真实存在、已上传到公开 HTTPS 地址的安装包/便携包，并填写实际字节数与 SHA-256；还没有上传官方二进制时保持 `[]`，不要编造下载链接或哈希。
4. 运行相关测试，提交并推送私有仓库：`git push origin HEAD`。
5. 确认工作区干净（`git status` 无未提交改动）。
6. 运行发布脚本：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\publish_public.ps1
```

脚本做的事：

- 先校验 `update/stable/feed.json` 存在、是合法 JSON，并且 `schema=1`、`channel=stable`、`latest` 等于当前版本；清单过期会拒绝发布。
- 从本地仓库读取当前 `HEAD` 的 Git 树和对象，只发布已提交的内容（不包含工作区未提交改动，也不包含 `data/`、缓存、模型、构建产物）。
- 在临时仓库生成一个**全新的提交**，目录树与私有仓库已测试的 `HEAD` 逐字节一致（文件内容、中文文件名、可执行位都不变）；父提交是公开仓库当前的 `main`（首次发布则没有父提交），因此公开历史里永远只有正式版本，不会带出私有仓库的历史。不经过工作区导出或压缩包解压，避免 Windows 换行符转换或中文文件名编码问题。
- 推送提交到公开仓库 `main`，并打上 `v<版本号>` 标签。在线更新清单随本次提交发布到公开仓库的 `update/stable/feed.json`。
- 不触碰、不修改私有仓库的 `origin`。

可选参数：`-DryRun` 只校验并生成快照、报告将要发布的版本，不推送；`-Remote <名称>` 指定其他公开远端。脚本会拒绝已存在的版本标签，因此同一个版本号只能发布一次。

发布脚本只负责把已提交源码快照推到公开仓库并打标签，**不会创建 GitHub Release，也不会上传或替换 Release 附件**。发布后应立即到公开仓库创建对应的 Release（标题与标签一致，正文可复制 `release_notes`）并上传清单登记的安装包，核对 GitHub 返回的附件大小与 `digest`。若上传失败，应让清单回退到真实可用的状态并提升版本号重新发布，不能留下指向 404 或哈希不符的下载项；不要把构建产物提交进源码快照。

## 4. 在线检测更新

- 默认更新源定义在 `app/core/config.py` 的 `PUBLIC_UPDATE_FEED_URL`：
  `https://api.github.com/repos/htyldnr/deepspace/contents/update/stable/feed.json?ref=main`
- 官方主源通过 `Accept: application/vnd.github.raw+json` 直接读取公开 `main` 分支中的原始 JSON；未认证调用受 GitHub API 每小时 60 次的源 IP 配额限制，不会上传任何学习数据。主源不可达（超时、连接重置、HTTP 错误或清单校验失败）时，后端按 `PUBLIC_UPDATE_FEED_MIRRORS` 顺序回退：`raw.githubusercontent.com` → `cdn.jsdelivr.net` → `fastly.jsdelivr.net`。成功时结果 `warnings` 会提示使用了备用源，`feed_host` 显示实际来源。显式配置的其他 `DEEPSPACE_UPDATE_FEED_URL` 不会回退。实测 v1.0.3 发布后 raw 在部分网络超时，jsDelivr 的 `@main` 别名（cdn 与 fastly 节点均）会继续返回旧的合法清单；旧清单会让检测误判为已是最新，所以不能用它作为主源。发版后应核对主源返回的 `latest`、`sha256`、`size` 与当前安装包一致；刷新缓存可访问 `https://purge.jsdelivr.net/gh/htyldnr/deepspace@main/update/stable/feed.json`，但返回成功不代表各镜像已刷新，且可能被限流。
- 后端启动入口 `main.py` 在初始化时调用 `apply_public_update_defaults()`，未显式设置环境变量时自动注入默认更新源。桌面入口 `desktop.py` 导入 `main.py`，因此源码运行、桌面运行和打包后的桌面进程都走同一入口，用户无需手工配置。
- 管理员/测试仍可用环境变量覆盖：
  - `DEEPSPACE_UPDATE_FEED_URL`：自定义 HTTPS 清单地址（离线验证可用本机回环 HTTP）。
  - 显式设为空字符串：关闭在线检测，`/api/update/info` 返回未配置。
  - `DEEPSPACE_UPDATE_CHANNEL`：默认 `stable`。目前公开仓库只托管 `update/stable/feed.json`；若启用 `beta`，需要同时提供对应 `channel=beta` 的清单并配置 URL。
- 更新检测只读取公开 JSON 清单并比较语义化版本；发现新版本时显示发布日期、说明、发布说明链接和清单中真实登记的下载项。**不会自动下载、执行或安装任何文件**，目前也没有官方代码签名。
- 当前稳定清单为 v1.0.3 公开更新测试版：`release_url` 指向 `v1.0.3` 标签，`assets` 登记了已上传到该 Release 的 Windows x64 安装包（真实名称、大小、SHA-256 与下载链接）。应用发现新版本后只展示说明、资产信息和链接，仍需用户手动下载、核对哈希并安装；完整的清单字段、安全限制与升级前备份步骤见 [更新发布与备份格式规范.md](更新发布与备份格式规范.md)。
- 更新主源为 GitHub Contents API，通常能直接读到 `main` 的最新提交；raw 与 jsDelivr 镜像均可能命中旧缓存，不同节点的刷新时间也不一致，发布后不要只检查 raw 或单个镜像。旧版本客户端仍使用它打包时的更新源顺序；若其 raw 请求失败且所读 CDN 节点未刷新，可能暂时无法自动发现新版本，应为这类用户提供手动下载入口。

## 5. 分支与提交约定

- 公开仓库的 `main` 只由发布脚本写入；不要直接在公开仓库的 `main` 上开发或合并测试分支。
- 正式版本号遵循 `vMAJOR.MINOR.PATCH`；公开仓库每个 `v*` 标签对应一次正式发布。
- 发布前确认 `.gitignore` 仍覆盖 `data/`、`.env`、`*.db`、`.venv/`、构建产物、模型/运行时和 `**/.cache/`；`seed_data/deepspace.db` 是仓库自带的干净初始库，属于例外。
- 仓库内不得提交真实 API Key、Token、密码或用户数据；测试里的 `sk-*` 均为占位值。

## 6. 许可

公开可见不等于授予开源许可。当前仓库未附带 `LICENSE` 文件；如需他人复用、修改或再分发，请先选定许可证并补充 `LICENSE`。第三方素材与模型遵循各自许可，详见 README「许可与素材」。
