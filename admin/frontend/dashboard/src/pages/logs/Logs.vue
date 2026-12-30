<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button, Combobox, ErrorMessage, LoadingText, Select, TextInput, Tooltip } from 'frappe-ui'
import { useI18n } from 'vue-i18n'

import EmptyState from '@/components/common/EmptyState.vue'
import LogView from '@/components/logs/LogView.vue'
import Scrollbar from '@/components/common/Scrollbar.vue'

import { logsApi } from '@/api/logs'
import { escapeHtml, processLine } from '@/utils/ansi'
import { formatBytes } from '@/utils/format'
import { relativeTime } from '@/utils/time'
import { useBench } from '@/composables/benches/useBench'
import { useIsMobile } from '@/composables/common/useIsMobile'
import type { LogErrorEvent, LogFile, LogLineEvent } from '@/types/logs'
import { errorMessage } from '@/utils/error'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()

const { name: benchName, load: loadBench } = useBench()

// ── Log list ─────────────────────────────────────────────────────────────
const logs = ref<LogFile[]>([])
const logsLoading = ref(true)
const logsError = ref('')
const fileSearch = ref('')

const filteredLogs = computed(() => {
  const term = fileSearch.value.trim().toLowerCase()
  return term ? logs.value.filter((log) => log.filename.toLowerCase().includes(term)) : logs.value
})

// only for mobile view
const fileOptions = computed(() =>
  logs.value.map((log) => ({
    label: log.filename,
    value: log.filename,
    size: formatBytes(log.size_bytes),
    time: relativeTime(log.last_modified, locale.value),
    errors: log.has_errors,
  })),
)

const totalLineCount = computed(
  () =>
    logs.value.find((log) => log.filename === selectedFile.value)?.line_count ??
    rawLines.value.length,
)

const loadLogs = async () => {
  logsLoading.value = true
  logsError.value = ''
  try {
    // Sort once here (most recently active first) - filteredLogs only needs to filter.
    logs.value = (await logsApi.list()).sort(
      (a, b) => new Date(b.last_modified).getTime() - new Date(a.last_modified).getTime(),
    )
  } catch (caught) {
    logsError.value = errorMessage(caught, t('logs.loadLogs'))
  } finally {
    logsLoading.value = false
  }
}

// ── Viewer ───────────────────────────────────────────────────────────────
const selectedFile = ref(typeof route.query.file === 'string' ? route.query.file : '')
const rawLines = ref<string[]>([])
const contentLoading = ref(false)
const contentError = ref('')
const search = ref('')
const linesCount = ref(200)
const liveMode = ref(false)
const terminal = ref<InstanceType<typeof LogView> | null>(null)
const activeMatch = ref(0)
const matchTotal = ref(0)
let eventSource: EventSource | null = null
let lastTerm = ''

const isMobile = useIsMobile(768)

const isSearching = computed(() => search.value.trim().length > 0)

const onFileSelect = (value: unknown) => {
  selectedFile.value = typeof value === 'string' ? value : ''
}

// Re-run ANSI processing per fetch, not per search keystroke.
const processedLines = computed(() => rawLines.value.map(processLine))

const searchPattern = computed(() => {
  const term = search.value.trim()
  return term ? new RegExp(escapeRegExp(escapeHtml(term)), 'gi') : null
})

// Search highlights in place; data-mi tags matches for jumping.
const visibleLines = computed(() => {
  const pattern = searchPattern.value
  return pattern
    ? processedLines.value.map((line) => highlight(line, pattern))
    : processedLines.value
})

watch(visibleLines, () => nextTick(syncMatches))
watch(linesCount, () => loadContent())

const syncMatches = () => {
  // Skip the DOM scan entirely when there's nothing to highlight - matters
  // most during live tail, where visibleLines otherwise changes every line.
  if (!isSearching.value) {
    matchTotal.value = 0
    activeMatch.value = -1
    return
  }
  const marks = matchEls()
  matchTotal.value = marks.length
  const term = search.value.trim()
  if (term !== lastTerm) {
    lastTerm = term
    activeMatch.value = marks.length ? 0 : -1
    paintMatches(!liveMode.value)
  } else {
    if (activeMatch.value >= marks.length) activeMatch.value = marks.length - 1
    paintMatches(false)
  }
}

const gotoMatch = (delta: number) => {
  const marks = matchEls()
  if (!marks.length) return
  activeMatch.value = (activeMatch.value + delta + marks.length) % marks.length
  paintMatches(true)
}

const matchEls = () => {
  const root = terminal.value?.$el
  return root ? [...root.querySelectorAll('mark[data-mi]')] : []
}

