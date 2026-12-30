<script setup lang="ts">
import { Button, Dialog, Dropdown, type DropdownItem, Spinner, Tooltip, toast } from 'frappe-ui'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { auditApi } from '@/api/audit'
import { sessionApi } from '@/api/session'
import ActionDialog from '@/components/common/ActionDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import Table from '@/components/common/Table.vue'
import SettingsIllustration from '@/components/settings/SettingsIllustration.vue'
import type { AuditEntry } from '@/types/audit'
import type { ActiveSession } from '@/types/auth'
import { errorMessage } from '@/utils/error'
import { commandLabel, fmtDateTime } from '@/utils/taskFormat'
import { relativeTime } from '@/utils/time'

interface SessionRow {
  jti: string
  ip: string
  isCurrent: boolean
  lastSeen: number
  activity: string
  activityTooltip: string
  exp: string
}

interface ActivityRow {
  key: number
  event: string
  eventTooltip: string
  ip: string
  time: string
  timeExact: string
  raw: AuditEntry
}

const nestedView = defineModel<{ title: string } | null>('nestedView')
// The session whose activity is showing - a route param (owned by SettingsDialog),
// so a specific session's activity view is a real, deep-linkable URL.
const jti = defineModel<string | null>('jti')

const { t, te, locale } = useI18n()
const loading = ref(true)
const loadError = ref('')
const activeTokens = ref<ActiveSession[]>([])
const currentJti = ref('')
const showRevoke = ref(false)
const revoking = ref<SessionRow | null>(null)
const revokeBusy = ref(false)

const revokeDescription = (row: SessionRow | null) => {
  if (row?.isCurrent) return row.activity

  if (!row?.lastSeen) return ''

  return t('activity.lastSeen', { time: row.activity })
}

const revokeSubject = computed(() => ({
  label: revoking.value?.ip,
  description: revokeDescription(revoking.value),
  icon: 'lucide-monitor-smartphone',
  mono: true,
}))

const activityLoading = ref(false)
const activity = ref<AuditEntry[]>([])

// Titled by jti, not IP - the same IP can hold multiple sessions, so IP alone
// wouldn't identify which one this view is showing.
watch(
  [jti, locale],
  ([currentTarget]) => {
    nestedView.value = currentTarget ? { title: t('activity.sessionTitle', { id: currentTarget }) } : null
  },
  { immediate: true },
)

watch(
  jti,
  async (target) => {
    if (!target) {
      activity.value = []
      return
    }
    activityLoading.value = true
    try {
      const result = await auditApi.list({ jti: target, limit: 50 })
      activity.value = result.data || []
    } catch (e) {
      toast.error(errorMessage(e, t('activity.loadFailed')))
    } finally {
      activityLoading.value = false
    }
  },
  { immediate: true },
)

const columns = computed(() => [
  { label: t('activity.ip'), key: 'ip' },
  { label: t('activity.lastActivity'), key: 'activity' },
  { label: t('activity.expires'), key: 'exp' },
  { label: '', key: 'actions', class: 'w-12' },
])

const activityColumns = computed(() => [
  { label: t('activity.event'), key: 'event', class: 'w-2/5' },
  { label: t('activity.ip'), key: 'ip' },
  { label: t('activity.time'), key: 'time' },
  { label: '', key: 'actions', class: 'w-12' },
])

// All display formatting happens here, not in the template - rows already hold the
// exact strings/tooltips each column renders.
const currentSessionLabel = computed(() => t('activity.current'))
const rows = computed<SessionRow[]>(() =>
  activeTokens.value
    .map((t) => {
      const isCurrent = t.jti === currentJti.value
      const lastSeenAgo = t.last_seen && relativeTime(t.last_seen * 1000, locale.value)
      return {
        jti: t.jti,
        ip: t.ip || '-',
        isCurrent,
        lastSeen: t.last_seen || 0,
        activity: isCurrent ? currentSessionLabel.value : lastSeenAgo || '-',
        activityTooltip: isCurrent ? '' : formatDate(t.last_seen),
        exp: formatDate(t.exp),
      }
    })
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.lastSeen - a.lastSeen),
)

const activityRows = computed<ActivityRow[]>(() =>
  activity.value.map((entry, i) => ({
    key: i,
    event: auditEntryHead(entry),
    eventTooltip: auditEntryDetail(entry),
    ip: entry.ip || '-',
    time: relativeTime(entry.logged_at, locale.value),
    timeExact: fmtDateTime(entry.logged_at, locale.value),
    raw: entry,
  })),
)

const showDetail = ref(false)
const viewingDetail = ref<AuditEntry | null>(null)

const openDetail = (row: ActivityRow) => {
  viewingDetail.value = row.raw
  showDetail.value = true
}

// Flattens args into the top level and drops empties, so the dialog is a plain,
// complete key/value dump of the raw audit record - no per-type formatting to maintain.
const detailEntries = computed(() => {
  if (!viewingDetail.value) return []
  const { args, ...rest } = viewingDetail.value
  return Object.entries({ ...rest, ...args })
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => ({
      key,
      value: typeof value === 'object' ? JSON.stringify(value) : String(value),
    }))
})

