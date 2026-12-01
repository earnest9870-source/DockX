import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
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
  ResolvedFileInfo,
  SearchEngineId,
  UpdateState,
  WorkbenchData
} from '@shared/types'
import { findBookmarkById } from '@/utils/browser'

export type WorkbenchTab = 'all' | 'apps' | 'bookmarks' | 'presets'

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'info'
  text: string
}

const DEFAULT_SETTINGS: AppSettings = {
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

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const useWorkbenchStore = defineStore('workbench', () => {
  const loading = ref(true)
  const syncingBookmarks = ref(false)
  const refreshingIcons = ref(false)
  const error = ref<string | null>(null)

  const apps = ref<AppItem[]>([])
  const directoryPreviews = ref<Record<string, LocalDirectoryPreview>>({})
  const bookmarks = ref<BookmarkNode[]>([])
  const presets = ref<LaunchPreset[]>([])
  const dockItems = ref<DockShortcutItem[]>([])
  const dockInitialized = ref(false)
  const settings = ref<AppSettings>({ ...DEFAULT_SETTINGS })
  const profiles = ref<BrowserProfileInfo[]>([])
  const lastBookmarkSyncAt = ref<number | undefined>(undefined)

  const activeTab = ref<WorkbenchTab>('all')
  const searchQuery = ref('')
  const selectedCategory = ref<string>('全部')
  const toasts = ref<ToastMessage[]>([])
  const updateState = ref<UpdateState>({
    status: 'idle',
    currentVersion: '1.0.0',
    canAutoInstall: false,
    isPortable: false,
    isPackaged: false,
    githubReleaseUrl: 'https://github.com/earnest9870-source/DockX/releases/latest',
    giteeReleaseUrl: 'https://gitee.com/qym-studio/DockX/releases'
  })
  const hasPendingUpdate = computed(
    () => updateState.value.status === 'available' || updateState.value.status === 'downloaded'
  )
  let lastNotifiedAvailableVersion = ''
  let lastNotifiedDownloadedVersion = ''

  const categories = computed(() => {
    const set = new Set<string>()
    for (const item of apps.value) {
      const cat = item.category.trim() || '常用工具'
      set.add(cat)
    }
    return ['全部', ...Array.from(set)]
  })

  function pushToast(type: ToastMessage['type'], text: string, duration = 3200): void {
    const id = createId('toast')
    toasts.value.push({ id, type, text })
    setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id)
    }, duration)
  }

  function applyWorkbenchData(data: WorkbenchData): void {
    apps.value = [...data.apps].sort((a, b) => a.order - b.order)
    bookmarks.value = data.bookmarks
    presets.value = data.presets
    if (Array.isArray(data.dockItems)) {
      dockItems.value = data.dockItems
      dockInitialized.value = true
    } else {
      dockItems.value = []
      dockInitialized.value = false
    }
    settings.value = { ...DEFAULT_SETTINGS, ...data.settings }
    lastBookmarkSyncAt.value = data.lastBookmarkSyncAt
  }

  async function persistDockItems(next: DockShortcutItem[]): Promise<boolean> {
    const res = await window.workbenchApi.saveDockItems(toPlain(next))
    if (!res.ok) {
      pushToast('error', `保存底部 Dock 失败：${res.error}`)
      return false
    }
    dockItems.value = res.data
    dockInitialized.value = true
    return true
  }

  async function ensureDefaultDockItems(): Promise<void> {
    if (dockInitialized.value) {
      return
    }
    const orderedApps = [
      ...apps.value.filter((item) => item.isDirectory),
      ...apps.value.filter((item) => !item.isDirectory)
    ].slice(0, 5)
    const topBookmarks = bookmarks.value.slice(0, 3)

    const defaults: DockShortcutItem[] = [
      ...orderedApps.map((item) => ({
        id: createId('dock'),
        kind: 'app' as const,
        refId: item.id
      })),
      ...topBookmarks.map((item) => ({
        id: createId('dock'),
        kind: 'bookmark' as const,
        refId: item.id
      }))
    ]
    await persistDockItems(defaults)
  }

  async function detectProfiles(): Promise<BrowserProfileInfo[]> {
    const res = await window.workbenchApi.detectBookmarks()
    if (res.ok) {
      profiles.value = res.data
      return res.data
    }
    return []
  }

  async function initialize(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await window.workbenchApi.loadWorkbench()
      if (!res.ok) {
        throw new Error(res.error)
      }
      applyWorkbenchData(res.data)
      void loadUpdateState()
      void loadDirectoryPreviews()
      const detected = await detectProfiles()

      // 首次使用时若暂无书签且探测到了 Chrome/Edge 书签文件，自动静默同步一次
      if (
        res.data.bookmarks.length === 0 &&
        !res.data.lastBookmarkSyncAt &&
        detected.length > 0
      ) {
        await syncBookmarks(detected[0].bookmarksPath, true)
      }

      if (!dockInitialized.value) {
        await ensureDefaultDockItems()
      }

      // 自动检查并静默修复缺失图标或旧版 32x32 默认白框图标
      const staleIds = res.data.apps
        .filter((item) => !item.iconDataUrl || item.iconDataUrl.length < 600)
        .map((item) => item.id)
      if (staleIds.length > 0) {
        void refreshAppIcons(staleIds, true)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      error.value = msg
      pushToast('error', `初始化失败：${msg}`)
    } finally {
      loading.value = false
    }
  }

  async function persistApps(nextApps: AppItem[]): Promise<boolean> {
    const normalized = nextApps.map((item, idx) => ({ ...item, order: idx }))
    const res = await window.workbenchApi.saveApps(toPlain(normalized))
    if (!res.ok) {
      pushToast('error', `保存软件列表失败：${res.error}`)
      return false
    }
    apps.value = res.data
    return true
  }

  async function addAppsFromResolved(
    resolvedList: ResolvedFileInfo[],
    category = '常用工具'
  ): Promise<number> {
    if (resolvedList.length === 0) {
      return 0
    }
    const existingTargets = new Set(apps.value.map((a) => a.targetPath.toLowerCase()))
    const additions: AppItem[] = []
    let skipped = 0
    const now = Date.now()

    for (const info of resolvedList) {
      if (existingTargets.has(info.targetPath.toLowerCase())) {
        skipped += 1
        continue
      }
      existingTargets.add(info.targetPath.toLowerCase())
      additions.push({
        id: createId('app'),
        name: info.name,
        targetPath: info.targetPath,
        isDirectory: info.isDirectory,
        args: info.args,
        workingDir: info.workingDir,
        iconDataUrl: info.iconDataUrl,
        category,
        order: apps.value.length + additions.length,
        launchCount: 0,
        createdAt: now
      })
    }

    if (additions.length === 0) {
      pushToast('info', '所选软件已存在于工作台中')
      return 0
    }

    const ok = await persistApps([...apps.value, ...additions])
    if (ok) {
      if (additions.some((item) => item.isDirectory)) {
        void loadDirectoryPreviews()
      }
      const tip =
        skipped > 0
          ? `已添加 ${additions.length} 个工具（跳过 ${skipped} 个重复项）`
          : `已添加 ${additions.length} 个本地工具`
      pushToast('success', tip)
    }
    return ok ? additions.length : 0
  }

  async function addAppsByFilePaths(filePaths: string[], category = '常用工具'): Promise<void> {
    const res = await window.workbenchApi.resolvePaths(filePaths)
    if (!res.ok) {
      pushToast('error', `解析拖入文件失败：${res.error}`)
      return
    }
    if (res.data.length === 0) {
      pushToast('error', '未识别到有效的可执行程序或快捷方式')
      return
    }
    await addAppsFromResolved(res.data, category)
  }

  async function pickAndAddApps(category = '常用工具'): Promise<void> {
    const res = await window.workbenchApi.pickLocalFiles()
    if (!res.ok) {
      pushToast('error', `选择文件失败：${res.error}`)
      return
    }
    if (res.data.length > 0) {
      await addAppsFromResolved(res.data, category)
    }
  }

  async function upsertApp(payload: {
    id?: string
    name: string
    targetPath: string
    args?: string
    workingDir?: string
    iconDataUrl?: string
    category: string
  }): Promise<boolean> {
    const trimmedName = payload.name.trim()
    const trimmedTarget = payload.targetPath.trim()
    if (!trimmedName || !trimmedTarget) {
      pushToast('error', '软件名称和目标路径不能为空')
      return false
    }

    const existingApp = payload.id ? apps.value.find((item) => item.id === payload.id) : undefined
    const targetChanged =
      !existingApp || existingApp.targetPath.trim().toLowerCase() !== trimmedTarget.toLowerCase()

    let resolvedIcon = payload.iconDataUrl
    let isDirectory = existingApp?.isDirectory
    if (!resolvedIcon || targetChanged) {
      const resolved = await window.workbenchApi.resolvePaths([trimmedTarget])
      const first = resolved.ok ? resolved.data[0] : undefined
      if (first) {
        if (!resolvedIcon && first.iconDataUrl) {
          resolvedIcon = first.iconDataUrl
        }
        isDirectory = first.isDirectory
      } else if (targetChanged) {
        isDirectory = undefined
      }
    }

    if (payload.id) {
      const next = apps.value.map((item) =>
        item.id === payload.id
          ? {
              ...item,
              name: trimmedName,
              targetPath: trimmedTarget,
              isDirectory,
              args: payload.args?.trim() || undefined,
              workingDir: payload.workingDir?.trim() || undefined,
              iconDataUrl: resolvedIcon ?? item.iconDataUrl,
              category: payload.category.trim() || '常用工具'
            }
          : item
      )
      const ok = await persistApps(next)
      if (ok) {
        if (isDirectory) {
          void loadDirectoryPreviews()
        }
        pushToast('success', `已更新「${trimmedName}」`)
      }
      return ok
    }

    const created: AppItem = {
      id: createId('app'),
      name: trimmedName,
      targetPath: trimmedTarget,
      isDirectory,
      args: payload.args?.trim() || undefined,
      workingDir: payload.workingDir?.trim() || undefined,
      iconDataUrl: resolvedIcon,
      category: payload.category.trim() || '常用工具',
      order: apps.value.length,
      launchCount: 0,
      createdAt: Date.now()
    }
    const ok = await persistApps([...apps.value, created])
    if (ok) {
      if (isDirectory) {
        void loadDirectoryPreviews()
      }
      pushToast('success', `已添加「${trimmedName}」`)
    }
    return ok
  }

  async function deleteApp(appId: string): Promise<void> {
    const target = apps.value.find((a) => a.id === appId)
    const next = apps.value.filter((a) => a.id !== appId)
    const ok = await persistApps(next)
    if (ok) {
      const cleanedDock = dockItems.value.filter(
        (item) => !(item.kind === 'app' && item.refId === appId)
      )
      if (cleanedDock.length !== dockItems.value.length) {
        await persistDockItems(cleanedDock)
      }
      if (target) {
        pushToast('info', `已移除「${target.name}」`)
      }
    }
  }

  async function reorderApps(draggedId: string, targetId: string): Promise<void> {
    if (draggedId === targetId) {
      return
    }
    const list = [...apps.value]
    const fromIdx = list.findIndex((item) => item.id === draggedId)
    const toIdx = list.findIndex((item) => item.id === targetId)
    if (fromIdx === -1 || toIdx === -1) {
      return
    }
    const [moved] = list.splice(fromIdx, 1)
    list.splice(toIdx, 0, moved)
    await persistApps(list)
  }

  async function launchAppItem(item: AppItem): Promise<void> {
    try {
      const res = await window.workbenchApi.launchApp(toPlain(item))
      if (!res.ok) {
        pushToast('error', res.error)
        return
      }
      apps.value = [...res.data].sort((a, b) => a.order - b.order)
      pushToast('info', `正在启动「${item.name}」`, 2000)
      if (settings.value.hideAfterLaunch) {
        await window.workbenchApi.hideWindow()
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  async function openAppFolder(item: AppItem): Promise<void> {
    const res = await window.workbenchApi.openInFolder(item.targetPath)
    if (!res.ok) {
      pushToast('error', res.error)
    }
  }

  async function refreshAppIcons(appIds?: string[], silent = false): Promise<void> {
    if (refreshingIcons.value) {
      return
    }
    refreshingIcons.value = true
    try {
      const res = await window.workbenchApi.refreshAppIcons(appIds ? [...appIds] : undefined)
      if (!res.ok) {
        if (!silent) {
          pushToast('error', `刷新图标失败：${res.error}`)
        }
        return
      }
      apps.value = [...res.data].sort((a, b) => a.order - b.order)
      void loadDirectoryPreviews(true)
      if (!silent) {
        pushToast('success', '已重新提取软件高清图标')
      }
    } finally {
      refreshingIcons.value = false
    }
  }

  const warmedDirectories = new Set<string>()

  async function loadDirectoryPreviews(forceRefresh = false): Promise<void> {
    const dirPaths = apps.value.filter((item) => item.isDirectory).map((item) => item.targetPath)
    if (dirPaths.length === 0) {
      return
    }
    try {
      const res = await window.workbenchApi.getDirectoryPreviews(dirPaths, forceRefresh)
      if (res.ok) {
        directoryPreviews.value = {
          ...directoryPreviews.value,
          ...res.data
        }
        if (!forceRefresh && dirPaths.length <= 3) {
          const toWarm = dirPaths.filter((dirPath) => !warmedDirectories.has(dirPath.toLowerCase()))
          if (toWarm.length > 0) {
            for (const dirPath of toWarm) {
              warmedDirectories.add(dirPath.toLowerCase())
            }
            setTimeout(() => {
              void (async () => {
                for (const dirPath of toWarm) {
                  try {
                    await window.workbenchApi.listDirectory(dirPath, false)
                  } catch {
                    // 空闲预热失败不影响正常打开
                  }
                }
              })()
            }, 1200)
          }
        }
      }
    } catch {
      // 预览刷新失败不打断主界面交互
    }
  }

  async function listLocalDirectory(
    dirPath: string,
    forceRefresh = false
  ): Promise<IpcResult<LocalDirectoryListing>> {
    const res = await window.workbenchApi.listDirectory(dirPath, forceRefresh)
    if (res.ok) {
      directoryPreviews.value = {
        ...directoryPreviews.value,
        [dirPath]: {
          dirPath,
          itemCount: res.data.entries.length,
          previewItems: res.data.entries.slice(0, 9).map((entry) => ({
            name: entry.name,
            isDirectory: entry.isDirectory,
            iconDataUrl: entry.iconDataUrl
          }))
        }
      }
    }
    return res
  }

  async function launchDirectoryEntry(
    entry: LocalDirectoryEntry,
    parentAppId?: string
  ): Promise<void> {
    try {
      const res = await window.workbenchApi.launchDirectoryEntry(toPlain(entry), parentAppId)
      if (!res.ok) {
        pushToast('error', res.error)
        return
      }
      if (res.data) {
        apps.value = [...res.data].sort((a, b) => a.order - b.order)
      }
      pushToast('info', `正在启动「${entry.name}」`, 2000)
      if (settings.value.hideAfterLaunch) {
        await window.workbenchApi.hideWindow()
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  async function openDirectoryExternal(dirPath: string): Promise<void> {
    const res = await window.workbenchApi.openDirectoryExternal(dirPath)
    if (!res.ok) {
      pushToast('error', res.error)
    }
  }

  async function openPathInFolder(targetPath: string): Promise<void> {
    const res = await window.workbenchApi.openInFolder(targetPath)
    if (!res.ok) {
      pushToast('error', res.error)
    }
  }

  async function pinDirectoryEntryToWorkbench(
    entry: LocalDirectoryEntry,
    category = '常用工具'
  ): Promise<void> {
    const resolved: ResolvedFileInfo = {
      name: entry.name,
      targetPath: entry.targetPath,
      originalPath: entry.originalPath,
      isDirectory: entry.isDirectory,
      args: entry.args,
      workingDir: entry.workingDir,
      iconDataUrl: entry.iconDataUrl
    }
    await addAppsFromResolved([resolved], category)
  }

  async function syncBookmarks(explicitPath?: string, silent = false): Promise<boolean> {
    syncingBookmarks.value = true
    try {
      const res = await window.workbenchApi.syncBookmarks(explicitPath)
      if (!res.ok) {
        if (!silent) {
          pushToast('error', res.error)
        }
        return false
      }
      applyWorkbenchData(res.data)
      if (!silent) {
        pushToast('success', '已同步浏览器书签')
      }
      return true
    } finally {
      syncingBookmarks.value = false
    }
  }

  async function persistBookmarks(nextBookmarks: BookmarkNode[]): Promise<boolean> {
    const res = await window.workbenchApi.saveBookmarks(toPlain(nextBookmarks))
    if (!res.ok) {
      pushToast('error', `保存书签失败：${res.error}`)
      return false
    }
    bookmarks.value = res.data
    return true
  }

  function insertNodeIntoFolder(
    tree: BookmarkNode[],
    folderId: string | null,
    newNode: BookmarkNode
  ): BookmarkNode[] {
    if (!folderId) {
      return [newNode, ...tree]
    }
    return tree.map((node) => {
      if (node.id === folderId && node.type === 'folder') {
        return {
          ...node,
          children: [newNode, ...(node.children || [])]
        }
      }
      if (node.type === 'folder' && node.children) {
        return {
          ...node,
          children: insertNodeIntoFolder(node.children, folderId, newNode)
        }
      }
      return node
    })
  }

  function updateNodeInTree(
    tree: BookmarkNode[],
    nodeId: string,
    updater: (node: BookmarkNode) => BookmarkNode
  ): BookmarkNode[] {
    return tree.map((node) => {
      if (node.id === nodeId) {
        return updater(node)
      }
      if (node.type === 'folder' && node.children) {
        return {
          ...node,
          children: updateNodeInTree(node.children, nodeId, updater)
        }
      }
      return node
    })
  }

  function removeNodeFromTree(tree: BookmarkNode[], nodeId: string): BookmarkNode[] {
    return tree
      .filter((node) => node.id !== nodeId)
      .map((node) => {
        if (node.type === 'folder' && node.children) {
          return {
            ...node,
            children: removeNodeFromTree(node.children, nodeId)
          }
        }
        return node
      })
  }

  async function upsertBookmark(payload: {
    id?: string
    parentFolderId?: string | null
    title: string
    type: 'folder' | 'url'
    url?: string
  }): Promise<boolean> {
    const title = payload.title.trim()
    if (!title) {
      pushToast('error', '标题不能为空')
      return false
    }

    let normalizedUrl: string | undefined
    let faviconUrl: string | undefined
    if (payload.type === 'url') {
      const rawUrl = (payload.url || '').trim()
      if (!rawUrl) {
        pushToast('error', '网址不能为空')
        return false
      }
      const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
      try {
        const parsed = new URL(withScheme)
        normalizedUrl = parsed.toString()
        faviconUrl = `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(parsed.hostname)}`
      } catch {
        pushToast('error', '请输入合法的 http/https 网址')
        return false
      }
    }

    if (payload.id) {
      const next = updateNodeInTree(bookmarks.value, payload.id, (existing) => ({
        ...existing,
        title,
        url: payload.type === 'url' ? normalizedUrl : undefined,
        faviconUrl: payload.type === 'url' ? faviconUrl : undefined
      }))
      const ok = await persistBookmarks(next)
      if (ok) {
        pushToast('success', `已更新「${title}」`)
      }
      return ok
    }

    const created: BookmarkNode = {
      id: createId('bm'),
      title,
      type: payload.type,
      url: normalizedUrl,
      faviconUrl,
      source: 'manual',
      children: payload.type === 'folder' ? [] : undefined,
      dateAdded: Date.now()
    }
    const next = insertNodeIntoFolder(bookmarks.value, payload.parentFolderId ?? null, created)
    const ok = await persistBookmarks(next)
    if (ok) {
      pushToast('success', `已添加「${title}」`)
    }
    return ok
  }

  async function deleteBookmark(nodeId: string): Promise<void> {
    const next = removeNodeFromTree(bookmarks.value, nodeId)
    const ok = await persistBookmarks(next)
    if (ok) {
      const cleanedDock = dockItems.value.filter(
        (item) => item.kind !== 'bookmark' || findBookmarkById(next, item.refId) !== null
      )
      if (cleanedDock.length !== dockItems.value.length) {
        await persistDockItems(cleanedDock)
      }
      pushToast('info', '已删除书签')
    }
  }

  async function openBookmarkUrl(url: string): Promise<void> {
    try {
      const res = await window.workbenchApi.openUrl(url)
      if (!res.ok) {
        pushToast('error', res.error)
        return
      }
      if (settings.value.hideAfterBookmarkOpen) {
        await window.workbenchApi.hideWindow()
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  async function persistPresets(nextPresets: LaunchPreset[]): Promise<boolean> {
    const res = await window.workbenchApi.savePresets(toPlain(nextPresets))
    if (!res.ok) {
      pushToast('error', `保存场景组失败：${res.error}`)
      return false
    }
    presets.value = res.data
    return true
  }

  async function upsertPreset(payload: {
    id?: string
    name: string
    color: string
    appIds: string[]
    urls: string[]
  }): Promise<boolean> {
    const name = payload.name.trim()
    if (!name) {
      pushToast('error', '场景组名称不能为空')
      return false
    }
    if (payload.appIds.length === 0 && payload.urls.length === 0) {
      pushToast('error', '请至少选择 1 个软件或 1 个网址')
      return false
    }

    if (payload.id) {
      const next = presets.value.map((item) =>
        item.id === payload.id
          ? { ...item, name, color: payload.color, appIds: payload.appIds, urls: payload.urls }
          : item
      )
      const ok = await persistPresets(next)
      if (ok) {
        pushToast('success', `已更新场景组「${name}」`)
      }
      return ok
    }

    const created: LaunchPreset = {
      id: createId('preset'),
      name,
      color: payload.color,
      appIds: payload.appIds,
      urls: payload.urls,
      createdAt: Date.now()
    }
    const ok = await persistPresets([...presets.value, created])
    if (ok) {
      pushToast('success', `已创建场景组「${name}」`)
    }
    return ok
  }

  async function deletePreset(presetId: string): Promise<void> {
    const next = presets.value.filter((item) => item.id !== presetId)
    const ok = await persistPresets(next)
    if (ok) {
      pushToast('info', '已删除场景组')
    }
  }

  async function launchPresetById(preset: LaunchPreset): Promise<void> {
    try {
      const res = await window.workbenchApi.launchPreset(preset.id)
      if (!res.ok) {
        pushToast('error', res.error)
        return
      }
      const summary = res.data
      if (summary.failedItems.length > 0) {
        pushToast(
          'error',
          `「${preset.name}」部分启动失败 (${summary.succeeded}/${summary.total})：${summary.failedItems[0]}`
        )
      } else {
        pushToast('success', `已一键启动「${preset.name}」(${summary.succeeded} 项)`)
        if (settings.value.hideAfterLaunch) {
          await window.workbenchApi.hideWindow()
        }
      }
      const reloaded = await window.workbenchApi.loadWorkbench()
      if (reloaded.ok) {
        apps.value = [...reloaded.data.apps].sort((a, b) => a.order - b.order)
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  async function updateSettings(partial: Partial<AppSettings>): Promise<boolean> {
    const res = await window.workbenchApi.updateSettings(toPlain(partial))
    if (!res.ok) {
      pushToast('error', res.error)
      return false
    }
    settings.value = res.data
    pushToast('success', '设置已保存')
    return true
  }

  async function setDefaultSearchEngine(engine: SearchEngineId): Promise<void> {
    if (settings.value.defaultSearchEngine === engine) {
      return
    }
    settings.value = { ...settings.value, defaultSearchEngine: engine }
    const res = await window.workbenchApi.updateSettings({ defaultSearchEngine: engine })
    if (res.ok) {
      settings.value = res.data
    }
  }

  function isPinnedToDock(kind: 'app' | 'bookmark', refId: string): boolean {
    return dockItems.value.some((item) => item.kind === kind && item.refId === refId)
  }

  async function pinToDock(
    kind: 'app' | 'bookmark',
    refId: string,
    silent = false
  ): Promise<boolean> {
    if (isPinnedToDock(kind, refId)) {
      if (!silent) {
        pushToast('info', '该快捷图标已固定在底部 Dock 中')
      }
      return true
    }
    const next: DockShortcutItem[] = [
      ...dockItems.value,
      { id: createId('dock'), kind, refId }
    ]
    const ok = await persistDockItems(next)
    if (ok && !silent) {
      pushToast('success', '已固定到底部 Dock')
    }
    return ok
  }

  async function unpinFromDock(kind: 'app' | 'bookmark', refId: string): Promise<void> {
    const next = dockItems.value.filter(
      (item) => !(item.kind === kind && item.refId === refId)
    )
    if (next.length === dockItems.value.length) {
      return
    }
    const ok = await persistDockItems(next)
    if (ok) {
      pushToast('info', '已从底部 Dock 移除')
    }
  }

  async function reorderDockItems(draggedId: string, targetId: string): Promise<void> {
    if (draggedId === targetId) {
      return
    }
    const list = [...dockItems.value]
    const fromIdx = list.findIndex((item) => item.id === draggedId)
    const toIdx = list.findIndex((item) => item.id === targetId)
    if (fromIdx === -1 || toIdx === -1) {
      return
    }
    const [moved] = list.splice(fromIdx, 1)
    list.splice(toIdx, 0, moved)
    await persistDockItems(list)
  }

  async function addAppsAndPinToDock(
    filePaths: string[],
    category = '常用工具'
  ): Promise<void> {
    const res = await window.workbenchApi.resolvePaths(filePaths)
    if (!res.ok) {
      pushToast('error', `解析拖入文件失败：${res.error}`)
      return
    }
    if (res.data.length === 0) {
      pushToast('error', '未识别到有效的可执行程序或快捷方式')
      return
    }
    const existingTargets = new Map(
      apps.value.map((a) => [a.targetPath.toLowerCase(), a.id])
    )
    const targetAppIds: string[] = []
    const toResolve: ResolvedFileInfo[] = []

    for (const info of res.data) {
      const existingId = existingTargets.get(info.targetPath.toLowerCase())
      if (existingId) {
        targetAppIds.push(existingId)
      } else {
        toResolve.push(info)
      }
    }

    if (toResolve.length > 0) {
      await addAppsFromResolved(toResolve, category)
      for (const info of toResolve) {
        const created = apps.value.find(
          (a) => a.targetPath.toLowerCase() === info.targetPath.toLowerCase()
        )
        if (created) {
          targetAppIds.push(created.id)
        }
      }
    }

    let pinnedCount = 0
    const nextDock = [...dockItems.value]
    for (const appId of targetAppIds) {
      if (!nextDock.some((item) => item.kind === 'app' && item.refId === appId)) {
        nextDock.push({ id: createId('dock'), kind: 'app', refId: appId })
        pinnedCount += 1
      }
    }
    if (pinnedCount > 0) {
      const ok = await persistDockItems(nextDock)
      if (ok) {
        pushToast('success', `已固定 ${pinnedCount} 个图标到底部 Dock`)
      }
    } else if (targetAppIds.length > 0) {
      pushToast('info', '所选项目已固定在底部 Dock 中')
    }
  }

  async function exportBackup(): Promise<void> {
    const res = await window.workbenchApi.exportData()
    if (!res.ok) {
      pushToast('error', `导出失败：${res.error}`)
      return
    }
    if (res.data) {
      pushToast('success', '配置已导出')
    }
  }

  async function importBackup(): Promise<void> {
    const res = await window.workbenchApi.importData()
    if (!res.ok) {
      pushToast('error', `导入失败：${res.error}`)
      return
    }
    if (res.data) {
      applyWorkbenchData(res.data)
      void loadDirectoryPreviews()
      pushToast('success', '配置已恢复')
    }
  }

  function applyUpdateState(next: UpdateState): void {
    const prevStatus = updateState.value.status
    updateState.value = next

    if (
      prevStatus !== 'available' &&
      next.status === 'available' &&
      next.latestVersion &&
      lastNotifiedAvailableVersion !== next.latestVersion
    ) {
      lastNotifiedAvailableVersion = next.latestVersion
      pushToast('info', `发现 DockX 新版本 v${next.latestVersion}，可在设置中查看并更新`, 4500)
    }

    if (
      prevStatus !== 'downloaded' &&
      next.status === 'downloaded' &&
      next.latestVersion &&
      lastNotifiedDownloadedVersion !== next.latestVersion
    ) {
      lastNotifiedDownloadedVersion = next.latestVersion
      pushToast('success', `DockX v${next.latestVersion} 已下载完成，随时可在设置中重启安装`, 5000)
    }
  }

  async function loadUpdateState(): Promise<void> {
    const res = await window.workbenchApi.getUpdateState()
    if (res.ok) {
      applyUpdateState(res.data)
    }
  }

  async function checkForUpdates(manual = true): Promise<void> {
    if (manual) {
      lastNotifiedAvailableVersion = ''
    }
    const res = await window.workbenchApi.checkForUpdates(manual)
    if (!res.ok) {
      if (manual) {
        pushToast('error', `检查更新失败：${res.error}`)
      }
      return
    }
    applyUpdateState(res.data)
    if (!manual) {
      return
    }
    if (res.data.status === 'not-available') {
      pushToast('success', `当前已是最新版本 (v${res.data.currentVersion})`)
    } else if (res.data.status === 'error' && res.data.errorMessage) {
      pushToast('error', res.data.errorMessage)
    }
  }

  async function downloadAppUpdate(): Promise<void> {
    const res = await window.workbenchApi.downloadUpdate()
    if (!res.ok) {
      pushToast('error', res.error)
      return
    }
    applyUpdateState(res.data)
  }

  async function installAppUpdate(): Promise<void> {
    const res = await window.workbenchApi.installUpdate()
    if (!res.ok) {
      pushToast('error', res.error)
    }
  }

  return {
    loading,
    syncingBookmarks,
    refreshingIcons,
    error,
    apps,
    directoryPreviews,
    bookmarks,
    presets,
    dockItems,
    settings,
    profiles,
    lastBookmarkSyncAt,
    activeTab,
    searchQuery,
    selectedCategory,
    categories,
    toasts,
    updateState,
    hasPendingUpdate,
    pushToast,
    initialize,
    detectProfiles,
    addAppsByFilePaths,
    pickAndAddApps,
    upsertApp,
    deleteApp,
    reorderApps,
    launchAppItem,
    openAppFolder,
    refreshAppIcons,
    loadDirectoryPreviews,
    listLocalDirectory,
    launchDirectoryEntry,
    openDirectoryExternal,
    openPathInFolder,
    pinDirectoryEntryToWorkbench,
    syncBookmarks,
    upsertBookmark,
    deleteBookmark,
    openBookmarkUrl,
    upsertPreset,
    deletePreset,
    launchPresetById,
    updateSettings,
    setDefaultSearchEngine,
    isPinnedToDock,
    pinToDock,
    unpinFromDock,
    reorderDockItems,
    addAppsAndPinToDock,
    exportBackup,
    importBackup,
    applyUpdateState,
    checkForUpdates,
    downloadAppUpdate,
    installAppUpdate
  }
})
