<script setup lang="ts">
import {
  Button,
  ErrorMessage,
  FormLabel,
  Select,
  Spinner,
  TabButtons,
  Textarea,
  TextInput,
  toast,
} from 'frappe-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { settingsApi } from '@/api/settings'
import SettingsSwitch from '@/components/settings/SettingsSwitch.vue'
import WafCustomRules from '@/components/settings/WafCustomRules.vue'
import { useUnsavedChanges } from '@/composables/common/useUnsavedChanges'
import type { WafRuleSettings } from '@/types/settings'
import { errorMessage } from '@/utils/error'
import { ruleProblem } from '@/utils/wafRules'

// "Paused" leaves the module loaded and idle; the Enable switch drops it from
// the server config. The stored value stays "Off" - only the label differs.
const { t, te } = useI18n()
const ACTION_OPTIONS = computed(() => [
  { label: t('waf.paused'), value: 'Off' },
  { label: t('waf.logOnly'), value: 'DetectionOnly' },
  { label: t('waf.block'), value: 'On' },
])
const SENSITIVITY_OPTIONS = computed(() => [
  { label: t('waf.low'), value: 1 },
  { label: t('waf.medium'), value: 2 },
  { label: t('waf.high'), value: 3 },
  { label: t('waf.veryHigh'), value: 4 },
])
const ACTION_HINTS = computed<Record<string, string>>(() => ({
  Off: t('waf.hintOff'),
  On: t('waf.hintOn'),
}))

const loading = ref(true)
const saving = ref(false)
const error = ref('')

const enabled = ref(false)
const installed = ref(false)
const production = ref(true)
const mode = ref('DetectionOnly')
const paranoia = ref(1)
const inboundThreshold = ref(5)
const bodyLimit = ref('50m')
const inspectResponses = ref(false)
const exclusionsText = ref('')
const exemptPathsText = ref('')
const customRules = ref<WafRuleSettings[]>([])
const ruleFields = ref<string[]>([])
const ruleOperators = ref<string[]>([])
const ruleActions = ref<string[]>([])

const sensitivityHint = computed(() => {
  const key = `waf.sensitivity${Number(paranoia.value)}`
  return te(key) ? t(key) : ''
})

// `installed` only means anything in production, so at most one applies.
const setupNote = computed(() => {
  if (!enabled.value) return ''
  if (!production.value)
    return t('waf.production', { command: 'pilot setup production' })
  if (!installed.value)
    return t('waf.modSecurity')
  return ''
})

