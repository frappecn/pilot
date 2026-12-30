import { watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { messages } from './messages.ts'
import { localeStorageKey, resolveLocale, savedLocale } from '../../../src/locale.ts'
export { localeStorageKey, resolveLocale, type Locale } from '../../../src/locale.ts'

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
