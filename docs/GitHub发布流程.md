# GitHub 仓库与发布流程

## 1. 两个仓库的分工

| 用途 | GitHub 仓库 | 本地远端名 | 可见性 |
|---|---|---|---|
| 日常开发、测试代码、实验分支 | `htyldnr/deepspace-private` | `origin` | 私有 |
| 正式版本发布 | `htyldnr/deepspace` | `public` | 公开 |

GitHub 同一账号下不能有两个同名的 `deepspace` 仓库，因此原私有仓库已改名为 `deepspace-private`；旧地址 `https://github.com/htyldnr/deepspace` 会自动跳转到新地址。公开仓库只保留正式版本的快照提交，不包含私有仓库的提交历史、实验分支或未发布改动。

## 2. 日常开发（只推私有仓库）

```powershell
git add <改动文件>
git commit -m "feat/fix: 说明"
git push origin HEAD
```

私有仓库的工作分支、测试分支、草稿提交都只留在 `origin`，不需要也不应该推送到 `public`。

## 3. 正式发布（先私有，后公开）

1. 确认测试通过、版本号已更新（`pyproject.toml` 的 `version` 与 `app/core/config.py` 的 `APP_VERSION` 保持一致更佳）。
2. 提交并推送私有仓库：`git push origin HEAD`。
3. 确认工作区干净（`git status` 无未提交改动）。
4. 运行发布脚本：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\publish_public.ps1
```

脚本做的事：

- 从本地仓库读取当前 `HEAD` 的 Git 树和对象，只发布已提交的内容（不包含工作区未提交改动，也不包含 `data/`、缓存、模型、构建产物）。
- 在临时仓库生成一个**全新的提交**，目录树与私有仓库已测试的 `HEAD` 逐字节一致（文件内容、中文文件名、可执行位都不变）；父提交是公开仓库当前的 `main`（首次发布则没有父提交），因此公开历史里永远只有正式版本，不会带出私有仓库的历史。不经过工作区导出或压缩包解压，避免 Windows 换行符转换或中文文件名编码问题。
- 推送提交到公开仓库 `main`，并打上 `v<版本号>` 标签。
- 不触碰、不修改私有仓库的 `origin`。

可选参数：`-DryRun` 只生成快照并报告将要发布的版本，不推送；`-Remote <名称>` 指定其他公开远端。

## 4. 分支与提交约定

- 公开仓库的 `main` 只由发布脚本写入；不要直接在公开仓库的 `main` 上开发或合并测试分支。
- 正式版本号遵循 `vMAJOR.MINOR.PATCH`；公开仓库每个 `v*` 标签对应一次正式发布。
- 发布前确认 `.gitignore` 仍覆盖 `data/`、`.env`、`*.db`、`.venv/`、构建产物、模型/运行时和 `**/.cache/`；`seed_data/deepspace.db` 是仓库自带的干净初始库，属于例外。
- 仓库内不得提交真实 API Key、Token、密码或用户数据；测试里的 `sk-*` 均为占位值。

## 5. 许可

公开可见不等于授予开源许可。当前仓库未附带 `LICENSE` 文件；如需他人复用、修改或再分发，请先选定许可证并补充 `LICENSE`。第三方素材与模型遵循各自许可，详见 README「许可与素材」。
