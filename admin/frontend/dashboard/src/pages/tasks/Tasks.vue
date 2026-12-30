<script setup lang="ts">
import { Badge, Button, ErrorMessage, Select, TabButtons, Tooltip } from 'frappe-ui'
import type { SelectOptionValue } from 'frappe-ui'
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import EmptyState from '@/components/common/EmptyState.vue'
import ListSkeleton from '@/components/common/ListSkeleton.vue'
import StickyToolbar from '@/components/common/StickyToolbar.vue'
import Table from '@/components/common/Table.vue'

import { useIsMobile } from '@/composables/common/useIsMobile'
import { useTasks } from '@/composables/tasks/useTasks'

import {
  commandLabel,
  fmtDateTime,
  siteLabel,
  SERVER_SCOPE,
  statusConfig,
  TASK_TYPES,
  taskDuration,
  taskLastRun,
  taskType,
} from '@/utils/taskFormat'
import { taskDetailRoute } from '@/utils/taskRoute'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const isMobile = useIsMobile()
const { tasks, loading, error, load } = useTasks()

const STATUS_VALUES = ['all', 'queued', 'running', 'failed', 'success']
const filterOptions = computed(() =>
  STATUS_VALUES.map((value) => ({ label: t(value === 'success' ? 'tasks.succeeded' : `tasks.${value}`), value })),
)

// All three filters live in the URL so filtered views are shareable.
const statusFilter = computed(() => {
  const value = typeof route.query.status === 'string' ? route.query.status : 'all'
  return STATUS_VALUES.includes(value) ? value : 'all'
})
const siteFilter = computed(() => (typeof route.query.site === 'string' ? route.query.site : ''))
const typeFilter = computed(() => (typeof route.query.type === 'string' ? route.query.type : ''))

const visibleTasks = computed(() =>
  tasks.value.filter(
    (task) =>
      (!siteFilter.value || siteLabel(task) === siteFilter.value) &&
      (!typeFilter.value || taskType(task) === typeFilter.value),
  ),
)

const columns = computed(() => [
  { label: t('tasks.task'), key: 'title', class: 'w-1/3' },
  { label: t('tasks.site'), key: 'site' },
  { label: t('tasks.status'), key: 'badge' },
  { label: t('tasks.duration'), key: 'duration' },
  { label: t('tasks.lastRun'), key: 'timing' },
])
const siteDisplay = (site: string) => site === SERVER_SCOPE ? t('tasks.server') : site

const rows = computed(() =>
  visibleTasks.value.map((task) => ({
    id: task.task_id,
    title: commandLabel(task.command, t),
    site: siteDisplay(siteLabel(task)),
    badge: statusConfig(task, t),
    duration: taskDuration(task, t),
    timing: taskLastRun(task, locale.value),
    timingAt: fmtDateTime(task.started_at || task.queued_at, locale.value),
  })),
)

const getRowRoute = (row: { id: string }) => taskDetailRoute(row.id)

// "Other" is a fallback for unknown commands; listed only once one exists.
const typeOptions = computed(() => {
  const present = new Set(tasks.value.map(taskType))
  return [
    { label: t('tasks.allTypes'), value: '', icon: 'lucide-shapes' },
    ...TASK_TYPES.filter(
      ({ value }) => value !== 'other' || present.has('other') || typeFilter.value === 'other',
    ).map((option) => ({ ...option, label: t(`tasks.${option.value}`) })),
  ]
})

// Built from the loaded tasks; a site arriving via the URL is kept even
// when nothing matches, so the trigger still names what is filtering.
const siteOptions = computed(() => {
  const sites = new Set(tasks.value.map(siteLabel))
  if (siteFilter.value) sites.add(siteFilter.value)
  return [
    { label: t('tasks.allSites'), value: '' },
    ...[...sites].sort().map((site) => ({ label: siteDisplay(site), value: site })),
  ]
})

// Patch, not replace: changing one filter must not clear the other.
const setFilterQuery = (patch: Record<string, string>) => {
  const query = { ...route.query, ...patch }
  for (const key of Object.keys(query)) if (!query[key]) delete query[key]
  router.replace({ name: 'Tasks', query })
}

const onSiteChange = (site: SelectOptionValue | null | undefined) =>
  setFilterQuery({ site: String(site ?? '') })
const onTypeChange = (type: SelectOptionValue | null | undefined) =>
  setFilterQuery({ type: String(type ?? '') })

// An empty list means something different when a filter is on - saying "no tasks
// yet" there would be a lie.
const isFiltered = computed(
  () => statusFilter.value !== 'all' || Boolean(siteFilter.value) || Boolean(typeFilter.value),
)

const onFilterChange = (value: string | number) => {
  setFilterQuery({ status: value === 'all' ? '' : String(value) })
  load(String(value))
}

onMounted(() => load(statusFilter.value))
</script>

<template>
  <div class="px-3 md:px-4">
    <StickyToolbar class="flex flex-wrap gap-2">
      <TabButtons
        class="w-full sm:w-auto"
        :size="isMobile ? 'md' : 'sm'"
        :options="filterOptions"
        :modelValue="statusFilter"
        @update:modelValue="onFilterChange"
      />

      <Select
        :model-value="typeFilter"
        :options="typeOptions"
        :size="isMobile ? 'md' : 'sm'"
        side="bottom"
        align="start"
        @update:model-value="onTypeChange"
      />

      <Select
        :model-value="siteFilter"
        :options="siteOptions"
        :size="isMobile ? 'md' : 'sm'"
        side="bottom"
        align="start"
        class="flex-1 sm:flex-none min-w-0"
        @update:model-value="onSiteChange"
      />

      <Button
        class="ml-auto"
        :size="isMobile ? 'md' : 'sm'"
        icon="lucide-refresh-cw"
        :label="t('tasks.refresh')"
        :tooltip="t('tasks.refresh')"
        :loading="loading"
        @click="load(statusFilter)"
      />
    </StickyToolbar>

    <ListSkeleton v-if="loading && !tasks.length" />

    <template v-else-if="error">
      <ErrorMessage :message="error" />
    </template>

    <Table v-else-if="rows.length" :columns="columns" :rows="rows">
      <template #title="{ row }">
        <router-link :to="getRowRoute(row)" class="after:absolute after:inset-0">{{ row.title }}</router-link>
      </template>

      <template #timing="{ row }">
        <Tooltip :text="row.timingAt"><span>{{ row.timing }}</span></Tooltip>
      </template>

      <template #badge="{ row }">
        <Badge v-if="row.badge" :label="row.badge.label" :theme="row.badge.theme" />
      </template>
    </Table>

    <EmptyState
      v-else
      icon="lucide-list-checks"
      :title="t(isFiltered ? 'tasks.noMatching' : 'tasks.noTasks')"
      :description="t(isFiltered ? 'tasks.noMatchingDesc' : 'tasks.noTasksDesc')"
    />
  </div>
</template>
