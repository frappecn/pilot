<script setup lang="ts">
import { Checkbox, Select } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/api/client'
import { sitesApi } from '@/api/sites'
import ActionDialog from '@/components/common/ActionDialog.vue'
import { useSites } from '@/composables/sites/useSites'
import type { Backup } from '@/types/siteBackups'
import { errorMessage } from '@/utils/error'
import { fmtDateTime } from '@/utils/taskFormat'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface Props {
  siteName: string
  backup: Backup | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { default: false })
const router = useRouter()
const { t, locale } = useI18n()
const { names: siteNames, load: loadSites } = useSites()

const PARTS = [
  { part: 'database', kind: 'database', label: 'nav.database' },
  { part: 'public', kind: 'public-file', label: 'backup.publicFiles' },
  { part: 'private', kind: 'private-file', label: 'backup.privateFiles' },
]

const target = ref('')
const chosen = ref<Record<string, boolean>>({})
const restoring = ref(false)
const error = ref('')

const available = computed(() =>
  PARTS.filter(({ kind }) => props.backup?.files.some((file) => file.kind === kind)),
)
const parts = computed(() =>
  available.value.filter(({ part }) => chosen.value[part]).map(({ part }) => part),
)
const siteOptions = computed(() => siteNames.value.map((name) => ({ label: name, value: name })))

watch(open, (isOpen) => {
  if (!isOpen) return
  target.value = props.siteName
  chosen.value = Object.fromEntries(available.value.map(({ part }) => [part, true]))
  error.value = ''
  loadSites()
})

const confirm = async () => {
  if (!props.backup) return
  restoring.value = true
  error.value = ''
  try {
    const data = await sitesApi.restore(target.value, {
      parts: parts.value,
      source_site: props.siteName,
      backup_timestamp: props.backup.timestamp,
    })
    if (data.task_id) {
      open.value = false
      openTaskDetailPage(router, data.task_id)
    } else error.value = apiErrorMessage(data, t('backup.restoreFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('backup.restoreFailed'))
  } finally {
    restoring.value = false
  }
}
</script>

<template>
  <ActionDialog
    v-model:open="open"
    :title="t('backup.restoreBackup')"
    :error="error"
    :confirm-label="t('backup.restore')"
    confirm-theme="red"
    :loading="restoring"
    :disabled="!target || !parts.length"
    @confirm="confirm"
  >
    <p class="text-ink-gray-6 text-p-sm">
      {{ t('backup.backupFrom', { date: backup ? fmtDateTime(backup.created_at, locale) : '' }) }}
    </p>
    <div>
      <Select side="bottom" v-model="target" :label="t('backup.restoreInto')" :options="siteOptions" />
      <div class="flex flex-wrap gap-1 mt-3">
        <Checkbox
          v-for="item in available"
          :key="item.part"
          v-model="chosen[item.part]"
          :label="t(item.label)"
          padded
        />
      </div>
    </div>
  </ActionDialog>
</template>