const paintMatches = (scroll: boolean) => {
  matchEls().forEach((el, index) => {
    const active = index === activeMatch.value
    el.classList.toggle('log-match--active', active)
    if (active && scroll) el.scrollIntoView({ block: 'center' })
  })
}

watch(selectedFile, (filename) => {
  router.replace({ path: '/insights/logs', query: filename ? { file: filename } : {} })
  stopLive()
  rawLines.value = []
  search.value = ''
  if (filename) loadContent()
})

const loadContent = async () => {
  if (!selectedFile.value) return
  contentLoading.value = true
  contentError.value = ''
  try {
    const data = await logsApi.read(selectedFile.value, linesCount.value)
    rawLines.value = data.lines
    if (!isSearching.value) {
      await nextTick()
      terminal.value?.scrollToBottom()
    }
  } catch (caught) {
    contentError.value = errorMessage(caught, t('logs.loadLog'))
  } finally {
    contentLoading.value = false
  }
}

const startLive = () => {
  liveMode.value = true
  rawLines.value = []
  eventSource = new EventSource(logsApi.streamUrl(selectedFile.value))
  eventSource.onmessage = (event) => {
    const data: Partial<LogLineEvent & LogErrorEvent> = JSON.parse(event.data)
    rawLines.value.push(data.error ? `ERROR: ${data.error}` : (data.line ?? ''))
    if (rawLines.value.length > 2000) rawLines.value.shift()
  }
  eventSource.onerror = () => stopLive()
}

const stopLive = () => {
  liveMode.value = false
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
}

const toggleLive = () => {
  if (!liveMode.value) return startLive()
  stopLive()
  loadContent()
}

// Wrap matches in rendered HTML, touching only text between tags so ANSI
// <span>s stay intact; the pattern is built from an HTML-escaped term.
const highlight = (html: string, pattern: RegExp) => {
  return html.replace(
    /(<[^>]+>)|([^<]+)/g,
    (_: string, tag: string, text: string) =>
      tag ||
      text.replace(pattern, (match: string) => `<mark data-mi class="log-match">${match}</mark>`),
  )
}

