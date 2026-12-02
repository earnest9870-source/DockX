# DockX

[English](./README.md) | **简体中文**

一款基于 **Electron + Vue 3 + TypeScript + Tailwind CSS** 打造的 **macOS 风格 Windows 极简桌面工作台与多标签轻量浏览器**——将居中双引擎搜索、底部悬浮 Dock、本地软件与文件夹快捷启动、Chrome / Edge 书签聚合收纳进同一高效桌面空间。

> 如果 **DockX** 让你的桌面更清爽、日常启动软件和查资料更顺手，欢迎点击页面右上角点亮一颗 **⭐ Star** 支持一下作者！你的每一个 Star 都是持续打磨和更新的最大动力。

---

## 下载安装（Windows）

可直接前往发行版页面下载最新打包好的 `.exe` 安装包或便携版：

- **GitHub Releases（最新版）**：https://github.com/earnest9870-source/DockX/releases/latest
- **Gitee 发行版（国内加速）**：https://gitee.com/qym-studio/DockX/releases

| 文件名 | 版本类型 | 说明 |
| --- | --- | --- |
| `DockX Setup <版本号>.exe` | **安装版（推荐）** | 标准 Windows 安装向导，支持自定义安装目录及后续应用内自动更新。 |
| `DockX <版本号>.exe` | **绿色便携版** | 免安装单文件版本，下载后双击即可直接使用。 |

> **提示**：开源软件暂未购买商业代码签名证书，首次运行如遇 Windows Defender SmartScreen 提示，点击「**更多信息 → 仍要运行**」即可正常使用。

---

## 界面预览

### 1. 极简桌面首页（居中搜索引擎与底部 macOS 悬浮 Dock）
![DockX 极简桌面首页](./docs/images/dockx-home.png)

### 2. Launchpad 启动台（本地工具、3×3 文件夹与浏览器书签）
![DockX 启动台视图](./docs/images/dockx-launchpad.png)

### 3. 内置多标签轻量浏览器（地址直达、多页切换与一键外部打开）
![DockX 内置多标签浏览器](./docs/images/dockx-browser.png)

### 4. 工作台设置（多语言切换、快捷键、浏览器与主题）
![DockX 设置面板](./docs/images/dockx-settings.png)

---

## 核心特性

- **多语言与极简图标化界面**：内置 **简体中文（默认）**、**English** 与 **跟随系统（Auto）** 实时切换（含系统托盘与 Windows 安装包向导），高频入口采用图标化极简设计，界面清爽利落。
- **极简桌面与双引擎搜索**：首页居中展示简洁时钟与搜索框，支持一键图标切换或按 `Tab` 键秒切 **百度 / Google**，自动识别关键词搜索与域名、`localhost`、局域网 IP 地址直达。
- **内置多标签极简浏览器**：基于 Electron `<webview>` 独立渲染，支持多标签页保活切换、地址栏直达、前进/后退/刷新与网页登录态持久化；自动拦截 `target="_blank"` 新窗口转为内置新标签，并提供「在外部默认浏览器打开」兜底及设置页全局开关。
- **macOS 风格底部悬浮 Dock**：支持鼠标悬停波浪放大动效、名称气泡、图标拖拽重排、外部文件直接拖入固定、右键快捷操作以及可视化 Dock 图标管理弹窗。
- **本地软件与 3×3 文件夹内置弹窗**：支持把 `.lnk` 快捷方式、`.exe` 程序、`.bat`/`.cmd` 脚本或本地文件夹拖入窗口自动收录，通过 Windows 原生 `IShellItemImageFactory` 提取高清图标；本地文件夹自动以 **3×3 九宫格缩略图 + 数量角标**展示，点击直接弹出软件内置毛玻璃图标窗（支持子目录钻入、面包屑返回、目录内筛选与缓存秒开），告别频繁弹出系统资源管理器。
- **Chrome / Edge 书签聚合 & 一键场景组**：自动探测并同步本机浏览器 `Bookmarks` 目录树，支持 `Ctrl+K` 全局检索本地软件与多级书签；可将多个软件与常用网址绑定为「一键场景组」，点击即可同时拉起整套工作环境。
- **流畅常驻体验**：采用高性能原生不透明窗口与页面保活瞬切设计，支持深空、极光、浅色三套主题、全局呼出快捷键（默认 `Alt+Space`）、系统托盘常驻、开机自启与配置 JSON 一键导入导出。

---

## 技术栈

- **桌面底座**：Electron 34 + `electron-vite` + `electron-builder`
- **前端界面**：Vue 3 (`<script setup lang="ts">`) + Pinia + Tailwind CSS + `lucide-vue-next`
- **本地存储**：主进程串行队列原子写入 `userData/workbench-data.json`（兼容旧版 `Local Workbench` 配置自动迁移）

---

## 本地开发与打包

推荐使用 `pnpm` 进行依赖安装与构建（国内网络安装 Electron 建议先配置镜像环境变量）：

```powershell
# 可选：配置 Electron 国内下载镜像（避免下载二进制超时）
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"

# 安装依赖
pnpm install

# 启动开发模式
pnpm dev

# 构建并打包 Windows 安装包与便携版 (.exe)
pnpm pack:win
```

---

## 目录结构

```text
DockX/
├── build/                          # Windows 打包图标资产（icon.ico / icon.png）
├── resources/                      # 主进程窗口与托盘图标资源
├── docs/images/                    # README 界面预览截图
├── src/
│   ├── main/                       # Electron 主进程（窗口、托盘、快捷键、图标提取、目录扫描、书签同步、JSON 原子存储）
│   ├── preload/                    # contextBridge 安全桥接与 webUtils.getPathForFile 封装
│   ├── shared/                     # 共享 TypeScript 类型、IPC 通道与多语言词典
│   └── renderer/                   # Vue 3 + Pinia + Tailwind CSS 前端界面（首页搜索、Dock、内置浏览器、启动台）
├── electron.vite.config.ts
└── electron-builder.yml
```

---

## 支持项目

开源不易，这个项目也是作者为了打造自己趁手的 Windows 桌面工作台一点点打磨出来的：

- 如果 **DockX** 对你的日常办公或开发效率有所帮助，请给项目点一个 **⭐ Star**，让更多喜欢折腾极简桌面工具的朋友看到它！
- 使用中遇到任何问题、Bug 或有好点子，欢迎随时提交 **Issue** 或 **Pull Request** 一起完善。
- 也欢迎把仓库分享给身边的朋友或同事，感谢你的支持！

---

## 开源协议

本项目采用 [MIT License](./LICENSE) 开源，允许自由使用、修改与分发（需保留原版权声明）。
