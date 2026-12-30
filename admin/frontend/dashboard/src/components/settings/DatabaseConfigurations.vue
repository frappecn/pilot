<script setup lang="ts">
import {
  Alert,
  Button,
  ErrorMessage,
  Spinner,
  Switch,
  TabButtons,
  TextInput,
  Tooltip,
} from 'frappe-ui'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { databaseApi } from '@/api/database'
import ActionDialog from '@/components/common/ActionDialog.vue'
import Scrollbar from '@/components/common/Scrollbar.vue'
import type { DatabaseConfigurationSnapshot, DatabaseVariable } from '@/types/database'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

const router = useRouter()
const { t, locale } = useI18n()

const loading = ref(false)
const snapshot = ref<DatabaseConfigurationSnapshot | null>(null)
const error = ref('')
const search = ref('')
const selectedSection = ref('')
const editing = ref<DatabaseVariable | null>(null)
const draftValue = ref<DatabaseVariable['value']>(null)
const saving = ref(false)
const saveError = ref('')
const isSnapshotIsolation = computed(() => editing.value?.name === 'innodb_snapshot_isolation')

// TextInput takes strings and numbers only, while the draft also holds booleans.
const draftNumber = computed<string | number>({
  get: () =>
    typeof draftValue.value === 'boolean' || draftValue.value === null ? '' : draftValue.value,
  set: (value) => (draftValue.value = value),
})

const tabs: Record<string, string> = {
  InnoDB: 'InnoDB',
  'Binary logging and replication': 'Replication and Binlog',
  'Performance Schema': 'Performance Schema',
}

const tabOf = (variable: DatabaseVariable) => tabs[variable.section] ?? 'Others'

const sectionNames = computed(() =>
  [...Object.values(tabs), 'Others'].filter((tab) =>
    (snapshot.value?.variables || []).some((variable) => tabOf(variable) === tab),
  ),
)

const sectionOptions = computed(() =>
  sectionNames.value.map((name) => ({
    label: name === 'Replication and Binlog' ? t('databaseConfig.replication') : name === 'Others' ? t('databaseConfig.others') : name,
    value: name,
  })),
)

const section = computed({
  get: () =>
    sectionNames.value.includes(selectedSection.value)
      ? selectedSection.value
      : (sectionNames.value[0] ?? ''),
  set: (name: string) => {
    selectedSection.value = name
  },
})

const matches = (variable: DatabaseVariable, query: string) =>
  variable.name.toLowerCase().includes(query.trim().toLowerCase())

watch(search, (query) => {
  if (!query.trim()) return

  const variables = snapshot.value?.variables || []
  const withMatches = sectionNames.value.find((name) =>
    variables.some((variable) => tabOf(variable) === name && matches(variable, query)),
  )

  if (withMatches) section.value = withMatches
})

const rows = computed(() =>
  (snapshot.value?.variables || []).filter(
    (variable) => tabOf(variable) === section.value && matches(variable, search.value),
  ),
)

const editorOpen = computed({
  get: () => Boolean(editing.value),
  set: (value) => {
    if (!value && !saving.value) editing.value = null
  },
})
const editor = computed(() => editing.value?.edit || null)
const unitSuffix = computed(
  () =>
    ({ percent: '%', seconds: 's', milliseconds: 'ms' })[editor.value?.unit ?? ''] ??
    editor.value?.unit,
)

const rangeHint = computed(() => {
  if (!editor.value || editor.value.value_type !== 'integer') return ''

  const { recommended, min, max, unit } = editor.value
  const parts = []

  if (Number.isInteger(recommended))
    parts.push(t('databaseConfig.recommended', { value: formatConstraint(recommended, unit) }))
  if (Number.isInteger(min) && Number.isInteger(max)) {
    parts.push(t('databaseConfig.allowed', { min: formatConstraint(min, unit), max: formatConstraint(max, unit) }))
  }

  return parts.length ? t('databaseConfig.constraints', { parts: parts.join(locale.value === 'zh-CN' ? '，' : ', ') }) : ''
})

