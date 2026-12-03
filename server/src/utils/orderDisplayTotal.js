// Old CDEK orders may have the carrier's charge in total, although the customer
// pays it to CDEK. Reconstruct the displayed sum from the saved item prices.
export function getOrderDisplayTotal(order) {
  const tariff = String(order?.deliveryTariffName || '').toLowerCase()
  const internal = tariff.includes('курьер по москве') || tariff.includes('внутренняя доставка') || tariff.includes('самовывоз')
  const cdek = !internal && (order?.deliveryTariffCode || order?.deliveryPickupPoint || order?.cdekOrderUuid || tariff.includes('сдэк') || tariff.includes('cdek'))
  if (!cdek || !Array.isArray(order?.items) || !order.items.length) return Number(order?.total || 0)
  const subtotal = order.items.reduce((sum, item) => sum + Math.round(Number(item.price || 0) * 100) * Number(item.quantity || 0), 0)
  return Math.max(0, subtotal - Math.round(Number(order.discountAmount || 0) * 100)) / 100
}
