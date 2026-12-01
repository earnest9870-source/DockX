import type { AppLanguage, ResolvedLanguage } from '../types'
import { enUS } from './en-US'
import type { I18nMessages, MessageKey } from './types'
import { zhCN } from './zh-CN'

export type { I18nMessages, MessageKey } from './types'

const LOCALE_MESSAGES: Record<ResolvedLanguage, I18nMessages> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

export function resolveLanguage(
  setting: AppLanguage | undefined,
  systemLocale?: string
): ResolvedLanguage {
  if (setting === 'en-US') {
    return 'en-US'
  }
  if (setting === 'zh-CN') {
    return 'zh-CN'
  }
  if (setting === 'system') {
    const normalized = (systemLocale ?? '').trim().toLowerCase()
    return normalized.startsWith('zh') ? 'zh-CN' : 'en-US'
  }
  return 'zh-CN'
}

export function getMessages(locale: ResolvedLanguage): I18nMessages {
  return LOCALE_MESSAGES[locale] ?? zhCN
}

export function formatMessage(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) {
    return template
  }
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) => {
    const value = params[key]
    return value === undefined ? full : String(value)
  })
}

export function translate(
  locale: ResolvedLanguage,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  const dict = getMessages(locale)
  const segments = key.split('.')
  let current: unknown = dict
  for (const seg of segments) {
    if (typeof current === 'object' && current !== null && seg in current) {
      current = (current as Record<string, unknown>)[seg]
    } else {
      current = undefined
      break
    }
  }
  const template = typeof current === 'string' ? current : key
  return formatMessage(template, params)
}
