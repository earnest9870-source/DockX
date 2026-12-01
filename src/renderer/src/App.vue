<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Bookmark,
  FolderPlus,
  Layers,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Upload
} from 'lucide-vue-next'
import type { AppItem, BookmarkNode, LaunchPreset, LocalDirectoryEntry } from '@shared/types'
import { useWorkbenchStore, type WorkbenchTab } from '@/stores/workbench'
import { flattenBookmarkUrls, fuzzyMatchText } from '@/utils/favicon'
import AppCard from '@/components/AppCard.vue'
import AppEditModal from '@/components/AppEditModal.vue'
import BookmarkCard from '@/components/BookmarkCard.vue'
import BookmarkEditModal from '@/components/BookmarkEditModal.vue'
import ContextMenu, { type ContextMenuItem } from '@/components/ContextMenu.vue'
import FolderModal from '@/components/FolderModal.vue'
import LaunchpadHeader from '@/components/LaunchpadHeader.vue'
import LocalFolderModal from '@/components/LocalFolderModal.vue'
import PresetModal from '@/components/PresetModal.vue'
import SettingsModal from '@/components/SettingsModal.vue'
import ToastContainer from '@/components/ToastContainer.vue'

const store = useWorkbenchStore()

const headerRef = ref<InstanceType<typeof LaunchpadHeader> | null>(null)
const dragAppId = ref<string | null>(null)
const isFileDragging = ref(false)
let dragCounter = 0

// 弹窗状态
const activeFolder = ref<BookmarkNode | null>(null)
const activeLocalFolder = ref<AppItem | null>(null)
const appModalOpen = ref(false)
const editingApp = ref<AppItem | null>(null)
const bookmarkModalOpen = ref(false)
const editingBookmark = ref<BookmarkNode | null>(null)
const bookmarkDefaultType = ref<'folder' | 'url'>('url')
const bookmarkParentFolderId = ref<string | null>(null)
const presetModalOpen = ref(false)
const editingPreset = ref<LaunchPreset | null>(null)
const settingsOpen = ref(false)
const isMaximized = ref(false)
const previewOpacity = ref<number | null>(null)

// 右键菜单
const contextMenu = ref<{
  visible: boolean
  x: number
  y: number
  items: ContextMenuItem[]
}>({
  visible: false,
  x: 0,
  y: 0,
  items: []
})

// 搜索键盘导航高亮索引
const searchHighlightIndex = ref(0)

const isLightTheme = computed(() => store.settings.theme === 'light-glass')
const themeClass = computed(() => `theme-${store.settings.theme}`)
const rootStyle = computed(() => {
  const rawOpacity = previewOpacity.value ?? store.settings.windowOpacity ?? 100
  const clamped = Math.min(100, Math.max(40, rawOpacity))
  return {
    '--workbench-bg-alpha': String(clamped / 100)
  }
})

const isSearching = computed(() => store.searchQuery.trim().length > 0)

const filteredApps = computed(() => {
  return store.apps.filter((item) => {
    if (
      !isSearching.value &&
      store.selectedCategory !== '全部' &&
      (item.category || '常用工具') !== store.selectedCategory
    ) {
      return false
    }
    return fuzzyMatchText(store.searchQuery, item.name, item.category, item.targetPath)
  })
})

const flatBookmarkMatches = computed(() => {
  if (!isSearching.value) {
    return []
  }
  return flattenBookmarkUrls(store.bookmarks).filter((entry) =>
    fuzzyMatchText(store.searchQuery, entry.node.title, entry.node.url, entry.pathLabel)
  )
})

const searchResultItems = computed(() => {
  const items: Array<
    | { kind: 'app'; app: AppItem }
    | { kind: 'bookmark'; node: BookmarkNode; pathLabel: string }
  > = []
  for (const app of filteredApps.value) {
    items.push({ kind: 'app', app })
  }
  for (const bm of flatBookmarkMatches.value) {
    items.push({ kind: 'bookmark', node: bm.node, pathLabel: bm.pathLabel })
  }
  return items
})

const matchSummary = computed(() => {
  if (!isSearching.value) return ''
  return `${searchResultItems.value.length} 项匹配`
})

