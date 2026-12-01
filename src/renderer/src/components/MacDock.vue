<script setup lang="ts">
import { computed, ref } from 'vue'
import { Compass, Globe, Plus, Settings } from 'lucide-vue-next'
import type {
  AppItem,
  BookmarkNode,
  DockShortcutItem,
  LocalDirectoryPreview
} from '@shared/types'
import { findBookmarkById } from '@/utils/browser'
import { countBookmarkUrls, getGradientBySeed, getMonogram } from '@/utils/favicon'
import { useI18n } from '@/composables/useI18n'

const { t } = useI18n()

interface ResolvedDockEntry {
  dock: DockShortcutItem
  title: string
  kind: 'app' | 'bookmark'
  app?: AppItem
  bookmark?: BookmarkNode
}

const props = defineProps<{
  dockItems: DockShortcutItem[]
  apps: AppItem[]
  bookmarks: BookmarkNode[]
  directoryPreviews: Record<string, LocalDirectoryPreview>
  isLightTheme: boolean
  browserTabCount: number
  launchpadOpen: boolean
}>()

const emit = defineEmits<{
  toggleLaunchpad: []
  openBrowser: []
  launchApp: [app: AppItem]
  openLocalFolder: [app: AppItem]
  openBookmarkUrl: [url: string]
  openBookmarkFolder: [node: BookmarkNode]
  openSettings: []
  openDockManager: []
  dockContextmenu: [event: MouseEvent, dock: DockShortcutItem]
  reorderDock: [draggedId: string, targetId: string]
  dropFilesOnDock: [filePaths: string[]]
}>()

const hoveredIndex = ref<number | null>(null)
const dragDockId = ref<string | null>(null)

const resolvedEntries = computed<ResolvedDockEntry[]>(() => {
  const appMap = new Map(props.apps.map((item) => [item.id, item]))
  const list: ResolvedDockEntry[] = []

  for (const dock of props.dockItems) {
    if (dock.kind === 'app') {
      const app = appMap.get(dock.refId)
      if (app) {
        list.push({
          dock,
          title: app.name,
          kind: 'app',
          app
        })
      }
    } else {
      const bookmark = findBookmarkById(props.bookmarks, dock.refId)
      if (bookmark) {
        list.push({
          dock,
          title: bookmark.title,
          kind: 'bookmark',
          bookmark
        })
      }
    }
  }
  return list
})

function getScaleStyle(index: number): Record<string, string> {
  if (hoveredIndex.value === null) {
    return { transform: 'translateY(0px) scale(1)' }
  }
  const distance = Math.abs(index - hoveredIndex.value)
  if (distance === 0) {
    return { transform: 'translateY(-10px) scale(1.28)' }
  }
  if (distance === 1) {
    return { transform: 'translateY(-4px) scale(1.12)' }
  }
  return { transform: 'translateY(0px) scale(1)' }
}

function handleEntryClick(entry: ResolvedDockEntry): void {
  if (entry.kind === 'app' && entry.app) {
    if (entry.app.isDirectory) {
      emit('openLocalFolder', entry.app)
    } else {
      emit('launchApp', entry.app)
    }
    return
  }
  if (entry.kind === 'bookmark' && entry.bookmark) {
    if (entry.bookmark.type === 'folder') {
      emit('openBookmarkFolder', entry.bookmark)
    } else if (entry.bookmark.url) {
      emit('openBookmarkUrl', entry.bookmark.url)
    }
  }
}

function handleDropOnDockItem(targetDockId: string): void {
  if (dragDockId.value && dragDockId.value !== targetDockId) {
    emit('reorderDock', dragDockId.value, targetDockId)
  }
  dragDockId.value = null
}

function handleExternalFileDrop(event: DragEvent): void {
  const files = event.dataTransfer?.files
  if (!files || files.length === 0) {
    return
  }
  const paths: string[] = []
  for (let i = 0; i < files.length; i += 1) {
    try {
      const filePath = window.workbenchApi.getPathForFile(files[i])
      if (filePath) {
        paths.push(filePath)
      }
    } catch {
      // 忽略无法解析的拖入项
    }
  }
  if (paths.length > 0) {
    emit('dropFilesOnDock', paths)
  }
}

