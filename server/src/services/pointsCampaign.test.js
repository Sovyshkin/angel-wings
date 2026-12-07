import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'
import express from 'express'
import jwt from 'jsonwebtoken'
import { claimPointsCampaignOffer, expireDuePointsCampaignOffers, POINTS_CAMPAIGN_KEY } from './pointsCampaign.js'
import { creditUserPoints, refundUserPointsForOrder, spendUserPoints } from '../utils/userPoints.js'

test('completed universal campaign cannot be claimed, spent or resurrected; only its unused balance is removed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-closed-points-'))
  const databasePath = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${databasePath}`
  const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const schemaSql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd: serverDirectory, env: process.env, encoding: 'utf8' })
  const schemaResult = spawnSync('sqlite3', ['-batch', databasePath], { input: schemaSql, encoding: 'utf8' })
  assert.equal(schemaResult.status, 0, schemaResult.stderr)
  const db = new PrismaClient()
  let server
  try {
    const now = new Date()
    const future = new Date(now.getTime() + 60 * 86400000)
    const user = await db.user.create({ data: { name: 'Customer', email: 'closed@test.local', password: 'unused', pointsBalance: 3200 } })
    const offer = await db.pointCampaignOffer.create({ data: { campaignKey: POINTS_CAMPAIGN_KEY, userId: user.id, amount: 4000, claimedAt: now, expiresAt: future, remainingPoints: 2500 } })
    const otherOffer = await db.pointCampaignOffer.create({ data: { campaignKey: 'other-4000-campaign', userId: user.id, amount: 4000, claimedAt: now, expiresAt: future, remainingPoints: 500 } })
    const unclaimedUser = await db.user.create({ data: { name: 'Unclaimed', email: 'unclaimed@test.local', password: 'unused', pointsBalance: 1000 } })
    await db.pointCampaignOffer.create({ data: { campaignKey: POINTS_CAMPAIGN_KEY, userId: unclaimedUser.id } })
    await assert.rejects(claimPointsCampaignOffer(db, unclaimedUser.id), error => error.status === 410)
    await assert.rejects(claimPointsCampaignOffer(db, user.id), error => error.status === 410)
    // Closed points cannot be spent even before the bulk cleanup has run.
    await assert.rejects(db.$transaction(tx => spendUserPoints(tx, { userId: user.id, amount: 701 })), /Недостаточно действующих баллов/)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 3200)
    const historicalOrder = await db.order.create({ data: { userId: user.id, customerName: user.name, customerEmail: user.email, customerPhone: '+79990000000', total: 0, userPointsUsed: 1500 } })
    await db.pointCampaignSpend.create({ data: { offerId: offer.id, orderId: historicalOrder.id, amount: 1500 } })
    const refund = await db.$transaction(tx => refundUserPointsForOrder(tx, { order: historicalOrder }))
    assert.equal(refund.refunded, 0)
    assert.equal(await expireDuePointsCampaignOffers(db, now, { campaignKey: POINTS_CAMPAIGN_KEY }), 1)
    assert.equal(await expireDuePointsCampaignOffers(db, now, { campaignKey: POINTS_CAMPAIGN_KEY }), 0)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 700)
    assert.equal((await db.pointCampaignOffer.findUnique({ where: { id: offer.id } })).remainingPoints, 0)
    const other = await db.pointCampaignOffer.findUnique({ where: { id: otherOffer.id } })
    assert.equal(other.remainingPoints, 500)
    assert.equal(other.expiredAt, null)
    assert.equal((await db.user.findUnique({ where: { id: unclaimedUser.id } })).pointsBalance, 1000)
    const history = await db.userPointTransaction.findMany({ where: { userId: user.id, type: 'CAMPAIGN_EXPIRE' } })
    assert.equal(history.length, 1)
    assert.equal(history[0].amount, -2500)
    assert.equal(history[0].batchId, POINTS_CAMPAIGN_KEY)
    assert.match(history[0].message, /завершена/)
    // A separate manual grant of exactly 4,000 remains valid.
    await db.$transaction(tx => creditUserPoints(tx, { userId: user.id, amount: 4000, batchId: 'separate-admin-credit' }))
    await expireDuePointsCampaignOffers(db, now, { campaignKey: POINTS_CAMPAIGN_KEY })
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 4700)
    process.env.JWT_SECRET = 'closed-campaign-test-secret'
    const { default: campaignRoutes } = await import('../routes/pointsCampaign.js')
    const { default: pointRoutes } = await import('../routes/points.js')
    const app = express()
    app.use(express.json())
    app.use('/campaign', campaignRoutes)
    app.use('/points', pointRoutes)
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }))
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: unclaimedUser.id, purpose: 'session' }, process.env.JWT_SECRET)}` }
    const url = `http://127.0.0.1:${server.address().port}`
    const hidden = await fetch(`${url}/campaign/offer?claim=${POINTS_CAMPAIGN_KEY}`, { headers })
    assert.equal(hidden.status, 200)
    assert.equal((await hidden.json()).offer, null)
    const denied = await fetch(`${url}/campaign/claim`, { method: 'POST', headers, body: JSON.stringify({ campaignKey: POINTS_CAMPAIGN_KEY }) })
    assert.equal(denied.status, 410)
    const summary = await fetch(`${url}/points/summary`, { headers: { Authorization: `Bearer ${jwt.sign({ userId: user.id, purpose: 'session' }, process.env.JWT_SECRET)}` } })
    assert.equal(summary.status, 200)
    const body = await summary.json()
    assert.equal(body.balance, 4700)
    assert.equal(body.transactions.filter(item => item.type === 'CAMPAIGN_EXPIRE').length, 1)
  } finally {
    if (server) await new Promise(resolve => server.close(resolve))
    await db.$disconnect()
    await rm(directory, { recursive: true, force: true })
  }
})

