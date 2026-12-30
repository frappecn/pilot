<script setup lang="ts">
import {
  Alert,
  Badge,
  Button,
  Dialog,
  ErrorMessage,
  Progress,
  Slider,
  Spinner,
  Switch,
  TextInput,
  Tooltip,
} from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { databaseApi } from '@/api/database'
import BinlogSettingsDialog from '@/components/settings/BinlogSettingsDialog.vue'
import type { DatabaseActionCapabilities, DatabaseCapabilities } from '@/types/database'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

// The five capability payloads share available/reason and differ past that, so one
// reader type keeps them and the unavailable fallback interchangeable.
interface ActionCapability {
  available: boolean
  reason: string
  requires_restart?: boolean
  enabled?: boolean | null
  current?: number | null
  min?: number | null
  max?: number | null
  recommended?: number | null
  current_mb?: number | null
  min_mb?: number | null
  max_mb?: number | null
  recommended_mb?: number | null
  dynamic_max_mb?: number | null
  unit?: 'MB'
}

interface ConfirmationBase {
  title: string
  buttonLabel: string
  message: string
  idempotencyKey: string
}

interface RestartConfirmation extends ConfirmationBase {
  action: 'restart'
}

interface PerformanceSchemaConfirmation extends ConfirmationBase {
  action: 'performance_schema'
  enabled: boolean
}

interface PendingSizing {
  action: 'innodb_buffer_pool_size' | 'max_connections'
  title: string
  inputLabel: string
  current: number | null
  recommended: number | null
  min: number | null
  max: number | null
  dynamicMax: number | null
  unit: string
  idempotencyKey: string
}

const router = useRouter()
const { t } = useI18n()

const loading = ref(false)
const capabilities = ref<DatabaseCapabilities | null>(null)
const error = ref('')
const actionError = ref('')
const activeAction = ref('')
const binlogsOpen = ref(false)
const confirmation = ref<RestartConfirmation | PerformanceSchemaConfirmation | null>(null)
const sizingAction = ref<PendingSizing | null>(null)
const sizingValue = ref<number | string>('')

const confirmationOpen = computed({
  get: () => Boolean(confirmation.value),
  set: (value) => {
    if (!value && !activeAction.value) confirmation.value = null
  },
})
const confirmationTitle = computed(() => t(confirmation.value?.title || 'databaseQuick.action'))
const sizingValidationError = computed(() => {
  const pending = sizingAction.value
  if (!pending) return ''

  const value = sizingValue.value

  if (typeof value !== 'number' || !Number.isInteger(value)) return t('databaseConfig.wholeNumber')
  if (
    (pending.min !== null && value < pending.min) ||
    (pending.max !== null && value > pending.max)
  ) {
    return t('databaseConfig.range', { min: String(pending.min), max: String(pending.max) })
  }
  return ''
})
const sizingRequiresRestart = computed(() => {
  const pending = sizingAction.value
  if (pending?.action !== 'innodb_buffer_pool_size') return false

  return (
    pending.dynamicMax !== null &&
    Number.isFinite(pending.dynamicMax) &&
    typeof sizingValue.value === 'number' &&
    sizingValue.value > pending.dynamicMax
  )
})
const sizingUnchanged = computed(
  () => sizingAction.value !== null && sizingValue.value === sizingAction.value.current,
)
const showManagedMariaDBDisclaimer = computed(
  () =>
    capabilities.value !== null &&
    (capabilities.value.engine !== 'mariadb' || !capabilities.value.managed),
)
const action = (name: keyof DatabaseActionCapabilities): ActionCapability => {
  return (
    capabilities.value?.actions?.[name] || {
      available: false,
      reason: t('databaseQuick.unavailable'),
    }
  )
}

const formatMegabytes = (megabytes: number) => {
  if (megabytes < 1024) return { amount: String(megabytes), unit: 'MB' }

  return { amount: String(Number((megabytes / 1024).toFixed(1))), unit: 'GB' }
}

const cancelSizing = () => {
  if (activeAction.value) return

  sizingAction.value = null
  actionError.value = ''
}

const idempotencyKey = (actionName: string) => {
  const random = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)
  return `database-${actionName}-${Date.now()}-${random}`
}

