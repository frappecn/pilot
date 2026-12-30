<script setup lang="ts">
import { Badge, DateTimePicker, Dialog, ErrorMessage } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import EmptyState from '@/components/common/EmptyState.vue'
import SqlCodeBlock from '@/components/common/SqlCodeBlock.vue'
import Table from '@/components/common/Table.vue'
import DatabasePanel from '@/components/database/DatabasePanel.vue'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { databaseApi } from '@/api/database'
import type { Deadlock, DeadlockReport, DeadlockTransaction } from '@/types/database'
import { errorMessage } from '@/utils/error'
import { formatSql } from '@/utils/sql'

interface Props {
  active?: boolean
  site?: string
  badge?: string
  showSite?: boolean
  siteByDatabase?: Record<string, string>
}

const props = withDefaults(defineProps<Props>(), {
  active: false,
  site: '',
  badge: '',
  showSite: false,
  siteByDatabase: () => ({}),
})

const { t, locale } = useI18n()
const report = ref<DeadlockReport | null>(null)
const loading = ref(false)
const error = ref('')
const opened = ref<Deadlock | null>(null)
const since = ref('')
const until = ref('')

// DateTimePicker gives browser-local 'YYYY-MM-DD HH:mm:ss'; the API takes UTC ISO and the log is server time.
const toIsoTime = (value: string) =>
  value ? new Date(value.replace(' ', 'T')).toISOString() : undefined
const localTime = (iso: string) => (iso ? new Date(iso).toLocaleString(locale.value) : '—')

const columns = computed(() => [
  { key: 'time', label: t('analyzer.time'), class: 'w-[16%]' },
  ...(props.showSite ? [{ key: 'site', label: t('dbReports.site'), class: 'w-[18%]' }] : []),
  { key: 'table', label: t('analyzer.table'), class: 'w-[16%]' },
  { key: 'victim', label: t('dbReports.rolledBack'), class: 'w-[25%]' },
  { key: 'winner', label: t('dbReports.wentThrough') },
])

const victimOf = (deadlock: Deadlock) => deadlock.transactions.find((item) => item.victim)
const winnerOf = (deadlock: Deadlock) => deadlock.transactions.find((item) => !item.victim)

const rows = computed(() =>
  (report.value?.deadlocks ?? []).map((deadlock, index) => {
    const first = deadlock.transactions[0]
    return {
      id: index,
      deadlock,
      time: localTime(deadlock.time),
      site: props.siteByDatabase[first?.database] || first?.database || '—',
      table:
        [...new Set(deadlock.transactions.map((item) => item.table).filter(Boolean))].join(', ') ||
        '—',
      victim: victimOf(deadlock)?.query || '—',
      winner: winnerOf(deadlock)?.query || '—',
    }
  }),
)

const emptyState = computed(() => {
  if (report.value && !report.value.log_path)
    return {
      title: t('dbReports.noErrorLog'),
      description: t('dbReports.noErrorLogDesc'),
    }
  if (report.value && !report.value.print_all_deadlocks)
    return {
      title: t('dbReports.deadlockOff'),
      description: t('dbReports.deadlockOffDesc'),
    }
  if (since.value || until.value)
    return { title: t('dbReports.noDeadlocks'), description: t('dbReports.noneRange') }
  return { title: t('dbReports.noDeadlocks'), description: t('dbReports.noneRecent') }
})

const transactionLabel = (item: DeadlockTransaction) =>
  [t('dbReports.transaction', { id: item.transaction_id }), item.thread_id ? t('dbReports.thread', { id: item.thread_id }) : '']
    .filter(Boolean)
    .join(', ')

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const result = await databaseApi.deadlocks(props.site, {
      since: toIsoTime(since.value),
      until: toIsoTime(until.value),
    })
    if (hasApiError(result)) throw new Error(apiErrorMessage(result, t('dbReports.deadlockLoad')))
    report.value = result
  } catch (caught) {
    error.value = errorMessage(caught, t('dbReports.deadlockLoad'))
  } finally {
    loading.value = false
  }
}

watch(
  () => props.site,
  () => report.value && load(),
)
</script>

<template>
  <DatabasePanel :active="active" :badge="badge" :loading="loading" @open="load" @refresh="load">
    <template #actions>
      <DateTimePicker
        v-model="since"
        class="w-44"
        :placeholder="t('activity.from')"
        clearable
        @update:modelValue="load"
      >
        <template #prefix><span class="size-4 text-ink-gray-5 lucide-calendar" /></template>
      </DateTimePicker>

      <DateTimePicker
        v-model="until"
        class="w-44"
        :placeholder="t('activity.to')"
        clearable
        @update:modelValue="load"
      >
        <template #prefix><span class="size-4 text-ink-gray-5 lucide-calendar" /></template>
      </DateTimePicker>
    </template>

    <ErrorMessage v-if="error" :message="error" />

    <Table v-else-if="rows.length" :columns="columns" :rows="rows" height="flex-1">
      <template #victim="{ row }">
        <button type="button" class="max-w-full text-left truncate" @click="opened = row.deadlock">
          {{ row.victim }}
        </button>
      </template>

      <template #winner="{ row }">
        <button type="button" class="max-w-full text-left truncate" @click="opened = row.deadlock">
          {{ row.winner }}
        </button>
      </template>
    </Table>

    <EmptyState
      v-else
      icon="lucide-swords"
      :title="emptyState.title"
      :description="emptyState.description"
      :bordered="false"
      class="flex-1 justify-center pb-16"
    />
  </DatabasePanel>

  <Dialog
    :model-value="Boolean(opened)"
    :title="t('dbReports.deadlockAt', { time: localTime(opened?.time ?? '') })"
    size="2xl"
    @update:model-value="opened = null"
  >
    <div class="flex flex-col gap-4">
      <div
        v-for="item in opened?.transactions ?? []"
        :key="item.number"
        class="flex flex-col gap-2"
      >
        <div class="flex items-center gap-2 text-ink-gray-8 text-base">
          <span class="font-medium">{{ transactionLabel(item) }}</span>
          <Badge v-if="item.victim" :label="t('dbReports.rolledBack')" theme="red" size="sm" />
        </div>

        <p class="text-ink-gray-5 text-sm">
          {{ t('dbReports.waited', { mode: item.lock_mode || t('dbReports.lock'), table: item.table || '—' }) }}
          <template v-if="item.index">({{ item.index }})</template>
        </p>

        <SqlCodeBlock :code="formatSql(item.query || '—')" />
      </div>
    </div>
  </Dialog>
</template>
