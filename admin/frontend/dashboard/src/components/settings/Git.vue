<script setup lang="ts">
import {
  Alert,
  Button,
  Dialog,
  Dropdown,
  type DropdownItem,
  ErrorMessage,
  Spinner,
  TextInput,
  toast,
} from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { gitApi } from '@/api/git'
import GithubMark from '@/components/icons/GithubMark.vue'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import { GIT_SECTIONS } from '@/components/settings/sections'
import type { GitConnection } from '@/types/git'
import { errorMessage } from '@/utils/error'

const openSection = defineModel<{ id: string } | null>('openSection')
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const loading = ref(true)
const connecting = ref(false)
const redirecting = ref(false)
const verifying = ref(false)
const disconnecting = ref(false)
const showDisconnect = ref(false)
const error = ref('')
const status = ref<GitConnection | null>(null)
const username = ref('')
const token = ref('')

const viaCentral = computed(() => status.value?.auth_type === 'github_app')
const connected = computed(() =>
  Boolean(status.value?.connected && (viaCentral.value || status.value?.is_token_valid)),
)
const centralAvailable = computed(() => Boolean(status.value?.central?.available))
const centralError = computed(() => status.value?.central?.error ?? '')
const centralAccounts = computed(() => status.value?.central?.connections ?? [])
const showTokenForm = computed(() => openSection.value?.id === 'github-token')
const openTokenScreen = (id: 'github' | 'github-token') => {
  openSection.value = GIT_SECTIONS.find((section) => section.id === id) ?? null
}
const tokenFormVisible = computed(
  () => !viaCentral.value && (!centralAvailable.value || showTokenForm.value || connected.value),
)
const tokenHelpUrl = computed(
  () =>
    status.value?.providers?.github ||
    'https://github.com/settings/tokens/new?scopes=repo&description=Bench+CLI',
)

const load = async () => {
  loading.value = true
  try {
    status.value = await gitApi.status()
    if (status.value?.username && !viaCentral.value) username.value = status.value.username
  } finally {
    loading.value = false
  }
}

const connectViaCentral = async () => {
  redirecting.value = true
  error.value = ''
  try {
    const returnUrl = `${window.location.origin}${route.path}?github=connected`
    const result = await gitApi.connectViaCentral(returnUrl)
    if (hasApiError(result))
      throw new Error(apiErrorMessage(result, t('gitSettings.cloudFailed')))
    window.location.assign(result.url)
  } catch (e) {
    error.value = errorMessage(e, t('gitSettings.cloudFailed'))
    redirecting.value = false
  }
}

const verifyAndConnect = async () => {
  if (!token.value.trim()) {
    error.value = t('gitSettings.pasteToken')
    return
  }
  connecting.value = true
  error.value = ''
  try {
    const result = await gitApi.connect('github', token.value.trim(), username.value.trim())
    if (hasApiError(result)) {
      error.value = apiErrorMessage(result, t('gitSettings.verifyTokenFailed'))
    } else {
      token.value = ''
      status.value = { ...result, central: status.value?.central }
      toast.success(t('gitSettings.connectedAs', { username: result.username }))
      if (showTokenForm.value) openTokenScreen('github')
    }
  } catch (e) {
    error.value = errorMessage(e, t('gitSettings.verifyTokenFailed'))
  } finally {
    connecting.value = false
  }
}

const verifyConnection = async () => {
  verifying.value = true
  try {
    const result = await gitApi.repos()
    if (Array.isArray(result)) toast.success(t('gitSettings.verifyWorking'))
    else toast.error(apiErrorMessage(result, t('gitSettings.connectionFailed')))
  } catch (e) {
    toast.error(errorMessage(e, t('gitSettings.connectionFailed')))
  } finally {
    await load()
    verifying.value = false
  }
}

const disconnect = async () => {
  disconnecting.value = true
  try {
    const response = await gitApi.disconnect()
    if (!response.ok) {
      toast.error(apiErrorMessage(await response.json(), t('gitSettings.disconnectFailed')))
      return
    }
    username.value = ''
    await load()
  } finally {
    disconnecting.value = false
  }
}

const centralActions = computed<DropdownItem[]>(() => [
  { label: t('gitSettings.verifyConnection'), icon: 'lucide-circle-check', onClick: () => verifyConnection() },
  { label: t('gitSettings.manageRepos'), icon: 'lucide-settings-2', onClick: () => connectViaCentral() },
  {
    label: t('gitSettings.disconnect'),
    icon: 'lucide-unplug',
    theme: 'red',
    onClick: () => (showDisconnect.value = true),
  },
])
const confirmDisconnect = async () => {
  await disconnect()

  showDisconnect.value = false
}

