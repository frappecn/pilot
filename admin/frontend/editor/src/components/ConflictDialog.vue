<script setup lang="ts">
import { Dialog } from 'frappe-ui'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '@/stores/editor'
import { baseName } from '@/utils'

const { t } = useI18n()
const store = useEditorStore()
const name = computed(() => baseName(store.conflict?.path || ''))
</script>

<template>
  <Dialog
    :open="!!store.conflict"
    :title="t('editor.diskChanged')"
    :actions="[
      { label: t('editor.cancel'), onClick: () => store.resolveConflict('cancel') },
      { label: t('editor.reloadDisk'), onClick: () => store.resolveConflict('reload') },
      {
        label: t('editor.override'),
        variant: 'solid',
        theme: 'red',
        onClick: () => store.resolveConflict('override'),
      },
    ]"
    @update:open="(v: boolean) => !v && store.resolveConflict('cancel')"
  >
    <i18n-t keypath="editor.diskConflict" tag="p" class="text-sm text-ink-gray-7">
      <template #name><span class="font-medium text-ink-gray-9">{{ name }}</span></template>
    </i18n-t>
  </Dialog>
</template>
