import cdek from '../services/cdek.js'
import { INTERNAL_COURIER_CITY, INTERNAL_COURIER_PRICE, INTERNAL_COURIER_MIN_ORDER_AMOUNT, SELF_PICKUP_ADDRESS, SELF_PICKUP_AVAILABLE, SELF_PICKUP_PRICE } from '../../../shared/checkoutDelivery.mjs'
import { quoteCdekDelivery, roundMoney } from '../services/deliveryQuote.js'
import { checkoutOffers } from '../services/orderPromotions.js'
import { checkOrderPromoCode } from '../services/orderPromoCode.js'
import { calculatePromoDiscount } from '../utils/checkoutDiscounts.js'
import { calculateOffers } from '../utils/checkoutRules.js'
import { normalizeCitySearch, searchCdekCities } from '../utils/citySearch.js'
import { customerPartnerBinding } from '../utils/customerPartnerBinding.js'
import { isActivePartner } from '../utils/promoEligibility.js'
import { getEffectiveDosagePrice } from '../utils/publicProduct.js'
import { assertOrderStockAvailable } from '../utils/orderStock.js'
import { USER_POINT_TYPES } from '../utils/userPoints.js'
import { activeOrderCashback } from '../utils/orderCashback.js'
import { redactContactDetails } from './knowledge.js'

const catalogCity = /(?:доставк\p{L}*|(?:с|до) пвз|(?:посылк\p{L}*|отправ\p{L}*))\s+(?:в|до)\s+([\p{L}][\p{L} -]{1,48})(?=[?!.;,]|$)/iu
const deliveryQuestion = /достав|самовывоз|пвз|курьер|отправк|пункт[а-я]* выдач/iu
const quoteQuestion = /промокод|сколько\s+(?:будет|выйдет)|итог|выгод|совмест|суммир|корзин/iu
const supportQuestion = /оплат|поддержк/iu
const orderChangeQuestion = /отмен|возврат|вернуть|изменить/iu
const statuses = {
  PENDING: 'принят', PROCESSING: 'собирается', SHIPPED: 'отправлен',
  DELIVERED: 'получен', RETURNED: 'возвращён', CANCELLED: 'отменён'
}
const payments = {
  PENDING: 'ожидает оплаты', PAID: 'оплачен', FAILED: 'оплата не прошла',
  REFUNDED: 'оплата возвращена', CANCELLED: 'оплата отменена'
}
const pointTypes = [USER_POINT_TYPES.ORDER_CASHBACK, USER_POINT_TYPES.ORDER_CASHBACK_REVERSAL]
const amount = value => Number(value).toLocaleString('ru-RU')
const source = (title, kind, text) => ({ title, kind, text: JSON.stringify(text) })

