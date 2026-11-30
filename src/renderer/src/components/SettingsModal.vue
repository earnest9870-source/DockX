<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Download, Power, RefreshCw, Upload, X } from 'lucide-vue-next'
import type { AppSettings, BrowserProfileInfo, IconSizeMode, ThemeMode } from '@shared/types'

const props = defineProps<{
  open: boolean
  settings: AppSettings
  profiles: BrowserProfileInfo[]
  syncingBookmarks: boolean
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  saveSettings: [partial: Partial<AppSettings>]
  previewOpacity: [value: number | null]
  syncBookmarks: [path?: string]
  detectProfiles: []
  exportData: []
  importData: []
  quitApp: []
}>()

const draft = reactive<AppSettings>({
  ...props.settings
})

const recordingShortcut = ref(false)

watch(
  () => [props.open, props.settings] as const,
  ([isOpen, latest]) => {
    if (!isOpen) {
      recordingShortcut.value = false
      return
    }
    Object.assign(draft, latest)
  },
  { immediate: true }
)

function handleShortcutKeyDown(e: KeyboardEvent): void {
  if (!recordingShortcut.value) return
  e.preventDefault()
  e.stopPropagation()

  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
    return
  }

  const modifiers: string[] = []
  if (e.ctrlKey) modifiers.push('CommandOrControl')
  if (e.altKey) modifiers.push('Alt')
  if (e.shiftKey) modifiers.push('Shift')

  let keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key
  if (keyName === ' ') keyName = 'Space'
  if (keyName === 'Escape') {
    recordingShortcut.value = false
    return
  }

  draft.globalShortcut = [...modifiers, keyName].join('+')
  recordingShortcut.value = false
}

const themeOptions: Array<{ value: ThemeMode; label: string }> = [
  { value: 'dark-glass', label: '深空毛玻璃' },
  { value: 'aurora', label: '极光渐变' },
  { value: 'light-glass', label: '浅色磨砂' }
]

const sizeOptions: Array<{ value: IconSizeMode; label: string }> = [
  { value: 'compact', label: '紧凑' },
  { value: 'normal', label: '标准' },
  { value: 'large', label: '大图标' }
]

const opacityPresets = [50, 75, 90, 100]

function clampOpacity(val: number): number {
  if (!Number.isFinite(val)) return 100
  return Math.min(100, Math.max(40, Math.round(val)))
}

function handleOpacityChange(val: number): void {
  const clamped = clampOpacity(val)
  draft.windowOpacity = clamped
  emit('previewOpacity', clamped)
}

function handleClose(): void {
  emit('previewOpacity', null)
  emit('close')
}

