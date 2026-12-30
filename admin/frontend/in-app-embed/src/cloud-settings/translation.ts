import { inject } from 'vue'
import type { CloudSettingsTranslator } from '@frappe/cloud-sdk'
import { resolveLocale, savedLocale } from '../../../src/locale.ts'
import { translateMessage } from './catalog.ts'

export const translate: CloudSettingsTranslator = (message, values = []) => {
  const page = globalThis as {
    frappe?: {
      lang?: string
      _messages?: Record<string, string>
      boot?: { lang?: string; __messages?: Record<string, string> }
    }
  }
  const frappe = page.frappe
  const language = frappe?.boot?.lang || frappe?.lang || (frappe ? globalThis.document?.documentElement.lang : undefined)
  const locale = language ? resolveLocale(null, language) : resolveLocale(savedLocale(), globalThis.navigator?.language)
  const host = frappe?._messages ?? frappe?.boot?.__messages
  return translateMessage(message, values, locale, host)
}

export const useTranslation = (): CloudSettingsTranslator => inject('cloudSettingsTranslate', translate)
