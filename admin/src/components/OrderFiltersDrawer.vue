<template>
  <Teleport to="body">
    <div class="order-filters-backdrop" @click.self="emit('close')">
      <section ref="panel" class="order-filters-drawer" role="dialog" aria-modal="true" aria-labelledby="order-filters-title" tabindex="-1" @keydown="handleKeys">
        <header class="order-filters-head">
          <div><span class="order-filters-eyebrow">УПРАВЛЕНИЕ ЗАКАЗАМИ</span><h2 id="order-filters-title">Фильтры <small v-if="count">{{ count }}</small></h2><p>Комбинируйте условия для точной выборки.</p></div>
          <button type="button" class="order-filters-close" aria-label="Закрыть фильтры" @click="emit('close')"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
        </header>
        <form class="order-filters-form" @submit.prevent="apply">
          <div class="order-filters-body">
            <div class="order-filters-presets"><span>Быстрый выбор</span><button type="button" @click="preset('shipping')">К отправке</button><button type="button" @click="preset('manual')">Ручные</button><button type="button" @click="preset('unpaid')">Ждут оплаты</button></div>
            <p class="order-filters-note">Период выбирается над списком. При поиске период не учитывается. Суммы — без доставки СДЭК.</p>
            <p v-if="optionsError" class="order-filters-error">{{ optionsError }} <button type="button" @click="loadOptions">Повторить</button></p>
            <details v-for="(group, index) in orderFilterGroups" :key="group.title" :open="index === 0 || group.fields.some(f => draft[f.key])" class="order-filters-group">
              <summary>{{ group.title }}<span>{{ group.fields.filter(f => draft[f.key]).length || '' }}</span></summary>
              <div class="order-filters-grid">
                <div v-for="field in group.fields" :key="field.key" :class="['order-filter-field', { 'order-filter-field--wide': field.type === 'multi' || field.key === 'origin' }]">
                  <fieldset v-if="field.type === 'multi'"><legend>{{ field.label }}</legend><div class="order-filters-choices"><label v-for="option in field.options" :key="option[0]" :class="{ selected: hasValue(field.key, option[0]) }"><input type="checkbox" :checked="hasValue(field.key, option[0])" @change="toggleValue(field.key, option[0])">{{ option[1] }}</label></div></fieldset>
                  <label v-else :for="`order-filter-${field.key}`">{{ field.label }}</label>
                  <select v-if="field.type !== 'multi' && (field.options || ['boolean','product','category','partner'].includes(field.type))" :id="`order-filter-${field.key}`" v-model="draft[field.key]" class="input" :disabled="optionsLoading && ['product','category','partner'].includes(field.type)">
                    <option value="">Любое значение</option><option v-for="option in optionsFor(field)" :key="option[0]" :value="String(option[0])">{{ option[1] }}</option>
                  </select>
                  <input v-else-if="field.type !== 'multi'" :id="`order-filter-${field.key}`" v-model="draft[field.key]" class="input" :type="field.type === 'number' ? 'number' : 'text'" :min="field.type === 'number' ? 0 : undefined" :step="field.step || '0.01'" :placeholder="field.placeholder || 'Не ограничено'" maxlength="200">
                </div>
              </div>
            </details>
          </div>
          <footer class="order-filters-footer"><p v-if="error" class="order-filters-error" role="alert">{{ error }}</p><div><button type="button" class="btn btn-secondary" @click="resetDraft">Сбросить</button><button type="submit" class="btn btn-primary">Показать заказы<span v-if="count"> · {{ count }}</span></button></div></footer>
        </form>
      </section>
    </div>
  </Teleport>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import axios from 'axios'
