<template>
  <main class="assistant-cart-transfer">
    <h1>{{ error ? 'Не удалось добавить товар' : 'Добавляем товар в корзину' }}</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else role="status">Проверяем наличие выбранного варианта…</p>
    <RouterLink v-if="error" class="btn btn-primary" :to="{ name: 'Cart' }">Открыть корзину</RouterLink>
  </main>
</template>

<script setup>
import axios from 'axios'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCartStore } from '../store/cart'

const route = useRoute()
const router = useRouter()
const cart = useCartStore()
const error = ref('')
const controller = new AbortController()

onMounted(async () => {
  const token = window.__awAssistantCartTransfer || route.hash.slice(1)
  delete window.__awAssistantCartTransfer
  if (route.hash) await router.replace({ name: 'AssistantCart' })
  if (!token) {
    error.value = 'Откройте свежую ссылку из чата.'
    return
  }
  try {
    const { data: { requestId, item } } = await axios.post('/api/products/assistant-cart/resolve', { token }, {
      signal: controller.signal, timeout: 10000
    })
    const key = `aw-assistant-cart-${requestId}`
    if (!sessionStorage.getItem(key)) {
      const currentItems = cart.items.filter(entry => Number(entry.id) === item.id)
      const sum = entries => entries.reduce((count, entry) => count + Number(entry.quantity), 0)
      const variantItems = currentItems.filter(entry => (entry.selectedDosage || null) === item.selectedDosage)
      if (sum(currentItems) >= item.stock || sum(variantItems) >= item.variantStock) {
        error.value = 'В корзине уже есть всё доступное количество этого товара.'
        return
      }
      cart.addItem(item)
      sessionStorage.setItem(key, '1')
    }
    await router.replace({ name: 'Cart' })
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause.response?.data?.error || 'Проверьте соединение и попробуйте ещё раз из чата.'
  }
})

onBeforeUnmount(() => controller.abort())
</script>

<style scoped>
.assistant-cart-transfer { width: min(100% - 2rem, 33rem); margin: clamp(2rem, 8vh, 6rem) auto; padding: 1.5rem; border: 1px solid var(--border); border-radius: 1rem; background: var(--bg-card); color: var(--text-primary); }
.assistant-cart-transfer h1 { margin: 0 0 .65rem; font-size: clamp(1.35rem, 4vw, 2rem); }
.assistant-cart-transfer p { margin: 0 0 1rem; color: var(--text-secondary); }
</style>