onMounted(async () => {
  await load()
  if (route.query.github === 'connected') {
    if (viaCentral.value) toast.success(t('gitSettings.cloudConnected'))
    router.replace({ query: { ...route.query, github: undefined } })
  }
})
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else-if="viaCentral" class="space-y-6">
    <div class="flex justify-between items-start gap-3">
      <div>
        <p class="text-base-medium text-ink-gray-8">{{ t('gitSettings.connectedCloud') }}</p>
        <p class="text-ink-gray-5 text-p-sm">{{ t('gitSettings.readOnly') }}</p>
      </div>
      <Dropdown :options="centralActions" align="end">
        <template #default="{ open }">
          <Button
            :active="open"
            :loading="verifying || redirecting || disconnecting"
            icon="lucide-ellipsis"
            :label="t('gitSettings.actions')"
            :tooltip="t('gitSettings.actions')"
          />
        </template>
      </Dropdown>
    </div>

    <div v-for="account in centralAccounts" :key="account.account" class="space-y-1">
      <p class="text-sm-medium text-ink-gray-5">{{ account.account }}</p>
      <p v-if="!account.repositories.length" class="py-1.5 text-p-sm text-ink-gray-5">
        {{ t('gitSettings.noRepos') }}
      </p>
      <div
        v-for="repository in account.repositories"
        :key="repository"
        class="flex items-center gap-2 py-1.5 text-base text-ink-gray-8"
      >
        <span class="size-4 text-ink-gray-5 lucide-book-marked" aria-hidden="true" />
        {{ repository.slice(account.account.length + 1) }}
      </div>
    </div>
    <ErrorMessage v-if="error" :message="error" />
  </div>

  <div v-else class="space-y-6">
    <Alert
      v-if="centralError"
      theme="amber"
      :title="t('gitSettings.cloudUnreachable')"
      :dismissible="false"
    >
      <template #description>
        <p class="text-ink-gray-6 text-p-sm">{{ t('gitSettings.tokenFallback') }}</p>
      </template>
    </Alert>

    <Alert
      v-if="!connected && !showTokenForm"
      theme="blue"
      :title="t('appCreation.connectGithub')"
      :dismissible="false"
    >
      <template #description>
        <p class="text-ink-gray-6 text-p-sm">{{ t('gitSettings.connectDesc') }}</p>
      </template>
    </Alert>

    <div
      v-if="connected"
      class="flex items-center gap-3 p-4 border border-outline-gray-3 border-dashed rounded-7"
    >
      <span class="place-items-center grid bg-surface-gray-2 rounded-full size-10 shrink-0">
        <GithubMark class="size-5 text-ink-gray-8" />
      </span>

      <div class="flex flex-col flex-1 gap-0.5 min-w-0">
        <p class="flex items-center gap-2 text-base-semibold text-ink-gray-8">
          {{ username }}
          <span class="flex items-center gap-1.5 text-ink-gray-6 text-sm">
            <span class="bg-surface-green-5 rounded-full size-1.5" />
            {{ t('gitSettings.connected') }}
          </span>
        </p>

        <p class="text-ink-gray-5 text-p-sm">
          {{ t('gitSettings.tokenPreview', { suffix: status?.token_preview?.slice(-4) }) }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <Button
          :label="t('gitSettings.verify')"
          icon-left="lucide-badge-check"
          :loading="verifying"
          @click="verifyConnection"
        />

        <Button
          :label="t('gitSettings.disconnect')"
          theme="red"
          icon-left="lucide-unplug"
          :loading="disconnecting"
          @click="showDisconnect = true"
        />
      </div>
    </div>

    <div v-if="connected || tokenFormVisible" class="flex flex-col">
      <div v-if="tokenFormVisible" class="space-y-4">
        <TextInput :label="t('gitSettings.username')" v-model="username" placeholder="octocat" />

        <TextInput
          :label="t('settingsNav.github-token')"
          required
          type="password"
          autocomplete="new-password"
          v-model="token"
          :placeholder="connected ? status?.token_preview : 'ghp_…'"
          @keydown.enter="verifyAndConnect"
        />

        <div class="flex justify-between items-center gap-3">
          <a
            :href="tokenHelpUrl"
            target="_blank"
            rel="noopener"
            class="inline-flex items-center gap-0.5 text-p-sm text-ink-gray-5 hover:text-ink-gray-8"
          >
            {{ t('gitSettings.tokenScope') }}
            <span class="size-3 lucide-arrow-up-right" aria-hidden="true" />
          </a>

          <Button
            variant="solid"
            :label="t(connected ? 'gitSettings.saveToken' : 'gitSettings.connect')"
            :loading="connecting"
            :disabled="!token.trim()"
            @click="verifyAndConnect"
          />
        </div>
      </div>
    </div>

    <div
      v-if="centralAvailable && !showTokenForm"
      class="-mx-3 inset-dividers"
    >
      <SettingsRow
        :label="t('gitSettings.cloudConnect')"
        :description="
          connected
            ? t('gitSettings.replaceToken')
            : t('gitSettings.cloudConnectDesc')
        "
      >
        <Button :loading="redirecting" @click="connectViaCentral">
          {{ t(connected ? 'gitSettings.switch' : 'gitSettings.connect') }}
        </Button>
      </SettingsRow>
      <SettingsRow
        v-if="!connected"
        :label="t('gitSettings.useToken')"
        :description="t('gitSettings.storeToken')"
      >
        <Button @click="openTokenScreen('github-token')">{{ t('gitSettings.connect') }}</Button>
      </SettingsRow>
    </div>

    <ErrorMessage v-if="error" :message="error" />
  </div>

  <Dialog v-model="showDisconnect" :title="t('gitSettings.disconnectTitle')" size="sm">
    <p class="text-ink-gray-7 text-p-base">
      {{ t('gitSettings.disconnectWarning') }}
    </p>

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" :label="t('sites.cancel')" @click="showDisconnect = false" />

        <Button
          variant="solid"
          theme="red"
          :label="t('gitSettings.disconnect')"
          :loading="disconnecting"
          @click="confirmDisconnect"
        />
      </div>
    </template>
  </Dialog>
</template>
