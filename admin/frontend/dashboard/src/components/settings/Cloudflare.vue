<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Alert, Badge, Button, ErrorMessage, Spinner, toast } from 'frappe-ui'

import SettingsSwitch from '@/components/settings/SettingsSwitch.vue'

import { settingsApi } from '@/api/settings'
import type { CloudflareStatus } from '@/types/settings'
import { errorMessage } from '@/utils/error'

const { t } = useI18n()
const loading = ref(true)
const loaded = ref(false)
const saving = ref(false)
const error = ref('')
const production = ref(true)
const saved = ref(false)
const enabled = ref(false)
const status = ref<CloudflareStatus | null>(null)

const proxiedDomains = computed(
  () => status.value?.domains.filter((d) => d.is_behind_cloudflare) ?? [],
)
const mismatch = computed(() => {
  if (!status.value) return ''
  if (enabled.value && !proxiedDomains.value.length) {
    return t('firewall.noProxy')
  }
  if (!enabled.value && proxiedDomains.value.length) {
    return t('firewall.proxyMismatch')
  }
  return ''
})

const save = async () => {
  saving.value = true
  error.value = ''
  try {
    await settingsApi.update({ proxy: { cloudflare: enabled.value } })
    saved.value = enabled.value
    toast.success(t(enabled.value ? 'firewall.proxyEnabled' : 'firewall.proxyDisabled'))
  } catch (e) {
    error.value = errorMessage(e, t('firewall.saveFailed'))
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    const data = await settingsApi.get()
    production.value = !!data.production?.enabled
    saved.value = enabled.value = !!data.proxy?.cloudflare
    loaded.value = true
    status.value = await settingsApi.cloudflareStatus()
  } catch (e) {
    error.value = errorMessage(e, t('firewall.proxyLoadFailed'))
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="space-y-6">
    <Alert
      v-if="!production"
      class="border border-outline-gray-2"
      :title="t('firewall.notEnforced')"
      theme="amber"
      :dismissible="false"
    >
      <template #description>
        <i18n-t keypath="firewall.proxyProduction" tag="span" class="text-ink-gray-6 text-p-sm">
          <template #command><span class="font-mono text-xs">pilot setup production</span></template>
        </i18n-t>
      </template>
    </Alert>

    <SettingsSwitch
      :label="t('firewall.proxyLabel')"
      :description="t('firewall.proxyDesc')"
      :model-value="enabled"
      :disabled="!loaded"
      @update:model-value="(v: boolean) => (enabled = v)"
    />

    <div v-if="status" class="space-y-2">
      <p class="font-medium text-ink-gray-8">{{ t('firewall.traffic') }}</p>
      <p class="text-ink-gray-6 text-p-sm">
        {{ t(status.has_edge_proxy ? 'firewall.edgePath' : 'firewall.directPath') }}
      </p>
    </div>

    <div v-if="status?.domains.length" class="space-y-2">
      <p class="font-medium text-ink-gray-8">{{ t('firewall.domains') }}</p>
      <div
        v-for="item in status.domains"
        :key="item.domain"
        class="flex justify-between items-center text-p-base"
      >
        <span class="font-mono text-xs text-ink-gray-7">{{ item.domain }}</span>
        <Badge
          :theme="item.is_behind_cloudflare ? 'amber' : 'gray'"
          :label="item.is_behind_cloudflare ? 'Cloudflare' : t('firewall.direct')"
        />
      </div>
    </div>

    <Alert
      v-if="mismatch"
      class="border border-outline-gray-2"
      :title="t('firewall.dns')"
      theme="amber"
      :dismissible="false"
    >
      <template #description>
        <span class="text-ink-gray-6 text-p-sm">{{ mismatch }}</span>
      </template>
    </Alert>

    <i18n-t keypath="firewall.tlsWarning" tag="p" class="text-ink-gray-6 text-p-sm">
      <template #strict><b>Full (strict)</b></template>
      <template #https><b>Always Use HTTPS</b></template>
    </i18n-t>

    <ErrorMessage v-if="error" :message="error" />

    <div class="flex justify-end">
      <Button
        variant="solid"
        :loading="saving"
        :disabled="!loaded || enabled === saved"
        @click="save"
      >
        {{ t('firewall.save') }}
      </Button>
    </div>
  </div>
</template>
