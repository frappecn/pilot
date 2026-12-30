<script setup lang="ts">
import { Button } from 'frappe-ui'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import EmptyState from '@/components/common/EmptyState.vue'

const router = useRouter()
const { t } = useI18n()

const openDatabaseSettings = () =>
  router.push({ name: 'Settings', params: { section: 'database' } })
</script>

<template>
  <EmptyState
    icon="lucide-gauge"
    :title="t('analyzer.schemaOff')"
    :description="t('analyzer.schemaOffDesc')"
    :bordered="false"
    compact
    class="py-10"
  >
    <Button variant="subtle" size="sm" @click="openDatabaseSettings">
      {{ t('analyzer.turnOn') }}
    </Button>
  </EmptyState>
</template>
