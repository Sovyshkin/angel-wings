import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import express from 'express'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import ExcelJS from 'exceljs'

test('order filters combine, paginate, preserve global search and match exports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-order-filters-'))
  process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`
  process.env.JWT_SECRET = 'order-filter-test-secret'
  const sql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { encoding: 'utf8' })
  assert.equal(spawnSync('sqlite3', ['-batch', join(directory, 'test.db')], { input: sql, encoding: 'utf8' }).status, 0)
  const { default: admin } = await import('./admin.js')
  const { default: partners } = await import('./partner.js')
  const db = new PrismaClient()
  const app = express()
  app.use('/api/admin/partners', partners)
  app.use('/api/admin', admin)
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }))
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const user = await db.user.create({ data: { email: 'filters@test.dev', name: 'Admin', password: 'unused', role: 'ADMIN' } })
    const partner = await db.partner.create({ data: { userId: user.id, referralCode: 'FILTER-PARTNER' } })
    const promo = await db.promoCode.create({ data: { code: 'FILTER10', partnerId: partner.id, discountType: 'percentage', discountValue: 10 } })
    const category = await db.category.create({ data: { name: 'Категория', slug: 'filter-category' } })
    const product = await db.product.create({ data: { title: 'Товар фильтра', slug: 'filter-product', description: '', price: 500, categories: { connect: { id: category.id } } } })
    const baseOrder = { customerName: 'Клиент', customerEmail: user.email, customerPhone: '+79991234567' }
    const first = await db.order.create({ data: {
      ...baseOrder, customerPhone: '8 (999) 123-45-67', userId: user.id, origin: 'ADMIN_MANUAL', status: 'PROCESSING', paymentStatus: 'PAID', paymentType: 'sbp',
      total: 1500, deliveryPrice: 500, deliveryTariffCode: 136, deliveryTariffName: 'СДЭК', deliveryCity: 'Казань', cdekOrderUuid: 'filter-cdek',
      createdAt: new Date('2020-01-01'), editVersion: 1, utmSource: 'yandex',
      items: { create: [{ productId: product.id, price: 500, quantity: 2, dosage: '10 мг', adminAddedById: user.id }] }
    } })
    const second = await db.order.create({ data: {
      ...baseOrder, customerPhone: '999 123 45 67', userId: user.id, status: 'PENDING', paymentStatus: 'PENDING', paymentType: 'card', promoCodeId: promo.id,
      total: 2690, deliveryPrice: 690, deliveryTariffName: 'Курьер по Москве (внутренняя доставка)', deliveryCity: 'Москва',
      items: { create: [{ productId: product.id, price: 2000, quantity: 1 }] }
    } })
    const third = await db.order.create({ data: {
      ...baseOrder, status: 'CANCELLED', paymentStatus: 'PAID', paymentType: 'card', total: 300, isFavorite: true,
      deliveryTariffName: 'Самовывоз', items: { create: [{ productId: product.id, price: 100, quantity: 3 }] }
    } })
    const headers = { Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
    const url = `http://127.0.0.1:${server.address().port}/api/admin`
    const get = async query => {
      const response = await fetch(`${url}/orders?${new URLSearchParams(query)}`, { headers })
      const data = await response.json()
      assert.equal(response.status, 200, JSON.stringify(data))
      return data
    }
    const ids = data => data.orders.map(o => o.id)
    assert.deepEqual(ids(await get({ origin: 'ADMIN_MANUAL', paymentStatuses: 'PAID', deliveryType: 'cdek', amountMin: '1000', amountMax: '1000', categoryId: String(category.id), city: 'казАНЬ', hasEdits: 'yes', hasManualItems: 'yes', hasWaybill: 'yes', utmSource: 'yandex' })), [first.id])
    assert.deepEqual(ids(await get({ deliveryType: 'courier', amountMin: '2690', partnerId: String(partner.id), hasPromo: 'yes' })), [second.id])
    assert.deepEqual(ids(await get({ hasPartner: 'no', hasDiscount: 'no' })).sort(), [first.id, third.id].sort())
    assert.deepEqual(ids(await get({ registered: 'no', quantityMin: '3', quantityMax: '3', favorites: 'true' })), [third.id])
    assert.deepEqual(ids(await get({ paymentTypes: 'sbp', dosage: '10 мг', productId: String(product.id) })), [first.id])
    assert.deepEqual(ids(await get({ q: 'казань', dateFrom: '2026-01-01', dateTo: '2026-01-02', origin: 'ADMIN_MANUAL' })), [first.id])
    for (const q of ['+7 (999) 123-45-67', '89991234567', '9991234567', '1234567']) {
      assert.deepEqual(ids(await get({ q })).sort(), [first.id, second.id, third.id].sort(), q)
    }
    assert.deepEqual(ids(await get({ q: '+79991234567', origin: 'ADMIN_MANUAL' })), [first.id])
    assert.deepEqual(ids(await get({ q: `#${second.id}` })), [second.id])
    assert.equal((await get({ dateFrom: '2026-01-01', dateTo: '2026-01-02', origin: 'ADMIN_MANUAL' })).total, 0)
    const page = await get({ paymentStatuses: 'PAID', statuses: 'PROCESSING,CANCELLED', limit: '1' })
    assert.equal(page.total, 2)
    assert.equal(page.orders.length, 1)
    assert.equal((await get({ paymentStatuses: 'PAID', statuses: 'PROCESSING,CANCELLED', limit: '1', offset: '1' })).orders.length, 1)
    assert.equal((await get({ hasPartnerPoints: 'no', hasCommission: 'no', hasClientPoints: 'no' })).total, 3)
    assert.equal((await fetch(`${url}/orders?amountMin=500&amountMax=10`, { headers })).status, 400)
    await db.order.update({ where: { id: third.id }, data: { paymentType: null } })
    assert.deepEqual(ids(await get({ paymentTypes: 'unknown' })), [third.id])
    assert.deepEqual(ids(await get({ paymentTypes: 'unknown,sbp' })).sort(), [first.id, third.id].sort())
    const options = await (await fetch(`${url}/orders/filter-options`, { headers })).json()
    assert.equal(options.products[0].id, product.id)
    const file = await fetch(`${url}/partners/orders-export/all-orders?format=xlsx&origin=ADMIN_MANUAL&amountMax=1000&q=Казань&dateFrom=2026-01-01&dateTo=2026-01-02`, { headers })
    assert.equal(file.status, 200)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(await file.arrayBuffer()))
    assert.equal(workbook.getWorksheet('Заказы').rowCount, 2)
    assert.equal(workbook.getWorksheet('Заказы').getRow(2).getCell(1).value, first.id)
  } finally {
    await db.$disconnect()
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  }
})
