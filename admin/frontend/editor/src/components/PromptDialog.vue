<script setup lang="ts">
import { Dialog, FormControl } from 'frappe-ui'
import { useI18n } from 'vue-i18n'
import { usePrompt } from '@/composables/usePrompt'

const { t } = useI18n()
const { state, submit, cancel } = usePrompt()
</script>

<template>
  <Dialog
    :open="state.visible"
    :title="state.title"
    :actions="[
      { label: t('editor.cancel'), onClick: cancel },
      { label: t('editor.ok'), variant: 'solid', onClick: submit },
    ]"
    @update:open="(v: boolean) => !v && cancel()"
  >
    <FormControl
      type="text"
      :placeholder="state.placeholder"
      v-model="state.value"
      autofocus
      @keydown.enter="submit"
    />
  </Dialog>
</template>
