<script setup lang="ts">
import { ErrorMessage, FormControl, toast } from 'frappe-ui'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { settingsApi } from '@/api/settings'
import WorkerSection from '@/components/settings/workers/WorkerSection.vue'
import type { GunicornSettings } from '@/types/settings'
import { errorMessage } from '@/utils/error'
import { unappliedSaveMessage } from '@/utils/settingsSave'
import { isBlank, isPositiveInteger } from '@/utils/workerGroups'

// The saved settings; the form below holds the unsaved edits.
const settings = defineModel<GunicornSettings>({ required: true })
const { t } = useI18n()

const saving = ref(false)
const error = ref('')
const unapplied = ref('')
const workers = ref<number | string>('')
const threads = ref<number | string>('')
const timeout = ref<number | string>('')

const discard = () => {
  workers.value = settings.value.workers ?? ''
  threads.value = settings.value.threads
  timeout.value = settings.value.timeout
  error.value = ''
}
discard()

const workersError = computed(() => {
  return isBlank(workers.value) || isPositiveInteger(workers.value) ? '' : t('workers.atLeastOne')
})
const threadsError = computed(() => (isPositiveInteger(threads.value) ? '' : t('workers.atLeastOne')))
const timeoutError = computed(() => (isPositiveInteger(timeout.value) ? '' : t('workers.atLeastOne')))
const invalid = computed(() => Boolean(workersError.value || threadsError.value || timeoutError.value))

const edited = computed(() => ({
  workers: isBlank(workers.value) ? null : Number(workers.value),
  threads: Number(threads.value),
  timeout: Number(timeout.value),
}))

const dirty = computed(() => {
  return (
    edited.value.workers !== settings.value.workers ||
    edited.value.threads !== settings.value.threads ||
    edited.value.timeout !== settings.value.timeout
  )
})

const save = async () => {
  if (invalid.value || !dirty.value) return

  saving.value = true
  error.value = ''
  unapplied.value = ''
  const gunicorn = edited.value
  try {
    const result = await settingsApi.update({ gunicorn })
    settings.value = { ...settings.value, ...gunicorn }
    toast.success(t(result.restarted ? 'workers.savedRestarted' : 'workers.savedRestart'))
  } catch (e) {
    unapplied.value = unappliedSaveMessage(e, t)
    if (unapplied.value) settings.value = { ...settings.value, ...gunicorn }
    else error.value = errorMessage(e, t('workers.failed'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <WorkerSection
    :title="t('workers.web')"
    :description="t('workers.webDesc')"
    :dirty="dirty"
    :saving="saving"
    :invalid="invalid"
    :note="error ? t('workers.couldNotSave') : ''"
    :save-label="t(error ? 'workers.tryAgain' : 'sites.save')"
    @discard="discard"
    @save="save"
  >
    <div class="items-start gap-3 grid sm:grid-cols-3">
      <FormControl
        v-model="workers"
        type="number"
        min="1"
        :label="t('workers.workers')"
        :placeholder="t('workers.auto', { count: settings.default_workers })"
        :error="workersError"
        :disabled="saving"
      />

      <FormControl
        v-model="threads"
        type="number"
        min="1"
        :label="t('workers.threads')"
        required
        :error="threadsError"
        :disabled="saving"
      />

      <FormControl
        v-model="timeout"
        type="number"
        min="1"
        :label="t('workers.timeout')"
        required
        :error="timeoutError"
        :disabled="saving"
      />
    </div>

    <ErrorMessage v-if="error || unapplied" :message="error || unapplied" class="mt-3" />
  </WorkerSection>
</template>
