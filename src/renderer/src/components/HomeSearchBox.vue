<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, Globe, Search, X } from 'lucide-vue-next'
import type { SearchEngineId } from '@shared/types'
import { SEARCH_ENGINES } from '@/utils/browser'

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

const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const now = ref(new Date())
let clockTimer: ReturnType<typeof setInterval> | null = null

const currentMeta = computed(() => SEARCH_ENGINES[props.engine] ?? SEARCH_ENGINES.baidu)

const timeText = computed(() => {
  const h = String(now.value.getHours()).padStart(2, '0')
  const m = String(now.value.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
})

const dateText = computed(() => {
  const month = now.value.getMonth() + 1
  const day = now.value.getDate()
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  return `${month}月${day}日 ${weekdays[now.value.getDay()]}`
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
        <!-- 百度 / Google 切换胶囊 -->
        <div
          class="flex shrink-0 items-center gap-1 rounded-2xl p-1"
          :class="props.isLightTheme ? 'bg-slate-200/70' : 'bg-black/25'"
        >
          <button
            type="button"
            title="切换为百度搜索"
            class="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition"
            :class="
              props.engine === 'baidu'
                ? 'bg-sky-500 text-white shadow'
                : props.isLightTheme
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
            "
            @click="switchEngine('baidu')"
          >
            <span
              class="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
              :class="
                props.engine === 'baidu'
                  ? 'bg-white/20 text-white'
                  : 'bg-sky-500/20 text-sky-400'
              "
            >
              百
            </span>
            <span>百度</span>
          </button>

          <button
            type="button"
            title="切换为 Google 搜索"
            class="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition"
            :class="
              props.engine === 'google'
                ? 'bg-white text-slate-900 shadow'
                : props.isLightTheme
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
            "
            @click="switchEngine('google')"
          >
            <span
              class="flex h-4 w-4 items-center justify-center rounded-full text-[11px] font-bold"
              :class="
                props.engine === 'google'
                  ? 'bg-gradient-to-br from-blue-500 via-rose-500 to-amber-400 text-white'
                  : 'bg-white/15 text-slate-200'
              "
            >
              G
            </span>
            <span>Google</span>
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
            :placeholder="currentMeta.placeholder"
            class="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            @keydown.tab="toggleEngineByTab"
          />
          <button
            v-if="query"
            type="button"
            title="清空"
            class="rounded-full p-1 transition hover:bg-white/15"
            @click="query = ''"
          >
            <X class="h-3.5 w-3.5 opacity-70" />
          </button>
        </div>

        <!-- 提交按钮 -->
        <button
          type="submit"
          class="flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow transition hover:brightness-110 active:scale-95"
        >
          <span>{{ query.trim() ? '前往' : '打开首页' }}</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>
    </form>

    <!-- 快捷提示与返回浏览器入口 -->
    <div class="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
      <span :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-300/70'">
        按 <kbd class="rounded bg-white/15 px-1.5 py-0.5 font-mono">Tab</kbd> 快速切换 百度 / Google · 支持直接输入域名或 localhost
      </span>

      <button
        v-if="props.openTabCount > 0"
        type="button"
        class="flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition hover:scale-105 active:scale-95"
        :class="
          props.isLightTheme
            ? 'bg-white/75 border-slate-300 text-sky-600 hover:bg-white'
            : 'bg-sky-500/20 border-sky-400/40 text-sky-300 hover:bg-sky-500/30'
        "
        @click="emit('resumeBrowser')"
      >
        <Globe class="h-3.5 w-3.5" />
        <span>回到内置浏览器（{{ props.openTabCount }} 个标签页）</span>
      </button>
    </div>
  </div>
</template>