watch(
  () => [store.searchQuery, searchResultItems.value.length],
  () => {
    searchHighlightIndex.value = 0
  }
)

const tabs: Array<{ key: WorkbenchTab; label: string }> = [
  { key: 'all', label: '全部工作台' },
  { key: 'apps', label: '本地工具' },
  { key: 'bookmarks', label: '浏览器书签' },
  { key: 'presets', label: '一键场景组' }
]

const gridColsClass = computed(() => {
  if (store.settings.iconSize === 'compact') {
    return 'grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10'
  }
  if (store.settings.iconSize === 'large') {
    return 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'
  }
  return 'grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8'
})

function openAddAppModal(): void {
  editingApp.value = null
  appModalOpen.value = true
}

function openEditAppModal(app: AppItem): void {
  editingApp.value = app
  appModalOpen.value = true
}

function openAddBookmarkModal(
  type: 'folder' | 'url' = 'url',
  parentFolderId: string | null = null
): void {
  editingBookmark.value = null
  bookmarkDefaultType.value = type
  bookmarkParentFolderId.value = parentFolderId
  bookmarkModalOpen.value = true
}

function openEditBookmarkModal(node: BookmarkNode): void {
  editingBookmark.value = node
  bookmarkDefaultType.value = node.type
  bookmarkParentFolderId.value = null
  bookmarkModalOpen.value = true
}

function openAddPresetModal(): void {
  editingPreset.value = null
  presetModalOpen.value = true
}

function openEditPresetModal(preset: LaunchPreset): void {
  editingPreset.value = preset
  presetModalOpen.value = true
}

function showAppContextMenu(event: MouseEvent, app: AppItem): void {
  const items: ContextMenuItem[] = app.isDirectory
    ? [
        {
          label: '在窗口中打开',
          action: () => {
            activeLocalFolder.value = app
          }
        },
        {
          label: '在资源管理器中打开',
          action: () => void store.openDirectoryExternal(app.targetPath)
        },
        {
          label: '刷新文件夹内容',
          action: () => void store.loadDirectoryPreviews(true)
        },
        { label: '编辑工具信息', action: () => openEditAppModal(app) },
        { label: '从工作台移除', danger: true, action: () => void store.deleteApp(app.id) }
      ]
    : [
        { label: '立即启动', action: () => void store.launchAppItem(app) },
        { label: '打开所在文件夹', action: () => void store.openAppFolder(app) },
        { label: '重新提取图标', action: () => void store.refreshAppIcons([app.id]) },
        { label: '编辑工具信息', action: () => openEditAppModal(app) },
        { label: '从工作台移除', danger: true, action: () => void store.deleteApp(app.id) }
      ]

  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    items
  }
}

function showLocalEntryContextMenu(
  event: MouseEvent,
  entry: LocalDirectoryEntry,
  openSubDir: () => void
): void {
  const category = store.selectedCategory === '全部' ? '常用工具' : store.selectedCategory
  const items: ContextMenuItem[] = entry.isDirectory
    ? [
        { label: '在窗口中打开', action: openSubDir },
        {
          label: '在资源管理器中打开',
          action: () => void store.openDirectoryExternal(entry.targetPath)
        },
        {
          label: '固定到主工作台',
          action: () => void store.pinDirectoryEntryToWorkbench(entry, category)
        }
      ]
    : [
        {
          label: '立即启动',
          action: () => void store.launchDirectoryEntry(entry, activeLocalFolder.value?.id)
        },
        {
          label: '打开所在位置',
          action: () => void store.openPathInFolder(entry.originalPath)
        },
        {
          label: '固定到主工作台',
          action: () => void store.pinDirectoryEntryToWorkbench(entry, category)
        }
      ]

  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    items
  }
}

function showBookmarkContextMenu(event: MouseEvent, node: BookmarkNode): void {
  const items: ContextMenuItem[] = []
  if (node.type === 'url' && node.url) {
    items.push({
      label: '在浏览器中打开',
      action: () => void store.openBookmarkUrl(node.url!)
    })
  } else {
    items.push({
      label: '打开文件夹',
      action: () => {
        activeFolder.value = node
      }
    })
  }
  items.push(
    { label: '编辑名称 / 网址', action: () => openEditBookmarkModal(node) },
    { label: '删除', danger: true, action: () => void store.deleteBookmark(node.id) }
  )
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    items
  }
}

