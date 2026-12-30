<script setup lang="ts">
import { Button, Dialog, ErrorMessage, Spinner, TextInput, toast } from 'frappe-ui'
import QrcodeVue from 'qrcode.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { twoFactorApi } from '@/api/twoFactor'
import CodeBlock from '@/components/common/CodeBlock.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import Table from '@/components/common/Table.vue'
import SettingsIllustration from '@/components/settings/SettingsIllustration.vue'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import type { TwoFactorCredential, TwoFactorEnrollment, TwoFactorStatus } from '@/types/auth'
import { errorMessage } from '@/utils/error'
import { fmtDateTime } from '@/utils/taskFormat'

const { t, locale } = useI18n()
const columns = computed(() => [
  { label: t('accountSecurity.device'), key: 'name', class: 'w-48' },
  { label: t('accountSecurity.added'), key: 'confirmed_at', class: 'w-36' },
  { label: t('accountSecurity.lastUsed'), key: 'last_used_at', class: 'w-36' },
  { label: '', key: 'actions', class: 'w-12' },
])

const loading = ref(true)
const busy = ref(false)
const error = ref('')
const status = ref<TwoFactorStatus>({
  enabled: false,
  credentials: [],
  recovery_codes_remaining: 0,
  max_devices: 0,
})

const atDeviceLimit = computed(
  () => status.value.max_devices > 0 && status.value.credentials.length >= status.value.max_devices,
)

const fmtTimestamp = (seconds: number | null) => (seconds ? fmtDateTime(seconds * 1000, locale.value) : t('accountSecurity.never'))

// A device only counts once its code has been verified; half-finished ones are noise.
const devices = computed(() => status.value.credentials.filter((row) => row.confirmed))

const showAdd = ref(false)
const showCodes = ref(false)
const showRemove = ref(false)
const showRegenerate = ref(false)

const deviceName = ref('')
const otp = ref('')
// Proves an enrolled device again before a change to two-factor itself.
const currentCode = ref('')
const enrollment = ref<TwoFactorEnrollment | null>(null)
const codes = ref<string[]>([])
const removing = ref<TwoFactorCredential | null>(null)

const isLastDevice = computed(() => devices.value.length === 1)

const removingLastUsed = computed(() => {
  const lastUsed = removing.value?.last_used_at

  return lastUsed ? t('accountSecurity.lastUsedDate', { date: fmtDateTime(lastUsed * 1000, locale.value) }) : t('accountSecurity.neverUsed')
})

// Dismissing the dialog abandons the pending credential, which would otherwise sit in
// the store consuming one of the device slots until it expires.
watch(showAdd, async (open) => {
  if (open || !enrollment.value) return
  const abandoned = enrollment.value
  enrollment.value = null
  try {
    await twoFactorApi.removeDevice(abandoned.name)
  } catch {
    // Nothing to do: it expires on its own, and the user has already moved on.
  }
  await load()
})

const openAdd = () => {
  deviceName.value = ''
  otp.value = ''
  currentCode.value = ''
  enrollment.value = null
  error.value = ''
  showAdd.value = true
}

const canEnroll = computed(
  () => Boolean(deviceName.value.trim()) && (!status.value.enabled || Boolean(currentCode.value)),
)

const startEnrollment = async () => {
  // Fired on blur and Enter, so guard against re-enrolling an already-named device.
  if (enrollment.value || busy.value || !canEnroll.value) return
  error.value = ''
  busy.value = true
  try {
    enrollment.value = await twoFactorApi.startEnrollment(deviceName.value, currentCode.value)
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.enrollFailed'))
  } finally {
    busy.value = false
  }
}

const confirmEnrollment = async () => {
  const pending = enrollment.value
  if (!pending) return

  error.value = ''
  busy.value = true
  try {
    const result = await twoFactorApi.confirm(pending.name, otp.value)
    status.value = result
    // Cleared before closing: the close handler deletes whatever enrollment is still
    // pending, and this one is now confirmed.
    enrollment.value = null
    showAdd.value = false
    if (result.recovery_codes) {
      codes.value = result.recovery_codes
      showCodes.value = true
    }
    toast.success(t('accountSecurity.deviceAdded'))
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.verifyFailed'))
  } finally {
    busy.value = false
  }
}

const promptRemove = (row: TwoFactorCredential) => {
  removing.value = row
  currentCode.value = ''
  error.value = ''
  showRemove.value = true
}

const confirmRemove = async () => {
  const target = removing.value
  if (!target) return

  error.value = ''
  busy.value = true
  try {
    status.value = await twoFactorApi.removeDevice(target.name, currentCode.value)
    showRemove.value = false
    toast.success(t('accountSecurity.deviceRemoved'))
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.removeDeviceFailed'))
  } finally {
    busy.value = false
  }
}

