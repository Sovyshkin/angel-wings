import { phoneMask } from '../../shared/phoneMask.mjs'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import axios from 'axios'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './store/auth'
import { initializeAppearance } from './store/theme'
import './assets/styles/main.css'
import './assets/styles/winter.css'

initializeAppearance()

const app = createApp(App)
const pinia = createPinia()

app.directive('phone-mask', phoneMask)
app.use(pinia)
app.use(router)

axios.interceptors.response.use(
  response => response,
  error => {
    const status = error?.response?.status
    const message = error?.response?.data?.error || error?.response?.data?.message || ''
    const isInvalidToken = typeof message === 'string' && message.toLowerCase().includes('invalid token')

    if (status === 401 && isInvalidToken) {
      const authStore = useAuthStore(pinia)
      const requestAuthorization = error.config?.headers?.get?.('Authorization')
      if (authStore.token && requestAuthorization === `Bearer ${authStore.token}`) {
        authStore.logout()

        if (router.currentRoute.value.path !== '/auth') {
          router.push('/auth')
        }
      }
    }

    return Promise.reject(error)
  }
)

app.mount('#app')
