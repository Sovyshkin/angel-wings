import https from 'node:https'
import crypto from 'node:crypto'
import { isIP } from 'node:net'
import axios from 'axios'
import { getOrderDisplayTotal } from '../utils/orderDisplayTotal.js'

// The primary server can reach the relay through Cloudflare with TLS 1.2, while
// its Node.js TLS 1.3 handshake stalls. Scope this compatibility setting to the
// relay connection; all other HTTPS clients keep their normal TLS negotiation.
const relayHttpsAgent = new https.Agent({
  family: 4,
  keepAlive: true,
  minVersion: 'TLSv1.2',
  maxVersion: 'TLSv1.2'
})

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString('ru-RU')} ₽`
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Moscow'
  })
}

function getDeliveryLabel(order) {
  const tariffName = String(order?.deliveryTariffName || '').trim()
  const pickupName = String(order?.deliveryPickupName || '').trim()
  const city = String(order?.deliveryCity || '').trim()
  const deliveryPrice = Number(order?.deliveryPrice || 0)

  if (isRecipientPaidCdekDelivery(order)) return 'СДЭК'
  if (/курьер/i.test(tariffName) || /курьер/i.test(pickupName) || deliveryPrice === 690) {
    return 'Курьер по Москве'
  }
  if (/самовывоз/i.test(tariffName) || /самовывоз/i.test(pickupName)) {
    return 'Самовывоз'
  }
  if (order?.cdekOrderUuid || /cdek/i.test(tariffName)) {
    return 'Доставка СДЭК'
  }
  if (tariffName) return tariffName
  if (pickupName) return pickupName
  if (city) return `Доставка: ${city}`
  return 'Доставка не указана'
}

function getPaymentLabel(order) {
  const paymentStatus = String(order?.paymentStatus || '').trim().toUpperCase()
  if (paymentStatus === 'PAID') return '✅ Оплачен'
  if (paymentStatus === 'CASH_ON_DELIVERY') return '💵 Наличными при получении'
  if (paymentStatus === 'FAILED') return '❌ Не оплачен'
  if (paymentStatus === 'PENDING') return '⏳ Ожидает оплаты'
  return '⏳ Ожидает оплаты'
}

function isRecipientPaidCdekDelivery(order) {
  const tariffName = String(order?.deliveryTariffName || '').toLowerCase()
  if (/курьер по москве|внутренняя доставка|самовывоз/.test(tariffName)) return false
  return Boolean(
    order?.deliveryTariffCode ||
    order?.deliveryPickupPoint ||
    order?.cdekOrderUuid ||
    tariffName.includes('сдэк') || tariffName.includes('cdek') ||
    tariffName.includes('склад-склад')
  )
}

function getPartnerBonusLines(order) {
  const bonusAmount = Math.max(0, Number(order?.partnerBonusAmount || order?.partnerBonusInfo?.amount || 0))
  if (bonusAmount <= 0) return []

  const balance = order?.partnerBonusInfo?.balance
  const partnerName = order?.partnerBonusInfo?.partnerName || order?.partnerBonusInfo?.partnerEmail || ''
  const availableBalance = Number(balance?.availableBalance)
  const lines = [
    `<b>Баллы партнёра:</b> списано ${escapeHtml(formatMoney(bonusAmount))}`
  ]

  if (partnerName) {
    lines.push(`<b>Партнёр:</b> ${escapeHtml(partnerName)}`)
  }
  if (Number.isFinite(availableBalance)) {
    lines.push(`<b>Баланс партнёра:</b> ${escapeHtml(formatMoney(availableBalance))}`)
  }

  return lines
}

function getDiscountLines(order) {
  const totalDiscountCents = Math.max(0, Math.round(Number(order?.discountAmount || 0) * 100))
  const partnerBonusCents = Math.max(0, Math.round(Number(order?.partnerBonusAmount || 0) * 100))
  const userPointsCents = Math.max(0, Math.round(Number(order?.userPointsUsed || 0) * 100))
  const promoDiscount = Math.max(0, totalDiscountCents - partnerBonusCents - userPointsCents) / 100
  const promoCode = order?.promoCode
  if (!promoCode?.code) {
    return promoDiscount > 0 ? [`🎟 <b>Скидка:</b> −${escapeHtml(formatMoney(promoDiscount))}`] : []
  }
  return [
    `<b>Промокод:</b> ${escapeHtml(promoCode.code)}`,
    `<b>Скидка по промокоду:</b> −${escapeHtml(formatMoney(promoDiscount))}`
  ]
}

function getOrderStatusLabel(status) {
  return ({ PENDING: 'Ожидает', PROCESSING: 'В обработке', SHIPPED: 'Отправлен',
    DELIVERED: 'Доставлен', RETURNED: 'Возврат', CANCELLED: 'Отменён',
    CONFIRMED: 'Подтверждён', COMPLETED: 'Завершён' })[String(status || '').toUpperCase()] || 'Не указан'
}

function getPaymentMethodLabel(order) {
  const methods = { card: 'Картой', sbp: 'СБП', tinkoff: 'T-Pay', dolyame: 'Долями',
    digitalruble: 'Цифровой рубль', cash: 'Наличными', bank_transfer: 'Банковский перевод',
    external_card: 'Картой вне сайта', external_sbp: 'СБП вне сайта',
    cash_on_delivery: 'Наличными курьеру', prepaid: 'Оплачено ранее вне сайта',
    discount: 'Баллы и скидки', no_payment: 'Без оплаты / подарок', other: 'Другой способ' }
  return methods[String(order?.paymentType || '').toLowerCase()]
    || (order?.paymentStatus === 'CASH_ON_DELIVERY' ? 'Наличными при получении' : 'Не выбран')
}

export function buildOrderMessage(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const subtotalCents = items.reduce((sum, item) => sum + Math.round(Number(item.price || 0) * 100) * Number(item.quantity || 0), 0)
  const cdekDelivery = isRecipientPaidCdekDelivery(order)
  const deliveryPrice = Math.max(0, Number(order.deliveryPrice || 0))
  const userPoints = Math.max(0, Number(order.userPointsUsed || 0))
  const telegramId = String(order.user?.telegramId || '').trim()
  const telegram = /^\d+$/.test(telegramId)
    ? `<a href="tg://user?id=${telegramId}">Профиль клиента</a>` : 'Не указан'
  const lines = []
  for (const item of items) {
    const title = item?.product?.title || `Товар #${item?.productId || '—'}`
    const dosage = item?.dosage ? ` (${item.dosage})` : ''
    const qty = Number(item?.quantity || 0)
    const itemTotal = Number(item?.price || 0) * qty
    lines.push(`• ${escapeHtml(title)}${escapeHtml(dosage)} × ${qty} шт. = ${formatMoney(itemTotal)}`)
  }

  return [
    `🆕 <b>НОВЫЙ ЗАКАЗ #${order.id}</b>`,
    '',
    `👤 <b>Клиент:</b> ${escapeHtml(order.customerName || '—')}`,
    `📞 <b>Телефон:</b> ${escapeHtml(order.customerPhone || '—')}`,
    `📧 <b>Email:</b> ${escapeHtml(order.customerEmail || '—')}`,
    `🔗 <b>Telegram:</b> ${telegram}`,
    order.origin === 'ADMIN_MANUAL' ? '📝 <b>Источник:</b> Добавлен вручную в админке' : '',
    '',
    '📦 <b>Товары:</b>',
    lines.length ? lines.join('\n') : '• Позиции не найдены',
    '',
    `💰 <b>Сумма товаров:</b> ${formatMoney(subtotalCents / 100)}`,
    ...getDiscountLines(order),
    userPoints > 0 ? `⭐ <b>Баллы клиента:</b> списано ${formatMoney(userPoints)}` : '',
    ...getPartnerBonusLines(order),
    Number(order.discountAmount || 0) > 0 ? `🎟 <b>Всего скидок и баллов:</b> −${formatMoney(order.discountAmount)}` : '',
    `🚚 <b>Доставка:</b> ${escapeHtml(getDeliveryLabel(order))} — ${cdekDelivery ? 'оплачивается отдельно' : deliveryPrice > 0 ? formatMoney(deliveryPrice) : 'бесплатно'}`,
    `💵 <b>Итого к оплате:</b> ${formatMoney(getOrderDisplayTotal(order))}`,
    '',
    `💳 <b>Способ оплаты:</b> ${getPaymentMethodLabel(order)}`,
    `<b>Статус оплаты:</b> ${escapeHtml(getPaymentLabel(order))}`,
    `📍 <b>Адрес:</b> ${escapeHtml(order.shippingAddress || order.deliveryPickupName || order.deliveryCity || '—')}`,
    order.deliveryPickupPoint ? `<b>Код ПВЗ:</b> ${escapeHtml(order.deliveryPickupPoint)}` : '',
    cdekDelivery ? `<b>Оплата доставки:</b> клиент оплачивает СДЭКу отдельно${deliveryPrice > 0 ? ` (расчётная стоимость ${formatMoney(deliveryPrice)})` : ' (стоимость рассчитывается отдельно)'}` : '',
    '',
    `📅 <b>Дата:</b> ${escapeHtml(formatDateTime(order.createdAt))} (МСК)`,
    `📊 <b>Статус:</b> ${getOrderStatusLabel(order.status)}`,
    order?.notes ? `\n💬 <b>Комментарий:</b> ${escapeHtml(order.notes)}` : ''
  ].filter((line, index, all) => line || (index > 0 && all[index - 1])).join('\n').trim()
}

