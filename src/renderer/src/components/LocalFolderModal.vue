<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  X
} from 'lucide-vue-next'
import type { AppItem, IconSizeMode, LocalDirectoryEntry } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import { useWorkbenchStore } from '@/stores/workbench'
import { fuzzyMatchText, getGradientBySeed, getMonogram } from '@/utils/favicon'

const { t } = useI18n()

interface DirectoryCrumb {
  name: string
  dirPath: string
}

const props = defineProps<{
  rootApp: AppItem | null
  iconSize: IconSizeMode
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  launchEntry: [entry: LocalDirectoryEntry, parentAppId: string]
  openExternal: [dirPath: string]
  entryContextmenu: [event: MouseEvent, entry: LocalDirectoryEntry, openSubDir: () => void]
}>()

const store = useWorkbenchStore()

const breadcrumbs = ref<DirectoryCrumb[]>([])
const entries = ref<LocalDirectoryEntry[]>([])
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const localQuery = ref('')

let requestSeq = 0

const currentCrumb = computed<DirectoryCrumb | null>(() => {
  if (breadcrumbs.value.length === 0) {
    return null
  }
  return breadcrumbs.value[breadcrumbs.value.length - 1]
})

const filteredEntries = computed(() => {
  return entries.value.filter((entry) =>
    fuzzyMatchText(localQuery.value, entry.name, entry.targetPath)
  )
})

const boxSizeClass = computed(() => {
  if (props.iconSize === 'compact') return 'h-14 w-14 rounded-2xl'
  if (props.iconSize === 'large') return 'h-20 w-20 rounded-[24px]'
  return 'h-16 w-16 rounded-[20px]'
})

const imgSizeClass = computed(() => {
  if (props.iconSize === 'compact') return 'h-10 w-10'
  if (props.iconSize === 'large') return 'h-14 w-14'
  return 'h-12 w-12'
})

async function loadDirectory(dirPath: string, forceRefresh = false): Promise<void> {
  const seq = ++requestSeq
  loading.value = true
  errorMessage.value = null
  try {
    const res = await store.listLocalDirectory(dirPath, forceRefresh)
    if (seq !== requestSeq) {
      return
    }
    if (!res.ok) {
      entries.value = []
      errorMessage.value = res.error
      return
    }
    entries.value = res.data.entries
  } catch (err) {
    if (seq !== requestSeq) {
      return
    }
    entries.value = []
    errorMessage.value = err instanceof Error ? err.message : String(err)
  } finally {
    if (seq === requestSeq) {
      loading.value = false
    }
  }
}

watch(
  () => [props.rootApp?.id, props.rootApp?.targetPath] as const,
  ([id, targetPath]) => {
    localQuery.value = ''
    if (!id || !targetPath || !props.rootApp) {
      requestSeq += 1
      breadcrumbs.value = []
      entries.value = []
      errorMessage.value = null
      loading.value = false
      return
    }
    breadcrumbs.value = [{ name: props.rootApp.name, dirPath: targetPath }]
    void loadDirectory(targetPath)
  },
  { immediate: true }
)

function enterSubDirectory(entry: LocalDirectoryEntry): void {
  if (!entry.isDirectory) {
    return
  }
  localQuery.value = ''
  breadcrumbs.value = [...breadcrumbs.value, { name: entry.name, dirPath: entry.targetPath }]
  void loadDirectory(entry.targetPath)
}

function jumpToBreadcrumb(index: number): void {
  if (index < 0 || index >= breadcrumbs.value.length) {
    return
  }
  const target = breadcrumbs.value[index]
  breadcrumbs.value = breadcrumbs.value.slice(0, index + 1)
  localQuery.value = ''
  void loadDirectory(target.dirPath)
}

function handleEntryClick(entry: LocalDirectoryEntry): void {
  if (entry.isDirectory) {
    enterSubDirectory(entry)
    return
  }
  if (props.rootApp) {
    emit('launchEntry', entry, props.rootApp.id)
  }
}

function refreshCurrentDirectory(): void {
  if (!currentCrumb.value || loading.value) {
    return
  }
  void loadDirectory(currentCrumb.value.dirPath, true)
}
</script>

