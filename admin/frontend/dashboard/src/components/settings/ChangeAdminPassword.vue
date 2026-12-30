<script setup lang="ts">
import { Button, ErrorMessage, TextInput, toast } from 'frappe-ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { settingsApi } from '@/api/settings'
import { twoFactorApi } from '@/api/twoFactor'
import PasswordInput from '@/components/common/PasswordInput.vue'
import PasswordStrengthMeter from '@/components/common/PasswordStrengthMeter.vue'
import { errorMessage } from '@/utils/error'
import { meetsPasswordRequirements } from '@/utils/passwordStrength'

const emit = defineEmits(['passwordChanged'])
const { t } = useI18n()

const newPassword = ref('')
const confirmPassword = ref('')
const otp = ref('')
const needsCode = ref(false)
const saving = ref(false)
const error = ref('')

const canSubmit = computed(
  () => meetsPasswordRequirements(newPassword.value) && (!needsCode.value || Boolean(otp.value)),
)

const loadTwoFactor = async () => {
  try {
    needsCode.value = (await twoFactorApi.status()).enabled
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.twoFactorFailed'))
  }
}

const validationError = () => {
  if (newPassword.value !== confirmPassword.value) return t('accountSecurity.passwordMismatch')
  return ''
}

const reset = () => {
  newPassword.value = ''
  confirmPassword.value = ''
  otp.value = ''
}

const save = async () => {
  error.value = validationError()
  if (error.value) return

  saving.value = true
  try {
    await settingsApi.changeAdminPassword({ new_password: newPassword.value, otp: otp.value })
    reset()
    toast.success(t('accountSecurity.passwordChanged'))
    emit('passwordChanged')
  } catch (e) {
    error.value = errorMessage(e, t('accountSecurity.passwordFailed'))
    // Two-factor may have been turned on since this opened.
    await loadTwoFactor()
  } finally {
    saving.value = false
  }
}

onMounted(loadTwoFactor)
</script>

<template>
  <div class="space-y-6">
    <div class="flex justify-between items-center gap-3">
      <div class="flex flex-col gap-1">
        <p class="text-base-medium text-ink-gray-8">{{ t('accountSecurity.changePassword') }}</p>
        <p class="text-ink-gray-6 text-p-sm">{{ t('accountSecurity.passwordDesc') }}</p>
      </div>

      <Button
        variant="solid"
        :label="t('sites.update')"
        :loading="saving"
        :disabled="!canSubmit"
        @click="save"
      />
    </div>

    <div class="items-start gap-4 grid sm:grid-cols-2">
      <div class="space-y-2">
        <PasswordInput
          v-model="newPassword"
          :label="t('accountSecurity.newPassword')"
          required
          :placeholder="t('accountSecurity.newPassword')"
          autocomplete="new-password"
        />
        <PasswordStrengthMeter :password="newPassword" />
      </div>

      <PasswordInput
        v-model="confirmPassword"
        :label="t('accountSecurity.confirmPassword')"
        required
        :placeholder="t('accountSecurity.repeatPassword')"
        autocomplete="new-password"
      />

      <TextInput
        v-if="needsCode"
        v-model="otp"
        :label="t('accountSecurity.twoFactorCode')"
        :description="t('accountSecurity.codeDesc')"
        required
        placeholder="123456"
        autocomplete="one-time-code"
      />
    </div>

    <ErrorMessage v-if="error" :message="error" />
  </div>
</template>
