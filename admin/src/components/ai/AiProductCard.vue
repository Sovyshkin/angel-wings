<template>
  <article class="ai-product-card">
    <a class="ai-product-image" :href="productUrl" target="_blank" rel="noopener noreferrer" :aria-label="card.title">
      <img v-if="card.image && !imageFailed" :src="card.image" alt="" loading="lazy" @error="imageFailed = true">
      <img v-else :src="logo" alt="" class="ai-product-placeholder">
    </a>
    <div class="ai-product-content">
      <a class="ai-product-title" :href="productUrl" target="_blank" rel="noopener noreferrer">{{ card.title }}</a>
      <label v-if="card.variants.length" class="ai-product-variant">
        <span class="ai-product-sr">Вариант товара {{ card.title }}</span>
        <select v-model="selected">
          <option v-for="variant in card.variants" :key="variant.label" :value="variant.label" :disabled="!variant.inStock">{{ variant.label }}</option>
        </select>
      </label>
      <div class="ai-product-pricing">
        <strong>{{ money.format(price) }}</strong>
        <s v-if="comparePrice > price">{{ money.format(comparePrice) }}</s>
      </div>
      <button class="btn btn-primary ai-product-add" type="button" :disabled="pending || !inStock" @click="addToCart">
        {{ pending ? 'Открываем корзину…' : inStock ? 'Добавить в корзину' : 'Нет в наличии' }}
      </button>
      <p v-if="error" class="ai-product-error" role="alert">{{ error }}</p>
    </div>
  </article>
</template>

<script setup>
import axios from 'axios'
import { computed, ref, watch } from 'vue'
import logo from '../../assets/angel-wings-logo.svg'

const props = defineProps({ card: { type: Object, required: true } })
const origin = 'https://angel-wings.ru'
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const selected = ref('')
const error = ref('')
const pending = ref(false)
const imageFailed = ref(false)

watch(() => props.card, card => {
  if (!card.variants.some(item => item.label === selected.value && item.inStock)) {
    selected.value = (card.variants.find(item => item.inStock) || card.variants[0])?.label || ''
  }
}, { immediate: true })
watch(() => props.card.image, () => { imageFailed.value = false })
watch(selected, () => { error.value = '' })

const productUrl = computed(() => `${origin}/product/${props.card.id}`)
const variant = computed(() => props.card.variants.find(item => item.label === selected.value))
const price = computed(() => variant.value?.price ?? props.card.price)
const comparePrice = computed(() => variant.value ? variant.value.comparePrice : props.card.comparePrice)
const inStock = computed(() => props.card.variants.length ? Boolean(variant.value?.inStock) : props.card.inStock)

async function addToCart() {
  if (pending.value || !inStock.value) return
  const popup = window.open('about:blank', '_blank')
  if (popup) popup.opener = null
  pending.value = true
  error.value = ''
  try {
    const { data } = await axios.post(`/api/admin/ai/catalog-cards/${props.card.id}/cart`, { dosage: selected.value })
    const url = new URL(data.url)
    if (url.origin !== origin || url.pathname !== '/cart/assistant') throw new Error('Некорректная ссылка корзины')
    if (popup && !popup.closed) popup.location.replace(url.href)
    else window.location.assign(url.href)
  } catch (cause) {
    popup?.close()
    error.value = cause.response?.data?.error || 'Не удалось открыть корзину. Попробуйте ещё раз.'
  } finally {
    pending.value = false
  }
}
</script>

<style scoped>
.ai-product-card { display: grid; grid-template-columns: minmax(74px, .7fr) minmax(0, 1.4fr); gap: .85rem; padding: .8rem; border: 1px solid var(--border); border-radius: .9rem; background: var(--bg-secondary); }
.ai-product-image { display: grid; place-items: center; min-height: 84px; border-radius: .6rem; background: var(--bg-card); overflow: hidden; }
.ai-product-image img { display: block; width: 100%; aspect-ratio: 1; object-fit: contain; }
.ai-product-image .ai-product-placeholder { width: 50%; opacity: .65; }
.ai-product-content { display: grid; align-content: start; gap: .45rem; min-width: 0; }
.ai-product-title { color: var(--text-primary); font-size: .88rem; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; text-decoration: none; }
.ai-product-title:hover { text-decoration: underline; }
.ai-product-variant select { width: 100%; padding: .35rem; border: 1px solid var(--border-hover); border-radius: .45rem; background: var(--bg-card); color: var(--text-primary); font: inherit; font-size: .75rem; }
.ai-product-pricing { display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem; }
.ai-product-pricing strong { font-size: 1.03rem; font-variant-numeric: tabular-nums; }
.ai-product-pricing s { color: var(--text-secondary); font-size: .72rem; }
.ai-product-add { width: 100%; min-height: 2.15rem; }
.ai-product-error { color: var(--danger); font-size: .75rem; margin: 0; }
.ai-product-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
