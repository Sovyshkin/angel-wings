<template>
  <aside class="wizard-order-summary checkout-glass" aria-label="Детали заказа">
    <header><h2>Детали заказа</h2><span>{{ count }} шт.</span></header>
    <slot/>
    <p class="wizard-summary-hint">{{ hints[step-1] }}</p>
  </aside>
</template>
<script setup>
defineProps({count:Number,step:Number})
const hints=['На следующем шаге выберите способ получения заказа','Стоимость обновляется с учётом выбранного способа получения','На следующем шаге вы подтвердите заказ','Проверьте данные и сумму перед оформлением заказа']
</script>
<style scoped>
.wizard-order-summary{padding:28px;position:sticky;top:calc(var(--header-height) + 32px);align-self:start;border:1px solid var(--border);border-radius:22px;background:var(--bg-card);min-width:0;box-shadow:inset 0 1px 0 rgba(180,205,255,.07)}header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:26px}h2{font:600 24px/1.3 var(--font-body);letter-spacing:-.03em;margin:0}header span{font-size:13px;color:var(--text-secondary);white-space:nowrap}.wizard-summary-hint{margin:24px 0 0;padding-top:20px;border-top:1px solid var(--border);font-size:13px;line-height:1.6;color:var(--text-secondary)}@media(max-width:1023px){.wizard-order-summary{position:static;padding:24px}}@media(max-width:767px){.wizard-order-summary{padding:20px;border-radius:16px}header{margin-bottom:16px}h2{font-size:20px}.wizard-summary-hint{display:none}}
</style>
