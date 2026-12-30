<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Checkbox, Dialog, ErrorMessage, Select, TextInput } from 'frappe-ui'
import { useI18n } from 'vue-i18n'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { sitesApi } from '@/api/sites'
import { formatTime, weekdayLabel } from '@/utils/backup'
import { cronToPicks, type Frequency, picksToCron } from '@/utils/cron'
import type { BackupConfig } from '@/types/siteBackups'
import { errorMessage } from '@/utils/error'

interface Props {
  siteName: string
}

const props = defineProps<Props>()
const emit = defineEmits(['saved'])
const { t, locale } = useI18n()

const FREQ_OPTIONS = computed(() => [
  { label: t('backup.daily'), value: 'daily' },
  { label: t('backup.weekly'), value: 'weekly' },
  { label: t('backup.monthly'), value: 'monthly' },
])
const SCHEME_OPTIONS = computed(() => [
  { label: t('backup.gfs'), value: 'gfs' },
  { label: t('backup.fifo'), value: 'fifo' },
])
const weekdayOptions = computed(() => Array.from({ length: 7 }, (_, value) => ({ label: weekdayLabel(value, locale.value), value })))
// Cap at 28 so the chosen day exists in every month.
const monthDayOptions = Array.from({ length: 28 }, (_, i) => ({ label: `${i + 1}`, value: i + 1 }))
const hourOptions = computed(() => Array.from({ length: 24 }, (_, h) => ({ label: formatTime(h, 0, locale.value), value: h })))

const show = ref(false)
const isEnabled = ref(false)
const saving = ref(false)
const error = ref('')

const frequency = ref<Frequency>('daily')
const weekday = ref(0)
const monthDay = ref(1)
const hour = ref(2)
const minute = ref(0)
const scheme = ref('gfs')
const keepLast = ref(7)
const keepDaily = ref(7)
const keepWeekly = ref(5)
const keepMonthly = ref(12)
const keepYearly = ref(5)

const schemeHint = computed(() =>
  scheme.value === 'fifo'
    ? t('backup.fifoHint')
    : t('backup.gfsHint'),
)

// The pickers hold local time; the server stores the schedule in UTC.
const cron = computed(() =>
  picksToCron({
    frequency: frequency.value,
    weekday: weekday.value,
    monthDay: monthDay.value,
    hour: hour.value,
    minute: minute.value,
  }),
)

const hourPick = computed({
  get: () => hour.value,
  set: (value) => {
    hour.value = value
    minute.value = 0
  },
})

const applySchedule = (schedule: string | null) => {
  if (!schedule) return
  const picks = cronToPicks(schedule)
  frequency.value = picks.frequency
  weekday.value = picks.weekday
  monthDay.value = picks.monthDay
  hour.value = picks.hour
  minute.value = picks.minute
}

const applyRetention = (retention: BackupConfig | null) => {
  if (!retention) return
  scheme.value = retention.scheme || 'gfs'
  keepLast.value = retention.keep_last ?? 7
  keepDaily.value = retention.keep_daily ?? 7
  keepWeekly.value = retention.keep_weekly ?? 5
  keepMonthly.value = retention.keep_monthly ?? 12
  keepYearly.value = retention.keep_yearly ?? 5
}

const open = async () => {
  error.value = ''
  show.value = true
  try {
    const data = await sitesApi.backups.schedule.get(props.siteName)
    isEnabled.value = !!data.schedule || !!data.retention?.calendar_rotation
    applySchedule(data.schedule)
    applyRetention(data.retention)
  } catch (e) {
    error.value = errorMessage(e, t('backup.loadSettingsFailed'))
  }
}

// Save both enables/updates (checkbox on) and turns off (checkbox off).
const save = async () => {
  saving.value = true
  error.value = ''
  try {
    if (isEnabled.value) {
      const result = await sitesApi.backups.schedule.set(props.siteName, {
        schedule: cron.value,
        retention: retentionPayload(),
      })
      if (hasApiError(result)) {
        error.value = apiErrorMessage(result, t('backup.saveFailed'))
        return
      }
    } else {
      const response = await sitesApi.backups.schedule.remove(props.siteName)
      if (!response.ok) {
        error.value = apiErrorMessage(await response.json(), t('backup.saveFailed'))
        return
      }
    }
    show.value = false
    emit('saved')
  } catch (e) {
    error.value = errorMessage(e, t('backup.saveFailed'))
  } finally {
    saving.value = false
  }
}

const retentionPayload = () => {
  return {
    scheme: scheme.value,
    keep_last: keepLast.value,
    keep_daily: keepDaily.value,
    keep_weekly: keepWeekly.value,
    keep_monthly: keepMonthly.value,
    keep_yearly: keepYearly.value,
  }
}

defineExpose({ open })
</script>

<template>
  <Dialog v-model="show" :title="t('backup.configureAuto')">
    <div class="space-y-6">
      <Checkbox v-model="isEnabled" :label="t('backup.enableAuto')" />

      <fieldset
        :disabled="!isEnabled"
        class="space-y-5 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <div
          class="gap-4 grid"
          :class="frequency === 'daily' ? 'md:grid-cols-2' : 'md:grid-cols-3'"
        >
          <Select side="bottom" :label="t('backup.frequency')" v-model="frequency" :options="FREQ_OPTIONS" />
          <Select
            side="bottom"
            v-if="frequency === 'weekly'"
            :label="t('backup.dayWeek')"
            v-model.number="weekday"
            :options="weekdayOptions"
          />
          <Select
            side="bottom"
            v-if="frequency === 'monthly'"
            :label="t('backup.dayMonth')"
            v-model.number="monthDay"
            :options="monthDayOptions"
          />
          <Select side="bottom" :label="t('backup.time')" v-model.number="hourPick" :options="hourOptions" />
        </div>

        <div class="space-y-4 pt-5 border-t border-outline-gray-1">
          <div class="space-y-1.5">
            <Select side="bottom" :label="t('backup.retention')" v-model="scheme" :options="SCHEME_OPTIONS" />
            <p class="text-ink-gray-5 text-p-sm">{{ schemeHint }}</p>
          </div>

          <TextInput
            v-if="scheme === 'fifo'"
            :label="t('backup.keep')"
            type="number"
            min="0"
            v-model.number="keepLast"
          />
          <div v-else class="gap-4 grid grid-cols-2 sm:grid-cols-4">
            <TextInput :label="t('backup.daily')" type="number" min="0" v-model.number="keepDaily" />
            <TextInput :label="t('backup.weekly')" type="number" min="0" v-model.number="keepWeekly" />
            <TextInput :label="t('backup.monthly')" type="number" min="0" v-model.number="keepMonthly" />
            <TextInput :label="t('backup.yearly')" type="number" min="0" v-model.number="keepYearly" />
          </div>
        </div>
      </fieldset>

      <ErrorMessage v-if="error" :message="error" />
    </div>

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="show = false">{{ t('sites.cancel') }}</Button>
        <Button variant="solid" :loading="saving" @click="save">{{ t('sites.save') }}</Button>
      </div>
    </template>
  </Dialog>
</template>
