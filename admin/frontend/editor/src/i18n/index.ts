import { watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { localeStorageKey, resolveLocale, savedLocale } from '../../../src/locale.ts'
import { messages } from './messages.ts'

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
    // Language switching works even when storage is unavailable.
  }
})
if (globalThis.document) document.documentElement.lang = i18n.global.locale.value
