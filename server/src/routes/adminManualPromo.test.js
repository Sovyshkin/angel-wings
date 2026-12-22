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
import { calculatePartnerBalance } from '../utils/partnerBalance.js'
import { syncPartnerCommissionForOrder } from '../utils/partnerCommission.js'

test('manual order promo discounts once and credits partner commission and cashback without consultation points', async t => {
  const RealDate = globalThis.Date
  const now = RealDate.parse('2026-12-22T12:00:00+03:00')
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  t.after(() => { globalThis.Date = RealDate })
  const directory = await mkdtemp(join(tmpdir(), 'angel-manual-promo-'))
  const databasePath = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${databasePath}`
  process.env.JWT_SECRET = 'manual-promo-test-secret'
  delete process.env.CLOUDKASSIR_PUBLIC_ID
  delete process.env.CLOUDKASSIR_API_SECRET
  const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const schemaSql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], {
    cwd: serverDirectory, env: process.env, encoding: 'utf8'
  })
  const schemaResult = spawnSync('sqlite3', ['-batch', databasePath], { input: schemaSql, encoding: 'utf8' })
  assert.equal(schemaResult.status, 0, schemaResult.stderr)

  const { default: adminRoutes } = await import('./admin.js')
  const { default: orderRoutes } = await import('./orders.js')
  const db = new PrismaClient()
  const app = express()
  app.use(express.json())
  app.use('/api/admin', adminRoutes)
  app.use('/api/orders', orderRoutes)
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }))
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  try {
    const admin = await db.user.create({ data: { email: 'admin@example.test', password: 'unused', name: 'Admin', role: 'ADMIN' } })
    const partnerUser = await db.user.create({ data: { email: 'partner@example.test', password: 'unused', name: 'Partner', role: 'PARTNER' } })
    const buyer = await db.user.create({ data: { email: 'buyer@example.test', password: 'unused', name: 'Buyer', role: 'USER' } })
    const otherBuyer = await db.user.create({ data: { email: 'other@example.test', password: 'unused', name: 'Other', role: 'USER' } })
    const partner = await db.partner.create({ data: { userId: partnerUser.id, referralCode: 'MANUAL-PROMO', percentage: 10 } })
    const customerDetails = userId => fetch(`http://127.0.0.1:${server.address().port}/api/admin/orders/customer/${userId}`, {
      headers: { Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
    })
    const partnerDetails = await customerDetails(partnerUser.id)
    assert.equal(partnerDetails.status, 200)
    assert.equal((await partnerDetails.json()).user.partner.id, partner.id)
    const promo = await db.promoCode.create({ data: { code: 'PARTNER10', discountType: 'percentage', discountValue: 10, usageType: 'single', partnerId: partner.id, minOrderAmount: 500 } })
    const product = await db.product.create({ data: { title: 'Товар', slug: 'manual-promo-product', description: '', price: 1000, stock: 10 } })
    const consultation = await db.consultationRequest.create({ data: { userId: buyer.id, customerName: 'Buyer', customerEmail: buyer.email, customerPhone: '+79990000001', specialist: 'Doctor', contactFormat: 'online', question: 'Question', status: 'DONE', completedAt: new Date(Date.now() - 60_000) } })
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin/orders`
    const request = (user, path, body) => fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` } : {}) },
      body: JSON.stringify(body)
    })
    const siteRequest = (user, path, body) => fetch(`http://127.0.0.1:${server.address().port}/api/orders${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` },
      body: JSON.stringify(body)
    })
    const payload = { userId: buyer.id, customerName: 'Buyer', customerEmail: buyer.email, customerPhone: '+79990000001', items: [{ productId: product.id, quantity: 1, price: 1000 }], paymentStatus: 'PAID', paymentType: 'bank_transfer', promoCode: ' partner10 ' }

    await db.partner.update({ where: { id: partner.id }, data: { isActive: false } })
    const inactiveAdminPreview = await request(admin, '/promo/validate', { userId: buyer.id, subtotal: 1000, promoCode: 'PARTNER10' })
    assert.equal(inactiveAdminPreview.status, 400)
    assert.match((await inactiveAdminPreview.json()).error, /Партнёр промокода неактивен/)
    const inactiveSitePreview = await siteRequest(buyer, '/promo/validate', { code: 'PARTNER10', amount: 1000 })
    assert.equal(inactiveSitePreview.status, 400)
    assert.equal((await inactiveSitePreview.json()).error, 'Промокод недоступен')
    const inactiveSiteOrder = await siteRequest(buyer, '', { ...payload, items: [{ productId: product.id, quantity: 1 }], promoCode: 'PARTNER10' })
    assert.equal(inactiveSiteOrder.status, 400)
    assert.equal((await inactiveSiteOrder.json()).error, 'Промокод недоступен')
    const inactiveAdminOrder = await request(admin, '', payload)
    assert.equal(inactiveAdminOrder.status, 400)
    assert.match((await inactiveAdminOrder.json()).error, /Партнёр промокода неактивен/)
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 0)
    assert.equal((await db.product.findUnique({ where: { id: product.id } })).stock, 10)
    await db.partner.update({ where: { id: partner.id }, data: { isActive: true } })
    assert.equal((await siteRequest(buyer, '/promo/validate', { code: 'PARTNER10', amount: 1000 })).status, 200)

    const inactiveBoundUser = await db.user.create({ data: { email: 'inactive-bound@manual.test', password: 'unused', name: 'Inactive Bound', role: 'PARTNER' } })
    const inactiveBoundPartner = await db.partner.create({ data: { userId: inactiveBoundUser.id, referralCode: 'INACTIVE-BOUND', isActive: false } })
    const boundBuyer = await db.user.create({ data: { email: 'bound-buyer@manual.test', password: 'unused', name: 'Bound Buyer', role: 'USER' } })
    await db.partnerUser.create({ data: { userId: boundBuyer.id, partnerId: inactiveBoundPartner.id, referralSource: 'test' } })
    const boundBuyerDetails = await customerDetails(boundBuyer.id)
    assert.equal(boundBuyerDetails.status, 200)
    const boundBuyerData = (await boundBuyerDetails.json()).user
    assert.equal(boundBuyerData.partner, null)
    assert.equal(boundBuyerData.partnerUser.partner.id, inactiveBoundPartner.id)
    const boundAdminPreview = await request(admin, '/promo/validate', { userId: boundBuyer.id, subtotal: 1000, promoCode: 'PARTNER10' })
    assert.equal(boundAdminPreview.status, 400)
    assert.match((await boundAdminPreview.json()).error, /Партнёр не найден или неактивен/)
    const boundSitePreview = await siteRequest(boundBuyer, '/promo/validate', { code: 'PARTNER10', amount: 1000 })
    assert.equal(boundSitePreview.status, 400)
    assert.equal((await boundSitePreview.json()).error, 'Промокод недоступен')
    const boundSiteOrder = await siteRequest(boundBuyer, '', { ...payload, customerEmail: boundBuyer.email, items: [{ productId: product.id, quantity: 1 }], promoCode: 'PARTNER10' })
    assert.equal(boundSiteOrder.status, 400)
    assert.equal((await boundSiteOrder.json()).error, 'Промокод недоступен')
    const historicalBuyer = await db.user.create({ data: { email: 'historical-buyer@manual.test', password: 'unused', name: 'Historical Buyer', role: 'USER' } })
    await db.order.create({ data: { userId: historicalBuyer.id, partnerId: inactiveBoundPartner.id, total: 1000, customerName: historicalBuyer.name, customerEmail: historicalBuyer.email, customerPhone: '+79990000003' } })
    assert.equal((await request(admin, '/promo/validate', { userId: historicalBuyer.id, subtotal: 1000, promoCode: 'PARTNER10' })).status, 400)
    assert.equal((await siteRequest(historicalBuyer, '/promo/validate', { code: 'PARTNER10', amount: 1000 })).status, 400)

    assert.equal((await request(null, '', payload)).status, 401)
    assert.equal((await request(partnerUser, '', payload)).status, 403)
    const preview = await request(admin, '/promo/validate', { userId: buyer.id, subtotal: 1000, promoCode: payload.promoCode })
    const previewBody = await preview.json()
    assert.equal(preview.status, 200, JSON.stringify(previewBody))
    assert.deepEqual(previewBody, { promoCode: 'PARTNER10', discountAmount: 100, partnerId: partner.id })
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 0)

    const response = await request(admin, '', payload)
    const responseBody = await response.json()
    assert.equal(response.status, 201, JSON.stringify(responseBody))
    const { order: created } = responseBody
    const order = await db.order.findUnique({ where: { id: created.id } })
    assert.equal(order.promoCodeId, promo.id)
    assert.equal(order.origin, 'ADMIN_MANUAL')
    assert.equal(order.partnerId, partner.id)
    assert.equal(order.discountAmount, 100)
    assert.equal(order.total, 900)
    assert.equal(order.paymentAmount, 900)
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 1)
    assert.equal((await db.partnerUser.findUnique({ where: { userId: buyer.id } })).promoCodeId, promo.id)
    assert.equal((await db.partnerCommission.findUnique({ where: { orderId: order.id } })).amount, 90)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 1)
    assert.equal((await calculatePartnerBalance(db, partner.id)).totalCommissions, 90)
    assert.equal((await db.user.findUnique({ where: { id: buyer.id } })).pointsBalance, 90)
    assert.equal((await db.consultationRequest.findUnique({ where: { id: consultation.id } })).rewardOrderId, null)
    assert.equal(await db.userPointTransaction.count({ where: { userId: buyer.id, orderId: order.id, type: 'CONSULTATION_REWARD' } }), 0)

    const repeated = await request(admin, '', payload)
    assert.equal(repeated.status, 400, await repeated.text())
    assert.equal(await db.order.count(), 2)
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 1)
    assert.equal((await db.product.findUnique({ where: { id: product.id } })).stock, 9)

    const ownPromo = await db.promoCode.create({ data: { code: 'OWN10', discountType: 'percentage', discountValue: 10, partnerId: partner.id } })
    const ownResponse = await request(admin, '', { ...payload, userId: partnerUser.id, customerEmail: partnerUser.email, promoCode: ownPromo.code })
    assert.equal(ownResponse.status, 400, await ownResponse.text())
    assert.equal(await db.order.count(), 2)

    const firstPurchasePromo = await db.promoCode.create({ data: { code: 'FIRST10', discountType: 'percentage', discountValue: 10, isFirstPurchase: true } })
    const firstPurchasePreview = await request(admin, '/promo/validate', { userId: buyer.id, subtotal: 1000, promoCode: firstPurchasePromo.code })
    assert.equal(firstPurchasePreview.status, 400)
    const minimumPromo = await db.promoCode.create({ data: { code: 'MINIMUM10', discountType: 'percentage', discountValue: 10, minOrderAmount: 2000 } })
    const minimumPreview = await request(admin, '/promo/validate', { userId: otherBuyer.id, subtotal: 1000, promoCode: minimumPromo.code })
    assert.equal(minimumPreview.status, 400)

    await db.consultationRequest.create({ data: { userId: otherBuyer.id, customerName: 'Other', customerEmail: otherBuyer.email, customerPhone: '+79990000002', specialist: 'Doctor', contactFormat: 'online', question: 'Question', status: 'DONE', completedAt: new Date(Date.now() - 60_000) } })
    const reusablePromo = await db.promoCode.create({ data: { code: 'PENDING125', discountType: 'fixed', discountValue: 125.5, usageType: 'multi', maxActivations: 0, partnerId: partner.id } })
    const stockBeforePendingPayment = (await db.product.findUnique({ where: { id: product.id } })).stock
    const pendingResponse = await request(admin, '', { ...payload, userId: otherBuyer.id, customerEmail: otherBuyer.email, promoCode: reusablePromo.code, paymentStatus: 'PENDING' })
    const pendingBody = await pendingResponse.json()
    assert.equal(pendingResponse.status, 201, JSON.stringify(pendingBody))
    const pendingOrderId = pendingBody.order.id
    assert.equal((await db.product.findUnique({ where: { id: product.id } })).stock, stockBeforePendingPayment)
    assert.equal((await db.orderItem.findFirst({ where: { orderId: pendingOrderId } })).stockDeductedQuantity, 0)
    assert.equal((await db.promoCode.findUnique({ where: { id: reusablePromo.id } })).activationCount, 1)
    assert.equal((await db.order.findUnique({ where: { id: pendingOrderId } })).total, 874.5)
    assert.equal(await db.partnerCommission.count({ where: { orderId: pendingOrderId } }), 0)
    assert.equal((await db.user.findUnique({ where: { id: otherBuyer.id } })).pointsBalance, 0)

    const pay = () => fetch(`${baseUrl}/${pendingOrderId}/payment-status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` },
      body: JSON.stringify({ paymentStatus: 'PAID' })
    })
    assert.equal((await pay()).status, 200)
    assert.equal((await pay()).status, 200)
    assert.equal((await db.product.findUnique({ where: { id: product.id } })).stock, stockBeforePendingPayment - 1)
    assert.equal(await db.partnerCommission.count({ where: { orderId: pendingOrderId } }), 1)
    assert.equal((await db.partnerCommission.findUnique({ where: { orderId: pendingOrderId } })).amount, 87.45)
    assert.equal((await db.promoCode.findUnique({ where: { id: reusablePromo.id } })).activationCount, 1)
    assert.equal((await db.user.findUnique({ where: { id: otherBuyer.id } })).pointsBalance, 87)
    assert.equal(await db.userPointTransaction.count({ where: { userId: otherBuyer.id, orderId: pendingOrderId, type: 'CONSULTATION_REWARD' } }), 0)

    const firstBuyer = await db.user.create({ data: { email: 'first@example.test', password: 'unused', name: 'First', role: 'USER' } })
    const firstOrder = await db.order.create({ data: {
      userId: firstBuyer.id, customerName: 'First', customerEmail: firstBuyer.email, customerPhone: '+79990000005',
      status: 'PENDING', paymentStatus: 'PENDING', total: 1000,
      items: { create: [{ productId: product.id, quantity: 1, price: 1000 }] }
    } })
    const firstApply = await request(admin, `/${firstOrder.id}/promo`, {
      promoCode: firstPurchasePromo.code, expectedUpdatedAt: firstOrder.updatedAt.toISOString(), expectedEditVersion: firstOrder.editVersion
    })
    assert.equal(firstApply.status, 200, await firstApply.text())
    assert.equal((await db.order.findUnique({ where: { id: firstOrder.id } })).total, 900)
    assert.equal((await db.promoCode.findUnique({ where: { id: firstPurchasePromo.id } })).activationCount, 1)

    const laterBuyer = await db.user.create({ data: { email: 'later@example.test', password: 'unused', name: 'Later', role: 'USER' } })
    const laterOrder = await db.order.create({ data: {
      userId: laterBuyer.id, customerName: 'Later', customerEmail: laterBuyer.email, customerPhone: '+79990000004',
      status: 'PENDING', paymentStatus: 'PENDING', total: 1000,
      items: { create: [{ productId: product.id, quantity: 1, price: 1000 }] }
    } })
    const laterUrl = `${baseUrl}/${laterOrder.id}/promo`
    const applyLater = (user, version = laterOrder) => fetch(laterUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` } : {}) },
      body: JSON.stringify({ promoCode: 'PENDING125', expectedUpdatedAt: version.updatedAt.toISOString(), expectedEditVersion: version.editVersion })
    })
    assert.equal((await applyLater(null)).status, 401)
    assert.equal((await applyLater(partnerUser)).status, 403)
    const laterResponse = await applyLater(admin)
    assert.equal(laterResponse.status, 200, await laterResponse.text())
    const appliedLater = await db.order.findUnique({ where: { id: laterOrder.id } })
    assert.equal(appliedLater.promoCodeId, reusablePromo.id)
    assert.equal(appliedLater.discountAmount, 125.5)
    assert.equal(appliedLater.total, 874.5)
    assert.equal(appliedLater.paymentAmount, 874.5)
    assert.equal(appliedLater.partnerId, partner.id)
    assert.equal((await db.promoCode.findUnique({ where: { id: reusablePromo.id } })).activationCount, 2)
    assert.equal(await db.partnerCommission.count({ where: { orderId: laterOrder.id } }), 0)
    assert.equal(await db.userPointTransaction.count({ where: { orderId: laterOrder.id } }), 0)
    assert.equal((await applyLater(admin)).status, 409)
    assert.equal((await applyLater(admin, appliedLater)).status, 409)
    assert.equal((await db.promoCode.findUnique({ where: { id: reusablePromo.id } })).activationCount, 2)
    const payLater = () => fetch(`${baseUrl}/${laterOrder.id}/payment-status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` },
      body: JSON.stringify({ paymentStatus: 'PAID' })
    })
    assert.equal((await payLater()).status, 200)
    assert.equal((await payLater()).status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: laterOrder.id } }), 1)
    assert.equal((await db.partnerCommission.findUnique({ where: { orderId: laterOrder.id } })).amount, 87.45)
    assert.equal((await pay()).status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: pendingOrderId } }), 1)
    const paidBefore = await db.order.findUnique({ where: { id: order.id } })
    const paidPromoAttempt = await request(admin, `/${order.id}/promo`, { promoCode: 'PENDING125', expectedUpdatedAt: paidBefore.updatedAt.toISOString(), expectedEditVersion: paidBefore.editVersion })
    assert.equal(paidPromoAttempt.status, 409)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 1)
    const changeStatus = (orderId, status) => fetch(`${baseUrl}/${orderId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` },
      body: JSON.stringify({ status })
    })
    assert.equal((await calculatePartnerBalance(db, partner.id)).totalCommissions, 264.9)
    assert.equal((await changeStatus(order.id, 'CANCELLED')).status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 0)
    assert.equal((await calculatePartnerBalance(db, partner.id)).totalCommissions, 174.9)
    assert.equal((await changeStatus(order.id, 'CANCELLED')).status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 0)
    const payCancelled = await fetch(`${baseUrl}/${order.id}/payment-status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` },
      body: JSON.stringify({ paymentStatus: 'PAID' })
    })
    assert.equal(payCancelled.status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 0)
    assert.equal((await calculatePartnerBalance(db, partner.id)).totalCommissions, 174.9)
    assert.equal((await changeStatus(order.id, 'PROCESSING')).status, 200)
    assert.equal(await db.partnerCommission.count({ where: { orderId: order.id } }), 1)
    assert.equal((await calculatePartnerBalance(db, partner.id)).totalCommissions, 264.9)
    const otherPreview = await request(admin, '/promo/validate', { userId: otherBuyer.id, subtotal: 1000, promoCode: promo.code })
    assert.equal(otherPreview.status, 200, await otherPreview.text())
    const otherOrderResponse = await request(admin, '', { ...payload, userId: otherBuyer.id, customerName: otherBuyer.name, customerEmail: otherBuyer.email })
    assert.equal(otherOrderResponse.status, 201, await otherOrderResponse.text())
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 2)
    const reusedByBuyer = await request(admin, '', payload)
    assert.equal(reusedByBuyer.status, 400, await reusedByBuyer.text())
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 2)

    const applyBuyer = await db.user.create({ data: { email: 'apply-buyer@example.test', password: 'unused', name: 'Apply Buyer' } })
    const applyOrder = await db.order.create({ data: {
      userId: applyBuyer.id, total: 1000, customerName: applyBuyer.name,
      customerEmail: applyBuyer.email, customerPhone: '+79990000006',
      items: { create: [{ productId: product.id, quantity: 1, price: 1000 }] }
    } })
    const appliedSingle = await request(admin, `/${applyOrder.id}/promo`, {
      promoCode: promo.code, expectedEditVersion: applyOrder.editVersion, expectedUpdatedAt: applyOrder.updatedAt.toISOString()
    })
    assert.equal(appliedSingle.status, 200, await appliedSingle.text())
    assert.equal((await db.promoCode.findUnique({ where: { id: promo.id } })).activationCount, 3)
    const repeatedApplyOrder = await db.order.create({ data: {
      userId: applyBuyer.id, total: 1000, customerName: applyBuyer.name,
      customerEmail: applyBuyer.email, customerPhone: '+79990000006',
      items: { create: [{ productId: product.id, quantity: 1, price: 1000 }] }
    } })
    const repeatedSingleApply = await request(admin, `/${repeatedApplyOrder.id}/promo`, {
      promoCode: promo.code, expectedEditVersion: repeatedApplyOrder.editVersion,
      expectedUpdatedAt: repeatedApplyOrder.updatedAt.toISOString()
    })
    assert.equal(repeatedSingleApply.status, 400, await repeatedSingleApply.text())

    const paidWithoutPromo = await db.order.create({ data: {
      userId: laterBuyer.id, partnerId: partner.id, customerName: 'Later', customerEmail: laterBuyer.email, customerPhone: '+79990000004',
      status: 'PROCESSING', paymentStatus: 'PAID', paymentId: 'paid-test-1', total: 1000, paymentAmount: 1000,
      items: { create: [{ productId: product.id, quantity: 1, price: 1000 }] }
    } })
    await syncPartnerCommissionForOrder(db, paidWithoutPromo.id)
    assert.equal((await db.partnerCommission.findUnique({ where: { orderId: paidWithoutPromo.id } })).amount, 100)
    const paidPromoResponse = await request(admin, `/${paidWithoutPromo.id}/promo`, {
      promoCode: reusablePromo.code, expectedUpdatedAt: paidWithoutPromo.updatedAt.toISOString(), expectedEditVersion: paidWithoutPromo.editVersion
    })
    assert.equal(paidPromoResponse.status, 200, await paidPromoResponse.text())
    const repricedPaidOrder = await db.order.findUnique({ where: { id: paidWithoutPromo.id } })
    assert.equal(repricedPaidOrder.total, 874.5)
    assert.equal(repricedPaidOrder.discountAmount, 125.5)
    assert.equal(repricedPaidOrder.paymentAmount, 1000)
    assert.equal(repricedPaidOrder.unbilledAdjustment, -125.5)
    assert.equal((await db.partnerCommission.findUnique({ where: { orderId: paidWithoutPromo.id } })).amount, 87.45)
    assert.equal((await db.promoCode.findUnique({ where: { id: reusablePromo.id } })).activationCount, 3)

    const pickupPayload = {
      customerName: 'Самовывоз', customerEmail: 'pickup@example.test', customerPhone: '+79990000008',
      items: [{ productId: product.id, quantity: 1, price: 1000 }], paymentType: 'bank_transfer',
      deliveryMode: 'self_pickup', deliveryPrice: 690, deliveryTariffCode: 136,
      deliveryTariffName: 'ПВЗ СДЭК', deliveryCity: 'Москва', deliveryPickupPoint: 'MSK1',
      deliveryPickupName: 'Старый ПВЗ', shippingAddress: 'Старый адрес'
    }
    assert.equal((await request(admin, '', { ...pickupPayload, deliveryMode: 'unknown' })).status, 400)
    assert.equal((await request(admin, '', { ...pickupPayload, paymentStatus: 'CASH_ON_DELIVERY', paymentType: 'cash_on_delivery' })).status, 400)
    const pickupResponse = await request(admin, '', pickupPayload)
    assert.equal(pickupResponse.status, 201, await pickupResponse.text())
    const pickupOrder = await db.order.findFirst({ where: { customerEmail: pickupPayload.customerEmail } })
    assert.equal(pickupOrder.deliveryTariffName, 'Самовывоз')
    assert.equal(pickupOrder.deliveryPrice, 0)
    assert.equal(pickupOrder.total, 1000)
    assert.equal(pickupOrder.deliveryTariffCode, null)
    assert.equal(pickupOrder.deliveryCity, null)
    assert.equal(pickupOrder.deliveryPickupPoint, null)
    assert.equal(pickupOrder.deliveryPickupName, null)
    assert.equal(pickupOrder.shippingAddress, null)

    const freeProduct = await db.product.create({ data: { title: 'Подарок', slug: 'manual-free-product', description: '', price: 0, stock: 2 } })
    const zeroOrderPayload = {
      customerName: 'Получатель', customerEmail: 'gift@example.test', customerPhone: '+79990000007',
      items: [{ productId: freeProduct.id, quantity: 1, price: 0 }], paymentStatus: 'PAID'
    }
    assert.equal((await request(admin, '', zeroOrderPayload)).status, 400)
    assert.equal((await request(admin, '', { ...zeroOrderPayload, paymentType: 'no_payment' })).status, 400)
    const zeroOrderResponse = await request(admin, '', { ...zeroOrderPayload, paymentType: 'no_payment', notes: 'Подарок клиенту' })
    assert.equal(zeroOrderResponse.status, 201, await zeroOrderResponse.text())
    const zeroOrder = await db.order.findFirst({ where: { customerEmail: 'gift@example.test' } })
    assert.equal(zeroOrder.origin, 'ADMIN_MANUAL')
    assert.equal(zeroOrder.total, 0)
    assert.equal(zeroOrder.paymentType, 'no_payment')
    assert.equal(zeroOrder.notes, 'Подарок клиенту')
    const spendingUser = await db.user.create({ data: { email: 'spending@manual.test', password: 'unused', name: 'Spending Partner', role: 'PARTNER', pointsBalance: 100 } })
    const spendingPartner = await db.partner.create({ data: { userId: spendingUser.id, referralCode: 'MANUAL-SPEND' } })
    await db.partnerPayment.create({ data: { partnerId: spendingPartner.id, type: 'ADMIN_CREDIT', status: 'ADMIN_CREDITED', amount: 1200 } })
    await db.partnerPayment.create({ data: { partnerId: spendingPartner.id, type: 'PAYOUT', status: 'PAYOUT_REQUESTED', amount: 200 } })
    assert.equal((await (await customerDetails(spendingUser.id)).json()).partnerAvailableBalance, 1000)
    // Only manual creation accepts empty or arbitrary email text.
    const emailTestProduct = await db.product.create({ data: { title: 'Email test', slug: 'manual-email-test', description: '', price: 1000, stock: 20 } })
    for (const customerEmail of ['', 'без почты', 'x'.repeat(600)]) {
      const response = await request(admin, '', {
        customerName: 'Клиент без почты', customerPhone: '+79990000009', customerEmail,
        items: [{ productId: emailTestProduct.id, quantity: 1, price: 1000 }],
        paymentStatus: 'PENDING', paymentType: 'bank_transfer'
      })
      assert.equal(response.status, 201, await response.clone().text())
      const { order } = await response.json()
      assert.equal(order.customerEmail, customerEmail)
    }
    const spendPayload = { userId: spendingUser.id, customerName: spendingUser.name, customerEmail: spendingUser.email, customerPhone: '+79990000008', items: [{ productId: product.id, quantity: 1, price: 1000 }], paymentStatus: 'PENDING', paymentType: 'bank_transfer', partnerBonusAmount: 250.5, userPointsUsed: 50 }
    const spendResponse = await request(admin, '', spendPayload)
    const spendBody = await spendResponse.json()
    assert.equal(spendResponse.status, 201, JSON.stringify(spendBody))
    assert.equal(spendBody.order.total, 699.5)
    assert.equal(spendBody.order.discountAmount, 300.5)
    assert.equal(spendBody.order.partnerBonusAmount, 250.5)
    const spend = await db.partnerPayment.findUnique({ where: { orderId: spendBody.order.id } })
    assert.equal(spend.partnerId, spendingPartner.id)
    assert.equal(spend.amount, 250.5)
    assert.equal(spend.status, 'SPENT_ON_ORDER')
    assert.equal((await (await customerDetails(spendingUser.id)).json()).partnerAvailableBalance, 749.5)
    const countBefore = await db.order.count()
    for (const invalid of [-1, 0.001, 750]) {
      const denied = await request(admin, '', { ...spendPayload, partnerBonusAmount: invalid, userPointsUsed: 0 })
      assert.equal(denied.status, 400, await denied.text())
    }
    assert.equal((await request(admin, '', { ...spendPayload, userId: buyer.id, userPointsUsed: 0 })).status, 400)
    assert.equal(await db.order.count(), countBefore)
    const cancelled = await fetch(`${baseUrl}/${spendBody.order.id}/status`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }, body: JSON.stringify({ status: 'CANCELLED' })
    })
    assert.equal(cancelled.status, 200, await cancelled.text())
    assert.equal((await (await customerDetails(spendingUser.id)).json()).partnerAvailableBalance, 1000)
  } finally {
    await db.$disconnect()
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  }
})
