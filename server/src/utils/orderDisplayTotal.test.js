import test from 'node:test'
import assert from 'node:assert/strict'
import { getOrderDisplayTotal } from './orderDisplayTotal.js'
import { getOrderReportAmounts } from './partnerOrdersReport.js'

test('legacy CDEK charge is excluded once, without changing stored prices or payments', () => {
  const order = { total: 115553, deliveryPrice: 1153, deliveryTariffCode: 136, discountAmount: 28600, paymentStatus: 'PAID', paymentAmount: 115553, paymentType: 'card', items: [{ price: 143000, quantity: 1 }] }
  assert.equal(getOrderDisplayTotal(order), 114400)
  assert.equal(getOrderDisplayTotal({ ...order, total: 114400, paymentAmount: 114400 }), 114400)
  assert.equal(getOrderReportAmounts(order).revenue, 114400)
  assert.equal(order.total, 115553)
  assert.equal(order.paymentAmount, 115553)
  assert.equal(order.items[0].price, 143000)
})

test('our Moscow courier remains in total; other carrier markers also exclude CDEK', () => {
  const order = { total: 56690, deliveryPrice: 690, deliveryTariffName: 'Курьер по Москве (внутренняя доставка)', items: [{ price: 56000, quantity: 1 }] }
  assert.equal(getOrderDisplayTotal(order), 56690)
  for (const markers of [{ deliveryPickupPoint: 'PVZ' }, { cdekOrderUuid: 'uuid' }, { deliveryTariffName: 'СДЭК' }]) {
    assert.equal(getOrderDisplayTotal({ ...order, deliveryTariffName: '', ...markers }), 56000)
  }
  assert.equal(getOrderDisplayTotal({ total: 56690, deliveryTariffCode: 136 }), 56690)
})