function createRelaySignature(secret, timestamp, body) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex')
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function getPositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

async function selectRelayRoute(relayUrl, orderId) {
  const originIp = String(process.env.TELEGRAM_RELAY_ORIGIN_IP || '').trim()
  if (!originIp) return { httpsAgent: relayHttpsAgent, direct: false }

  if (isIP(originIp) !== 4 || new URL(relayUrl).protocol !== 'https:') {
    throw new Error('TELEGRAM_RELAY_ORIGIN_IP requires an IPv4 address and an HTTPS relay URL')
  }

  try {
    // Check the public route before sending the order. Falling back only before
    // POST avoids sending the same order twice when a POST response is lost.
    const health = await axios.get(`${relayUrl}/health`, {
      timeout: getPositiveInt(process.env.TELEGRAM_RELAY_PREFLIGHT_TIMEOUT_MS, 5000),
      httpsAgent: relayHttpsAgent,
      maxRedirects: 0,
      validateStatus: () => true
    })
    if (health.status === 200 && health.data?.ok === true) {
      return { httpsAgent: relayHttpsAgent, direct: false }
    }
    console.warn('[TELEGRAM] relay public route unhealthy', JSON.stringify({ orderId, httpStatus: health.status }))
  } catch (error) {
    console.warn('[TELEGRAM] relay public route unavailable', JSON.stringify({
      orderId, code: error?.cause?.code || error?.code || null, message: error?.message || null
    }))
  }

  // Keep the original HTTPS hostname for SNI and certificate validation while
  // resolving it to the trusted origin IP instead of a Cloudflare edge address.
  const httpsAgent = new https.Agent({
    family: 4,
    keepAlive: true,
    minVersion: 'TLSv1.2',
    maxVersion: 'TLSv1.2',
    lookup: (_hostname, options, callback) => {
      if (options?.all) callback(null, [{ address: originIp, family: 4 }])
      else callback(null, originIp, 4)
    }
  })
  return { httpsAgent, direct: true }
}