function submitSettings(): void {
  const clamped = clampOpacity(draft.windowOpacity)
  draft.windowOpacity = clamped
  emit('previewOpacity', null)
  emit('saveSettings', { ...draft, windowOpacity: clamped })
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    @click.self="handleClose"
  >
    <div
      class="animate-pop-in flex max-h-[88vh] w-full max-w-xl flex-col rounded-3xl border p-6 shadow-glass backdrop-blur-2xl"
      :class="
        props.isLightTheme
          ? 'bg-white/95 border-slate-200 text-slate-900'
          : 'bg-slate-900/90 border-white/15 text-white'
      "
    >
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-base font-semibold">工作台设置</h2>
        <button
          type="button"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="handleClose"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="launchpad-scroll flex-1 space-y-5 overflow-y-auto pr-1 text-sm">
        <!-- 呼出与窗口行为 -->
        <section class="space-y-3">
          <div class="text-xs font-semibold uppercase tracking-wider opacity-60">快捷键与交互</div>

          <div class="flex items-center justify-between gap-4">
            <div>
              <div class="font-medium">全局呼出快捷键</div>
              <div class="text-xs opacity-65">在任意软件界面按此组合键即可显示或隐藏工作台</div>
            </div>
            <div class="flex items-center gap-2">
              <input
                :value="recordingShortcut ? '请按下组合键...' : draft.globalShortcut"
                readonly
                class="w-40 cursor-pointer rounded-xl border px-3 py-1.5 text-center text-xs font-mono outline-none"
                :class="[
                  recordingShortcut ? 'border-sky-400 ring-2 ring-sky-400/40' : '',
                  props.isLightTheme
                    ? 'bg-slate-50 border-slate-300'
                    : 'bg-white/10 border-white/15'
                ]"
                @click="recordingShortcut = true"
                @keydown="handleShortcutKeyDown"
              />
            </div>
          </div>

          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <div class="font-medium">开机自启动</div>
              <div class="text-xs opacity-65">登录 Windows 后自动在后台托盘运行</div>
            </div>
            <input v-model="draft.autoStart" type="checkbox" class="h-4 w-4 accent-sky-500" />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <div class="font-medium">启动本地软件后自动隐藏到托盘</div>
              <div class="text-xs opacity-65">点击软件图标启动后自动收起工作台</div>
            </div>
            <input v-model="draft.hideAfterLaunch" type="checkbox" class="h-4 w-4 accent-sky-500" />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <div class="font-medium">打开浏览器书签后自动隐藏到托盘</div>
              <div class="text-xs opacity-65">关闭时打开网页不会将工作台收进托盘</div>
            </div>
            <input v-model="draft.hideAfterBookmarkOpen" type="checkbox" class="h-4 w-4 accent-sky-500" />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <div class="font-medium">失去焦点时自动隐藏</div>
              <div class="text-xs opacity-65">点击桌面其他区域时自动收起至托盘</div>
            </div>
            <input v-model="draft.hideOnBlur" type="checkbox" class="h-4 w-4 accent-sky-500" />
          </label>
        </section>

        <!-- 外观 -->
        <section class="space-y-3 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
          <div class="text-xs font-semibold uppercase tracking-wider opacity-60">外观主题</div>

          <div class="flex items-center justify-between">
            <span class="font-medium">背景风格</span>
            <div class="flex gap-1.5">
              <button
                v-for="opt in themeOptions"
                :key="opt.value"
                type="button"
                class="rounded-xl border px-3 py-1.5 text-xs transition"
                :class="
                  draft.theme === opt.value
                    ? 'border-sky-500 bg-sky-500/20 text-sky-400 font-semibold'
                    : props.isLightTheme
                      ? 'border-slate-300'
                      : 'border-white/15 opacity-75'
                "
                @click="draft.theme = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <span class="font-medium">图标尺寸</span>
            <div class="flex gap-1.5">
              <button
                v-for="opt in sizeOptions"
                :key="opt.value"
                type="button"
                class="rounded-xl border px-3 py-1.5 text-xs transition"
                :class="
                  draft.iconSize === opt.value
                    ? 'border-sky-500 bg-sky-500/20 text-sky-400 font-semibold'
                    : props.isLightTheme
                      ? 'border-slate-300'
                      : 'border-white/15 opacity-75'
                "
                @click="draft.iconSize = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-1">
            <div class="flex items-center justify-between">
              <div>
                <div class="font-medium">背景不透明度</div>
                <div class="text-xs opacity-65">最低限制 40%，防止窗口完全透明不可见</div>
              </div>
              <span class="font-mono text-xs font-semibold text-sky-400">
                {{ draft.windowOpacity === 100 ? '100% (不透明)' : `${draft.windowOpacity}%` }}
              </span>
            </div>
            <div class="flex items-center gap-3">
              <input
                :value="draft.windowOpacity"
                type="range"
                min="40"
                max="100"
                step="1"
                class="flex-1 cursor-pointer accent-sky-500"
                @input="handleOpacityChange(Number(($event.target as HTMLInputElement).value))"
              />
              <div class="flex gap-1">
                <button
                  v-for="preset in opacityPresets"
                  :key="preset"
                  type="button"
                  class="rounded-lg border px-2 py-1 text-[11px] transition"
                  :class="
                    draft.windowOpacity === preset
                      ? 'border-sky-500 bg-sky-500/20 text-sky-400 font-semibold'
                      : props.isLightTheme
                        ? 'border-slate-300'
                        : 'border-white/15 opacity-75'
                  "
                  @click="handleOpacityChange(preset)"
                >
                  {{ preset }}%
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- 浏览器书签源 -->
        <section class="space-y-3 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
          <div class="flex items-center justify-between">
            <div class="text-xs font-semibold uppercase tracking-wider opacity-60">浏览器书签源</div>
            <button
              type="button"
              class="text-xs text-sky-400 hover:underline"
              @click="emit('detectProfiles')"
            >
              重新扫描本机浏览器
            </button>
          </div>

          <div v-if="props.profiles.length > 0" class="flex flex-wrap gap-2">
            <button
              v-for="prof in props.profiles"
              :key="prof.bookmarksPath"
              type="button"
              class="rounded-xl border px-3 py-1.5 text-xs transition"
              :class="
                draft.bookmarksPath === prof.bookmarksPath
                  ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                  : props.isLightTheme
                    ? 'border-slate-300'
                    : 'border-white/15'
              "
              @click="draft.bookmarksPath = prof.bookmarksPath"
            >
              {{ prof.browser === 'chrome' ? 'Chrome' : 'Edge' }} · {{ prof.profileName }}
            </button>
          </div>

          <div class="flex gap-2">
            <input
              v-model="draft.bookmarksPath"
              type="text"
              placeholder="Chrome / Edge Bookmarks 文件路径"
              class="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300'
                  : 'bg-white/5 border-white/15'
              "
            />
            <button
              type="button"
              :disabled="props.syncingBookmarks"
              class="flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-sky-500/20"
              :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
              @click="emit('syncBookmarks', draft.bookmarksPath)"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': props.syncingBookmarks }" />
              <span>立即同步</span>
            </button>
          </div>
        </section>

        <!-- 数据备份与退出 -->
        <section class="flex flex-wrap items-center justify-between gap-2 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
          <div class="flex gap-2">
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition hover:bg-white/10"
              :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
              @click="emit('exportData')"
            >
              <Download class="h-3.5 w-3.5" />
              <span>导出备份</span>
            </button>
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition hover:bg-white/10"
              :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
              @click="emit('importData')"
            >
              <Upload class="h-3.5 w-3.5" />
              <span>恢复备份</span>
            </button>
          </div>

          <button
            type="button"
            class="flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 py-1.5 text-xs text-rose-400 transition hover:bg-rose-500/15"
            @click="emit('quitApp')"
          >
            <Power class="h-3.5 w-3.5" />
            <span>彻底退出软件</span>
          </button>
        </section>
      </div>

      <div class="mt-5 flex justify-end gap-2.5 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
        <button
          type="button"
          class="rounded-xl px-4 py-2 text-xs font-medium opacity-75 transition hover:opacity-100"
          @click="handleClose"
        >
          关闭
        </button>
        <button
          type="button"
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
          @click="submitSettings"
        >
          保存设置
        </button>
      </div>
    </div>
  </div>
</template>
