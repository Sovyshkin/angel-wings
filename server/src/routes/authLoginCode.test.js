import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import express from 'express'

test('admin login grants the full verification window after email delivery', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-login-code-'))
  const database = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${database}`
  process.env.JWT_SECRET = 'login-code-test-secret'
  process.env.EMAIL_CODE_TTL_MINUTES = '15'
  t.after(() => rm(directory, { recursive: true, force: true }))
  const schema = execFileSync('npx', ['--no-install', 'prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'])
  execFileSync('sqlite3', [database], { input: schema })

  const { default: auth } = await import('./auth.js')
  const { default: emailService } = await import('../services/email.js')
  const db = new PrismaClient()
  t.after(() => db.$disconnect())
  const app = express()
  app.use(express.json(), auth)
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  t.after(() => new Promise(resolve => server.close(resolve)))

  const post = (path, body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  const email = 'admin@example.test'
  const password = 'Test-only password'
  await db.user.create({ data: { email, password: await bcrypt.hash(password, 4), name: 'Admin', role: 'ADMIN' } })

  const deliveredAt = Date.now()
  let now = deliveredAt - 16 * 60_000
  t.mock.method(Date, 'now', () => now)
  let code
  let sentCount = 0
  t.mock.method(emailService, 'sendVerificationCode', async message => {
    code = message.code
    sentCount++
    now = deliveredAt
  })

  const login = await post('/login', { email, password, adminLogin: true })
  assert.equal(login.status, 202)
  const challenge = await login.json()
  const verify = () => post('/verify-email', {
    email, code, purpose: 'login_verification', challengeToken: challenge.challengeToken, adminLogin: true
  })
  const accepted = await verify()
  assert.equal(accepted.status, 200, await accepted.text())
  assert.equal(Date.parse(challenge.expiresAt), deliveredAt + 15 * 60_000)
  assert.equal(sentCount, 1)

  const repeated = await verify()
  assert.equal(repeated.status, 400)
  assert.match((await repeated.json()).error, /уже использован/)
})