const promptRegenerate = () => {
  currentCode.value = ''
  error.value = ''
  showRegenerate.value = true
}

const regenerate = async () => {
  error.value = ''
  busy.value = true
  try {
    const result = await twoFactorApi.regenerateRecoveryCodes(currentCode.value)
    codes.value = result.recovery_codes
    showRegenerate.value = false
    showCodes.value = true
    await load()
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.regenerateFailed'))
  } finally {
    busy.value = false
  }
}

const downloadCodes = () => {
  const body = `${t('accountSecurity.recoveryFileTitle')}\n\n${t('accountSecurity.recoveryFileDesc')}\n\n${codes.value.join('\n')}\n`
  const url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }))
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: 'pilot-recovery-codes.txt',
  })
  link.click()
  URL.revokeObjectURL(url)
  showCodes.value = false
}

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t('console.copied'))
  } catch {
    toast.error(t('accountSecurity.copyFailed'))
  }
}

const load = async () => {
  try {
    status.value = await twoFactorApi.status()
  } catch (e) {
    toast.error(errorMessage(e, t('accountSecurity.twoFactorFailed')))
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="space-y-6">
    <div class="flex justify-between items-center gap-3">
      <div class="flex flex-col gap-1">
        <p class="text-base-medium text-ink-gray-8">{{ t('accountSecurity.twoFactor') }}</p>
        <p class="text-ink-gray-6 text-p-sm">
          {{ t('accountSecurity.deviceCount', { count: devices.length, max: status.max_devices }) }}
        </p>
      </div>

      <Button v-if="!atDeviceLimit" icon-left="lucide-plus" @click="openAdd">{{ t('accountSecurity.addDevice') }}</Button>
    </div>

    <div
      v-if="atDeviceLimit"
      class="bg-surface-amber-1 p-3 border border-outline-amber-2 rounded-6 text-ink-amber-7 text-p-sm"
    >
      {{ t('accountSecurity.limitWarning', { max: status.max_devices }) }}
    </div>

    <EmptyState
      compact
      v-if="!devices.length"
      :title="t('accountSecurity.noDevices')"
      :description="t('accountSecurity.noDevicesDesc')"
    >
      <template #illustration>
        <SettingsIllustration kind="two-factor" />
      </template>
    </EmptyState>

    <Table v-else :columns="columns" :rows="devices" height="max-h-96">
      <template #name="{ row }">
        <span class="block max-w-full text-ink-gray-7 truncate" :title="row.name">
          {{ row.name }}
        </span>
      </template>

      <template #confirmed_at="{ row }">
        <span class="text-ink-gray-6 text-sm">{{ fmtTimestamp(row.confirmed_at) }}</span>
      </template>

      <template #last_used_at="{ row }">
        <span class="text-ink-gray-6 text-sm">{{ fmtTimestamp(row.last_used_at) }}</span>
      </template>

      <template #actions="{ row }">
        <Button
          variant="ghost"
          theme="red"
          icon="lucide-trash-2"
          :label="t('accountSecurity.removeDevice')"
          :tooltip="t('accountSecurity.removeDevice')"
          @click="promptRemove(row)"
        />
      </template>
    </Table>

    <div v-if="status.enabled" class="pt-2 border-t border-outline-gray-1">
      <SettingsRow
        class="-mx-3"
        :label="t('accountSecurity.recoveryCodes')"
        :description="t('accountSecurity.remainingCodes', { count: status.recovery_codes_remaining })"
      >
        <Button @click="promptRegenerate">{{ t('accountSecurity.regenerate') }}</Button>
      </SettingsRow>
    </div>
  </div>

  <Dialog v-model="showAdd" :title="t('accountSecurity.addDevice')" size="md">
    <div class="space-y-3">
      <TextInput
        v-if="!enrollment"
        v-model="deviceName"
        :label="t('accountSecurity.deviceName')"
        required
        :placeholder="t('accountSecurity.myPhone')"
        maxlength="40"
        @keydown.enter="startEnrollment"
      />

      <TextInput
        v-if="!enrollment && status.enabled"
        v-model="currentCode"
        :label="t('accountSecurity.currentCode')"
        :description="t('accountSecurity.codeDesc')"
        required
        placeholder="123456"
        autocomplete="one-time-code"
        @keydown.enter="startEnrollment"
      />

      <template v-if="enrollment">
        <p class="text-ink-gray-6 text-p-base">
          {{ t('accountSecurity.scan') }}
        </p>

        <QrcodeVue
          :value="enrollment.provisioning_url"
          :size="208"
          :margin="4"
          background="#ffffff"
          foreground="#000000"
          level="M"
          render-as="svg"
          class="mx-auto rounded-6"
        />

        <details class="group">
          <summary class="flex items-center gap-1.5 text-ink-gray-6 cursor-pointer select-none">
            <span class="size-4 transition-transform group-open:rotate-90 lucide-chevron-right" />
            {{ t('accountSecurity.manual') }}
          </summary>

          <CodeBlock :code="enrollment.secret" class="mt-2" />
        </details>

        <TextInput
          v-model="otp"
          :label="t('accountSecurity.appCode')"
          required
          placeholder="123456"
          autofocus
        />
      </template>
    </div>

    <ErrorMessage v-if="error" :message="error" class="mt-2" />
    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="showAdd = false">{{ t('sites.cancel') }}</Button>
        <Button
          v-if="!enrollment"
          variant="solid"
          :loading="busy"
          :disabled="!canEnroll"
          @click="startEnrollment"
          >{{ t('accountSecurity.getQr') }}</Button
        >
        <Button v-else variant="solid" :loading="busy" :disabled="!otp" @click="confirmEnrollment"
          >{{ t('accountSecurity.verify') }}</Button
        >
      </div>
    </template>
  </Dialog>

  <Dialog v-model="showCodes" :title="t('accountSecurity.saveCodes')" size="md">
    <p class="text-ink-gray-7 text-p-base">
      {{ t('accountSecurity.saveCodesWarning') }}
    </p>

    <div class="gap-x-6 gap-y-2 grid grid-cols-2 bg-surface-gray-2 mt-3 px-4 py-3.5 rounded-6">
      <span v-for="code in codes" :key="code" class="font-mono text-ink-gray-8 text-sm text-center">
        {{ code }}
      </span>
    </div>

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button @click="copy(codes.join('\n'))">{{ t('accountSecurity.copyAll') }}</Button>
        <Button variant="solid" icon-left="lucide-download" @click="downloadCodes">
          {{ t('logs.download') }}
        </Button>
      </div>
    </template>
  </Dialog>

  <Dialog
    v-model="showRemove"
    :title="t(isLastDevice ? 'accountSecurity.turnOff' : 'accountSecurity.removeDevice')"
    size="lg"
  >
    <div class="flex items-center gap-3 px-3 py-2.5 border border-outline-gray-1.5 rounded-5">
      <span class="flex justify-center items-center bg-surface-gray-2 rounded-4 size-8 shrink-0">
        <span class="size-4 text-ink-gray-5 lucide-key-round" aria-hidden="true" />
      </span>

      <span class="flex flex-col flex-1 gap-0.5 min-w-0">
        <span class="text-base-medium text-ink-gray-8 truncate">{{ removing?.name }}</span>
        <span class="text-ink-gray-5 text-sm">{{ removingLastUsed }}</span>
      </span>
    </div>

    <p class="mt-4 text-ink-gray-6 text-p-base">
      {{ t(isLastDevice ? 'accountSecurity.lastDeviceWarning' : 'accountSecurity.deviceWarning') }}
    </p>

    <TextInput
      v-model="currentCode"
      class="mt-4"
      :label="t('accountSecurity.currentCode')"
      :description="t('accountSecurity.codeDesc')"
      required
      placeholder="123456"
      autocomplete="one-time-code"
    />

    <ErrorMessage v-if="error" :message="error" class="mt-2" />

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="showRemove = false">{{ t('sites.cancel') }}</Button>
        <Button
          variant="solid"
          theme="red"
          :loading="busy"
          :disabled="!currentCode"
          @click="confirmRemove"
        >
          {{ t(isLastDevice ? 'accountSecurity.removeTurnOff' : 'accountSecurity.removeDevice') }}
        </Button>
      </div>
    </template>
  </Dialog>

  <Dialog v-model="showRegenerate" :title="t('accountSecurity.regenerateCodes')" size="md">
    <p class="text-ink-gray-7 text-p-base">
      {{ t('accountSecurity.regenerateWarning') }}
    </p>

    <TextInput
      v-model="currentCode"
      class="mt-4"
      :label="t('accountSecurity.currentCode')"
      :description="t('accountSecurity.codeDesc')"
      required
      placeholder="123456"
      autocomplete="one-time-code"
    />

    <ErrorMessage v-if="error" :message="error" class="mt-2" />
    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="showRegenerate = false">{{ t('sites.cancel') }}</Button>
        <Button variant="solid" :loading="busy" :disabled="!currentCode" @click="regenerate"
          >{{ t('accountSecurity.regenerate') }}</Button
        >
      </div>
    </template>
  </Dialog>
</template>