import { cleanOrderFilters, orderFilterGroups, orderFilterFields } from './orderFilterFields'
const props = defineProps({ modelValue: { type: Object, default: () => ({}) } })
const emit = defineEmits(['close', 'apply', 'options'])
const emptyFilters = () => Object.fromEntries(orderFilterFields.map(field => [field.key, '']))
const draft = ref({ ...emptyFilters(), ...props.modelValue })
function resetDraft() { draft.value = emptyFilters(); error.value = '' }
const panel = ref(null)
const error = ref('')
const optionsError = ref('')
const optionsLoading = ref(false)
const options = ref({ products: [], categories: [], partners: [] })
const count = computed(() => Object.keys(cleanOrderFilters(draft.value)).length)
const hasValue = (key, value) => String(draft.value[key] || '').split(',').includes(value)
function toggleValue(key, value) {
  const values = String(draft.value[key] || '').split(',').filter(Boolean)
  draft.value[key] = (values.includes(value) ? values.filter(v => v !== value) : [...values, value]).join(',')
}
function optionsFor(field) {
  if (field.options) return field.options
  if (field.type === 'boolean') return [['yes','Да'],['no','Нет']]
  if (field.type === 'product') return options.value.products.map(p => [p.id, `${p.title} · #${p.id}`])
  if (field.type === 'category') return options.value.categories.map(c => [c.id, c.name])
  return options.value.partners.map(p => [p.id, `${p.user?.name || p.user?.email || 'Партнёр'} · #${p.id}`])
}
async function loadOptions() {
  optionsLoading.value = true
  optionsError.value = ''
  try { options.value = (await axios.get('/api/admin/orders/filter-options')).data; emit('options', options.value) }
  catch { optionsError.value = 'Не удалось загрузить список товаров и партнёров.' }
  finally { optionsLoading.value = false }
}
function preset(type) {
  draft.value = { ...emptyFilters(), ...(type === 'shipping' ? { paymentStatuses: 'PAID', statuses: 'PENDING,PROCESSING' }
    : type === 'manual' ? { origin: 'ADMIN_MANUAL' } : { paymentStatuses: 'PENDING,FAILED' }) }
}
function apply() {
  error.value = ''
  for (const prefix of ['amount','quantity']) if (draft.value[`${prefix}Min`] !== undefined && draft.value[`${prefix}Max`] !== undefined && draft.value[`${prefix}Min`] !== '' && draft.value[`${prefix}Max`] !== '' && Number(draft.value[`${prefix}Min`]) > Number(draft.value[`${prefix}Max`])) {
    error.value = 'Минимальное значение не может быть больше максимального.'
    return
  }
  emit('apply', cleanOrderFilters(draft.value))
}
function handleKeys(event) {
  if (event.key === 'Escape') { event.preventDefault(); emit('close') }
  if (event.key !== 'Tab') return
  const elements = [...panel.value.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary')].filter(e => e.getClientRects().length)
  const first = elements[0], last = elements.at(-1)
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
let previousOverflow, previousFocus
onMounted(() => { previousOverflow = document.body.style.overflow; previousFocus = document.activeElement; document.body.style.overflow = 'hidden'; panel.value?.focus(); loadOptions() })
onBeforeUnmount(() => { document.body.style.overflow = previousOverflow; previousFocus?.focus?.() })
</script>
<style>
.order-filters-backdrop { position:fixed; inset:0; z-index:2000; display:flex; justify-content:flex-end; background:#05081199; backdrop-filter:blur(4px); animation:order-filter-fade .2s ease; }
.order-filters-drawer { width:min(600px,100%); height:100dvh; display:flex; flex-direction:column; background:var(--bg-card); color:var(--text-primary); border-left:1px solid var(--border); box-shadow:-24px 0 80px #0005; animation:order-filter-slide .3s cubic-bezier(.16,1,.3,1); outline:none; }
.order-filters-head { padding:28px 28px 22px; display:flex; align-items:flex-start; justify-content:space-between; gap:16px; border-bottom:1px solid var(--border); }
.order-filters-eyebrow { font-size:10px; font-weight:700; letter-spacing:.14em; color:var(--accent); }
.order-filters-head h2 { font-size:26px; margin:9px 0 6px; }.order-filters-head h2 small { font-size:14px; padding:3px 8px; background:var(--accent-dim); color:var(--accent); border-radius:8px; }
.order-filters-head p,.order-filters-note { margin:0; font-size:12px; line-height:1.6; color:var(--text-secondary); }
.order-filters-close { flex-shrink:0; width:38px; height:38px; display:grid; place-items:center; background:var(--bg-secondary); border:1px solid var(--border); border-radius:12px; color:var(--text-primary); cursor:pointer; }
.order-filters-form { display:flex; flex-direction:column; min-height:0; flex:1; }.order-filters-body { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:22px 28px; }
.order-filters-presets { display:flex; flex-wrap:wrap; gap:7px; margin-bottom:13px; align-items:center; }.order-filters-presets span { width:100%; font-size:11px; color:var(--text-muted); margin-bottom:2px; }
.order-filters-presets button { border:1px solid var(--border); border-radius:9px; background:var(--bg-secondary); color:var(--text-primary); padding:7px 10px; cursor:pointer; font:inherit; font-size:12px; }.order-filters-presets button:hover { border-color:var(--accent); }
.order-filters-group { border-bottom:1px solid var(--border); padding:18px 0; }.order-filters-group summary { display:flex; align-items:center; gap:10px; cursor:pointer; font-size:14px; font-weight:600; list-style:none; }.order-filters-group summary::after { content:'+'; margin-left:auto; color:var(--text-muted); font-size:20px; font-weight:400; }.order-filters-group[open] summary::after { content:'−'; }.order-filters-group summary span { color:var(--accent); font-size:12px; }
.order-filters-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:17px 14px; margin-top:20px; }.order-filter-field { min-width:0; display:flex; flex-direction:column; gap:7px; }.order-filter-field--wide { grid-column:1/-1; }.order-filter-field label,.order-filter-field legend { font-size:12px; color:var(--text-secondary); }.order-filter-field .input { min-width:0; width:100%; font-size:13px; padding:10px 12px; border-radius:10px; }.order-filter-field fieldset { border:0; margin:0; padding:0; }.order-filter-field legend { margin-bottom:9px; }
.order-filters-choices { display:flex; flex-wrap:wrap; gap:7px; }.order-filters-choices label { display:flex; align-items:center; gap:6px; border:1px solid var(--border); padding:8px 10px; border-radius:9px; cursor:pointer; background:var(--bg-secondary); }.order-filters-choices label.selected { color:var(--accent); background:var(--accent-dim); border-color:var(--accent); }.order-filters-choices input { margin:0; accent-color:var(--accent); }
.order-filters-footer { padding:18px 28px calc(18px + env(safe-area-inset-bottom)); border-top:1px solid var(--border); background:var(--bg-card); }.order-filters-footer>div { display:flex; gap:12px; }.order-filters-footer .btn-primary { flex:1; }.order-filters-error { color:#f87171; font-size:12px; margin:0 0 12px; }
@keyframes order-filter-slide { from { transform:translateX(100%); } to { transform:none; } }@keyframes order-filter-fade { from { opacity:0; } to { opacity:1; } }
@media(max-width:600px) { .order-filters-head { padding:22px 18px 18px; }.order-filters-body { padding:18px; }.order-filters-footer { padding-inline:18px; }.order-filters-head h2 { font-size:24px; } }
@media(prefers-reduced-motion:reduce) { .order-filters-backdrop,.order-filters-drawer { animation:none; } }
</style>
