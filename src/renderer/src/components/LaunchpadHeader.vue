<script setup lang="ts">
import { ref } from 'vue'
import {
  BookmarkPlus,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Settings,
  X
} from 'lucide-vue-next'

const props = defineProps<{
  searchQuery: string
  syncingBookmarks: boolean
  isLightTheme: boolean
  isMaximized: boolean
  matchSummary?: string
}>()

const emit = defineEmits<{
  'update:searchQuery': [value: string]
  syncBookmarks: []
  addApp: []
  addBookmark: []
  openSettings: []
  minimizeWindow: []
  toggleMaximize: []
  hideWindow: []
}>()

const searchInputRef = ref<HTMLInputElement | null>(null)

function focusSearch(): void {
  searchInputRef.value?.focus()
  searchInputRef.value?.select()
}

defineExpose({ focusSearch })
</script>

<template>
  <header class="app-drag flex items-center justify-between gap-4 px-6 pt-4 pb-3">
    <!-- 左侧标识 -->
    <div class="app-no-drag flex items-center gap-2.5 min-w-[160px]">
      <div
        class="h-8 w-8 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 shadow-icon flex items-center justify-center"
      >
        <div class="grid grid-cols-2 gap-1">
          <span class="h-1.5 w-1.5 rounded-[2px] bg-white/95" />
          <span class="h-1.5 w-1.5 rounded-[2px] bg-white/80" />
          <span class="h-1.5 w-1.5 rounded-[2px] bg-white/80" />
          <span class="h-1.5 w-1.5 rounded-[2px] bg-white/95" />
        </div>
      </div>
      <div class="leading-tight">
        <div class="text-sm font-semibold tracking-wide">本地工作台</div>
        <div
          class="text-[11px]"
          :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-400'"
        >
          Launchpad
        </div>
      </div>
    </div>

    <!-- 中央 Launchpad 胶囊搜索框 -->
    <div class="app-no-drag flex-1 max-w-md">
      <div
        class="relative flex items-center rounded-full border px-3.5 py-1.5 backdrop-blur-xl transition-all focus-within:ring-2"
        :class="
          props.isLightTheme
            ? 'bg-white/75 border-slate-300/80 text-slate-800 focus-within:ring-sky-400/50'
            : 'bg-white/10 border-white/15 text-white focus-within:bg-white/15 focus-within:ring-sky-400/40'
        "
      >
        <Search
          class="h-4 w-4 shrink-0 mr-2"
          :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-300'"
        />
        <input
          ref="searchInputRef"
          :value="props.searchQuery"
          type="text"
          placeholder="搜索本地软件或浏览器书签... (Ctrl+K)"
          class="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
          @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
        />
        <span
          v-if="props.matchSummary && props.searchQuery.trim()"
          class="mr-2 shrink-0 rounded-full px-2 py-0.5 text-[11px]"
          :class="
            props.isLightTheme
              ? 'bg-slate-200/80 text-slate-600'
              : 'bg-white/10 text-slate-200'
          "
        >
          {{ props.matchSummary }}
        </span>
        <button
          v-if="props.searchQuery"
          type="button"
          title="清空搜索"
          class="rounded-full p-0.5 transition hover:bg-white/15"
          @click="emit('update:searchQuery', '')"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- 右侧操作与窗口控制 -->
    <div class="app-no-drag flex items-center gap-1.5 min-w-[160px] justify-end">
      <button
        type="button"
        title="同步 Chrome / Edge 书签"
        class="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/65 border-slate-300/70 text-slate-700 hover:bg-white'
            : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
        "
        :disabled="props.syncingBookmarks"
        @click="emit('syncBookmarks')"
      >
        <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': props.syncingBookmarks }" />
        <span class="hidden lg:inline">同步书签</span>
      </button>

      <button
        type="button"
        title="添加本地工具"
        class="flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/65 border-slate-300/70 text-slate-700 hover:bg-white'
            : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
        "
        @click="emit('addApp')"
      >
        <Plus class="h-3.5 w-3.5" />
        <span class="hidden lg:inline">加软件</span>
      </button>

      <button
        type="button"
        title="添加网址书签"
        class="rounded-xl border p-1.5 backdrop-blur-md transition active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/65 border-slate-300/70 text-slate-700 hover:bg-white'
            : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
        "
        @click="emit('addBookmark')"
      >
        <BookmarkPlus class="h-4 w-4" />
      </button>

      <button
        type="button"
        title="工作台设置"
        class="rounded-xl border p-1.5 backdrop-blur-md transition active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/65 border-slate-300/70 text-slate-700 hover:bg-white'
            : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
        "
        @click="emit('openSettings')"
      >
        <Settings class="h-4 w-4" />
      </button>

      <div class="mx-1 h-4 w-px bg-current opacity-15" />

      <button
        type="button"
        title="最小化到任务栏"
        class="app-no-drag rounded-lg p-1.5 transition hover:bg-white/15"
        @click="emit('minimizeWindow')"
      >
        <Minus class="h-4 w-4" />
      </button>

      <button
        type="button"
        :title="props.isMaximized ? '还原窗口' : '全屏铺满'"
        class="app-no-drag rounded-lg p-1.5 transition hover:bg-white/15"
        @click="emit('toggleMaximize')"
      >
        <Minimize2 v-if="props.isMaximized" class="h-4 w-4" />
        <Maximize2 v-else class="h-4 w-4" />
      </button>

      <button
        type="button"
        title="隐藏到系统托盘 (Esc)"
        class="app-no-drag rounded-lg p-1.5 transition hover:bg-rose-500/80 hover:text-white"
        @click="emit('hideWindow')"
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </header>
</template>
