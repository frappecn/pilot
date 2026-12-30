export type Locale = 'en' | 'zh-CN'
export const localeStorageKey = 'pilot-language'

export function resolveLocale(stored?: string | null, preferred?: string): Locale {
  if (stored === 'en' || stored === 'zh-CN') return stored
  return preferred?.toLowerCase().split('-')[0] === 'zh' ? 'zh-CN' : 'en'
}

export function savedLocale() {
  if (!globalThis.document) return null
  try {
    return globalThis.localStorage?.getItem(localeStorageKey)
  } catch {
    return null
  }
}
