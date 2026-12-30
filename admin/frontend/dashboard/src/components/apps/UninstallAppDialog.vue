<script setup lang="ts">
import { Radio, RadioGroup } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/api/client'
import { sitesApi } from '@/api/sites'
import ActionDialog from '@/components/common/ActionDialog.vue'
import type { SiteResource } from '@/types/sites'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface AppRef {
  name: string
  title?: string
  label?: string
  description?: string
  logo_url?: string | null
  // The site lists the app but the bench lacks it, so only the listing is removed.
  missing?: boolean
}

interface Props {
  app?: AppRef | null
  siteName?: string
  sites?: SiteResource[]
  // Only marketplace apps can be disabled - a disabled app is re-enabled by
  // installing it again, which needs the app to still be in the catalog.
  canDisable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  app: null,
  siteName: '',
  sites: () => [],
  canDisable: false,
})
const open = defineModel<boolean>('open')
const emit = defineEmits(['disabled'])
const router = useRouter()
const { t } = useI18n()

const mode = ref('uninstall')
const working = ref(false)
const error = ref('')

const appLabel = computed(() => props.app?.title || props.app?.name || '')
const appName = computed(() => props.app?.name ?? '')

const selectedSite = ref('')
const sitesWithApp = computed(() =>
  props.sites.filter((site) => site.active_apps?.includes(appName.value)),
)
const targetSite = computed(() => props.siteName || selectedSite.value)

const uninstallWarning = computed(() =>
  props.app?.missing
    ? {
        title: t('app.listingOnly'),
        message: t('app.listingWarning', { site: targetSite.value, app: appLabel.value }),
      }
    : {
        title: t('app.irreversible'),
        message: t('app.dropWarning', { app: appLabel.value, site: targetSite.value || t('app.theSite') }),
      },
)

const title = computed(() => {
  if (!props.siteName) return t('app.uninstallTitle', { app: appLabel.value })

  return t(props.canDisable ? 'app.removeTitle' : 'app.uninstallTitle', { app: appLabel.value })
})

const options = computed(() => [
  {
    value: 'disable',
    label: t('app.disable'),
    icon: 'lucide-circle-slash',
    description: t('app.disableDescription'),
  },
  {
    value: 'uninstall',
    label: t('app.uninstall'),
    icon: 'lucide-trash-2',
    description: t('app.uninstallDescription'),
  },
])

watch(open, (isOpen) => {
  if (!isOpen) return
  error.value = ''
  mode.value = props.canDisable ? 'disable' : 'uninstall'
  selectedSite.value = sitesWithApp.value.length === 1 ? sitesWithApp.value[0].name : ''
})

const confirmRemoval = async () => {
  if (!props.app || !targetSite.value || working.value) return
  error.value = ''
  working.value = true
  try {
    if (mode.value === 'disable') await disableApp()
    else await uninstallApp()
  } catch (caught) {
    error.value = errorMessage(caught, t('app.removeFailed'))
  } finally {
    working.value = false
  }
}

const disableApp = async () => {
  const result = await sitesApi.apps.remove(targetSite.value, appName.value, { mode: 'disable' })
  if (!('disabled' in result)) throw new Error(apiErrorMessage(result, t('app.disableFailed')))
  open.value = false
  emit('disabled', appName.value)
}

const uninstallApp = async () => {
  const result = await sitesApi.apps.remove(targetSite.value, appName.value)
  if ('disabled' in result || !result.task_id)
    throw new Error(apiErrorMessage(result, t('app.uninstallFailed')))
  open.value = false
  openTaskDetailPage(router, result.task_id)
}
</script>

<template>
  <ActionDialog
    v-model:open="open"
    :title="title"
    :warning="canDisable ? null : uninstallWarning"
    :error="error"
    :confirm-label="t(mode === 'disable' ? 'app.disable' : 'app.uninstall')"
    :confirm-theme="mode === 'disable' ? 'gray' : 'red'"
    :loading="working"
    :disabled="!targetSite"
    @confirm="confirmRemoval"
  >
    <RadioGroup v-if="!siteName" v-model="selectedSite" :label="t('app.fromSite')" padded size="md">
      <Radio v-for="site in sitesWithApp" :key="site.name" :value="site.name" :label="site.name" />
    </RadioGroup>

    <RadioGroup v-if="canDisable" v-model="mode" padded size="sm" class="-mx-3 -mt-2">
      <Radio
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        :label="option.label"
        :description="option.description"
        class="px-3 py-2"
      />
    </RadioGroup>
  </ActionDialog>
</template>
