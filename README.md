# DockX

**English** | [简体中文](./README.zh-CN.md)

A **macOS-style minimalist Windows desktop workbench & tabbed lightweight browser** built with **Electron + Vue 3 + TypeScript + Tailwind CSS**—bringing centered dual-engine search, a floating macOS-style Dock, local app/folder launching, and Chrome / Edge bookmark aggregation into one clean workspace.

> If **DockX** helps keep your Windows desktop tidy and speeds up your daily workflow, please consider giving it a **⭐ Star**! Every star is huge encouragement for ongoing polish and updates.

---

## Download (Windows)

Download the latest pre-built `.exe` packages directly from Releases:

- **GitHub Releases (Latest)**: https://github.com/earnest9870-source/DockX/releases/latest
- **Gitee Releases (China Mirror)**: https://gitee.com/qym-studio/DockX/releases

| Package | Type | Description |
| --- | --- | --- |
| `DockX Setup <version>.exe` | **Installer (Recommended)** | Standard Windows installer with custom install directory and in-app auto-updates. |
| `DockX <version>.exe` | **Portable** | Standalone executable—no installation required, double-click to run. |

> **Note**: Since this open-source project is not signed with a commercial code-signing certificate, Windows SmartScreen may show a warning on first launch—click **More info → Run anyway** to proceed.

---

## Preview

### 1. Minimalist Home (Centered Search & Floating macOS Dock)
![DockX Home](./docs/images/dockx-home.png)

### 2. Launchpad (Local Apps, 3×3 Folders & Browser Bookmarks)
![DockX Launchpad](./docs/images/dockx-launchpad.png)

### 3. Built-in Tabbed Browser (URL Direct Open, Multi-Tab & External Fallback)
![DockX Built-in Browser](./docs/images/dockx-browser.png)

### 4. Settings (Language, Global Shortcut, Browser & Themes)
![DockX Settings](./docs/images/dockx-settings.png)

---

## Key Features

- **Multi-language & Icon-First Minimalist UI**: Instant switching between **简体中文 (Default)**, **English**, and **Auto (System)** across the renderer UI, system tray menu, and Windows NSIS installer—paired with clean icon-first controls.
- **Minimalist Home & Dual-Engine Search**: Centered clock and glassmorphic search bar with icon-only **Baidu / Google** switching (or press `Tab`), automatically recognizing search queries, domains, `localhost`, and LAN IP addresses.
- **Built-in Tabbed Lightweight Browser**: Powered by Electron `<webview>` with persistent sessions, keep-alive tab switching, back/forward/reload controls, `target="_blank"` interception into new tabs, and one-click external browser fallback.
- **macOS-Style Floating Dock**: Smooth wave magnification on hover, tooltip pills, drag-to-reorder, drag-and-drop external files to pin, context menus, and a visual Dock manager modal.
- **Local Apps & 3×3 Folder Modal**: Drop `.lnk` shortcuts, `.exe` apps, `.bat`/`.cmd` scripts, or local folders into the window to add them automatically with high-DPI icons extracted via Windows `IShellItemImageFactory`. Local folders render as **3×3 grid previews with item badges** and open inside a frosted in-app modal with breadcrumb navigation and live filtering.
- **Chrome / Edge Bookmarks & Launch Presets**: Auto-detects and syncs local browser `Bookmarks` trees with `Ctrl+K` fuzzy search. Bundle multiple apps and URLs into **Launch Presets** to spin up your entire workflow in one click.
- **Fast Tray-Resident Experience**: Uses a native opaque window with keep-alive view switching, three themes (`Dark`, `Aurora`, `Light`), global hotkey (`Alt+Space` by default), system tray resident mode, launch at startup, and JSON config export/import.

---

## Tech Stack

- **Desktop Shell**: Electron 34 + `electron-vite` + `electron-builder`
- **Frontend**: Vue 3 (`<script setup lang="ts">`) + Pinia + Tailwind CSS + `lucide-vue-next`
- **Storage**: Serialized atomic JSON writes in `userData/workbench-data.json` (with automatic migration from legacy `Local Workbench` config)

---

## Local Development & Build

`pnpm` is recommended for dependency management and packaging:

```powershell
# Install dependencies
pnpm install

# Start development mode
pnpm dev

# Build and package Windows installer & portable executable (.exe)
pnpm pack:win
```

---

## Project Structure

```text
DockX/
├── build/                          # Windows packaging icons (icon.ico / icon.png)
├── resources/                      # Main process window & tray icon assets
├── docs/images/                    # README screenshots
├── src/
│   ├── main/                       # Electron main process (window, tray, hotkeys, icon extraction, directory listing, bookmarks, atomic storage)
│   ├── preload/                    # contextBridge API & webUtils.getPathForFile wrapper
│   ├── shared/                     # Shared TypeScript types, IPC channels, and i18n dictionaries
│   └── renderer/                   # Vue 3 + Pinia + Tailwind CSS frontend (Home, Dock, Built-in Browser, Launchpad)
├── electron.vite.config.ts
└── electron-builder.yml
```

---

## Support the Project

- If **DockX** improves your daily workflow, please give the repository a **⭐ Star**!
- Bug reports, feature ideas, **Issues**, and **Pull Requests** (including new community translations in `src/shared/i18n/`) are always welcome.

---

## License

Licensed under the [MIT License](./LICENSE).
