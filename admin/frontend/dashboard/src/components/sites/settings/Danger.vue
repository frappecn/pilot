<script setup lang="ts">
import { Button, Checkbox, TextInput } from 'frappe-ui'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/api/client'
import { sitesApi } from '@/api/sites'
import ActionDialog from '@/components/common/ActionDialog.vue'
import RestoreSiteDialog from '@/components/sites/RestoreSiteDialog.vue'
import SettingsCard from '@/components/sites/settings/SettingsCard.vue'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface Props {
  siteName: string
}

const props = defineProps<Props>()
const { t } = useI18n()

const siteSubject = computed(() => ({
  label: props.siteName,
  description: t('siteSettings.subject'),
  icon: 'lucide-globe',
}))

const router = useRouter()
const route = useRoute()

const showMigrate = ref(false)
const migrating = ref(false)
const migrateError = ref('')

const confirmMigrate = async () => {
  migrating.value = true
  migrateError.value = ''
  try {
    const data = await sitesApi.migrate(props.siteName)
    if (data.operation_id) {
      showMigrate.value = false
      router.push({ name: 'UpdateDetail', params: { operationId: data.operation_id } })
    } else migrateError.value = apiErrorMessage(data, t('siteSettings.migrateFailed'))
  } catch (e) {
    migrateError.value = errorMessage(e, t('siteSettings.migrateFailed'))
  } finally {
    migrating.value = false
  }
}

const DangerActions = [
  {
    key: 'rename',
    label: 'siteSettings.renameSite',
    buttonLabel: 'siteSettings.rename',
    description: 'siteSettings.renameDesc',
    action: () => {
      newName.value = ''
      keepOldHostname.value = true
      renameError.value = ''
      showRename.value = true
    },
  },
  {
    key: 'migrate',
    label: 'siteSettings.migrateSite',
    buttonLabel: 'siteSettings.migrate',
    description: 'siteSettings.migrateDesc',
    action: () => {
      migrateError.value = ''
      showMigrate.value = true
    },
  },
  {
    key: 'restore',
    label: 'siteSettings.restoreSite',
    buttonLabel: 'backup.restore',
    description: 'siteSettings.restoreDesc',
    action: () => {
      showRestore.value = true
    },
  },
  {
    key: 'reset',
    label: 'siteSettings.resetSite',
    buttonLabel: 'siteSettings.reset',
    description: 'siteSettings.resetDesc',
    action: () => {
      confirmName.value = ''
      resetError.value = ''
      showReset.value = true
    },
  },
  {
    key: 'drop',
    label: 'siteSettings.dropSite',
    buttonLabel: 'siteSettings.drop',
    description: 'siteSettings.dropDesc',
    action: () => {
      confirmName.value = ''
      dropError.value = ''
      takeBackup.value = true
      showDrop.value = true
    },
  },
]

const deletesData = ['reset', 'drop']
const keepsData = ['rename']

const buttonStyle = (key: string) =>
  keepsData.includes(key) ? {} : { theme: 'red' as const, variant: 'subtle' as const }

const dangerGroups = [
  {
    title: 'siteSettings.advanced',
    actions: DangerActions.filter((action) => !deletesData.includes(action.key)),
  },
  {
    title: 'siteSettings.deletesData',
    actions: DangerActions.filter((action) => deletesData.includes(action.key)),
  },
]

// The Restore dialog keeps its tab in ?restore=, so a reload opens it again.
const showRestore = ref(Boolean(route.query.restore))

const showRename = ref(false)
const renaming = ref(false)
const renameError = ref('')
const newName = ref('')
const keepOldHostname = ref(true)

const confirmRename = async () => {
  renaming.value = true
  renameError.value = ''
  try {
    const data = await sitesApi.rename(props.siteName, newName.value.trim(), keepOldHostname.value)
    if (data.task_id) {
      showRename.value = false
      openTaskDetailPage(router, data.task_id)
    } else renameError.value = apiErrorMessage(data, t('siteSettings.renameFailed'))
  } catch (e) {
    renameError.value = errorMessage(e, t('siteSettings.renameFailed'))
  } finally {
    renaming.value = false
  }
}

const confirmName = ref('')

const showReset = ref(false)
const resetting = ref(false)
const resetError = ref('')

