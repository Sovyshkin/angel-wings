<template>
  <section class="order-pickup-history" aria-labelledby="order-pickup-history-title">
    <header><h2 id="order-pickup-history-title">ПВЗ из ваших заказов</h2><span v-if="authenticated && points.length">{{ points.length }}</span></header>
    <p v-if="!authenticated" class="order-pickup-history__message"><router-link to="/auth?redirect=/cart">Войдите в аккаунт</router-link>, чтобы быстро выбрать ПВЗ из прошлых заказов.</p>
    <p v-else-if="loading" class="order-pickup-history__message" role="status">Загружаем пункты из ваших заказов…</p>
    <div v-else-if="error" class="order-pickup-history__message" role="status"><p>{{ error }}</p><button type="button" class="order-pickup-history__retry" @click="$emit('retry')">Повторить загрузку</button></div>
    <div v-else-if="points.length" class="order-pickup-history__list" aria-label="Ранее использованные в заказах пункты выдачи">
      <button v-for="point in points" :key="point.code" type="button" class="order-pickup-history__point" :class="{selected:activeCode===point.code}" :disabled="busy" :aria-pressed="activeCode===point.code" :aria-label="`Выбрать ПВЗ из заказов: ${point.city ? point.city + ', ' : ''}${point.name}, ${point.address}`" @click="$emit('select',point)">
        <strong>{{ point.city ? `${point.city} · ` : '' }}{{ point.name }}</strong>
        <span>{{ point.address || `ПВЗ ${point.code}` }}</span>
        <small>{{ loadingCode===point.code ? 'Проверяем доступность…' : activeCode===point.code ? 'Выбран для подтверждения' : 'Выбрать этот пункт →' }}</small>
      </button>
    </div>
    <p v-else class="order-pickup-history__message">В ваших заказах пока нет ПВЗ СДЭК. Выберите удобный пункт ниже.</p>
  </section>
</template>
<script setup>
defineProps({authenticated:Boolean,points:{type:Array,default:()=>[]},loading:Boolean,error:String,busy:Boolean,loadingCode:String,activeCode:String})
defineEmits(['select','retry'])
</script>
<style scoped>
.order-pickup-history { margin:0 0 16px; padding:0 0 14px; border-bottom:1px solid var(--border); min-width:0; color:var(--text-primary); font-family:var(--font-body); }
header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:10px; }
h2 { font:600 14px/1.4 var(--font-body); margin:0; letter-spacing:-.01em; }
header>span { font-size:11px; color:var(--text-secondary); }
.order-pickup-history__list { display:flex; gap:10px; overflow-x:auto; padding:3px 2px 6px; scrollbar-width:thin; scroll-snap-type:x proximity; }
.order-pickup-history__point { display:flex; flex-direction:column; gap:5px; flex:0 0 240px; min-width:0; padding:12px 14px; border:1px solid var(--border-hover); border-radius:12px; text-align:left; color:var(--text-primary); background:linear-gradient(135deg,var(--accent-dim),transparent),var(--bg-primary); font:inherit; cursor:pointer; scroll-snap-align:start; }
.order-pickup-history__point strong { font-size:12px; line-height:1.4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }
.order-pickup-history__point>span { font-size:11px; line-height:1.5; color:var(--text-secondary); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.order-pickup-history__point small { font-size:11px; margin-top:auto; color:var(--accent); font-weight:500; }
.order-pickup-history__point.selected,.order-pickup-history__point:hover:not(:disabled) { border-color:var(--accent); background:var(--accent-dim); }
.order-pickup-history__point:disabled { cursor:wait; }
.order-pickup-history__point:focus-visible,.order-pickup-history__retry:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.order-pickup-history__message { margin:0; color:var(--text-secondary); font-size:12px; line-height:1.55; }
.order-pickup-history__message p { margin:0 0 6px; }
a { color:var(--accent); text-decoration:underline; text-underline-offset:3px; }
.order-pickup-history__retry { font:inherit; color:var(--accent); background:none; border:0; padding:2px 0; cursor:pointer; text-decoration:underline; }
@media(max-width:767px) {
  .order-pickup-history { margin-bottom:10px; padding-bottom:8px; }
  header { margin-bottom:5px; }
  h2 { font-size:12px; }
  .order-pickup-history__point { flex-basis:220px; padding:9px 10px; gap:3px; }
  .order-pickup-history__point>span { -webkit-line-clamp:1; }
  .order-pickup-history__message { font-size:11px; }
}
</style>
