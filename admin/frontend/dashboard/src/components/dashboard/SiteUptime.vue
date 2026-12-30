<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ErrorMessage, Skeleton } from 'frappe-ui'

import ChartCard from '@/components/common/ChartCard.vue'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { sitesApi } from '@/api/sites'
import type { SiteUptime } from '@/types/siteMonitoring'
import { errorMessage } from '@/utils/error'

interface Props {
  siteName: string
  window?: string
}

const props = withDefaults(defineProps<Props>(), {
  window: '1h',
})

const { t, locale } = useI18n()
const loading = ref(true)
const error = ref('')
const data = ref<SiteUptime | null>(null)
const hovered = ref<number | null>(null)

const GREEN = '#10b981'
const AMBER = '#f59e0b'
const RED = '#ef4444'

// Null percent (no checks in this bucket) is handled by the caller via the
// bg-surface-gray-3 class instead - this only covers definite percentages.
const barColor = (percent: number) => {
  if (percent >= 100) return GREEN
  if (percent > 0) return AMBER
  return RED
}

// Percentages carry the bar palette; everything around them stays body text.
const percentTextStyle = (percent: number | null) => {
  return percent === null || percent === undefined ? {} : { color: barColor(percent) }
}

const formatPercent = (percent: number | null) => {
  return percent === null || percent === undefined ? t('insights.noUptimeData') : `${percent.toFixed(2)}%`
}

// "Mon, Jun 27 2026, 08:45 pm" - Intl never emits exactly this, so the date
// (which would carry a comma before the year) and the time are joined by hand.
const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})
const TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

const formatTimeOnly = (date: Date) => {
  return TIME_FORMAT.format(date).toLowerCase()
}

const formatFullTime = (ms: number) => {
  const date = new Date(ms)
  return locale.value === 'en' ? `${DATE_FORMAT.format(date)} ${date.getFullYear()}, ${formatTimeOnly(date)}` : new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const result = await sitesApi.uptime.get(props.siteName, props.window)
    if (hasApiError(result)) throw new Error(apiErrorMessage(result, t('insights.uptimeFailed')))
    data.value = result
  } catch (caught) {
    error.value = errorMessage(caught, t('insights.uptimeFailed'))
  } finally {
    loading.value = false
  }
}

watch(() => [props.siteName, props.window], load)
onMounted(load)
</script>

<template>
  <Skeleton v-if="loading" class="rounded-4 h-full min-h-[340px]" />
  <ChartCard v-else :title="t('insights.uptime')">
    <ErrorMessage v-if="error" :message="error" class="my-4" />
    <div
      v-else-if="data && !data.production_enabled"
      class="flex flex-col flex-1 justify-center items-center gap-1 py-10 text-center"
    >
      <span class="size-6 text-ink-gray-3 lucide-server-off" />
      <p class="text-base-medium text-ink-gray-7">{{ t('insights.prodOnly') }}</p>
      <p class="max-w-xs text-ink-gray-5 text-p-xs">
        {{ t('insights.prodDesc') }}
      </p>
    </div>

    <div
      v-else-if="!data || data.overall_percent === null"
      class="flex flex-col flex-1 justify-center items-center gap-1 py-10 text-center"
    >
      <span class="size-6 text-ink-gray-3 lucide-activity" />
      <p class="text-base-medium text-ink-gray-7">{{ t('insights.noUptime') }}</p>
    </div>

    <div v-else class="flex flex-col flex-1 justify-center gap-2 py-6">
      <div class="flex justify-between items-center gap-2 text-ink-gray-5 text-sm">
        <div v-if="hovered !== null" class="min-w-0 truncate">
          <span class="font-bold" :style="percentTextStyle(data.buckets[hovered].percent)">
            {{ formatPercent(data.buckets[hovered].percent) }}
          </span>

          <span class="mx-1 text-base leading-none">·</span>
          <span>{{ formatFullTime(data.buckets[hovered].time) }}</span>
        </div>

        <div class="flex items-center gap-1 ml-auto shrink-0">
          <span>{{ formatPercent(data.overall_percent) }}</span>
          <span class="text-base leading-none">·</span>
          <span>{{ t('insights.overall') }}</span>
          <span
            class="size-3.5 text-ink-gray-4 lucide-circle-help"
            :title="t('insights.pingHint', { path: '/api/method/ping' })"
          />
        </div>
      </div>

      <div class="flex items-end gap-[3px] h-16" @mouseleave="hovered = null">
        <div
          v-for="(bucket, i) in data.buckets"
          :key="bucket.time"
          class="flex-1 hover:brightness-[110%] rounded-full min-w-[3px] h-full"
          :class="{ 'bg-surface-gray-3': bucket.percent === null }"
          :style="bucket.percent === null ? {} : { backgroundColor: barColor(bucket.percent) }"
          @mouseenter="hovered = i"
        />
      </div>

      <div class="flex justify-between text-ink-gray-5 text-xs">
        <span>{{ formatFullTime(data.buckets[0].time) }}</span>
        <span>{{ formatFullTime(data.buckets[data.buckets.length - 1].time) }}</span>
      </div>
    </div>
  </ChartCard>
</template>