async function postRelayWithRetry({ relayUrl, relaySecret, relayPayload, orderId, endpoint = '/telegram/orders' }) {
  // Durable retries are handled by telegramQueue. Keep this request bounded so one
  // unavailable relay cannot block the worker for several minutes.
  const maxAttempts = getPositiveInt(process.env.TELEGRAM_RELAY_RETRY_ATTEMPTS, 1)
  const baseDelayMs = getPositiveInt(process.env.TELEGRAM_RELAY_RETRY_DELAY_MS, 2500)
  const timeoutMs = getPositiveInt(process.env.TELEGRAM_RELAY_TIMEOUT_MS, 30000)
  const relayBody = JSON.stringify(relayPayload)
  let lastError = null

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const relayTimestamp = String(Date.now())
    const relaySignature = createRelaySignature(relaySecret, relayTimestamp, relayBody)

    console.log('[TELEGRAM] relay request attempt', JSON.stringify({
      orderId,
      attempt,
      maxAttempts,
      relayUrl,
      hasThreadId: Boolean(relayPayload.threadId),
      textLength: relayPayload.text?.length || 0
    }))

    try {
      const route = await selectRelayRoute(relayUrl, orderId)
      if (route.direct) console.warn('[TELEGRAM] using direct relay route', JSON.stringify({ orderId }))
      const response = await axios.post(`${relayUrl}${endpoint}`, relayBody, {
        timeout: timeoutMs,
        httpsAgent: route.httpsAgent,
        ...(route.direct ? { proxy: false } : {}),
        maxRedirects: 0,
        headers: {
          'Content-Type': 'application/json',
          'X-AngelWings-Timestamp': relayTimestamp,
          'X-AngelWings-Signature': relaySignature
        },
        validateStatus: () => true
      })

      console.log('[TELEGRAM] relay response', JSON.stringify({
        orderId,
        attempt,
        httpStatus: response?.status || null,
        ok: response?.data?.ok,
        error: response?.data?.error || null
      }))

      if (Number(response?.status || 0) < 400 && response?.data?.ok !== false) {
        return response
      }

      lastError = new Error(`[TELEGRAM] relay failed: ${JSON.stringify(response?.data || {})}`)
      lastError.relayStatus = Number(response?.status || 0)
      lastError.relayError = String(response?.data?.error || '')

      // 4xx usually means bad secret/body/configuration; retrying won't help.
      if (Number(response?.status || 0) >= 400 && Number(response?.status || 0) < 500) {
        throw lastError
      }
    } catch (error) {
      lastError = error
      console.error('[TELEGRAM] relay attempt failed', JSON.stringify({
        orderId,
        attempt,
        maxAttempts,
        message: error?.message || null,
        code: error?.cause?.code || error?.code || null
      }))

      if (attempt >= maxAttempts) {
        break
      }
    }

    if (attempt >= maxAttempts) {
      break
    }

    const delayMs = baseDelayMs * attempt
    console.warn('[TELEGRAM] relay retry scheduled', JSON.stringify({
      orderId,
      nextAttempt: attempt + 1,
      delayMs
    }))
    await wait(delayMs)
  }

  throw lastError || new Error('[TELEGRAM] relay failed without response')
}

