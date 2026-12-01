import { computed } from 'vue'
import { resolveLanguage, translate, type MessageKey } from '@shared/i18n'
import type { AppLanguage, ResolvedLanguage } from '@shared/types'
import { useWorkbenchStore } from '@/stores/workbench'

export function getBrowserLocale(): string {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language
  }
  return 'zh-CN'
}

export function resolveRendererLanguage(setting: AppLanguage | undefined): ResolvedLanguage {
  return resolveLanguage(setting, getBrowserLocale())
}

export function syncDocumentLanguage(locale: ResolvedLanguage): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale
  }
}

export function translateWithSetting(
  setting: AppLanguage | undefined,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  return translate(resolveRendererLanguage(setting), key, params)
}

export function useI18n() {
  const store = useWorkbenchStore()

  const languageSetting = computed<AppLanguage>(() => store.settings.language ?? 'zh-CN')
  const locale = computed<ResolvedLanguage>(() => resolveRendererLanguage(languageSetting.value))

  function t(key: MessageKey, params?: Record<string, string | number>): string {
    return translate(locale.value, key, params)
  }

  return {
    languageSetting,
    locale,
    t
  }
}
