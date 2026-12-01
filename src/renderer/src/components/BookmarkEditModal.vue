<script setup lang="ts">
import { reactive, watch } from 'vue'
import { X } from 'lucide-vue-next'
import type { BookmarkNode } from '@shared/types'
import { useI18n } from '@/composables/useI18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  editingNode: BookmarkNode | null
  defaultType: 'folder' | 'url'
  parentFolderId: string | null
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [
    payload: {
      id?: string
      parentFolderId?: string | null
      title: string
      type: 'folder' | 'url'
      url?: string
    }
  ]
}>()

const form = reactive({
  title: '',
  type: 'url' as 'folder' | 'url',
  url: ''
})

watch(
  () => [props.open, props.editingNode, props.defaultType] as const,
  ([isOpen, node, fallbackType]) => {
    if (!isOpen) return
    if (node) {
      form.title = node.title
      form.type = node.type
      form.url = node.url || ''
    } else {
      form.title = ''
      form.type = fallbackType
      form.url = ''
    }
  },
  { immediate: true }
)

function handleSubmit(): void {
  emit('save', {
    id: props.editingNode?.id,
    parentFolderId: props.parentFolderId,
    title: form.title,
    type: form.type,
    url: form.type === 'url' ? form.url : undefined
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
      class="animate-pop-in w-full max-w-md rounded-3xl border p-6 shadow-glass"
      :class="
        props.isLightTheme
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-white'
      "
      @submit.prevent="handleSubmit"
    >
      <div class="mb-5 flex items-center justify-between">
        <h2 class="text-base font-semibold">
          {{ props.editingNode ? t('bookmarkModal.editTitle') : t('bookmarkModal.addTitle') }}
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
        <div v-if="!props.editingNode" class="flex gap-2">
          <button
            type="button"
            class="flex-1 rounded-xl border py-2 text-xs font-medium transition"
            :class="
              form.type === 'url'
                ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                : props.isLightTheme
                  ? 'border-slate-300 opacity-70'
                  : 'border-white/15 opacity-70'
            "
            @click="form.type = 'url'"
          >
            {{ t('bookmarkModal.typeUrl') }}
          </button>
          <button
            type="button"
            class="flex-1 rounded-xl border py-2 text-xs font-medium transition"
            :class="
              form.type === 'folder'
                ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                : props.isLightTheme
                  ? 'border-slate-300 opacity-70'
                  : 'border-white/15 opacity-70'
            "
            @click="form.type = 'folder'"
          >
            {{ t('bookmarkModal.typeFolder') }}
          </button>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('bookmarkModal.nameLabel') }}</label>
          <input
            v-model="form.title"
            type="text"
            required
            :placeholder="form.type === 'folder' ? t('bookmarkModal.folderPlaceholder') : t('bookmarkModal.urlTitlePlaceholder')"
            class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
            :class="
              props.isLightTheme
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-white/5 border-white/15 text-white'
            "
          />
        </div>

        <div v-if="form.type === 'url'">
          <label class="mb-1.5 block text-xs font-medium opacity-80">{{ t('bookmarkModal.urlLabel') }}</label>
          <input
            v-model="form.url"
            type="text"
            required
            placeholder="https://example.com"
            class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
            :class="
              props.isLightTheme
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-white/5 border-white/15 text-white'
            "
          />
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
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
        >
          {{ t('common.save') }}
        </button>
      </div>
    </form>
  </div>
</template>
