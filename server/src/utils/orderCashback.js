import { getBilledOrderTotal } from './orderEditAmounts.js'
import { creditUserPoints, USER_POINT_TYPES } from './userPoints.js'

const STARTS_AT = Date.parse('2026-12-22T00:00:00+03:00')
const ENDS_AT = Date.parse('2027-01-01T00:00:00+03:00')

// Call inside the transaction that changes the order. The order write
// serializes concurrent payment notifications in SQLite.
export async function syncOrderCashback(tx, orderId, { confirmedPayment = false, createdById = null } = {}) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      userId: true, createdAt: true, status: true, paymentStatus: true, total: true,
      unbilledAdjustment: true, discountAmount: true,
      items: { select: { quantity: true, price: true } }
    }
  })
  if (!order?.userId || order.createdAt < STARTS_AT || order.createdAt >= ENDS_AT) return

  const batchId = `order-cashback-2026:${orderId}`
  const transactions = await tx.userPointTransaction.findMany({
    where: {
      batchId, orderId,
      type: { in: [USER_POINT_TYPES.ORDER_CASHBACK, USER_POINT_TYPES.ORDER_CASHBACK_REVERSAL] }
    },
    orderBy: { id: 'asc' },
    select: { amount: true }
  })
  let credited = 0
  let largestAward = 0
  for (const { amount } of transactions) {
    credited += amount
    largestAward = Math.max(largestAward, credited)
  }

  const paid = order.paymentStatus === 'PAID' && !['CANCELLED', 'RETURNED'].includes(order.status)
  const subtotal = order.items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0)
  const netGoods = Math.max(0, subtotal - Math.round((order.discountAmount || 0) * 100))
  const billedTotal = Math.round(getBilledOrderTotal(order) * 100)
  const delivery = Math.max(0, Math.round(order.total * 100) - netGoods)
  const eligiblePoints = Math.max(0, Math.floor(Math.min(netGoods, billedTotal - delivery) / 1000))
  const expected = paid ? (confirmedPayment ? eligiblePoints : Math.min(eligiblePoints, largestAward)) : 0
  const amount = expected - credited

  if (amount > 0) {
    await creditUserPoints(tx, {
      userId: order.userId, orderId, batchId, amount, createdById,
      type: USER_POINT_TYPES.ORDER_CASHBACK,
      message: `10% баллами за заказ №${orderId}`
    })
  } else if (amount < 0) {
    // Keep the full adjustment even if the customer already spent the points.
    // Future credits cover a negative balance before it can be spent again.
    const user = await tx.user.update({
      where: { id: order.userId },
      data: { pointsBalance: { increment: amount } },
      select: { pointsBalance: true }
    })
    await tx.userPointTransaction.create({
      data: {
        userId: order.userId, orderId, batchId, amount, createdById, balanceAfter: user.pointsBalance,
        type: USER_POINT_TYPES.ORDER_CASHBACK_REVERSAL,
        message: `Корректировка бонусов за заказ №${orderId}`
      }
    })
  }
}