test('campaign claim is idempotent; only unused points expire after one month', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-points-campaign-'))
  const databasePath = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${databasePath}`
  const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const schemaSql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], {
    cwd: serverDirectory, env: process.env, encoding: 'utf8'
  })
  const schemaResult = spawnSync('sqlite3', ['-batch', databasePath], { input: schemaSql, encoding: 'utf8' })
  assert.equal(schemaResult.status, 0, schemaResult.stderr)
  const db = new PrismaClient()
  try {
    const user = await db.user.create({ data: { name: 'Customer', email: 'campaign@test.local', password: 'unused' } })
    const campaignKey = 'test-active-points-campaign'
    await db.pointsCampaign.create({ data: { key: campaignKey, status: 'FINISHED', settingsJson: JSON.stringify({ validityDays: 31 }) } })
    await db.pointCampaignOffer.create({ data: { campaignKey, userId: user.id } })
    const claimedAt = new Date()
    const claim = await claimPointsCampaignOffer(db, user.id, claimedAt, campaignKey)
    assert.equal(claim.alreadyClaimed, false)
    assert.equal(claim.balance, 4000)
    assert.equal(claim.expiresAt.getTime(), claimedAt.getTime() + 31 * 86400000)
    const repeat = await claimPointsCampaignOffer(db, user.id, claimedAt, campaignKey)
    assert.equal(repeat.alreadyClaimed, true)
    assert.equal(await db.userPointTransaction.count({ where: { userId: user.id, amount: 4000 } }), 1)

    const order = await db.order.create({ data: { userId: user.id, customerName: user.name, customerEmail: user.email, customerPhone: '+79990000000', total: 1000, userPointsUsed: 1000 } })
    await db.$transaction(tx => spendUserPoints(tx, { userId: user.id, amount: 1000, orderId: order.id }))
    assert.equal((await db.pointCampaignOffer.findFirst({ where: { userId: user.id } })).remainingPoints, 3000)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 3000)

    await db.pointCampaignOffer.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
    await assert.rejects(db.$transaction(tx => spendUserPoints(tx, { userId: user.id, amount: 1000, orderId: order.id })), /Недостаточно действующих баллов/)
    assert.equal(await expireDuePointsCampaignOffers(db, new Date()), 1)
    assert.equal(await expireDuePointsCampaignOffers(db, new Date()), 0)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 0)
    assert.equal((await db.pointCampaignOffer.findFirst({ where: { userId: user.id } })).remainingPoints, 0)
    assert.equal(await db.userPointTransaction.count({ where: { userId: user.id, type: 'CAMPAIGN_EXPIRE', amount: -3000 } }), 1)
    const lateRefund = await db.$transaction(tx => refundUserPointsForOrder(tx, { order }))
    assert.equal(lateRefund.refunded, 0)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 0)
  } finally {
    await db.$disconnect()
    await rm(directory, { recursive: true, force: true })
  }
})

test('refunded campaign spend returns to the expiring bucket before expiry', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-points-refund-'))
  const databasePath = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${databasePath}`
  const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const schemaSql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], {
    cwd: serverDirectory, env: process.env, encoding: 'utf8'
  })
  const schemaResult = spawnSync('sqlite3', ['-batch', databasePath], { input: schemaSql, encoding: 'utf8' })
  assert.equal(schemaResult.status, 0, schemaResult.stderr)
  const db = new PrismaClient()
  try {
    const user = await db.user.create({ data: { name: 'Customer', email: 'refund@test.local', password: 'unused' } })
    const campaignKey = 'test-active-points-campaign'
    await db.pointsCampaign.create({ data: { key: campaignKey, status: 'FINISHED', settingsJson: JSON.stringify({ validityDays: 31 }) } })
    await db.pointCampaignOffer.create({ data: { campaignKey, userId: user.id } })
    await claimPointsCampaignOffer(db, user.id, new Date(), campaignKey)
    const order = await db.order.create({ data: { userId: user.id, customerName: user.name, customerEmail: user.email, customerPhone: '+79990000000', total: 1000, userPointsUsed: 1000 } })
    await db.$transaction(tx => spendUserPoints(tx, { userId: user.id, amount: 1000, orderId: order.id }))
    await db.$transaction(tx => refundUserPointsForOrder(tx, { order }))
    assert.equal((await db.pointCampaignOffer.findFirst({ where: { userId: user.id } })).remainingPoints, 4000)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 4000)
    await db.$transaction(tx => refundUserPointsForOrder(tx, { order }))
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 4000)
  } finally {
    await db.$disconnect()
    await rm(directory, { recursive: true, force: true })
  }
})
