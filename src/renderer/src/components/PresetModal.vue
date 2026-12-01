<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { X } from 'lucide-vue-next'
import type { AppItem, BookmarkNode, LaunchPreset } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import { flattenBookmarkUrls } from '@/utils/favicon'

const { t } = useI18n()

const PRESET_COLOR_VALUES = [
  'from-sky-500 to-blue-600',
  'from-violet-500 to-purple-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600'
] as const

const presetColors = computed(() => [
  { label: t('presetModal.colors.sky'), value: PRESET_COLOR_VALUES[0] },
  { label: t('presetModal.colors.violet'), value: PRESET_COLOR_VALUES[1] },
  { label: t('presetModal.colors.emerald'), value: PRESET_COLOR_VALUES[2] },
  { label: t('presetModal.colors.amber'), value: PRESET_COLOR_VALUES[3] },
  { label: t('presetModal.colors.rose'), value: PRESET_COLOR_VALUES[4] }
])

const props = defineProps<{
  open: boolean
  editingPreset: LaunchPreset | null
  apps: AppItem[]
  bookmarks: BookmarkNode[]
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [
    payload: {
      id?: string
      name: string
      color: string
      appIds: string[]
      urls: string[]
    }
  ]
}>()

const form = reactive({
  name: '',
  color: PRESET_COLOR_VALUES[0] as string,
  appIds: [] as string[],
  customUrlsText: ''
})

const bookmarkUrlChoices = computed(() => flattenBookmarkUrls(props.bookmarks).slice(0, 60))

watch(
  () => [props.open, props.editingPreset] as const,
  ([isOpen, preset]) => {
    if (!isOpen) return
    if (preset) {
      form.name = preset.name
      form.color = preset.color || PRESET_COLOR_VALUES[0]
      form.appIds = [...preset.appIds]
      form.customUrlsText = preset.urls.join('\n')
    } else {
      form.name = ''
      form.color = PRESET_COLOR_VALUES[0]
      form.appIds = []
      form.customUrlsText = ''
    }
  },
  { immediate: true }
)

function toggleApp(appId: string): void {
  if (form.appIds.includes(appId)) {
    form.appIds = form.appIds.filter((id) => id !== appId)
  } else {
    form.appIds.push(appId)
  }
}

function appendBookmarkUrl(url?: string): void {
  if (!url) return
  const lines = form.customUrlsText
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (!lines.includes(url)) {
    lines.push(url)
    form.customUrlsText = lines.join('\n')
  }
}

function handleSubmit(): void {
  const urls = Array.from(
    new Set(
      form.customUrlsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    )
  )
  emit('save', {
    id: props.editingPreset?.id,
    name: form.name,
    color: form.color,
    appIds: [...form.appIds],
    urls
  })
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('close')"
  >
    <form
      class="animate-pop-in flex max-h-[86vh] w-full max-w-2xl flex-col rounded-3xl border p-6 shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
      "
      @submit.prevent="handleSubmit"
    >
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-base font-semibold">
          {{ props.editingPreset ? t('presetModal.editTitle') : t('presetModal.addTitle') }}
        </h2>
        <button
          type="button"
          :title="t('common.close')"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="emit('close')"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="launchpad-scroll flex-1 space-y-4 overflow-y-auto pr-1">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('presetModal.nameLabel') }}</label>
            <input
              v-model="form.name"
              type="text"
              required
              :placeholder="t('presetModal.namePlaceholder')"
              class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white/5 border-white/15 text-white'
              "
            />
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('presetModal.colorLabel') }}</label>
            <div class="flex items-center gap-2 pt-1.5">
              <button
                v-for="c in presetColors"
                :key="c.value"
                type="button"
                :title="c.label"
                class="h-7 w-7 rounded-full bg-gradient-to-br transition"
                :class="[
                  c.value,
                  form.color === c.value ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                ]"
                @click="form.color = c.value"
              />
            </div>
          </div>
        </div>

        <!-- 勾选本地工具 -->
        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">
            {{ t('presetModal.appsLabel', { count: form.appIds.length }) }}
          </label>
          <div
            v-if="props.apps.length === 0"
            class="rounded-xl border border-dashed p-3 text-xs opacity-60"
          >
            {{ t('presetModal.noAppsHint') }}
          </div>
          <div v-else class="flex flex-wrap gap-2">
            <button
              v-for="app in props.apps"
              :key="app.id"
              type="button"
              class="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition"
              :class="
                form.appIds.includes(app.id)
                  ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                  : props.isLightTheme
                    ? 'border-slate-300 bg-slate-50'
                    : 'border-white/15 bg-white/5'
              "
              @click="toggleApp(app.id)"
            >
              <img v-if="app.iconDataUrl" :src="app.iconDataUrl" alt="" class="h-4 w-4" />
              <span>{{ app.name }}</span>
            </button>
          </div>
        </div>

        <!-- 网址列表与快捷点选 -->
        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">
            {{ t('presetModal.urlsLabel') }}
          </label>
          <textarea
            v-model="form.customUrlsText"
            rows="4"
            placeholder="https://github.com&#10;http://localhost:8080"
            class="w-full rounded-xl border p-3 text-xs outline-none focus:ring-2 focus:ring-sky-500/50"
            :class="
              props.isLightTheme
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-white/5 border-white/15 text-white'
            "
          />

          <div v-if="bookmarkUrlChoices.length > 0" class="mt-2">
            <div class="mb-1 text-[11px] opacity-65">{{ t('presetModal.quickAppend') }}</div>
            <div class="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              <button
                v-for="item in bookmarkUrlChoices"
                :key="item.node.id"
                type="button"
                class="rounded-lg border px-2 py-0.5 text-[11px] opacity-80 transition hover:opacity-100 hover:border-sky-400"
                :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
                @click="appendBookmarkUrl(item.node.url)"
              >
                + {{ item.node.title }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-2.5">
        <button
          type="button"
          class="rounded-xl px-4 py-2 text-xs font-medium opacity-75 transition hover:opacity-100"
          @click="emit('close')"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="submit"
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
        >
          {{ t('common.save') }}
        </button>
      </div>
    </form>
  </div>
</template>
