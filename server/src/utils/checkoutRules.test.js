import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateOffers } from './checkoutRules.js'

const items = [{ id: 2, price: 15000, quantity: 1 }]
const rule = { kind: 'gift', id: 'gel', productId: 179, dosage: '50 мл', stackable: true, minAmount: 15000,
  product: { id: 179, stock: 3, variantStock: 1 } }

test('inclusive threshold, required product and stock by variant', () => {
  const count = (amount, lines = items, requiredId) => calculateOffers([{ ...rule, requiredId }], lines, amount).gifts.length
  assert.equal(count(14999.99), 0)
  assert.equal(count(15000), 1)
  assert.equal(count(15000, items, 7), 0)
  assert.equal(count(15000, items, 2), 1)
  const paid = { id: 179, price: 900, quantity: 1, selectedDosage: '50 мл' }
  assert.equal(count(15900, [...items, paid]), 0)
  assert.equal(count(15900, [...items, { ...paid, selectedDosage: '100 мл' }]), 1)
})
test('promo excludes standalone offers, stackable discounts are capped at goods value', () => {
  const fixed = { kind: 'fixed', minAmount: 0, value: 10000, stackable: true }
  const percent = { ...fixed, kind: 'percent', value: 50 }
  const exclusive = { ...fixed, value: 10, stackable: false }
  const rules = [exclusive, fixed, rule, percent]
  assert.equal(calculateOffers(rules, items, 15000).discount, 10)
  const result = calculateOffers(rules, items, 15000, true)
  assert.equal(result.discount, 15000)
  assert.equal(result.gifts.length, 1)
})
