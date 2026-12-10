import test from 'node:test'
import assert from 'node:assert/strict'
import { allocateOrderFinancials, allocateOrderItems, formatOrderComposition, getOrderProductCost, getOrderReportAmounts, getReportOrderWhere, getReportPartnerName } from './partnerOrdersReport.js'

test('all-orders report has no partner filter, while partner report retains it', () => {
  assert.deepEqual(getReportOrderWhere(true, [7]), {})
  assert.deepEqual(getReportOrderWhere(false, [7]), {
    OR: [
      { partnerId: { not: null } },
      { commission: { isNot: null } },
      { promoCodeId: { in: [7] } }
    ]
  })
  assert.equal(getReportPartnerName(null, null), 'Без партнёра')
  assert.equal(getReportPartnerName(null, 12), 'Партнёр #12')
})

test('item discounts reconcile to the order total to the kopeck', () => {
  const order = {
    discountAmount: 100,
    items: [
      { price: 5000, quantity: 1 },
      { price: 3000, quantity: 1 },
      { price: 2000, quantity: 1 }
    ]
  }
  const lines = allocateOrderItems(order)
  assert.deepEqual(lines.map(line => line.gross), [5000, 3000, 2000])
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.net * 100), 0), 990000)
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.discount * 100), 0), 10000)
})

test('discount allocation never makes a tiny line negative', () => {
  const order = { discountAmount: 0.60, items: Array.from({ length: 101 }, () => ({ price: 0.01, quantity: 1 })) }
  const lines = allocateOrderItems(order)
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.discount * 100), 0), 60)
  assert.ok(lines.every(line => line.net >= 0))
})

test('report cost uses selected dosage and reconciles item, order and report totals', () => {
  const order = { items: [
    { productId: 1, dosage: '10 мг', quantity: 2, price: 5000, product: { costPrice: 1200, specs: JSON.stringify({ dosages: [{ dosage: '10 мг', costPrice: 1800 }] }) } },
    { productId: 2, quantity: 3, price: 1000, product: { costPrice: 450, specs: '{}' } }
  ] }
  const lines = allocateOrderItems(order)
  assert.deepEqual(lines.map(line => [line.unitCost, line.cost]), [[1800, 3600], [450, 1350]])
  assert.equal(getOrderProductCost(order), 4950)
  assert.equal(lines.reduce((sum, line) => sum + line.cost, 0), getOrderProductCost(order))
})

test('paid order charges are allocated to products to the kopeck, while order total stays separate', () => {
  const order = {
    total: 300, paymentStatus: 'PAID', paymentType: 'card', discountAmount: 0,
    commission: { amount: 45, percentage: 15 },
    items: [
      { price: 100, quantity: 1, product: { costPrice: 20 } },
      { price: 100, quantity: 1, product: { costPrice: 20 } },
      { price: 100, quantity: 1, product: { costPrice: 20 } }
    ]
  }
  const amounts = getOrderReportAmounts(order)
  const lines = allocateOrderFinancials(order, amounts)
  assert.deepEqual(lines.map(line => line.paid), [100, 100, 100])
  assert.deepEqual(lines.map(line => line.commission), [15, 15, 15])
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.tax * 100), 0), Math.round(amounts.tax * 100))
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.acquiring * 100), 0), Math.round(amounts.acquiring * 100))
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.balance * 100), 0), Math.round((amounts.balance - 45) * 100))
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.profit * 100), 0), Math.round((amounts.balance - 45 - 60) * 100))
})