export async function sendPointsCampaignTelegram(chatId, campaign = null) {
  const relayUrl = String(process.env.TELEGRAM_RELAY_URL || '').trim().replace(/\/+$/, '')
  const relaySecret = String(process.env.TELEGRAM_RELAY_SECRET || '').trim()
  if (!relayUrl || !relaySecret) throw new Error('Telegram relay для кампании не настроен')
  const response = await postRelayWithRetry({
    relayUrl,
    relaySecret,
    relayPayload: { campaignKey: campaign?.campaignKey || 'points-4000-2026-10-30', chatId: String(chatId), ...(campaign || {}) },
    orderId: null,
    endpoint: '/telegram/campaign'
  })
  return response.data
}

export async function notifyCourierOrderToTelegram(order) {
  const relayUrl = (process.env.TELEGRAM_RELAY_URL || '').trim().replace(/\/+$/, '')
  const relaySecret = (process.env.TELEGRAM_RELAY_SECRET || '').trim()
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = (process.env.TELEGRAM_ORDERS_CHAT_ID || '').trim()
  const threadId = (process.env.TELEGRAM_ORDERS_THREAD_ID || '').trim()

  console.log('[TELEGRAM] notifyCourierOrderToTelegram start', JSON.stringify({
    orderId: order?.id || null,
    hasRelayUrl: Boolean(relayUrl),
    hasRelaySecret: Boolean(relaySecret),
    hasToken: Boolean(token),
    chatId: chatId || null,
    hasThreadId: Boolean(threadId)
  }))

  if (relayUrl) {
    if (!relaySecret) {
      throw new Error('[TELEGRAM] TELEGRAM_RELAY_SECRET is required when TELEGRAM_RELAY_URL is set')
    }

    const relayPayload = {
      orderId: order?.id || null,
      text: buildOrderMessage(order),
      parseMode: 'HTML',
      disableWebPagePreview: true
    }

    if (threadId) {
      relayPayload.threadId = Number(threadId) || threadId
    }

    console.log('[TELEGRAM] relay request', JSON.stringify({
      orderId: order?.id || null,
      relayUrl,
      hasThreadId: Boolean(relayPayload.threadId),
      textLength: relayPayload.text?.length || 0
    }))

    const response = await postRelayWithRetry({
      relayUrl,
      relaySecret,
      relayPayload,
      orderId: order?.id || null
    })

    return {
      ok: true,
      relay: true,
      messageId: response?.data?.messageId || null
    }
  }

  if (!token || !chatId) {
    console.warn('[TELEGRAM] Skip courier notification: TELEGRAM_BOT_TOKEN or TELEGRAM_ORDERS_CHAT_ID is not set')
    return { ok: false, skipped: true }
  }

  const payload = {
    chat_id: chatId,
    text: buildOrderMessage(order),
    parse_mode: 'HTML',
    disable_web_page_preview: true
  }

  if (threadId) {
    payload.message_thread_id = Number(threadId) || threadId
  }

  console.log('[TELEGRAM] sendMessage request', JSON.stringify({
    orderId: order?.id || null,
    chatId,
    hasThreadId: Boolean(payload.message_thread_id),
    textLength: payload.text?.length || 0
  }))

  let response
  try {
    response = await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, payload, {
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
      httpsAgent: new https.Agent({
        family: 4,
        keepAlive: true
      }),
      validateStatus: () => true
    })
  } catch (error) {
    console.error('[TELEGRAM] sendMessage network error', JSON.stringify({
      orderId: order?.id || null,
      message: error?.message || null,
      causeMessage: error?.cause?.message || null,
      code: error?.cause?.code || error?.code || null,
      errno: error?.cause?.errno || null,
      syscall: error?.cause?.syscall || null,
      address: error?.cause?.address || null,
      port: error?.cause?.port || null
    }))
    throw error
  }

  const data = response?.data && typeof response.data === 'object' ? response.data : {}
  console.log('[TELEGRAM] sendMessage response', JSON.stringify({
    orderId: order?.id || null,
    httpStatus: response?.status || null,
    ok: data?.ok,
    description: data?.description || null,
    errorCode: data?.error_code || null
  }))

  if (Number(response?.status || 0) >= 400 || data?.ok === false) {
    throw new Error(`[TELEGRAM] sendMessage failed: ${JSON.stringify(data)}`)
  }

  console.log('[TELEGRAM] order notification sent', JSON.stringify({
    orderId: order?.id || null,
    messageId: data?.result?.message_id || null
  }))
  return { ok: true, messageId: data?.result?.message_id || null }
}

export const notifyOrderToTelegram = notifyCourierOrderToTelegram
