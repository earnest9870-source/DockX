<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { FolderOpen, X } from 'lucide-vue-next'
import type { AppItem } from '@shared/types'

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

const form = reactive({
  name: '',
  targetPath: '',
  args: '',
  workingDir: '',
  iconDataUrl: '' as string | undefined,
  category: '常用工具'
})

const submitting = ref(false)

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
      form.category = app.category || '常用工具'
    } else {
      form.name = ''
      form.targetPath = ''
      form.args = ''
      form.workingDir = ''
      form.iconDataUrl = undefined
      form.category = '常用工具'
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
    emit('save', {
      id: props.editingApp?.id,
      name: form.name,
      targetPath: form.targetPath,
      args: form.args,
      workingDir: form.workingDir,
      iconDataUrl: form.iconDataUrl,
      category: form.category
    })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <form
      class="animate-pop-in w-full max-w-lg rounded-3xl border p-6 shadow-glass backdrop-blur-2xl"
      :class="
        props.isLightTheme
          ? 'bg-white/95 border-slate-200 text-slate-900'
          : 'bg-slate-900/90 border-white/15 text-white'
      "
      @submit.prevent="handleSubmit"
    >
      <div class="mb-5 flex items-center justify-between">
        <h2 class="text-base font-semibold">
          {{ props.editingApp ? '编辑本地工具' : '添加本地工具' }}
        </h2>
        <button
          type="button"
          class="rounded-lg p-1.5 transition hover:bg-white/15"
          @click="emit('close')"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="space-y-4">
        <div>
          <label class="mb-1.5 block text-xs font-medium opacity-80">名称 *</label>
          <input
            v-model="form.name"
            type="text"
            required
            placeholder="例如：VS Code / 微信 / 打印代理"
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
            目标路径（.exe / .lnk / 文件夹）*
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
              <span>浏览</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">所属分组</label>
            <input
              v-model="form.category"
              list="workbench-app-categories"
              type="text"
              placeholder="常用工具"
              class="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/50"
              :class="
                props.isLightTheme
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white/5 border-white/15 text-white'
              "
            />
            <datalist id="workbench-app-categories">
              <option
                v-for="cat in props.existingCategories.filter((c) => c !== '全部')"
                :key="cat"
                :value="cat"
              />
            </datalist>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium opacity-80">启动参数（可选）</label>
            <input
              v-model="form.args"
              type="text"
              placeholder="例如：--incognito"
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
          取消
        </button>
        <button
          type="submit"
          :disabled="submitting"
          class="rounded-xl bg-sky-500 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400 active:scale-95"
        >
          保存
        </button>
      </div>
    </form>
  </div>
</template>
