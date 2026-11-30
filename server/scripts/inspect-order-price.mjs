import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const orderId = Number(process.argv[2])
if (!Number.isSafeInteger(orderId) || orderId <= 0) {
  console.error('Укажите номер заказа: npm run order:price-inspect -- 921')
  process.exit(1)
}

const db = new PrismaClient()
try {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true, createdAt: true, updatedAt: true, origin: true, status: true, paymentStatus: true,
      total: true, paymentAmount: true, unbilledAdjustment: true,
      deliveryPrice: true, deliveryTariffCode: true, deliveryPickupPoint: true,
      discountAmount: true, userPointsUsed: true, partnerBonusAmount: true,
      items: { select: { id: true, productId: true, dosage: true, quantity: true, price: true,
        product: { select: { title: true, price: true } } } }
    }
  })
  if (!order) throw new Error(`Заказ #${orderId} не найден`)
  const productIds = [...new Set(order.items.map(item => item.productId))]
  const [priceChanges, editLogs] = await Promise.all([
    db.productPriceChange.findMany({ where: { productId: { in: productIds } },
      orderBy: { createdAt: 'asc' }, select: { productId: true, createdAt: true, before: true, after: true, source: true } }),
    db.orderEditLog.findMany({ where: { orderId }, orderBy: { createdAt: 'asc' },
      select: { createdAt: true, beforeJson: true, afterJson: true } })
  ])
  const parse = value => { try { return JSON.parse(value) } catch { return value } }
  const financialEdit = value => {
    const edit = parse(value)
    if (!edit || typeof edit !== 'object') return null
    return {
      total: edit.total ?? null,
      discountAmount: edit.discountAmount ?? null,
      paymentAmount: edit.paymentAmount ?? null,
      items: Array.isArray(edit.items) ? edit.items.map(item => ({
        id: item.id, productId: item.productId, dosage: item.dosage,
        quantity: item.quantity, price: item.price
      })) : null
    }
  }
  console.log(JSON.stringify({
    order: {
      ...order,
      items: order.items.map(({ product, ...item }) => ({ ...item, title: product.title, currentCatalogPrice: product.price }))
    },
    priceChanges: priceChanges.map(change => ({ ...change, before: parse(change.before), after: parse(change.after) })),
    orderEdits: editLogs.map(log => ({ createdAt: log.createdAt,
      before: financialEdit(log.beforeJson), after: financialEdit(log.afterJson) }))
  }, null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
