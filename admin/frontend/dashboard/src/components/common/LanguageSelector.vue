<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { locale, t } = useI18n({ useScope: 'global' })
</script>

<template>
  <label class="flex items-center gap-2 text-sm text-ink-gray-6">
    <span>{{ t('language') }}</span>
    <select v-model="locale" class="rounded-4 border border-outline-gray-2 bg-surface-base px-2 py-1 text-ink-gray-8">
      <option value="en">English</option>
      <option value="zh-CN">简体中文</option>
    </select>
  </label>
</template>