function showPresetContextMenu(event: MouseEvent, preset: LaunchPreset): void {
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    items: [
      { label: '一键全部启动', action: () => void store.launchPresetById(preset) },
      { label: '编辑场景组', action: () => openEditPresetModal(preset) },
      { label: '删除场景组', danger: true, action: () => void store.deletePreset(preset.id) }
    ]
  }
}

async function handleSaveApp(payload: {
  id?: string
  name: string
  targetPath: string
  args?: string
  workingDir?: string
  iconDataUrl?: string
  category: string
}): Promise<void> {
  const ok = await store.upsertApp(payload)
  if (ok) {
    appModalOpen.value = false
  }
}

async function handleSaveBookmark(payload: {
  id?: string
  parentFolderId?: string | null
  title: string
  type: 'folder' | 'url'
  url?: string
}): Promise<void> {
  const ok = await store.upsertBookmark(payload)
  if (ok) {
    bookmarkModalOpen.value = false
  }
}

async function handleSavePreset(payload: {
  id?: string
  name: string
  color: string
  appIds: string[]
  urls: string[]
}): Promise<void> {
  const ok = await store.upsertPreset(payload)
  if (ok) {
    presetModalOpen.value = false
  }
}

function handleDragEnter(event: DragEvent): void {
  if (!event.dataTransfer?.types.includes('Files')) {
    return
  }
  dragCounter += 1
  isFileDragging.value = true
}

function handleDragLeave(): void {
  if (!isFileDragging.value) return
  dragCounter = Math.max(0, dragCounter - 1)
  if (dragCounter === 0) {
    isFileDragging.value = false
  }
}

async function handleFileDrop(event: DragEvent): Promise<void> {
  dragCounter = 0
  isFileDragging.value = false
  const files = event.dataTransfer?.files
  if (!files || files.length === 0) {
    return
  }
  const paths: string[] = []
  for (let i = 0; i < files.length; i += 1) {
    try {
      const p = window.workbenchApi.getPathForFile(files[i])
      if (p) paths.push(p)
    } catch {
      // 忽略无法解析的虚拟拖拽项
    }
  }
  if (paths.length > 0) {
    const category = store.selectedCategory === '全部' ? '常用工具' : store.selectedCategory
    await store.addAppsByFilePaths(paths, category)
  }
}

async function handleDropOnApp(targetAppId: string): Promise<void> {
  if (dragAppId.value && dragAppId.value !== targetAppId) {
    await store.reorderApps(dragAppId.value, targetAppId)
  }
  dragAppId.value = null
}

function launchHighlightedSearchResult(): void {
  const item = searchResultItems.value[searchHighlightIndex.value]
  if (!item) return
  if (item.kind === 'app') {
    if (item.app.isDirectory) {
      activeLocalFolder.value = item.app
    } else {
      void store.launchAppItem(item.app)
    }
  } else if (item.node.url) {
    void store.openBookmarkUrl(item.node.url)
  }
}

function closeSettingsModal(): void {
  previewOpacity.value = null
  settingsOpen.value = false
}

async function handleToggleMaximize(): Promise<void> {
  const res = await window.workbenchApi.toggleMaximizeWindow()
  if (res.ok) {
    isMaximized.value = res.data
  }
}

async function handleMinimizeWindow(): Promise<void> {
  await window.workbenchApi.minimizeWindow()
}

async function handleHideWindow(): Promise<void> {
  await window.workbenchApi.hideWindow()
}

async function handleQuitApp(): Promise<void> {
  await window.workbenchApi.quitApp()
}

