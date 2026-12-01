import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type {
  AppItem,
  AppSettings,
  BookmarkNode,
  BrowserProfileInfo,
  DockShortcutItem,
  IpcResult,
  LaunchPreset,
  LocalDirectoryEntry,
  LocalDirectoryListing,
  LocalDirectoryPreview,
  PresetLaunchSummary,
  ResolvedFileInfo,
  UpdateState,
  WorkbenchData
} from '@shared/types'

export interface WorkbenchApi {
  loadWorkbench: () => Promise<IpcResult<WorkbenchData>>
  resolvePaths: (filePaths: string[]) => Promise<IpcResult<ResolvedFileInfo[]>>
  pickLocalFiles: () => Promise<IpcResult<ResolvedFileInfo[]>>
  saveApps: (apps: AppItem[]) => Promise<IpcResult<AppItem[]>>
  refreshAppIcons: (appIds?: string[]) => Promise<IpcResult<AppItem[]>>
  listDirectory: (dirPath: string, forceRefresh?: boolean) => Promise<IpcResult<LocalDirectoryListing>>
  getDirectoryPreviews: (
    dirPaths: string[],
    forceRefresh?: boolean
  ) => Promise<IpcResult<Record<string, LocalDirectoryPreview>>>
  launchDirectoryEntry: (
    entry: LocalDirectoryEntry,
    parentAppId?: string
  ) => Promise<IpcResult<AppItem[] | null>>
  openDirectoryExternal: (dirPath: string) => Promise<IpcResult<boolean>>
  launchApp: (item: AppItem) => Promise<IpcResult<AppItem[]>>
  openInFolder: (targetPath: string) => Promise<IpcResult<boolean>>
  detectBookmarks: () => Promise<IpcResult<BrowserProfileInfo[]>>
  syncBookmarks: (explicitPath?: string) => Promise<IpcResult<WorkbenchData>>
  saveBookmarks: (bookmarks: BookmarkNode[]) => Promise<IpcResult<BookmarkNode[]>>
  openUrl: (url: string) => Promise<IpcResult<boolean>>
  savePresets: (presets: LaunchPreset[]) => Promise<IpcResult<LaunchPreset[]>>
  launchPreset: (presetId: string) => Promise<IpcResult<PresetLaunchSummary>>
  saveDockItems: (dockItems: DockShortcutItem[]) => Promise<IpcResult<DockShortcutItem[]>>
  onBrowserNewTab: (listener: (url: string) => void) => () => void
  updateSettings: (partial: Partial<AppSettings>) => Promise<IpcResult<AppSettings>>
  exportData: () => Promise<IpcResult<string | null>>
  importData: () => Promise<IpcResult<WorkbenchData | null>>
  hideWindow: () => Promise<IpcResult<boolean>>
  minimizeWindow: () => Promise<IpcResult<boolean>>
  toggleMaximizeWindow: () => Promise<IpcResult<boolean>>
  quitApp: () => Promise<IpcResult<boolean>>
  getPathForFile: (file: File) => string
  getUpdateState: () => Promise<IpcResult<UpdateState>>
  checkForUpdates: (manual?: boolean) => Promise<IpcResult<UpdateState>>
  downloadUpdate: () => Promise<IpcResult<UpdateState>>
  installUpdate: () => Promise<IpcResult<boolean>>
  onUpdateStatusChanged: (listener: (state: UpdateState) => void) => () => void
  onOpenUpdateSettings: (listener: () => void) => () => void
}

const workbenchApi: WorkbenchApi = {
  loadWorkbench: () => ipcRenderer.invoke(IPC_CHANNELS.WORKBENCH_LOAD),
  resolvePaths: (filePaths) => ipcRenderer.invoke(IPC_CHANNELS.APPS_RESOLVE_PATHS, filePaths),
  pickLocalFiles: () => ipcRenderer.invoke(IPC_CHANNELS.APPS_PICK_FILES),
  saveApps: (apps) => ipcRenderer.invoke(IPC_CHANNELS.APPS_SAVE, apps),
  refreshAppIcons: (appIds) => ipcRenderer.invoke(IPC_CHANNELS.APPS_REFRESH_ICONS, appIds),
  listDirectory: (dirPath, forceRefresh) =>
    ipcRenderer.invoke(IPC_CHANNELS.APPS_LIST_DIRECTORY, dirPath, forceRefresh),
  getDirectoryPreviews: (dirPaths, forceRefresh) =>
    ipcRenderer.invoke(IPC_CHANNELS.APPS_GET_DIRECTORY_PREVIEWS, dirPaths, forceRefresh),
  launchDirectoryEntry: (entry, parentAppId) =>
    ipcRenderer.invoke(IPC_CHANNELS.APPS_LAUNCH_DIRECTORY_ENTRY, entry, parentAppId),
  openDirectoryExternal: (dirPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.APPS_OPEN_DIRECTORY_EXTERNAL, dirPath),
  launchApp: (item) => ipcRenderer.invoke(IPC_CHANNELS.APP_LAUNCH, item),
  openInFolder: (targetPath) => ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_IN_FOLDER, targetPath),
  detectBookmarks: () => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_DETECT),
  syncBookmarks: (explicitPath) => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_SYNC, explicitPath),
  saveBookmarks: (bookmarks) => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_SAVE, bookmarks),
  openUrl: (url) => ipcRenderer.invoke(IPC_CHANNELS.URL_OPEN, url),
  savePresets: (presets) => ipcRenderer.invoke(IPC_CHANNELS.PRESETS_SAVE, presets),
  launchPreset: (presetId) => ipcRenderer.invoke(IPC_CHANNELS.PRESET_LAUNCH, presetId),
  saveDockItems: (dockItems) => ipcRenderer.invoke(IPC_CHANNELS.DOCK_SAVE, dockItems),
  onBrowserNewTab: (listener) => {
    const handler = (_event: IpcRendererEvent, url: string): void => {
      if (typeof url === 'string' && url.trim()) {
        listener(url)
      }
    }
    ipcRenderer.on(IPC_CHANNELS.BROWSER_NEW_TAB, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_NEW_TAB, handler)
    }
  },
  updateSettings: (partial) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
  exportData: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_EXPORT),
  importData: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_IMPORT),
  hideWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE),
  minimizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE),
  quitApp: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_QUIT),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATE),
  checkForUpdates: (manual) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK, Boolean(manual)),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),
  onUpdateStatusChanged: (listener) => {
    const handler = (_event: IpcRendererEvent, nextState: UpdateState): void => {
      if (nextState && typeof nextState === 'object') {
        listener(nextState)
      }
    }
    ipcRenderer.on(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler)
    }
  },
  onOpenUpdateSettings: (listener) => {
    const handler = (): void => {
      listener()
    }
    ipcRenderer.on(IPC_CHANNELS.UPDATE_OPEN_SETTINGS, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_OPEN_SETTINGS, handler)
    }
  }
}

contextBridge.exposeInMainWorld('workbenchApi', workbenchApi)
