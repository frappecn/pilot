<script setup lang="ts">
import { Button, ErrorMessage, Spinner, Switch, toast } from 'frappe-ui'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { benchesApi } from '@/api/benches'
import { apiErrorMessage, hasApiError } from '@/api/client'
import { settingsApi } from '@/api/settings'
import ActionDialog from '@/components/common/ActionDialog.vue'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import CommonSiteConfig from '@/components/settings/CommonSiteConfig.vue'
import BackgroundWorkers from '@/components/settings/workers/BackgroundWorkers.vue'
import WebWorkers from '@/components/settings/workers/WebWorkers.vue'
import { useSession } from '@/composables/auth/useSession'
import type { GunicornSettings, WorkerGroupSettings } from '@/types/settings'
import { errorMessage } from '@/utils/error'

const { session } = useSession()
const { t } = useI18n()

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const codeEditor = ref(true)
const liteMode = ref(false)
const liteModeSupported = ref(false)
const hasBucket = ref(false)
const bucketBackups = ref(true)
const production = ref(false)
const gunicorn = ref<GunicornSettings>()
// Unset until the saved groups load, so a failed load cannot be saved over them.
const workers = ref<WorkerGroupSettings[]>()
const restartOpen = ref(false)
const restarting = ref(false)
const restartError = ref('')

const toggleCodeEditor = async (value: boolean) => {
  saving.value = true
  error.value = ''
  try {
    await settingsApi.update({ bench: { enable_code_editor: value } })
    codeEditor.value = value
    session.codeEditor = value
    toast.success(t(value ? 'settingsBench.editorOn' : 'settingsBench.editorOff'))
  } catch (e) {
    error.value = errorMessage(e, t('settingsBench.editorFailed'))
  } finally {
    saving.value = false
  }
}

// Turning lite mode on folds the saved worker groups into one on the server.
const reloadWorkers = async () => {
  workers.value = undefined
  try {
    workers.value = (await settingsApi.get()).workers ?? []
  } catch {
    error.value = t('settingsBench.workersFailed')
  }
}

const toggleLiteMode = async (value: boolean) => {
  saving.value = true
  error.value = ''
  try {
    await settingsApi.update({ lite_mode: { enabled: value } })
    liteMode.value = value
    toast.success(t(value ? 'settingsBench.liteOn' : 'settingsBench.liteOff'))
    await reloadWorkers()
  } catch (e) {
    error.value = errorMessage(e, t('settingsBench.liteFailed'))
  } finally {
    saving.value = false
  }
}

const toggleBucketBackups = async (value: boolean) => {
  saving.value = true
  error.value = ''
  try {
    await settingsApi.update({ s3: { upload_migration_backups: value } })
    bucketBackups.value = value
    toast.success(t(value ? 'settingsBench.backupObject' : 'settingsBench.backupDisk'))
  } catch (e) {
    error.value = errorMessage(e, t('settingsBench.backupFailed'))
  } finally {
    saving.value = false
  }
}

const openRestart = () => {
  restartError.value = ''
  restartOpen.value = true
}

const restartBench = async () => {
  restarting.value = true
  restartError.value = ''
  try {
    const data = await benchesApi.restart(session.benchName)
    if (hasApiError(data)) {
      restartError.value = apiErrorMessage(data, t('settingsBench.restartFailed'))
      return
    }
    restartOpen.value = false
    toast.success(t('settingsBench.restarted'))
  } catch (e) {
    restartError.value = errorMessage(e, t('settingsBench.restartFailed'))
  } finally {
    restarting.value = false
  }
}

onMounted(async () => {
  try {
    const data = await settingsApi.get()
    codeEditor.value = data?.bench?.enable_code_editor ?? true
    liteMode.value = Boolean(data?.lite_mode?.enabled)
    liteModeSupported.value = Boolean(data?.lite_mode?.supported)
    hasBucket.value = Boolean(data?.s3?.bucket)
    bucketBackups.value = data?.s3?.upload_migration_backups ?? true
    production.value = Boolean(data?.production?.enabled)
    gunicorn.value = data?.gunicorn
    workers.value = data?.workers ?? []
  } catch {
    error.value = t('settingsBench.loadFailed')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <template v-else>
    <ErrorMessage v-if="error" :message="error" class="mb-4" />

    <div class="-mx-3 -mt-3.5 inset-dividers">
      <SettingsRow
        v-if="liteModeSupported"
        :label="t('settingsBench.liteMode')"
        :description="t('settingsBench.liteDesc')"
        interactive
        @click="!saving && toggleLiteMode(!liteMode)"
      >
        <Switch
          :model-value="liteMode"
          :disabled="saving"
          @click.stop
          @update:model-value="toggleLiteMode"
        />
      </SettingsRow>

      <SettingsRow
        :label="t('settingsBench.editor')"
        :description="t('settingsBench.editorDesc')"
        interactive
        @click="!saving && toggleCodeEditor(!codeEditor)"
      >
        <Switch
          :model-value="codeEditor"
          :disabled="saving"
          @click.stop
          @update:model-value="toggleCodeEditor"
        />
      </SettingsRow>

      <SettingsRow
        v-if="hasBucket"
        :label="t('settingsBench.bucketBackups')"
        :description="t('settingsBench.bucketDesc')"
        interactive
        @click="!saving && toggleBucketBackups(!bucketBackups)"
      >
        <Switch
          :model-value="bucketBackups"
          :disabled="saving"
          @click.stop
          @update:model-value="toggleBucketBackups"
        />
      </SettingsRow>

      <WebWorkers v-if="gunicorn && !liteMode" v-model="gunicorn" />

      <BackgroundWorkers v-if="workers" v-model="workers" :lite-mode="liteMode" />

      <section class="px-3 py-3.5">
        <CommonSiteConfig />
      </section>

      <SettingsRow
        :label="t('settingsBench.processes')"
        :description="
          production
            ? t('settingsBench.productionDesc')
            : t('settingsBench.devDesc', { command: 'pilot start' })
        "
      >
        <Button :label="t('settingsBench.restart')" :disabled="!production" @click="openRestart" />
      </SettingsRow>
    </div>
  </template>

  <ActionDialog
    v-model:open="restartOpen"
    :title="t('settingsBench.restartBench')"
    :subject="{
      label: session.benchName,
      description: t('settingsBench.restartScope'),
      icon: 'lucide-rotate-cw',
    }"
    :error="restartError"
    :confirm-label="t('settingsBench.restartBench')"
    :loading="restarting"
    @confirm="restartBench"
  >
    <p class="text-p-base text-ink-gray-6">{{ t('settingsBench.restartWarning') }}</p>
  </ActionDialog>
</template>
