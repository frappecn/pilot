<script setup lang="ts">
import { Alert, Badge, Button, Dialog, ErrorMessage, Spinner } from 'frappe-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/client'
import { vpnApi } from '@/api/vpn'
import ActionDialog from '@/components/common/ActionDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import AddVpnDialog from '@/components/settings/vpn/AddVpnDialog.vue'
import PilotAccess from '@/components/settings/vpn/PilotAccess.vue'
import WireGuardDetails from '@/components/settings/vpn/WireGuardDetails.vue'
import { useVpn } from '@/composables/vpn/useVpn'
import type { VpnNetwork } from '@/types/vpn'
import { errorMessage } from '@/utils/error'

const { vpn, isVpnEnabled, loadVpn } = useVpn()
const { t } = useI18n()
const loadError = ref('')
const isAdding = ref(false)
const isReplacing = ref(false)
const isShowingDetails = ref(false)

const tunnel = computed(() => vpn.value?.wireguard ?? null)
const onlyKind = computed(() => {
  if (isReplacing.value) return 'wireguard'
  return tunnel.value || !vpn.value?.is_wireguard_supported ? 'address' : undefined
})

const openAdd = (replace = false) => {
  isReplacing.value = replace
  isAdding.value = true
}

// `null` removes the WireGuard VPN.
const removing = ref<{ name: string; network: VpnNetwork | null } | null>(null)
const isRemoving = computed({
  get: () => removing.value !== null,
  set: (isOpen) => {
    if (!isOpen) removing.value = null
  },
})
const removeBusy = ref(false)
const removeError = ref('')
const users = ref<string[]>([])
const isInUse = computed({
  get: () => users.value.length > 0,
  set: (isOpen) => {
    if (!isOpen) users.value = []
  },
})

const askRemove = (name: string, network: VpnNetwork | null) => {
  removeError.value = ''
  removing.value = { name, network }
}

const remove = async () => {
  if (!removing.value) return
  const { network } = removing.value
  removeBusy.value = true
  try {
    vpn.value = network ? await vpnApi.removeNetwork(network.address) : await vpnApi.disconnect()
    if (!network) isShowingDetails.value = false
    removing.value = null
  } catch (caught) {
    const inUseBy = caught instanceof ApiError ? caught.details.users : null
    if (Array.isArray(inUseBy)) {
      users.value = inUseBy.map(String)
      removing.value = null
    } else {
      removeError.value = errorMessage(caught, t('vpn.removeFailed'))
    }
  } finally {
    removeBusy.value = false
  }
}

const load = async () => {
  try {
    await loadVpn()
    loadError.value = ''
  } catch (caught) {
    if (!vpn.value) loadError.value = errorMessage(caught, t('vpn.loadFailed'))
  }
}

// The status of the tunnel changes on its own.
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  poll = setInterval(() => tunnel.value && load(), 5000)
})
onUnmounted(() => clearInterval(poll))
</script>

<template>
  <ErrorMessage v-if="loadError" :message="loadError" />
  <div v-else-if="!vpn" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <WireGuardDetails
    v-else-if="isShowingDetails && tunnel"
    :tunnel="tunnel"
    @back="isShowingDetails = false"
    @replace="openAdd(true)"
    @remove="askRemove(tunnel.name, null)"
  />

  <div v-else class="space-y-6">
    <Alert v-if="!vpn.is_production" :title="t('vpn.notEnforced')" theme="amber" :dismissible="false">
      <template #description>
        <i18n-t keypath="vpn.enforceHint" tag="span" class="text-ink-gray-6 text-p-sm">
          <template #command><span class="font-mono text-xs">pilot setup production</span></template>
        </i18n-t>
      </template>
    </Alert>

    <EmptyState
      v-if="!isVpnEnabled"
      icon="lucide-network"
      :title="t('vpn.noVpn')"
      :description="t('vpn.noVpnDesc')"
    >
      <Button variant="solid" @click="openAdd()">{{ t('vpn.connect') }}</Button>
    </EmptyState>

    <template v-else>
      <section>
        <header class="flex justify-between items-center gap-3">
          <h3 class="text-base-medium text-ink-gray-8">{{ t('vpn.networks') }}</h3>
          <Button icon-left="lucide-plus" @click="openAdd()">{{ t('vpn.add') }}</Button>
        </header>

        <ul class="mt-2 divide-y divide-outline-gray-1">
          <li v-if="tunnel" class="flex items-center gap-3 py-3">
            <span class="place-items-center grid bg-surface-gray-2 rounded-4 size-8 shrink-0">
              <span class="size-4 text-ink-gray-6 lucide-network" />
            </span>
            <button type="button" class="flex-1 min-w-0 text-left" @click="isShowingDetails = true">
              <span class="block text-base-medium text-ink-gray-8 truncate">{{ tunnel.name }}</span>
              <span class="block text-ink-gray-6 text-p-sm truncate">
                WireGuard, {{ tunnel.allowed_networks.join(', ') }}
              </span>
            </button>
            <Badge :theme="tunnel.is_connected ? 'green' : 'red'">
              {{ t(tunnel.is_connected ? 'vpn.connected' : 'vpn.noAnswer') }}
            </Badge>
            <Button
              variant="ghost"
              icon="lucide-chevron-right"
              :label="t('vpn.showDetails')"
              @click="isShowingDetails = true"
            />
          </li>

          <li
            v-for="network in vpn.networks"
            :key="network.address"
            class="flex items-center gap-3 py-3"
          >
            <span class="place-items-center grid bg-surface-gray-2 rounded-4 size-8 shrink-0">
              <span class="size-4 text-ink-gray-6 lucide-building-2" />
            </span>
            <span class="flex-1 min-w-0">
              <span class="block text-base-medium text-ink-gray-8 truncate"
                >{{ network.name }}</span
              >
              <span class="block text-ink-gray-6 text-p-sm truncate">{{ network.address }}</span>
            </span>
            <Badge>{{ t('vpn.fixed') }}</Badge>
            <Button
              variant="ghost"
              icon="lucide-x"
              :label="t('vpn.removeName', { name: network.name })"
              :tooltip="t('vpn.remove')"
              @click="askRemove(network.name, network)"
            />
          </li>
        </ul>
      </section>

      <PilotAccess v-if="vpn.is_production" :state="vpn" />
    </template>
  </div>

  <AddVpnDialog v-model:open="isAdding" :only="onlyKind" />

  <ActionDialog
    v-model:open="isRemoving"
    :title="t('vpn.removeVpn')"
    :confirm-label="t('vpn.remove')"
    confirm-theme="red"
    :error="removeError"
    :loading="removeBusy"
    @confirm="remove"
  >
    <i18n-t keypath="vpn.removeWarning" tag="p" class="text-ink-gray-7 text-p-base">
      <template #name><strong>{{ removing?.name }}</strong></template>
    </i18n-t>
  </ActionDialog>

  <Dialog v-model="isInUse" :title="t('vpn.inUse')" size="md">
    <p class="text-ink-gray-7 text-p-base">
      {{ t('vpn.inUseWarning') }}
    </p>
    <ul class="mt-3 divide-y divide-outline-gray-1 text-ink-gray-8">
      <li v-for="user in users" :key="user" class="py-2.5">{{ user }}</li>
    </ul>
    <template #actions>
      <div class="flex justify-end"><Button @click="isInUse = false">{{ t('vpn.close') }}</Button></div>
    </template>
  </Dialog>
</template>
