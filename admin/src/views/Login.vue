<template>
  <div class="login-page">
    <div class="login-container">
      <div class="login-card card hover-lift">
        <router-link to="/" class="login-logo">
          <img src="../assets/angel-wings-logo-light.svg" alt="Angel Wings" class="login-logo__image">
        </router-link>
        
        <h1 class="login-title">{{ authStore.isAuthenticated ? 'Продолжение входа' : verificationStep ? 'Подтверждение входа' : 'Вход в админку' }}</h1>
        <p class="login-subtitle">
          {{ authStore.isAuthenticated ? 'Загрузите профиль, чтобы открыть админку.' : verificationStep ? `Код отправлен на ${pendingEmail}` : 'Управление магазином пептидов' }}
        </p>

        <form v-if="authStore.isAuthenticated" @submit.prevent="resumeLogin" class="login-form">
          <div v-if="error" class="error-message" role="alert">{{ error }}</div>
          <button type="submit" class="btn btn-primary btn-full" :disabled="loading">
            {{ loading ? 'Загружаем профиль…' : 'Продолжить вход' }}
          </button>
          <button type="button" class="resend-button" :disabled="loading" @click="backToLogin">Войти в другой аккаунт</button>
        </form>

        <form v-else-if="!verificationStep" @submit.prevent="handleLogin" class="login-form">
          <div class="form-group">
            <label class="form-label">Email</label>
            <input 
              type="email" 
              v-model="email" 
              required 
              class="input" 
              placeholder="admin@example.com"
            >
          </div>
          
          <div class="form-group">
            <label class="form-label">Пароль</label>
            <input 
              type="password" 
              v-model="password" 
              required 
              class="input" 
              placeholder="••••••••"
            >
          </div>
          
          <div v-if="error" class="error-message">{{ error }}</div>
          
          <button type="submit" class="btn btn-primary btn-full" :disabled="loading">
            <span v-if="loading">Вход...</span>
            <span v-else>Войти</span>
          </button>
        </form>

        <form v-else @submit.prevent="handleVerification" class="login-form">
          <div class="verification-notice">
            Введите шестизначный код из письма. Код действует 15 минут.
          </div>
          <div class="form-group">
            <label class="form-label">Код подтверждения</label>
            <input
              v-model="verificationCode"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              required
              class="input verification-input"
              placeholder="000000"
            >
          </div>

          <div v-if="error" class="error-message">{{ error }}</div>

          <button type="submit" class="btn btn-primary btn-full" :disabled="loading || resending || verificationCode.length !== 6">
            {{ loading ? 'Проверяем...' : 'Подтвердить вход' }}
          </button>
          <button type="button" class="resend-button" :disabled="loading || resending" @click="resendCode">
            {{ resending ? 'Отправляем...' : 'Отправить код повторно' }}
          </button>
          <button type="button" class="resend-button" :disabled="loading || resending" @click="backToLogin">Вернуться к вводу пароля</button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../store/auth'

const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const resending = ref(false)
const verificationStep = ref(false)
const pendingEmail = ref('')
const verificationCode = ref('')
const challengeToken = ref('')

async function handleLogin() {
  if (loading.value) return
  error.value = ''
  loading.value = true
  
  try {
    const result = await authStore.login(email.value, password.value)
    if (result?.requiresLoginVerification) {
      pendingEmail.value = result.email || email.value
      challengeToken.value = result.challengeToken || ''
      verificationCode.value = ''
      verificationStep.value = true
      return
    }
    await openAdmin()
  } catch (e) {
    error.value = e.response?.data?.error || e.message || 'Ошибка входа'
  } finally {
    loading.value = false
  }
}

async function handleVerification() {
  if (loading.value || resending.value || verificationCode.value.length !== 6) return
  error.value = ''
  loading.value = true
  try {
    await authStore.verifyLogin(pendingEmail.value, verificationCode.value, challengeToken.value)
    verificationStep.value = false
    verificationCode.value = ''
    challengeToken.value = ''
    await openAdmin()
  } catch (e) {
    error.value = e.response?.data?.error || e.message || 'Не удалось подтвердить вход'
  } finally {
    loading.value = false
  }
}

async function openAdmin() {
  // The route guard validates the session and chooses an allowed section.
  await router.replace('/dashboard')
  if (router.currentRoute.value.path !== '/login') return
  throw new Error(authStore.isAuthenticated
    ? 'У аккаунта нет доступных разделов админки.'
    : 'Сессия входа недействительна. Войдите заново.')
}

async function resumeLogin() {
  if (loading.value) return
  error.value = ''
  loading.value = true
  try {
    await openAdmin()
  } catch (e) {
    error.value = e.message || 'Не удалось открыть админку.'
  } finally {
    loading.value = false
  }
}

async function resendCode() {
  if (loading.value || resending.value) return
  error.value = ''
  resending.value = true
  try {
    await authStore.resendLoginCode(pendingEmail.value, challengeToken.value)
  } catch (e) {
    error.value = e.response?.data?.error || 'Не удалось отправить код'
  } finally {
    resending.value = false
  }
}

function backToLogin() {
  if (authStore.isAuthenticated) authStore.logout()
  verificationStep.value = false
  verificationCode.value = ''
  challengeToken.value = ''
  error.value = ''
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.login-container {
  width: 100%;
  max-width: 420px;
}

.login-card {
  padding: 3rem;
}

.login-logo {
  display: flex;
  justify-content: center;
  margin-bottom: 2rem;
}

.login-logo__image {
  width: 4.5rem;
  height: 3.25rem;
  object-fit: contain;
}

.login-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 700;
  text-align: center;
  margin-bottom: 0.5rem;
}

.login-subtitle {
  text-align: center;
  color: var(--text-secondary);
  margin-bottom: 2rem;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.btn-full {
  width: 100%;
  margin-top: 0.5rem;
}

.error-message {
  background: var(--danger);
  color: white;
  padding: 0.875rem 1rem;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
  text-align: center;
}

.verification-notice {
  color: var(--text-secondary);
  font-size: 0.9rem;
  line-height: 1.5;
  text-align: center;
}

.verification-input {
  text-align: center;
  font-family: var(--font-mono);
  font-size: 1.35rem;
  letter-spacing: 0.35em;
}

.resend-button {
  border: 0;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
  font: inherit;
}

.resend-button:disabled {
  cursor: wait;
  opacity: 0.55;
}

@media (max-width: 480px) {
  .login-card {
    padding: 2rem 1.5rem;
  }

  .login-title {
    font-size: 1.5rem;
  }

  .login-subtitle {
    font-size: 0.9375rem;
  }

  .btn {
    padding: 0.75rem 1.5rem;
  }
}
</style>
