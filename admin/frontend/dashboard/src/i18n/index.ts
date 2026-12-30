import { watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { messages } from './messages.ts'

export type Locale = keyof typeof messages
export const localeStorageKey = 'pilot-language'

export function resolveLocale(stored?: string | null, preferred?: string): Locale {
  if (stored === 'en' || stored === 'zh-CN') return stored
  return preferred?.toLowerCase().split('-')[0] === 'zh' ? 'zh-CN' : 'en'
}

function savedLocale() {
  if (!globalThis.document) return null
  try {
    return globalThis.localStorage?.getItem(localeStorageKey)
  } catch {
    return null
  }
}

export const i18n = createI18n({
  legacy: false,
  locale: resolveLocale(savedLocale(), globalThis.navigator?.language),
  fallbackLocale: 'en',
  messages,
})

watch(i18n.global.locale, (locale) => {
  if (!globalThis.document) return
  document.documentElement.lang = locale
  try {
    globalThis.localStorage?.setItem(localeStorageKey, locale)
  } catch {
    // Changing language remains available when storage is blocked.
  }
})

if (globalThis.document) document.documentElement.lang = i18n.global.locale.value
