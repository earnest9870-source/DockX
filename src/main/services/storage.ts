import { app, dialog, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type {
  AppItem,
  AppLanguage,
  AppSettings,
  BookmarkNode,
  DockShortcutItem,
  LaunchPreset,
  SearchEngineId,
  WorkbenchData
} from '@shared/types'
import { tm } from './i18n'

const DATA_VERSION = 1
const DATA_FILENAME = 'workbench-data.json'

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh-CN',
  globalShortcut: 'Alt+Space',
  autoStart: false,
  hideAfterLaunch: false,
  hideAfterBookmarkOpen: false,
  hideOnBlur: false,
  theme: 'dark-glass',
  iconSize: 'normal',
  windowOpacity: 100,
  bookmarksPath: '',
  openLinksInBuiltInBrowser: true,
  defaultSearchEngine: 'baidu'
}

export function createDefaultData(): WorkbenchData {
  return {
    version: DATA_VERSION,
    apps: [],
    bookmarks: [],
    presets: [],
    settings: { ...DEFAULT_SETTINGS }
  }
}

function getDataFilePath(): string {
  return path.join(app.getPath('userData'), DATA_FILENAME)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeSettings(raw: unknown): AppSettings {
  if (!isObject(raw)) {
    return { ...DEFAULT_SETTINGS }
  }
  const theme =
    raw.theme === 'dark-glass' || raw.theme === 'light-glass' || raw.theme === 'aurora'
      ? raw.theme
      : DEFAULT_SETTINGS.theme
  const iconSize =
    raw.iconSize === 'compact' || raw.iconSize === 'normal' || raw.iconSize === 'large'
      ? raw.iconSize
      : DEFAULT_SETTINGS.iconSize

  const windowOpacity =
    typeof raw.windowOpacity === 'number' && Number.isFinite(raw.windowOpacity)
      ? Math.min(100, Math.max(40, Math.round(raw.windowOpacity)))
      : DEFAULT_SETTINGS.windowOpacity

  const defaultSearchEngine: SearchEngineId =
    raw.defaultSearchEngine === 'baidu' || raw.defaultSearchEngine === 'google'
      ? raw.defaultSearchEngine
      : DEFAULT_SETTINGS.defaultSearchEngine

  const language: AppLanguage =
    raw.language === 'zh-CN' || raw.language === 'en-US' || raw.language === 'system'
      ? raw.language
      : DEFAULT_SETTINGS.language

  return {
    language,
    globalShortcut:
      typeof raw.globalShortcut === 'string' && raw.globalShortcut.trim()
        ? raw.globalShortcut.trim()
        : DEFAULT_SETTINGS.globalShortcut,
    autoStart: typeof raw.autoStart === 'boolean' ? raw.autoStart : DEFAULT_SETTINGS.autoStart,
    hideAfterLaunch:
      typeof raw.hideAfterLaunch === 'boolean'
        ? raw.hideAfterLaunch
        : DEFAULT_SETTINGS.hideAfterLaunch,
    hideAfterBookmarkOpen:
      typeof raw.hideAfterBookmarkOpen === 'boolean'
        ? raw.hideAfterBookmarkOpen
        : DEFAULT_SETTINGS.hideAfterBookmarkOpen,
    hideOnBlur: typeof raw.hideOnBlur === 'boolean' ? raw.hideOnBlur : DEFAULT_SETTINGS.hideOnBlur,
    theme,
    iconSize,
    windowOpacity,
    bookmarksPath:
      typeof raw.bookmarksPath === 'string' ? raw.bookmarksPath : DEFAULT_SETTINGS.bookmarksPath,
    openLinksInBuiltInBrowser:
      typeof raw.openLinksInBuiltInBrowser === 'boolean'
        ? raw.openLinksInBuiltInBrowser
        : DEFAULT_SETTINGS.openLinksInBuiltInBrowser,
    defaultSearchEngine
  }
}

function normalizeWorkbenchData(raw: unknown): WorkbenchData {
  if (!isObject(raw)) {
    return createDefaultData()
  }

  const apps: AppItem[] = Array.isArray(raw.apps)
    ? raw.apps.filter((item): item is AppItem => isObject(item) && typeof item.id === 'string' && typeof item.targetPath === 'string')
    : []

  const bookmarks: BookmarkNode[] = Array.isArray(raw.bookmarks)
    ? raw.bookmarks.filter((item): item is BookmarkNode => isObject(item) && typeof item.id === 'string' && typeof item.title === 'string')
    : []

  const presets: LaunchPreset[] = Array.isArray(raw.presets)
    ? raw.presets.filter((item): item is LaunchPreset => isObject(item) && typeof item.id === 'string' && typeof item.name === 'string')
    : []

  const dockItems: DockShortcutItem[] | undefined = Array.isArray(raw.dockItems)
    ? raw.dockItems.filter(
        (item): item is DockShortcutItem =>
          isObject(item) &&
          typeof item.id === 'string' &&
          (item.kind === 'app' || item.kind === 'bookmark') &&
          typeof item.refId === 'string'
      )
    : undefined

  return {
    version: typeof raw.version === 'number' ? raw.version : DATA_VERSION,
    apps,
    bookmarks,
    presets,
    dockItems,
    settings: normalizeSettings(raw.settings),
    lastBookmarkSyncAt:
      typeof raw.lastBookmarkSyncAt === 'number' ? raw.lastBookmarkSyncAt : undefined
  }
}

let writeQueue: Promise<void> = Promise.resolve()

async function writeAtomicJson(filePath: string, data: WorkbenchData): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  const tempPath = `${filePath}.${Date.now()}.tmp`
  const payload = JSON.stringify(data, null, 2)
  await fs.promises.writeFile(tempPath, payload, 'utf-8')
  await fs.promises.rename(tempPath, filePath)
}

