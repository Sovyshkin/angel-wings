import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PrismaClient } from '@prisma/client'
import { Document, Packer, Paragraph } from 'docx'
import express from 'express'
import jwt from 'jsonwebtoken'
import PDFDocument from 'pdfkit'
import { effectiveAiSettings, getModel, providerAdapter, providerChoices } from '../ai/providers.js'
import { findPromotionSource } from '../ai/catalog.js'
import { saveRule } from '../services/orderPromotions.js'
import { shoppingSources } from '../ai/shopping.js'
import { findCatalogSources } from '../ai/catalog.js'

const vector = [1, ...Array(255).fill(0)]

async function docx(text) {
  return Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(text)] }] }))
}
async function pdf(text) {
  const document = new PDFDocument()
  const parts = []
  document.text(text)
  document.end()
  for await (const part of document) parts.push(part)
  return Buffer.concat(parts)
}

test('closed assistant: permissions, document review, streaming, history and budget', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'angel-ai-test-'))
  const database = join(directory, 'test.db')
  process.env.DATABASE_URL = `file:${database}`
  process.env.JWT_SECRET = 'ai-local-test-secret'
  process.env.AW_AI_DAILY_USD = '2'
  process.env.AW_AI_CALLS_PER_MINUTE = '50'
  delete process.env.OPENAI_API_KEY
  delete process.env.AW_AI_UPSTREAM
  delete process.env.AW_AI_SERVICE_URL
  delete process.env.AW_AI_REQUIRE_WORKER

  const schema = execFileSync('npx', ['--no-install', 'prisma', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'])
  execFileSync('sqlite3', [database], { input: schema })
  const { default: router } = await import('./adminAi.js')
  const { default: products } = await import('./products.js')
  const db = new PrismaClient()
  const app = express()
  app.use('/ai', express.json(), router)
  app.use('/products', express.json(), products)
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await db.$disconnect()
    await rm(directory, { recursive: true, force: true })
  })

  const makeUser = (role, n) => db.user.create({ data: { name: role, email: `ai${n}@example.test`, password: 'unused', role } })
  const staffRole = await db.adminRole.create({ data: { code: 'STAFF_' + 'A'.repeat(32), name: 'AI Tester', permissions: '["AI"]' } })
  const [admin, observer, staff] = await Promise.all([makeUser('ADMIN', 1), makeUser('OBSERVER', 2), makeUser(staffRole.code, 3)])
  const product = await db.product.create({ data: { title: 'Синтетический образец', slug: 'fixture-only', description: 'test fixture', price: 100, stock: 5, weight: 150 } })
  await db.product.create({ data: {
    title: 'Скрытый образец', slug: 'hidden-fixture', description: 'private catalog fixture', price: 200, active: false
  } })
  const costly = await db.product.create({ data: {
    title: 'Образец вне бюджета', slug: 'costly-fixture', description: 'costly catalog fixture', price: 500, stock: 5
  } })
  const realFetch = globalThis.fetch
  const send = async (path, method = 'GET', body, user = admin, adminPanel = true, signal) => {
    const token = user && jwt.sign({ userId: user.id, purpose: 'session', adminPanel }, process.env.JWT_SECRET)
    return realFetch(`http://127.0.0.1:${server.address().port}/ai${path}`, {
      method, signal,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {})
      },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined
    })
  }
  const upload = (bytes, filename, documentId) => {
    const form = new FormData()
    form.append('file', new Blob([bytes]), filename)
    if (!documentId) {
      form.append('productId', product.id)
    }
    return documentId ? send(`/documents/${documentId}/versions`, 'POST', form) : send('/documents', 'POST', form)
  }

  assert.equal((await send('/config', 'GET', undefined, null)).status, 401)
  assert.equal((await send('/config', 'GET', undefined, admin, false)).status, 403)
  assert.equal((await send('/documents', 'GET', undefined, observer)).status, 403)
  assert.equal((await send('/config', 'GET', undefined, staff)).status, 200)
  assert.equal((await (await send('/config')).json()).providers[0].configured, false)
  const variantProduct = await db.product.create({ data: {
    title: 'Товар с вариантами', slug: 'variants-only', description: 'test variants',
    image: '/uploads/example.webp', price: 600, stock: 5, weight: 150,
    specs: JSON.stringify({ dosages: [
      { dosage: '30 мл', price: 650, quantity: 3, costPrice: 11 },
      { dosage: '50 мл', price: 800, quantity: 0 }
    ] })
  } })
  const cardsPath = '/catalog-cards?ids=' + variantProduct.id
  const cartPath = '/catalog-cards/' + variantProduct.id + '/cart'
  assert.equal((await send(cardsPath, 'GET', undefined, admin, false)).status, 403)
  const [card] = await (await send(cardsPath)).json()
  assert.equal(card.image, 'https://angel-wings.ru/uploads/example.webp')
  assert.equal(card.variants[0].price, 650)
  assert.equal(card.variants[1].inStock, false)
  assert.doesNotMatch(JSON.stringify(card), /costPrice/)
  assert.equal((await send(cartPath, 'POST', { dosage: '50 мл' })).status, 409)
  const link = new URL((await (await send(cartPath, 'POST', { dosage: '30 мл' })).json()).url)
  assert.equal(link.pathname, '/cart/assistant')
  assert.equal(link.search, '')
  const resolve = token => realFetch(`http://127.0.0.1:${server.address().port}/products/assistant-cart/resolve`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token })
  })
  const resolved = await resolve(link.hash.slice(1))
  assert.equal(resolved.status, 200)
  const { item } = await resolved.json()
  assert.equal(item.selectedDosage, '30 мл')
  assert.equal(item.price, 650)
  assert.equal((await resolve('invalid')).status, 400)
  await db.product.update({ where: { id: variantProduct.id }, data: { active: false } })
  assert.equal((await resolve(link.hash.slice(1))).status, 404)
  const ownOrder = await db.order.create({ data: {
    userId: admin.id, total: 100, status: 'SHIPPED', paymentStatus: 'PAID',
    customerName: 'Private fixture', customerEmail: 'private@example.test', customerPhone: '+70000000000'
  } })
  await db.userPointTransaction.create({ data: {
    userId: admin.id, orderId: ownOrder.id, type: 'ORDER_CASHBACK', amount: 10, balanceAfter: 10
  } })
  const ordinal = await findCatalogSources(db, 'А второй вариант есть в наличии?', '', [costly.id, product.id])
  assert.deepEqual(ordinal.map(source => source.catalogProductId), [product.id])
  const cheaper = await findCatalogSources(db, 'Есть похожее, но дешевле?', '', [costly.id])
  assert.ok(cheaper.some(source => source.catalogProductId === product.id))

  const chat = await (await send('/conversations', 'POST')).json()
  const generation = `/conversations/${chat.id}/generate`
  assert.equal((await send(generation, 'POST', { text: 'Что известно об образце?' })).status, 503)
  assert.equal((await send(`/conversations/${chat.id}`, 'GET', undefined, staff)).status, 404)
  const catalogChat = await (await send('/conversations', 'POST')).json()
  const catalogGeneration = `/conversations/${catalogChat.id}/generate`
  assert.equal((await send(catalogGeneration, 'POST', { text: 'Какие товары есть в каталоге?' })).status, 503)

  // A synthetic upstream transport is only installed for this test process.
  process.env.OPENAI_API_KEY = 'test-fixture-only'
  let providerFailure = false
  let embeddingError
  let slowStream = false
  let tokenGateMode = false
  let prompts = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (tokenGateMode) assert.equal(url, 'https://tokengateai.ru/v1/chat/completions')
    else assert.match(url, /^https:\/\/api\.openai\.com\//)
    if (url.includes('/models/')) return Response.json({ id: 'test-model' })
    if (providerFailure) return new Response(null, { status: 429 })
    const body = JSON.parse(init.body)
    if (url.endsWith('/embeddings')) {
      if (embeddingError) return Response.json({ error: embeddingError }, { status: 429 })
      return Response.json({ data: body.input.map((_, index) => ({ index, embedding: vector })), usage: { prompt_tokens: 10 } })
    }
    prompts.push(body.messages)
    if (slowStream) {
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Часть ответа"}}]}\n\n'))
          init.signal.addEventListener('abort', () => controller.error(init.signal.reason), { once: true })
        }
      }))
    }
    const requestContext = body.messages.at(-1).content.split('\n')[1]
    const { sources } = JSON.parse(requestContext)
    const content = sources.length
      ? 'Подходящие варианты есть в источниках ' + sources.map(source => `[${source.ref}]`).join(' ') + '.'
      : 'Пока нет достаточной информации. Какой товар вас интересует?'
    const frames = [
      { choices: [{ delta: { content } }] },
      { choices: [], usage: { prompt_tokens: 50, completion_tokens: 10 } }
    ]
    return new Response(frames.map(frame => 'data: ' + JSON.stringify(frame) + '\n\n').join('') + 'data: [DONE]\n\n')
  })

  assert.equal((await (await send('/check', 'POST', { provider: 'openai', model: 'gpt-5.4-mini' })).json()).state, 'connected')
  const personalChat = await (await send('/conversations', 'POST')).json()
  const personalGeneration = `/conversations/${personalChat.id}/generate`
  const ownQuestion = { text: `Где заказ №${ownOrder.id} и сколько баллов?` }
  assert.equal((await send(personalGeneration, 'POST', ownQuestion, admin, false)).status, 403)
  assert.match(await (await send(personalGeneration, 'POST', ownQuestion)).text(), /отправлен.*начислено баллов: 10/)
  const staffChat = await (await send('/conversations', 'POST', undefined, staff)).json()
  const denied = await send(`/conversations/${staffChat.id}/generate`, 'POST', ownQuestion, staff)
  assert.match(await denied.text(), /не найден/)
  assert.equal(await db.aiUsage.count(), 0)
  const unknown = await (await send(generation, 'POST', { text: 'Пробный вопрос' })).text()
  assert.match(unknown, /нет достаточной информации/)
  assert.equal(prompts.length, 1)
  const overviewFrames = (await (await send(catalogGeneration, 'POST', { text: 'Какие товары есть в каталоге?' })).text())
    .trim().split('\n').map(line => JSON.parse(line))
  assert.ok(overviewFrames.at(-1).message.sources.some(source => source.catalogProductId === product.id))
  assert.match(JSON.stringify(prompts.at(-1)), /Синтетический образец/)
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)), /Скрытый образец/)
  assert.ok(overviewFrames.at(-1).message.costMicros > 0)
  const refreshed = await send(catalogGeneration, 'POST', { regenerate: true })
  assert.equal(refreshed.status, 200)
  await refreshed.text()
  const detailFrames = (await (await send(catalogGeneration, 'POST', { text: 'Расскажи про Синтетический' })).text())
    .trim().split('\n').map(line => JSON.parse(line))
  assert.equal(detailFrames.at(-1).message.sources[0].catalogProductId, product.id)
  assert.match(JSON.stringify(prompts.at(-1)), /test fixture/)
  assert.match(JSON.stringify(prompts.at(-1)), /basePriceRub/)
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)), /private catalog fixture|costPrice/)
  const followup = await (await send(catalogGeneration, 'POST', { text: 'А сколько стоит?' })).text()
  assert.match(followup, /catalogProductId/)
  const productLink = await (await send(catalogGeneration, 'POST', { text: 'Дай ссылку на товар' })).text()
  assert.match(productLink, /catalogProductId/)
  assert.match(JSON.stringify(prompts.at(-1)), new RegExp(`https://angel-wings\\.ru/product/${product.id}`))
  const hidden = await (await send(catalogGeneration, 'POST', { text: 'Расскажи про Скрытый образец' })).text()
  assert.match(hidden, /нет достаточной информации/)
  assert.equal((await upload(Buffer.from('invalid'), 'invalid.pdf')).status, 400)
  const uploaded = await upload(await docx('Материал синтетического образца — стекло.'), 'Тестовый протокол.docx')
  assert.equal(uploaded.status, 201, await uploaded.clone().text())
  const first = await uploaded.json()
  assert.equal(first.status, 'REVIEW', JSON.stringify(first))
  assert.equal(first.filename, 'Тестовый протокол.docx')
  assert.equal((await (await send('/documents')).json())[0].title, 'Тестовый протокол')
  await db.aiVersion.update({ where: { id: first.id }, data: { status: 'FAILED', extracted: null, error: 'Ошибка теста' } })
  const retried = await send('/versions/' + first.id + '/extract', 'POST')
  assert.equal(retried.status, 200)
  assert.equal((await retried.json()).status, 'REVIEW')
  assert.equal(await db.aiVersion.count(), 1)
  assert.match((await (await send('/versions/' + first.id)).json()).extracted, /стекло/)
  assert.equal((await send('/versions/' + first.id + '/publish', 'POST', { approved: false })).status, 400)
  assert.equal((await send('/versions/' + first.id + '/publish', 'POST', { approved: true })).status, 200)
  assert.equal((await send('/versions/' + first.id + '/extract', 'POST')).status, 409)

  const document = (await (await send('/documents')).json())[0]
  const draft = await (await upload(await pdf('SYNTHETIC DRAFT CONTENT'), 'new.pdf', document.id)).json()
  assert.equal(draft.status, 'REVIEW', JSON.stringify(draft))
  assert.match((await (await send('/versions/' + draft.id)).json()).extracted, /SYNTHETIC DRAFT CONTENT/)
  const download = await send('/versions/' + draft.id + '/file')
  assert.equal(download.status, 200)
  assert.match(download.headers.get('content-disposition'), /^attachment/)
  assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')

  const stream = await send(generation, 'POST', { text: 'Из чего состоит образец? test@example.test' })
  assert.equal(stream.status, 200)
  const frames = (await stream.text()).trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(frames.map(frame => frame.type), ['start', 'delta', 'done'])
  const reply = frames.at(-1).message
  assert.equal(reply.status, 'COMPLETE')
  assert.equal(reply.inputTokens, 60)
  assert.equal(reply.outputTokens, 10)
  assert.equal(reply.sources[0].versionId, first.id)
  assert.doesNotMatch(JSON.stringify(prompts), /SYNTHETIC DRAFT CONTENT|test@example\.test/)
  assert.match(JSON.stringify(prompts), /Пробный вопрос/)
  assert.equal((await (await send('/conversations?q=СОСТОИТ')).json()).length, 1)
  await send('/conversations/' + chat.id, 'PATCH', { title: 'Тестовый диалог' })
  assert.equal((await (await send('/conversations/' + chat.id)).json()).title, 'Тестовый диалог')

  const publishDraft = () => send('/versions/' + draft.id + '/publish', 'POST', { approved: true })
  embeddingError = { code: 'credit_balance_exhausted', type: 'insufficient_quota', message: 'raw provider details' }
  const quotaFailure = await publishDraft()
  assert.equal(quotaFailure.status, 429)
  assert.deepEqual(await quotaFailure.json(), { error: 'У OpenAI закончились средства на балансе API' })
  const failedDraft = await (await send('/versions/' + draft.id)).json()
  assert.equal(failedDraft.status, 'INDEX_FAILED')
  assert.equal(failedDraft.error, 'У OpenAI закончились средства на балансе API')
  assert.match(failedDraft.extracted, /SYNTHETIC DRAFT CONTENT/)

  embeddingError = { code: 'rate_limit_exceeded' }
  const rateFailure = await publishDraft()
  assert.equal(rateFailure.status, 429)
  assert.match((await rateFailure.json()).error, /временный лимит/)

  embeddingError = undefined
  assert.equal((await publishDraft()).status, 200)
  const versions = (await (await send('/documents')).json())[0].versions
  assert.deepEqual(versions.map(version => version.status), ['PUBLISHED', 'ARCHIVED'])

  slowStream = true
  const stop = new AbortController()
  const streaming = await send(generation, 'POST', { regenerate: true }, admin, true, stop.signal)
  const reader = streaming.body.getReader()
  let received = ''
  while (!received.includes('Часть ответа')) {
    const chunk = await reader.read()
    assert.equal(chunk.done, false)
    received += Buffer.from(chunk.value).toString('utf8')
  }
  stop.abort()
  await reader.cancel().catch(() => {})
  let stopped
  for (let attempt = 0; attempt < 30; attempt++) {
    stopped = await db.aiMessage.findFirst({ where: { conversationId: chat.id }, orderBy: { id: 'desc' } })
    if (stopped.status === 'STOPPED') break
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  assert.equal(stopped?.status, 'STOPPED')
  assert.equal(stopped.text, 'Часть ответа')
  slowStream = false

  providerFailure = true
  const failed = await (await send(generation, 'POST', { regenerate: true })).text()
  assert.match(failed, /лимит запросов/)
  providerFailure = false
  process.env.AW_AI_CALLS_PER_MINUTE = '1'
  assert.match(await (await send(generation, 'POST', { regenerate: true })).text(), /лимит запросов/)
  process.env.AW_AI_CALLS_PER_MINUTE = '50'
  process.env.AW_AI_DAILY_USD = '0.000001'
  assert.match(await (await send(generation, 'POST', { regenerate: true })).text(), /дневной бюджет/)
  assert.ok(await db.aiUsage.count({ where: { status: 'REPORTED' } }))

  process.env.AW_AI_DAILY_USD = '2'
  process.env.AW_AI_UPSTREAM = 'tokengate'
  process.env.TOKENGATE_API_KEY = 'synthetic-tokengate-key'
  tokenGateMode = true
  const now = Date.now()
  const offer = { name: 'Открытая тестовая акция', kind: 'percent', value: 7, enabled: true, stackable: true, minAmount: 50 }
  await saveRule(db, { ...offer, startsAt: new Date(now - 60000).toISOString(), endsAt: new Date(now + 600000).toISOString() })
  await saveRule(db, { ...offer, name: 'Просроченная тестовая акция', startsAt: new Date(now - 120000).toISOString(), endsAt: new Date(now - 60000).toISOString() })
  await db.promoCode.create({ data: { code: 'PRIVATE-FIXTURE-CODE', discountValue: 5, recipientUserId: admin.id } })
  const localDraft = await (await upload(await docx('Материал синтетического образца — стекло. Хранение в сухом месте.'), 'Протокол.docx', document.id)).json()
  await db.aiVersion.update({ where: { id: localDraft.id }, data: { status: 'INDEX_FAILED', error: 'HTTP 404' } })
  const before = await db.aiUsage.count()
  assert.equal((await send('/versions/' + localDraft.id + '/publish', 'POST', { approved: true })).status, 200)
  assert.equal(await db.aiUsage.count(), before)
  assert.equal((await db.aiChunk.findFirst({ where: { versionId: localDraft.id } })).embeddingModel, 'keyword')
  const tokenGateChat = await (await send('/conversations', 'POST')).json()
  const tokenGateGeneration = '/conversations/' + tokenGateChat.id + '/generate'
  const localReply = (await (await send(tokenGateGeneration, 'POST', { text: 'Какой материал у образца?' })).text())
    .trim().split('\n').map(line => JSON.parse(line)).at(-1).message
  assert.equal(localReply.status, 'COMPLETE')
  assert.equal(localReply.sources[0].versionId, localDraft.id)
  assert.equal(await db.aiUsage.count(), before + 1)
  const purchase = await (await send(tokenGateGeneration, 'POST', { text: 'Помоги выбрать товар до 150 рублей. Есть акции?' })).text()
  assert.match(purchase, /catalogProductId/)
  assert.match(purchase, /"kind":"promotions"/)
  const purchasePrompt = JSON.stringify(prompts.at(-1))
  assert.match(purchasePrompt, /Открытая тестовая акция/)
  assert.match(purchasePrompt, /budgetRub/)
  assert.doesNotMatch(purchasePrompt, /Просроченная тестовая акция|PRIVATE-FIXTURE-CODE|Скрытый образец|Образец вне бюджета/)
  const unrelated = await (await send(tokenGateGeneration, 'POST', { text: 'Что известно о марсоходе?' })).text()
  assert.match(unrelated, /нет достаточной информации/)
  assert.equal(await db.aiUsage.count(), before + 3)
  await db.promoCode.create({ data: {
    code: 'SHOPPER-ONLY', discountValue: 10, usageType: 'multi', maxActivations: 0, recipientUserId: admin.id
  } })
  const quoted = await shoppingSources(db, admin, 'Сколько будет с доставкой?', {
    city: 'Казань', promoCode: 'SHOPPER-ONLY',
    basket: [{ productId: product.id, quantity: 1, dosage: '' }]
  }, {
    findCity: async () => [{ code: 72, city: 'Казань', country_code: 'RU' }],
    calculateDeliveryWithDestinationTariff: async ({ to_code, weight, tariff_code }) => {
      assert.deepEqual({ to_code, weight, tariff_code }, { to_code: 72, weight: 150, tariff_code: 136 })
      return { total_sum: 200, period_min: 2, period_max: 4 }
    }
  })
  const quote = JSON.parse(quoted.find(item => item.kind === 'quote').text)
  assert.equal(quote.promoDiscountRub, 10)
  assert.equal(quote.checkoutDiscountRub, 6.3)
  assert.equal(quote.goodsTotalRub, 83.7)
  assert.equal(quote.delivery.estimatedDeliveryRub, 200.63)
  assert.equal((await db.promoCode.findUnique({ where: { code: 'SHOPPER-ONLY' } })).activationCount, 0)
  const followupAfterOrder = await send(personalGeneration, 'POST', {
    text: 'Какой товар выбрать до 150 ₽ с промокодом SHOPPER-ONLY?',
    shopping: { basket: [{ productId: product.id, quantity: 1, dosage: '' }] }
  })
  assert.equal(followupAfterOrder.status, 200)
  assert.match(await followupAfterOrder.text(), /catalogProductId/)
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)), /Private fixture|Где заказ №|SHOPPER-ONLY/)
  const cashbackActive = await findPromotionSource(db, 'Какие акции?', false, new Date('2026-12-31T23:59:59+03:00'))
  assert.equal(JSON.parse(cashbackActive.text).cashback.percent, 10)
  const cashbackExpired = await findPromotionSource(db, 'Какие акции?', false, new Date('2027-01-01T00:00:00+03:00'))
  assert.equal(JSON.parse(cashbackExpired.text).cashback, null)
  delete process.env.AW_AI_UPSTREAM
  delete process.env.TOKENGATE_API_KEY

  assert.equal((await send('/conversations/' + chat.id, 'DELETE')).status, 204)
  assert.equal((await send('/documents/' + document.id, 'DELETE')).status, 204)
  assert.equal(await db.aiChunk.count(), 0)
})

