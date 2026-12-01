<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Globe } from 'lucide-vue-next'
import type { BookmarkNode, IconSizeMode } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import {
  countBookmarkUrls,
  getGradientBySeed,
  getHostname,
  getMonogram
} from '@/utils/favicon'

const { t } = useI18n()

const props = defineProps<{
  node: BookmarkNode
  iconSize: IconSizeMode
  isLightTheme: boolean
  highlighted?: boolean
  subtitle?: string
}>()

const emit = defineEmits<{
  openUrl: [node: BookmarkNode]
  openFolder: [node: BookmarkNode]
  contextmenu: [event: MouseEvent, node: BookmarkNode]
}>()

const faviconFailed = ref(false)

watch(
  () => props.node.faviconUrl,
  () => {
    faviconFailed.value = false
  }
)

const boxSizeClass = computed(() => {
  if (props.iconSize === 'compact') return 'h-14 w-14 rounded-2xl'
  if (props.iconSize === 'large') return 'h-20 w-20 rounded-[24px]'
  return 'h-16 w-16 rounded-[20px]'
})

const folderCount = computed(() => countBookmarkUrls(props.node))
const folderPreviewItems = computed(() => (props.node.children || []).slice(0, 9))
const gradientClass = computed(() =>
  getGradientBySeed(props.node.title + (props.node.url || ''))
)
const monogram = computed(() => getMonogram(props.node.title, props.node.url))
const hostLabel = computed(() => getHostname(props.node.url))

function handleClick(): void {
  if (props.node.type === 'folder') {
    emit('openFolder', props.node)
  } else {
    emit('openUrl', props.node)
  }
}
</script>

<template>
  <button
    type="button"
    class="group flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition-all duration-150 focus:outline-none"
    :class="[
      props.highlighted
        ? 'ring-2 ring-sky-400 bg-sky-500/20 scale-[1.03]'
        : props.isLightTheme
          ? 'hover:bg-white/60 active:scale-95'
          : 'hover:bg-white/10 active:scale-95'
    ]"
    :title="props.node.type === 'url' ? `${props.node.title}\n${props.node.url}` : `${props.node.title} (${t('common.itemsCount', { count: folderCount })})`"
    @click="handleClick"
    @contextmenu.prevent="emit('contextmenu', $event, props.node)"
  >
    <!-- macOS Launchpad 3x3 毛玻璃文件夹图标 -->
    <div
      v-if="props.node.type === 'folder'"
      class="relative grid grid-cols-3 gap-1 p-2 border shadow-icon will-change-transform transition-transform duration-150 group-hover:scale-105 group-active:scale-95"
      :class="[
        boxSizeClass,
        props.isLightTheme
          ? 'bg-white/80 border-slate-300/80'
          : 'bg-white/15 border-white/25'
      ]"
    >
      <div
        v-for="idx in 9"
        :key="idx"
        class="flex items-center justify-center rounded-[4px] overflow-hidden"
        :class="props.isLightTheme ? 'bg-slate-200/75' : 'bg-white/15'"
      >
        <template v-if="folderPreviewItems[idx - 1]">
          <img
            v-if="folderPreviewItems[idx - 1].type === 'url' && folderPreviewItems[idx - 1].faviconUrl"
            :src="folderPreviewItems[idx - 1].faviconUrl"
            alt=""
            class="h-3 w-3 object-contain"
            @error="($event.target as HTMLImageElement).style.display = 'none'"
          />
          <span
            v-else
            class="h-2 w-2 rounded-full"
            :class="
              folderPreviewItems[idx - 1].type === 'folder' ? 'bg-amber-400' : 'bg-sky-400'
            "
          />
        </template>
      </div>

      <span
        v-if="folderCount > 0"
        class="absolute -top-1.5 -right-1.5 min-w-[18px] rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none shadow"
        :class="
          props.isLightTheme
            ? 'bg-slate-800 text-white'
            : 'bg-sky-500 text-white'
        "
      >
        {{ folderCount }}
      </span>
    </div>

    <!-- 单个网页书签图标 -->
    <div
      v-else
      class="relative flex items-center justify-center border shadow-icon will-change-transform transition-transform duration-150 group-hover:scale-105 group-active:scale-95"
      :class="[
        boxSizeClass,
        props.node.faviconUrl && !faviconFailed
          ? props.isLightTheme
            ? 'bg-white/90 border-white'
            : 'bg-white/15 border-white/20'
          : `bg-gradient-to-br ${gradientClass} border-white/25`
      ]"
    >
      <img
        v-if="props.node.faviconUrl && !faviconFailed"
        :src="props.node.faviconUrl"
        :alt="props.node.title"
        class="h-8 w-8 rounded-lg object-contain pointer-events-none"
        @error="faviconFailed = true"
      />
      <span v-else-if="monogram" class="text-xl font-bold text-white drop-shadow">
        {{ monogram }}
      </span>
      <Globe v-else class="h-7 w-7 text-white" />
    </div>

    <div class="w-full px-1">
      <div
        class="truncate text-xs font-medium leading-tight"
        :class="props.isLightTheme ? 'text-slate-800' : 'text-slate-100'"
      >
        {{ props.node.title }}
      </div>
      <div
        v-if="props.subtitle || (props.node.type === 'url' && hostLabel)"
        class="mt-0.5 truncate text-[10px]"
        :class="props.isLightTheme ? 'text-slate-500' : 'text-slate-400'"
      >
        {{ props.subtitle || hostLabel }}
      </div>
    </div>
  </button>
</template>
