<script setup lang="ts">
import { Alert, Button, Dialog, ErrorMessage, toast } from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { databaseApi } from '@/api/database'
import { formatBytes } from '@/utils/format'

interface BinlogFile {
  name: string
  size_bytes: number
}

interface Props {
  bytes: number
}

const { t } = useI18n()
const props = defineProps<Props>()
const emit = defineEmits<{ purged: [] }>()

const showThresholdBytes = 1024 ** 3
const minFilesToShow = 2

const dialogOpen = ref(false)
const loading = ref(false)
const purging = ref(false)
const loadError = ref('')
const purgeError = ref('')
const binlogs = ref<BinlogFile[]>([])
const binlogsLoaded = ref(false)

const show = computed(
  () =>
    props.bytes > showThresholdBytes &&
    binlogsLoaded.value &&
    binlogs.value.length > minFilesToShow,
)

// Files come oldest-first; the last one is the active file PURGE always keeps.
const keepFile = computed(() => binlogs.value.at(-1) ?? null)
const freedBytes = computed(() =>
  binlogs.value.slice(0, -1).reduce((total, file) => total + file.size_bytes, 0),
)
const canPurge = computed(() => binlogs.value.length > 1)

const loadBinlogs = async () => {
  loadError.value = ''
  loading.value = true

  try {
    const result = await databaseApi.binlogs.list()
    if (hasApiError(result)) throw new Error(apiErrorMessage(result, t('storage.binlogLoadFailed')))

    binlogs.value = Array.isArray(result) ? result : []
    binlogsLoaded.value = true
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : t('storage.binlogLoadFailed')
  } finally {
    loading.value = false
  }
}

const openDialog = () => {
  dialogOpen.value = true
  purgeError.value = ''
  loadBinlogs()
}

onMounted(loadBinlogs)

defineExpose({ openDialog })

const purge = async () => {
  if (!keepFile.value) return

  purging.value = true
  purgeError.value = ''

  try {
    const result = await databaseApi.binlogs.purge(keepFile.value.name)
    if (hasApiError(result))
      throw new Error(apiErrorMessage(result, t('storage.purgeFailed')))

    dialogOpen.value = false
    toast.success(t('storage.purged'))
    emit('purged')
  } catch (e) {
    purgeError.value = e instanceof Error ? e.message : t('storage.purgeFailed')
  } finally {
    purging.value = false
  }
}
</script>

<template>
  <Alert
    v-if="show"
    :title="t('storage.spaceWarning')"
    :dismissible="false"
    class="mt-4 !bg-surface-blue-1 border border-outline-gray-2"
  >
    <template #description>
      <p class="text-ink-gray-6 prose-sm">
        {{ t('storage.spaceDesc', { size: formatBytes(bytes) }) }}
      </p>
    </template>

    <template #footer>
      <Button theme="blue" class="col-span-2 ml-auto" @click="openDialog">{{ t('storage.purgeBinlogs') }}</Button>
    </template>
  </Alert>

  <Dialog v-model="dialogOpen" :title="t('storage.purgeQuestion')" size="sm">
    <p v-if="loading" class="text-ink-gray-6 text-sm">{{ t('storage.loadingBinlogs') }}</p>

    <template v-else-if="!loadError">
      <p v-if="!canPurge" class="text-ink-gray-7 text-p-base">
        {{ t('storage.onlyOne') }}
      </p>

      <p v-else class="text-ink-gray-7 text-p-base">
        {{ t('storage.purgeWarning', { size: formatBytes(freedBytes) }) }}
      </p>
    </template>

    <ErrorMessage v-if="loadError" :message="loadError" />
    <ErrorMessage v-if="purgeError" :message="purgeError" class="mt-3" />

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" @click="dialogOpen = false">{{ t('waf.cancel') }}</Button>
        <Button
          v-if="!loading && !loadError"
          variant="solid"
          :loading="purging"
          :disabled="!canPurge"
          @click="purge"
        >
          {{ t('storage.purge') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