const subject = computed(() =>
  editing.value
    ? {
        label: editing.value.name,
        description: t('databaseConfig.now', { value: formatValue(editing.value) }),
        icon: 'lucide-database',
        mono: true,
      }
    : null,
)
const validationError = computed(() => {
  if (!editor.value) return ''
  if (editor.value.value_type === 'boolean') {
    return typeof draftValue.value === 'boolean' ? '' : t('databaseConfig.chooseBoolean')
  }

  const draft = draftValue.value
  const { min, max } = editor.value

  if (typeof draft !== 'number' || !Number.isInteger(draft)) return t('databaseConfig.wholeNumber')
  if (typeof min === 'number' && Number.isInteger(min) && draft < min) {
    return t('databaseConfig.range', { min: String(min), max: String(max) })
  }
  if (typeof max === 'number' && Number.isInteger(max) && draft > max) {
    return t('databaseConfig.range', { min: String(min), max: String(max) })
  }
  return ''
})
const unchanged = computed(() => editor.value !== null && draftValue.value === editor.value.value)
const restartWarning = computed(() => {
  if (!editor.value) return ''
  if (editor.value.action === 'performance_schema') return t('databaseConfig.restartNeeded')

  const dynamicMax = editor.value.dynamic_max

  if (
    editor.value.action === 'innodb_buffer_pool_size' &&
    typeof dynamicMax === 'number' &&
    Number.isInteger(dynamicMax) &&
    typeof draftValue.value === 'number' &&
    draftValue.value > dynamicMax
  ) {
    return t('databaseConfig.liveCeiling', { limit: formatConstraint(dynamicMax, editor.value.unit) })
  }
  return editor.value.requires_restart ? t('databaseConfig.restartNeeded') : ''
})

const warning = computed(() => {
  if (isSnapshotIsolation.value) {
    return {
      title: t('databaseConfig.rollbackTitle'),
      message: t('databaseConfig.rollbackWarning'),
    }
  }

  return restartWarning.value ? { title: t('databaseConfig.restartTitle'), message: restartWarning.value } : null
})

const formatValue = (variable: DatabaseVariable) => {
  if (!variable.supported || variable.value === null) return t('databaseConfig.unavailable')
  if (variable.value_type === 'boolean') return t(variable.value ? 'databaseConfig.enabled' : 'databaseConfig.disabled')
  if (variable.unit === 'bytes' && typeof variable.value === 'number') {
    // MariaDB stores "no limit" as the largest unsigned 64-bit number.
    if (variable.value >= 2 ** 63) return t('databaseConfig.noLimit')
    return Number.isFinite(variable.value) ? formatBytes(variable.value) : t('databaseConfig.unavailable')
  }
  return formatConstraint(variable.value, variable.unit)
}

const formatBytes = (value: number) => {
  const units = [t('databaseConfig.bytes'), 'KB', 'MB', 'GB', 'TB']
  let amount = value
  let index = 0
  while (Math.abs(amount) >= 1024 && index < units.length - 1) {
    amount /= 1024
    index += 1
  }
  const rounded = Number.isInteger(amount) ? amount : amount.toFixed(1)
  return `${rounded} ${units[index]}`
}

const formatConstraint = (value: DatabaseVariable['value'], unit: string) => {
  if (!unit) return String(value)
  if (unit === 'percent') return `${value}%`
  if (unit === 'seconds') return `${value}s`
  if (unit === 'milliseconds') return `${value}ms`

  return `${value} ${unit}`
}

const openEditor = (variable: DatabaseVariable) => {
  if (!variable.editable || !variable.edit) return
  saveError.value = ''
  draftValue.value = variable.edit.value
  editing.value = variable
}

const idempotencyKey = (variable: string) => {
  const random = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)
  return `database-config-${variable}-${Date.now()}-${random}`
}

const save = async () => {
  if (!editing.value || validationError.value || unchanged.value || saving.value) return
  const variable = editing.value.name
  saving.value = true
  saveError.value = ''
  try {
    const task = await databaseApi.configurations.set(
      variable,
      draftValue.value,
      idempotencyKey(variable),
    )
    editing.value = null
    openTaskDetailPage(router, task.task_id)
  } catch (e) {
    saveError.value = errorMessage(e, t('databaseConfig.saveFailed'))
  } finally {
    saving.value = false
  }
}

