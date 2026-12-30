<script setup lang="ts">
import { Button, Spinner, Textarea, toast } from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/api/client'
import { sshKeysApi } from '@/api/sshKeys'
import ActionDialog from '@/components/common/ActionDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import Table from '@/components/common/Table.vue'
import SettingsIllustration from '@/components/settings/SettingsIllustration.vue'
import type { AuthorizedSSHKey } from '@/types/sshKeys'
import { errorMessage } from '@/utils/error'

interface KeyRow {
  fingerprint: string
  label: string
}

const { t } = useI18n()
const columns = computed(() => [
  { label: t('accountSecurity.name'), key: 'label', class: 'w-1/3' },
  { label: t('accountSecurity.fingerprint'), key: 'fingerprint' },
  { label: '', key: 'actions', class: 'w-12' },
])

const loading = ref(true)
const adding = ref(false)
const error = ref('')
const loadError = ref('')
const keys = ref<AuthorizedSSHKey[]>([])
const newKey = ref('')
const showAdd = ref(false)
const showRemove = ref(false)
const removing = ref<KeyRow | null>(null)
const removingBusy = ref(false)

const rows = computed(() =>
  keys.value.map((k) => ({ fingerprint: k.fingerprint, label: k.comment || t('accountSecurity.unnamedKey') })),
)
const isLastKey = computed(() => rows.value.length <= 1)

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    keys.value = (await sshKeysApi.list()).keys || []
  } catch (e) {
    loadError.value = errorMessage(e, t('accountSecurity.loadKeysFailed'))
  } finally {
    loading.value = false
  }
}

const openAdd = () => {
  newKey.value = ''
  error.value = ''
  showAdd.value = true
}

const add = async () => {
  adding.value = true
  error.value = ''
  try {
    const result = await sshKeysApi.add(newKey.value.trim())
    if (result.fingerprint) {
      showAdd.value = false
      toast.success(t('accountSecurity.keyAdded'))
      await load()
    } else {
      error.value = apiErrorMessage(result, t('accountSecurity.addKeyFailed'))
    }
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.addKeyFailed'))
  } finally {
    adding.value = false
  }
}

const promptRemove = (row: KeyRow) => {
  removing.value = row
  showRemove.value = true
}

const confirmRemove = async () => {
  const target = removing.value
  if (!target) return

  removingBusy.value = true
  try {
    const response = await sshKeysApi.remove(target.fingerprint)
    if (response.ok) {
      toast.success(t('accountSecurity.keyRemoved'))
      showRemove.value = false
      await load()
    } else {
      toast.error(apiErrorMessage(await response.json(), t('accountSecurity.removeKeyFailed')))
    }
  } catch (e) {
    toast.error(errorMessage(e, t('accountSecurity.removeKeyFailed')))
  } finally {
    removingBusy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading && !keys.length" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="space-y-6">
    <div class="flex justify-between items-center gap-3">
      <div class="flex flex-col gap-1">
        <p class="text-base-medium text-ink-gray-8">{{ t('accountSecurity.authorizedKeys') }}</p>
        <p class="text-ink-gray-6 text-p-sm">{{ t('accountSecurity.authorizedDesc') }}</p>
      </div>

      <Button icon-left="lucide-plus" :label="t('accountSecurity.addKey')" @click="openAdd" />
    </div>

    <div
      v-if="loadError"
      class="py-12 border border-dashed rounded-7 border-outline-red-2 text-ink-red-2 text-p-sm text-center"
    >
      {{ loadError }}
    </div>

    <EmptyState
      compact
      v-else-if="!rows.length"
      :title="t('accountSecurity.noKeys')"
      :description="t('accountSecurity.noKeysDesc')"
    >
      <template #illustration>
        <SettingsIllustration kind="ssh-keys" />
      </template>
    </EmptyState>
    <Table v-else :columns="columns" :rows="rows" height="max-h-96">
      <template #actions="{ row }">
        <Button
          variant="ghost"
          theme="red"
          icon="lucide-trash-2"
          :label="t('accountSecurity.removeSsh')"
          :tooltip="t('accountSecurity.removeSsh')"
          @click="promptRemove(row)"
        />
      </template>
    </Table>
  </div>

  <ActionDialog
    v-model:open="showAdd"
    :title="t('accountSecurity.addSsh')"
    :error="error"
    :confirm-label="t('accountSecurity.addKey')"
    :loading="adding"
    :disabled="!newKey.trim()"
    @confirm="add"
  >
    <Textarea
      v-model="newKey"
      :label="t('accountSecurity.publicKey')"
      required
      :rows="3"
      placeholder="ssh-ed25519 AAAA… user@host"
    />
  </ActionDialog>

  <ActionDialog
    v-model:open="showRemove"
    :title="t('accountSecurity.removeSsh')"
    :subject="{
      label: removing?.label,
      description: removing?.fingerprint,
      icon: 'lucide-key-round',
    }"
    :confirm-label="t('accountSecurity.removeSsh')"
    confirm-theme="red"
    :loading="removingBusy"
    :hide-actions="isLastKey"
    @confirm="confirmRemove"
  >
    <p v-if="isLastKey" class="text-p-base text-ink-gray-6">
      {{ t('accountSecurity.lastKeyWarning') }}
    </p>

    <p v-else class="text-p-base text-ink-gray-6">
      {{ t('accountSecurity.keyWarning') }}
    </p>
  </ActionDialog>
</template>
