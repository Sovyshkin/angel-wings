import { isActivePartner, isOwnPartnerPromoCode } from '../utils/promoEligibility.js'
import { hasUserUsedSinglePromo } from '../utils/promoUsage.js'
import { personalPromoError } from '../utils/personalPromo.js'

export const PROMO_UNAVAILABLE = 'Промокод недоступен'

function normalizePromoCodeValue(code) {
  return String(code || '').trim().toUpperCase()
}

async function findPromoCodeByCode(db, code) {
  const rawCode = String(code || '').trim()
  const normalizedCode = normalizePromoCodeValue(rawCode)

  if (!normalizedCode) return null

  const candidateCodes = [...new Set([
    rawCode,
    normalizedCode,
    rawCode.toLowerCase()
  ].filter(Boolean))]

  const directMatch = await db.promoCode.findFirst({
    where: {
      OR: candidateCodes.map(candidate => ({ code: candidate }))
    }
  })

  if (directMatch) return directMatch

  // Legacy safety: older promo codes could be saved with mixed case or stray spaces.
  const allPromoCodes = await db.promoCode.findMany()
  return allPromoCodes.find(promoCode => normalizePromoCodeValue(promoCode.code) === normalizedCode) || null
}

export function logPromoCheck(reason, details = {}) {
  console.log('[PROMO] validate', JSON.stringify({ reason, ...details }))
}

export async function checkOrderPromoCode(db, code, userId, log = logPromoCheck) {
  const normalizedCode = normalizePromoCodeValue(code)
  const promoCode = await findPromoCodeByCode(db, code)

  if (!promoCode || !promoCode.isActive) {
    log(!promoCode ? 'not_found' : 'inactive', {
      requestedCode: normalizedCode,
      userId: userId || null,
      promoCodeId: promoCode?.id || null
    })
    return { error: 'Промокод не найден или неактивен' }
  }

  const recipientError = personalPromoError(promoCode, userId)
  if (recipientError) return { error: recipientError }

  if (await isOwnPartnerPromoCode(db, promoCode, userId)) {
    log('own_partner_promo_rejected', { promoCodeId: promoCode.id, userId })
    return { error: PROMO_UNAVAILABLE }
  }

  if (promoCode.partnerId && !await isActivePartner(db, promoCode.partnerId)) {
    log('inactive_partner', { promoCodeId: promoCode.id, partnerId: promoCode.partnerId })
    return { error: PROMO_UNAVAILABLE }
  }

  if (promoCode.startDate && new Date() < promoCode.startDate) {
    log('not_started', { requestedCode: normalizedCode, promoCodeId: promoCode.id, startDate: promoCode.startDate })
    return { error: 'Промокод ещё не активен' }
  }

  if (promoCode.endDate && new Date() > promoCode.endDate) {
    log('expired', { requestedCode: normalizedCode, promoCodeId: promoCode.id, endDate: promoCode.endDate })
    return { error: 'Срок действия промокода истёк' }
  }

  if (promoCode.usageType === 'single' && await hasUserUsedSinglePromo(db, promoCode.id, userId)) {
    log('single_user_limit_reached', { requestedCode: normalizedCode, promoCodeId: promoCode.id, userId })
    return { error: 'Вы уже использовали этот промокод' }
  }

  // maxActivations = 0 means unlimited activations for multi-use coupons
  if (
    promoCode.usageType === 'multi' &&
    Number(promoCode.maxActivations) > 0 &&
    promoCode.activationCount >= promoCode.maxActivations
  ) {
    log('multi_limit_reached', {
      requestedCode: normalizedCode,
      promoCodeId: promoCode.id,
      activationCount: promoCode.activationCount,
      maxActivations: promoCode.maxActivations
    })
    return { error: 'Промокод достиг лимита использований' }
  }

  if (promoCode.isFirstPurchase) {
    const hasExistingOrders = await db.order.count({ where: { userId } }) > 0
    if (hasExistingOrders) {
      log('first_purchase_only_rejected', { requestedCode: normalizedCode, promoCodeId: promoCode.id, userId: userId || null })
      return { error: 'Этот промокод только для первого заказа' }
    }
  }

  log('accepted', {
    requestedCode: normalizedCode,
    storedCode: promoCode.code,
    promoCodeId: promoCode.id,
    userId: userId || null
  })

  if (promoCode.minOrderAmount) {
    return { minOrderAmount: promoCode.minOrderAmount, code: promoCode }
  }

  return { promoCode }
}