const load = async () => {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    snapshot.value = await databaseApi.configurations.list()
  } catch (e) {
    snapshot.value = null
    error.value = errorMessage(e, t('databaseConfig.loadFailed'))
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <Teleport defer to="#settings-header-actions">
    <Tooltip :text="t('databaseConfig.refresh')">
      <Button
        variant="ghost"
        icon="lucide-refresh-cw"
        :loading="loading"
        :aria-label="t('databaseConfig.refresh')"
        @click="load"
      />
    </Tooltip>
  </Teleport>

  <div v-if="loading && !snapshot" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="flex flex-col flex-1 gap-4 min-h-0">
    <ErrorMessage v-if="error" :message="error" />

    <Alert v-if="snapshot && !snapshot.readable" :title="snapshot.reason" :dismissible="false" />

    <template v-else-if="snapshot">
      <Alert v-if="snapshot.edit_reason" :title="snapshot.edit_reason" :dismissible="false" />

      <div class="flex justify-between items-center gap-3 shrink-0">
        <TextInput
          v-model="search"
          class="w-44 shrink-0"
          :placeholder="t('databaseConfig.search')"
          :aria-label="t('databaseConfig.searchVariables')"
          autocomplete="off"
        >
          <template #prefix>
            <span class="size-4 text-ink-gray-4 lucide-search" aria-hidden="true" />
          </template>
        </TextInput>

        <div class="min-w-0 overflow-x-auto [scrollbar-width:none]">
          <TabButtons v-model="section" :options="sectionOptions" class="w-max" />
        </div>
      </div>

      <Scrollbar class="flex-1 -mr-4 min-h-0">
        <div
          class="top-0 z-10 sticky flex items-center gap-3 bg-surface-elevation-1 mr-4 border-b border-outline-gray-2 h-8 text-ink-gray-5 text-sm"
        >
          <span>{{ t('databaseConfig.variable') }}</span>
          <span class="ml-auto w-28 text-right">{{ t('databaseConfig.value') }}</span>
          <span v-if="snapshot.editable" class="w-7" />
        </div>

        <div class="mr-4 divide-y divide-outline-alpha-gray-1">
          <div v-for="variable in rows" :key="variable.name" class="flex items-center gap-3 h-10">
            <code class="min-w-0 font-mono text-ink-gray-8 text-sm truncate">
              {{ variable.name }}
            </code>

            <span
              class="ml-auto w-28 text-base text-right truncate tabular-nums shrink-0"
              :class="variable.supported ? 'text-ink-gray-8' : 'text-ink-gray-5'"
            >
              {{ formatValue(variable) }}
            </span>

            <Button
              v-if="variable.editable"
              class="!text-ink-gray-5 hover:!text-ink-gray-7 shrink-0"
              variant="ghost"
              icon="lucide-pencil"
              :disabled="saving"
              :aria-label="t('databaseConfig.edit', { name: variable.name })"
              @click="openEditor(variable)"
            />

            <span v-else-if="snapshot.editable" class="w-7 shrink-0" />
          </div>
        </div>

        <p v-if="!rows.length" class="mr-4 py-10 text-ink-gray-5 text-sm text-center">
          {{ t('databaseConfig.noMatch') }}
        </p>
      </Scrollbar>
    </template>
  </div>

  <ActionDialog
    v-model:open="editorOpen"
    :title="t('databaseConfig.updateVariable')"
    size="sm"
    :subject="subject"
    :warning="warning"
    :error="saveError"
    :confirm-label="t(restartWarning ? 'databaseConfig.updateRestart' : 'databaseConfig.update')"
    :loading="saving"
    :disabled="Boolean(validationError) || unchanged"
    @confirm="save"
  >
    <template v-if="editing && editor">
      <Switch
        v-if="editor.value_type === 'boolean'"
        :label="t('databaseConfig.enabled')"
        :model-value="Boolean(draftValue)"
        @update:model-value="(value) => (draftValue = value)"
      />

      <TextInput
        v-else
        v-model.number="draftNumber"
        type="number"
        :label="t('databaseConfig.newValue')"
        required
        :description="rangeHint"
        :error="validationError"
        :min="editor.min"
        :max="editor.max"
        :step="editor.step || 1"
        autocomplete="off"
      >
        <template v-if="unitSuffix" #suffix>
          <span class="text-sm text-ink-gray-5">{{ unitSuffix }}</span>
        </template>
      </TextInput>
    </template>
  </ActionDialog>
</template>