const escapeRegExp = (text: string) => {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

onMounted(async () => {
  loadBench()
  await loadLogs()
  if (selectedFile.value) {
    loadContent()
  } else if (filteredLogs.value.length) {
    selectedFile.value = filteredLogs.value[0].filename
  }
})

onUnmounted(() => stopLive())
</script>

<template>
  <div class="p-3 md:p-4 flex h-[calc(100dvh-6.5rem)] md:h-[calc(100dvh-3rem)] overflow-hidden">
    <!-- search logs  -->
    <aside class="hidden md:flex flex-col w-64 shrink-0">
      <TextInput v-model="fileSearch" :placeholder="t('logs.searchFiles')" class="shrink-0 mr-4">
        <template #prefix><span class="size-4 text-ink-gray-5 lucide-search" /></template>
      </TextInput>

      <Scrollbar class="flex-1 min-h-0 pr-4">
        <LoadingText v-if="logsLoading" class="p-2" />
        <ErrorMessage v-else-if="logsError" :message="logsError" class="p-2" />
        <p v-else-if="!filteredLogs.length" class="p-2 text-ink-gray-4 text-sm">
          {{ t('logs.noFiles') }}
        </p>

        <button
          v-else
          v-for="log in filteredLogs"
          :key="log.filename"
          class="flex flex-wrap items-center gap-x-2 mt-1 first:mt-2 px-3 py-2.5 rounded-4 w-full text-left transition-colors"
          :class="selectedFile === log.filename ? 'bg-surface-gray-2' : 'hover:bg-surface-gray-1'"
          @click="selectedFile = log.filename"
        >
          <span class="flex-1 min-w-0 font-medium text-ink-gray-8 truncate">
            {{ log.filename }}
          </span>

          <Tooltip v-if="log.has_errors" :text="t('logs.errors')">
            <span
              class="bg-surface-red-5 rounded-full size-1.5 shrink-0"
              role="img"
              :aria-label="t('logs.errors')"
            />
          </Tooltip>

          <span class="text-ink-gray-4 text-sm shrink-0">
            {{ relativeTime(log.last_modified, locale) }}
          </span>

          <span class="mt-1.5 w-full text-ink-gray-4 text-xs"
            >{{ formatBytes(log.size_bytes) }}</span
          >
        </button>
      </Scrollbar>
    </aside>

    <div class="flex flex-col flex-1 min-w-0 min-h-0 ">
      <!-- search logs for mobilevie -->
      <Combobox
        class="md:hidden mb-2"
        size="md"
        side="bottom"
        :placeholder="t('logs.selectFile')"
        :model-value="selectedFile"
        :options="fileOptions"
        @update:model-value="onFileSelect"
      >
        <template #prefix><span class="size-4 text-ink-gray-5 lucide-search" /></template>

        <template #item-label="{ item }">
          <div class="flex items-center gap-2">
            <span class="min-w-0 font-medium text-ink-gray-8 truncate">{{ item.label }}</span>

            <span
              v-if="item.errors"
              class="bg-surface-red-5 rounded-full size-1.5 shrink-0"
              role="img"
              :aria-label="t('logs.errors')"
            />

            <span class="ml-auto text-ink-gray-4 text-sm shrink-0">{{ item.time }}</span>
          </div>

          <div class="mt-0.5 text-ink-gray-4 text-sm">{{ item.size }}</div>
        </template>
      </Combobox>

      <EmptyState
        :bordered="false"
        icon="lucide-scroll-text"
        :title="t('logs.selectFile')"
        v-if="!selectedFile"
        :description="t('logs.benchOutput', { bench: benchName })"
        class="m-auto"
      />

      <!-- terminal output filters -->
      <template v-else>
        <div class="flex items-center gap-2 pb-2 shrink-0">
          <TextInput
            v-model="search"
            :placeholder="t('logs.searchLog')"
            :size="isMobile ? 'md' : 'sm'"
            class="flex-1 min-w-0"
            @keydown.enter.exact.prevent="gotoMatch(1)"
            @keydown.enter.shift.prevent="gotoMatch(-1)"
          />

          <template v-if="isSearching">
            <span class="text-ink-gray-5 text-xs tabular-nums"
              >{{ matchTotal ? activeMatch + 1 : 0 }}/{{ matchTotal }}</span
            >
            <Button
              class="-ms-1"
              icon="lucide-chevron-up"
              :size="isMobile ? 'md' : 'sm'"
              :label="t('logs.prevMatch')"
              :tooltip="t('logs.prevShortcut')"
              :disabled="!matchTotal"
              @click="gotoMatch(-1)"
            />
            <Button
              class="-ms-1"
              icon="lucide-chevron-down"
              :size="isMobile ? 'md' : 'sm'"
              :label="t('logs.nextMatch')"
              :tooltip="t('logs.nextShortcut')"
              :disabled="!matchTotal"
              @click="gotoMatch(1)"
            />
          </template>

          <Select
            side="bottom"
            v-model="linesCount"
            :size="isMobile ? 'md' : 'sm'"
            :disabled="liveMode"
            :options="[100, 200, 500, 1000].map((value) => ({ label: t('logs.lines', { count: value }), value }))"
          />

          <Button
            icon="lucide-refresh-cw"
            :size="isMobile ? 'md' : 'sm'"
            :label="t('tasks.refresh')"
            :tooltip="t('tasks.refresh')"
            :loading="contentLoading"
            :disabled="liveMode"
            @click="loadContent"
          />

          <Button
            :icon="liveMode ? 'lucide-square' : 'lucide-radio'"
            :theme="liveMode ? 'red' : 'gray'"
            :size="isMobile ? 'md' : 'sm'"
            :label="t(liveMode ? 'logs.stopLiveTail' : 'logs.liveTail')"
            :tooltip="t(liveMode ? 'logs.stopLiveTail' : 'logs.liveTail')"
            @click="toggleLive"
          />

          <Button
            :link="logsApi.downloadUrl(selectedFile)"
            icon="lucide-download"
            :size="isMobile ? 'md' : 'sm'"
            :label="t('logs.download')"
            :tooltip="t('logs.download')"
          />
        </div>

        <div v-if="contentError" class="p-4 font-mono text-ink-red-5 text-sm">
          {{ t('logs.error', { message: contentError }) }}
        </div>

        <LogView
          ref="terminal"
          :lines="visibleLines"
          :streaming="liveMode"
          fill
          wrap
          rounded
          :empty-text="t(contentLoading ? 'logs.loading' : 'logs.empty')"
        />

        <div v-if="rawLines.length" class="md:px-4 pt-2 text-ink-gray-4 text-xs shrink-0">
          {{ t('logs.linesInFile', { count: totalLineCount }) }}
          <template v-if="search.trim()">
            · {{ t('logs.matches', { count: matchTotal }) }}</template
          >
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
:deep(.log-match) {
  background: var(--surface-amber-3);
  color: var(--ink-gray-9);
  border-radius: 2px;
}
:deep(.log-match--active) {
  background: var(--surface-amber-5);
  box-shadow: 0 0 0 2px var(--surface-amber-5);
}
</style>
