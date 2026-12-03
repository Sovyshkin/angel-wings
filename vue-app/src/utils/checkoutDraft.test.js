import test from 'node:test'
import assert from 'node:assert/strict'
import { createCheckoutDraftCache } from './checkoutDraft.js'

test('navigation restores independent copies of all entered checkout data', () => {
  const cache = createCheckoutDraftCache()
  const original = { customer: { name: 'Test', phone: '', comment: 'Keep' }, promoInput: 'TEST', userPointsAmount: '100', partnerBonusAmount: '200', step: 4, delivery: { code: 'MSK1' }, consents: { acceptOffer: false } }
  cache.save('user:1', original)
  original.customer.comment = 'Changed outside draft'
  const restored = cache.read('user:1')
  assert.equal(restored.customer.comment, 'Keep')
  assert.equal(restored.customer.phone, '')
  assert.equal(restored.consents.acceptOffer, false)
  restored.delivery.code = 'NEW'
  assert.equal(cache.read('user:1').delivery.code, 'MSK1')
})
test('another account invalidates the draft permanently', () => {
  const cache = createCheckoutDraftCache()
  cache.save('user:1', { customer: { name: 'Private' } })
  assert.equal(cache.read('user:2'), null)
  assert.equal(cache.read('user:1'), null)
})
test('completed checkout or empty cart can clear the draft', () => {
  const cache = createCheckoutDraftCache()
  cache.save('guest', { promoInput: 'OLD' })
  cache.clear()
  assert.equal(cache.read('guest'), null)
})
