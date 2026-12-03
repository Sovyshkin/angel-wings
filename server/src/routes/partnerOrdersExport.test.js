import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
import express from 'express'
import jwt from 'jsonwebtoken'
import ExcelJS from 'exceljs'
import { PrismaClient } from '@prisma/client'

test('all-orders Excel export matches the per-product template and preserves financial allocations', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-orders-export-'))
  process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`
  process.env.JWT_SECRET = 'orders-export-test-secret'
  const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const sql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], {
    cwd: serverDirectory, env: process.env, encoding: 'utf8'
  })
  const schema = spawnSync('sqlite3', ['-batch', join(directory, 'test.db')], { input: sql, encoding: 'utf8' })
  assert.equal(schema.status, 0, schema.stderr)
  const [{ default: partnerRoutes }] = await Promise.all([import('./partner.js')])
  const db = new PrismaClient()
  const app = express()
  app.use('/api/admin/partners', partnerRoutes)
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }))
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)) })
  try {
    const admin = await db.user.create({ data: { email: 'admin@export.test', password: 'unused', name: 'Admin', role: 'ADMIN' } })
    const product = await db.product.create({ data: {
      title: 'Товар', slug: 'export-cost-test', description: '', price: 5000, costPrice: 1200,
      specs: JSON.stringify({ dosages: [{ dosage: '10 мг', costPrice: 1800 }] })
    } })
    const secondProduct = await db.product.create({ data: {
      title: 'Второй товар', slug: 'export-cost-test-second', description: '', price: 1000, costPrice: 450
    } })
    const order = await db.order.create({ data: {
      userId: admin.id, origin: 'ADMIN_MANUAL', total: 13000, deliveryPrice: 450, deliveryCost: 900, paymentStatus: 'PAID', customerName: 'Admin',
      customerEmail: admin.email, customerPhone: '+79990000000',
      items: { create: [
        { productId: product.id, dosage: '10 мг', quantity: 2, price: 5000 },
        { productId: secondProduct.id, quantity: 3, price: 1000 }
      ] }
    } })
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/partners/orders-export/all-orders?format=xlsx`, {
      headers: { Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
    })
    assert.equal(response.status, 200)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()))
    const summary = workbook.getWorksheet('Заказы')
    const items = workbook.getWorksheet('Состав заказов')
    assert.deepEqual(summary.getRow(1).values.slice(1), [
      'номер заказа', 'дата/время', 'имя', 'номер', 'почта', 'доставка', 'статус', 'позиции', 'кол-во',
      'фулпрайс', 'итого', 'промокод', 'Партнер', '% скидки', 'после скидки', 'Итого заказа',
      '% комиссии', 'размер комиссии', 'способ оплаты', '% эквайринг', 'размер эквайринг',
      'НДС', 'УСН', 'Прибыль грязь', 'себес шт', 'себес х кол-во', 'Прибыль'
    ])
    assert.equal(summary.getRow(2).getCell(1).value, order.id)
    assert.equal(summary.getRow(3).getCell(1).value, order.id)
    assert.deepEqual([summary.getRow(2).getCell(3).value, summary.getRow(3).getCell(3).value], ['Admin', 'Admin'])
    assert.equal(summary.getRow(2).getCell(4).value, '+79990000000')
    assert.equal(summary.getRow(2).getCell(5).value, admin.email)
    assert.deepEqual([summary.getRow(2).getCell(6).value, summary.getRow(3).getCell(6).value], ['Ожидает', 'Ожидает'])
    assert.deepEqual([summary.getRow(2).getCell(7).value, summary.getRow(3).getCell(7).value], ['Оплачен', 'Оплачен'])
    assert.deepEqual([summary.getRow(2).getCell(9).value, summary.getRow(3).getCell(9).value], [2, 3])
    assert.deepEqual([summary.getRow(2).getCell(10).value, summary.getRow(3).getCell(10).value], [5000, 1000])
    assert.deepEqual([summary.getRow(2).getCell(11).value.result, summary.getRow(3).getCell(11).value.result], [10000, 3000])
    assert.deepEqual([summary.getRow(2).getCell(15).value.result, summary.getRow(3).getCell(15).value.result], [10000, 3000])
    assert.deepEqual([summary.getRow(2).getCell(16).value, summary.getRow(3).getCell(16).value], [13000, 13000])
    assert.deepEqual([summary.getRow(2).getCell(21).value, summary.getRow(3).getCell(21).value], [250, 75])
    assert.deepEqual([summary.getRow(2).getCell(22).value + summary.getRow(2).getCell(23).value, summary.getRow(3).getCell(22).value + summary.getRow(3).getCell(23).value], [1141.2, 342.36])
    assert.equal(summary.getRow(2).getCell(24).value, 10000 - 250 - 1141.2)
    assert.deepEqual([summary.getRow(2).getCell(24).value, summary.getRow(3).getCell(24).value], [8608.8, 2582.64])
    assert.deepEqual([summary.getRow(2).getCell(25).value, summary.getRow(2).getCell(26).value.result], [1800, 3600])
    assert.deepEqual([summary.getRow(3).getCell(25).value, summary.getRow(3).getCell(26).value.result], [450, 1350])
    assert.deepEqual([summary.getRow(2).getCell(27).value.result, summary.getRow(3).getCell(27).value.result], [5008.8, 1232.64])
    assert.equal(summary.getRow(2).getCell(11).value.formula, 'J2*I2')
    assert.equal(summary.getRow(2).getCell(15).value.formula, 'K2*(1-N2)')
    assert.equal(summary.getRow(2).getCell(26).value.formula, 'Y2*I2')
    assert.equal(summary.getRow(2).getCell(27).value.formula, 'X2-Z2')
    assert.match(summary.getRow(2).getCell(8).value, /10 мг/)
    assert.match(summary.getRow(2).getCell(10).numFmt, /₽/)
    assert.equal(summary.getColumn(9).width, 11)
    assert.equal(summary.getRow(1).getCell(9).fill.fgColor.argb, 'FFCFE2F3')
    assert.equal(summary.getRow(1).getCell(17).fill.fgColor.argb, 'FFC9DAF8')
    assert.equal(items.getRow(1).getCell(6).value, 'Количество, шт.')
    assert.equal(items.getRow(2).getCell(11).value, 1800)
    assert.equal(items.getRow(2).getCell(12).value, 3600)
    for (const column of [1, 8, 16, 27]) assert.equal(summary.getRow(2).getCell(column).fill.fgColor.argb, 'FFFFF2CC')
    assert.equal(items.getRow(2).getCell(4).fill.fgColor.argb, 'FFFFF2CC')
    const partnerUser = await db.user.create({ data: { email: 'partner@export.test', password: 'unused', name: 'Partner', role: 'PARTNER' } })
    const partner = await db.partner.create({ data: { userId: partnerUser.id, referralCode: 'EXPORT-PARTNER' } })
    await db.partnerCommission.create({ data: { partnerId: partner.id, orderId: order.id, userId: admin.id, amount: 650, percentage: 5 } })
    // Free delivery for the customer must not fall back to the seller's delivery cost.
    await db.order.update({ where: { id: order.id }, data: { deliveryPrice: 0 } })
    const partnerResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/partners/${partner.id}/orders-export?format=xlsx`, {
      headers: { Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
    })
    assert.equal(partnerResponse.status, 200)
    const partnerWorkbook = new ExcelJS.Workbook()
    await partnerWorkbook.xlsx.load(Buffer.from(await partnerResponse.arrayBuffer()))
    const partnerSheet = partnerWorkbook.getWorksheet('Заказы')
    assert.equal(partnerSheet.getRow(2).getCell(7).fill.fgColor.argb, 'FFFFF2CC')
    assert.equal(partnerSheet.getRow(1).getCell(7).value, 'Товар')
    assert.equal(partnerSheet.getRow(2).getCell(7).value, 'Товар')
    assert.equal(partnerSheet.getRow(1).getCell(8).value, 'Количество, шт.')
    assert.equal(partnerSheet.getRow(2).getCell(8).value, 2)
    assert.equal(partnerSheet.getRow(2).getCell(9).value, 13000)
    assert.equal(partnerSheet.getRow(3).getCell(9).value, 13000)
    assert.deepEqual([partnerSheet.getRow(2).getCell(14).value, partnerSheet.getRow(3).getCell(14).value], [1141.2, 342.36])
    assert.deepEqual([partnerSheet.getRow(2).getCell(15).value, partnerSheet.getRow(3).getCell(15).value], [250, 75])
    assert.deepEqual([partnerSheet.getRow(2).getCell(17).value, partnerSheet.getRow(3).getCell(17).value], [500, 150])
    assert.deepEqual([partnerSheet.getRow(2).getCell(3).value, partnerSheet.getRow(3).getCell(3).value], ['Admin', 'Admin'])
    assert.deepEqual([partnerSheet.getRow(2).getCell(4).value, partnerSheet.getRow(3).getCell(4).value], [admin.email, admin.email])
    assert.equal(partnerSheet.getRow(2).getCell(8).numFmt, undefined)
    assert.match(partnerSheet.getRow(2).getCell(9).numFmt, /₽/)
    assert.match(partnerSheet.getRow(2).getCell(22).value, /Товар, 10 мг × 2/)
    assert.deepEqual(partnerSheet.autoFilter, 'A1:AC1')
    assert.equal(partnerSheet.getColumn(8).width, 13)
    assert.deepEqual([partnerSheet.getColumn(19).width, partnerSheet.getColumn(20).width, partnerSheet.getColumn(21).width], [16, 17, 17])
    assert.deepEqual([partnerSheet.getRow(2).getCell(24).value, partnerSheet.getRow(3).getCell(24).value], [10000, 3000])
    assert.deepEqual([partnerSheet.getRow(2).getCell(25).value, partnerSheet.getRow(3).getCell(25).value], [8108.8, 2432.64])
    assert.deepEqual([partnerSheet.getRow(2).getCell(26).value, partnerSheet.getRow(3).getCell(26).value], [4508.8, 1082.64])
    assert.equal(partnerSheet.getRow(1).height, 64)

    const manualProduct = await db.product.create({ data: {
      title: 'Добавленный товар', slug: 'export-manual-product', description: '', price: 17550, costPrice: 2000
    } })
    const manualOrder = await db.order.create({ data: {
      userId: admin.id, partnerId: partner.id, total: 64395, paymentAmount: 48600,
      unbilledAdjustment: 15795, discountAmount: 11155, paymentStatus: 'PAID', paymentType: 'card',
      customerName: 'Admin', customerEmail: admin.email, customerPhone: '+79990000000',
      items: { create: [
        { productId: product.id, quantity: 2, price: 16000 },
        { productId: secondProduct.id, quantity: 1, price: 26000 },
        { productId: manualProduct.id, quantity: 1, price: 17550, adminAddedById: admin.id, adminAddedAt: new Date(), adminUnbilled: true }
      ] }
    } })
    await db.partnerCommission.create({ data: {
      partnerId: partner.id, orderId: manualOrder.id, userId: admin.id, amount: 7083.45, percentage: 11
    } })
    const reload = async url => {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
      })
      assert.equal(response.status, 200)
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()))
      return workbook.getWorksheet('Заказы')
    }
    const allManual = await reload(`http://127.0.0.1:${server.address().port}/api/admin/partners/orders-export/all-orders?format=xlsx`)
    const manualRows = [...allManual._rows].filter(row => row && row.number > 1 && row.getCell(1).value === manualOrder.id)
    assert.equal(manualRows.length, 3)
    assert.notEqual(manualRows[0].getCell(1).fill?.fgColor?.argb, 'FFFFF2CC')
    const manualRow = manualRows.find(row => String(row.getCell(8).value).includes('Добавленный товар'))
    assert.ok(manualRow)
    assert.match(manualRow.getCell(8).value, /добавлено вручную, оплата вне сайта/)
    assert.equal(manualRow.getCell(16).value, 64395)
    assert.equal(manualRow.getCell(15).value.result, 15795)
    assert.equal(manualRow.getCell(21).value, 0)
    assert.equal(manualRow.getCell(20).value, 0)
    assert.equal(manualRow.getCell(19).value, 'Вне сайта')
    assert.equal(manualRows.reduce((sum, row) => sum + row.getCell(15).value.result, 0), 64395)
    assert.equal(manualRows.reduce((sum, row) => sum + row.getCell(21).value, 0), 1215)
    assert.equal(Math.round(manualRows.reduce((sum, row) => sum + row.getCell(22).value + row.getCell(23).value, 0) * 100), 734876)
    assert.equal(manualRows.reduce((sum, row) => sum + row.getCell(18).value, 0), 7083.45)
    assert.equal(Math.round(manualRows.reduce((sum, row) => sum + row.getCell(24).value, 0) * 100), 4874779)
    const partnerManual = await reload(`http://127.0.0.1:${server.address().port}/api/admin/partners/${partner.id}/orders-export?format=xlsx`)
    const partnerManualRows = [...partnerManual._rows].filter(row => row && row.number > 1 && row.getCell(1).value === manualOrder.id)
    assert.equal(partnerManualRows.length, 3)
    const partnerManualRow = partnerManualRows.find(row => row.getCell(7).value === 'Добавленный товар')
    assert.equal(partnerManualRow.getCell(15).value, 0)
    assert.equal(partnerManualRow.getCell(24).value, 15795)
    assert.equal(partnerManualRow.getCell(28).value, 0)
    assert.equal(partnerManualRow.getCell(29).value, 15795)

    const cashOrder = await db.order.create({ data: {
      userId: admin.id, partnerId: partner.id, total: 1000, paymentStatus: 'CASH_ON_DELIVERY',
      customerName: 'Admin', customerEmail: admin.email, customerPhone: '+79990000000',
      items: { create: [{ productId: secondProduct.id, quantity: 1, price: 1000 }] }
    } })
    await db.partnerCommission.create({ data: {
      partnerId: partner.id, orderId: cashOrder.id, userId: admin.id, amount: 0, percentage: 0
    } })
    const cashAll = await reload(`http://127.0.0.1:${server.address().port}/api/admin/partners/orders-export/all-orders?format=xlsx`)
    const cashAllRow = cashAll._rows.find(row => row?.number > 1 && row.getCell(1).value === cashOrder.id)
    assert.equal(cashAllRow.getCell(19).value, 'Неизвестен')
    assert.equal(cashAllRow.getCell(24).value, 0)
    assert.equal(cashAllRow.getCell(27).value, null)
    const cashPartner = await reload(`http://127.0.0.1:${server.address().port}/api/admin/partners/${partner.id}/orders-export?format=xlsx`)
    const cashPartnerRow = cashPartner._rows.find(row => row?.number > 1 && row.getCell(1).value === cashOrder.id)
    assert.equal(cashPartnerRow.getCell(12).value, 'Наличными при получении')
    const courierOrder = await db.order.create({ data: {
      userId: admin.id, total: 1590, discountAmount: 100, paymentStatus: 'PAID',
      deliveryPrice: 690, deliveryTariffName: 'Курьер по Москве (внутренняя доставка)',
      customerName: 'Admin', customerEmail: admin.email, customerPhone: '+79990000000',
      items: { create: [{ productId: secondProduct.id, quantity: 1, price: 1000 }] }
    } })
    const cdekOrder = await db.order.create({ data: {
      userId: admin.id, total: 22057, paymentAmount: 22057, discountAmount: 5400, paymentStatus: 'PAID', paymentType: 'card', deliveryPrice: 457,
      deliveryTariffCode: 136, deliveryTariffName: 'ПВЗ СДЭК',
      customerName: 'Admin', customerEmail: admin.email, customerPhone: '+79990000000',
      items: { create: [{ productId: secondProduct.id, quantity: 1, price: 27000 }] }
    } })
    const courierSheet = await reload(`http://127.0.0.1:${server.address().port}/api/admin/partners/orders-export/all-orders?format=xlsx`)
    assert.equal(courierSheet.columnCount, 27)
    const courierRows = courierSheet._rows.filter(row => row?.number > 1 && row.getCell(1).value === courierOrder.id)
    assert.equal(courierRows.length, 2)
    const deliveryRow = courierRows.find(row => row.getCell(8).value === 'Доставка по Москве')
    assert.equal(deliveryRow.getCell(9).value, 1)
    assert.equal(deliveryRow.getCell(10).value, 690)
    assert.equal(deliveryRow.getCell(15).value.result, 690)
    assert.equal(courierRows.reduce((sum, row) => sum + row.getCell(15).value.result, 0), 1590)
    const cdekRows = courierSheet._rows.filter(row => row?.number > 1 && row.getCell(1).value === cdekOrder.id)
    assert.equal(cdekRows.length, 1)
    assert.equal(cdekRows[0].getCell(15).value.result, 21600)
    assert.equal(cdekRows[0].getCell(16).value, 21600)
    assert.equal(cdekRows[0].getCell(21).value, 540)
    assert.equal((await db.order.findUnique({ where: { id: cdekOrder.id } })).total, 22057)
    assert.ok(courierRows.every(row => row.getCell(16).value === 1590))
    for (const format of ['pdf', 'docx']) {
      const document = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/partners/orders-export/all-orders?format=${format}`, {
        headers: { Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
      })
      assert.equal(document.status, 200)
      assert.ok((await document.arrayBuffer()).byteLength > 1000)
    }
  } finally {
    await db.$disconnect()
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  }
})