const confirmRestart = () => {
  actionError.value = ''
  confirmation.value = {
    action: 'restart',
    title: 'databaseQuick.restart',
    buttonLabel: 'databaseQuick.restart',
    message: 'databaseQuick.restartWarning',
    idempotencyKey: idempotencyKey('restart'),
  }
}

const confirmPerformanceSchema = (enabled: boolean) => {
  if (action('performance_schema').enabled === enabled) return
  actionError.value = ''
  confirmation.value = {
    action: 'performance_schema',
    enabled,
    title: enabled ? 'databaseQuick.enableSchema' : 'databaseQuick.disableSchema',
    buttonLabel: enabled ? 'databaseQuick.enableRestart' : 'databaseQuick.disableRestart',
    message: enabled ? 'databaseQuick.enableWarning' : 'databaseQuick.disableWarning',
    idempotencyKey: idempotencyKey(`performance-${enabled ? 'on' : 'off'}`),
  }
}

const openSizingAction = (actionName: 'innodb_buffer_pool_size' | 'max_connections') => {
  actionError.value = ''
  memorySplitOpen.value = false
  const capability = action(actionName)
  if (!capability.available) return
  if (actionName === 'innodb_buffer_pool_size') {
    sizingValue.value = capability.current_mb ?? ''
    sizingAction.value = {
      action: actionName,
      title: 'databaseQuick.updateBuffer',
      inputLabel: 'databaseQuick.bufferSize',
      current: capability.current_mb ?? null,
      recommended: capability.recommended_mb ?? null,
      min: capability.min_mb ?? null,
      max: capability.max_mb ?? null,
      dynamicMax: capability.dynamic_max_mb ?? null,
      unit: 'MB',
      idempotencyKey: idempotencyKey('innodb-buffer-pool-size'),
    }
    return
  }
  sizingValue.value = capability.current ?? ''
  sizingAction.value = {
    action: actionName,
    title: 'databaseQuick.updateConnections',
    inputLabel: 'databaseQuick.maxConnectionsLabel',
    current: capability.current ?? null,
    recommended: capability.recommended ?? null,
    min: capability.min ?? null,
    max: capability.max ?? null,
    dynamicMax: null,
    unit: '',
    idempotencyKey: idempotencyKey('max-connections'),
  }
}

const runConfirmedAction = async () => {
  if (!confirmation.value || activeAction.value) return
  const pending = confirmation.value
  activeAction.value = pending.action
  actionError.value = ''
  try {
    const task =
      pending.action === 'restart'
        ? await databaseApi.quickActions.restart(pending.idempotencyKey)
        : await databaseApi.quickActions.setPerformanceSchema(
            pending.enabled,
            pending.idempotencyKey,
          )
    confirmation.value = null
    openTaskDetailPage(router, task.task_id)
  } catch (e) {
    actionError.value = errorMessage(e, t('databaseQuick.startFailed'))
  } finally {
    activeAction.value = ''
  }
}

const runSizingAction = async () => {
  if (
    !sizingAction.value ||
    sizingValidationError.value ||
    sizingUnchanged.value ||
    activeAction.value
  )
    return
  const pending = sizingAction.value
  const size = sizingValue.value
  if (typeof size !== 'number') return

  activeAction.value = pending.action
  actionError.value = ''
  try {
    const task =
      pending.action === 'innodb_buffer_pool_size'
        ? await databaseApi.quickActions.setInnoDBBufferPoolSize(size, pending.idempotencyKey)
        : await databaseApi.quickActions.setMaxConnections(size, pending.idempotencyKey)
    sizingAction.value = null
    openTaskDetailPage(router, task.task_id)
  } catch (e) {
    actionError.value = errorMessage(e, t('databaseQuick.startFailed'))
  } finally {
    activeAction.value = ''
  }
}

const memoryShare = computed(() => capabilities.value?.actions.memory_share ?? null)
const memorySplitOpen = ref(false)
const memorySplitPercent = ref(50)
const memorySplitIdempotencyKey = ref('')

const formatGB = (mb: number) => `${(mb / 1024).toFixed(1)} GB`
const sharePercent = (share: number) => Math.round(share * 100)