function getAppDirectoryPreview(app: AppItem): LocalDirectoryPreview | undefined {
  return props.directoryPreviews[app.targetPath]
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4"
  >
    <div
      class="pointer-events-auto flex max-w-[92vw] items-end gap-2 rounded-[26px] border px-3.5 py-2.5 shadow-glass backdrop-blur-md"
      :class="
        props.isLightTheme
          ? 'bg-white/80 border-white/85'
          : 'bg-slate-900/75 border-white/20'
      "
      @mouseleave="hoveredIndex = null"
      @dragover.prevent
      @drop.prevent.stop="handleExternalFileDrop"
    >
      <!-- 1. 启动台图标 -->
      <div class="relative flex flex-col items-center">
        <span
          v-if="hoveredIndex === 0"
          class="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-md"
          :class="
            props.isLightTheme
              ? 'bg-slate-900/90 text-white'
              : 'bg-slate-800/95 text-white border border-white/15'
          "
        >
          {{ t('dock.launchpad') }}
        </span>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 shadow-icon will-change-transform transition-transform duration-150 ease-out origin-bottom"
          :style="getScaleStyle(0)"
          @mouseenter="hoveredIndex = 0"
          @click="emit('toggleLaunchpad')"
        >
          <div class="grid grid-cols-3 gap-1">
            <span class="h-1.5 w-1.5 rounded-full bg-white" />
            <span class="h-1.5 w-1.5 rounded-full bg-amber-300" />
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            <span class="h-1.5 w-1.5 rounded-full bg-rose-300" />
            <span class="h-1.5 w-1.5 rounded-full bg-white" />
            <span class="h-1.5 w-1.5 rounded-full bg-cyan-200" />
            <span class="h-1.5 w-1.5 rounded-full bg-violet-200" />
            <span class="h-1.5 w-1.5 rounded-full bg-amber-200" />
            <span class="h-1.5 w-1.5 rounded-full bg-white" />
          </div>
        </button>
        <span
          v-if="props.launchpadOpen"
          class="mt-1 h-1 w-1 rounded-full bg-sky-400"
        />
      </div>

      <!-- 2. 内置多标签浏览器图标 -->
      <div class="relative flex flex-col items-center">
        <span
          v-if="hoveredIndex === 1"
          class="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-md"
          :class="
            props.isLightTheme
              ? 'bg-slate-900/90 text-white'
              : 'bg-slate-800/95 text-white border border-white/15'
          "
        >
          {{ t('dock.browser') }}
        </span>
        <button
          type="button"
          class="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600 text-white shadow-icon will-change-transform transition-transform duration-150 ease-out origin-bottom"
          :style="getScaleStyle(1)"
          @mouseenter="hoveredIndex = 1"
          @click="emit('openBrowser')"
        >
          <Compass class="h-6 w-6 drop-shadow" />
          <span
            v-if="props.browserTabCount > 0"
            class="absolute -top-1 -right-1 min-w-[16px] rounded-full bg-emerald-500 px-1 py-0.5 text-[9px] font-bold leading-none text-white shadow"
          >
            {{ props.browserTabCount }}
          </span>
        </button>
        <span
          v-if="props.browserTabCount > 0"
          class="mt-1 h-1 w-1 rounded-full bg-emerald-400"
        />
      </div>

      <!-- 分隔线 -->
      <div
        v-if="resolvedEntries.length > 0"
        class="mx-1 mb-1.5 h-9 w-px shrink-0"
        :class="props.isLightTheme ? 'bg-slate-400/35' : 'bg-white/20'"
      />

      <!-- 3. 用户固定的 Dock 快捷图标（支持滚动与拖拽重排） -->
      <div
        v-if="resolvedEntries.length > 0"
        class="launchpad-scroll pointer-events-none -mt-12 -mb-1 flex items-end gap-2 overflow-x-auto px-1 pt-12 pb-1"
      >
        <div
          v-for="(entry, idx) in resolvedEntries"
          :key="entry.dock.id"
          class="pointer-events-auto relative flex shrink-0 flex-col items-center"
        >
          <span
            v-if="hoveredIndex === idx + 2"
            class="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-md"
            :class="
              props.isLightTheme
                ? 'bg-slate-900/90 text-white'
                : 'bg-slate-800/95 text-white border border-white/15'
            "
          >
            {{ entry.title }}
          </span>

          <button
            type="button"
            draggable="true"
            class="relative flex h-12 w-12 items-center justify-center rounded-2xl border shadow-icon will-change-transform transition-transform duration-150 ease-out origin-bottom focus:outline-none"
            :style="getScaleStyle(idx + 2)"
            :class="[
              entry.app?.isDirectory || entry.bookmark?.type === 'folder'
                ? props.isLightTheme
                  ? 'bg-white/80 border-slate-300/80 p-1.5'
                  : 'bg-white/15 border-white/25 p-1.5'
                : (entry.app?.iconDataUrl || entry.bookmark?.faviconUrl)
                  ? props.isLightTheme
                    ? 'bg-white/90 border-white'
                    : 'bg-white/15 border-white/20'
                  : `bg-gradient-to-br ${getGradientBySeed(entry.title)} border-white/25`
            ]"
            @mouseenter="hoveredIndex = idx + 2"
            @click="handleEntryClick(entry)"
            @contextmenu.prevent="emit('dockContextmenu', $event, entry.dock)"
            @dragstart="dragDockId = entry.dock.id"
            @dragover.prevent
            @drop.prevent.stop="handleDropOnDockItem(entry.dock.id)"
          >
            <!-- 本地文件夹 3x3 缩略图 -->
            <template v-if="entry.app?.isDirectory">
              <div class="grid h-full w-full grid-cols-3 gap-0.5">
                <div
                  v-for="cell in 9"
                  :key="cell"
                  class="flex items-center justify-center rounded-[2px] overflow-hidden"
                  :class="props.isLightTheme ? 'bg-slate-200/75' : 'bg-white/15'"
                >
                  <template
                    v-if="(getAppDirectoryPreview(entry.app)?.previewItems ?? [])[cell - 1]"
                  >
                    <img
                      v-if="(getAppDirectoryPreview(entry.app)?.previewItems ?? [])[cell - 1].iconDataUrl"
                      :src="(getAppDirectoryPreview(entry.app)?.previewItems ?? [])[cell - 1].iconDataUrl"
                      alt=""
                      class="h-2 w-2 object-contain pointer-events-none"
                    />
                    <span
                      v-else
                      class="h-1.5 w-1.5 rounded-full"
                      :class="
                        (getAppDirectoryPreview(entry.app)?.previewItems ?? [])[cell - 1].isDirectory
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                      "
                    />
                  </template>
                </div>
              </div>
              <span
                v-if="(getAppDirectoryPreview(entry.app)?.itemCount ?? 0) > 0"
                class="absolute -top-1 -right-1 min-w-[16px] rounded-full px-1 py-0.5 text-[9px] font-semibold leading-none shadow"
                :class="props.isLightTheme ? 'bg-slate-800 text-white' : 'bg-sky-500 text-white'"
              >
                {{ getAppDirectoryPreview(entry.app)?.itemCount }}
              </span>
            </template>

            <!-- 本地应用图标 -->
            <template v-else-if="entry.app">
              <img
                v-if="entry.app.iconDataUrl"
                :src="entry.app.iconDataUrl"
                :alt="entry.app.name"
                class="h-8 w-8 object-contain pointer-events-none"
              />
              <span v-else class="text-lg font-bold text-white drop-shadow">
                {{ getMonogram(entry.app.name) }}
              </span>
            </template>

            <!-- 书签文件夹 3x3 缩略图 -->
            <template v-else-if="entry.bookmark?.type === 'folder'">
              <div class="grid h-full w-full grid-cols-3 gap-0.5">
                <div
                  v-for="cell in 9"
                  :key="cell"
                  class="flex items-center justify-center rounded-[2px] overflow-hidden"
                  :class="props.isLightTheme ? 'bg-slate-200/75' : 'bg-white/15'"
                >
                  <template v-if="(entry.bookmark.children || [])[cell - 1]">
                    <img
                      v-if="
                        (entry.bookmark.children || [])[cell - 1].type === 'url' &&
                        (entry.bookmark.children || [])[cell - 1].faviconUrl
                      "
                      :src="(entry.bookmark.children || [])[cell - 1].faviconUrl"
                      alt=""
                      class="h-2 w-2 object-contain pointer-events-none"
                      @error="($event.target as HTMLImageElement).style.display = 'none'"
                    />
                    <span
                      v-else
                      class="h-1.5 w-1.5 rounded-full"
                      :class="
                        (entry.bookmark.children || [])[cell - 1].type === 'folder'
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                      "
                    />
                  </template>
                </div>
              </div>
              <span
                v-if="countBookmarkUrls(entry.bookmark) > 0"
                class="absolute -top-1 -right-1 min-w-[16px] rounded-full px-1 py-0.5 text-[9px] font-semibold leading-none shadow"
                :class="props.isLightTheme ? 'bg-slate-800 text-white' : 'bg-sky-500 text-white'"
              >
                {{ countBookmarkUrls(entry.bookmark) }}
              </span>
            </template>

            <!-- 单个网页书签图标 -->
            <template v-else-if="entry.bookmark">
              <img
                v-if="entry.bookmark.faviconUrl"
                :src="entry.bookmark.faviconUrl"
                :alt="entry.bookmark.title"
                class="h-7 w-7 rounded-md object-contain pointer-events-none"
                @error="($event.target as HTMLImageElement).style.display = 'none'"
              />
              <span v-else-if="getMonogram(entry.bookmark.title, entry.bookmark.url)" class="text-lg font-bold text-white">
                {{ getMonogram(entry.bookmark.title, entry.bookmark.url) }}
              </span>
              <Globe v-else class="h-6 w-6 text-white" />
            </template>
          </button>
        </div>
      </div>

      <!-- 右侧分隔线 -->
      <div
        class="mx-1 mb-1.5 h-9 w-px shrink-0"
        :class="props.isLightTheme ? 'bg-slate-400/35' : 'bg-white/20'"
      />

      <!-- 4. 管理 Dock 图标 (+) -->
      <div class="relative flex flex-col items-center">
        <span
          v-if="hoveredIndex === resolvedEntries.length + 2"
          class="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-md"
          :class="
            props.isLightTheme
              ? 'bg-slate-900/90 text-white'
              : 'bg-slate-800/95 text-white border border-white/15'
          "
        >
          {{ t('dock.manageDock') }}
        </span>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-2xl border shadow-icon will-change-transform transition-transform duration-150 ease-out origin-bottom"
          :style="getScaleStyle(resolvedEntries.length + 2)"
          :class="
            props.isLightTheme
              ? 'bg-white/80 border-slate-300/80 text-slate-700'
              : 'bg-white/15 border-white/20 text-white'
          "
          @mouseenter="hoveredIndex = resolvedEntries.length + 2"
          @click="emit('openDockManager')"
        >
          <Plus class="h-5 w-5" />
        </button>
      </div>

      <!-- 5. 工作台设置 -->
      <div class="relative flex flex-col items-center">
        <span
          v-if="hoveredIndex === resolvedEntries.length + 3"
          class="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-md"
          :class="
            props.isLightTheme
              ? 'bg-slate-900/90 text-white'
              : 'bg-slate-800/95 text-white border border-white/15'
          "
        >
          {{ t('dock.settings') }}
        </span>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-2xl border shadow-icon will-change-transform transition-transform duration-150 ease-out origin-bottom"
          :style="getScaleStyle(resolvedEntries.length + 3)"
          :class="
            props.isLightTheme
              ? 'bg-white/80 border-slate-300/80 text-slate-700'
              : 'bg-white/15 border-white/20 text-white'
          "
          @mouseenter="hoveredIndex = resolvedEntries.length + 3"
          @click="emit('openSettings')"
        >
          <Settings class="h-5 w-5" />
        </button>
      </div>
    </div>
  </div>
</template>
