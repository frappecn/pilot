<script setup lang="ts">
import {
  Alert,
  Button,
  Combobox,
  ErrorMessage,
  Spinner,
  Textarea,
  TextInput,
  toast,
} from 'frappe-ui'
import { computed, h, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiErrorMessage, hasApiError } from '@/api/client'
import { settingsApi } from '@/api/settings'
import ProviderLogo from '@/components/icons/ProviderLogo.vue'
import type { LLMProviderOption } from '@/types/settings'
import { errorMessage } from '@/utils/error'

const { t } = useI18n()
const loading = ref(true)
const saving = ref(false)
const disconnecting = ref(false)
const modelsLoading = ref(false)
const error = ref('')
const provider = ref('')
const model = ref('')
const apiKey = ref('')
const maxTokens = ref(4096)
const apiBase = ref('')
const systemPrompt = ref('')
const apiKeySet = ref(false)
const providers = ref<LLMProviderOption[]>([])
const models = ref<string[]>([])
const modelsError = ref('')

const connected = computed(() => Boolean(provider.value && apiKeySet.value))
const selectedProvider = computed(() => providers.value.find((p) => p.value === provider.value))
const providerLabel = computed(() => selectedProvider.value?.label || provider.value)
const needsApiBase = computed(() => Boolean(selectedProvider.value?.requires_api_base))
const freeTextModel = computed(() => Boolean(selectedProvider.value?.free_text_model))
const modelsNeedApiKey = computed(() => Boolean(selectedProvider.value?.models_need_api_key))
const hasApiKey = computed(() => Boolean(apiKey.value.trim() || apiKeySet.value))

const providerOptions = computed(() =>
  providers.value.map((p) => ({
    label: p.label,
    value: p.value,
    icon: () => h(ProviderLogo, { provider: p.value }),
  })),
)
const modelOptions = computed(() => models.value.map((m) => ({ label: m, value: m })))
const hasApiBase = computed(() => Boolean(apiBase.value.trim()))
const apiBaseError = computed(() => {
  if (!provider.value || !needsApiBase.value || hasApiBase.value) return ''
  return t('llmSettings.apiBaseError', { provider: providerLabel.value, example: 'http://your-host:8000/v1' })
})

// Connect stays dead until every required field is filled.
const canSave = computed(
  () =>
    Boolean(provider.value) &&
    Boolean(model.value.trim()) &&
    hasApiKey.value &&
    (!needsApiBase.value || hasApiBase.value),
)

const modelPlaceholder = computed(() => {
  if (!provider.value) return t('llmSettings.selectProvider')
  if (needsApiBase.value && !hasApiBase.value) return t('llmSettings.enterBase')
  if (!models.value.length && !hasApiKey.value) return t('llmSettings.enterKey')
  return t('llmSettings.searchModels')
})
// An empty picklist with no key entered is a missing key - say so.
const modelsHint = computed(() => {
  if (!provider.value || modelsLoading.value || models.value.length) return ''
  if (needsApiBase.value && !hasApiBase.value) return ''
  if (hasApiKey.value) return ''
  return t('llmSettings.keyHint', { provider: providerLabel.value })
})

const fetchModels = async (providerValue: string) => {
  models.value = []
  modelsError.value = ''
  if (!providerValue || freeTextModel.value) return
  // The key is sent along; the backend falls back to the saved one.
  if (modelsNeedApiKey.value && !hasApiKey.value) return
  if (needsApiBase.value && !hasApiBase.value) return
  modelsLoading.value = true
  try {
    const result = await settingsApi.llmModels(
      providerValue,
      apiKey.value.trim(),
      apiBase.value.trim(),
    )
    if (hasApiError(result)) modelsError.value = apiErrorMessage(result, t('llmSettings.loadFailed'))
    else models.value = result || []
  } catch (e) {
    modelsError.value = errorMessage(e, t('llmSettings.loadFailed'))
  } finally {
    modelsLoading.value = false
  }
}

const onProviderSelect = (value: unknown) => {
  provider.value = typeof value === 'string' ? value : ''
  model.value = ''
  fetchModels(provider.value)
}

// A key-gated provider can only list models once a key exists, so reload when it settles.
let apiKeyDebounce: ReturnType<typeof setTimeout> | undefined
watch([apiKey, apiBase], () => {
  if (!modelsNeedApiKey.value || !provider.value) return
  clearTimeout(apiKeyDebounce)
  apiKeyDebounce = setTimeout(() => fetchModels(provider.value), 600)
})

const load = async () => {
  loading.value = true
  try {
    const data = await settingsApi.get()
    providers.value = data.llm_providers || []
    const llm = data.llm || {}
    provider.value = llm.provider || ''
    model.value = llm.model || ''
    maxTokens.value = llm.max_tokens || 4096
    systemPrompt.value = llm.system_prompt || ''
    apiBase.value = llm.api_base || ''
    apiKeySet.value = !!llm.api_key_set
    if (provider.value) await fetchModels(provider.value)
  } finally {
    loading.value = false
  }
}

const save = async () => {
  saving.value = true
  error.value = ''
  try {
    await settingsApi.update({
      llm: {
        provider: provider.value,
        api_key: apiKey.value.trim(),
        model: model.value.trim(),
        max_tokens: Number(maxTokens.value) || 4096,
        api_base: apiBase.value.trim(),
        system_prompt: systemPrompt.value,
      },
    })
    apiKey.value = ''
    toast.success(t('llmSettings.saved'))
    await load()
  } catch (e) {
    error.value = errorMessage(e, t('llmSettings.saveFailed'))
  } finally {
    saving.value = false
  }
}

const disconnect = async () => {
  disconnecting.value = true
  try {
    await settingsApi.update({ llm: { disconnect: true } })
    provider.value = ''
    model.value = ''
    apiKey.value = ''
    maxTokens.value = 4096
    apiBase.value = ''
    systemPrompt.value = ''
    apiKeySet.value = false
    models.value = []
    modelsError.value = ''
    toast.success(t('llmSettings.disconnected'))
  } catch (e) {
    toast.error(errorMessage(e, t('llmSettings.disconnectFailed')))
  } finally {
    disconnecting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="space-y-6">
    <Alert
      v-if="!connected"
      theme="blue"
      :title="t('llmSettings.why')"
      :dismissible="false"
    >
      <template #description>
        <p class="text-ink-gray-6 text-p-sm">
          {{ t('llmSettings.whyDesc') }}
        </p>
      </template>
    </Alert>

    <div
      v-if="connected"
      class="flex sm:flex-row flex-col sm:justify-between sm:items-center gap-3"
    >
      <div>
        <p class="text-base-medium text-ink-gray-8">{{ t('llmSettings.connected', { provider: providerLabel }) }}</p>
        <p class="text-ink-gray-5 text-p-sm">{{ t('llmSettings.modelSummary', { model: model || '—' }) }}</p>
      </div>

      <Button theme="red" :loading="disconnecting" @click="disconnect">{{ t('llmSettings.disconnect') }}</Button>
    </div>

    <div class="space-y-4">
      <div class="gap-4 grid sm:grid-cols-2">
        <Combobox
          :label="t('llmSettings.provider')"
          required
          :options="providerOptions"
          :model-value="provider"
          :placeholder="t('llmSettings.searchProviders')"
          @update:model-value="onProviderSelect"
        />

        <TextInput
          :label="t('llmSettings.apiKey')"
          required
          type="password"
          autocomplete="new-password"
          v-model="apiKey"
          :placeholder="apiKeySet ? '********' : t('llmSettings.providerKey')"
        />
      </div>

      <div v-if="needsApiBase" class="space-y-1.5">
        <TextInput
          :label="t('llmSettings.apiBase')"
          required
          v-model="apiBase"
          placeholder="http://your-host:8000/v1"
        />
        <p v-if="apiBaseError" class="text-ink-red-5 text-p-sm">{{ apiBaseError }}</p>
      </div>

      <TextInput
        v-if="freeTextModel"
        :label="t('llmSettings.model')"
        required
        v-model="model"
        :placeholder="t('llmSettings.servedModel')"
      />
      <div v-else class="space-y-1.5">
        <Combobox
          :label="t('llmSettings.model')"
          required
          :options="modelOptions"
          :model-value="model"
          :loading="modelsLoading"
          :placeholder="modelPlaceholder"
          @update:model-value="(value) => (model = typeof value === 'string' ? value : '')"
        />
        <p v-if="modelsError" class="text-ink-red-5 text-p-sm">{{ modelsError }}</p>
        <p v-else-if="modelsHint" class="text-ink-gray-5 text-p-sm">{{ modelsHint }}</p>
      </div>

      <Textarea
        :label="t('llmSettings.systemPrompt')"
        v-model="systemPrompt"
        :rows="6"
        :placeholder="t('llmSettings.systemPromptHint')"
      />

      <div class="gap-4 grid sm:grid-cols-2">
        <TextInput
          v-if="!needsApiBase"
          :label="t('llmSettings.apiBase')"
          v-model="apiBase"
          :placeholder="t('llmSettings.baseDefault')"
        />

        <TextInput :label="t('llmSettings.maxTokens')" type="number" v-model="maxTokens" placeholder="4096" />
      </div>

      <ErrorMessage v-if="error" :message="error" />
      <div class="flex justify-end">
        <Button variant="solid" :loading="saving" :disabled="!canSave" @click="save">
          {{ t(connected ? 'llmSettings.update' : 'llmSettings.connect') }}
        </Button>
      </div>
    </div>
  </div>
</template>