test('remote-only AI routes checks, embeddings and chat to the worker without falling back', async t => {
  const env = {
    AW_AI_SERVICE_URL: 'https://worker.example.test/ai/',
    AW_AI_SERVICE_TOKEN: 'synthetic-shared-worker-token-123456',
    AW_AI_REQUIRE_WORKER: 'true',
    AW_AI_UPSTREAM: 'openai',
    OPENAI_API_KEY: 'synthetic-key-for-this-test'
  }
  const original = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  Object.assign(process.env, env)

  delete process.env.AW_AI_SERVICE_URL
  assert.equal(providerAdapter('openai'), null)
  assert.ok(providerAdapter('openai', { localOnly: true }))
  process.env.AW_AI_SERVICE_URL = env.AW_AI_SERVICE_URL

  const paths = []
  let unreachable = false
  let workerLimit
  let workerError
  let expectedProvider = 'openai'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(url.startsWith('https://worker.example.test/ai/'), url)
    assert.equal(options.headers.Authorization, 'Bearer ' + env.AW_AI_SERVICE_TOKEN)
    assert.equal(JSON.parse(options.body).provider, expectedProvider)
    const path = new URL(url).pathname
    paths.push(path)
    if (unreachable) throw new Error('test connection refused')
    if (path === '/ai/check') return new Response(null, { status: 204 })
    if (path === '/ai/embed') {
      if (workerError) return new Response('private upstream details', {
        status: 502, headers: { 'X-AW-AI-Error-Code': workerError }
      })
      if (workerLimit) return new Response('Too Many Requests', {
        status: 429, headers: workerLimit
      })
      return Response.json({ vectors: [vector] })
    }
    return new Response('{"text":"answer"}\n{"done":true}\n')
  })

  const model = getModel('openai', 'gpt-5.4-mini')
  const adapter = providerAdapter('openai')
  await adapter.check(model.id)
  assert.deepEqual((await adapter.embed(['test'])).vectors, [vector])
  const frames = []
  for await (const frame of adapter.stream(model, [{ role: 'user', content: 'test' }])) frames.push(frame)
  assert.deepEqual(frames, [{ text: 'answer' }])

  workerLimit = { 'X-AW-AI-Error-Code': 'project_spend_limit_exceeded' }
  await assert.rejects(adapter.embed(['test']), { status: 429, message: 'Достигнут лимит расходов проекта OpenAI' })
  workerLimit = {}
  await assert.rejects(adapter.embed(['test']), { status: 429, message: 'Достигнут лимит запросов или средств у поставщика' })

  unreachable = true
  await assert.rejects(adapter.check(model.id), { status: 502 })
  assert.deepEqual(paths, ['/ai/check', '/ai/embed', '/ai/chat', '/ai/embed', '/ai/embed', '/ai/check'])

  process.env.AW_AI_UPSTREAM = expectedProvider = 'tokengate'
  unreachable = false
  workerLimit = null
  await providerAdapter('openai').check('gpt-5.6-luna')
  assert.deepEqual((await providerAdapter('openai').embed(['test'])).vectors, [vector])
  workerError = 'UPSTREAM_HTTP_404'
  await assert.rejects(providerAdapter('openai').embed(['test']), {
    status: 502, message: 'TokenGate вернул HTTP 404 при запросе эмбеддингов (text-embedding-3-small)'
  })
  workerError = 'untrusted-response'
  await assert.rejects(providerAdapter('openai').embed(['test']), {
    status: 502, message: 'AI-воркер вернул HTTP 502'
  })
})

