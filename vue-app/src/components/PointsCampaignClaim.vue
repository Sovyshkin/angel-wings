<template>
  <div v-if="visible" class="campaign-backdrop" @click.self="dismissed = true">
    <section class="campaign-card" role="dialog" aria-modal="true" aria-labelledby="campaign-title">
      <button class="campaign-close" type="button" aria-label="Закрыть" @click="dismissed = true">×</button>
      <span class="campaign-eyebrow">Подарок Angel Wings</span>
      <img v-if="offer?.imageUrl" class="campaign-image" :src="offer.imageUrl" alt="" />
      <div v-else class="campaign-orbit" aria-hidden="true"><span>{{ amountLabel }}</span></div>
      <h2 id="campaign-title">{{ offer?.title || 'Получить подарок' }}</h2>
      <p v-if="offer">{{ offer.body }}</p>
      <p v-else-if="!enabled">Войдите в аккаунт, на который пришло письмо, чтобы получить подарок.</p>
      <p v-else-if="loading">Проверяем ваше предложение…</p>
      <p v-else-if="status === 'claimed'">Вы уже получили эти баллы. Проверьте баланс в личном кабинете.</p>
      <p v-else-if="status === 'error'">Не удалось проверить предложение. Попробуйте ещё раз.</p>
      <p v-else>Для этого аккаунта предложение не найдено. Проверьте, что вы вошли под адресом, на который пришло письмо.</p>
      <div v-if="offer" class="campaign-terms"><span>1 балл = 1 ₽</span><span v-if="offer.claimUntil">Получить до {{ new Date(offer.claimUntil).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short' }) }} (МСК)</span><span>{{ offer.validityDays ? `Действуют ${offer.validityDays} дней после получения` : 'Действуют 1 месяц после получения' }}</span></div>
      <p v-if="error" class="campaign-error" role="alert">{{ error }}</p>
      <button v-if="offer" class="campaign-claim" type="button" :disabled="claiming" @click="claim">{{ claiming ? 'Начисляем…' : buttonLabel }}</button>
      <button v-else-if="!enabled" class="campaign-claim" type="button" @click="signIn">Войти в аккаунт</button>
      <button v-else-if="status === 'error'" class="campaign-claim" type="button" @click="loadOffer">Повторить</button>
      <button class="campaign-later" type="button" @click="dismissed = true">Позже</button>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({ enabled: { type: Boolean, default: false } })
const emit = defineEmits(['claimed'])
const route = useRoute()
const router = useRouter()
const legacyKey = 'points-4000-2026-10-30'
const offer = ref(null)
const dismissed = ref(false)
const claiming = ref(false)
const loading = ref(false)
const status = ref('')
const error = ref('')
const invited = computed(() => typeof route.query.claim === 'string' && /^(?:points-4000-2026-10-30|gift-[0-9-]{10}-[a-f\d]{8})$/.test(route.query.claim))
const amountLabel = computed(() => Number(offer.value?.amount || 4000).toLocaleString('ru-RU'))
const buttonLabel = computed(() => String(offer.value?.buttonText || 'Получить {{points}} баллов').replace(/\{\{\s*points\s*\}\}/gi, amountLabel.value))
const visible = computed(() => route.path !== '/auth' && !dismissed.value && status.value !== 'claimed' && (Boolean(offer.value) || invited.value))

async function loadOffer() {
  if (!props.enabled) return
  loading.value = true
  status.value = ''
  try {
    const { data } = await axios.get('/api/points/campaign/offer', { params: invited.value ? { claim: route.query.claim } : {} })
    offer.value = data?.offer || null
    status.value = data?.claimed ? 'claimed' : 'unavailable'
  } catch {
    offer.value = null
    status.value = 'error'
  } finally {
    loading.value = false
  }
}

watch([() => props.enabled, () => route.query.claim, () => route.path], ([enabled, claim, path], [previousEnabled, previousClaim, previousPath] = []) => {
  if (invited.value && (previousClaim !== claim || (path === '/' && previousPath !== path))) dismissed.value = false
  if (!enabled) { offer.value = null; return }
  if (enabled !== previousEnabled || claim !== previousClaim || (path === '/' && previousPath === '/auth')) loadOffer()
}, { immediate: true })

function reopenRestoredPage(event) {
  if (!event.persisted || !props.enabled || claiming.value) return
  dismissed.value = false
  loadOffer()
}

onMounted(() => window.addEventListener('pageshow', reopenRestoredPage))
onBeforeUnmount(() => window.removeEventListener('pageshow', reopenRestoredPage))

function signIn() {
  dismissed.value = true
  router.push({ path: '/auth', query: { claim: invited.value ? route.query.claim : legacyKey } })
}

async function claim() {
  if (claiming.value) return
  claiming.value = true
  error.value = ''
  let nextOffer = false
  try {
    const { data } = await axios.post('/api/points/campaign/claim', { campaignKey: offer.value?.campaignKey || legacyKey })
    offer.value = null
    status.value = 'claimed'
    if (invited.value) router.replace({ path: route.path, query: { ...route.query, claim: undefined } })
    emit('claimed', data)
    nextOffer = !invited.value
  } catch (cause) {
    error.value = cause?.response?.data?.error || 'Не удалось начислить баллы. Попробуйте ещё раз.'
  } finally { claiming.value = false }
  if (nextOffer) loadOffer()
}
</script>

<style scoped>
.campaign-backdrop{position:fixed;inset:0;z-index:10020;display:grid;place-items:center;padding:20px;background:rgba(3,6,20,.76);backdrop-filter:blur(12px)}
.campaign-card{position:relative;isolation:isolate;width:min(100%,480px);overflow:hidden;padding:36px 38px 28px;border:1px solid rgba(166,188,255,.34);border-radius:28px;background:radial-gradient(circle at 50% 2%,rgba(42,93,219,.38),transparent 49%),#111521;box-shadow:0 28px 90px rgba(0,0,0,.45);color:#f7f8ff;text-align:center}
.campaign-card::before{content:"";position:absolute;z-index:-1;inset:0;background:linear-gradient(130deg,rgba(255,255,255,.08),transparent 40%)}
.campaign-close{position:absolute;top:15px;right:18px;border:0;background:transparent;color:#aeb7d4;font-size:31px;line-height:1;cursor:pointer}
.campaign-eyebrow{color:#a8bdff;font-size:12px;font-weight:700;letter-spacing:.19em;text-transform:uppercase}
.campaign-orbit{width:178px;height:178px;margin:24px auto 20px;display:grid;place-items:center;border:1px solid rgba(171,197,255,.58);border-radius:50%;background:radial-gradient(circle at 34% 28%,#74a7ff 0,#214fae 37%,#101f52 72%,#09112f 100%);box-shadow:inset 0 0 28px #9bc6ff60,0 0 55px #4f86ff65;transform:rotate(-9deg)}
.campaign-orbit span{font-size:46px;font-weight:800;letter-spacing:-.06em;color:#fff;text-shadow:0 2px 18px #b8d6ff}
.campaign-image{display:block;width:min(100%,320px);max-height:220px;object-fit:contain;margin:20px auto}
h2{margin:0 0 12px;font-size:30px;line-height:1.12;letter-spacing:-.035em}
p{margin:0;color:#c3c8d7;font-size:15px;line-height:1.55}
p strong{color:#fff}
.campaign-terms{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:22px 0 25px}
.campaign-terms span{padding:7px 11px;border:1px solid rgba(174,191,238,.2);border-radius:30px;color:#b5c9ff;background:#ffffff0c;font-size:12px}
.campaign-claim{width:100%;min-height:52px;border:0;border-radius:14px;background:#a8baff;color:#111a34;font-size:16px;font-weight:800;cursor:pointer;box-shadow:0 10px 28px #5c84ff40}
.campaign-claim:disabled{opacity:.65;cursor:wait}
.campaign-later{margin-top:14px;padding:7px;border:0;background:transparent;color:#aeb6d0;cursor:pointer}
.campaign-error{margin:0 0 12px;color:#ff9c9c}
@media(max-width:520px){.campaign-card{padding:29px 22px 20px}.campaign-orbit{width:146px;height:146px}.campaign-orbit span{font-size:38px}h2{font-size:25px}}
@media(prefers-reduced-motion:no-preference){.campaign-card{animation:campaign-arrive .36s cubic-bezier(.17,.85,.3,1) both}@keyframes campaign-arrive{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}}
</style>
