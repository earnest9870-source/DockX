<script setup lang="ts">
import { computed } from 'vue'
import type { AppItem, IconSizeMode, LocalDirectoryPreview } from '@shared/types'
import { useI18n } from '@/composables/useI18n'
import { getGradientBySeed, getMonogram } from '@/utils/favicon'

const { t } = useI18n()

const props = defineProps<{
  app: AppItem
  iconSize: IconSizeMode
  isLightTheme: boolean
  highlighted?: boolean
  folderPreview?: LocalDirectoryPreview
}>()

const emit = defineEmits<{
  launch: [app: AppItem]
  openFolder: [app: AppItem]
  contextmenu: [event: MouseEvent, app: AppItem]
  dragStartApp: [appId: string]
  dropOnApp: [targetAppId: string]
}>()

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

const miniIconSizeClass = computed(() => {
  if (props.iconSize === 'compact') return 'h-2.5 w-2.5'
  if (props.iconSize === 'large') return 'h-3.5 w-3.5'
  return 'h-3 w-3'
})

const folderItemCount = computed(() => props.folderPreview?.itemCount ?? 0)
const folderPreviewItems = computed(() => (props.folderPreview?.previewItems ?? []).slice(0, 9))
const gradientClass = computed(() => getGradientBySeed(props.app.name))
const monogram = computed(() => getMonogram(props.app.name))

const cardTitle = computed(() =>
  props.app.isDirectory
    ? `${props.app.name} (${t('common.itemsCount', { count: folderItemCount.value })})\n${props.app.targetPath}`
    : `${props.app.name}\n${props.app.targetPath}`
)

function handleClick(): void {
  if (props.app.isDirectory) {
    emit('openFolder', props.app)
  } else {
    emit('launch', props.app)
  }
}
</script>

<template>
  <button
    type="button"
    draggable="true"
    class="group flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition-all duration-150 focus:outline-none"
    :class="[
      props.highlighted
        ? 'ring-2 ring-sky-400 bg-sky-500/20 scale-[1.03]'
        : props.isLightTheme
          ? 'hover:bg-white/60 active:scale-95'
          : 'hover:bg-white/10 active:scale-95'
    ]"
    :title="cardTitle"
    @click="handleClick"
    @contextmenu.prevent="emit('contextmenu', $event, props.app)"
    @dragstart="emit('dragStartApp', props.app.id)"
    @dragover.prevent
    @drop.prevent.stop="emit('dropOnApp', props.app.id)"
  >
    <!-- macOS Launchpad 3x3 毛玻璃本地文件夹图标 -->
    <div
      v-if="props.app.isDirectory"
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
            v-if="folderPreviewItems[idx - 1].iconDataUrl"
            :src="folderPreviewItems[idx - 1].iconDataUrl"
            alt=""
            :class="miniIconSizeClass"
            class="object-contain pointer-events-none"
          />
          <span
            v-else
            class="h-2 w-2 rounded-full"
            :class="
              folderPreviewItems[idx - 1].isDirectory ? 'bg-amber-400' : 'bg-sky-400'
            "
          />
        </template>
      </div>

      <span
        v-if="folderItemCount > 0"
        class="absolute -top-1.5 -right-1.5 min-w-[18px] rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none shadow"
        :class="
          props.isLightTheme
            ? 'bg-slate-800 text-white'
            : 'bg-sky-500 text-white'
        "
      >
        {{ folderItemCount }}
      </span>
    </div>

    <!-- 普通本地应用 / 快捷方式图标 -->
    <div
      v-else
      class="relative flex items-center justify-center border shadow-icon will-change-transform transition-transform duration-150 group-hover:scale-105 group-active:scale-95"
      :class="[
        boxSizeClass,
        props.app.iconDataUrl
          ? props.isLightTheme
            ? 'bg-white/90 border-white/95'
            : 'bg-white/15 border-white/20'
          : `bg-gradient-to-br ${gradientClass} border-white/25`
      ]"
    >
      <img
        v-if="props.app.iconDataUrl"
        :src="props.app.iconDataUrl"
        :alt="props.app.name"
        :class="imgSizeClass"
        class="object-contain pointer-events-none"
      />
      <span v-else class="text-2xl font-bold text-white drop-shadow">
        {{ monogram }}
      </span>
    </div>

    <span
      class="w-full truncate px-1 text-xs font-medium leading-tight"
      :class="props.isLightTheme ? 'text-slate-800' : 'text-slate-100'"
    >
      {{ props.app.name }}
    </span>
  </button>
</template>
