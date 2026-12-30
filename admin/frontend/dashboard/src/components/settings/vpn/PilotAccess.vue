<script setup lang="ts">
import { toast } from 'frappe-ui'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vpnApi } from '@/api/vpn'
import ActionDialog from '@/components/common/ActionDialog.vue'
import CopyBtn from '@/components/common/CopyBtn.vue'
import SettingsSwitch from '@/components/settings/SettingsSwitch.vue'
import { useSession } from '@/composables/auth/useSession'
import { useVpn } from '@/composables/vpn/useVpn'
import type { Vpn } from '@/types/vpn'
import { errorMessage } from '@/utils/error'

interface Props {
  state: Vpn
}

defineProps<Props>()
const { t } = useI18n()

const RESCUE_COMMAND = 'pilot admin allow-public-access'
const host = window.location.host

const { vpn } = useVpn()
const { session } = useSession()
const isConfirming = ref(false)
const saving = ref(false)
const error = ref('')

const set = async (isVpnOnly: boolean) => {
  saving.value = true
  error.value = ''
  try {
    vpn.value = await vpnApi.setPilotVpnOnly(isVpnOnly)
    isConfirming.value = false
    toast.success(t(isVpnOnly ? 'vpn.onlyVpn' : 'vpn.everyone'))
  } catch (caught) {
    error.value = errorMessage(caught, t('vpn.changeAccessFailed'))
    if (!isVpnOnly) toast.error(error.value)
  } finally {
    saving.value = false
  }
}

const toggle = (isVpnOnly: boolean) => {
  error.value = ''
  if (isVpnOnly) isConfirming.value = true
  else set(false)
}
</script>

<template>
  <SettingsSwitch
    :label="t('vpn.onlyVpnLabel')"
    :description="
      state.is_on_vpn || state.is_pilot_vpn_only
        ? t('vpn.closeSignIn')
        : t('vpn.notOnVpn', { host })
    "
    :disabled="saving || (!state.is_on_vpn && !state.is_pilot_vpn_only)"
    :model-value="state.is_pilot_vpn_only"
    @update:model-value="toggle"
  />

  <ActionDialog
    v-model:open="isConfirming"
    :title="t('vpn.closePilotQuestion')"
    :confirm-label="t('vpn.closePilot')"
    :error="error"
    :loading="saving"
    @confirm="set(true)"
  >
    <div class="space-y-4 text-ink-gray-7 text-p-base">
      <p>
        <i18n-t keypath="vpn.onlyDevices" tag="span">
          <template #host><strong>{{ host }}</strong></template>
        </i18n-t>
        <span v-if="session.centralEnabled"> {{ t('vpn.centralWarning') }}</span>
      </p>
      <div class="space-y-1.5">
        <p>{{ t('vpn.rescue') }}</p>
        <p class="flex items-center gap-2 px-3 py-2 bg-surface-gray-2 rounded-5">
          <code class="flex-1 text-sm">{{ RESCUE_COMMAND }}</code>
          <CopyBtn :text="RESCUE_COMMAND" />
        </p>
      </div>
    </div>
  </ActionDialog>
</template>