test('final total including admin adjustments is spread proportionally without changing source order amounts', () => {
  const order = {
    total: 350, unbilledAdjustment: 50, paymentStatus: 'PAID', discountAmount: 30,
    commission: { amount: 32, percentage: 10 },
    items: [{ price: 100, quantity: 1 }, { price: 200, quantity: 1 }]
  }
  const amounts = getOrderReportAmounts(order)
  const lines = allocateOrderFinancials(order, amounts)
  assert.deepEqual(lines.map(line => line.net), [90, 180])
  assert.deepEqual(lines.map(line => line.paid), [116.67, 233.33])
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.commission * 100), 0), 3200)
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.tax * 100), 0), Math.round(amounts.tax * 100))
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.acquiring * 100), 0), Math.round(amounts.acquiring * 100))
  assert.equal(order.total, 350)
  const unpaid = allocateOrderFinancials({ ...order, paymentStatus: 'PENDING' }, getOrderReportAmounts({ ...order, paymentStatus: 'PENDING' }))
  assert.ok(unpaid.every(line => line.paid === 0 && line.profit === null))
})

test('financial columns include only paid orders and label estimated acquiring', () => {
  const paid = getOrderReportAmounts({ total: 10000, paymentStatus: 'PAID', paymentId: 'pay-1', acquiringFee: null })
  assert.deepEqual(paid, {
    revenue: 10000, siteRevenue: 10000, externalRevenue: 0, tax: 1141.2, acquiring: 250,
    acquiringSource: 'Оценка: способ оплаты неизвестен, 2.5%', balance: 8608.8
  })
  const unpaid = getOrderReportAmounts({ total: 10000, paymentStatus: 'PENDING', paymentId: 'pay-2', acquiringFee: null })
  assert.equal(unpaid.revenue, 0)
  assert.equal(unpaid.tax, 0)
  assert.equal(unpaid.acquiring, 0)
  const actual = getOrderReportAmounts({ total: 10000, paymentStatus: 'PAID', paymentId: 'pay-3', acquiringFee: 125.43 })
  assert.equal(actual.acquiring, 125.43)
  assert.equal(actual.acquiringSource, 'Фактическая сумма')
  const editedPaid = getOrderReportAmounts({ total: 15000, paymentAmount: 10000, unbilledAdjustment: 5000, paymentStatus: 'PAID', paymentType: 'card' })
  assert.equal(editedPaid.revenue, 15000)
  assert.equal(editedPaid.tax, 1711.8)
  assert.equal(editedPaid.acquiring, 250)
})

test('edited existing rows receive turnover at current prices; gifts receive zero', () => {
  const order = {
    total: 60000, paymentAmount: 100000, unbilledAdjustment: -40000,
    paymentStatus: 'PAID', paymentType: 'card',
    items: [{ price: 60000, quantity: 1, adminUnbilled: true }, { price: 0, quantity: 1 }]
  }
  const amounts = getOrderReportAmounts(order)
  assert.equal(amounts.revenue, 60000)
  assert.deepEqual(allocateOrderFinancials(order, amounts).map(line => line.paid), [60000, 0])
  const gifted = { ...order, total: 0, unbilledAdjustment: -100000, items: [{ price: 0, quantity: 1, adminUnbilled: true }] }
  assert.equal(getOrderReportAmounts(gifted).revenue, 0)
  assert.equal(allocateOrderFinancials(gifted, getOrderReportAmounts(gifted))[0].paid, 0)
})

test('manual product after bank payment is included without acquiring on its external amount', () => {
  const order = {
    total: 64395, paymentAmount: 48600, unbilledAdjustment: 15795,
    paymentStatus: 'PAID', paymentType: 'card', discountAmount: 11155,
    commission: { amount: 7083.45, percentage: 11 },
    items: [
      { price: 16000, quantity: 2, product: { costPrice: 3000 } },
      { price: 26000, quantity: 1, product: { costPrice: 4000 } },
      { price: 17550, quantity: 1, adminUnbilled: true, adminAddedById: 1, product: { costPrice: 2000 } }
    ]
  }
  const amounts = getOrderReportAmounts(order)
  const lines = allocateOrderFinancials(order, amounts)
  assert.deepEqual([amounts.siteRevenue, amounts.externalRevenue, amounts.revenue], [48600, 15795, 64395])
  assert.deepEqual(lines.map(line => line.sitePaid), [26813.79, 21786.21, 0])
  assert.deepEqual(lines.map(line => line.externalPaid), [0, 0, 15795])
  assert.equal(lines[2].net, 15795)
  assert.equal(lines[2].acquiring, 0)
  assert.ok(lines[2].tax > 0)
  assert.ok(lines[2].commission > 0)
  for (const key of ['paid', 'tax', 'acquiring', 'commission', 'balance']) {
    const total = lines.reduce((sum, line) => sum + Math.round(line[key] * 100), 0) / 100
    const expected = key === 'paid' ? amounts.revenue : key === 'commission' ? order.commission.amount
      : key === 'balance' ? amounts.balance - order.commission.amount : amounts[key]
    assert.equal(total, Math.round(expected * 100) / 100, key)
  }
})

