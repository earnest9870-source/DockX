import { app, ipcMain, shell } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type {
  AppItem,
  AppSettings,
  BookmarkNode,
  DockShortcutItem,
  IpcResult,
  LaunchPreset,
  LocalDirectoryEntry,
  PresetLaunchSummary
} from '@shared/types'
import {
  getDirectoryPreviews,
  hydrateDirectoryFlags,
  launchApp,
  launchDirectoryEntry,
  listLocalDirectory,
  openDirectoryExternal,
  openInFolder,
  pickLocalFiles,
  refreshIconsForApps,
  resolveFilePaths
} from '../services/appLauncher'
import {
  detectBrowserProfiles,
  inferBrowserFromPath,
  mergeSyncedBookmarks,
  parseChromeBookmarks
} from '../services/bookmarkService'
import {
  exportDataToFile,
  importDataFromFile,
  loadWorkbenchData,
  saveWorkbenchData
} from '../services/storage'
import {
  applyAutoStart,
  applyGlobalShortcut,
  getMainWindow,
  hideMainWindow,
  markAppQuitting,
  refreshTrayMenu,
  toggleMaximizeMainWindow,
  updateRuntimeSettings
} from '../services/windowManager'
import {
  checkForUpdates,
  downloadUpdate,
  getUpdateState,
  installDownloadedUpdate
} from '../services/updateService'
import { setMainLanguage, tm } from '../services/i18n'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail<T>(error: unknown): IpcResult<T> {
  const message = error instanceof Error ? error.message : String(error)
  return { ok: false, error: message }
}