test('TokenGate routes all upstream operations to its own host and key', async t => {
  const env = {
    AW_AI_UPSTREAM: 'tokengate',
    TOKENGATE_API_KEY: 'synthetic-tokengate-key',
    OPENAI_API_KEY: 'synthetic-openai-key'
  }
  const original = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  process.env.AW_AI_UPSTREAM = env.AW_AI_UPSTREAM
  process.env.OPENAI_API_KEY = env.OPENAI_API_KEY
  delete process.env.TOKENGATE_API_KEY
  assert.equal(providerAdapter('openai', { localOnly: true }), null)
  process.env.TOKENGATE_API_KEY = env.TOKENGATE_API_KEY

  assert.equal(providerChoices()[0].label, 'TokenGate')
  const settings = effectiveAiSettings({ provider: 'openai', model: 'gpt-5.4-mini', prompt: 'Сохрани этот стиль' })
  assert.equal(settings.model, 'gpt-5.6-luna')
  assert.equal(settings.prompt, 'Сохрани этот стиль')
  assert.equal(effectiveAiSettings({ ...settings, model: 'gpt-6.1-terra' }).model, 'gpt-6.1-terra')

  const paths = []
  let embedModel = 'text-embedding-3-small'
  let embeddingResponse
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(url.startsWith('https://tokengateai.ru/v1/'))
    assert.equal(options.headers.Authorization, 'Bearer ' + env.TOKENGATE_API_KEY)
    assert.equal(options.redirect, 'error')
    const path = new URL(url).pathname
    paths.push(path)
    if (path === '/v1/models') return Response.json({ data: [{ id: 'gpt-5.6-luna' }] })
    const body = JSON.parse(options.body)
    if (path === '/v1/embeddings') {
      assert.equal(body.model, 'text-embedding-3-small')
      assert.equal(body.dimensions, 256)
      if (embeddingResponse) return embeddingResponse
      return Response.json({
        model: embedModel, data: [{ index: 0, embedding: vector }], usage: { prompt_tokens: 4 }
      })
    }
    assert.equal(body.model, 'gpt-5.6-luna')
    assert.equal(body.stream, true)
    return new Response('data: {"choices":[{"delta":{"content":"Ответ"}}]}\n\ndata: [DONE]\n\n')
  })

  const adapter = providerAdapter('openai', { localOnly: true })
  await adapter.check(settings.model)
  assert.deepEqual((await adapter.embed(['test'])).vectors, [vector])
  const frames = []
  for await (const frame of adapter.stream(getModel(settings.provider, settings.model), [{ role: 'user', content: 'test' }])) {
    frames.push(frame)
  }
  assert.deepEqual(frames, [{ text: 'Ответ' }])
  assert.deepEqual(paths, ['/v1/models', '/v1/embeddings', '/v1/chat/completions'])
  await assert.rejects(adapter.check('gpt-6.1-terra'), { status: 502 })
  embedModel = 'unexpected-model'
  await assert.rejects(adapter.embed(['test']), { status: 502, providerCode: 'EMBED_WRONG_MODEL' })

  embeddingResponse = Response.json({ data: [{ index: 0, embedding: vector }] })
  assert.deepEqual(await adapter.embed(['test']), { vectors: [vector], usage: undefined })
  embeddingResponse = Response.json({ data: [{ index: 0, embedding: [1, 0] }] })
  await assert.rejects(adapter.embed(['test']), { status: 502, providerCode: 'EMBED_WRONG_DIMENSIONS' })
  embeddingResponse = new Response('private upstream details', { status: 404 })
  await assert.rejects(adapter.embed(['test']), {
    status: 502, message: 'TokenGate вернул HTTP 404 при запросе эмбеддингов (text-embedding-3-small)'
  })
})
