import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import axios from 'axios'
import { buildOrderMessage, notifyOrderToTelegram } from './telegram.js'

const plain = message => message.replace(/\u00a0|\u202f/g, ' ')

test('free needles are identified as a gift without changing paid packs', () => {
  const message = plain(buildOrderMessage({ id: 1, total: 900, items: [
    { productId: 169, product: { title: 'Иглы для шприц-ручек' }, price: 900, quantity: 1 },
    { productId: 169, product: { title: 'Иглы для шприц-ручек' }, price: 0, quantity: 1 }
  ] }))
  assert.match(message, /Иглы для шприц-ручек — 1 шт, 900 ₽/)
  assert.match(message, /Иглы для шприц-ручек \(подарок\) — 1 шт, 0 ₽/)
})

test('compact order shows promo, both point deductions and Moscow date', () => {
  const message = plain(buildOrderMessage({ id: 1001, createdAt: '2026-12-03T21:30:00Z',
    status: 'pending', paymentStatus: 'PAID', paymentType: 'card',
    total: 11553, discountAmount: 1000, userPointsUsed: 200, partnerBonusAmount: 300,
    promoCode: { code: 'SALE5' }, user: { telegramId: '123456789' },
    customerName: 'Иван <Тест>', customerPhone: '+79000000000', customerEmail: 'test@example.com',
    deliveryTariffCode: 136, deliveryTariffName: 'СДЭК', deliveryPrice: 1553,
    deliveryPickupPoint: 'MSK1', shippingAddress: 'Москва, Тестовая, 1',
    items: [{ product: { title: 'Товар & тест' }, dosage: '15мг', price: 6000, quantity: 2 }] }))
  assert.match(message, /^<b>Новый заказ<\/b>\n\n<b>Заказ:<\/b> #1001/)
  assert.match(message, /Иван &lt;Тест&gt;/)
  assert.match(message, /Товар &amp; тест \(15мг\) — 2 шт, 12 000 ₽/)
  assert.match(message, /Скидка по промокоду:<\/b> −500 ₽/)
  assert.match(message, /Баллы клиента:<\/b> списано 200 ₽/)
  assert.match(message, /Баллы партнёра:<\/b> списано 300 ₽/)
  assert.match(message, /Сумма:<\/b> 11 000 ₽/)
  assert.match(message, /клиент оплачивает СДЭКу отдельно \(1 553 ₽\)/)
  assert.match(message, /Дата:<\/b> 04\.12\.2026, 00:30 \(МСК\)/)
  assert.match(message, /Статус оплаты:<\/b> ✅ Оплачен/)
  assert.match(message, /<b>Telegram:<\/b> <a href="tg:\/\/user\?id=123456789">Профиль клиента<\/a>/)
  assert.ok(message.indexOf('<b>Клиент:</b>') < message.indexOf('<b>Состав заказа:</b>'))
  assert.doesNotMatch(message, /🆕|👤|📦|💰/)
})

test('internal Moscow delivery stays in total, CDEK charge of 690 is still external', () => {
  const base = { id: 2, total: 10690, deliveryPrice: 690, items: [{ price: 10000, quantity: 1 }] }
  const courier = plain(buildOrderMessage({ ...base, deliveryTariffName: 'Курьер по Москве (внутренняя доставка)', origin: 'ADMIN_MANUAL', paymentType: 'cash', status: 'PROCESSING' }))
  assert.match(courier, /Доставка:<\/b> Курьер по Москве/)
  assert.match(courier, /Сумма:<\/b> 10 690 ₽/)
  assert.doesNotMatch(courier, /СДЭКу отдельно/)
  const cdek = plain(buildOrderMessage({ ...base, deliveryTariffCode: 136 }))
  assert.match(cdek, /Доставка:<\/b> Доставка СДЭК/)
  assert.match(cdek, /Сумма:<\/b> 10 000 ₽/)
})

test('handles pickup, missing contacts and non-promo points without duplicate discounts', () => {
  const message = plain(buildOrderMessage({ id: 3, total: 0, deliveryTariffName: 'Самовывоз', userPointsUsed: 1000, discountAmount: 1000, notes: '<b>test</b>' }))
  assert.match(message, /Доставка:<\/b> Самовывоз/)
  assert.match(message, /Комментарий:<\/b> &lt;b&gt;test&lt;\/b&gt;/)
  assert.match(message, /<b>Скидка:<\/b> 0 ₽/)
  assert.match(message, /<b>Промокод:<\/b> Промокод не введён/)
  assert.match(message, /<b>Telegram:<\/b> Не указан/)
})

test('Telegram link accepts only a valid stored account ID', () => {
  for (const telegramId of [null, '', '0', '-1', '123" onclick="bad']) {
    const message = buildOrderMessage({ id: 1, user: { telegramId } })
    assert.match(message, /<b>Telegram:<\/b> Не указан/)
    assert.doesNotMatch(message, /tg:\/\/user/)
  }
})

test('promo field always shows code terms or absence, without inventing a percentage for fixed discounts', () => {
  const percentage = plain(buildOrderMessage({ id: 1, promoCode: { code: 'SALE23', discountType: 'percentage', discountValue: 23 } }))
  assert.match(percentage, /Промокод:<\/b> SALE23 \(23%\)/)
  const fixed = plain(buildOrderMessage({ id: 2, promoCode: { code: 'FIX500', discountType: 'fixed', discountValue: 500 } }))
  assert.match(fixed, /Промокод:<\/b> FIX500 \(фиксированная скидка 500 ₽\)/)
  assert.doesNotMatch(fixed, /500%/)
  assert.match(buildOrderMessage({ id: 3 }), /Промокод:<\/b> Промокод не введён/)
})

test('relay notifications use a scoped TLS 1.2 agent and retain HMAC authentication', async () => {
  const originalPost = axios.post
  const originalUrl = process.env.TELEGRAM_RELAY_URL
  const originalSecret = process.env.TELEGRAM_RELAY_SECRET
  const originalOriginIp = process.env.TELEGRAM_RELAY_ORIGIN_IP
  let request

  process.env.TELEGRAM_RELAY_URL = 'https://relay.example.test'
  process.env.TELEGRAM_RELAY_SECRET = 'test-relay-secret'
  delete process.env.TELEGRAM_RELAY_ORIGIN_IP
  axios.post = async (url, body, options) => {
    request = { url, body, options }
    return { status: 200, data: { ok: true, messageId: 123 } }
  }

  try {
    const result = await notifyOrderToTelegram({ id: 648, total: 100, discountAmount: 600, userPointsUsed: 100, partnerBonusAmount: 200, promoCode: { code: 'SALE10', discountType: 'percentage', discountValue: 10 }, items: [] })
    assert.equal(result.ok, true)
    assert.equal(result.messageId, 123)
    assert.equal(request.url, 'https://relay.example.test/telegram/orders')
    const message = JSON.parse(request.body).text
    assert.match(message, /<b>Промокод:<\/b> SALE10 \(10%\)/)
    assert.match(message, /<b>Скидка по промокоду:<\/b> −300 ₽/)
    assert.equal(request.options.httpsAgent.options.family, 4)
    assert.equal(request.options.httpsAgent.options.minVersion, 'TLSv1.2')
    assert.equal(request.options.httpsAgent.options.maxVersion, 'TLSv1.2')
    assert.equal(request.options.httpsAgent.options.rejectUnauthorized, undefined)
    const timestamp = request.options.headers['X-AngelWings-Timestamp']
    const signature = crypto.createHmac('sha256', 'test-relay-secret')
      .update(`${timestamp}.${request.body}`).digest('hex')
    assert.equal(request.options.headers['X-AngelWings-Signature'], signature)
  } finally {
    axios.post = originalPost
    if (originalUrl === undefined) delete process.env.TELEGRAM_RELAY_URL
    else process.env.TELEGRAM_RELAY_URL = originalUrl
    if (originalSecret === undefined) delete process.env.TELEGRAM_RELAY_SECRET
    else process.env.TELEGRAM_RELAY_SECRET = originalSecret
    if (originalOriginIp === undefined) delete process.env.TELEGRAM_RELAY_ORIGIN_IP
    else process.env.TELEGRAM_RELAY_ORIGIN_IP = originalOriginIp
  }
})

test('uses the authenticated direct origin before POST when the public route is down', async () => {
  const originalGet = axios.get
  const originalPost = axios.post
  const originalUrl = process.env.TELEGRAM_RELAY_URL
  const originalSecret = process.env.TELEGRAM_RELAY_SECRET
  const originalOriginIp = process.env.TELEGRAM_RELAY_ORIGIN_IP
  let request

  process.env.TELEGRAM_RELAY_URL = 'https://tg.angel-wings.ru'
  process.env.TELEGRAM_RELAY_SECRET = 'test-relay-secret'
  process.env.TELEGRAM_RELAY_ORIGIN_IP = '192.0.2.10'
  axios.get = async () => { throw Object.assign(new Error('Public route timed out'), { code: 'ETIMEDOUT' }) }
  axios.post = async (url, body, options) => {
    request = { url, body, options }
    return { status: 200, data: { ok: true, messageId: 456 } }
  }

  try {
    const result = await notifyOrderToTelegram({ id: 648, total: 100, items: [] })
    assert.equal(result.messageId, 456)
    assert.equal(request.url, 'https://tg.angel-wings.ru/telegram/orders')
    assert.equal(request.options.proxy, false)
    assert.equal(request.options.maxRedirects, 0)
    assert.equal(request.options.httpsAgent.options.maxVersion, 'TLSv1.2')
    const lookup = request.options.httpsAgent.options.lookup
    await new Promise(resolve => lookup('tg.angel-wings.ru', { all: true }, (_error, addresses) => {
      assert.deepEqual(addresses, [{ address: '192.0.2.10', family: 4 }])
      resolve()
    }))
    const signature = crypto.createHmac('sha256', 'test-relay-secret')
      .update(`${request.options.headers['X-AngelWings-Timestamp']}.${request.body}`).digest('hex')
    assert.equal(request.options.headers['X-AngelWings-Signature'], signature)
  } finally {
    axios.get = originalGet
    axios.post = originalPost
    if (originalUrl === undefined) delete process.env.TELEGRAM_RELAY_URL
    else process.env.TELEGRAM_RELAY_URL = originalUrl
    if (originalSecret === undefined) delete process.env.TELEGRAM_RELAY_SECRET
    else process.env.TELEGRAM_RELAY_SECRET = originalSecret
    if (originalOriginIp === undefined) delete process.env.TELEGRAM_RELAY_ORIGIN_IP
    else process.env.TELEGRAM_RELAY_ORIGIN_IP = originalOriginIp
  }
})

test('does not fail over after an ambiguous POST timeout', async () => {
  const originalGet = axios.get
  const originalPost = axios.post
  const originalUrl = process.env.TELEGRAM_RELAY_URL
  const originalSecret = process.env.TELEGRAM_RELAY_SECRET
  const originalOriginIp = process.env.TELEGRAM_RELAY_ORIGIN_IP
  const originalAttempts = process.env.TELEGRAM_RELAY_RETRY_ATTEMPTS
  let posts = 0

  process.env.TELEGRAM_RELAY_URL = 'https://tg.angel-wings.ru'
  process.env.TELEGRAM_RELAY_SECRET = 'test-relay-secret'
  process.env.TELEGRAM_RELAY_ORIGIN_IP = '192.0.2.10'
  process.env.TELEGRAM_RELAY_RETRY_ATTEMPTS = '1'
  axios.get = async () => ({ status: 200, data: { ok: true } })
  axios.post = async () => { posts++; throw new Error('POST timed out') }

  try {
    await assert.rejects(notifyOrderToTelegram({ id: 648, total: 100, items: [] }), /POST timed out/)
    assert.equal(posts, 1)
  } finally {
    axios.get = originalGet
    axios.post = originalPost
    for (const [name, value] of [
      ['TELEGRAM_RELAY_URL', originalUrl],
      ['TELEGRAM_RELAY_SECRET', originalSecret],
      ['TELEGRAM_RELAY_ORIGIN_IP', originalOriginIp],
      ['TELEGRAM_RELAY_RETRY_ATTEMPTS', originalAttempts]
    ]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})
