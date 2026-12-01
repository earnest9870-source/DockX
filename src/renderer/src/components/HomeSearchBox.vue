<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, Globe, Search, X } from 'lucide-vue-next'
import type { SearchEngineId } from '@shared/types'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{
  engine: SearchEngineId
  isLightTheme: boolean
  openTabCount: number
}>()

const emit = defineEmits<{
  'update:engine': [value: SearchEngineId]
  search: [query: string, engine: SearchEngineId]
  resumeBrowser: []
}>()

const { locale, t } = useI18n()

const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const now = ref(new Date())
let clockTimer: ReturnType<typeof setInterval> | null = null

const timeText = computed(() => {
  const h = String(now.value.getHours()).padStart(2, '0')
  const m = String(now.value.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
})

const dateText = computed(() => {
  const options: Intl.DateTimeFormatOptions =
    locale.value === 'zh-CN'
      ? { month: 'long', day: 'numeric', weekday: 'long' }
      : { weekday: 'short', month: 'short', day: 'numeric' }
  return new Intl.DateTimeFormat(locale.value, options).format(now.value)
})

function switchEngine(next: SearchEngineId): void {
  emit('update:engine', next)
  inputRef.value?.focus()
}

function toggleEngineByTab(e: KeyboardEvent): void {
  e.preventDefault()
  const next: SearchEngineId = props.engine === 'baidu' ? 'google' : 'baidu'
  switchEngine(next)
}

function submitSearch(): void {
  emit('search', query.value, props.engine)
}

function focusInput(): void {
  inputRef.value?.focus()
  inputRef.value?.select()
}

defineExpose({ focusInput })

onMounted(() => {
  clockTimer = setInterval(() => {
    now.value = new Date()
  }, 15000)
})

onBeforeUnmount(() => {
  if (clockTimer) {
    clearInterval(clockTimer)
    clockTimer = null
  }
})
</script>

<template>
  <div class="flex flex-1 flex-col items-center justify-center px-6 pb-28">
    <!-- 简洁时钟 -->
    <div class="mb-7 select-none text-center">
      <div
        class="text-6xl font-light tracking-tight sm:text-7xl"
        :class="props.isLightTheme ? 'text-slate-800/90' : 'text-white/95 drop-shadow'"
      >
        {{ timeText }}
      </div>
      <div
        class="mt-1.5 text-sm font-medium tracking-wide"
        :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-300/85'"
      >
        {{ dateText }}
      </div>
    </div>

    <!-- 居中毛玻璃搜索引擎盒 -->
    <form class="w-full max-w-2xl" @submit.prevent="submitSearch">
      <div
        class="flex items-center gap-2 rounded-[26px] border p-2 shadow-glass backdrop-blur-sm transition-colors focus-within:ring-2"
        :class="
          props.isLightTheme
            ? 'bg-white/90 border-slate-300/80 text-slate-900 focus-within:ring-sky-400/50'
            : 'bg-slate-900/55 border-white/20 text-white focus-within:bg-slate-900/65 focus-within:ring-sky-400/45'
        "
      >
        <!-- 百度 / Google 纯图标切换胶囊 -->
        <div
          class="flex shrink-0 items-center gap-1 rounded-2xl p-1"
          :class="props.isLightTheme ? 'bg-slate-200/70' : 'bg-black/25'"
        >
          <button
            type="button"
            :title="t('home.switchToBaidu')"
            :aria-label="t('home.switchToBaidu')"
            class="flex h-8 w-8 items-center justify-center rounded-xl transition"
            :class="
              props.engine === 'baidu'
                ? 'bg-sky-500 text-white shadow'
                : props.isLightTheme
                  ? 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
            "
            @click="switchEngine('baidu')"
          >
            <!-- 百度熊掌矢量图标 -->
            <svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true">
              <ellipse cx="6.2" cy="8.2" rx="1.75" ry="2.25" transform="rotate(-14 6.2 8.2)" />
              <ellipse cx="10.1" cy="5.4" rx="1.7" ry="2.2" transform="rotate(-5 10.1 5.4)" />
              <ellipse cx="14.2" cy="5.5" rx="1.7" ry="2.2" transform="rotate(6 14.2 5.5)" />
              <ellipse cx="17.8" cy="8.4" rx="1.75" ry="2.2" transform="rotate(16 17.8 8.4)" />
              <path
                d="M12 10.2c-3.15 0-5.85 2.4-6.2 5.4-.28 2.4 1.35 4.2 3.55 4.2 1.05 0 1.9-.38 2.65-.38s1.6.38 2.65.38c2.2 0 3.83-1.8 3.55-4.2-.35-3-3.05-5.4-6.2-5.4Z"
              />
            </svg>
          </button>

          <button
            type="button"
            :title="t('home.switchToGoogle')"
            :aria-label="t('home.switchToGoogle')"
            class="flex h-8 w-8 items-center justify-center rounded-xl transition"
            :class="
              props.engine === 'google'
                ? 'bg-white text-slate-900 shadow'
                : props.isLightTheme
                  ? 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
            "
            @click="switchEngine('google')"
          >
            <!-- Google 矢量图标 -->
            <svg viewBox="0 0 24 24" class="h-4 w-4" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M21.6 12.23c0-.72-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.35Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.24-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.75-5.58-4.12H3.07v2.58A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.42 13.92A6 6 0 0 1 6.1 12c0-.66.11-1.3.32-1.92V7.5H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.5l3.35-2.58Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.97 14.7 2 12 2A10 10 0 0 0 3.07 7.5l3.35 2.58C7.2 7.7 9.4 5.96 12 5.96Z"
              />
            </svg>
          </button>
        </div>

        <!-- 输入框 -->
        <div class="flex min-w-0 flex-1 items-center gap-2 pl-1">
          <Search
            class="h-4 w-4 shrink-0"
            :class="props.isLightTheme ? 'text-slate-400' : 'text-slate-300/75'"
          />
          <input
            ref="inputRef"
            v-model="query"
            type="text"
            :placeholder="t('home.searchPlaceholder')"
            class="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            @keydown.tab="toggleEngineByTab"
          />
          <button
            v-if="query"
            type="button"
            :title="t('common.clear')"
            class="rounded-full p-1 transition hover:bg-white/15"
            @click="query = ''"
          >
            <X class="h-3.5 w-3.5 opacity-70" />
          </button>
        </div>

        <!-- 纯箭头提交按钮 -->
        <button
          type="submit"
          :title="query.trim() ? t('home.searchSubmit') : t('home.openEngineHome')"
          :aria-label="query.trim() ? t('home.searchSubmit') : t('home.openEngineHome')"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow transition hover:brightness-110 active:scale-95"
        >
          <ArrowRight class="h-4 w-4" />
        </button>
      </div>
    </form>

    <!-- 快捷提示与返回浏览器入口 -->
    <div class="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
      <span :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-300/70'">
        <kbd class="rounded bg-white/15 px-1.5 py-0.5 font-mono">Tab</kbd>
        {{ t('home.tabSwitchHint') }}
      </span>

      <button
        v-if="props.openTabCount > 0"
        type="button"
        :title="t('home.resumeBrowserTitle', { count: props.openTabCount })"
        class="flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition hover:scale-105 active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/75 border-slate-300 text-sky-600 hover:bg-white'
            : 'bg-sky-500/20 border-sky-400/40 text-sky-300 hover:bg-sky-500/30'
        "
        @click="emit('resumeBrowser')"
      >
        <Globe class="h-3.5 w-3.5" />
        <span>{{ t('home.resumeBrowser', { count: props.openTabCount }) }}</span>
      </button>
    </div>
  </div>
</template>
