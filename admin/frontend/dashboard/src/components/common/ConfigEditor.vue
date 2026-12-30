<script setup lang="ts">
import { Button, Dialog, Dropdown, type DropdownItem, ErrorMessage } from 'frappe-ui'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfigEntryDialog from '@/components/common/ConfigEntryDialog.vue'
import Table from '@/components/common/Table.vue'

import { errorMessage } from '@/utils/error'
import siteConfigKeys from '@/utils/siteConfigKeys.json'

type Config = Record<string, unknown>
const { t } = useI18n()

const props = defineProps<{
  config: Config
  fileName: string
  title?: string
  hiddenKeys?: string[]
  save: (patch: Config) => Promise<unknown>
  reload: () => Promise<unknown>
}>()

const columns = computed(() => [
  { label: t('config.name'), key: 'label', class: 'w-3/5', cellClass: 'max-w-0 truncate' },
  { label: t('config.value'), key: 'value', class: 'w-2/5', cellClass: 'max-w-0 truncate' },
  { label: '', key: 'actions', class: 'w-12' },
])

const TITLES = new Map(siteConfigKeys.map((item) => [item.key, item.title]))
const display = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value))

const rows = computed(() =>
  Object.entries(props.config).map(([key, value]) => ({
    name: key,
    key,
    label: TITLES.has(key) ? `${t(`configTitles.${key}`, TITLES.get(key) ?? key)} (${key})` : key,
    value: display(value),
  })),
)

const menuOptions = (row: { key: string }): DropdownItem[] => [
  { label: t('config.edit'), icon: 'lucide-pencil', onClick: () => openDialog(row.key) },
  {
    label: t('app.remove'),
    icon: 'lucide-trash-2',
    theme: 'red',
    onClick: () => {
      deleteKey.value = row.key
      deleteError.value = ''
      showDelete.value = true
    },
  },
]

const showDialog = ref(false)
const editKey = ref<string | null>(null)
const refreshing = ref(false)

const openDialog = (key: string | null = null) => {
  editKey.value = key
  showDialog.value = true
}

const showDelete = ref(false)
const deleteKey = ref('')
const deleting = ref(false)
const deleteError = ref('')

const confirmDelete = async () => {
  deleting.value = true
  deleteError.value = ''
  try {
    await props.save({ [deleteKey.value]: null })
    await props.reload()
    showDelete.value = false
  } catch (e) {
    deleteError.value = errorMessage(e, t('config.removeFailed'))
  } finally {
    deleting.value = false
  }
}

const refresh = async () => {
  refreshing.value = true
  try {
    await props.reload()
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex sm:flex-row flex-col sm:justify-between sm:items-center gap-3">
      <h4 v-if="title" class="text-base-medium text-ink-gray-8">{{ title }}</h4>

      <div class="flex items-center gap-2 ml-auto shrink-0">
        <Button
          variant="ghost"
          :loading="refreshing"
          icon="lucide-refresh-cw"
          :label="t('benches.refresh')"
          :tooltip="t('benches.refresh')"
          @click="refresh"
        />

        <Button @click="openDialog()">
          <template #prefix><span class="size-4 lucide-plus" /></template>
          {{ t('config.add') }}
        </Button>
      </div>
    </div>

    <div
      v-if="!rows.length"
      class="py-12 border border-dashed rounded-7 border-outline-gray-2 text-ink-gray-5 text-sm text-center"
    >
      {{ t('config.none') }}
    </div>

    <Table v-else :columns="columns" :rows="rows" height="h-auto">
      <template #label="{ row }">
        <span :title="row.label">{{ row.label }}</span>
      </template>

      <template #value="{ row }">
        <span :title="row.value">{{ row.value }}</span>
      </template>

      <template #actions="{ row }">
        <Dropdown :options="menuOptions(row)">
          <template #default="{ open }">
            <Button
              variant="ghost"
              :active="open"
              icon="lucide-ellipsis"
              :label="t('config.actions')"
              :tooltip="t('nav.actions')"
            />
          </template>
        </Dropdown>
      </template>
    </Table>
  </div>

  <ConfigEntryDialog
    v-model="showDialog"
    :config="config"
    :edit-key="editKey"
    :hidden-keys="hiddenKeys ?? []"
    :save="save"
    :reload="reload"
  />

  <Dialog v-model="showDelete" :title="t('config.remove')" size="sm">
    <i18n-t keypath="config.removeQuestion" tag="p" class="text-ink-gray-7 text-p-base">
      <template #key><code class="text-ink-gray-9">{{ deleteKey }}</code></template>
      <template #file><code class="text-ink-gray-9">{{ fileName }}</code></template>
    </i18n-t>

    <ErrorMessage v-if="deleteError" :message="deleteError" class="mt-3" />

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="showDelete = false">{{ t('sites.cancel') }}</Button>

        <Button variant="solid" theme="red" :loading="deleting" @click="confirmDelete">
          {{ t('app.remove') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