const auditTypeLabel = (type: string) => {
  if (!type) return ''
  return te(`activity.${type}`) ? t(`activity.${type}`) : type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

// A "task" entry's real name is its command (e.g. backup-site); everything else is
// already a distinct audit type (session, backup, ssh_key, git...). Whatever
// identifying detail the entry carries (queued tasks nest theirs under `args`, other
// audit types put them at the top level) is appended so the row is self-contained.
const DETAIL_KEYS = [
  'site',
  'app',
  'name',
  'repo',
  'branch',
  'marketplace_app',
  'timestamp',
  'file',
  'fingerprint',
  'status',
]

// Short enough to fit the column without forcing the row wider than its container -
// full context (below) only shows up in the hover tooltip.
const auditEntryHead = (entry: AuditEntry) => {
  const label =
    entry.type === 'task' ? commandLabel(entry.command ?? '', t) : auditTypeLabel(entry.type)
  return entry.event ? `${label} ${entry.event}` : label
}

const auditEntryDetail = (entry: AuditEntry) => {
  const source: Record<string, unknown> = { ...entry, ...entry.args }
  const detail = [...new Set(DETAIL_KEYS.map((key) => source[key]).filter(Boolean))].join(' · ')
  const head = auditEntryHead(entry)
  return detail ? `${head} — ${detail}` : head
}

const formatDate = (seconds: number | null) => (seconds ? fmtDateTime(seconds * 1000, locale.value) : '-')

const menuOptions = (row: SessionRow): DropdownItem[] => {
  return [
    { label: t('activity.viewActivity'), icon: 'lucide-history', onClick: () => (jti.value = row.jti) },
    {
      label: t('activity.revoke'),
      icon: 'lucide-log-out',
      theme: 'red',
      onClick: () => promptRevoke(row),
    },
  ]
}

const promptRevoke = (row: SessionRow) => {
  revoking.value = row
  showRevoke.value = true
}

const confirmRevoke = async () => {
  const target = revoking.value
  if (!target) return

  revokeBusy.value = true
  try {
    const response = await sessionApi.revoke(target.jti)
    if (response.ok) {
      toast.success(t('activity.revoked'))
      showRevoke.value = false
      await load()
    } else {
      toast.error(t('activity.revokeFailed'))
    }
  } catch (e) {
    toast.error(errorMessage(e, t('activity.revokeFailed')))
  } finally {
    revokeBusy.value = false
  }
}

const load = async () => {
  try {
    const data = await sessionApi.list()
    activeTokens.value = data.active_tokens || []
    currentJti.value = data.current_jti || ''
  } catch (e) {
    loadError.value = errorMessage(e, t('activity.authFailed'))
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

  <div v-else-if="jti">
    <div v-if="activityLoading" class="flex justify-center items-center h-40">
      <Spinner size="lg" class="text-ink-gray-4" />
    </div>

    <EmptyState
      compact
      v-else-if="!activity.length"
      :title="t('activity.nothing')"
      :description="t('activity.sessionEmpty')"
    >
      <template #illustration>
        <SettingsIllustration kind="activity" />
      </template>
    </EmptyState>
    <Table v-else :columns="activityColumns" :rows="activityRows" height="max-h-96">
      <template #event="{ row }">
        <Tooltip :text="row.eventTooltip">
          <span class="block truncate">{{ row.event }}</span>
        </Tooltip>
      </template>

      <template #time="{ row }">
        <Tooltip :text="row.timeExact">
          <span class="block truncate">{{ row.time }}</span>
        </Tooltip>
      </template>

      <template #actions="{ row }">
        <Button
          variant="ghost"
          icon="lucide-info"
          :label="t('activity.details')"
          :tooltip="t('activity.detailsShort')"
          @click="openDetail(row)"
        />
      </template>
    </Table>
  </div>

  <div v-else class="space-y-6">
    <div
      v-if="loadError"
      class="py-12 border border-dashed rounded-7 border-outline-red-2 text-ink-red-2 text-p-sm text-center"
    >
      {{ loadError }}
    </div>

    <template v-else>
      <EmptyState
        compact
        v-if="!activeTokens.length"
        :title="t('activity.noSessions')"
        :description="t('activity.sessionsEmpty')"
      >
        <template #illustration>
          <SettingsIllustration kind="sessions" />
        </template>
      </EmptyState>

      <Table v-else :columns="columns" :rows="rows" height="max-h-96">
        <template #activity="{ row }">
          <Tooltip :text="row.activityTooltip">
            <span class="block truncate">{{ row.activity }}</span>
          </Tooltip>
        </template>

        <template #actions="{ row }">
          <Dropdown :options="menuOptions(row)">
            <template #default="{ open }">
              <Button
                variant="ghost"
                :active="open"
                icon="lucide-ellipsis"
                :label="t('activity.sessionActions')"
                :tooltip="t('activity.actions')"
              />
            </template>
          </Dropdown>
        </template>
      </Table>
    </template>
  </div>

  <ActionDialog
    v-model:open="showRevoke"
    :title="t('activity.revoke')"
    :subject="revokeSubject"
    :confirm-label="t('activity.revoke')"
    confirm-theme="red"
    :loading="revokeBusy"
    @confirm="confirmRevoke"
  >
    <p class="text-p-base text-ink-gray-6">{{ t('activity.revokeWarning') }}</p>
  </ActionDialog>

  <Dialog v-model="showDetail" :title="t('activity.details')" size="md">
    <div class="space-y-2 max-h-96 overflow-y-auto">
      <div v-for="d in detailEntries" :key="d.key" class="flex gap-3 text-p-base">
        <span class="w-28 shrink-0 text-ink-gray-5 capitalize">{{ d.key.replace(/_/g, ' ') }}</span>
        <span class="text-ink-gray-8 break-all">{{ d.value }}</span>
      </div>
    </div>
  </Dialog>
</template>