async function tryMigrateLegacyData(targetFilePath: string): Promise<WorkbenchData | null> {
  const legacyCandidates = [
    path.join(app.getPath('appData'), 'Local Workbench', DATA_FILENAME),
    path.join(app.getPath('appData'), 'local-workbench', DATA_FILENAME)
  ]
  const resolvedTarget = path.resolve(targetFilePath).toLowerCase()

  for (const legacyPath of legacyCandidates) {
    if (path.resolve(legacyPath).toLowerCase() === resolvedTarget) {
      continue
    }
    try {
      if (!fs.existsSync(legacyPath)) {
        continue
      }
      const rawContent = await fs.promises.readFile(legacyPath, 'utf-8')
      const parsed: unknown = JSON.parse(rawContent)
      const migrated = normalizeWorkbenchData(parsed)
      await writeAtomicJson(targetFilePath, migrated)
      return migrated
    } catch {
      // 旧配置不可读或损坏时继续尝试下一个候选路径
    }
  }
  return null
}

export async function loadWorkbenchData(): Promise<WorkbenchData> {
  const filePath = getDataFilePath()
  try {
    const content = await fs.promises.readFile(filePath, 'utf-8')
    const parsed: unknown = JSON.parse(content)
    return normalizeWorkbenchData(parsed)
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    if (err.code === 'ENOENT') {
      const migrated = await tryMigrateLegacyData(filePath)
      if (migrated) {
        return migrated
      }
      const initial = createDefaultData()
      await writeAtomicJson(filePath, initial)
      return initial
    }
    // 损坏文件做备份，避免静默丢失用户历史配置
    if (fs.existsSync(filePath)) {
      const backupPath = `${filePath}.corrupted.${Date.now()}.bak`
      try {
        await fs.promises.copyFile(filePath, backupPath)
      } catch {
        // 忽略备份失败
      }
    }
    const fallback = createDefaultData()
    await writeAtomicJson(filePath, fallback)
    return fallback
  }
}

export function saveWorkbenchData(
  updater: (current: WorkbenchData) => WorkbenchData | Promise<WorkbenchData>
): Promise<WorkbenchData> {
  const filePath = getDataFilePath()
  const task = writeQueue.then(async () => {
    const current = await loadWorkbenchData()
    const next = normalizeWorkbenchData(await updater(current))
    await writeAtomicJson(filePath, next)
    return next
  })
  // 确保后续队列不会因单次失败而永久中断
  writeQueue = task.then(
    () => undefined,
    () => undefined
  )
  return task
}

export async function exportDataToFile(win: BrowserWindow | null): Promise<string | null> {
  const current = await loadWorkbenchData()
  const dialogOptions: Electron.SaveDialogOptions = {
    title: tm('dialogs.exportTitle'),
    defaultPath: `dockx-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: tm('dialogs.jsonFilterName'), extensions: ['json'] }]
  }
  const result = win
    ? await dialog.showSaveDialog(win, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions)

  if (result.canceled || !result.filePath) {
    return null
  }
  await fs.promises.writeFile(result.filePath, JSON.stringify(current, null, 2), 'utf-8')
  return result.filePath
}

export async function importDataFromFile(
  win: BrowserWindow | null
): Promise<WorkbenchData | null> {
  const dialogOptions: Electron.OpenDialogOptions = {
    title: tm('dialogs.importTitle'),
    properties: ['openFile'],
    filters: [{ name: tm('dialogs.jsonFilterName'), extensions: ['json'] }]
  }
  const result = win
    ? await dialog.showOpenDialog(win, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  const rawText = await fs.promises.readFile(result.filePaths[0], 'utf-8')
  const parsed: unknown = JSON.parse(rawText)
  if (
    !isObject(parsed) ||
    (!Array.isArray(parsed.apps) && !Array.isArray(parsed.bookmarks) && !Array.isArray(parsed.presets))
  ) {
    throw new Error(tm('mainErrors.invalidBackupJson'))
  }

  const normalized = normalizeWorkbenchData(parsed)
  return saveWorkbenchData(() => normalized)
}
