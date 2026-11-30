<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info } from 'lucide-vue-next'
import type { ToastMessage } from '@/stores/workbench'

defineProps<{
  toasts: ToastMessage[]
}>()
</script>

<template>
  <div class="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="animate-pop-in flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium text-white shadow-glass backdrop-blur-xl"
      :class="{
        'bg-emerald-600/85 border-emerald-400/40': toast.type === 'success',
        'bg-rose-600/90 border-rose-400/40': toast.type === 'error',
        'bg-slate-800/90 border-white/15': toast.type === 'info'
      }"
    >
      <CheckCircle2 v-if="toast.type === 'success'" class="h-4 w-4 shrink-0" />
      <AlertCircle v-else-if="toast.type === 'error'" class="h-4 w-4 shrink-0" />
      <Info v-else class="h-4 w-4 shrink-0" />
      <span>{{ toast.text }}</span>
    </div>
  </div>
</template>
