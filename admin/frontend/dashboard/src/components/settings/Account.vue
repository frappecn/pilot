<script setup lang="ts">
import { Button, Dialog, toast } from 'frappe-ui'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { sessionApi } from '@/api/session'
import ChangeAdminPassword from '@/components/settings/ChangeAdminPassword.vue'
import TwoFactor from '@/components/settings/TwoFactor.vue'
import { errorMessage } from '@/utils/error'

const { t } = useI18n()
const showRevokePrompt = ref(false)
const revoking = ref(false)

const revokeOtherSessions = async () => {
  revoking.value = true
  try {
    const result = await sessionApi.revokeAll()
    const others = Math.max((result.revoked_sessions || 0) - 1, 0)
    toast.success(
      others
        ? t('accountSecurity.sessionsRevoked', { count: others })
        : t('accountSecurity.noSessions'),
    )
    showRevokePrompt.value = false
  } catch (e) {
    toast.error(errorMessage(e, t('accountSecurity.revokeFailed')))
  } finally {
    revoking.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <ChangeAdminPassword @passwordChanged="showRevokePrompt = true" />

    <section class="pt-8 border-t border-outline-alpha-gray-1">
      <TwoFactor />
    </section>
  </div>

  <Dialog v-model="showRevokePrompt" :title="t('accountSecurity.passwordChanged')" size="md">
    <p class="text-ink-gray-7 text-p-base">
      {{ t('accountSecurity.revokeWarning') }}
    </p>

    <template #actions>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" :disabled="revoking" @click="showRevokePrompt = false">
          {{ t('accountSecurity.notNow') }}
        </Button>

        <Button variant="solid" theme="red" :loading="revoking" @click="revokeOtherSessions">
          {{ t('accountSecurity.revokeSessions') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
