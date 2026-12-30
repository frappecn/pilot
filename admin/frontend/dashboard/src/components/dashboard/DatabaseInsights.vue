<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ErrorMessage, Skeleton } from 'frappe-ui'
import { AreaChart } from 'frappe-ui/charts'
import type {
  AreaChartProps,
  ChartXAxisOptions,
  ReferenceLine,
  SeriesStyle,
  TimeGrain,
} from 'frappe-ui/charts'

import ChartCard from '@/components/common/ChartCard.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import SlowQueries from '@/components/dashboard/SlowQueries.vue'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { monitorApi } from '@/api/monitor'
import { formatBytes } from '@/utils/format'
import { errorMessage } from '@/utils/error'
import { withDateTime } from '@/utils/time'
import type { DatabaseHistory } from '@/types/stats'

interface Props {
  window?: string
}

const props = withDefaults(defineProps<Props>(), {
  window: '1h',
})

const { t } = useI18n()
const TIME_GRAIN: Record<string, TimeGrain> = {
  '30m': 'minute',
  '1h': 'minute',
  '6h': 'hour',
  '12h': 'hour',
  '24h': 'hour',
  '1w': 'day',
}
const PALETTE = ['#2490ef', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4']
const QUERY_SERIES = ['Insert', 'Update', 'Delete', 'Select', 'Other']

const loading = ref(true)
const error = ref('')
const data = ref<DatabaseHistory | null>(null)

const points = computed(() => withDateTime(data.value?.points ?? []))
const unsupported = computed(() => data.value?.slow_queries?.unsupported === true)
const empty = computed(() => !unsupported.value && points.value.length === 0)

const GRID = { show: true, lineStyle: { type: 'dashed', color: 'var(--outline-gray-2)' } }

const xAxis = computed<ChartXAxisOptions>(() => ({
  type: 'time',
  timeGrain: TIME_GRAIN[props.window] ?? 'minute',
  echartOptions: {
    min: (data.value?.now ?? Date.now()) - (data.value?.window_seconds ?? 3600) * 1000,
    max: data.value?.now ?? Date.now(),
    splitLine: GRID,
  },
}))

const areaSeries = (color: string): SeriesStyle => ({
  color,
  smooth: true,
  showDataPoints: false,
  echartOptions: { lineStyle: { width: 1.5 }, areaStyle: { opacity: 0.2 } },
})

const bytesAxis = computed(() => ({
  min: 0,
  title: t('databaseConfig.bytes'),
  format: formatBytes,
  echartOptions: { splitLine: GRID },
}))

const thresholds = (entries: [number, string][]): ReferenceLine[] =>
  entries.map(([value, label]) => ({ value, label, color: '#ef4444', dashed: true }))

const chartCard = (title: string, config: AreaChartProps) => ({ title, config })

const charts = computed(() => [
  chartCard(t('insights.queries'), {
    data: points.value,
    x: 'time',
    y: QUERY_SERIES,
    xAxis: xAxis.value,
    yAxis: { min: 0, title: t('insights.count'), echartOptions: { splitLine: GRID } },
    seriesConfig: Object.fromEntries(QUERY_SERIES.map((n, i) => [n, { ...areaSeries(PALETTE[i]), label: t(`dbMetricSeries.${n}`) }])),
  }),

  chartCard(t('insights.connections'), {
    data: points.value,
    x: 'time',
    y: ['Connected', 'Max Connections'],
    xAxis: xAxis.value,
    yAxis: { min: 0, title: t('insights.connectionUnit'), echartOptions: { splitLine: GRID } },
    seriesConfig: {
      Connected: { ...areaSeries(PALETTE[0]), label: t('dbMetricSeries.Connected') },
      'Max Connections': { ...areaSeries(PALETTE[2]), label: t('dbMetricSeries.Max Connections') },
    },
  }),

  chartCard(t('insights.avgLock'), {
    data: points.value,
    x: 'time',
    y: 'Avg Row Lock Wait',
    xAxis: xAxis.value,
    yAxis: { min: 0, title: 'ms', echartOptions: { splitLine: GRID } },
    seriesConfig: { 'Avg Row Lock Wait': { ...areaSeries(PALETTE[3]), label: t('dbMetricSeries.Avg Row Lock Wait') } },
  }),

  chartCard(t('insights.poolSize'), {
    data: points.value,
    x: 'time',
    y: 'Buffer Pool Size',
    xAxis: xAxis.value,
    yAxis: bytesAxis.value,
    seriesConfig: { 'Buffer Pool Size': { ...areaSeries(PALETTE[5]), label: t('dbMetricSeries.Buffer Pool Size') } },
  }),

  chartCard(t('insights.poolRam'), {
    data: points.value,
    x: 'time',
    y: 'Buffer Pool % RAM',
    xAxis: xAxis.value,
    yAxis: { min: 0, max: 100, title: '%', echartOptions: { splitLine: GRID } },
    seriesConfig: { 'Buffer Pool % RAM': { ...areaSeries(PALETTE[0]), label: t('dbMetricSeries.Buffer Pool % RAM') } },

    referenceLines: thresholds([
      [65, t('insights.highPool')],
      [15, t('insights.lowPool')],
    ]),
  }),

  chartCard(t('insights.poolMiss'), {
    data: points.value,
    x: 'time',
    y: 'Buffer Pool Miss %',
    xAxis: xAxis.value,
    yAxis: { min: 0, title: '%', echartOptions: { splitLine: GRID } },
    seriesConfig: { 'Buffer Pool Miss %': { ...areaSeries(PALETTE[1]), label: t('dbMetricSeries.Buffer Pool Miss %') } },
    referenceLines: thresholds([[1, t('insights.highMiss')]]),
  }),
])

// Out-of-order window switches: only the latest load writes state.
let loadGeneration = 0

const load = async () => {
  const generation = ++loadGeneration
  if (!data.value) loading.value = true
  error.value = ''
  try {
    const result = await monitorApi.dbHistory(props.window)
    if (generation !== loadGeneration) return
    if (hasApiError(result)) {
      throw new Error(apiErrorMessage(result, t('insights.dbFailed')))
    }

    data.value = result
  } catch (caught) {
    if (generation !== loadGeneration) return

    error.value = errorMessage(caught, t('insights.dbFailed'))
  } finally {
    if (generation === loadGeneration) loading.value = false
  }
}

// Reset on window change so the spinner shows for the new range.
watch(
  () => props.window,
  () => {
    data.value = null
    load()
  },
)

// Daemon samples every ~10s; a 5-minute refresh keeps charts current.
let refreshTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  refreshTimer = setInterval(load, 300000)
})
onUnmounted(() => clearInterval(refreshTimer))
</script>

<template>
  <div v-if="loading" class="gap-4 grid md:grid-cols-2">
    <Skeleton v-for="i in 6" :key="i" class="rounded-6 h-[340px]" />
  </div>

  <ErrorMessage v-else-if="error" :message="error" />
  <EmptyState
    v-else-if="unsupported"
    icon="lucide-database"
    :title="t('insights.unsupported')"
  />
  <EmptyState
    v-else-if="empty"
    icon="lucide-database"
    :title="t('insights.noData')"
    :description="t('insights.noDataDesc')"
  />

  <div v-else class="gap-4 grid md:grid-cols-2">
    <ChartCard v-for="chart in charts" :key="chart.title" :title="chart.title">
      <AreaChart v-bind="chart.config" class="min-h-[300px]" />
    </ChartCard>

    <SlowQueries :overview="data?.slow_queries" />
  </div>
</template>
