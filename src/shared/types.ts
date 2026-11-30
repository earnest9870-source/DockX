export type ThemeMode = 'dark-glass' | 'light-glass' | 'aurora'

export type IconSizeMode = 'compact' | 'normal' | 'large'

export interface AppItem {
  id: string
  name: string
  targetPath: string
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
  globalShortcut: string
  autoStart: boolean
  hideAfterLaunch: boolean
  hideAfterBookmarkOpen: boolean
  hideOnBlur: boolean
  theme: ThemeMode
  iconSize: IconSizeMode
  windowOpacity: number
  bookmarksPath: string
}

export interface WorkbenchData {
  version: number
  apps: AppItem[]
  bookmarks: BookmarkNode[]
  presets: LaunchPreset[]
  settings: AppSettings
  lastBookmarkSyncAt?: number
}

export interface ResolvedFileInfo {
  name: string
  targetPath: string
  originalPath: string
  args?: string
  workingDir?: string
  iconDataUrl?: string
}

export interface PresetLaunchSummary {
  total: number
  succeeded: number
  failedItems: string[]
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }
