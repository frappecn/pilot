<script setup lang="ts">
import { Combobox, Select, Textarea, TextInput } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ActionDialog from '@/components/common/ActionDialog.vue'
import { errorMessage } from '@/utils/error'
import {
  CONFIG_TYPES,
  type ConfigKey,
  type ConfigType,
  castConfigValue,
  formatConfigValue,
  inferConfigType,
  SECRET_MASK,
} from '@/utils/siteConfig'
import siteConfigKeys from '@/utils/siteConfigKeys.json'

type Config = Record<string, unknown>

const CUSTOM_KEY = '__custom__'
const KNOWN_KEYS = siteConfigKeys as ConfigKey[]
const { t, te } = useI18n()
const title = (item: ConfigKey) => t(`configTitles.${item.key}`, item.title)
const TYPE_OPTIONS = computed(() => CONFIG_TYPES.map((type) => ({ label: t(`config.${type}`), value: type })))
// Whether a value is write-only follows from its key name, so a custom key cannot pick it.
const CUSTOM_TYPE_OPTIONS = computed(() => TYPE_OPTIONS.value.filter((option) => option.value !== 'Password'))
const BOOLEAN_OPTIONS = computed(() => [
  { label: t('config.true'), value: 'true' },
  { label: t('config.false'), value: 'false' },
])

const props = defineProps<{
  config: Config
  editKey: string | null
  hiddenKeys: string[]
  save: (patch: Config) => Promise<unknown>
  reload: () => Promise<unknown>
}>()

const open = defineModel<boolean>({ required: true })

const choice = ref('')
const key = ref('')
const customType = ref<ConfigType>('String')
const value = ref('')
const saving = ref(false)
const error = ref('')

const isNew = computed(() => props.editKey === null)
const known = computed(() => KNOWN_KEYS.find((item) => item.key === key.value.trim()))
const isSecret = computed(() => !isNew.value && props.config[props.editKey ?? ''] === SECRET_MASK)
const isTypeFixed = computed(() => Boolean(known.value) || isSecret.value)
const type = computed(() => known.value?.type ?? (isSecret.value ? 'Password' : customType.value))
const inputType = computed(() => {
  if (type.value === 'Number') return 'number'
  return type.value === 'Password' ? 'password' : 'text'
})

const valueHint = computed(() =>
  [
    known.value?.description && (te(`configDescriptions.${known.value.key}`, 'en') ? t(`configDescriptions.${known.value.key}`, { site: '{site}' }) : known.value.description),
    type.value === 'Password' && t('config.writeOnly'),
  ]
    .filter(Boolean)
    .join(' '),
)

const keyOptions = computed(() => [
  ...KNOWN_KEYS.filter(
    (item) => !(item.key in props.config) && !props.hiddenKeys.includes(item.key),
  ).map((item) => ({
    label: title(item),
    value: item.key,
    description: item.key,
  })),
  { label: t('config.custom'), value: CUSTOM_KEY, icon: 'lucide-plus' },
])

const reset = () => {
  error.value = ''
  key.value = props.editKey ?? ''
  if (props.editKey === null) {
    choice.value = ''
    customType.value = 'String'
    value.value = ''
    return
  }
  const current = props.config[props.editKey]
  customType.value = inferConfigType(current)
  choice.value = known.value ? props.editKey : CUSTOM_KEY
  value.value = isSecret.value ? '' : formatConfigValue(current, type.value)
}

watch(open, (isOpen) => isOpen && reset())

const choose = (selected: unknown) => {
  choice.value = String(selected ?? '')
  key.value = choice.value === CUSTOM_KEY ? '' : choice.value
  customType.value = 'String'
  value.value = ''
  error.value = ''
}

const submit = async () => {
  const name = key.value.trim()
  if (!name) {
    error.value = t('config.keyRequired')
    return
  }
  if (isNew.value && name in props.config) {
    error.value = t('config.keyExists')
    return
  }
  saving.value = true
  error.value = ''
  try {
    await props.save({ [name]: castConfigValue(String(value.value), type.value, t) })
    await props.reload()
    open.value = false
  } catch (e) {
    error.value = errorMessage(e, t('config.saveFailed'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <ActionDialog
    v-model:open="open"
    :title="isNew ? t('config.add') : t('config.editTitle', { name: known ? title(known) : editKey })"
    size="xl"
    :error="error"
    :confirm-label="t('sites.save')"
    :loading="saving"
    :disabled="!choice"
    @confirm="submit"
  >
    <Combobox
      v-if="isNew"
      :label="t('config.name')"
      :options="keyOptions"
      :model-value="choice"
      :placeholder="t('config.search')"
      @update:model-value="choose"
    />

    <template v-if="choice">
      <TextInput
        :label="t('config.key')"
        v-model="key"
        placeholder="config_key"
        :disabled="choice !== CUSTOM_KEY || !isNew"
      />

      <Select
        side="bottom"
        :label="t('config.type')"
        :model-value="type"
        :options="isTypeFixed ? TYPE_OPTIONS : CUSTOM_TYPE_OPTIONS"
        :disabled="isTypeFixed"
        @update:model-value="(selected) => (customType = selected as ConfigType)"
      />

      <Select
        v-if="type === 'Boolean'"
        side="bottom"
        :label="t('config.value')"
        :description="valueHint"
        v-model="value"
        :options="BOOLEAN_OPTIONS"
        :placeholder="t('config.chooseValue')"
      />

      <Textarea
        v-else-if="type === 'JSON'"
        :label="t('config.value')"
        :description="valueHint"
        v-model="value"
        :rows="4"
        placeholder='{"key": "value"}'
      />

      <TextInput
        v-else
        :label="t('config.value')"
        :description="valueHint"
        v-model="value"
        :type="inputType"
        :placeholder="type === 'Password' ? t('config.newSecret') : ''"
      />
    </template>
  </ActionDialog>
</template>
