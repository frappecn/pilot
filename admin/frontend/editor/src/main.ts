import './index.css'
import './scope'

import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from '@/App.vue'
import { useTheme } from '@/composables/useTheme'
import { i18n } from '@/i18n'

useTheme().apply()

const app = createApp(App)

app.use(createPinia())
app.use(i18n)
app.mount('#app')
