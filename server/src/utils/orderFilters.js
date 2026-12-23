import { getOrderDisplayTotal } from './orderDisplayTotal.js'
import { normalizeSearchText, matchesAnySearchText, needsUnicodeSearch } from './searchText.js'
import { normalizeRussianPhone, phoneDigits } from '../../../shared/phone.mjs'

const fail = message => { throw Object.assign(new Error(message), { status: 400 }) }
const value = (query, key) => String(query[key] ?? '').trim()
const and = (where, conditions) => conditions.length ? { AND: [where, ...conditions] } : where

export async function applyOrderFilters(db, query, base = {}) {
  const conditions = []
  const enums = {
    statuses: ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED', 'CANCELLED'],
    paymentStatuses: ['PENDING', 'PAID', 'FAILED', 'CASH_ON_DELIVERY'],
    paymentTypes: ['sbp', 'card', 'tinkoff', 'dolyame', 'digitalruble', 'cash', 'bank_transfer', 'external_card', 'external_sbp', 'cash_on_delivery', 'prepaid', 'discount', 'no_payment', 'other', 'unknown'],
    origin: ['CHECKOUT', 'ADMIN_MANUAL'],
    deliveryType: ['cdek', 'courier', 'self_pickup', 'other']
  }
  const selected = {}
  for (const [key, allowed] of Object.entries(enums)) {
    const values = value(query, key).split(',').filter(Boolean)
    if (values.some(v => !allowed.includes(v))) fail(`Некорректный фильтр: ${key}`)
    selected[key] = values
  }
  for (const [key, column] of [['statuses', 'status'], ['paymentStatuses', 'paymentStatus'], ['paymentTypes', 'paymentType'], ['origin', 'origin']]) {
    if (key === 'paymentTypes' && selected[key].includes('unknown')) {
      conditions.push({ OR: [{ paymentType: { in: selected[key].filter(type => type !== 'unknown') } }, { paymentType: null }, { paymentType: '' }, { paymentType: { notIn: enums.paymentTypes.filter(type => type !== 'unknown') } }] })
    } else if (selected[key].length) conditions.push({ [column]: { in: selected[key] } })
  }
  for (const key of ['hasPromo', 'hasDiscount', 'hasClientPoints', 'hasPartnerPoints', 'hasWaybill', 'hasManualItems', 'hasEdits', 'registered', 'hasPartner', 'hasCommission']) {
    const filter = value(query, key)
    if (!filter) continue
    if (!['yes', 'no'].includes(filter)) fail(`Некорректный фильтр: ${key}`)
    const yes = filter === 'yes'
    const positive = {
      hasPromo: { promoCodeId: { not: null } }, hasDiscount: { discountAmount: { gt: 0 } },
      hasClientPoints: { userPointsUsed: { gt: 0 } }, hasPartnerPoints: { partnerBonusAmount: { gt: 0 } },
      hasWaybill: { cdekOrderUuid: { not: null } }, hasEdits: { editVersion: { gt: 0 } },
      registered: { userId: { not: null } }, hasCommission: { commission: { is: { amount: { gt: 0 } } } },
      hasManualItems: { items: { some: { OR: [{ adminAddedById: { not: null } }, { adminAddedAt: { not: null } }, { adminUnbilled: true }] } } }
    }
    let match = positive[key]
    let negative
    if (key === 'hasPartner') {
      const promos = await db.promoCode.findMany({ where: { partnerId: { not: null } }, select: { id: true } })
      const ids = promos.map(p => p.id)
      match = { OR: [{ partnerId: { not: null } }, { commission: { isNot: null } }, { promoCodeId: { in: ids } }] }
      negative = { partnerId: null, commission: { is: null }, OR: [{ promoCodeId: null }, { promoCodeId: { notIn: ids } }] }
    }
    const nullableAmount = { hasDiscount: 'discountAmount', hasPartnerPoints: 'partnerBonusAmount' }[key]
    conditions.push(yes ? match : negative || (nullableAmount ? { OR: [{ [nullableAmount]: null }, { [nullableAmount]: { lte: 0 } }] } : { NOT: match }))
  }
  const numbers = {}
  for (const key of ['amountMin', 'amountMax', 'quantityMin', 'quantityMax', 'productId', 'categoryId', 'partnerId', 'unpaidHours']) {
    if (!value(query, key)) continue
    const number = Number(query[key])
    if (!Number.isFinite(number) || number < 0 || (!key.startsWith('amount') && !Number.isSafeInteger(number))) fail(`Некорректное число: ${key}`)
    numbers[key] = number
  }
  for (const prefix of ['amount', 'quantity']) if (numbers[`${prefix}Min`] !== undefined && numbers[`${prefix}Max`] !== undefined && numbers[`${prefix}Min`] > numbers[`${prefix}Max`]) fail('Минимум не может быть больше максимума')
  if (numbers.productId || numbers.categoryId || value(query, 'dosage')) {
    conditions.push({ items: { some: {
      ...(numbers.productId ? { productId: numbers.productId } : {}),
      ...(numbers.categoryId ? { product: { categories: { some: { id: numbers.categoryId } } } } : {}),
      ...(value(query, 'dosage') ? { dosage: { contains: value(query, 'dosage') } } : {})
    } } })
  }
  if (numbers.partnerId) {
    const promos = await db.promoCode.findMany({ where: { partnerId: numbers.partnerId }, select: { id: true } })
    conditions.push({ OR: [{ partnerId: numbers.partnerId }, { commission: { is: { partnerId: numbers.partnerId } } }, { promoCodeId: { in: promos.map(p => p.id) } }] })
  }
  if (numbers.unpaidHours) conditions.push({ paymentStatus: { in: ['PENDING', 'FAILED'] }, createdAt: { lte: new Date(Date.now() - numbers.unpaidHours * 3600000) } })
  if (value(query, 'utmSource')) conditions.push({ utmSource: { contains: value(query, 'utmSource') } })
  let where = and(base, conditions)
  const city = normalizeSearchText(value(query, 'city'))
  if (city || selected.deliveryType.length || ['amountMin', 'amountMax', 'quantityMin', 'quantityMax'].some(key => numbers[key] !== undefined)) {
    const candidates = await db.order.findMany({ where, select: {
      id: true, total: true, discountAmount: true, deliveryPrice: true, deliveryTariffName: true,
      deliveryTariffCode: true, deliveryPickupPoint: true, cdekOrderUuid: true, deliveryCity: true,
      items: { select: { price: true, quantity: true } }
    } })
    const ids = candidates.filter(order => {
      const name = String(order.deliveryTariffName || '').toLowerCase()
      const delivery = name.includes('самовывоз') ? 'self_pickup'
        : name.includes('курьер по москве') || name.includes('внутренняя доставка') ? 'courier'
          : order.deliveryTariffCode || order.deliveryPickupPoint || order.cdekOrderUuid || name.includes('сдэк') || name.includes('cdek') ? 'cdek' : 'other'
      if (selected.deliveryType.length && !selected.deliveryType.includes(delivery)) return false
      if (city && !normalizeSearchText(order.deliveryCity || '').includes(city)) return false
      const amount = Math.round(getOrderDisplayTotal(order) * 100)
      const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0)
      return (numbers.amountMin === undefined || amount >= Math.round(numbers.amountMin * 100)) &&
        (numbers.amountMax === undefined || amount <= Math.round(numbers.amountMax * 100)) &&
        (numbers.quantityMin === undefined || quantity >= numbers.quantityMin) &&
        (numbers.quantityMax === undefined || quantity <= numbers.quantityMax)
    }).map(order => order.id)
    where = and(where, [{ id: { in: ids } }])
  }
  return where
}

