import { app } from 'electron'
import { resolveLanguage, translate, type MessageKey } from '@shared/i18n'
import type { AppLanguage, ResolvedLanguage } from '@shared/types'

let currentLanguageSetting: AppLanguage = 'zh-CN'

export function setMainLanguage(language: AppLanguage | undefined): void {
  if (language === 'zh-CN' || language === 'en-US' || language === 'system') {
    currentLanguageSetting = language
    return
  }
  currentLanguageSetting = 'zh-CN'
}

export function getResolvedMainLanguage(): ResolvedLanguage {
  let systemLocale = 'zh-CN'
  try {
    systemLocale = app.getLocale() || 'zh-CN'
  } catch {
    systemLocale = 'zh-CN'
  }
  return resolveLanguage(currentLanguageSetting, systemLocale)
}

export function tm(key: MessageKey, params?: Record<string, string | number>): string {
  return translate(getResolvedMainLanguage(), key, params)
}
