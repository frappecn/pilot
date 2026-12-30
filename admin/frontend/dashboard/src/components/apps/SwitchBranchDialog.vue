<script setup lang="ts">
import { Combobox } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { appsApi } from '@/api/apps'
import { apiErrorMessage } from '@/api/client'
import { gitApi } from '@/api/git'
import ActionDialog from '@/components/common/ActionDialog.vue'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

interface Props {
  app: { name: string; title: string; logo_url: string | null; branch: string; repo: string } | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { default: false })
const router = useRouter()
const { t } = useI18n()

const branches = ref<string[]>([])
const branch = ref('')
const loadingBranches = ref(false)
const switching = ref(false)
const error = ref('')

const options = computed(() =>
  branches.value
    .filter((name) => name !== props.app?.branch)
    .map((name) => ({ label: name, value: name })),
)

const loadBranches = async () => {
  if (!props.app?.repo) return
  branch.value = ''
  branches.value = []
  error.value = ''
  loadingBranches.value = true
  try {
    const data = await gitApi.branches(props.app.repo)
    if ('branches' in data) branches.value = data.branches
    else error.value = apiErrorMessage(data, t('app.listBranchesFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('app.listBranchesFailed'))
  } finally {
    loadingBranches.value = false
  }
}

watch(open, (isOpen) => isOpen && loadBranches())

const confirm = async () => {
  if (!props.app) return
  switching.value = true
  error.value = ''
  try {
    const data = await appsApi.switchBranch(props.app.name, branch.value)
    if (data.task_id) {
      open.value = false
      openTaskDetailPage(router, data.task_id)
    } else error.value = apiErrorMessage(data, t('app.switchFailed'))
  } catch (e) {
    error.value = errorMessage(e, t('app.switchFailed'))
  } finally {
    switching.value = false
  }
}
</script>

<template>
  <ActionDialog
    v-model:open="open"
    :title="t('app.switchBranch')"
    :error="error"
    :confirm-label="t('app.switchBranch')"
    :loading="switching"
    :disabled="!branch"
    @confirm="confirm"
  >
    <Combobox
      v-model="branch"
      :label="t('app.newBranch')"
      :description="t('app.branchWarning', { app: app?.title || '', branch: app?.branch || t('app.detached') })"
      :options="options"
      :placeholder="t(loadingBranches ? 'app.loadingBranches' : 'app.chooseBranch')"
      :disabled="loadingBranches"
    />
  </ActionDialog>
</template>
