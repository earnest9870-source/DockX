<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Folder, Globe, Search, X } from 'lucide-vue-next'
import type { AppItem, BookmarkNode, DockShortcutItem } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import { fuzzyMatchText } from '@/utils/favicon'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  apps: AppItem[]
  bookmarks: BookmarkNode[]
  dockItems: DockShortcutItem[]
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  togglePin: [kind: 'app' | 'bookmark', refId: string]
}>()

const query = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      query.value = ''
    }
  }
)

const pinnedKeys = computed(
  () => new Set(props.dockItems.map((item) => `${item.kind}:${item.refId}`))
)

const filteredApps = computed(() =>
  props.apps.filter((app) => fuzzyMatchText(query.value, app.name, app.category, app.targetPath))
)

const filteredBookmarks = computed(() =>
  props.bookmarks.filter((node) => fuzzyMatchText(query.value, node.title, node.url))
)
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('close')"
  >
    <div
      class="animate-pop-in flex max-h-[82vh] w-full max-w-2xl flex-col rounded-3xl border p-6 shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
      "
    >
      <div class="mb-4 flex items-center justify-between">
        <div>
          <h2 class="text-base font-semibold">{{ t('dockManager.title') }}</h2>
          <p class="mt-0.5 text-xs opacity-65">
            {{ t('dockManager.subtitle') }}
          </p>
        </div>
        <button
          type="button"
          :title="t('common.close')"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="emit('close')"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        class="mb-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
        :class="
          props.isLightTheme
            ? 'bg-slate-50 border-slate-300'
            : 'bg-white/5 border-white/15'
        "
      >
        <Search class="h-4 w-4 opacity-55" />
        <input
          v-model="query"
          type="text"
          :placeholder="t('dockManager.searchPlaceholder')"
          class="w-full bg-transparent outline-none"
        />
        <button
          v-if="query"
          type="button"
          :title="t('common.clear')"
          class="rounded p-0.5 opacity-60 hover:opacity-100"
          @click="query = ''"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <div class="launchpad-scroll flex-1 space-y-5 overflow-y-auto pr-1">
        <section>
          <div class="mb-2 text-xs font-semibold uppercase tracking-wider opacity-60">
            {{ t('dockManager.appsSection') }} ({{ filteredApps.length }})
          </div>
          <div
            v-if="filteredApps.length === 0"
            class="rounded-2xl border border-dashed py-6 text-center text-xs opacity-60"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
          >
            {{ t('dockManager.emptyApps') }}
          </div>
          <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              v-for="app in filteredApps"
              :key="app.id"
              type="button"
              class="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs transition"
              :class="
                pinnedKeys.has(`app:${app.id}`)
                  ? 'border-sky-500/60 bg-sky-500/15'
                  : props.isLightTheme
                    ? 'border-slate-200 hover:bg-slate-100'
                    : 'border-white/10 hover:bg-white/10'
              "
              @click="emit('togglePin', 'app', app.id)"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <Folder v-if="app.isDirectory" class="h-4 w-4 shrink-0 text-amber-400" />
                <img
                  v-else-if="app.iconDataUrl"
                  :src="app.iconDataUrl"
                  alt=""
                  class="h-4 w-4 shrink-0 object-contain"
                />
                <span class="truncate font-medium">{{ app.name }}</span>
              </div>
              <span
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                :class="
                  pinnedKeys.has(`app:${app.id}`)
                    ? 'border-sky-500 bg-sky-500 text-white'
                    : props.isLightTheme
                      ? 'border-slate-300'
                      : 'border-white/25'
                "
              >
                <Check v-if="pinnedKeys.has(`app:${app.id}`)" class="h-3 w-3" />
              </span>
            </button>
          </div>
        </section>

        <section>
          <div class="mb-2 text-xs font-semibold uppercase tracking-wider opacity-60">
            {{ t('dockManager.bookmarksSection') }} ({{ filteredBookmarks.length }})
          </div>
          <div
            v-if="filteredBookmarks.length === 0"
            class="rounded-2xl border border-dashed py-6 text-center text-xs opacity-60"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
          >
            {{ t('dockManager.emptyBookmarks') }}
          </div>
          <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              v-for="node in filteredBookmarks"
              :key="node.id"
              type="button"
              class="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs transition"
              :class="
                pinnedKeys.has(`bookmark:${node.id}`)
                  ? 'border-sky-500/60 bg-sky-500/15'
                  : props.isLightTheme
                    ? 'border-slate-200 hover:bg-slate-100'
                    : 'border-white/10 hover:bg-white/10'
              "
              @click="emit('togglePin', 'bookmark', node.id)"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <Folder v-if="node.type === 'folder'" class="h-4 w-4 shrink-0 text-amber-400" />
                <img
                  v-else-if="node.faviconUrl"
                  :src="node.faviconUrl"
                  alt=""
                  class="h-4 w-4 shrink-0 rounded-sm object-contain"
                  @error="($event.target as HTMLImageElement).style.display = 'none'"
                />
                <Globe v-else class="h-4 w-4 shrink-0 text-sky-400" />
                <span class="truncate font-medium">{{ node.title }}</span>
              </div>
              <span
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                :class="
                  pinnedKeys.has(`bookmark:${node.id}`)
                    ? 'border-sky-500 bg-sky-500 text-white'
                    : props.isLightTheme
                      ? 'border-slate-300'
                      : 'border-white/25'
                "
              >
                <Check v-if="pinnedKeys.has(`bookmark:${node.id}`)" class="h-3 w-3" />
              </span>
            </button>
          </div>
        </section>
      </div>

      <div class="mt-5 flex justify-end border-t pt-4" :class="props.isLightTheme ? 'border-slate-200' : 'border-white/10'">
        <button
          type="button"
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
          @click="emit('close')"
        >
          {{ t('common.done') }}
        </button>
      </div>
    </div>
  </div>
</template>