<template>
  <div
    v-if="props.rootApp && currentCrumb"
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-6"
    @click.self="emit('close')"
  >
    <div
      class="animate-pop-in flex max-h-[82vh] w-full max-w-4xl flex-col rounded-3xl border shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
      "
    >
      <!-- 顶栏面包屑与操作 -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"
        :class="props.isLightTheme ? 'border-slate-200/80' : 'border-white/10'"
      >
        <div class="flex min-w-0 flex-wrap items-center gap-1.5 text-base font-semibold">
          <template v-for="(crumb, idx) in breadcrumbs" :key="`${crumb.dirPath}-${idx}`">
            <ChevronRight v-if="idx > 0" class="h-4 w-4 shrink-0 opacity-50" />
            <button
              type="button"
              class="max-w-[220px] truncate rounded-lg px-2 py-0.5 transition"
              :class="
                idx === breadcrumbs.length - 1
                  ? 'text-sky-400'
                  : 'opacity-70 hover:opacity-100 hover:bg-white/10'
              "
              :title="crumb.dirPath"
              @click="jumpToBreadcrumb(idx)"
            >
              {{ crumb.name }}
            </button>
          </template>
          <span
            v-if="!loading && !errorMessage"
            class="ml-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
            :class="
              props.isLightTheme
                ? 'bg-slate-200/80 text-slate-600'
                : 'bg-white/10 text-slate-300'
            "
          >
            {{ t('common.itemsCount', { count: entries.length }) }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <!-- 目录内快速筛选 -->
          <div
            class="flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs"
            :class="
              props.isLightTheme
                ? 'border-slate-300 bg-white/75 text-slate-800'
                : 'border-white/15 bg-white/10 text-white'
            "
          >
            <Search class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <input
              v-model="localQuery"
              type="text"
              :placeholder="t('localFolderModal.filterPlaceholder')"
              class="w-32 bg-transparent text-xs outline-none placeholder:opacity-55 sm:w-40"
            />
            <button
              v-if="localQuery"
              type="button"
              :title="t('common.clear')"
              class="rounded p-0.5 opacity-60 transition hover:opacity-100"
              @click="localQuery = ''"
            >
              <X class="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            :title="t('localFolderModal.refreshTitle')"
            :aria-label="t('localFolderModal.refreshTitle')"
            :disabled="loading"
            class="flex items-center justify-center rounded-xl border p-1.5 transition hover:bg-white/15 disabled:opacity-50"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
            @click="refreshCurrentDirectory"
          >
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          </button>

          <button
            type="button"
            :title="t('localFolderModal.openExternalTitle')"
            :aria-label="t('localFolderModal.openExternalTitle')"
            class="flex items-center justify-center rounded-xl border p-1.5 transition hover:bg-white/15"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
            @click="emit('openExternal', currentCrumb.dirPath)"
          >
            <FolderOpen class="h-4 w-4" />
          </button>

          <button
            type="button"
            :title="t('common.close')"
            class="rounded-xl p-1.5 transition hover:bg-white/15"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- 文件夹网格内容 -->
      <div class="launchpad-scroll flex-1 overflow-y-auto p-6">
        <div
          v-if="loading"
          class="flex flex-col items-center justify-center gap-3 py-16 opacity-75"
        >
          <Loader2 class="h-7 w-7 animate-spin text-sky-400" />
          <p class="text-sm">{{ t('localFolderModal.loading') }}</p>
        </div>

        <div
          v-else-if="errorMessage"
          class="mx-auto my-8 max-w-md rounded-2xl border border-rose-500/35 bg-rose-500/10 p-6 text-center"
        >
          <p class="text-sm font-medium text-rose-300">{{ errorMessage }}</p>
          <button
            type="button"
            class="mt-4 rounded-xl bg-rose-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-400"
            @click="loadDirectory(currentCrumb.dirPath, true)"
          >
            {{ t('common.retry') }}
          </button>
        </div>

        <div
          v-else-if="entries.length === 0"
          class="flex flex-col items-center justify-center py-14 text-sm opacity-65"
        >
          <p>{{ t('localFolderModal.empty') }}</p>
        </div>

        <div
          v-else-if="filteredEntries.length === 0"
          class="flex flex-col items-center justify-center py-14 text-sm opacity-65"
        >
          <p>{{ t('localFolderModal.noMatch', { query: localQuery }) }}</p>
        </div>

        <div
          v-else
          class="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
        >
          <button
            v-for="entry in filteredEntries"
            :key="entry.originalPath"
            type="button"
            class="group flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition-all duration-150 focus:outline-none"
            :class="
              props.isLightTheme
                ? 'hover:bg-white/60 active:scale-95'
                : 'hover:bg-white/10 active:scale-95'
            "
            :title="`${entry.name}\n${entry.targetPath}`"
            @click="handleEntryClick(entry)"
            @contextmenu.prevent="
              emit('entryContextmenu', $event, entry, () => enterSubDirectory(entry))
            "
          >
            <div
              class="relative flex items-center justify-center border shadow-icon will-change-transform transition-transform duration-150 group-hover:scale-105 group-active:scale-95"
              :class="[
                boxSizeClass,
                entry.iconDataUrl
                  ? props.isLightTheme
                    ? 'bg-white/90 border-white/95'
                    : 'bg-white/15 border-white/20'
                  : entry.isDirectory
                    ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-white/25'
                    : `bg-gradient-to-br ${getGradientBySeed(entry.name)} border-white/25`
              ]"
            >
              <img
                v-if="entry.iconDataUrl"
                :src="entry.iconDataUrl"
                :alt="entry.name"
                :class="imgSizeClass"
                class="object-contain pointer-events-none"
              />
              <Folder
                v-else-if="entry.isDirectory"
                class="h-7 w-7 text-white drop-shadow"
              />
              <span v-else class="text-2xl font-bold text-white drop-shadow">
                {{ getMonogram(entry.name) }}
              </span>
            </div>

            <span
              class="w-full truncate px-1 text-xs font-medium leading-tight"
              :class="props.isLightTheme ? 'text-slate-800' : 'text-slate-100'"
            >
              {{ entry.name }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