const editStat = (edit: () => void) => {
  sizingAction.value = null
  memorySplitOpen.value = false
  actionError.value = ''

  edit()
}

const memoryBreakdown = computed(() => {
  const share = memoryShare.value

  if (share?.current == null || !share.total_memory_mb) return null

  const database = sharePercent(share.current)

  return {
    database,
    databaseSize: formatGB((share.total_memory_mb * database) / 100),
    appsSize: formatGB((share.total_memory_mb * (100 - database)) / 100),
  }
})

const stats = computed(() => {
  const bufferPool = action('innodb_buffer_pool_size')
  const connections = action('max_connections')
  const databaseLimit = memoryBreakdown.value
    ? ((memoryShare.value?.total_memory_mb ?? 0) * memoryBreakdown.value.database) / 100
    : 0

  const total = memoryShare.value?.total_memory_mb ?? 0

  return [
    {
      key: 'memory_share',
      label: t('databaseQuick.databaseMemory'),
      icon: 'lucide-memory-stick',
      available: Boolean(memoryShare.value?.available),
      amount: memoryShare.value?.available ? String(memoryPercent.value) : '-',
      unit: memoryShare.value?.available ? '%' : '',
      note: total ? t('databaseQuick.totalMemory', { size: formatGB((total * memoryPercent.value) / 100), total: formatGB(total) }) : '',
      percent: memoryBreakdown.value ? memoryPercent.value : null,
      detail: total ? t('databaseQuick.appsMemory', { size: formatGB((total * (100 - memoryPercent.value)) / 100) }) : '',
      edit: openMemorySplit,
    },
    {
      key: 'innodb_buffer_pool_size',
      label: t('databaseQuick.buffer'),
      icon: 'lucide-database',
      available: bufferPool.available,
      ...(bufferPool.current_mb == null
        ? { amount: '-', unit: '' }
        : formatMegabytes(bufferPool.current_mb)),
      note: databaseLimit ? t('databaseQuick.ofLimit', { limit: formatGB(databaseLimit) }) : '',
      detail: bufferPool.dynamic_max_mb
        ? t('databaseQuick.dynamicMax', { limit: Object.values(formatMegabytes(bufferPool.dynamic_max_mb)).join(' ') })
        : '',
      percent:
        databaseLimit && bufferPool.current_mb != null
          ? Math.min((bufferPool.current_mb / databaseLimit) * 100, 100)
          : null,
      edit: () => openSizingAction('innodb_buffer_pool_size'),
    },
    {
      key: 'max_connections',
      label: t('databaseQuick.connections'),
      icon: 'lucide-cable',
      available: connections.available,
      amount: connections.current == null ? '-' : String(connections.current),
      unit: '',
      note: connections.recommended == null ? '' : t('databaseQuick.advised', { value: connections.recommended }),
      detail: t(connections.requires_restart ? 'databaseQuick.needsRestart' : 'databaseQuick.noRestart'),
      percent:
        connections.current != null && connections.recommended
          ? Math.min((connections.current / connections.recommended) * 100, 100)
          : null,
      edit: () => openSizingAction('max_connections'),
    },
  ]
})

const memoryPercent = computed(() => memoryBreakdown.value?.database ?? 0)

const memorySplitReadout = computed(() => {
  const total = memoryShare.value?.total_memory_mb ?? 0
  const database = memorySplitPercent.value
  const change = (from: number, to: number) => {
    const difference = ((to - from) * total) / 100 / 1024

    if (!difference) return null

    return {
      label: `${difference > 0 ? '+' : '−'}${Math.abs(difference).toFixed(1)} GB`,
      theme: difference > 0 ? ('green' as const) : ('red' as const),
    }
  }

  return [
    {
      label: t('databaseQuick.database'),
      color: 'text-ink-gray-8',
      percent: database,
      size: formatGB((total * database) / 100),
      change: change(memoryPercent.value, database),
      detail: memorySplitStep.value
        ? t('databaseQuick.bufferReadout', { size: formatGB(memorySplitStep.value.innodb_buffer_pool_mb) })
        : '',
    },
    {
      label: t('databaseQuick.apps'),
      color: 'text-ink-gray-4',
      percent: 100 - database,
      size: formatGB((total * (100 - database)) / 100),
      change: change(100 - memoryPercent.value, 100 - database),
      detail: t('databaseQuick.appsReadout'),
    },
  ]
})

