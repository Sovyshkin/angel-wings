import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import axios from 'axios'

export function useCheckoutGift(items, eligible) {
  const offer = ref(null)
  let timer, disposed = false, request = 0
  const gift = computed(() => {
    const product = offer.value?.product
    const paidPacks = items.value.filter(item => item.id === product?.id).reduce((sum, item) => sum + Number(item.quantity), 0)
    return eligible.value && offer.value?.state === 'active' && product?.stock > paidPacks ? product : null
  })
  const unavailable = computed(() => eligible.value && offer.value?.state === 'active' && !gift.value)
  async function refreshGift() {
    const current = ++request
    clearTimeout(timer)
    let delay = 60000
    try {
      const { data } = await axios.get('/api/products/checkout-gift', { timeout: 10000 })
      if (disposed || current !== request) return
      offer.value = data
      // Use server time; a buyer's device clock cannot enable or extend a gift.
      const boundary = Date.parse(data.state === 'scheduled' ? data.startsAt : data.endsAt)
      const remaining = boundary - Date.parse(data.serverNow)
      if (remaining > 0) delay = Math.min(delay, remaining + 100)
    } catch {
      if (current === request) offer.value = null
    } finally {
      if (!disposed && current === request) timer = setTimeout(refreshGift, delay)
    }
  }
  const onVisible = () => { if (!document.hidden) refreshGift() }
  onMounted(() => { refreshGift(); window.addEventListener('focus', refreshGift); document.addEventListener('visibilitychange', onVisible) })
  onBeforeUnmount(() => { disposed = true; request++; clearTimeout(timer); window.removeEventListener('focus', refreshGift); document.removeEventListener('visibilitychange', onVisible) })
  return { gift, unavailable, refreshGift }
}