function handleGlobalKeyDown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    headerRef.value?.focusSearch()
    return
  }

  const activeTag = (document.activeElement as HTMLElement | null)?.tagName
  const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA'

  if (event.key === '/' && !isTyping) {
    event.preventDefault()
    headerRef.value?.focusSearch()
    return
  }

  if (
    isSearching.value &&
    !activeLocalFolder.value &&
    !activeFolder.value &&
    searchResultItems.value.length > 0
  ) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      searchHighlightIndex.value =
        (searchHighlightIndex.value + 1) % searchResultItems.value.length
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      searchHighlightIndex.value =
        (searchHighlightIndex.value - 1 + searchResultItems.value.length) %
        searchResultItems.value.length
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      launchHighlightedSearchResult()
      return
    }
  }

  if (event.key === 'Escape') {
    if (contextMenu.value.visible) {
      contextMenu.value.visible = false
      return
    }
    if (appModalOpen.value) {
      appModalOpen.value = false
      return
    }
    if (bookmarkModalOpen.value) {
      bookmarkModalOpen.value = false
      return
    }
    if (presetModalOpen.value) {
      presetModalOpen.value = false
      return
    }
    if (settingsOpen.value) {
      closeSettingsModal()
      return
    }
    if (activeLocalFolder.value) {
      activeLocalFolder.value = null
      return
    }
    if (activeFolder.value) {
      activeFolder.value = null
      return
    }
    if (store.searchQuery) {
      store.searchQuery = ''
      return
    }
    void window.workbenchApi.hideWindow()
  }
}

onMounted(() => {
  void store.initialize()
  window.addEventListener('keydown', handleGlobalKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeyDown)
})
</script>

