<script setup lang="ts">
import { computed } from 'vue'

export interface ContextMenuItem {
  label: string
  danger?: boolean
  action: () => void
}

const props = defineProps<{
  visible: boolean
  x: number
  y: number
  items: ContextMenuItem[]
  isLightTheme: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const menuStyle = computed(() => {
  const maxX = Math.max(12, window.innerWidth - 180)
  const maxY = Math.max(12, window.innerHeight - props.items.length * 38 - 20)
  return {
    left: `${Math.min(props.x, maxX)}px`,
    top: `${Math.min(props.y, maxY)}px`
  }
})
</script>

<template>
  <div v-if="props.visible" class="fixed inset-0 z-50" @click="emit('close')" @contextmenu.prevent="emit('close')">
    <div
      class="animate-pop-in fixed min-w-[164px] rounded-2xl border p-1.5 shadow-glass backdrop-blur-2xl"
      :style="menuStyle"
      :class="
        props.isLightTheme
          ? 'bg-white/95 border-slate-200 text-slate-800'
          : 'bg-slate-900/92 border-white/15 text-slate-100'
      "
      @click.stop
    >
      <button
        v-for="(item, index) in props.items"
        :key="index"
        type="button"
        class="flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-medium transition"
        :class="
          item.danger
            ? 'text-rose-400 hover:bg-rose-500/15'
            : props.isLightTheme
              ? 'hover:bg-slate-100'
              : 'hover:bg-white/10'
        "
        @click="item.action(); emit('close')"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>