function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  const parsed = new URL(trimmed)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(tm('mainErrors.httpOnly', { url: trimmed }))
  }
  return parsed.toString()
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.WORKBENCH_LOAD, async () => {
    try {
      const data = await loadWorkbenchData()
      return ok({
        ...data,
        apps: hydrateDirectoryFlags(data.apps)
      })
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.APPS_RESOLVE_PATHS, async (_event, filePaths: string[]) => {
    try {
      if (!Array.isArray(filePaths)) {
        return ok([])
      }
      const resolved = await resolveFilePaths(filePaths)
      return ok(resolved)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.APPS_PICK_FILES, async () => {
    try {
      const files = await pickLocalFiles(getMainWindow())
      return ok(files)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.APPS_SAVE, async (_event, apps: AppItem[]) => {
    try {
      if (!Array.isArray(apps)) {
        throw new Error(tm('mainErrors.invalidApps'))
      }
      const next = await saveWorkbenchData((current) => ({
        ...current,
        apps
      }))
      return ok(hydrateDirectoryFlags(next.apps))
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.APPS_REFRESH_ICONS, async (_event, appIds?: string[]) => {
    try {
      const current = await loadWorkbenchData()
      const targetIdSet =
        Array.isArray(appIds) && appIds.length > 0 ? new Set(appIds) : null
      const targets = targetIdSet
        ? current.apps.filter((item) => targetIdSet.has(item.id))
        : current.apps
      if (targets.length === 0) {
        return ok(hydrateDirectoryFlags(current.apps))
      }
      const refreshed = await refreshIconsForApps(targets)
      const refreshedMap = new Map(refreshed.map((item) => [item.id, item]))
      const next = await saveWorkbenchData((data) => ({
        ...data,
        apps: data.apps.map((item) => refreshedMap.get(item.id) ?? item)
      }))
      return ok(hydrateDirectoryFlags(next.apps))
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.APPS_LIST_DIRECTORY,
    async (_event, dirPath: string, forceRefresh?: boolean) => {
      try {
        const listing = await listLocalDirectory(dirPath, Boolean(forceRefresh))
        return ok(listing)
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_GET_DIRECTORY_PREVIEWS,
    async (_event, dirPaths: string[], forceRefresh?: boolean) => {
      try {
        if (!Array.isArray(dirPaths)) {
          return ok({})
        }
        const previews = await getDirectoryPreviews(dirPaths, Boolean(forceRefresh))
        return ok(previews)
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_LAUNCH_DIRECTORY_ENTRY,
    async (_event, entry: LocalDirectoryEntry, parentAppId?: string) => {
      try {
        await launchDirectoryEntry(entry)
        if (parentAppId) {
          const now = Date.now()
          const next = await saveWorkbenchData((current) => ({
            ...current,
            apps: current.apps.map((item) =>
              item.id === parentAppId
                ? { ...item, launchCount: (item.launchCount || 0) + 1, lastUsedAt: now }
                : item
            )
          }))
          return ok(hydrateDirectoryFlags(next.apps))
        }
        return ok(null)
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_OPEN_DIRECTORY_EXTERNAL,
    async (_event, dirPath: string) => {
      try {
        await openDirectoryExternal(dirPath)
        return ok(true)
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.APP_LAUNCH, async (_event, item: AppItem) => {
    try {
      await launchApp(item)
      const now = Date.now()
      const next = await saveWorkbenchData((current) => ({
        ...current,
        apps: current.apps.map((entry) =>
          entry.id === item.id
            ? { ...entry, launchCount: (entry.launchCount || 0) + 1, lastUsedAt: now }
            : entry
        )
      }))
      return ok(hydrateDirectoryFlags(next.apps))
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.APP_OPEN_IN_FOLDER, async (_event, targetPath: string) => {
    try {
      openInFolder(targetPath)
      return ok(true)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_DETECT, async () => {
    try {
      const profiles = await detectBrowserProfiles()
      return ok(profiles)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_SYNC, async (_event, explicitPath?: string) => {
    try {
      const current = await loadWorkbenchData()
      let targetPath = explicitPath?.trim() || current.settings.bookmarksPath.trim()
      if (!targetPath) {
        const profiles = await detectBrowserProfiles()
        if (profiles.length === 0) {
          throw new Error(tm('mainErrors.noBrowserBookmarks'))
        }
        targetPath = profiles[0].bookmarksPath
      }

      const browser = inferBrowserFromPath(targetPath)
      const syncedNodes = await parseChromeBookmarks(targetPath, browser)
      const merged = mergeSyncedBookmarks(current.bookmarks, syncedNodes)
      const now = Date.now()

      const next = await saveWorkbenchData((data) => ({
        ...data,
        bookmarks: merged,
        lastBookmarkSyncAt: now,
        settings: {
          ...data.settings,
          bookmarksPath: targetPath
        }
      }))
      return ok(next)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_SAVE, async (_event, bookmarks: BookmarkNode[]) => {
    try {
      if (!Array.isArray(bookmarks)) {
        throw new Error(tm('mainErrors.invalidBookmarks'))
      }
      const next = await saveWorkbenchData((current) => ({
        ...current,
        bookmarks
      }))
      return ok(next.bookmarks)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.URL_OPEN, async (_event, rawUrl: string) => {
    try {
      const safeUrl = validateHttpUrl(rawUrl)
      await shell.openExternal(safeUrl)
      return ok(true)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.PRESETS_SAVE, async (_event, presets: LaunchPreset[]) => {
    try {
      if (!Array.isArray(presets)) {
        throw new Error(tm('mainErrors.invalidPresets'))
      }
      const next = await saveWorkbenchData((current) => ({
        ...current,
        presets
      }))
      return ok(next.presets)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.PRESET_LAUNCH, async (_event, presetId: string) => {
    try {
      const current = await loadWorkbenchData()
      const preset = current.presets.find((item) => item.id === presetId)
      if (!preset) {
        throw new Error(tm('mainErrors.presetNotFound'))
      }

      const failedItems: string[] = []
      const launchedAppIds = new Set<string>()
      let succeeded = 0
      const total = preset.appIds.length + preset.urls.length

      for (const appId of preset.appIds) {
        const appItem = current.apps.find((a) => a.id === appId)
        if (!appItem) {
          failedItems.push(tm('mainErrors.missingApp', { id: appId }))
          continue
        }
        try {
          await launchApp(appItem)
          launchedAppIds.add(appItem.id)
          succeeded += 1
        } catch (err) {
          failedItems.push(`${appItem.name}: ${(err as Error).message}`)
        }
      }

      for (const url of preset.urls) {
        try {
          const safeUrl = validateHttpUrl(url)
          await shell.openExternal(safeUrl)
          succeeded += 1
        } catch (err) {
          failedItems.push(`${url}: ${(err as Error).message}`)
        }
      }

      if (launchedAppIds.size > 0) {
        const now = Date.now()
        await saveWorkbenchData((data) => ({
          ...data,
          apps: data.apps.map((entry) =>
            launchedAppIds.has(entry.id)
              ? { ...entry, launchCount: (entry.launchCount || 0) + 1, lastUsedAt: now }
              : entry
          )
        }))
      }

      const summary: PresetLaunchSummary = { total, succeeded, failedItems }
      return ok(summary)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.DOCK_SAVE, async (_event, dockItems: DockShortcutItem[]) => {
    try {
      if (!Array.isArray(dockItems)) {
        throw new Error(tm('mainErrors.invalidDock'))
      }
      const next = await saveWorkbenchData((current) => ({
        ...current,
        dockItems
      }))
      return ok(next.dockItems ?? [])
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_event, partial: Partial<AppSettings>) => {
    try {
      const current = await loadWorkbenchData()
      const merged: AppSettings = { ...current.settings, ...partial }

      if (merged.language !== current.settings.language) {
        setMainLanguage(merged.language)
      }

      if (merged.globalShortcut !== current.settings.globalShortcut) {
        const shortcutResult = applyGlobalShortcut(merged.globalShortcut)
        if (!shortcutResult.ok) {
          // 回滚恢复原快捷键
          applyGlobalShortcut(current.settings.globalShortcut)
          throw new Error(shortcutResult.error || tm('mainErrors.shortcutRegisterFailed'))
        }
      }

      if (merged.autoStart !== current.settings.autoStart) {
        applyAutoStart(merged.autoStart)
      }

      const next = await saveWorkbenchData((data) => ({
        ...data,
        settings: merged
      }))
      updateRuntimeSettings(next.settings)
      refreshTrayMenu()
      return ok(next.settings)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.DATA_EXPORT, async () => {
    try {
      const savedPath = await exportDataToFile(getMainWindow())
      return ok(savedPath)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.DATA_IMPORT, async () => {
    try {
      const imported = await importDataFromFile(getMainWindow())
      if (imported) {
        setMainLanguage(imported.settings.language)
        updateRuntimeSettings(imported.settings)
        applyGlobalShortcut(imported.settings.globalShortcut)
        applyAutoStart(imported.settings.autoStart)
        refreshTrayMenu()
      }
      return ok(imported)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_HIDE, () => {
    hideMainWindow()
    return ok(true)
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    getMainWindow()?.minimize()
    return ok(true)
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, () => {
    return ok(toggleMaximizeMainWindow())
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_QUIT, () => {
    markAppQuitting()
    app.quit()
    return ok(true)
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATE, () => {
    return ok(getUpdateState())
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, async (_event, manual?: boolean) => {
    try {
      const next = await checkForUpdates({ manual: Boolean(manual) })
      return ok(next)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_DOWNLOAD, async () => {
    try {
      const next = await downloadUpdate()
      return ok(next)
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () => {
    try {
      const started = installDownloadedUpdate()
      return ok(started)
    } catch (err) {
      return fail(err)
    }
  })
}
