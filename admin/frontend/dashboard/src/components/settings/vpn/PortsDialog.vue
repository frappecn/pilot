<script setup lang="ts">
import { TextInput } from 'frappe-ui'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { vpnApi } from '@/api/vpn'
import ActionDialog from '@/components/common/ActionDialog.vue'
import { useVpn } from '@/composables/vpn/useVpn'
import { errorMessage } from '@/utils/error'
import { parsePorts } from '@/utils/vpnPorts'

interface Props {
  ports: number[]
}

const props = defineProps<Props>()
const { t } = useI18n()
const open = defineModel<boolean>('open', { required: true })

const { vpn } = useVpn()
const text = ref('')
const error = ref('')
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  text.value = props.ports.join(', ')
  error.value = ''
})

const save = async () => {
  saving.value = true
  error.value = ''
  try {
    vpn.value = await vpnApi.setPorts(parsePorts(text.value))
    open.value = false
  } catch (caught) {
    error.value = errorMessage(caught, t('vpn.portsFailed'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <ActionDialog
    v-model:open="open"
    :title="t('vpn.ports')"
    :confirm-label="t('sites.save')"
    :error="error"
    :loading="saving"
    :disabled="!text.trim()"
    @confirm="save"
  >
    <TextInput
      v-model="text"
      :label="t('vpn.portLabel')"
      :description="t('vpn.portHint')"
      @keydown.enter.prevent="text.trim() && !saving && save()"
    />
  </ActionDialog>
</template>
