import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
import express from 'express'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import { updatePaymentStatusWithStock } from '../utils/paidOrderStock.js'
import { claimDecemberGift } from '../services/decemberGift.js'

test('gift checkout and manual orders preserve totals, stock, idempotency and cancellation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-december-gift-'))
  const path = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${path}`
  process.env.JWT_SECRET = 'gift-test-secret'
  delete process.env.CLOUDKASSIR_PUBLIC_ID
  delete process.env.CLOUDKASSIR_API_SECRET
  const cwd = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const sql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd, env: process.env, encoding: 'utf8' })
  const schema = spawnSync('sqlite3', ['-batch', path], { input: sql, encoding: 'utf8' })
  assert.equal(schema.status, 0, schema.stderr)
  const { default: orders } = await import('./orders.js')
  const { default: adminRoutes } = await import('./admin.js')
  const db = new PrismaClient()
  const app = express()
  app.use(express.json())
  app.use('/api/orders', orders)
  app.use('/api/admin', adminRoutes)
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }))
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const RealDate = globalThis.Date
  let now = Date.parse('2026-12-07T09:00:00Z')
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  try {
    const buyer = await db.user.create({ data: { email: 'gift-buyer@example.test', name: 'Buyer', password: 'unused', pointsBalance: 1000 } })
    const admin = await db.user.create({ data: { email: 'gift-admin@example.test', name: 'Admin', password: 'unused', role: 'ADMIN' } })
    const goods = await db.product.create({ data: { id: 1, title: 'Товар', slug: 'goods', description: '', price: 1000, stock: 50 } })
    await db.product.create({ data: { id: 169, title: 'Иглы для шприц-ручек', slug: 'needles', description: '', price: 900, stock: 10, weight: 100 } })
    const request = async (endpoint, body, user = buyer, method = 'POST') => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${endpoint}`, {
        method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` }, body: JSON.stringify(body)
      })
      return { status: response.status, data: await response.json() }
    }
    const payload = { customerName: 'Buyer', customerEmail: buyer.email, customerPhone: '+79990000001',
      items: [{ productId: goods.id, quantity: 1, expectedPrice: 1000 }], delivery: { type: 'self_pickup' }, expectedPromotionGift: true, clientRequestId: 'december-gift-test-1' }
    const first = await request('/orders', payload)
    assert.equal(first.status, 201, JSON.stringify(first.data))
    assert.equal(first.data.order.total, 1000)
    assert.equal(first.data.order.items.length, 2)
    const gift = first.data.order.items.find(item => item.productId === 169)
    assert.equal(gift.price, 0)
    assert.equal(gift.quantity, 1)
    assert.equal(gift.stockDeductedQuantity, 1)
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, 9)
    const duplicate = await request('/orders', payload)
    assert.equal(duplicate.data.order.id, first.data.order.id)
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, 9)
    await updatePaymentStatusWithStock(db, first.data.order.id, { paymentStatus: 'PAID' })
    await updatePaymentStatusWithStock(db, first.data.order.id, { paymentStatus: 'PAID' })
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, 9)
    const cancelled = await request(`/admin/orders/${first.data.order.id}/status`, { status: 'CANCELLED' }, admin, 'PUT')
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.data))
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, 10)

    const withPaidNeedles = await request('/orders', { ...payload, clientRequestId: 'december-gift-test-2', items: [{ productId: 169, quantity: 2, expectedPrice: 900 }] })
    assert.equal(withPaidNeedles.status, 201, JSON.stringify(withPaidNeedles.data))
    assert.equal(withPaidNeedles.data.order.total, 1800)
    assert.deepEqual(withPaidNeedles.data.order.items.map(item => [item.quantity, item.price]), [[2, 900], [1, 0]])
    const addition = await request(`/orders/${withPaidNeedles.data.order.id}/add-items`, { items: [{ productId: 1, quantity: 1 }] })
    assert.equal(addition.status, 200, JSON.stringify(addition.data))
    const afterAddition = await db.orderItem.findMany({ where: { orderId: withPaidNeedles.data.order.id } })
    assert.equal(afterAddition.filter(item => item.productId === 169 && item.price === 0).length, 1)
    const cancelledPending = await request(`/admin/orders/${withPaidNeedles.data.order.id}/status`, { status: 'CANCELLED' }, admin, 'PUT')
    assert.equal(cancelledPending.status, 200, JSON.stringify(cancelledPending.data))
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, 10)
    const fullyDiscounted = await request('/orders', { ...payload, clientRequestId: 'december-gift-test-3', userPointsAmount: 1000 })
    assert.equal(fullyDiscounted.status, 201, JSON.stringify(fullyDiscounted.data))
    assert.equal(fullyDiscounted.data.order.total, 0)
    assert.equal(fullyDiscounted.data.order.items.filter(item => item.productId === 169).length, 1)
    const manual = await request('/admin/orders', { customerName: 'Manual', customerPhone: '+79990000002', customerEmail: '', items: [{ productId: 1, quantity: 1, price: 1000 }], paymentStatus: 'PAID', paymentType: 'bank_transfer', deliveryMode: 'self_pickup' }, admin)
    assert.equal(manual.status, 201, JSON.stringify(manual.data))
    const manualItems = await db.orderItem.findMany({ where: { orderId: manual.data.order.id } })
    assert.equal(manualItems.filter(item => item.productId === 169 && item.price === 0).length, 1)
    const before = (await db.product.findUnique({ where: { id: 169 } })).stock
    await assert.rejects(db.$transaction(async tx => {
      await claimDecemberGift(tx, [{ productId: 1, price: 1000, quantity: 1 }])
      throw new Error('rollback-test')
    }), /rollback-test/)
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, before)
    const spoof = await request('/orders', { ...payload, clientRequestId: 'december-gift-spoof', items: [{ productId: 169, quantity: 1, expectedPrice: 0 }] })
    assert.equal(spoof.status, 409)
    now = RealDate.parse('2026-12-31T21:00:00Z')
    const ended = await request('/orders', { ...payload, clientRequestId: 'december-gift-ended' })
    assert.equal(ended.status, 409)
    assert.equal((await db.product.findUnique({ where: { id: 169 } })).stock, before)
    const ordinary = await request('/orders', { ...payload, clientRequestId: 'december-gift-ordinary', expectedPromotionGift: false })
    assert.equal(ordinary.status, 201, JSON.stringify(ordinary.data))
    assert.equal(ordinary.data.order.items.length, 1)
  } finally {
    globalThis.Date = RealDate
    await db.$disconnect()
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  }
})
