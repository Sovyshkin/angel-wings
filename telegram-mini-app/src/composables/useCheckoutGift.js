import { calculateOffers, offerSummary } from '../../../server/src/utils/checkoutRules.js'
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import axios from 'axios'

export function useCheckoutGift(items, eligible, amount, hasPromo) {
  const offer = ref(null)
  let timer, disposed = false, request = 0
  const offers = computed(() => calculateOffers(eligible.value ? offer.value?.rules || [] : [], items.value, amount.value, hasPromo.value))
  const expectedOffers = computed(() => offer.value?.rules ? offerSummary(offers.value) : undefined)
  async function refreshGift() {
    const current = ++request
    clearTimeout(timer)
    let delay = 60000
    try {
      const { data } = await axios.get('/api/products/checkout-gift', { timeout: 10000 })
      if (disposed || current !== request) return
      offer.value = data
      // Use server time; a buyer's device clock cannot enable or extend a gift.
      const boundary = Date.parse(data.next)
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
  return { offers, expectedOffers, refreshGift }
}
