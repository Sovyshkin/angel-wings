import { reactive } from 'vue'

// Development-only, in-memory basket for reviewing checkout without a running API.
// This store never writes localStorage, syncs recovery, or creates orders.
export function createCheckoutPreviewCart() {
  const products = [
    { id: -1, title: 'ЛЛ-37', price: 8000, selectedDosage: '10мг/3мл', image: '/hero-assets/flagellin-pen.webp' },
    { id: -2, title: 'Тимозин Альфа', price: 16500, selectedDosage: '30мг/3мл', image: '/angel-wings-logo.svg' },
    { id: -3, title: 'Ти-пептин', price: 24000, selectedDosage: '30мг/3мл', image: '/angel-wings-logo.svg' }
  ]
  const cart = reactive({
    items: products.map(product => ({ ...product, cartKey: `${product.id}::${product.selectedDosage}`, quantity: 1, stock: 10, weight: 30, priceStatus: 'ok', categories: [] })),
    delivery: {},
    deliveryPrice: 0,
    get total() { return this.items.reduce((sum, item) => sum + item.price * item.quantity, 0) },
    get count() { return this.items.reduce((sum, item) => sum + item.quantity, 0) },
    get totalWeight() { return this.items.reduce((sum, item) => sum + item.weight * item.quantity, 0) },
    updateQuantity(id, quantity, dosage) {
      const item = this.items.find(item => item.id === id && item.selectedDosage === dosage)
      if (item) item.quantity = Math.max(1, Math.min(item.stock, quantity))
    },
    removeItem(id, dosage) { this.items = this.items.filter(item => item.id !== id || item.selectedDosage !== dosage) },
    clear() { this.items = []; this.delivery = {}; this.deliveryPrice = 0 },
    setDelivery(delivery) { this.delivery = delivery },
    setDeliveryPrice(price) { this.deliveryPrice = price },
    setMarketingConsent() {},
    async refreshPrices() { return { changes: [], problems: [] } },
    async syncRecovery() {}
  })
  return cart
}
