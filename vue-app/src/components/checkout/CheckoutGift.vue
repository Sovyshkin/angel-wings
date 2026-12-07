<template>
  <div v-if="gift" class="checkout-gift" role="status">
    <img v-if="gift.image" :src="gift.image" alt="" width="56" height="56">
    <div><strong>Подарок к заказу</strong><span>{{ gift.title }} · 1 упаковка (100 шт.)</span><small>10–31 декабря · Добавляется автоматически</small></div>
    <b>0 ₽</b>
  </div>
  <p v-else-if="unavailable" class="checkout-gift-unavailable" role="status">Подарочные иглы закончились или временно недоступны. Заказ можно оформить без подарка.</p>
</template>
<script setup>
defineProps({ gift: Object, unavailable: Boolean })
</script>
<style scoped>
.checkout-gift { display:flex; align-items:center; gap:14px; padding:16px; margin:16px 0; border:1px solid var(--accent); border-radius:14px; background:var(--accent-dim); color:var(--text-primary); }
.checkout-gift img { flex:none; object-fit:contain; border-radius:9px; background:#fff; }
.checkout-gift>div { display:grid; gap:5px; min-width:0; flex:1; }
.checkout-gift strong { font-size:14px; color:var(--accent); }
.checkout-gift span { font-size:13px; overflow-wrap:anywhere; }
.checkout-gift small,.checkout-gift-unavailable { color:var(--text-secondary); font-size:12px; line-height:1.5; }
.checkout-gift>b { flex:none; white-space:nowrap; }
@media(max-width:480px) { .checkout-gift { gap:10px; padding:12px; } .checkout-gift img { width:42px; height:42px; } }
</style>
