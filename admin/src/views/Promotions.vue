<template>
  <section class="promotions">
    <header><h1>Акции</h1><button v-if="!auth.isObserver" class="btn btn-primary" @click="edit()">+ Создать акцию</button></header>
    <p>Порог считается по товарам после промокода и списания баллов, без доставки. Время московское.</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <form v-if="draft" class="panel" @submit.prevent="save">
      <h2>{{ draft.id ? 'Изменить акцию' : 'Новая акция' }}</h2>
      <label class="wide">Название для покупателей<input class="input" v-model.trim="draft.name" maxlength="120" required></label>
      <label>Начало<input class="input" type="datetime-local" v-model="draft.start" required></label>
      <label>Окончание, не включая указанное время<input class="input" type="datetime-local" v-model="draft.end" required></label>
      <label>Сумма товаров от, ₽<input class="input" v-model.number="draft.minAmount" type="number" min="0" step="0.01" required></label>
      <label>Обязательный товар в заказе<select class="input" v-model="draft.requiredId"><option :value="null">Любой товар</option><option v-for="p in products" :key="p.id" :value="p.id">{{ p.title }}</option></select></label>
      <label>Что получает покупатель<select class="input" v-model="draft.kind"><option value="gift">Подарок · 1 шт.</option><option value="percent">Скидка в процентах</option><option value="fixed">Скидка в рублях</option></select></label>
      <template v-if="draft.kind === 'gift'">
        <label>Товар в подарок<select class="input" required v-model="draft.productId" @change="draft.dosage = ''"><option disabled value="">Выберите товар</option><option v-for="p in products" :key="p.id" :value="p.id">{{ p.title }} · {{ p.stock }} шт.</option></select></label>
        <label v-if="variants.length">Вариант<select class="input" v-model="draft.dosage" required><option disabled value="">Выберите вариант</option><option v-for="v in variants" :key="v.dosage" :value="v.dosage">{{ v.dosage }} · {{ v.quantity }} шт.</option></select></label>
      </template>
      <label v-else>Скидка, {{ draft.kind === 'percent' ? '%' : '₽' }}<input class="input" v-model.number="draft.value" type="number" min="0.01" :max="draft.kind === 'percent' ? 100 : 1000000000" step="0.01" required></label>
      <label class="check wide"><input type="checkbox" v-model="draft.stackable">Суммируется с другими акциями и промокодами</label>
      <p class="wide">{{ draft.stackable ? 'Все совместимые скидки считаются от одной суммы. Общая скидка не превышает стоимость товаров.' : 'С промокодом акция не применяется. Среди несовместимых акций действует последняя созданная, остальные акции отключаются для этого заказа.' }}</p>
      <label class="check wide"><input type="checkbox" v-model="draft.enabled">Включить на указанный период</label>
      <footer class="wide"><button class="btn btn-primary" :disabled="saving">Сохранить</button><button type="button" class="btn btn-secondary" @click="draft = null">Отмена</button></footer>
    </form>
    <p v-if="loading">Загружаем акции…</p>
    <article v-for="r in rules" :key="r.id">
      <div><small :class="{active:status(r)==='Действует'}">{{ status(r) }}</small><h2>{{ r.name }}</h2>
        <p>{{ display(r.startsAt) }} — {{ display(r.endsAt) }} МСК</p></div>
      <div><strong>{{ r.kind === 'gift' ? title(r.productId) + ' ' + r.dosage : '−' + r.value + (r.kind === 'percent' ? '%' : ' ₽') }}</strong>
        <p>{{ r.minAmount ? 'От ' + r.minAmount.toLocaleString('ru-RU') + ' ₽' : 'Без минимальной суммы' }}{{ r.requiredId ? ' · ' + title(r.requiredId) : '' }}</p>
        <p>{{ r.stackable ? 'Суммируется' : 'Действует отдельно' }}</p></div>
      <footer v-if="!auth.isObserver"><button class="btn btn-secondary" @click="edit(r)">Изменить</button><button class="btn btn-secondary" :disabled="saving" @click="persist({...r,enabled:!r.enabled})">{{ r.enabled ? 'Отключить' : 'Включить' }}</button></footer>
    </article>
  </section>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../store/auth'
const auth = useAuthStore()
const url = '/api/admin/order-promotions'
const rules = ref([]), products = ref([]), draft = ref(null), error = ref(''), saving = ref(false), loading = ref(true)
const variants = computed(() => products.value.find(p => p.id === draft.value?.productId)?.variants || [])
const title = id => products.value.find(p => p.id === id)?.title || 'Недоступный товар #' + id
const moscow = t => new Date(+new Date(t) + 10800000).toISOString().slice(0,16)
const display = t => new Date(t).toLocaleString('ru-RU', { timeZone:'Europe/Moscow', dateStyle:'short', timeStyle:'short' })
const status = r => !r.enabled ? 'Отключена' : Date.now() < Date.parse(r.startsAt) ? 'Запланирована' : Date.now() >= Date.parse(r.endsAt) ? 'Завершена' : 'Действует'
async function load() {
  try {
    const { data } = await axios.get(url)
    rules.value = data.rules
    products.value = data.products.filter(p => p.active)
  } catch { error.value = 'Не удалось загрузить акции' }
  finally { loading.value = false }
}
onMounted(load)
function edit(r) {
  error.value = ''
  draft.value = { ...(r || { name:'', enabled:true, minAmount:0, requiredId:null, kind:'gift', productId:'', dosage:'', stackable:true, value:0 }),
    start:moscow(r?.startsAt || Date.now()), end:moscow(r?.endsAt || Date.now()+86400000*7) }
  window.scrollTo(0,0)
}
function save() {
  const d = draft.value
  return persist({ ...d, startsAt:d.start + ':00+03:00', endsAt:d.end + ':00+03:00' })
}
async function persist(rule) {
  saving.value = true
  error.value = ''
  try {
    if (rule.id) await axios.put(url + '/' + rule.id, rule)
    else await axios.post(url, rule)
    draft.value = null
    await load()
  } catch (e) { error.value = e.response?.data?.error || 'Не удалось сохранить акцию' }
  finally { saving.value = false }
}
</script>
<style scoped>
.promotions{max-width:1120px;margin:auto;display:grid;gap:18px}
header,footer,.check{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between}
article,.panel{display:grid;gap:20px;align-items:center;padding:24px;border:1px solid var(--border);border-radius:16px;background:var(--bg-secondary)}
article{grid-template-columns:1fr 1fr auto}
.panel{grid-template-columns:repeat(2,minmax(0,1fr))}
.wide,h2{grid-column:1/-1}
h2{font-size:1.1rem;margin:6px 0;overflow-wrap:anywhere}
label{display:grid;gap:8px;font-size:.88rem;min-width:0}
.input{width:100%;min-width:0}
small,p{color:var(--text-secondary);line-height:1.55;font-size:.86rem}
.active{color:var(--accent);font-weight:700}
[role=alert]{color:var(--danger,#df5454)}
@media(max-width:850px){article,.panel{grid-template-columns:minmax(0,1fr);padding:16px}}
</style>
