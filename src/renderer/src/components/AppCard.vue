<script setup lang="ts">
import { computed } from 'vue'
import type { AppItem, IconSizeMode } from '@shared/types'
import { getGradientBySeed, getMonogram } from '@/utils/favicon'

const props = defineProps<{
  app: AppItem
  iconSize: IconSizeMode
  isLightTheme: boolean
  highlighted?: boolean
}>()

const emit = defineEmits<{
  launch: [app: AppItem]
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

const gradientClass = computed(() => getGradientBySeed(props.app.name))
const monogram = computed(() => getMonogram(props.app.name))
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
    :title="`${props.app.name}\n${props.app.targetPath}`"
    @click="emit('launch', props.app)"
    @contextmenu.prevent="emit('contextmenu', $event, props.app)"
    @dragstart="emit('dragStartApp', props.app.id)"
    @dragover.prevent
    @drop.prevent.stop="emit('dropOnApp', props.app.id)"
  >
    <div
      class="relative flex items-center justify-center border shadow-icon backdrop-blur-md transition-transform duration-150 group-hover:scale-105 group-active:scale-95"
      :class="[
        boxSizeClass,
        props.app.iconDataUrl
          ? props.isLightTheme
            ? 'bg-white/85 border-white/90'
            : 'bg-white/12 border-white/20'
          : `bg-gradient-to-br ${gradientClass} border-white/25`
      ]"
    >
      <img
        v-if="props.app.iconDataUrl"
        :src="props.app.iconDataUrl"
        :alt="props.app.name"
        :class="imgSizeClass"
        class="object-contain pointer-events-none drop-shadow-md"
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
