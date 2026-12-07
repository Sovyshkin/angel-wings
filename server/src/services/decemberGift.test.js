import test from 'node:test'
import assert from 'node:assert/strict'
import { DECEMBER_GIFT, giftCampaignState, getDecemberGiftOffer, claimDecemberGift } from './decemberGift.js'

const activeDate = '2026-12-07T00:00:00+03:00'
const goods = [{ productId: 1, price: 1000, quantity: 1 }]
function fixture(stock = 5, extra = {}) {
  const product = { id: 169, title: 'Иглы для шприц-ручек', stock, weight: 100, image: '/needles.webp', active: true, specs: '{}', ...extra }
  return { product: {
    findUnique: async () => ({ ...product }),
    updateMany: async ({ where }) => {
      if (!product.active || product.stock < where.stock.gte) return { count: 0 }
      product.stock--
      return { count: 1 }
    }
  }, stock: () => product.stock }
}

test('campaign starts and ends inclusively by Moscow dates, independent of server timezone', () => {
  assert.equal(giftCampaignState('2026-12-06T20:59:59.999Z'), 'scheduled')
  assert.equal(giftCampaignState(DECEMBER_GIFT.startsAt), 'active')
  assert.equal(giftCampaignState('2026-12-31T20:59:59.999Z'), 'active')
  assert.equal(giftCampaignState(DECEMBER_GIFT.endsAt), 'ended')
  assert.equal(giftCampaignState('2027-12-10T00:00:00Z'), 'ended')
})

test('offer is public, costs zero, carries shipping weight and does not reserve stock', async () => {
  const db = fixture()
  const offer = await getDecemberGiftOffer(db, activeDate)
  assert.equal(offer.product.price, 0)
  assert.equal(offer.product.quantity, 1)
  assert.equal(offer.product.weight, 100)
  assert.equal(db.stock(), 5)
  assert.equal((await getDecemberGiftOffer(db, '2026-12-06')).product, null)
})

test('one gift is reserved, cannot stand alone, or duplicate an existing gift', async () => {
  const db = fixture()
  const gift = await claimDecemberGift(db, goods, { now: activeDate })
  assert.deepEqual(gift, { productId: 169, dosage: null, quantity: 1, price: 0, stockDeductedQuantity: 1, dosageStockDeducted: 0 })
  assert.equal(await claimDecemberGift(db, [...goods, gift], { now: activeDate }), null)
  assert.equal(await claimDecemberGift(db, [], { now: activeDate }), null)
  assert.equal(await claimDecemberGift(db, [{ ...goods[0], price: 0 }], { now: activeDate }), null)
  assert.equal(db.stock(), 4)
})

test('paid needles remain paid; the gift requires one more pack in stock', async () => {
  const needles = [{ productId: 169, quantity: 2, price: 900 }]
  const scarce = fixture(2)
  assert.equal(await claimDecemberGift(scarce, needles, { now: activeDate }), null)
  assert.equal(scarce.stock(), 2)
  const enough = fixture(3)
  assert.equal((await claimDecemberGift(enough, needles, { now: activeDate })).price, 0)
  assert.equal(needles[0].price, 900)
  assert.equal(enough.stock(), 2)
})

test('unavailable, renamed, inactive or changed variant products never become gifts', async () => {
  for (const db of [fixture(0), fixture(5, { active: false }), fixture(5, { title: 'Другой товар' }), fixture(5, { specs: '{"dosages":[{"dosage":"new"}]}' })]) {
    assert.equal(await claimDecemberGift(db, goods, { now: activeDate }), null)
    await assert.rejects(claimDecemberGift(db, goods, { now: activeDate, expected: true }), error => error.status === 409)
  }
  await assert.rejects(claimDecemberGift(fixture(), goods, { now: DECEMBER_GIFT.endsAt, expected: true }), error => error.status === 409)
})

test('two orders cannot both claim the last gift', async () => {
  const db = fixture(1)
  const results = await Promise.all([claimDecemberGift(db, goods, { now: activeDate }), claimDecemberGift(db, goods, { now: activeDate })])
  assert.equal(results.filter(Boolean).length, 1)
  assert.equal(db.stock(), 0)
})
