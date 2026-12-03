import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import axios from 'axios'
import { pushAddToCart, pushRemoveFromCart } from '../utils/ecommerce'

export const useCartStore = defineStore('cart', () => {
  const CHECKOUT_REQUEST_KEY = 'peptidi_checkout_request_guard'
  const items = ref(JSON.parse(localStorage.getItem('peptidi_cart') || '[]'))
  const lastAddedId = ref(null)
  let recoverySyncTimer = null
  
  // Delivery info
  const delivery = ref(JSON.parse(localStorage.getItem('peptidi_delivery') || '{}'))
  const deliveryPrice = ref(0)
  const deliveryMethods = ref([])
  
  const total = computed(() => items.value.reduce((sum, item) => sum + item.price * item.quantity, 0))
  const totalWithDelivery = computed(() => total.value + deliveryPrice.value)
  const count = computed(() => items.value.reduce((sum, item) => sum + item.quantity, 0))
  
  // Calculate total weight for delivery (in grams)
  const totalWeight = computed(() =>
    items.value.reduce((sum, item) => {
      const itemWeight = Math.max(0, parseInt(item.weight) || 0)
      return sum + itemWeight * item.quantity
    }, 0)
  )
  
  function getItemKey(item) {
    return `${item.id}::${item.selectedDosage || ''}`
  }

  function addItem(product) {
    const normalizedWeight = Math.max(0, parseInt(product.weight) || 0)
    const productKey = getItemKey(product)
    const existing = items.value.find(i => getItemKey(i) === productKey)
    if (existing) {
      existing.quantity++
    } else {
      items.value.push({ ...product, weight: normalizedWeight, quantity: 1, cartKey: productKey })
    }
    pushAddToCart(product, 1)
    lastAddedId.value = product.id
    save()
  }
  
  function removeItem(productId, selectedDosage = null) {
    const key = `${productId}::${selectedDosage || ''}`
    const item = items.value.find(i => getItemKey(i) === key)
    if (item) {
      pushRemoveFromCart(item, item.quantity)
    }
    items.value = items.value.filter(i => getItemKey(i) !== key)
    save()
  }
  
  function updateQuantity(productId, quantity, selectedDosage = null) {
    const key = `${productId}::${selectedDosage || ''}`
    const item = items.value.find(i => getItemKey(i) === key)
    if (item) {
      const previousQuantity = Math.max(1, Number(item.quantity) || 1)
      const nextQuantity = Math.max(1, quantity)
      const delta = nextQuantity - previousQuantity

      if (delta > 0) {
        pushAddToCart(item, delta)
      } else if (delta < 0) {
        pushRemoveFromCart(item, Math.abs(delta))
      }

      item.quantity = nextQuantity
      save()
    }
  }
  
  function setDelivery(info) {
    delivery.value = info
    saveDelivery()
  }
  
  function setDeliveryPrice(price) {
    deliveryPrice.value = price
  }
  
  function setDeliveryMethods(methods) {
    deliveryMethods.value = methods
  }
  
  function saveDelivery() {
    localStorage.setItem('peptidi_delivery', JSON.stringify(delivery.value))
  }
  
  function clear() {
    items.value = []
    delivery.value = {}
    deliveryPrice.value = 0
    deliveryMethods.value = []
    save()
    saveDelivery()
    try {
      sessionStorage.removeItem(CHECKOUT_REQUEST_KEY)
    } catch {
      // noop
    }
  }
  
  function save() {
    localStorage.setItem('peptidi_cart', JSON.stringify(items.value))
    scheduleRecoverySync()
  }

  async function refreshPrices() {
    if (!items.value.length) return { changes: [], problems: [] }
    const { data } = await axios.post('/api/products/cart-prices', {
      items: items.value.map(item => ({ productId: item.id, selectedDosage: item.selectedDosage || null }))
    })
    if (!Array.isArray(data.prices) || data.prices.length !== items.value.length) throw new Error('Не удалось проверить цены товаров')
    const changes = []
    const problems = []
    let updated = false
    for (const line of data.prices) {
      const item = items.value.find(value => value.id === line.productId && (value.selectedDosage || null) === line.selectedDosage)
      if (!item) continue
      if (item.priceStatus !== line.status) {
        item.priceStatus = line.status
        updated = true
      }
      if (line.status !== 'ok') {
        problems.push(line.status === 'select_dosage'
          ? `Выберите актуальную дозировку товара «${line.title || item.title}» в каталоге`
          : `Товар «${item.title}» больше недоступен`)
        continue
      }
      // The response stock is specific to the selected dosage.
      if (Number.isFinite(Number(line.stock)) && line.stock != null && item.stock !== Number(line.stock)) {
        item.stock = Math.max(0, Number(line.stock))
        updated = true
      }
      const currentPrice = Number(line.price)
      if (!Number.isFinite(currentPrice) || currentPrice < 0) continue
      if (Math.round(Number(item.price) * 100) !== Math.round(currentPrice * 100)) {
        changes.push(`${item.title}: ${Number(item.price).toLocaleString('ru-RU')} → ${currentPrice.toLocaleString('ru-RU')} ₽`)
        item.price = currentPrice
        updated = true
      }
    }
    if (updated) save()
    return { changes, problems }
  }

  function getMarketingConsent() {
    return localStorage.getItem('peptidi_marketing_consent') === 'true'
  }

  async function syncRecovery() {
    if (!localStorage.getItem('peptidi_token')) return
    try {
      await axios.put('/api/recovery/cart', {
        marketingConsent: getMarketingConsent(),
        items: items.value.map(item => ({
          productId: item.id,
          quantity: item.quantity,
          selectedDosage: item.selectedDosage || null
        }))
      })
    } catch (error) {
      console.warn('[RECOVERY] cart sync failed', error?.response?.data?.error || error?.message)
    }
  }

  function scheduleRecoverySync() {
    if (recoverySyncTimer) clearTimeout(recoverySyncTimer)
    recoverySyncTimer = setTimeout(syncRecovery, 700)
  }

  function setMarketingConsent(value) {
    localStorage.setItem('peptidi_marketing_consent', value === true ? 'true' : 'false')
    scheduleRecoverySync()
  }
  
  return { 
    items, total, totalWithDelivery, count, totalWeight, 
    lastAddedId, delivery, deliveryPrice, deliveryMethods,
    addItem, removeItem, updateQuantity, clear, 
    setDelivery, setDeliveryPrice, setDeliveryMethods, saveDelivery,
    syncRecovery, setMarketingConsent, refreshPrices
  }
})
