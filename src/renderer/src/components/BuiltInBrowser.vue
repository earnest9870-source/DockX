<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Home,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCw,
  Settings,
  X
} from 'lucide-vue-next'
import type { SearchEngineId } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import {
  resolveAddressOrSearch,
  type BrowserTab,
  type ElectronWebviewElement
} from '@/utils/browser'

const { t } = useI18n()

interface PageTitleUpdatedEvent extends Event {
  title: string
}

interface PageFaviconUpdatedEvent extends Event {
  favicons: string[]
}

interface DidNavigateEvent extends Event {
  url: string
}

interface DidFailLoadEvent extends Event {
  errorCode: number
  isMainFrame: boolean
}

const props = defineProps<{
  tabs: BrowserTab[]
  activeTabId: string | null
  defaultSearchEngine: SearchEngineId
  isLightTheme: boolean
  isMaximized: boolean
}>()

const emit = defineEmits<{
  goHome: []
  selectTab: [tabId: string]
  closeTab: [tabId: string]
  newTab: [url?: string]
  updateTabMeta: [tabId: string, patch: Partial<BrowserTab>]
  openExternal: [url: string]
  openLaunchpad: []
  openSettings: []
  minimizeWindow: []
  toggleMaximize: []
  hideWindow: []
}>()

const addressInput = ref('')
const addressFocused = ref(false)
const addressInputRef = ref<HTMLInputElement | null>(null)

const webviewMap = new Map<string, ElectronWebviewElement>()
const cleanupMap = new Map<string, () => void>()

const activeTab = computed(
  () => props.tabs.find((tab) => tab.id === props.activeTabId) ?? null
)

watch(
  () => activeTab.value?.url,
  (url) => {
    if (!addressFocused.value) {
      addressInput.value = url ?? ''
    }
  },
  { immediate: true }
)

function bindWebviewEvents(tabId: string, el: ElectronWebviewElement): void {
  const prevCleanup = cleanupMap.get(tabId)
  if (prevCleanup) {
    prevCleanup()
  }

  const syncNavState = (): Partial<BrowserTab> => {
    try {
      return {
        canGoBack: el.canGoBack(),
        canGoForward: el.canGoForward()
      }
    } catch {
      return {}
    }
  }

  const onStartLoading = (): void => {
    emit('updateTabMeta', tabId, { loading: true })
  }

  const onStopLoading = (): void => {
    emit('updateTabMeta', tabId, { loading: false, ...syncNavState() })
  }

  const onFailLoad = (e: Event): void => {
    const failEvent = e as DidFailLoadEvent
    // -3 为页面中断跳转（ERR_ABORTED），属正常导航取消
    if (failEvent.isMainFrame && failEvent.errorCode !== -3) {
      emit('updateTabMeta', tabId, { loading: false, ...syncNavState() })
    }
  }

  const onTitleUpdated = (e: Event): void => {
    const titleEvent = e as PageTitleUpdatedEvent
    if (titleEvent.title && titleEvent.title.trim()) {
      emit('updateTabMeta', tabId, { title: titleEvent.title.trim() })
    }
  }

  const onFaviconUpdated = (e: Event): void => {
    const faviconEvent = e as PageFaviconUpdatedEvent
    if (Array.isArray(faviconEvent.favicons) && faviconEvent.favicons.length > 0) {
      emit('updateTabMeta', tabId, { favicon: faviconEvent.favicons[0] })
    }
  }

  const onNavigate = (e: Event): void => {
    const navEvent = e as DidNavigateEvent
    if (navEvent.url) {
      emit('updateTabMeta', tabId, { url: navEvent.url, ...syncNavState() })
    }
  }

  el.addEventListener('did-start-loading', onStartLoading)
  el.addEventListener('did-stop-loading', onStopLoading)
  el.addEventListener('did-fail-load', onFailLoad)
  el.addEventListener('page-title-updated', onTitleUpdated)
  el.addEventListener('page-favicon-updated', onFaviconUpdated)
  el.addEventListener('did-navigate', onNavigate)
  el.addEventListener('did-navigate-in-page', onNavigate)

  cleanupMap.set(tabId, () => {
    el.removeEventListener('did-start-loading', onStartLoading)
    el.removeEventListener('did-stop-loading', onStopLoading)
    el.removeEventListener('did-fail-load', onFailLoad)
    el.removeEventListener('page-title-updated', onTitleUpdated)
    el.removeEventListener('page-favicon-updated', onFaviconUpdated)
    el.removeEventListener('did-navigate', onNavigate)
    el.removeEventListener('did-navigate-in-page', onNavigate)
  })
}

