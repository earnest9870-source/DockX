<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, FolderPlus, Plus, X } from 'lucide-vue-next'
import type { BookmarkNode, IconSizeMode } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import BookmarkCard from './BookmarkCard.vue'

const { t } = useI18n()

const props = defineProps<{
  rootFolder: BookmarkNode | null
  allBookmarks: BookmarkNode[]
  iconSize: IconSizeMode
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
  openUrl: [node: BookmarkNode]
  addBookmarkInFolder: [folderId: string]
  addSubFolderInFolder: [folderId: string]
  contextmenu: [event: MouseEvent, node: BookmarkNode]
}>()

const folderPathIds = ref<string[]>([])

watch(
  () => props.rootFolder?.id,
  (id) => {
    folderPathIds.value = id ? [id] : []
  },
  { immediate: true }
)

function findFolderById(tree: BookmarkNode[], id: string): BookmarkNode | null {
  for (const node of tree) {
    if (node.id === id && node.type === 'folder') {
      return node
    }
    if (node.type === 'folder' && node.children) {
      const hit = findFolderById(node.children, id)
      if (hit) return hit
    }
  }
  return null
}

const breadcrumbFolders = computed(() => {
  const list: BookmarkNode[] = []
  for (const id of folderPathIds.value) {
    const found = findFolderById(props.allBookmarks, id)
    if (found) {
      list.push(found)
    }
  }
  return list
})

const currentFolder = computed(() => {
  if (breadcrumbFolders.value.length === 0) {
    return null
  }
  return breadcrumbFolders.value[breadcrumbFolders.value.length - 1]
})

function enterSubFolder(node: BookmarkNode): void {
  if (node.type === 'folder') {
    folderPathIds.value = [...folderPathIds.value, node.id]
  }
}

function jumpToBreadcrumb(index: number): void {
  folderPathIds.value = folderPathIds.value.slice(0, index + 1)
}
</script>

<template>
  <div
    v-if="currentFolder"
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
        class="flex items-center justify-between border-b px-6 py-4"
        :class="props.isLightTheme ? 'border-slate-200/80' : 'border-white/10'"
      >
        <div class="flex flex-wrap items-center gap-1.5 text-base font-semibold">
          <template v-for="(folder, idx) in breadcrumbFolders" :key="folder.id">
            <ChevronRight v-if="idx > 0" class="h-4 w-4 opacity-50" />
            <button
              type="button"
              class="rounded-lg px-2 py-0.5 transition"
              :class="
                idx === breadcrumbFolders.length - 1
                  ? 'text-sky-400'
                  : 'opacity-70 hover:opacity-100 hover:bg-white/10'
              "
              @click="jumpToBreadcrumb(idx)"
            >
              {{ folder.title }}
            </button>
          </template>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :title="t('folderModal.addUrlTitle')"
            :aria-label="t('folderModal.addUrlTitle')"
            class="flex items-center justify-center rounded-xl border p-1.5 transition hover:bg-white/15"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
            @click="emit('addBookmarkInFolder', currentFolder.id)"
          >
            <Plus class="h-4 w-4" />
          </button>

          <button
            type="button"
            :title="t('folderModal.addSubFolderTitle')"
            :aria-label="t('folderModal.addSubFolderTitle')"
            class="flex items-center justify-center rounded-xl border p-1.5 transition hover:bg-white/15"
            :class="props.isLightTheme ? 'border-slate-300' : 'border-white/15'"
            @click="emit('addSubFolderInFolder', currentFolder.id)"
          >
            <FolderPlus class="h-4 w-4" />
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
          v-if="!currentFolder.children || currentFolder.children.length === 0"
          class="flex flex-col items-center justify-center py-14 text-sm opacity-65"
        >
          <p>{{ t('folderModal.empty') }}</p>
        </div>

        <div
          v-else
          class="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
        >
          <BookmarkCard
            v-for="child in currentFolder.children"
            :key="child.id"
            :node="child"
            :icon-size="props.iconSize"
            :is-light-theme="props.isLightTheme"
            @open-url="emit('openUrl', $event)"
            @open-folder="enterSubFolder($event)"
            @contextmenu="(e, n) => emit('contextmenu', e, n)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
