export type ThemeMode = 'dark-glass' | 'light-glass' | 'aurora'

export type IconSizeMode = 'compact' | 'normal' | 'large'

export type SearchEngineId = 'baidu' | 'google'

export type AppLanguage = 'zh-CN' | 'en-US' | 'system'

export type ResolvedLanguage = 'zh-CN' | 'en-US'

export type UpdateErrorCode = 'check_failed' | 'download_failed'

export interface DockShortcutItem {
  id: string
  kind: 'app' | 'bookmark'
  refId: string
}

export interface AppItem {
  id: string
  name: string
  targetPath: string
  isDirectory?: boolean
  args?: string
  workingDir?: string
  iconDataUrl?: string
  category: string
  order: number
  launchCount: number
  lastUsedAt?: number
  createdAt: number
}

export type BookmarkSource = 'chrome' | 'edge' | 'manual'

export interface BookmarkNode {
  id: string
  title: string
  type: 'folder' | 'url'
  url?: string
  faviconUrl?: string
  source: BookmarkSource
  children?: BookmarkNode[]
  dateAdded?: number
}

export interface BrowserProfileInfo {
  browser: 'chrome' | 'edge'
  profileName: string
  bookmarksPath: string
}

export interface LaunchPreset {
  id: string
  name: string
  color: string
  appIds: string[]
  urls: string[]
  createdAt: number
}

export interface AppSettings {
  language: AppLanguage
  globalShortcut: string
  autoStart: boolean
  hideAfterLaunch: boolean
  hideAfterBookmarkOpen: boolean
  hideOnBlur: boolean
  theme: ThemeMode
  iconSize: IconSizeMode
  windowOpacity: number
  bookmarksPath: string
  openLinksInBuiltInBrowser: boolean
  defaultSearchEngine: SearchEngineId
}

export interface WorkbenchData {
  version: number
  apps: AppItem[]
  bookmarks: BookmarkNode[]
  presets: LaunchPreset[]
  dockItems?: DockShortcutItem[]
  settings: AppSettings
  lastBookmarkSyncAt?: number
}

export interface ResolvedFileInfo {
  name: string
  targetPath: string
  originalPath: string
  isDirectory?: boolean
  args?: string
  workingDir?: string
  iconDataUrl?: string
}

export interface LocalDirectoryEntry {
  name: string
  targetPath: string
  originalPath: string
  isDirectory: boolean
  args?: string
  workingDir?: string
  iconDataUrl?: string
}

export interface LocalDirectoryListing {
  dirPath: string
  entries: LocalDirectoryEntry[]
}

export interface LocalDirectoryPreviewItem {
  name: string
  isDirectory: boolean
  iconDataUrl?: string
}

export interface LocalDirectoryPreview {
  dirPath: string
  itemCount: number
  previewItems: LocalDirectoryPreviewItem[]
}

export interface PresetLaunchSummary {
  total: number
  succeeded: number
  failedItems: string[]
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export type UpdateSource =
  | 'aliyun-updater'
  | 'aliyun-fallback'
  | 'github-updater'
  | 'github-api'
  | 'gitee-fallback'

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  latestVersion?: string
  releaseNotes?: string
  releaseDate?: string
  downloadPercent?: number
  transferredBytes?: number
  totalBytes?: number
  bytesPerSecond?: number
  source?: UpdateSource
  canAutoInstall: boolean
  isPortable: boolean
  isPackaged: boolean
  githubReleaseUrl: string
  giteeReleaseUrl: string
  errorCode?: UpdateErrorCode
  errorMessage?: string
  lastCheckedAt?: number
}
