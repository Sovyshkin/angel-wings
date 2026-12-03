<template>
  <section v-if="available.length || notice" class="checkout-recommendations" aria-label="Рекомендуем к заказу">
    <header><span>ДОПОЛНИТЕ ЗАКАЗ</span><h2>{{ title }}</h2></header>
    <p v-if="notice" class="checkout-recommendations__notice" role="status">{{ notice }}</p>
    <div class="checkout-recommendations__grid">
      <article v-for="product in available" :key="product.id">
        <router-link :to="`/product/${product.id}`" :aria-label="product.title"><img :src="product.image || '/angel-wings-logo.svg'" :alt="product.title" loading="lazy" @error="imageFallback"></router-link>
        <h3>{{ product.title }}</h3>
        <select v-if="variants(product).length" v-model="chosen[product.id]" :aria-label="`Дозировка ${product.title}`"><option v-for="variant in variants(product)" :key="variant.dosage" :value="variant.dosage" :disabled="variant.quantity <= 0">{{ variant.dosage }}{{ variant.quantity <= 0 ? ' — нет в наличии' : '' }}</option></select>
        <small v-else>{{ product.categories?.[0]?.name || '' }}</small>
        <footer><strong>{{ price(product).toLocaleString('ru-RU') }} ₽</strong><button type="button" :aria-label="`Добавить ${product.title}`" :disabled="stock(product) <= 0" @click="add(product)">+</button></footer>
      </article>
    </div>
  </section>
</template>
<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useCartStore } from '../store/cart'
import { trackProductEvent } from '../api/analytics'
const props = defineProps({ title: { type: String, default: 'Рекомендуем к заказу' }, products: { type: Array, default: () => [] } })
const cart = useCartStore()
const chosen = reactive({})
const notice = ref('')
let noticeTimer
function variants(product) {
  let specs = product.specs
  if (typeof specs === 'string') { try { specs = JSON.parse(specs) } catch { specs = {} } }
  return Array.isArray(specs?.dosages) ? specs.dosages.filter(v => v?.dosage).map(v => ({ ...v, quantity: Math.min(Math.max(0, Number(product.stock) || 0), Math.max(0, Number(v.quantity) || 0)) })) : []
}
const available = computed(() => props.products.filter(p => variants(p).length ? variants(p).some(v => v.quantity > 0) : Number(p.stock) > 0).slice(0, 6))
watch(available, products => { for (const p of products) if (!chosen[p.id]) chosen[p.id] = variants(p).find(v => v.quantity > 0)?.dosage || '' }, { immediate: true })
const selected = product => variants(product).find(v => v.dosage === chosen[product.id])
const price = product => {
  const variantPrice = selected(product)?.price
  return Math.max(0, Number(variantPrice === '' || variantPrice == null ? product.price : variantPrice) || 0)
}
const stock = product => variants(product).length ? selected(product)?.quantity || 0 : Number(product.stock) || 0
function add(product) {
  const dosage = chosen[product.id] || null
  const existing = cart.items.find(item => item.id === product.id && (item.selectedDosage || null) === dosage)
  if ((existing?.quantity || 0) >= stock(product)) return
  cart.addItem({ ...product, price: price(product), stock: stock(product), selectedDosage: dosage })
  trackProductEvent(product.id, 'add_to_cart', { source: 'cart_recommendation', quantity: 1 })
  notice.value = `${product.title} добавлен в корзину`
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 3500)
}
function imageFallback(event) { if (!event.target.dataset.fallback) { event.target.dataset.fallback = 'true'; event.target.src = '/angel-wings-logo.svg' } }
onBeforeUnmount(() => clearTimeout(noticeTimer))
</script>
<style scoped>
.checkout-recommendations { border-top:1px solid var(--border); padding-top:28px; }.checkout-recommendations header>span { font-size:10px; letter-spacing:.12em; color:var(--text-muted); }.checkout-recommendations h2 { font-size:21px; font-weight:600; margin:9px 0 22px; }.checkout-recommendations__grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:22px 14px; }.checkout-recommendations article { min-width:0; display:flex; flex-direction:column; }.checkout-recommendations img { display:block; width:100%; aspect-ratio:1; object-fit:contain; background:#fff; border-radius:12px; }.checkout-recommendations h3 { font-family:inherit; font-size:14px; line-height:1.45; font-weight:500; margin:12px 0 5px; overflow-wrap:anywhere; }.checkout-recommendations small { color:var(--text-muted); font-size:11px; }.checkout-recommendations select { width:100%; min-width:0; background:var(--bg-secondary); color:var(--text-primary); border:1px solid var(--border); border-radius:7px; padding:7px; font:inherit; font-size:11px; }.checkout-recommendations footer { display:flex; align-items:center; justify-content:space-between; gap:5px; margin-top:auto; padding-top:12px; }.checkout-recommendations strong { font-size:14px; font-weight:600; font-variant-numeric:tabular-nums; }.checkout-recommendations button { width:36px; height:36px; background:transparent; color:var(--text-primary); border:1px solid var(--border); border-radius:9px; font-size:22px; cursor:pointer; }.checkout-recommendations button:hover { border-color:var(--accent); color:var(--accent); }.checkout-recommendations__notice { color:var(--accent); font-size:13px; margin-bottom:18px; }@media(max-width:600px) { .checkout-recommendations__grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.checkout-recommendations button { width:42px; height:42px; } }
</style>
