export const DECEMBER_GIFT = Object.freeze({
  productId: 169,
  startsAt: '2026-12-09T21:00:00.000Z', // 10 December, 00:00 Moscow
  endsAt: '2026-12-31T21:00:00.000Z' // 1 January, 00:00 Moscow (exclusive)
})

export function giftCampaignState(now = new Date()) {
  const time = new Date(now).getTime()
  return time < Date.parse(DECEMBER_GIFT.startsAt) ? 'scheduled'
    : time < Date.parse(DECEMBER_GIFT.endsAt) ? 'active' : 'ended'
}

function usableProduct(product) {
  if (!product?.active || product.id !== DECEMBER_GIFT.productId || product.title !== 'Иглы для шприц-ручек') return false
  try {
    const specs = typeof product.specs === 'string' ? JSON.parse(product.specs || '{}') : product.specs
    return !specs?.dosages?.length
  } catch { return false }
}

export async function getDecemberGiftOffer(db, now = new Date()) {
  const state = giftCampaignState(now)
  const product = state === 'active' ? await db.product.findUnique({ where: { id: DECEMBER_GIFT.productId } }) : null
  return {
    ...DECEMBER_GIFT, serverNow: new Date(now).toISOString(), state,
    product: usableProduct(product) ? {
      id: product.id, title: product.title, image: product.image,
      stock: Math.max(0, product.stock), weight: Math.max(0, Number(product.weight) || 0), price: 0, quantity: 1
    } : null
  }
}

// Run in the creation transaction. A paid pack remains a separate line.
// Reserve the gift with existing stock tracking: payment will not deduct it
// twice, and cancellation returns it through releaseOrderStock.
export async function claimDecemberGift(tx, items, { now = new Date(), expected = false } = {}) {
  if (items.some(item => item.productId === DECEMBER_GIFT.productId && Number(item.price) === 0)) return null
  let gift = null
  if (giftCampaignState(now) === 'active' && items.some(item => Number(item.price) > 0 && Number(item.quantity) > 0)) {
    const product = await tx.product.findUnique({ where: { id: DECEMBER_GIFT.productId } })
    const paidQuantity = items.filter(item => item.productId === DECEMBER_GIFT.productId)
      .reduce((sum, item) => sum + Number(item.quantity), 0)
    if (usableProduct(product)) {
      const reserved = await tx.product.updateMany({
        where: { id: product.id, active: true, stock: { gte: paidQuantity + 1 } },
        data: { stock: { decrement: 1 } }
      })
      if (reserved.count === 1) gift = {
        productId: product.id, dosage: null, quantity: 1, price: 0,
        stockDeductedQuantity: 1, dosageStockDeducted: 0
      }
    }
  }
  if (expected && !gift) throw Object.assign(new Error('Подарок больше недоступен: акция завершилась или иглы закончились. Обновите корзину и повторите оформление.'), { status: 409 })
  return gift
}