export async function applyOrderSearch(db, where, input) {
  const search = String(input || '').trim()
  if (!search) return where
  const id = /^#?\d+$/.test(search) ? Number(search.replace(/^#/, '')) : 0
  const numericId = id > 0 && id <= 2147483647 ? id : null
  if (/^#\d+$/.test(search)) return and(where, [{ id: numericId ?? 0 }])
  const digits = phoneDigits(search)
  const isPhoneQuery = digits.length >= 4 && /^[+\d\s().\-–—]+$/.test(search)
  const normalizedPhone = isPhoneQuery ? normalizeRussianPhone(search) : null
  const matchesPhone = phone => {
    if (!isPhoneQuery) return false
    if (normalizedPhone) return normalizeRussianPhone(phone) === normalizedPhone
    return phoneDigits(phone).includes(digits) || phoneDigits(normalizeRussianPhone(phone)).includes(digits)
  }
  const fields = ['customerName', 'customerEmail', 'customerPhone', 'shippingAddress', 'deliveryTariffName', 'deliveryCity', 'deliveryPickupPoint', 'deliveryPickupName', 'paymentStatus', 'status', 'paymentId', 'cdekOrderUuid']
  const promos = await db.promoCode.findMany({ select: { id: true, code: true } })
  const promoIds = promos.filter(p => matchesAnySearchText(normalizeSearchText(search), [p.code])).map(p => p.id)
  if (needsUnicodeSearch(search)) {
    const candidates = await db.order.findMany({ where, select: { id: true, promoCodeId: true, ...Object.fromEntries(fields.map(f => [f, true])) } })
    const ids = candidates.filter(order => order.id === numericId || matchesPhone(order.customerPhone) || (digits && String(order.customerPhone || '').includes(digits)) || promoIds.includes(order.promoCodeId) || matchesAnySearchText(normalizeSearchText(search), fields.map(f => order[f]))).map(o => o.id)
    return and(where, [{ id: { in: ids } }])
  }
  const phoneMatches = isPhoneQuery
    ? (await db.order.findMany({ where, select: { id: true, customerPhone: true } }))
      .filter(order => matchesPhone(order.customerPhone)).map(order => order.id)
    : []
  return and(where, [{ OR: [
    ...(numericId !== null ? [{ id: numericId }] : []),
    ...fields.map(field => ({ [field]: { contains: ['status', 'paymentStatus'].includes(field) ? search.toUpperCase() : search } })),
    ...(digits ? [{ customerPhone: { contains: digits } }] : []),
    ...(phoneMatches.length ? [{ id: { in: phoneMatches } }] : []),
    ...(promoIds.length ? [{ promoCodeId: { in: promoIds } }] : [])
  ] }])
}
