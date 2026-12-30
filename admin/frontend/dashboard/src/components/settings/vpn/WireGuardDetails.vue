<script setup lang="ts">
import { Badge, Button, ErrorMessage } from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vpnApi } from '@/api/vpn'
import CopyBtn from '@/components/common/CopyBtn.vue'
import PortsDialog from '@/components/settings/vpn/PortsDialog.vue'
import type { WireGuard } from '@/types/vpn'
import { errorMessage } from '@/utils/error'
import { relativeTime } from '@/utils/time'

interface Props {
  tunnel: WireGuard
}

const props = defineProps<Props>()
const { t, locale } = useI18n()
defineEmits<{ back: []; replace: []; remove: [] }>()

const names = ref<string[] | null>(null)
const error = ref('')
const isEditingPorts = ref(false)

const facts = computed(() => [
  { label: t('vpn.server'), value: props.tunnel.address },
  { label: t('vpn.vpnServer'), value: props.tunnel.endpoint },
  { label: t('vpn.devices'), value: props.tunnel.allowed_networks.join(', ') },
])

onMounted(async () => {
  try {
    names.value = await vpnApi.tunnelNames()
  } catch (caught) {
    error.value = errorMessage(caught, t('vpn.namesFailed'))
  }
})
</script>

<template>
  <div class="space-y-6">
    <header class="flex items-center gap-2">
      <Button variant="ghost" icon="lucide-arrow-left" :label="t('vpn.back')" @click="$emit('back')" />
      <h3 class="flex-1 min-w-0 text-base-medium text-ink-gray-8 truncate">{{ tunnel.name }}</h3>
      <Button @click="$emit('replace')">{{ t('vpn.replaceFile') }}</Button>
      <Button @click="$emit('remove')">{{ t('vpn.remove') }}</Button>
    </header>

    <dl class="gap-x-6 gap-y-3 grid grid-cols-[8rem_minmax(0,1fr)] text-p-base">
      <dt class="text-ink-gray-6">{{ t('vpn.status') }}</dt>
      <dd>
        <Badge :theme="tunnel.is_connected ? 'green' : 'red'">
          {{ t(tunnel.is_connected ? 'vpn.connected' : 'vpn.noAnswer') }}
        </Badge>
      </dd>
      <template v-for="fact in facts" :key="fact.label">
        <dt class="text-ink-gray-6">{{ fact.label }}</dt>
        <dd class="font-mono text-ink-gray-8 text-sm break-all">{{ fact.value }}</dd>
      </template>
      <dt class="text-ink-gray-6">{{ t('vpn.ports') }}</dt>
      <dd class="flex items-center gap-1">
        <span class="font-mono text-ink-gray-8 text-sm break-all"
          >{{ tunnel.ports.join(', ') }}</span
        >
        <Button
          variant="ghost"
          size="sm"
          icon="lucide-pencil"
          :label="t('vpn.editPorts')"
          :tooltip="t('vpn.edit')"
          @click="isEditingPorts = true"
        />
      </dd>
      <dt class="text-ink-gray-6">{{ t('vpn.lastContact') }}</dt>
      <dd class="text-ink-gray-8">
        {{ tunnel.last_handshake ? relativeTime(tunnel.last_handshake * 1000, locale) : t('vpn.never') }}
      </dd>
    </dl>

    <section class="space-y-2">
      <h4 class="text-base-medium text-ink-gray-8">{{ t('vpn.dnsNames') }}</h4>
      <ErrorMessage v-if="error" :message="error" />
      <p v-else-if="names && !names.length" class="text-ink-gray-6 text-p-sm">
        {{ t('vpn.noCert') }}
      </p>
      <ul v-else class="divide-y divide-outline-gray-1">
        <li v-for="name in names" :key="name" class="flex items-center gap-3 py-2.5">
          <span class="flex-1 min-w-0 text-ink-gray-8 truncate">{{ name }}</span>
          <span class="font-mono text-ink-gray-6 text-sm">{{ tunnel.address }}</span>
          <CopyBtn :text="`${tunnel.address} ${name}`" class="text-ink-gray-5" />
        </li>
      </ul>
    </section>

    <PortsDialog v-model:open="isEditingPorts" :ports="tunnel.ports" />
  </div>
</template>