const confirmReset = async () => {
  resetting.value = true
  resetError.value = ''
  try {
    const data = await sitesApi.reinstall(props.siteName)
    if (data.task_id) {
      showReset.value = false
      openTaskDetailPage(router, data.task_id)
    } else resetError.value = apiErrorMessage(data, t('siteSettings.resetFailed'))
  } catch (e) {
    resetError.value = errorMessage(e, t('siteSettings.resetFailed'))
  } finally {
    resetting.value = false
  }
}

const showDrop = ref(false)
const dropping = ref(false)
const dropError = ref('')
const takeBackup = ref(true)

const confirmDrop = async () => {
  dropping.value = true
  dropError.value = ''
  try {
    const data = await sitesApi.drop(props.siteName, { noBackup: !takeBackup.value })
    if (data.task_id) {
      showDrop.value = false
      openTaskDetailPage(router, data.task_id)
    } else {
      dropError.value = apiErrorMessage(data, t('siteSettings.dropFailed'))
      dropping.value = false
    }
  } catch (e) {
    dropError.value = errorMessage(e, t('siteSettings.dropFailed'))
    dropping.value = false
  }
}
</script>

<template>
  <SettingsCard v-for="group in dangerGroups" :key="group.title" :title="t(group.title)">
    <div
      v-for="d in group.actions"
      :key="d.key"
      class="flex justify-between items-center gap-x-2.5 py-4"
    >
      <div class="flex flex-col gap-0.5 min-w-0">
        <p class="font-medium text-ink-gray-8">{{ t(d.label) }}</p>

        <p class="text-ink-gray-6 text-p-sm line-clamp-2 sm:line-clamp-none">
          {{ t(d.description, { site: siteName }) }}
        </p>
      </div>

      <Button v-bind="buttonStyle(d.key)" class="ml-4 shrink-0" @click="d.action">
        {{ t(d.buttonLabel || d.label) }}
      </Button>
    </div>
  </SettingsCard>

  <ActionDialog
    v-model:open="showMigrate"
    :title="t('siteSettings.migrateTitle')"
    :error="migrateError"
    :confirm-label="t('siteSettings.migrate')"
    confirm-theme="red"
    :loading="migrating"
    @confirm="confirmMigrate"
  >
    <p class="text-ink-gray-6 text-p-sm">{{ t('siteSettings.migrateWarning') }}</p>
  </ActionDialog>

  <RestoreSiteDialog v-model:open="showRestore" :site-name="siteName" />

  <ActionDialog
    v-model:open="showRename"
    :title="t('siteSettings.renameSite')"
    :error="renameError"
    :confirm-label="t('siteSettings.rename')"
    :loading="renaming"
    :disabled="!newName.trim() || newName.trim() === siteName"
    @confirm="confirmRename"
  >
    <TextInput
      v-model="newName"
      :label="t('siteSettings.newName')"
      :description="t('siteSettings.renameWarning')"
      placeholder="prod.example.com"
    />

    <Checkbox v-model="keepOldHostname" :label="t('siteSettings.keepOld', { site: siteName })" />
  </ActionDialog>

  <ActionDialog
    v-model:open="showReset"
    :title="t('siteSettings.resetSite')"
    :subject="siteSubject"
    :warning="{
      title: t('app.irreversible'),
      message: t('siteSettings.resetWarning'),
    }"
    :error="resetError"
    :confirm-label="t('siteSettings.resetSite')"
    confirm-theme="red"
    :loading="resetting"
    :disabled="confirmName !== siteName"
    @confirm="confirmReset"
  >
    <template #after-warning>
      <TextInput
        v-model="confirmName"
        :placeholder="siteName"
        :label="t('siteSettings.confirmName')"
        class="w-full"
      />
    </template>
  </ActionDialog>

  <ActionDialog
    v-model:open="showDrop"
    :title="t('siteSettings.dropSite')"
    :subject="siteSubject"
    :warning="{
      title: t('app.irreversible'),
      message: t('siteSettings.dropWarning'),
    }"
    :error="dropError"
    :confirm-label="t('siteSettings.dropSite')"
    confirm-theme="red"
    :loading="dropping"
    :disabled="confirmName !== siteName"
    @confirm="confirmDrop"
  >
    <template #after-warning>
      <TextInput
        v-model="confirmName"
        :placeholder="siteName"
        :label="t('siteSettings.confirmName')"
        class="w-full"
      />

      <Checkbox v-model="takeBackup" :label="t('siteSettings.takeBackup')" />
    </template>
  </ActionDialog>
</template>
