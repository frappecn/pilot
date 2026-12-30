<script setup lang="ts">
import { Select } from 'frappe-ui'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import SiteInsights from '@/components/dashboard/SiteInsights.vue'

defineProps<{ siteName: string }>()

const { t } = useI18n()
const windowOptions = computed(() => ['1h', '6h', '12h', '24h', '1w'].map(value => ({ value, label: t(`analytics.${value}`) })))

const window = ref('24h')
</script>

<template>
  <div class="flex flex-col gap-4">
    <Select v-model="window" :options="windowOptions" side="bottom" align="start" class="w-36" />
    <SiteInsights :site-name="siteName" :window="window" />
  </div>
</template>