export function isAccountQuestion(question) {
  return /(?:заказ\s*(?:№|#|номер)?\s*\d|(?:мой|моего|моему|мо[иех]|последн[а-я]+)\s+заказ|где\s+заказ|статус\s+заказ|отследить\s+заказ|(?:баланс|сколько)\s+(?:у меня\s+)?балл|мои\s+баллы|(?:мне|мои)\s+.{0,30}начисл|начисл[а-я]+\s+ли.{0,18}балл|начисл.{0,24}балл.{0,24}за\s+заказ|балл.{0,24}за\s+(?:мой|последн[а-я]+)\s+заказ|балл.{0,12}за\s+него)/iu.test(question)
}

export async function accountAnswer(db, userId, question, previousQuestion = '') {
  if (!isAccountQuestion(question)) return null
  const reference = value => /(?:заказ\s*(?:№|#|номер)?\s*|№\s*|#)(\d{1,10})\b/iu.exec(value)?.[1]
  const orderId = Number(reference(question) || (/(?:него|нему|этот заказ|этому заказу)/iu.test(question) ? reference(previousQuestion) : undefined))
  const wantsOrder = /заказ|№|#|за него/iu.test(question)
  const wantsPoints = /балл|бонус|к[эе]шб/iu.test(question)
  const user = wantsPoints ? await db.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }) : null
  let answer = user ? `Баланс баллов: ${amount(user.pointsBalance)}. ` : ''
  if (wantsOrder) {
    const order = await db.order.findFirst({
      where: { userId, ...(Number.isSafeInteger(orderId) && orderId > 0 ? { id: orderId } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, status: true, paymentStatus: true, createdAt: true }
    })
    if (!order) return answer + 'Такой заказ в вашем аккаунте не найден. Проверьте номер в разделе «Заказы».'
    answer += `По данным личного кабинета заказ №${order.id} ${statuses[order.status] || 'отображается в разделе «Заказы»'}. `
    if (payments[order.paymentStatus]) answer += `Оплата: ${payments[order.paymentStatus]}. `
    if (wantsPoints) {
      const { _sum } = await db.userPointTransaction.aggregate({
        where: { userId, orderId: order.id, type: { in: pointTypes } }, _sum: { amount: true }
      })
      if (_sum.amount > 0) answer += `За покупку начислено баллов: ${amount(_sum.amount)}. `
      else if (!['CANCELLED', 'RETURNED'].includes(order.status) && order.paymentStatus === 'PENDING' && activeOrderCashback(order.createdAt)) {
        answer += 'Для заказов этой акции начисление появится после подтверждения оплаты. '
      } else answer += 'Начисление за этот заказ сейчас не отображается в истории баллов. '
    }
  }
  if (orderChangeQuestion.test(question)) {
    answer += 'Для отмены, изменения или возврата свяжитесь с поддержкой и укажите номер заказа. Запрос из чата не изменяет заказ. '
  }
  return answer.trim()
}

export function promoFromQuestion(question) {
  return /промокод(?:ом|а)?\s*(?::\s*|[«"]\s*)([\p{L}\d_-]{2,40})/iu.exec(question)?.[1] ||
    /промокод(?:ом|а)?\s+([A-Z\d_-]{3,40})\b/u.exec(question)?.[1] || ''
}

export function publicQuestion(question, enteredCode) {
  const promo = promoFromQuestion(question)
  let text = question
  for (const code of [promo, enteredCode]) {
    if (typeof code === 'string' && code.trim().length >= 2 && code.length <= 64) {
      const literal = code.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      text = text.replace(new RegExp(literal, 'giu'), '[промокод скрыт]')
    }
  }
  return redactContactDetails(text)
}

async function cartItems(db, basket) {
  const ids = [...new Set(basket.map(item => item.productId))]
  const products = await db.product.findMany({
    where: { id: { in: ids }, active: true },
    select: { id: true, title: true, price: true, comparePrice: true, weight: true, stock: true, specs: true }
  })
  const byId = new Map(products.map(product => [product.id, product]))
  const totals = new Map()
  const variants = new Map()
  const items = []
  for (const { productId, quantity, dosage } of basket) {
    const product = byId.get(productId)
    if (!product) return null
    const productTotal = (totals.get(productId) || 0) + quantity
    const key = JSON.stringify([productId, dosage])
    const variantTotal = (variants.get(key) || 0) + quantity
    try { assertOrderStockAvailable(product, dosage, variantTotal) } catch { return null }
    if (productTotal > product.stock) return null
    const price = getEffectiveDosagePrice(product, dosage) ?? product.price
    if (!Number.isFinite(price) || price < 0) return null
    totals.set(productId, productTotal)
    variants.set(key, variantTotal)
    items.push({ productId, dosage, quantity, price, weight: product.weight, title: redactContactDetails(product.title) })
  }
  return items
}

export function normalizeBasket(value) {
  if (!Array.isArray(value) || value.length > 30) return []
  if (value.some(item => !Number.isSafeInteger(item?.productId) || item.productId < 1 ||
      !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100 ||
      typeof item.dosage !== 'string' || item.dosage.length > 100)) return []
  return value.map(({ productId, quantity, dosage }) => ({ productId, quantity, dosage: dosage.trim() }))
}

async function deliverySource(city, weight, declaredValue, carrier, question, subtotal) {
  if (/самовывоз/iu.test(question)) return SELF_PICKUP_AVAILABLE
    ? { method: 'Самовывоз', address: SELF_PICKUP_ADDRESS, priceRub: SELF_PICKUP_PRICE, status: 'Выберите самовывоз в корзине.' }
    : { status: 'Самовывоз временно недоступен.' }
  if (/курьер/iu.test(question)) return {
    method: `Курьер по городу ${INTERNAL_COURIER_CITY}`, priceRub: INTERNAL_COURIER_PRICE,
    minimumSubtotalRub: INTERNAL_COURIER_MIN_ORDER_AMOUNT,
    meetsMinimum: subtotal == null ? undefined : subtotal >= INTERNAL_COURIER_MIN_ORDER_AMOUNT,
    status: 'Зона доставки и возможность заказа подтверждаются по адресу в корзине.'
  }
  if (!city) return { status: 'Уточните город для расчёта ПВЗ СДЭК.' }
  if (!(weight > 0)) return { status: 'Добавьте товары в корзину, чтобы рассчитать доставку по весу.' }
  try {
    const cities = await searchCdekCities(city, carrier.findCity, { limit: 6 })
    const exact = cities.filter(entry => normalizeCitySearch(entry.city || entry.name) === normalizeCitySearch(city))
    const results = exact.length ? exact : cities
    if (results.length !== 1) return {
      status: results.length ? 'Уточните регион или город для расчёта.' : 'Город не найден в справочнике СДЭК.',
      cities: results.map(entry => [entry.city || entry.name, entry.region, entry.country].filter(Boolean).join(', '))
    }
    const destination = results[0]
    const quote = await quoteCdekDelivery({
      tariff_code: 136, from_code: 44, to_code: destination.code, to_location: destination,
      weight, declared_value: declaredValue
    }, carrier)
    if (!(quote.total_sum > 0)) return { status: 'СДЭК не вернул стоимость. Проверьте доставку в корзине.' }
    return {
      city: destination.city || destination.name, method: 'Пункт выдачи СДЭК',
      estimatedDeliveryRub: quote.total_sum, insuranceRub: quote.insurance_sum,
      minDays: Number.isFinite(quote.period_min) ? quote.period_min : undefined,
      maxDays: Number.isFinite(quote.period_max) ? quote.period_max : undefined,
      status: 'Предварительный расчёт. Конкретный пункт выдачи и итог подтверждаются при оформлении.'
    }
  } catch {
    return { status: 'Сейчас СДЭК не вернул расчёт. Проверьте условия в корзине чуть позже.' }
  }
}

export async function shoppingSources(db, user, question, options = {}, carrier = cdek) {
  const delivery = deliveryQuestion.test(question)
  const wantsQuote = delivery || quoteQuestion.test(question)
  const cityInput = options.city || catalogCity.exec(question)?.[1] || ''
  const city = typeof cityInput === 'string' && /^[\p{L}][\p{L} -]{1,48}$/u.test(cityInput.trim()) ? cityInput.trim() : ''
  const promo = options.promoCode || promoFromQuestion(question)
  const basket = normalizeBasket(options.basket)
  const sources = []
  if (delivery || supportQuestion.test(question)) {
    sources.push(source('Доставка, оплата и поддержка', 'support', {
      delivery: 'Стоимость и сроки зависят от города, способа получения и параметров заказа. Доступные способы, включая наличие самовывоза, проверяются в корзине.',
      payment: 'Способы оплаты доступны при оформлении. Личный кабинет показывает статус оплаты. При ошибке обратитесь в поддержку, чтобы проверить платёж.'
    }))
  }
  if (orderChangeQuestion.test(question)) {
    sources.push(source('Связаться с поддержкой', 'contact', {
      changesAndReturns: 'Для отмены, изменения или возврата откройте заказ в личном кабинете и обратитесь в поддержку. Укажите номер заказа при обращении. Условия конкретного возврата уточняются поддержкой.'
    }))
  }
  if (!wantsQuote) return sources
  if (!basket.length) {
    sources.push(source('Проверка корзины', 'quote', {
      status: 'Для проверки совместимости и итоговой суммы нужны товары, варианты и количество в корзине.',
      ...(delivery ? { delivery: await deliverySource(city, 0, 0, carrier, question) } : {})
    }))
    return sources
  }

  const items = await cartItems(db, basket)
  if (!items) {
    sources.push(source('Проверка корзины', 'quote', { status: 'Проверьте доступность и выбранные варианты в корзине.' }))
    return sources
  }
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.price * item.quantity, 0))
  let appliedPromo
  let promoStatus
  if (typeof promo === 'string' && promo.trim() && promo.length <= 64) {
    const checked = await checkOrderPromoCode(db, promo, user.id, () => {})
    const candidate = checked.code || checked.promoCode
    if (candidate && subtotal >= (candidate.minOrderAmount || 0)) {
      const boundPartner = candidate.partnerId ? (await customerPartnerBinding(db, user)).partnerId : null
      if (!boundPartner || await isActivePartner(db, boundPartner)) appliedPromo = candidate
    }
    promoStatus = appliedPromo ? 'Промокод подходит для предварительного расчёта.' : 'Промокод сейчас недоступен для этой корзины.'
  }
  const promoDiscount = calculatePromoDiscount(subtotal, appliedPromo)
  const { rules } = await checkoutOffers(db)
  const offers = calculateOffers(rules, items, subtotal - promoDiscount, Boolean(appliedPromo))
  const goodsTotal = roundMoney(subtotal - promoDiscount - offers.discount)
  const weight = items.reduce((sum, item) => sum + item.weight * item.quantity, 0) + offers.gifts.reduce((sum, gift) => sum + gift.weight, 0)
  const cashback = activeOrderCashback()
  sources.push(source('Предварительный расчёт корзины', 'quote', {
    items: items.map(({ title, quantity, price }) => ({ title, quantity, unitPriceRub: price })),
    subtotalRub: subtotal, promoStatus, promoDiscountRub: promoDiscount, checkoutDiscountRub: offers.discount,
    gifts: offers.gifts.map(gift => redactContactDetails(gift.title)),
    checkoutDiscounts: offers.discounts.map(discount => ({ name: redactContactDetails(discount.name), amountRub: discount.amount })),
    goodsTotalRub: goodsTotal, estimatedCashbackPoints: cashback ? Math.floor(Math.round(goodsTotal * 100) * cashback.percent / 10000) : undefined,
    delivery: delivery ? await deliverySource(city, weight, goodsTotal, carrier, question, subtotal) : undefined,
    note: 'Расчёт без списания баллов или партнёрского баланса. Промокод не используется до оформления заказа.'
  }))
  return sources
}
