<script setup lang="ts">
import { Alert, Badge, Button, Dropdown, type DropdownItem, ErrorMessage, Select } from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import ActionDialog from '@/components/common/ActionDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ListSkeleton from '@/components/common/ListSkeleton.vue'
import Table from '@/components/common/Table.vue'
import BackupConfigDialog from '@/components/sites/BackupConfigDialog.vue'
import RestoreBackupDialog from '@/components/sites/RestoreBackupDialog.vue'

import { apiErrorMessage } from '@/api/client'
import { sitesApi } from '@/api/sites'
import { tasksApi } from '@/api/tasks'
import { useObjectStorage } from '@/composables/settings/useObjectStorage'
import { useSite } from '@/composables/sites/useSite'
import type { Backup, BackupFile, BackupSchedule } from '@/types/siteBackups'
import { cronToLabel } from '@/utils/backup'
import { errorMessage } from '@/utils/error'
import { fmtDateTime } from '@/utils/taskFormat'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface Props {
  siteName: string
}

const props = defineProps<Props>()
const router = useRouter()
const { t, locale } = useI18n()

const {
  backups,
  backupsLoading,
  backupsHasMore,
  backupsLimit,
  loadBackups,
  loadMoreBackups,
  setBackupsPageLength,
} = useSite(props.siteName)

const {
  loading: storageLoading,
  connected: storageConnected,
  load: loadStorage,
} = useObjectStorage()

const storageAction = computed(() => ({
  label: t('backup.connectStorage'),
  variant: 'ghost' as const,
  onClick: () => {
    router.push({ name: 'Settings', params: { section: 's3-bucket' } })
  },
}))

const pageLengths = computed(() => [20, 50, 100].map((n) => ({ label: t('backup.perPage', { count: n }), value: n })))

const backingUp = ref(false)
const error = ref('')

const configRef = ref<InstanceType<typeof BackupConfigDialog> | null>(null)
const config = ref<BackupSchedule | null>(null)
const isDefault = computed(() => !!config.value?.retention?.calendar_rotation)
const enabled = computed(() => !!config.value?.schedule || isDefault.value)

const scheduleSummary = computed(() => {
  if (isDefault.value) return t('backup.dailyDefault')
  return enabled.value
    ? t('backup.scheduleSummary', { schedule: cronToLabel(config.value?.schedule, locale.value, t) })
    : t('backup.manualKept')
})

const loadConfig = async () => {
  try {
    config.value = await sitesApi.backups.schedule.get(props.siteName)
  } catch {
    config.value = null
  }
}

const backupNow = async () => {
  backingUp.value = true
  error.value = ''
  try {
    const result = await sitesApi.backups.create(props.siteName)
    if (result.task_id) openTaskDetailPage(router, result.task_id)
    else error.value = apiErrorMessage(result, t('backup.failed'))
  } catch (e) {
    error.value = errorMessage(e, t('backup.failed'))
  } finally {
    backingUp.value = false
  }
}

const columns = computed(() => [
  { label: t('backup.date'), key: 'timestamp', class: 'w-1/3' },
  { label: t('nav.database'), key: 'database', class: 'tabular-nums' },
  { label: t('backup.public'), key: 'public', class: 'tabular-nums' },
  { label: t('backup.private'), key: 'private', class: 'tabular-nums' },
  { label: t('overview.offsite'), key: 'offsite', class: 'text-center' },
  { label: '', key: 'actions', class: 'w-12' },
])

const fileOf = (set: Backup, kind: string): BackupFile | null =>
  set.files?.find((file) => file.kind === kind) ?? null

