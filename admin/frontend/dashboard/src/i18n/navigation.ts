import { useI18n } from 'vue-i18n'
import { messages } from './messages.ts'

export function navigationLabel(label: string, translate: (key: string) => string) {
  const key = Object.entries(messages.en.nav).find(([, source]) => source === label)?.[0]
  return key ? translate(`nav.${key}`) : label
}

export function useNavigationLabels() {
  const { t } = useI18n()
  return (label: string) => navigationLabel(label, t)
}