function setWebviewRef(tabId: string, rawEl: unknown): void {
  if (rawEl instanceof HTMLElement) {
    const webview = rawEl as ElectronWebviewElement
    if (webviewMap.get(tabId) !== webview) {
      webviewMap.set(tabId, webview)
      bindWebviewEvents(tabId, webview)
    }
    return
  }
  const cleanup = cleanupMap.get(tabId)
  if (cleanup) {
    cleanup()
    cleanupMap.delete(tabId)
  }
  webviewMap.delete(tabId)
}

function getActiveWebview(): ElectronWebviewElement | null {
  if (!props.activeTabId) {
    return null
  }
  return webviewMap.get(props.activeTabId) ?? null
}

function navigateAddressBar(): void {
  const targetUrl = resolveAddressOrSearch(addressInput.value, props.defaultSearchEngine)
  const webview = getActiveWebview()
  if (webview && props.activeTabId) {
    emit('updateTabMeta', props.activeTabId, { url: targetUrl, loading: true })
    addressInput.value = targetUrl
    addressInputRef.value?.blur()
    void webview.loadURL(targetUrl)
  } else {
    emit('newTab', targetUrl)
  }
}

function goBack(): void {
  const webview = getActiveWebview()
  if (webview && webview.canGoBack()) {
    webview.goBack()
  }
}

function goForward(): void {
  const webview = getActiveWebview()
  if (webview && webview.canGoForward()) {
    webview.goForward()
  }
}

function reloadOrStop(): void {
  const webview = getActiveWebview()
  if (!webview) {
    return
  }
  if (activeTab.value?.loading) {
    webview.stop()
  } else {
    webview.reload()
  }
}

function focusAddress(): void {
  addressInputRef.value?.focus()
  addressInputRef.value?.select()
}

defineExpose({ focusAddress })

onBeforeUnmount(() => {
  for (const cleanup of cleanupMap.values()) {
    cleanup()
  }
  cleanupMap.clear()
  webviewMap.clear()
})
</script>

