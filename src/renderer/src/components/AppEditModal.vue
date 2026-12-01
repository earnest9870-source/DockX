<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { FolderOpen, X } from 'lucide-vue-next'
import type { AppItem } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import {
  ALL_CATEGORY_KEY,
  DEFAULT_CATEGORY_KEY,
  normalizeCategoryKey
} from '@/stores/workbench'

const props = defineProps<{
  open: boolean
  editingApp: AppItem | null
  existingCategories: string[]
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [
    payload: {
      id?: string
      name: string
      targetPath: string
      args?: string
      workingDir?: string
      iconDataUrl?: string
      category: string
    }
  ]
}>()

const { t } = useI18n()

const form = reactive({
  name: '',
  targetPath: '',
  args: '',
  workingDir: '',
  iconDataUrl: '' as string | undefined,
  category: ''
})

const submitting = ref(false)

const datalistCategories = computed(() =>
  props.existingCategories
    .filter((cat) => cat !== ALL_CATEGORY_KEY)
    .map((cat) => (cat === DEFAULT_CATEGORY_KEY ? t('common.defaultCategory') : cat))
)

function toDisplayCategory(raw?: string): string {
  const key = normalizeCategoryKey(raw)
  return key === DEFAULT_CATEGORY_KEY ? t('common.defaultCategory') : key
}

watch(
  () => [props.open, props.editingApp] as const,
  ([isOpen, app]) => {
    if (!isOpen) return
    if (app) {
      form.name = app.name
      form.targetPath = app.targetPath
      form.args = app.args || ''
      form.workingDir = app.workingDir || ''
      form.iconDataUrl = app.iconDataUrl
      form.category = toDisplayCategory(app.category)
    } else {
      form.name = ''
      form.targetPath = ''
      form.args = ''
      form.workingDir = ''
      form.iconDataUrl = undefined
      form.category = t('common.defaultCategory')
    }
  },
  { immediate: true }
)

async function pickExecutable(): Promise<void> {
  const res = await window.workbenchApi.pickLocalFiles()
  if (!res.ok || res.data.length === 0) {
    return
  }
  const first = res.data[0]
  if (!form.name.trim()) {
    form.name = first.name
  }
  form.targetPath = first.targetPath
  form.args = first.args || ''
  form.workingDir = first.workingDir || ''
  form.iconDataUrl = first.iconDataUrl
}

async function handleSubmit(): Promise<void> {
  submitting.value = true
  try {
    const trimmedCategory = form.category.trim()
    const normalizedCategory =
      !trimmedCategory || trimmedCategory === t('common.defaultCategory')
        ? DEFAULT_CATEGORY_KEY
        : normalizeCategoryKey(trimmedCategory)
    emit('save', {
      id: props.editingApp?.id,
      name: form.name,
      targetPath: form.targetPath,
      args: form.args,
      workingDir: form.workingDir,
      iconDataUrl: form.iconDataUrl,
      category: normalizedCategory
    })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('close')"
  >
    <form
      class="animate-pop-in w-full max-w-lg rounded-3xl border p-6 shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
      "
      @submit.prevent="handleSubmit"
    >
      <div class="mb-5 flex items-center justify-between">
        <h2 class="text-base font-semibold">
          {{ props.editingApp ? t('appModal.editTitle') : t('appModal.addTitle') }}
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

      <div class="space-y-4">
        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('appModal.nameLabel') }}</label>
          <input
            v-model="form.name"
            type="text"
            required
            :placeholder="t('appModal.namePlaceholder')"
            class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
            :class="
              props.isLightTheme
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-white/5 border-white/15 text-white'
            "
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">
            {{ t('appModal.pathLabel') }}
          </label>
          <div class="flex gap-2">
            <input
              v-model="form.targetPath"
              type="text"
              required
              placeholder="C:\Program Files\...\app.exe"
              class="flex-1 rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white/5 border-white/15 text-white'
              "
            />
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-sky-500/20"
              :class="
                props.isLightTheme
                  ? 'border-slate-300 bg-slate-50 text-slate-700'
                  : 'border-white/15 bg-white/10 text-white'
              "
              @click="pickExecutable"
            >
              <FolderOpen class="h-4 w-4" />
              <span>{{ t('common.browse') }}</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('appModal.categoryLabel') }}</label>
            <input
              v-model="form.category"
              list="workbench-app-categories"
              type="text"
              :placeholder="t('common.defaultCategory')"
              class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white/5 border-white/15 text-white'
              "
            />
            <datalist id="workbench-app-categories">
              <option
                v-for="cat in datalistCategories"
                :key="cat"
                :value="cat"
              />
            </datalist>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('appModal.argsLabel') }}</label>
            <input
              v-model="form.args"
              type="text"
              :placeholder="t('appModal.argsPlaceholder')"
              class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white/5 border-white/15 text-white'
              "
            />
          </div>
        </div>
      </div>

      <div class="mt-6 flex justify-end gap-2.5">
        <button
          type="button"
          class="rounded-xl px-4 py-2 text-xs font-medium opacity-75 transition hover:opacity-100"
          @click="emit('close')"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="submit"
          :disabled="submitting"
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
        >
          {{ t('common.save') }}
        </button>
      </div>
    </form>
  </div>
</template>
