<script setup lang="ts">
import { Badge } from 'frappe-ui'
import { useI18n } from 'vue-i18n'

import { stateLabel, stateTone } from '@/utils/updateFormat'

interface Props {
  state: string
}

defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <Badge :theme="stateTone(state)" :label="stateLabel(state, t)" />
</template>
