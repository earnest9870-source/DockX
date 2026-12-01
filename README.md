# 本地工作台 (Local Workbench)

一款基于 **Electron + Vue 3 + TypeScript + Tailwind CSS** 打造的 **macOS Launchpad 风格** Windows 本地桌面工作台，将常用本地软件快捷方式与浏览器书签聚合于同一毛玻璃启动面板中。

## 界面预览

### 主工作台（本地工具与书签文件夹）
![主界面预览](./docs/images/workbench-main.png)

### 工作台设置（快捷键、主题与背景不透明度）
![设置面板预览](./docs/images/workbench-settings.png)

## 核心特性

- **本地软件快捷启动**：支持直接把桌面 `.lnk` 快捷方式、`.exe` 程序或本地文件夹拖拽进窗口自动收录；通过 Windows 原生 `IShellItemImageFactory` 提取 128×128 高清透明图标，支持拖拽排序、自定义分组与右键管理。
- **浏览器书签聚合**：自动探测本机 Chrome / Edge `Bookmarks` 文件并一键同步目录树，完整还原 macOS Launchpad 标志性的 **3×3 缩略图毛玻璃文件夹** 与面包屑展开弹窗，支持手动增删改及离线首字母降级图标。
- **全局即时检索**：内置胶囊搜索框（快捷键 `Ctrl+K` 或 `/` 聚焦），同时检索所有本地工具与多级书签，支持方向键高亮切换与 `Enter` 立即打开。
- **一键场景工作组**：可将多个本地工具与常用网址绑定为场景组，点击卡片一键同时启动整套工作环境。
- **桌面级常驻体验**：支持深空毛玻璃、极光渐变、浅色磨砂三套主题与背景不透明度调节（40%–100%）、无边框全屏铺满/还原、系统托盘常驻、开机自启、全局呼出快捷键（默认 `Alt+Space`）及配置 JSON 一键导入导出。

## 技术栈

- **桌面底座**：Electron 34 + `electron-vite` + `electron-builder`
- **前端界面**：Vue 3 (`<script setup lang="ts">`) + Pinia + Tailwind CSS + `lucide-vue-next`
- **本地存储**：主进程串行队列原子写入 `userData/workbench-data.json`

## 本地开发与打包

```bash
# 安装依赖
npm install

# 启动开发模式
npm run dev

# 构建并打包 Windows 安装包与便携版 (.exe)
npm run pack:win
```

## 目录结构

```text
local-workbench/
├── src/
│   ├── main/        # Electron 主进程（窗口、托盘、快捷键、图标提取、书签解析、JSON 原子存储）
│   ├── preload/     # contextBridge 安全桥接与 webUtils.getPathForFile 封装
│   ├── shared/      # 共享 TypeScript 类型与 IPC 通道定义
│   └── renderer/    # Vue 3 + Pinia + Tailwind CSS Launchpad 前端界面
├── electron.vite.config.ts
└── electron-builder.yml
```

## 开源协议

本项目采用 [MIT License](./LICENSE) 开源，允许自由使用、修改与分发（需保留原版权声明）。
