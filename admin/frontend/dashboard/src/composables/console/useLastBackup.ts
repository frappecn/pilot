import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { sitesApi } from '@/api/sites'
import { relativeTime } from '@/utils/time'

export const useLastBackup = (
  site: MaybeRefOrGetter<string>,
  isOpen: MaybeRefOrGetter<boolean>,
) => {
  const { t, locale } = useI18n()
  const status = ref<'idle' | 'checking' | 'ready' | 'empty'>('idle')
  const createdAt = ref('')
  const label = computed(() => {
    if (status.value === 'checking') return t('console.checkingBackup')
    if (status.value === 'ready') return t('console.lastBackup', { time: relativeTime(createdAt.value, locale.value) })
    return status.value === 'empty' ? t('console.noBackups') : ''
  })

  watch(
    () => (toValue(isOpen) ? toValue(site) : ''),
    async (name) => {
      if (!name) return

      status.value = 'checking'

      try {
        const [backup] = await sitesApi.backups.list(name, 1)

        createdAt.value = backup?.created_at ?? ''
        status.value = backup ? 'ready' : 'empty'
      } catch {
        status.value = 'idle'
      }
    },
  )

  return label
}
