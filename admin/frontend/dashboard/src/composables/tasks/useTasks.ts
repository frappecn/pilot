import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { tasksApi } from '@/api/tasks'
import type { TaskPayload } from '@/types/tasks'

const tasks = ref<TaskPayload[]>([])
const loading = ref(false)
const error = ref('')

export const useTasks = () => {
  const { t } = useI18n()
  const load = async (status = 'all') => {
    loading.value = true
    error.value = ''
    try {
      tasks.value = await tasksApi.list(status)
    } catch (caught) {
      error.value = (caught instanceof Error && caught.message) || t('tasks.loadFailed')
      tasks.value = []
    } finally {
      loading.value = false
    }
  }

  return { tasks, loading, error, load }
}