const editNote = computed(() => {
  const pending = sizingAction.value

  if (!pending) return { text: '', class: '' }

  // The card header is narrow, so the note leaves out the label the icon already stands for.
  if (sizingValidationError.value)
    return { text: t('databaseQuick.useRange', { min: String(pending.min), max: String(pending.max) }), class: 'text-ink-red-5' }
  if (actionError.value) return { text: actionError.value, class: 'text-ink-red-5' }
  if (sizingRequiresRestart.value) return { text: t('databaseQuick.restarts'), class: 'text-ink-amber-6' }

  const limit = pending.max === null ? '' : t('databaseQuick.upperLimit', { max: pending.max })
  return { text: t('databaseQuick.advised', { value: String(pending.recommended) }) + limit, class: 'text-ink-gray-5' }
})

const memorySplitSlider = computed({
  get: () => [memorySplitPercent.value],
  set: ([percent]: number[]) => {
    memorySplitPercent.value = percent
  },
})

const memorySplitStep = computed(() => {
  const steps = memoryShare.value?.steps ?? []
  const distance = (share: number) => Math.abs(sharePercent(share) - memorySplitPercent.value)

  return steps.reduce<(typeof steps)[number] | null>(
    (closest, step) =>
      !closest || distance(step.share) < distance(closest.share) ? step : closest,
    null,
  )
})

const openMemorySplit = () => {
  const capability = memoryShare.value
  if (!capability?.available || capability.current == null) return
  actionError.value = ''
  memorySplitPercent.value = sharePercent(capability.current)
  memorySplitIdempotencyKey.value = idempotencyKey('memory-share')
  memorySplitOpen.value = true
}

const applyMemorySplit = async () => {
  if (activeAction.value) return
  activeAction.value = 'memory_share'
  actionError.value = ''
  try {
    const task = await databaseApi.quickActions.setMemoryShare(
      memorySplitPercent.value / 100,
      memorySplitIdempotencyKey.value,
    )
    memorySplitOpen.value = false
    openTaskDetailPage(router, task.task_id)
  } catch (e) {
    actionError.value = errorMessage(e, t('databaseQuick.memoryFailed'))
  } finally {
    activeAction.value = ''
  }
}