test('manual-only addition outside the site has no acquiring estimate', () => {
  const order = {
    total: 500, unbilledAdjustment: 500, paymentStatus: 'PAID', paymentType: 'card',
    items: [{ price: 500, quantity: 1, adminUnbilled: true }]
  }
  const amounts = getOrderReportAmounts(order)
  const [line] = allocateOrderFinancials(order, amounts)
  assert.equal(amounts.siteRevenue, 0)
  assert.equal(amounts.externalRevenue, 500)
  assert.equal(amounts.acquiring, 0)
  assert.equal(line.sitePaid, 0)
  assert.equal(line.externalPaid, 500)
  assert.equal(line.acquiring, 0)
})

test('partner report distinguishes card and SBP acquiring', () => {
  const sbp = getOrderReportAmounts({ total: 10000, paymentAmount: 9000, paymentStatus: 'PAID', paymentType: 'sbp' })
  const card = getOrderReportAmounts({ total: 10000, paymentStatus: 'PAID', paymentType: 'card' })
  assert.equal(sbp.acquiring, 36)
  assert.equal(sbp.acquiringSource, 'Расчёт: СБП 0,4%')
  assert.equal(card.acquiring, 250)
  assert.equal(card.acquiringSource, 'Расчёт: карта 2,5%')
})

test('main Excel report shows every item with quantity, dosage, price and discount', () => {
  const composition = formatOrderComposition([
    { title: 'Эпиталон, 10 мг', quantity: 1, price: 5000, gross: 5000, discount: 500, net: 4500 },
    { title: 'Товар 2', quantity: 2, price: 1500, gross: 3000, discount: 0, net: 3000 }
  ])
  assert.match(composition, /Эпиталон, 10 мг — 1 шт\. × 5\s?000 ₽ = 5\s?000 ₽ \(после скидки 4\s?500 ₽\)/)
  assert.match(composition, /Товар 2 — 2 шт\. × 1\s?500 ₽ = 3\s?000 ₽/)
  assert.equal(composition.split('\n').length, 2)
})


test('Moscow courier is a separate undiscounted position with no partner commission; CDEK is excluded', () => {
  const order = {
    total: 1590, discountAmount: 100, deliveryPrice: 690,
    deliveryTariffName: 'Курьер по Москве (внутренняя доставка)',
    paymentStatus: 'PAID', commission: { amount: 90 },
    items: [{ productId: 1, quantity: 1, price: 1000, product: { costPrice: 200 } }]
  }
  const amounts = { revenue: 1590, siteRevenue: 1590, tax: 181.45, acquiring: 39.75 }
  const lines = allocateOrderFinancials(order, amounts)
  assert.equal(lines.length, 2)
  assert.equal(lines[1].item.product.title, 'Доставка по Москве')
  assert.equal(lines[1].net, 690)
  assert.equal(lines[1].discount, 0)
  assert.equal(lines[1].commission, 0)
  assert.equal(lines[0].commission, 90)
  assert.equal(lines.reduce((sum, line) => sum + line.paid, 0), 1590)
  assert.equal(lines.reduce((sum, line) => sum + Math.round(line.tax * 100), 0), 18145)
  assert.equal(allocateOrderFinancials({ ...order, deliveryTariffCode: 136 }, amounts).length, 1)
  assert.equal(allocateOrderFinancials({ ...order, deliveryTariffName: 'Самовывоз', deliveryPrice: 0 }, amounts).length, 1)
})