<template>
  <div
    class="relative flex h-screen w-screen flex-col overflow-hidden backdrop-blur-2xl transition-colors duration-300"
    :style="rootStyle"
    :class="[
      themeClass,
      isMaximized ? 'rounded-none border-0' : 'rounded-2xl border',
      isLightTheme ? 'border-slate-300/80' : 'border-white/15'
    ]"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent
    @dragleave.prevent="handleDragLeave"
    @drop.prevent="handleFileDrop"
  >
    <!-- 顶部栏 -->
    <LaunchpadHeader
      ref="headerRef"
      v-model:search-query="store.searchQuery"
      :syncing-bookmarks="store.syncingBookmarks"
      :is-light-theme="isLightTheme"
      :is-maximized="isMaximized"
      :match-summary="matchSummary"
      @sync-bookmarks="void store.syncBookmarks()"
      @add-app="openAddAppModal"
      @add-bookmark="openAddBookmarkModal('url', null)"
      @open-settings="settingsOpen = true"
      @minimize-window="void handleMinimizeWindow()"
      @toggle-maximize="void handleToggleMaximize()"
      @hide-window="void handleHideWindow()"
    />

    <!-- 分段切换胶囊与工具分组 -->
    <div
      v-if="!isSearching"
      class="flex flex-wrap items-center justify-between gap-3 px-6 pb-3"
    >
      <div
        class="inline-flex items-center gap-1 rounded-2xl border p-1 backdrop-blur-md"
        :class="
          isLightTheme
            ? 'bg-white/60 border-slate-300/70'
            : 'bg-white/10 border-white/10'
        "
      >
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="rounded-xl px-3.5 py-1.5 text-xs font-medium transition"
          :class="
            store.activeTab === tab.key
              ? isLightTheme
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-900 shadow'
              : isLightTheme
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-300 hover:text-white'
          "
          @click="store.activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- 本地软件分组筛选 -->
      <div
        v-if="
          (store.activeTab === 'all' || store.activeTab === 'apps') &&
          store.categories.length > 2
        "
        class="flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="cat in store.categories"
          :key="cat"
          type="button"
          class="rounded-full border px-3 py-1 text-[11px] font-medium transition"
          :class="
            store.selectedCategory === cat
              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
              : isLightTheme
                ? 'border-slate-300/70 bg-white/50 text-slate-600 hover:bg-white'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          "
          @click="store.selectedCategory = cat"
        >
          {{ cat }}
        </button>
      </div>
    </div>

    <!-- 主画布区域 -->
    <main class="launchpad-scroll flex-1 overflow-y-auto px-6 pb-8 pt-1">
      <!-- 加载中 -->
      <div
        v-if="store.loading"
        class="flex h-full flex-col items-center justify-center gap-3 opacity-75"
      >
        <Loader2 class="h-8 w-8 animate-spin text-sky-400" />
        <p class="text-sm">正在加载本地工作台...</p>
      </div>

      <!-- 错误状态 -->
      <div
        v-else-if="store.error"
        class="mx-auto mt-16 max-w-md rounded-3xl border border-rose-500/35 bg-rose-500/10 p-6 text-center"
      >
        <p class="text-sm font-medium text-rose-300">{{ store.error }}</p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400"
          @click="void store.initialize()"
        >
          重试加载
        </button>
      </div>

      <!-- 搜索结果模式 -->
      <div v-else-if="isSearching" class="space-y-6">
        <div
          v-if="searchResultItems.length === 0"
          class="flex flex-col items-center justify-center py-20 opacity-65"
        >
          <p class="text-sm">没有找到与「{{ store.searchQuery }}」匹配的工具或书签</p>
        </div>

        <template v-else>
          <div class="text-xs opacity-65">
            使用方向键切换选中，按 <kbd class="rounded bg-white/15 px-1.5 py-0.5">Enter</kbd> 立即打开
          </div>
          <div class="grid gap-3" :class="gridColsClass">
            <template v-for="(entry, idx) in searchResultItems" :key="entry.kind === 'app' ? entry.app.id : entry.node.id">
              <AppCard
                v-if="entry.kind === 'app'"
                :app="entry.app"
                :icon-size="store.settings.iconSize"
                :is-light-theme="isLightTheme"
                :highlighted="idx === searchHighlightIndex"
                :folder-preview="
                  entry.app.isDirectory
                    ? store.directoryPreviews[entry.app.targetPath]
                    : undefined
                "
                @launch="void store.launchAppItem($event)"
                @open-folder="activeLocalFolder = $event"
                @contextmenu="showAppContextMenu"
              />
              <BookmarkCard
                v-else
                :node="entry.node"
                :subtitle="entry.pathLabel"
                :icon-size="store.settings.iconSize"
                :is-light-theme="isLightTheme"
                :highlighted="idx === searchHighlightIndex"
                @open-url="entry.node.url && void store.openBookmarkUrl(entry.node.url)"
                @contextmenu="showBookmarkContextMenu"
              />
            </template>
          </div>
        </template>
      </div>

      <!-- 正常 Launchpad 画布 -->
      <div v-else class="space-y-8">
        <!-- 1. 一键场景工作组 -->
        <section
          v-if="
            (store.activeTab === 'all' && store.presets.length > 0) ||
            store.activeTab === 'presets'
          "
        >
          <div class="mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider opacity-75">
              <Sparkles class="h-3.5 w-3.5 text-amber-400" />
              <span>一键场景组</span>
            </div>
            <button
              type="button"
              class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
              :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
              @click="openAddPresetModal"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>新建场景组</span>
            </button>
          </div>

          <div
            v-if="store.presets.length === 0"
            class="rounded-3xl border border-dashed p-8 text-center text-xs opacity-70"
            :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
          >
            可以将常用软件（如 IDE + 本地打印代理）和常用网页绑定为一个场景组，一键同时启动。
          </div>

          <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              v-for="preset in store.presets"
              :key="preset.id"
              type="button"
              class="group flex items-center justify-between rounded-2xl border p-3.5 text-left shadow-sm backdrop-blur-md transition hover:scale-[1.01] active:scale-[0.99]"
              :class="
                isLightTheme
                  ? 'bg-white/75 border-slate-200 hover:bg-white'
                  : 'bg-white/10 border-white/15 hover:bg-white/15'
              "
              @click="void store.launchPresetById(preset)"
              @contextmenu.prevent="showPresetContextMenu($event, preset)"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow"
                  :class="preset.color"
                >
                  <Rocket class="h-5 w-5" />
                </div>
                <div class="min-w-0">
                  <div class="truncate text-sm font-semibold">{{ preset.name }}</div>
                  <div class="text-[11px] opacity-65">
                    {{ preset.appIds.length }} 个工具 · {{ preset.urls.length }} 个网址
                  </div>
                </div>
              </div>
              <Play class="h-4 w-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
            </button>
          </div>
        </section>

        <!-- 2. 本地软件快捷方式 -->
        <section v-if="store.activeTab === 'all' || store.activeTab === 'apps'">
          <div class="mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider opacity-75">
              <Layers class="h-3.5 w-3.5 text-sky-400" />
              <span>本地工具 ({{ filteredApps.length }})</span>
            </div>
            <div class="flex items-center gap-2">
              <button
                v-if="store.apps.length > 0"
                type="button"
                :disabled="store.refreshingIcons"
                class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="void store.refreshAppIcons()"
              >
                <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': store.refreshingIcons }" />
                <span>刷新图标</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="void store.pickAndAddApps(store.selectedCategory === '全部' ? '常用工具' : store.selectedCategory)"
              >
                <Upload class="h-3.5 w-3.5" />
                <span>选择程序</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="openAddPresetModal"
              >
                <Sparkles class="h-3.5 w-3.5" />
                <span>新建场景组</span>
              </button>
            </div>
          </div>

          <div
            v-if="filteredApps.length === 0"
            class="flex flex-col items-center justify-center rounded-3xl border border-dashed py-10 text-center"
            :class="isLightTheme ? 'border-slate-300 bg-white/40' : 'border-white/15 bg-white/5'"
          >
            <p class="text-sm font-medium">把桌面快捷方式 (.lnk) 或 .exe 直接拖入窗口即可添加</p>
            <p class="mt-1 text-xs opacity-65">也支持点击下方按钮浏览选择本地软件或文件夹</p>
            <div class="mt-4 flex gap-2.5">
              <button
                type="button"
                class="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400"
                @click="void store.pickAndAddApps()"
              >
                选择本地软件
              </button>
              <button
                type="button"
                class="rounded-xl border px-4 py-2 text-xs font-medium transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="openAddAppModal"
              >
                手动填写路径
              </button>
            </div>
          </div>

          <div v-else class="grid gap-3" :class="gridColsClass">
            <AppCard
              v-for="app in filteredApps"
              :key="app.id"
              :app="app"
              :icon-size="store.settings.iconSize"
              :is-light-theme="isLightTheme"
              :folder-preview="
                app.isDirectory ? store.directoryPreviews[app.targetPath] : undefined
              "
              @launch="void store.launchAppItem($event)"
              @open-folder="activeLocalFolder = $event"
              @contextmenu="showAppContextMenu"
              @drag-start-app="dragAppId = $event"
              @drop-on-app="void handleDropOnApp($event)"
            />
          </div>
        </section>

        <!-- 3. 浏览器书签（支持 Launchpad 文件夹网格） -->
        <section v-if="store.activeTab === 'all' || store.activeTab === 'bookmarks'">
          <div class="mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider opacity-75">
              <Bookmark class="h-3.5 w-3.5 text-emerald-400" />
              <span>常用网站与书签文件夹 ({{ store.bookmarks.length }})</span>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="openAddBookmarkModal('folder', null)"
              >
                <FolderPlus class="h-3.5 w-3.5" />
                <span>新建文件夹</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                :disabled="store.syncingBookmarks"
                @click="void store.syncBookmarks()"
              >
                <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': store.syncingBookmarks }" />
                <span>导入浏览器书签</span>
              </button>
            </div>
          </div>

          <div
            v-if="store.bookmarks.length === 0"
            class="flex flex-col items-center justify-center rounded-3xl border border-dashed py-10 text-center"
            :class="isLightTheme ? 'border-slate-300 bg-white/40' : 'border-white/15 bg-white/5'"
          >
            <p class="text-sm font-medium">尚未导入浏览器书签</p>
            <p class="mt-1 text-xs opacity-65">
              可一键读取本机 Chrome / Edge 书签栏（如项目常用、开发常用、AI工具箱等文件夹）
            </p>
            <div class="mt-4 flex gap-2.5">
              <button
                type="button"
                class="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-400"
                @click="void store.syncBookmarks()"
              >
                一键同步 Chrome / Edge 书签
              </button>
              <button
                type="button"
                class="rounded-xl border px-4 py-2 text-xs font-medium transition hover:bg-white/15"
                :class="isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="openAddBookmarkModal('url', null)"
              >
                手动添加网址
              </button>
            </div>
          </div>

          <div v-else class="grid gap-3" :class="gridColsClass">
            <BookmarkCard
              v-for="node in store.bookmarks"
              :key="node.id"
              :node="node"
              :icon-size="store.settings.iconSize"
              :is-light-theme="isLightTheme"
              @open-url="node.url && void store.openBookmarkUrl(node.url)"
              @open-folder="activeFolder = $event"
              @contextmenu="showBookmarkContextMenu"
            />
          </div>
        </section>
      </div>
    </main>

    <!-- 拖拽文件全屏引导遮罩 -->
    <div
      v-if="isFileDragging"
      class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-sky-950/60 backdrop-blur-md"
    >
      <div
        class="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-sky-400 bg-slate-900/80 px-12 py-10 text-white shadow-glass"
      >
        <Upload class="h-10 w-10 text-sky-400" />
        <div class="text-base font-semibold">松开鼠标，将快捷方式或程序添加到工作台</div>
        <div class="text-xs text-slate-300">支持 .lnk 快捷方式、.exe 程序与本地文件夹</div>
      </div>
    </div>

    <!-- 各类毛玻璃弹层 -->
    <LocalFolderModal
      :root-app="activeLocalFolder"
      :icon-size="store.settings.iconSize"
      :is-light-theme="isLightTheme"
      @close="activeLocalFolder = null"
      @launch-entry="(entry, parentAppId) => void store.launchDirectoryEntry(entry, parentAppId)"
      @open-external="(dirPath) => void store.openDirectoryExternal(dirPath)"
      @entry-contextmenu="showLocalEntryContextMenu"
    />

    <FolderModal
      :root-folder="activeFolder"
      :all-bookmarks="store.bookmarks"
      :icon-size="store.settings.iconSize"
      :is-light-theme="isLightTheme"
      @close="activeFolder = null"
      @open-url="$event.url && void store.openBookmarkUrl($event.url)"
      @add-bookmark-in-folder="openAddBookmarkModal('url', $event)"
      @add-sub-folder-in-folder="openAddBookmarkModal('folder', $event)"
      @contextmenu="showBookmarkContextMenu"
    />

    <AppEditModal
      :open="appModalOpen"
      :editing-app="editingApp"
      :existing-categories="store.categories"
      :is-light-theme="isLightTheme"
      @close="appModalOpen = false"
      @save="void handleSaveApp($event)"
    />

    <BookmarkEditModal
      :open="bookmarkModalOpen"
      :editing-node="editingBookmark"
      :default-type="bookmarkDefaultType"
      :parent-folder-id="bookmarkParentFolderId"
      :is-light-theme="isLightTheme"
      @close="bookmarkModalOpen = false"
      @save="void handleSaveBookmark($event)"
    />

    <PresetModal
      :open="presetModalOpen"
      :editing-preset="editingPreset"
      :apps="store.apps"
      :bookmarks="store.bookmarks"
      :is-light-theme="isLightTheme"
      @close="presetModalOpen = false"
      @save="void handleSavePreset($event)"
    />

    <SettingsModal
      :open="settingsOpen"
      :settings="store.settings"
      :profiles="store.profiles"
      :syncing-bookmarks="store.syncingBookmarks"
      :is-light-theme="isLightTheme"
      @close="closeSettingsModal"
      @preview-opacity="previewOpacity = $event"
      @save-settings="void store.updateSettings($event)"
      @sync-bookmarks="void store.syncBookmarks($event)"
      @detect-profiles="void store.detectProfiles()"
      @export-data="void store.exportBackup()"
      @import-data="void store.importBackup()"
      @quit-app="void handleQuitApp()"
    />

    <ContextMenu
      :visible="contextMenu.visible"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="contextMenu.items"
      :is-light-theme="isLightTheme"
      @close="contextMenu.visible = false"
    />

    <ToastContainer :toasts="store.toasts" />
  </div>
</template>