const linesToArray = (text: string) => {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

const buildPayload = () => {
  return {
    enabled: enabled.value,
    mode: mode.value,
    paranoia: Number(paranoia.value),
    inbound_threshold: Number(inboundThreshold.value),
    body_limit: bodyLimit.value.trim(),
    inspect_responses: inspectResponses.value,
    exclusions: linesToArray(exclusionsText.value),
    exempt_paths: linesToArray(exemptPathsText.value),
    custom_rules: customRules.value,
  }
}

const savedPayload = ref('')
const dirty = computed(() => JSON.stringify(buildPayload()) !== savedPayload.value)

// After `dirty`: useUnsavedChanges evaluates its argument immediately, and a
// route-level guard never fires for the shell's param-only navigation.
useUnsavedChanges(dirty)

const warnIfDirty = (event: BeforeUnloadEvent) => {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', warnIfDirty))
onUnmounted(() => window.removeEventListener('beforeunload', warnIfDirty))

// A clicked <summary> keeps focus and paints a ring after the panel toggles.
const analyticsRoute = { name: 'Analytics', query: { view: 'system', window: '1h' } }

const blurSummary = (event: MouseEvent) => {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur()
}

const thresholdError = computed(() => {
  const threshold = Number(inboundThreshold.value)
  if (Number.isInteger(threshold) && threshold >= 1) return ''
  return t('waf.positiveInteger')
})
const canSave = computed(
  () =>
    !thresholdError.value &&
    Boolean(bodyLimit.value.trim()) &&
    !customRules.value.some((rule) => ruleProblem(rule)),
)

const save = async () => {
  saving.value = true
  try {
    const payload = buildPayload()
    const result = await settingsApi.update({ waf: payload })

    savedPayload.value = JSON.stringify(payload)
    toast.success(t('waf.updated'))
    if (result.waf_warning) toast.error(result.waf_warning)
  } catch (e) {
    error.value = errorMessage(e, t('firewall.saveFailed'))
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    const data = await settingsApi.get()
    production.value = !!data.production?.enabled
    const waf = data.waf || {}
    enabled.value = !!waf.enabled
    installed.value = !!waf.installed
    mode.value = waf.mode || 'DetectionOnly'
    // TabButtons matches by Object.is; a stringy "2" would fall back to Low.
    paranoia.value = Number(waf.paranoia) || 1
    inboundThreshold.value = waf.inbound_threshold ?? 5
    bodyLimit.value = waf.body_limit || '50m'
    inspectResponses.value = !!waf.inspect_responses
    exclusionsText.value = (waf.exclusions || []).join('\n')
    exemptPathsText.value = (waf.exempt_paths || []).join('\n')
    customRules.value = waf.custom_rules || []
    ruleFields.value = waf.rule_fields || []
    ruleOperators.value = waf.rule_operators || []
    ruleActions.value = waf.rule_actions || []
    // Same builder as the save payload, so normalisation is not an edit.
    savedPayload.value = JSON.stringify(buildPayload())
  } catch (e) {
    error.value = errorMessage(e, t('firewall.loadFailed'))
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div v-if="loading" class="flex justify-center items-center h-40">
    <Spinner size="lg" class="text-ink-gray-4" />
  </div>

  <div v-else class="flex flex-col gap-8">
    <section class="space-y-6">
      <SettingsSwitch
        :label="t('waf.enable')"
        :description="t('waf.enableDesc')"
        :model-value="enabled"
        @update:model-value="(v: boolean) => (enabled = v)"
      />

      <p v-if="setupNote" class="flex items-start gap-1.5 text-ink-amber-6 text-p-sm">
        <span class="shrink-0 mt-0.5 size-3.5 lucide-triangle-alert" />
        <span>{{ setupNote }}</span>
      </p>

      <div class="items-start gap-4 grid md:grid-cols-2">
        <div class="space-y-1.5">
          <Select side="bottom" :label="t('firewall.action')" :options="ACTION_OPTIONS" v-model="mode" />
          <i18n-t v-if="mode === 'DetectionOnly'" keypath="waf.detectionHint" tag="p" class="text-ink-gray-5 text-p-sm">
            <template #analytics><RouterLink :to="analyticsRoute" class="analytics-link">{{ t('waf.analytics') }}</RouterLink></template>
          </i18n-t>

          <p v-else class="text-ink-gray-5 text-p-sm">{{ ACTION_HINTS[mode] }}</p>
        </div>

        <div class="space-y-1.5">
          <FormLabel :label="t('waf.sensitivity')" />
          <TabButtons :options="SENSITIVITY_OPTIONS" v-model="paranoia" />
          <p class="text-ink-gray-5 text-p-sm">{{ sensitivityHint }}</p>
        </div>
      </div>
    </section>

    <!-- Visible with the WAF off: rules are staged first and save independently
         of `enabled`. -->
    <WafCustomRules
      v-model="customRules"
      :fields="ruleFields"
      :operators="ruleOperators"
      :actions="ruleActions"
      class="pt-8 border-t border-outline-alpha-gray-1"
    />

    <details class="group pt-8 border-t border-outline-alpha-gray-1">
      <summary
        class="flex items-center gap-1.5 rounded-1 w-fit text-base-medium text-ink-gray-8 cursor-pointer select-none"
        @click="blurSummary"
      >
        {{ t('waf.advanced') }}
        <span
          class="size-4 text-ink-gray-5 transition-transform group-open:rotate-90 lucide-chevron-right"
        />
      </summary>

      <div class="space-y-4 mt-5">
        <div class="gap-4 grid md:grid-cols-2 items-start">
          <div class="space-y-1.5">
            <TextInput
              type="number"
              :label="t('waf.threshold')"
              required
              min="1"
              v-model="inboundThreshold"
            />
            <p v-if="thresholdError" class="text-ink-red-5 text-p-sm">{{ thresholdError }}</p>
            <p v-else class="text-ink-gray-5 text-p-sm">
              {{ t('waf.thresholdDesc') }}
            </p>
          </div>

          <div class="space-y-1.5">
            <TextInput :label="t('waf.bodySize')" required v-model="bodyLimit" />
            <p class="text-ink-gray-5 text-p-sm">{{ t('waf.bodyDesc') }}</p>
          </div>
        </div>

        <div class="space-y-1.5">
          <Textarea
            :label="t('waf.exemptPaths')"
            :rows="3"
            placeholder="/api/method/frappe.ping"
            v-model="exemptPathsText"
          />
          <p class="text-ink-gray-5 text-p-sm">
            {{ t('waf.exemptDesc') }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Textarea
            :label="t('waf.exclusions')"
            :rows="3"
            placeholder="SecRuleRemoveById 942100"
            v-model="exclusionsText"
          />
          <p class="text-ink-gray-5 text-p-sm">
            {{ t('waf.exclusionDesc') }}
          </p>
        </div>

        <SettingsSwitch
          :label="t('waf.inspect')"
          :description="t('waf.inspectDesc')"
          :model-value="inspectResponses"
          @update:model-value="(v: boolean) => (inspectResponses = v)"
        />
      </div>
    </details>

    <ErrorMessage v-if="error" :message="error" />

    <div v-if="dirty" class="flex justify-end">
      <Button variant="solid" :loading="saving" :disabled="!canSave" @click="save">
        {{ t('firewall.save') }}
      </Button>
    </div>
  </div>
</template>

<style scoped>
.analytics-link {
  @apply text-ink-gray-7 underline decoration-dotted decoration-2 decoration-[--ink-gray-4] underline-offset-2 hover:text-ink-gray-8;
}
</style>
