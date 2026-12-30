<script setup lang="ts">
import { Button, ErrorMessage, TextInput } from 'frappe-ui'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/api/client'
import { sitesApi } from '@/api/sites'
import ActionDialog from '@/components/common/ActionDialog.vue'
import SettingsCard from '@/components/sites/settings/SettingsCard.vue'
import { useSite } from '@/composables/sites/useSite'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface Props {
  siteName: string
}

const props = defineProps<Props>()
const router = useRouter()
const { t } = useI18n()

const { site, nginxEnabled } = useSite(props.siteName)

const error = ref('')

const sslLoading = ref(false)
const showSslEmail = ref(false)
const sslEmail = ref('')
const sslEmailError = ref('')

// The backend asks for a contact address by answering with `needs_email` in the error detail.
const needsEmail = (payload: unknown): boolean => {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) return false
  const detail = payload.error
  if (typeof detail !== 'object' || detail === null || !('details' in detail)) return false
  const details = detail.details
  if (typeof details !== 'object' || details === null || !('needs_email' in details)) return false
  return Boolean(details.needs_email)
}

const enableSsl = async (email = '') => {
  error.value = ''
  sslEmailError.value = ''
  sslLoading.value = true
  try {
    const data = await sitesApi.enableTls(props.siteName, email)
    if (data.task_id) {
      showSslEmail.value = false
      openTaskDetailPage(router, data.task_id)
    } else if (needsEmail(data)) {
      showSslEmail.value = true
      if (email) sslEmailError.value = apiErrorMessage(data, t('siteSettings.sslFailed'))
    } else {
      error.value = apiErrorMessage(data, t('siteSettings.sslFailed'))
    }
  } catch (e) {
    if (showSslEmail.value) sslEmailError.value = errorMessage(e, t('siteSettings.sslFailed'))
    else error.value = errorMessage(e, t('siteSettings.sslFailed'))
  } finally {
    sslLoading.value = false
  }
}

const clearingCache = ref(false)

const clearCache = async () => {
  error.value = ''
  clearingCache.value = true
  try {
    const data = await sitesApi.clearCache(props.siteName)
    if (data.task_id) openTaskDetailPage(router, data.task_id)
    else error.value = apiErrorMessage(data, t('siteSettings.clearFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('siteSettings.clearFailed'))
  } finally {
    clearingCache.value = false
  }
}

const buildingAssets = ref(false)

const buildAssets = async () => {
  error.value = ''
  buildingAssets.value = true
  try {
    const data = await sitesApi.buildAssets(props.siteName)
    if (data.task_id) openTaskDetailPage(router, data.task_id)
    else error.value = apiErrorMessage(data, t('siteSettings.assetsFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('siteSettings.assetsFailed'))
  } finally {
    buildingAssets.value = false
  }
}

const refreshingStorage = ref(false)

const refreshStorage = async () => {
  error.value = ''
  refreshingStorage.value = true
  try {
    const data = await sitesApi.refreshStorage(props.siteName)
    if (data.task_id) openTaskDetailPage(router, data.task_id)
    else error.value = apiErrorMessage(data, t('siteSettings.refreshFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('siteSettings.refreshFailed'))
  } finally {
    refreshingStorage.value = false
  }
}

// Each action only appears once its `condition` passes.
const Actions = [
  {
    key: 'enable_ssl',
    label: 'siteSettings.enableSsl',
    description: 'siteSettings.sslDesc',
    condition: () => nginxEnabled.value && !site.value?.tls,
    loading: () => sslLoading.value,
    onClick: () => enableSsl(),
  },
  {
    key: 'clear_cache',
    label: 'siteSettings.clearCache',
    buttonLabel: 'siteSettings.clear',
    description: 'siteSettings.cacheDesc',
    condition: () => true,
    loading: () => clearingCache.value,
    onClick: () => clearCache(),
  },
  {
    key: 'build_assets',
    label: 'siteSettings.buildAssets',
    buttonLabel: 'siteSettings.build',
    description: 'siteSettings.assetsDesc',
    condition: () => true,
    loading: () => buildingAssets.value,
    onClick: () => buildAssets(),
  },
  {
    key: 'refresh_storage',
    label: 'siteSettings.refreshUsage',
    buttonLabel: 'benches.refresh',
    description: 'siteSettings.refreshDesc',
    condition: () => true,
    loading: () => refreshingStorage.value,
    onClick: () => refreshStorage(),
  },
]

const rows = computed(() => Actions.filter((row) => row.condition()))
</script>

<template>
  <SettingsCard v-if="rows.length" :title="t('siteSettings.maintenance')">
    <div
      v-for="row in rows"
      :key="row.key"
      class="flex justify-between items-center gap-x-2.5 py-4"
    >
      <div class="flex flex-col gap-0.5">
        <p class="font-medium text-ink-gray-8">{{ t(row.label) }}</p>
        <p class="text-ink-gray-6 text-p-sm">{{ t(row.description) }}</p>
      </div>

      <Button class="ml-4 shrink-0" :loading="row.loading()" @click="row.onClick">
        {{ t(row.buttonLabel || row.label) }}
      </Button>
    </div>

    <ErrorMessage v-if="error" :message="error" class="py-3" />
  </SettingsCard>

  <!-- Let's Encrypt email dialog -->
  <ActionDialog
    v-model:open="showSslEmail"
    :title="t('siteSettings.enableSsl')"
    :error="sslEmailError"
    :confirm-label="t('siteSettings.enableSsl')"
    :loading="sslLoading"
    :disabled="!sslEmail"
    @confirm="enableSsl(sslEmail)"
  >
    <TextInput
      v-model="sslEmail"
      type="email"
      :label="t('siteSettings.sslEmail')"
      :description="t('siteSettings.sslEmailDesc')"
      placeholder="you@example.com"
      @keydown.enter="enableSsl(sslEmail)"
    />
  </ActionDialog>
</template>
