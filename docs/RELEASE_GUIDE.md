# DockX 双平台发版指南（本地 + 云端）

项目同时支持 **方案 A（本地一键上传）** 与 **方案 B（GitHub 云端自动打包并同步到 Gitee）**，可根据网络情况自由切换。

---

## 方案 B：GitHub 云端打包 + 自动双发（推荐，不占本机宽带）

### 1. 前置配置（仅需一次）
- 在 GitHub 仓库 `Settings` → `Secrets and variables` → `Actions` 中添加 Repository secret：**`GITEE_TOKEN`**（Gitee 私人令牌，勾选 `projects` 权限）。
- 确保仓库包含 [.github/workflows/release.yml](../.github/workflows/release.yml) 并已推送到 GitHub `main` 分支。

### 2. 日常发新版本（本机无需打包、无需上传 330MB 文件）
1. 修改 `package.json` 的 `"version"` 与 `RELEASE_NOTES.md`（并按需更新 `version.json`），提交并推送到 `github`（和 `origin`）：
   ```bash
   git add .
   git commit -m "chore: release v1.2.0"
   git push origin main
   git push github main
   ```
2. 推送版本标签到 GitHub 即可触发云端自动打包双发：
   ```bash
   git tag v1.2.0
   git push github v1.2.0
   ```
3. 打开 GitHub 仓库的 **Actions** 页面查看进度；约 3~5 分钟后，GitHub Releases 与 Gitee 发行版会同时自动完成创建与 4 个附件上传。

### 3. 将已发到 GitHub 的版本（如 `v1.1.0`）秒速同步到 Gitee
无需重新打包，有两种操作方式任选：
- **网页端云同步（最快，不耗本地带宽）**：
  1. 打开 GitHub 仓库 → **`Actions`** → 左侧选择 **`DockX 双平台云端打包与发布`**；
  2. 点击右侧 **`Run workflow`**；
  3. **`mode`** 选 `sync-gitee-only`，**`tag`** 填入 `v1.1.0`（留空则自动同步最新 Release），点击 **`Run workflow`** 即可在十几秒内同步到 Gitee。
- **本地命令同步**：
  ```bash
  npm run release:sync-gitee -- --tag=v1.1.0
  ```

---

## 方案 A：本地打包后一键上传

### 1. 首次配置
1. 复制 `.env.release.example` 为 `.env.release`（已被 `.gitignore` 忽略）。
2. 填入 `GITHUB_TOKEN` 与 `GITEE_TOKEN`（如需代理访问 GitHub 可取消注释 `GITHUB_PROXY`）。

### 2. 发版命令
```bash
# 本地打包
npm run pack:win

# 一键上传到 GitHub + Gitee
npm run release
```

### 常用辅助命令

| 命令 | 用途 |
| :--- | :--- |
| `npm run release:dry` | 仅预检版本、产物、Token 与标签状态，不修改也不上传 |
| `npm run release:github` | 仅发布或补发到 GitHub |
| `npm run release:gitee` | 仅发布或补发到 Gitee（使用本地 `dist/` 产物） |
| `npm run release:sync-gitee` | 从 GitHub 拉取最新 Release 并同步上传到 Gitee |
| `npm run release -- --force` | 强制删除远端同名附件并重新上传覆盖 |
| `npm run release -- --skip-tag` | 跳过提交 `version.json` 与推送标签，直接上传附件 |
