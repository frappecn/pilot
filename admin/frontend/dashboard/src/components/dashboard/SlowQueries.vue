<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BarChartProps } from 'frappe-ui/charts'
import { BarChart } from 'frappe-ui/charts'

import ChartCard from '@/components/common/ChartCard.vue'

import type { SlowQueryOverview } from '@/types/stats'

interface Props {
  overview?: SlowQueryOverview | null
}

const props = withDefaults(defineProps<Props>(), {
  overview: null,
})

const { t, locale } = useI18n()
const GRID = { show: true, lineStyle: { type: 'dashed', color: 'var(--outline-gray-2)' } }
const PALETTE = ['#10b981', '#ef4444', '#f59e0b', '#2490ef', '#8b5cf6', '#06b6d4', '#ec4899']

const bucketLabel = (ms: number | null, bucketMs: number) => {
  const date = new Date(ms ?? 0)
  return bucketMs >= 24 * 3600_000
    ? date.toLocaleDateString(locale.value, { month: 'short', day: 'numeric' })
    : date.toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' })
}

// Buckets (and their sizing) come pre-computed from the backend, keyed by
// whichever dimension the chart stacks by — site or query text.
const seriesConfig = (
  rows: Record<string, number | null>[],
  keys: string[],
  yLabel: string,
): BarChartProps => {
  const bucketMs = rows.length > 1 ? (rows[1].bucket ?? 0) - (rows[0].bucket ?? 0) : 300_000
  return {
    data: rows.map((row) => ({ ...row, bucket: bucketLabel(row.bucket, bucketMs) })),
    x: 'bucket',
    y: keys,
    stacked: true,
    xAxis: { type: 'category', echartOptions: { splitLine: GRID } },
    yAxis: { min: 0, title: yLabel, echartOptions: { splitLine: GRID } },
    seriesConfig: Object.fromEntries(
      keys.map((key, i) => [key, { color: PALETTE[i % PALETTE.length] }]),
    ),
  }
}

const charts = computed(() => {
  const sites = props.overview?.sites ?? []
  const queries = props.overview?.queries ?? []
  return [
    {
      title: t('insights.slowBySite'),
      keys: sites,
      config: seriesConfig(props.overview?.counts ?? [], sites, t('insights.count')),
    },
    {
      title: t('insights.slowestBySite'),
      keys: sites,
      config: seriesConfig(props.overview?.durations ?? [], sites, t('insights.seconds')),
    },
    {
      title: t('insights.frequent_slow_queries'),
      keys: queries,
      config: seriesConfig(props.overview?.query_counts ?? [], queries, t('insights.count')),
    },
  ]
})
</script>

<template>
  <ChartCard v-for="chart in charts" :key="chart.title" :title="chart.title">
    <div
      v-if="!chart.keys.length"
      class="flex justify-center items-center min-h-[280px] text-ink-gray-5 text-xs"
    >
      {{ t('insights.noSlow') }}
    </div>

    <BarChart v-else v-bind="chart.config" class="min-h-[320px]" />
  </ChartCard>
</template>
