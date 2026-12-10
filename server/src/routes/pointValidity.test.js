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
import { creditUserPoints, spendUserPoints, refundUserPointsForOrder } from '../utils/userPoints.js'
import { claimPointsCampaignOffer, expireDuePointsCampaignOffers } from '../services/pointsCampaign.js'
import { normalizePointValidityDays } from '../utils/pointValidity.js'
import { previewCampaign, validateCampaignSettings } from '../services/customPointsCampaign.js'

test('manual expiry and campaign claim deadline are independent and preserve unrelated balance', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-point-validity-'))
  process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`
  process.env.JWT_SECRET = 'point-validity-test-secret'
  const cwd = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const sql = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd, env: process.env, encoding: 'utf8' })
  const schema = spawnSync('sqlite3', ['-batch', join(directory, 'test.db')], { input: sql, encoding: 'utf8' })
  assert.equal(schema.status, 0, schema.stderr)
  const db = new PrismaClient()
  let server
  try {
    const user = await db.user.create({ data: { name: 'Customer', email: 'validity@example.test', password: 'unused' } })
    const second = await db.user.create({ data: { name: 'Second', email: 'validity2@example.test', password: 'unused' } })
    const admin = await db.user.create({ data: { name: 'Admin', email: 'admin@example.test', password: 'unused', role: 'ADMIN' } })
    const now = new Date()
    const expiry = new Date(now.getTime() + 86400000)
    await db.$transaction(tx => creditUserPoints(tx, { userId: user.id, amount: 1000 }))
    await db.$transaction(tx => creditUserPoints(tx, { userId: user.id, amount: 4000, expiresAt: expiry, batchId: 'manual-credit-expiring', message: 'Спасибо за заказ' }))
    const grant = await db.pointCampaignOffer.findFirst({ where: { userId: user.id } })
    assert.equal(grant.remainingPoints, 4000)
    assert.ok(grant.claimedAt)
    assert.equal(grant.emailStatus, 'SKIPPED')
    const ledger = await db.userPointTransaction.findFirst({ where: { batchId: 'manual-credit-expiring' } })
    assert.match(ledger.message, /Срок действия: до .*\(МСК\)/)
    const order = await db.order.create({ data: { userId: user.id, customerName: user.name, customerEmail: user.email, customerPhone: '+79990000000', total: 0, userPointsUsed: 1500 } })
    await db.$transaction(tx => spendUserPoints(tx, { userId: user.id, amount: 1500, orderId: order.id }))
    assert.equal((await db.pointCampaignOffer.findUnique({ where: { id: grant.id } })).remainingPoints, 2500)
    assert.equal(await expireDuePointsCampaignOffers(db, expiry), 1)
    assert.equal(await expireDuePointsCampaignOffers(db, expiry), 0)
    assert.equal((await db.user.findUnique({ where: { id: user.id } })).pointsBalance, 1000)
    assert.equal((await db.$transaction(tx => refundUserPointsForOrder(tx, { order }))).refunded, 0)

    const deadline = new Date(now.getTime() + 3600000)
    await db.pointsCampaign.create({ data: { key: 'validity-campaign', status: 'FINISHED', settingsJson: JSON.stringify({ validityDays: 3, claimUntil: deadline.toISOString() }) } })
    await db.pointCampaignOffer.create({ data: { userId: second.id, campaignKey: 'validity-campaign', amount: 500 } })
    await assert.rejects(claimPointsCampaignOffer(db, second.id, deadline, 'validity-campaign'), error => error.status === 410)
    const received = new Date(deadline.getTime() - 1)
    const claimed = await claimPointsCampaignOffer(db, second.id, received, 'validity-campaign')
    assert.equal(claimed.expiresAt.getTime(), received.getTime() + 3 * 86400000)

    const { default: routes } = await import('./adminPoints.js')
    const app = express(); app.use(express.json()); app.use('/points', routes)
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }))
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
    const request = async body => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/points/credit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ userId: admin.id, purpose: 'session' }, process.env.JWT_SECRET)}` }, body: JSON.stringify(body) })
      return { status: response.status, data: await response.json() }
    }
    const result = await request({ scope: 'user', userId: user.id, amount: 200, validityDays: 2, message: 'Test' })
    assert.equal(result.status, 200, JSON.stringify(result.data))
    const timed = await db.pointCampaignOffer.findFirst({ where: { campaignKey: result.data.batchId } })
    assert.equal(timed.expiresAt.toISOString(), result.data.expiresAt)
    assert.ok(Math.abs(timed.expiresAt.getTime() - Date.now() - 2 * 86400000) < 5000)
    for (const validityDays of [0, -1, 1.5, 366, '', 'not-a-number']) {
      assert.equal((await request({ scope: 'user', userId: user.id, amount: 200, validityDays })).status, 400)
    }
    const permanent = await request({ scope: 'user', userId: user.id, amount: 100 })
    assert.equal(permanent.status, 200)
    assert.equal(permanent.data.expiresAt, null)
    assert.equal(await db.pointCampaignOffer.count({ where: { campaignKey: permanent.data.batchId } }), 0)
    const bulk = await request({ scope: 'all', amount: 100, validityDays: 7 })
    assert.equal(bulk.status, 200, JSON.stringify(bulk.data))
    assert.equal(bulk.data.creditedUsers, 2)
    assert.equal(await db.pointCampaignOffer.count({ where: { campaignKey: bulk.data.batchId } }), 2)
    const audience = await previewCampaign(db, validateCampaignSettings({ excludeClaimedAnyCampaign: true, roles: ['USER'], emailEnabled: false, telegramEnabled: false, siteEnabled: true }))
    assert.ok(audience.selected.some(item => item.user.id === user.id))
    assert.ok(!audience.selected.some(item => item.user.id === second.id))
    assert.equal(normalizePointValidityDays(null), null)
  } finally {
    if (server) await new Promise(resolve => server.close(resolve))
    await db.$disconnect(); await rm(directory, { recursive: true, force: true })
  }
})