const load = async () => {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    capabilities.value = await databaseApi.quickActions.capabilities()
  } catch (e) {
    capabilities.value = null
    error.value = errorMessage(e, t('databaseQuick.capabilitiesFailed'))
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <Teleport defer to="#settings-header-actions">
    <Tooltip :text="t('databaseQuick.refresh')">
      <Button
        variant="ghost"
        icon="lucide-refresh-cw"
        :loading="loading"
        :aria-label="t('databaseQuick.refresh')"
        @click="load"
      />
    </Tooltip>
  </Teleport>

  <div v-if="loading && !capabilities" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="flex flex-col gap-6">
    <ErrorMessage v-if="error" :message="error" />

    <Alert
      v-if="showManagedMariaDBDisclaimer"
      :title="t('databaseQuick.managedDisclaimer')"
      :dismissible="false"
    />

    <template v-if="capabilities">
      <div class="gap-4 grid lg:grid-cols-3">
        <section
          v-for="stat in stats"
          :key="stat.key"
          class="flex flex-col gap-3 dark:bg-surface-gray-1 border border-outline-gray-1 dark:border-transparent p-4 rounded-6"
        >
          <header class="flex justify-between items-center gap-2 h-5 text-base">
            <h4 class="flex items-center gap-2 min-w-0 text-ink-gray-8">
              <span class="size-4 text-ink-gray-4 shrink-0" :class="stat.icon" aria-hidden="true" />

              <span
                v-if="sizingAction?.action === stat.key"
                class="truncate"
                :class="editNote.class"
                :title="editNote.text"
              >
                {{ editNote.text }}
              </span>

              <span v-else class="truncate">{{ stat.label }}</span>
            </h4>

            <Button
              v-if="stat.available && sizingAction?.action !== stat.key"
              variant="ghost"
              size="sm"
              class="!text-ink-gray-5 hover:!text-ink-gray-7 -my-1"
              icon="lucide-chevron-right"
              :aria-label="t('databaseConfig.edit', { name: stat.label })"
              :disabled="Boolean(activeAction)"
              @click="editStat(stat.edit)"
            />
          </header>

          <div v-if="sizingAction?.action === stat.key" class="flex items-center gap-1.5 h-7">
            <TextInput
              v-model.number="sizingValue"
              type="number"
              size="sm"
              :class="['flex-1 min-w-20', sizingAction.unit && '[&_input]:!pe-10']"
              :min="sizingAction.min"
              :max="sizingAction.max"
              step="1"
              autocomplete="off"
              autofocus
              :aria-label="t(sizingAction.inputLabel)"
              @keydown.enter="runSizingAction"
              @keydown.esc="cancelSizing"
            >
              <template v-if="sizingAction.unit" #suffix>
                <span class="text-ink-gray-5 text-xs">{{ sizingAction.unit }}</span>
              </template>
            </TextInput>

            <Button
              variant="ghost"
              size="sm"
              icon="lucide-x"
              :aria-label="t('waf.cancel')"
              :disabled="Boolean(activeAction)"
              @click="cancelSizing"
            />

            <Button
              size="sm"
              icon="lucide-check"
              :aria-label="t(sizingRequiresRestart ? 'databaseConfig.updateRestart' : 'databaseConfig.update')"
              :loading="Boolean(activeAction)"
              :disabled="Boolean(sizingValidationError) || sizingUnchanged"
              @click="runSizingAction"
            />
          </div>

          <span v-else class="flex justify-between items-baseline gap-2 h-7 leading-7 tabular-nums">
            <span class="flex items-baseline gap-1">
              <span class="text-xl-semibold text-ink-gray-9">{{ stat.amount }}</span>
              <span v-if="stat.unit" class="text-ink-gray-5 text-sm">{{ stat.unit }}</span>
            </span>

            <span class="text-ink-gray-5 text-sm truncate">{{ stat.note }}</span>
          </span>

          <Progress
            v-if="stat.percent !== null"
            :value="stat.percent"
            size="sm"
            class="mt-auto"
            :class="{ invisible: sizingAction?.action === stat.key }"
          />

          <span v-if="stat.detail" class="tabular-nums text-ink-gray-5 text-sm">
            {{ stat.detail }}
          </span>
        </section>
      </div>

      <div class="flex flex-col -mx-3 inset-dividers">
        <div
          class="flex justify-between items-center gap-3 px-3 py-3 rounded-5 transition-colors cursor-pointer hover:bg-surface-gray-2"
          @click="
            action('performance_schema').available &&
              !activeAction &&
              confirmPerformanceSchema(!action('performance_schema').enabled)
          "
        >
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-base text-ink-gray-8">Performance Schema</span>

            <span class="text-ink-gray-6 text-p-sm">
              {{ t('databaseQuick.schemaDesc') }}
            </span>
          </div>

          <Switch
            :model-value="Boolean(action('performance_schema').enabled)"
            :disabled="!action('performance_schema').available || Boolean(activeAction)"
            aria-label="Performance Schema"
            @click.stop
            @update:model-value="confirmPerformanceSchema"
          />
        </div>

        <div class="flex justify-between items-center gap-3 px-3 py-3">
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-base text-ink-gray-8">{{ t('databaseConfig.binaryLogs') }}</span>
            <span class="text-ink-gray-6 text-p-sm">{{ t('databaseQuick.binlogsDesc') }}</span>
          </div>

          <Button
            :label="t('databaseQuick.manage')"
            :disabled="!action('manage_binlogs').available"
            @click="binlogsOpen = true"
          />
        </div>

        <div class="flex justify-between items-center gap-3 px-3 py-3">
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-base text-ink-gray-8">{{ t('databaseQuick.service') }}</span>

            <span class="text-ink-gray-6 text-p-sm">
              {{ t('databaseQuick.serviceDesc') }}
            </span>
          </div>

          <Button
            :label="t('databaseQuick.restartButton')"
            :disabled="!action('restart').available || Boolean(activeAction)"
            :loading="activeAction === 'restart'"
            @click="confirmRestart"
          />
        </div>

        <slot />
      </div>
    </template>
  </div>

  <BinlogSettingsDialog v-model="binlogsOpen" />

  <Dialog v-model="memorySplitOpen" :title="t('databaseQuick.memorySplit')" size="lg">
    <div v-if="memoryShare?.total_memory_mb" class="flex flex-col gap-5">
      <p class="-mt-2 text-ink-gray-6 text-p-sm">
        {{ t('databaseQuick.memoryDesc', { total: formatGB(memoryShare.total_memory_mb) }) }}
      </p>

      <div class="flex items-center gap-5 bg-surface-gray-1 p-4 rounded-6 tabular-nums">
        <div class="relative place-items-center grid size-24 shrink-0">
          <svg
            viewBox="0 0 36 36"
            class="absolute inset-0 -rotate-90"
            fill="none"
            stroke-width="2.5"
            aria-hidden="true"
          >
            <circle cx="18" cy="18" r="15.9155" class="stroke-ink-gray-3" />

            <circle
              cx="18"
              cy="18"
              r="15.9155"
              :stroke-dasharray="`${memorySplitPercent} 100`"
              stroke-linecap="round"
              class="stroke-ink-gray-8 transition-all"
            />
          </svg>

          <span class="flex flex-col items-center gap-0.5">
            <span class="text-base-medium text-ink-gray-9">{{ memorySplitPercent }}%</span>
            <span class="text-ink-gray-5 text-xs">{{ t('databaseQuick.memory') }}</span>
          </span>
        </div>

        <span class="self-stretch border-l border-outline-gray-2" />

        <div class="flex flex-col flex-1 gap-3 min-w-0">
          <div class="flex gap-10">
            <template v-for="side in memorySplitReadout" :key="side.label">
              <div class="flex flex-col gap-1.5 whitespace-nowrap">
                <span class="flex items-center gap-1.5 text-ink-gray-5 text-sm">
                  <span class="bg-current rounded-full size-2 shrink-0" :class="side.color" />
                  {{ side.label }}
                  · {{ side.percent }}%
                </span>

                <span class="flex items-center gap-1.5">
                  <span class="text-base-medium text-ink-gray-9">{{ side.size }}</span>

                  <Badge
                    v-if="side.change"
                    class="fade-in !rounded-3"
                    :label="side.change.label"
                    :theme="side.change.theme"
                    size="sm"
                  />
                </span>

                <span class="text-ink-gray-5 text-sm">{{ side.detail }}</span>
              </div>
            </template>
          </div>

          <Slider
            v-model="memorySplitSlider"
            :min="sharePercent(memoryShare.min ?? 0.2)"
            :max="sharePercent(memoryShare.max ?? 0.8)"
            :step="5"
            :aria-label="t('databaseQuick.memoryAria')"
          />
        </div>
      </div>

      <ErrorMessage v-if="actionError" :message="actionError" />

      <div class="flex justify-end gap-2">
        <Button
          variant="ghost"
          :label="t('waf.cancel')"
          :disabled="Boolean(activeAction)"
          @click="memorySplitOpen = false"
        />

        <Button
          variant="solid"
          :label="t(memoryShare?.requires_restart ? 'databaseQuick.applyRestart' : 'databaseQuick.apply')"
          :loading="activeAction === 'memory_share'"
          :disabled="sharePercent(memoryShare?.current ?? 0) === memorySplitPercent"
          @click="applyMemorySplit"
        />
      </div>
    </div>
  </Dialog>

  <Dialog v-model="confirmationOpen" :title="confirmationTitle" size="sm">
    <p v-if="confirmation?.message" class="text-ink-gray-7 text-p-base">
      {{ t(confirmation.message) }}
    </p>

    <ErrorMessage v-if="actionError" :message="actionError" class="mt-3" />

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" :disabled="Boolean(activeAction)" @click="confirmationOpen = false">
          {{ t('waf.cancel') }}
        </Button>

        <Button variant="solid" :loading="Boolean(activeAction)" @click="runConfirmedAction">
          {{ confirmation ? t(confirmation.buttonLabel) : '' }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
