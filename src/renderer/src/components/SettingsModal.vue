<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Power,
  RefreshCw,
  RotateCw,
  Upload,
  X
} from 'lucide-vue-next'
import type {
  AppSettings,
  BrowserProfileInfo,
  IconSizeMode,
  SearchEngineId,
  ThemeMode,
  UpdateState
} from '@shared/types'

const props = defineProps<{
  open: boolean
  settings: AppSettings
  profiles: BrowserProfileInfo[]
  syncingBookmarks: boolean
  updateState: UpdateState
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  saveSettings: [partial: Partial<AppSettings>]
  syncBookmarks: [path?: string]
  detectProfiles: []
  exportData: []
  importData: []
  quitApp: []
  checkUpdate: []
  downloadUpdate: []
  installUpdate: []
  openReleaseUrl: [url: string]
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

const searchEngineOptions: Array<{ value: SearchEngineId; label: string }> = [
  { value: 'baidu', label: '百度' },
  { value: 'google', label: 'Google' }
]

function handleClose(): void {
  emit('close')
}

function submitSettings(): void {
  emit('saveSettings', { ...draft })
}

const runtimeModeLabel = computed(() => {
  if (!props.updateState.isPackaged) {
    return '开发模式'
  }
  return props.updateState.isPortable ? '便携版' : '安装版'
})

const isUpdateBusy = computed(
  () => props.updateState.status === 'checking' || props.updateState.status === 'downloading'
)

const updateSourceLabel = computed(() => {
  if (props.updateState.source === 'github-updater') {
    return 'GitHub 自动更新'
  }
  if (props.updateState.source === 'gitee-fallback') {
    return 'Gitee 国内通道'
  }
  if (props.updateState.source === 'github-api') {
    return 'GitHub Releases'
  }
  return ''
})

function formatBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return '--'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatCheckedTime(ts?: number): string {
  if (!ts) {
    return ''
  }
  const date = new Date(ts)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    @click.self="handleClose"
  >
    <div
      class="animate-pop-in flex max-h-[88vh] w-full max-w-xl flex-col rounded-3xl border p-6 shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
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

        <!-- 浏览与搜索 -->
        <section class="space-y-3 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
          <div class="text-xs font-semibold uppercase tracking-wider opacity-60">浏览与搜索</div>

          <label class="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <div class="font-medium">网页与搜索默认在内置浏览器中打开</div>
              <div class="text-xs opacity-65">开启后在工作台内以多标签浏览；关闭后将调用系统默认浏览器打开</div>
            </div>
            <input
              v-model="draft.openLinksInBuiltInBrowser"
              type="checkbox"
              class="h-4 w-4 shrink-0 accent-sky-500"
            />
          </label>

          <div class="flex items-center justify-between">
            <span class="font-medium">默认搜索引擎</span>
            <div class="flex gap-1.5">
              <button
                v-for="opt in searchEngineOptions"
                :key="opt.value"
                type="button"
                class="rounded-xl border px-3 py-1.5 text-xs transition"
                :class="
                  draft.defaultSearchEngine === opt.value
                    ? 'border-sky-500 bg-sky-500/20 text-sky-400 font-semibold'
                    : props.isLightTheme
                      ? 'border-slate-300'
                      : 'border-white/15 opacity-75'
                "
                @click="draft.defaultSearchEngine = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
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

        <!-- 关于与软件更新 -->
        <section class="space-y-3 border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold uppercase tracking-wider opacity-60">关于与软件更新</span>
              <span class="font-mono text-xs font-semibold">DockX v{{ props.updateState.currentVersion }}</span>
              <span
                class="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  props.isLightTheme
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-white/10 text-slate-300'
                "
              >
                {{ runtimeModeLabel }}
              </span>
            </div>

            <button
              type="button"
              :disabled="isUpdateBusy"
              class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
              @click="emit('checkUpdate')"
            >
              <RefreshCw
                class="h-3.5 w-3.5"
                :class="{ 'animate-spin': props.updateState.status === 'checking' }"
              />
              <span>{{ props.updateState.status === 'checking' ? '正在检查...' : '检查更新' }}</span>
            </button>
          </div>

          <div
            v-if="props.updateState.status === 'not-available'"
            class="flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs"
            :class="
              props.isLightTheme
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            "
          >
            <div class="flex items-center gap-2">
              <CheckCircle2 class="h-4 w-4 shrink-0" />
              <span>当前已是最新版本</span>
            </div>
            <span v-if="props.updateState.lastCheckedAt" class="opacity-75">
              检查于 {{ formatCheckedTime(props.updateState.lastCheckedAt) }}
            </span>
          </div>

          <div
            v-else-if="props.updateState.status === 'available'"
            class="space-y-2.5 rounded-2xl border p-3.5 text-xs"
            :class="
              props.isLightTheme
                ? 'border-sky-200 bg-sky-50/80 text-slate-800'
                : 'border-sky-500/35 bg-sky-500/10 text-slate-100'
            "
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 font-semibold text-sky-400">
                <ArrowUpCircle class="h-4 w-4 shrink-0" />
                <span>发现新版本 v{{ props.updateState.latestVersion }}</span>
              </div>
              <span v-if="updateSourceLabel" class="text-[11px] opacity-70">{{ updateSourceLabel }}</span>
            </div>

            <p
              v-if="props.updateState.releaseNotes"
              class="launchpad-scroll max-h-24 overflow-y-auto whitespace-pre-line rounded-xl px-2.5 py-2 text-[11px] leading-relaxed"
              :class="props.isLightTheme ? 'bg-white/80 text-slate-600' : 'bg-black/25 text-slate-300'"
            >
              {{ props.updateState.releaseNotes }}
            </p>

            <div
              v-if="!props.updateState.canAutoInstall"
              class="text-[11px] opacity-75"
            >
              当前为便携版或走国内兜底通道，请前往发行版页面下载最新安装包覆盖或替换。
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                v-if="props.updateState.canAutoInstall"
                type="button"
                class="flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
                @click="emit('downloadUpdate')"
              >
                <Download class="h-3.5 w-3.5" />
                <span>立即下载更新</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition hover:bg-white/10"
                :class="props.isLightTheme ? 'border-slate-300 bg-white' : 'border-white/15'"
                @click="emit('openReleaseUrl', props.updateState.giteeReleaseUrl)"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                <span>前往 Gitee 下载</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition hover:bg-white/10"
                :class="props.isLightTheme ? 'border-slate-300 bg-white' : 'border-white/15'"
                @click="emit('openReleaseUrl', props.updateState.githubReleaseUrl)"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                <span>前往 GitHub 下载</span>
              </button>
            </div>
          </div>

          <div
            v-else-if="props.updateState.status === 'downloading'"
            class="space-y-2 rounded-2xl border p-3.5 text-xs"
            :class="
              props.isLightTheme
                ? 'border-sky-200 bg-sky-50/70 text-slate-700'
                : 'border-sky-500/30 bg-sky-500/10 text-slate-200'
            "
          >
            <div class="flex items-center justify-between font-medium">
              <span>正在下载 DockX v{{ props.updateState.latestVersion }}...</span>
              <span class="font-mono text-sky-400">{{ (props.updateState.downloadPercent ?? 0).toFixed(1) }}%</span>
            </div>
            <div
              class="h-2 w-full overflow-hidden rounded-full"
              :class="props.isLightTheme ? 'bg-slate-200' : 'bg-white/10'"
            >
              <div
                class="h-full rounded-full bg-sky-500 transition-all duration-200"
                :style="{ width: `${Math.min(100, Math.max(0, props.updateState.downloadPercent ?? 0))}%` }"
              />
            </div>
            <div class="flex items-center justify-between text-[11px] opacity-75">
              <span>
                {{ formatBytes(props.updateState.transferredBytes) }} / {{ formatBytes(props.updateState.totalBytes) }}
              </span>
              <span>{{ formatBytes(props.updateState.bytesPerSecond) }}/s</span>
            </div>
          </div>

          <div
            v-else-if="props.updateState.status === 'downloaded'"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
            :class="
              props.isLightTheme
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
            "
          >
            <div class="flex items-center gap-2 font-medium">
              <CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-400" />
              <span>新版本 v{{ props.updateState.latestVersion }} 已下载完成</span>
            </div>
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-emerald-400 active:scale-95"
              @click="emit('installUpdate')"
            >
              <RotateCw class="h-3.5 w-3.5" />
              <span>立即重启并安装</span>
            </button>
          </div>

          <div
            v-else-if="props.updateState.status === 'error'"
            class="space-y-2.5 rounded-2xl border p-3.5 text-xs"
            :class="
              props.isLightTheme
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            "
          >
            <div class="flex items-start gap-2">
              <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{{ props.updateState.errorMessage || '检查更新失败，请稍后重试' }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-3 py-1 text-xs transition hover:bg-white/10"
                :class="props.isLightTheme ? 'border-rose-300 bg-white' : 'border-rose-400/30'"
                @click="emit('openReleaseUrl', props.updateState.giteeReleaseUrl)"
              >
                <ExternalLink class="h-3 w-3" />
                <span>前往 Gitee</span>
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-xl border px-3 py-1 text-xs transition hover:bg-white/10"
                :class="props.isLightTheme ? 'border-rose-300 bg-white' : 'border-rose-400/30'"
                @click="emit('openReleaseUrl', props.updateState.githubReleaseUrl)"
              >
                <ExternalLink class="h-3 w-3" />
                <span>前往 GitHub</span>
              </button>
            </div>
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
