<script setup lang="ts">
import { Button, Checkbox, Dialog, ErrorMessage, Select, TextInput } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { apiErrorMessage } from '@/api/client'
import { tasksApi } from '@/api/tasks'
import { errorMessage } from '@/utils/error'
import { openTaskDetailPage } from '@/utils/taskRoute'

const open = defineModel<boolean>('open')
const router = useRouter()
const { t } = useI18n()

const licenseOptions = [
  'mit',
  'agpl-3.0',
  'apache-2.0',
  'bsd-2-clause',
  'bsd-3-clause',
  'bsl-1.0',
  'cc0-1.0',
  'epl-2.0',
  'gpl-2.0',
  'gpl-3.0',
  'lgpl-2.1',
  'mpl-2.0',
  'unlicense',
].map((value) => ({ label: value, value }))

const name = ref('')
const title = ref('')
const description = ref('')
const publisher = ref('')
const email = ref('')
const license = ref('mit')
const branch = ref('develop')
const githubWorkflow = ref(false)

const loading = ref(false)
const error = ref('')

const appName = computed(() =>
  name.value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_'),
)
const titlePlaceholder = computed(() =>
  appName.value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase()),
)

const reset = () => {
  name.value = ''
  title.value = ''
  description.value = ''
  publisher.value = ''
  email.value = ''
  license.value = 'mit'
  branch.value = 'develop'
  githubWorkflow.value = false
  error.value = ''
}

watch(open, (isOpen) => {
  if (isOpen) reset()
})

const submit = async () => {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const result = await tasksApi.run('new-app', {
      name: appName.value,
      title: title.value.trim(),
      description: description.value.trim(),
      publisher: publisher.value.trim(),
      email: email.value.trim(),
      license: license.value,
      branch: branch.value.trim(),
      github_workflow: githubWorkflow.value,
    })
    if (!result.task_id) throw new Error(apiErrorMessage(result, t('appCreation.createFailed')))
    open.value = false
    openTaskDetailPage(router, result.task_id)
  } catch (caught) {
    error.value = errorMessage(caught, t('appCreation.createFailed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model="open" :title="t('appCreation.createTitle')" size="md">
    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <TextInput
        :label="t('appCreation.appName')"
        v-model="name"
        placeholder="people_ops"
        :description="appName && appName !== name.trim() ? t('appCreation.createdAs', { app: appName }) : ''"
        pattern="[A-Za-z][A-Za-z0-9_ -]*"
        required
      />

      <TextInput :label="t('appCreation.title')" v-model="title" :placeholder="titlePlaceholder || 'People Ops'" />

      <TextInput
        :label="t('appCreation.desc')"
        v-model="description"
        :placeholder="t('appCreation.descHint')"
        required
      />

      <div class="grid grid-cols-2 gap-4">
        <TextInput :label="t('appCreation.publisher')" v-model="publisher" required />
        <TextInput :label="t('appCreation.email')" type="email" v-model="email" required />
        <Select side="bottom" :label="t('appCreation.license')" v-model="license" :options="licenseOptions" />
        <TextInput :label="t('appCreation.initialBranch')" v-model="branch" />
      </div>

      <Checkbox v-model="githubWorkflow" :label="t('appCreation.githubWorkflow')" />

      <ErrorMessage v-if="error" :message="error" />

      <div class="flex justify-end gap-2 mt-2">
        <Button variant="subtle" @click="open = false">{{ t('sites.cancel') }}</Button>
        <Button type="submit" variant="solid" :loading="loading">{{ t('appCreation.create') }}</Button>
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
form:invalid button[type="submit"] {
  @apply opacity-50 pointer-events-none;
}
</style>