<template>
  <div class="flex h-full w-full flex-col overflow-hidden">
    <!-- 顶部标签栏（可拖动） -->
    <div
      class="app-drag flex items-center justify-between gap-2 border-b px-3 pt-2.5 pb-1.5"
      :class="
        props.isLightTheme
          ? 'bg-white/75 border-slate-200/80 text-slate-800'
          : 'bg-slate-950/60 border-white/10 text-white'
      "
    >
      <!-- 左：返回桌面首页 + 标签页列表 -->
      <div class="app-no-drag flex min-w-0 flex-1 items-center gap-1.5">
        <button
          type="button"
          :title="t('browser.homeTitle')"
          :aria-label="t('browser.homeTitle')"
          class="flex shrink-0 items-center justify-center rounded-xl border p-1.5 transition active:scale-95"
          :class="
            props.isLightTheme
              ? 'bg-white/80 border-slate-300/80 text-slate-700 hover:bg-white'
              : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
          "
          @click="emit('goHome')"
        >
          <Home class="h-4 w-4" />
        </button>

        <div class="launchpad-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <div
            v-for="tab in props.tabs"
            :key="tab.id"
            class="group flex max-w-[200px] min-w-[110px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition"
            :class="
              tab.id === props.activeTabId
                ? props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900 shadow-sm'
                  : 'bg-white/20 border-white/25 text-white shadow-sm'
                : props.isLightTheme
                  ? 'border-transparent text-slate-600 hover:bg-white/50'
                  : 'border-transparent text-slate-300 hover:bg-white/10'
            "
            :title="tab.title || tab.url"
            @click="emit('selectTab', tab.id)"
            @auxclick.middle.prevent="emit('closeTab', tab.id)"
          >
            <Loader2 v-if="tab.loading" class="h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
            <img
              v-else-if="tab.favicon"
              :src="tab.favicon"
              alt=""
              class="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
              @error="($event.target as HTMLImageElement).style.display = 'none'"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-65" />

            <span class="min-w-0 flex-1 truncate font-medium">
              {{ tab.title || tab.url }}
            </span>

            <button
              type="button"
              :title="t('browser.closeTab')"
              class="shrink-0 rounded p-0.5 opacity-60 transition hover:bg-white/20 hover:opacity-100"
              @click.stop="emit('closeTab', tab.id)"
            >
              <X class="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            :title="t('browser.newTab')"
            class="shrink-0 rounded-xl p-1.5 transition hover:bg-white/15"
            @click="emit('newTab')"
          >
            <Plus class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- 右：启动台、设置、窗口控制 -->
      <div class="app-no-drag flex shrink-0 items-center gap-1">
        <button
          type="button"
          :title="t('browser.launchpadTitle')"
          :aria-label="t('browser.launchpadTitle')"
          class="rounded-xl border p-1.5 transition active:scale-95"
          :class="
            props.isLightTheme
              ? 'bg-white/80 border-slate-300/80 text-slate-700 hover:bg-white'
              : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
          "
          @click="emit('openLaunchpad')"
        >
          <LayoutGrid class="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          :title="t('browser.settingsTitle')"
          :aria-label="t('browser.settingsTitle')"
          class="rounded-xl border p-1.5 transition active:scale-95"
          :class="
            props.isLightTheme
              ? 'bg-white/80 border-slate-300/80 text-slate-700 hover:bg-white'
              : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
          "
          @click="emit('openSettings')"
        >
          <Settings class="h-3.5 w-3.5" />
        </button>

        <div class="mx-1 h-4 w-px bg-current opacity-15" />

        <button
          type="button"
          :title="t('window.minimize')"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="emit('minimizeWindow')"
        >
          <Minus class="h-4 w-4" />
        </button>

        <button
          type="button"
          :title="props.isMaximized ? t('window.restore') : t('window.maximize')"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="emit('toggleMaximize')"
        >
          <Minimize2 v-if="props.isMaximized" class="h-4 w-4" />
          <Maximize2 v-else class="h-4 w-4" />
        </button>

        <button
          type="button"
          :title="t('window.hideToTrayShort')"
          class="rounded-lg p-1.5 transition hover:bg-rose-500/80 hover:text-white"
          @click="emit('hideWindow')"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- 第二排：浏览器导航与地址栏 -->
    <div
      class="flex items-center gap-2 border-b px-3 py-2"
      :class="
        props.isLightTheme
          ? 'bg-white/85 border-slate-200/80 text-slate-800'
          : 'bg-slate-900/75 border-white/10 text-white'
      "
    >
      <div class="flex items-center gap-1">
        <button
          type="button"
          :title="t('browser.back')"
          :disabled="!activeTab?.canGoBack"
          class="rounded-lg p-1.5 transition hover:bg-white/15 disabled:opacity-30"
          @click="goBack"
        >
          <ArrowLeft class="h-4 w-4" />
        </button>

        <button
          type="button"
          :title="t('browser.forward')"
          :disabled="!activeTab?.canGoForward"
          class="rounded-lg p-1.5 transition hover:bg-white/15 disabled:opacity-30"
          @click="goForward"
        >
          <ArrowRight class="h-4 w-4" />
        </button>

        <button
          type="button"
          :title="activeTab?.loading ? t('browser.stop') : t('browser.reload')"
          :disabled="!activeTab"
          class="rounded-lg p-1.5 transition hover:bg-white/15 disabled:opacity-30"
          @click="reloadOrStop"
        >
          <X v-if="activeTab?.loading" class="h-4 w-4" />
          <RotateCw v-else class="h-4 w-4" />
        </button>
      </div>

      <form class="flex-1" @submit.prevent="navigateAddressBar">
        <input
          ref="addressInputRef"
          v-model="addressInput"
          type="text"
          :placeholder="t('browser.addressPlaceholder')"
          class="w-full rounded-xl border px-3.5 py-1.5 text-xs outline-none transition focus:ring-2 focus:ring-sky-500/45"
          :class="
            props.isLightTheme
              ? 'bg-slate-100/90 border-slate-300/80 text-slate-900'
              : 'bg-white/10 border-white/15 text-white'
          "
          @focus="addressFocused = true; ($event.target as HTMLInputElement).select()"
          @blur="addressFocused = false"
        />
      </form>

      <button
        type="button"
        :title="t('browser.openExternalTitle')"
        :aria-label="t('browser.openExternalTitle')"
        :disabled="!activeTab?.url"
        class="flex shrink-0 items-center justify-center rounded-xl border p-1.5 transition hover:bg-white/15 disabled:opacity-35"
        :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
        @click="activeTab?.url && emit('openExternal', activeTab.url)"
      >
        <ExternalLink class="h-4 w-4" />
      </button>
    </div>

    <!-- 主体多标签 <webview> 容器 -->
    <div class="relative flex-1 overflow-hidden bg-white">
      <div
        v-if="props.tabs.length === 0"
        class="flex h-full flex-col items-center justify-center gap-3 bg-slate-900 text-slate-300"
      >
        <p class="text-sm">{{ t('browser.emptyTabs') }}</p>
        <button
          type="button"
          class="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400"
          @click="emit('goHome')"
        >
          {{ t('browser.backHome') }}
        </button>
      </div>

      <webview
        v-for="tab in props.tabs"
        :key="tab.id"
        :ref="(el) => setWebviewRef(tab.id, el)"
        :src="tab.initialUrl"
        partition="persist:workbench-browser"
        allowpopups
        class="absolute inset-0 h-full w-full"
        :class="
          tab.id === props.activeTabId
            ? 'visible opacity-100 z-10'
            : 'invisible opacity-0 pointer-events-none z-0'
        "
      />
    </div>
  </div>
</template>