const fmtSize = (b: number | undefined) =>
  !b ? '-' : b < 1024 ** 2 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`

const rows = computed(() =>
  backups.value.map((set) => ({
    name: set.created_at,
    timestamp: fmtDateTime(set.created_at, locale.value),
    database: fmtSize(fileOf(set, 'database')?.size_bytes),
    public: fmtSize(fileOf(set, 'public-file')?.size_bytes),
    private: fmtSize(fileOf(set, 'private-file')?.size_bytes),
    set,
  })),
)

// The offsite metadata's file_type keys don't match the UI's kind names;
// this is the same mapping BackupReader uses to merge remote-only files in.
const OFFSITE_KIND_KEYS: Record<string, string> = {
  database: 'database',
  'public-file': 'files',
  'private-file': 'private_files',
  site_config: 'site_config',
}

const menuOptions = (set: Backup): DropdownItem[] => {
  const kinds = [
    ['database', t('backup.downloadDb')],
    ['public-file', t('backup.downloadPublic')],
    ['private-file', t('backup.downloadPrivate')],
    ['site_config', t('backup.downloadConfig')],
  ]
  return [
    ...kinds
      .filter(([k]) => fileOf(set, k))
      .map(([k, label]) => ({
        label,
        icon: 'lucide-download',
        onClick: () => downloadFile(set, k),
      })),
    {
      label: t('backup.restoreEllipsis'),
      icon: 'lucide-archive-restore',
      onClick: () => {
        restoreTarget.value = set
        showRestore.value = true
      },
    },
    {
      label: t('backup.delete'),
      icon: 'lucide-trash-2',
      theme: 'red',
      onClick: () => {
        deleteTarget.value = set
        showDelete.value = true
      },
    },
  ]
}

const downloadFile = async (set: Backup, kind: string) => {
  const file = fileOf(set, kind)
  if (file?.path) {
    window.location.href = sitesApi.backups.download(props.siteName, set.timestamp, file.filename)
    return
  }
  // Offsite-only file: fetch a direct, time-limited S3 link and open it -
  // this server never proxies or re-downloads the transfer.
  error.value = ''
  try {
    const links = await sitesApi.backups.downloadLinks(props.siteName, set.timestamp)
    if (links.error) {
      error.value = apiErrorMessage(links, t('backup.loadOffsiteFailed'))
      return
    }
    const url = links[OFFSITE_KIND_KEYS[kind]]
    if (!url) {
      error.value = t('backup.fileNotFound')
      return
    }
    window.open(url, '_blank')
  } catch (e) {
    error.value = errorMessage(e, t('backup.linkFailed'))
  }
}

const showDelete = ref(false)
const deleteTarget = ref<Backup | null>(null)

const showRestore = ref(false)
const restoreTarget = ref<Backup | null>(null)
const deleting = ref(false)
const deleteError = ref('')

const deleteSubject = computed(() => {
  const set = deleteTarget.value

  return {
    label: set ? fmtDateTime(set.created_at, locale.value) : '',
    description: set ? t('backup.dbSize', { size: fmtSize(fileOf(set, 'database')?.size_bytes) }) : '',
    icon: 'lucide-archive',
  }
})

const confirmDelete = async () => {
  if (!deleteTarget.value) return

  deleting.value = true
  deleteError.value = ''
  try {
    const filenames = deleteTarget.value.files.map((file) => file.filename)
    const data = await tasksApi.run('delete-backup', { site: props.siteName, filenames })
    if (data.task_id) {
      showDelete.value = false
      openTaskDetailPage(router, data.task_id)
    } else deleteError.value = apiErrorMessage(data, t('backup.deleteFailed'))
  } catch (e) {
    deleteError.value = errorMessage(e, t('backup.deleteFailed'))
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  loadBackups()
  loadConfig()
  loadStorage()
})
</script>

<template>
  <Alert
    v-if="!storageLoading && !storageConnected"
    class="mb-4 border border-outline-gray-2"
    theme="blue"
    :title="t('backup.stayLocal')"
    :dismissible="false"
    :primary-action="storageAction"
  />

  <div class="flex sm:flex-row flex-col sm:justify-between sm:items-center gap-3 mb-3">
    <div>
      <p class="text-base-medium text-ink-gray-8">{{ t('backup.automated') }}</p>
      <p class="mt-1.5 text-ink-gray-5 text-sm">{{ scheduleSummary }}</p>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <Button @click="configRef?.open()">
        {{ t(enabled ? 'backup.configure' : 'backup.enable') }}
      </Button>

      <Button :loading="backingUp" @click="backupNow">
        <template #prefix><span class="size-4 lucide-archive" /></template>
        {{ t('sites.backup') }}
      </Button>
    </div>
  </div>

  <BackupConfigDialog ref="configRef" :site-name="siteName" @saved="loadConfig" />

  <ErrorMessage v-if="error" :message="error" class="mb-4" />

  <ListSkeleton v-if="backupsLoading && !backups.length" :rows="5" />

  <EmptyState
    v-else-if="!backups.length"
    icon="lucide-archive"
    :title="t('backup.none')"
    :description="
      enabled
        ? t('backup.autoRun')
        : t('backup.enableProtect')
    "
  >
    <Button :loading="backingUp" @click="backupNow">
      <template #prefix><span class="size-4 lucide-archive" /></template>
      {{ t('sites.backup') }}
    </Button>
  </EmptyState>

  <template v-else>
    <Table :columns="columns" :rows="rows" height="max-h-[32rem]">
      <template #offsite="{ row }">
        <Badge v-if="row.set.is_offsite" theme="green" size="sm" :label="t('overview.uploaded')" />
        <Badge v-else theme="gray" size="sm" :label="t('overview.localOnly')" />
      </template>

      <template #actions="{ row }">
        <Dropdown :options="menuOptions(row.set)">
          <template #default="{ open }">
            <Button
              variant="ghost"
              :active="open"
              icon="lucide-ellipsis"
              :label="t('backup.actions')"
              :tooltip="t('nav.actions')"
            />
          </template>
        </Dropdown>
      </template>
    </Table>

    <div v-if="backupsHasMore || backups.length > 20" class="flex items-center gap-3 mt-2 px-1">
      <Select
        side="bottom"
        size="sm"
        :model-value="backupsLimit"
        :disabled="backupsLoading"
        :options="pageLengths"
        @update:model-value="(value) => setBackupsPageLength(Number(value))"
      />

      <span class="text-ink-gray-5 text-sm">{{ t('backup.count', { count: backups.length }) }}</span>

      <Button v-if="backupsHasMore" class="ml-auto" :loading="backupsLoading" @click="loadMoreBackups">{{ t('backup.loadMore') }}</Button>
    </div>
  </template>

  <ActionDialog
    v-model:open="showDelete"
    :title="t('backup.delete')"
    :subject="deleteSubject"
    :error="deleteError"
    :confirm-label="t('backup.delete')"
    confirm-theme="red"
    :loading="deleting"
    @confirm="confirmDelete"
  >
    <p class="text-p-base text-ink-gray-6">{{ t('backup.irreversible') }}</p>
  </ActionDialog>

  <RestoreBackupDialog v-model:open="showRestore" :site-name="siteName" :backup="restoreTarget" />
</template>
