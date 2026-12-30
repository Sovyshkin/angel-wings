import { Router } from 'express'
import { claimOffers, adminOffers, saveRule } from '../services/orderPromotions.js'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { readFile, unlink } from 'node:fs/promises'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import { authenticate, requireAdmin } from '../middleware/auth.js'
import { upload } from '../utils/fileUpload.js'
import tochkaService from '../services/tochka.js'
import { v4 as uuidv4 } from 'uuid'
import { findUserByEmail, normalizeEmail } from '../utils/userEmail.js'
import { syncPartnerCommissionForOrder } from '../utils/partnerCommission.js'
import { calculatePartnerBalance } from '../utils/partnerBalance.js'
import { sendCloudKassirIncomeReceiptOnPaidTransition } from '../utils/cloudKassirReceipt.js'
import { deleteProductForAdmin } from '../utils/productDeletion.js'
import { refundUserPointsForOrder, reverseUserPointsRefundForOrder, spendUserPoints, USER_POINT_TYPES } from '../utils/userPoints.js'
import { syncOrderCashback } from '../utils/orderCashback.js'
import emailService from '../services/email.js'
import { renderEmailCampaign, validateEmailCampaign } from '../utils/emailCampaignTemplate.js'
import { resolveMarketingAudience } from '../services/marketingCampaign.js'
import { createReadyCdekWaybill, queueCdekWaybillAfterPayment } from '../services/cdekWaybill.js'
import cdek from '../services/cdek.js'
import { ensureCdekOrderRegistered } from '../services/cdekOrderRegistration.js'
import { grantConsultationRewardsForPaidOrder } from '../utils/consultationReward.js'
import { buildOrderWaybill, createOrderWaybillDocx, createOrderWaybillPdf } from '../utils/orderWaybill.js'
import { applyStockAdjustments, parseStockAdjustmentRequest } from '../utils/stockAdjustments.js'
import { applyOrderStockChanges } from '../utils/orderStock.js'
import { deductPaidOrderStock, releaseOrderStock, updatePaymentStatusWithStock } from '../utils/paidOrderStock.js'
import { DEFAULT_ACQUIRING_SETTINGS, getAcquiringSettings, parseAcquiringPlan } from '../utils/acquiringSettings.js'
import { calculateEditedOrderDiscount, calculateOrderEditAmounts, getRecognizedOrderRevenue } from '../utils/orderEditAmounts.js'
import { resolveManualOrderPromo, claimManualOrderPromo } from '../utils/manualOrderPromo.js'
import { isActivePartner, isRetiredPartner } from '../utils/promoEligibility.js'
import { isCustomAdminRole } from '../utils/adminPermissions.js'
import { applyOrderFilters, applyOrderSearch } from '../utils/orderFilters.js'
import { normalizeRussianPhone } from '../../../shared/phone.mjs'
import { normalizeSearchText, matchesAnySearchText, needsUnicodeSearch } from '../utils/searchText.js'

const router = Router()
const prisma = new PrismaClient()
const ALLOWED_USER_ROLES = ['USER', 'ADMIN', 'OBSERVER', 'PARTNER']
const ADMIN_PASSWORD_LENGTH = 18

router.get('/order-promotions', authenticate, requireAdmin, async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store').json(await adminOffers(prisma)) }
  catch (error) { next(error) }
})
async function writePromotion(req, res, next) {
  try { res.json(await prisma.$transaction(tx => saveRule(tx, req.body, req.params.id))) }
  catch (error) { next(error) }
}
router.post('/order-promotions', authenticate, requireAdmin, writePromotion)
router.put('/order-promotions/:id', authenticate, requireAdmin, writePromotion)
const MANUAL_PAYMENT_TYPES = ['cash', 'bank_transfer', 'external_card', 'external_sbp', 'cash_on_delivery', 'prepaid', 'discount', 'no_payment', 'other']

async function isAssignableRole(role) {
  return ALLOWED_USER_ROLES.includes(role) || (isCustomAdminRole(role) && Boolean(await prisma.adminRole.findUnique({ where: { code: role }, select: { id: true } })))
}

router.get('/acquiring-settings', authenticate, requireAdmin, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store')
    res.json(await getAcquiringSettings(prisma))
  } catch (error) {
    next(error)
  }
})

router.put('/acquiring-settings', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const now = new Date()
    let plan
    try {
      plan = parseAcquiringPlan(req.body, now)
    } catch (error) {
      return res.status(400).json({ error: error.message })
    }
    await prisma.$transaction(async tx => {
      await tx.acquiringSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...DEFAULT_ACQUIRING_SETTINGS },
        update: {}
      })
      const current = await getAcquiringSettings(tx)
      for (const [method, key] of [['sbp', 'sbpPercent'], ['card', 'cardPercent']]) {
        await tx.acquiringRatePeriod.deleteMany({ where: { method, effectiveFrom: { gt: now } } })
        if (plan.rates[key] !== current[key]) {
          await tx.acquiringRatePeriod.create({ data: { method, effectiveFrom: now, percent: plan.rates[key] } })
        }
        if (plan.schedules[method]) {
          await tx.acquiringRatePeriod.create({ data: { method, ...plan.schedules[method] } })
        }
      }
    })
    res.set('Cache-Control', 'no-store')
    res.json(await getAcquiringSettings(prisma))
  } catch (error) {
    next(error)
  }
})

function getAdminLoginUrl() {
  return String(process.env.ADMIN_LOGIN_URL || process.env.ADMIN_URL || 'https://admin.angel-wings.ru').trim()
}

function getClientUrl() {
  return String(process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://angel-wings.ru').trim()
}

function pickRandom(chars) {
  return chars[crypto.randomInt(0, chars.length)]
}

function shuffleSecure(chars) {
  const result = [...chars]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1)
    const current = result[i]
    result[i] = result[j]
    result[j] = current
  }
  return result.join('')
}

function generateSecureAdminPassword(length = ADMIN_PASSWORD_LENGTH) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%^&*()-_=+'
  const all = `${upper}${lower}${digits}${symbols}`
  const required = [
    pickRandom(upper),
    pickRandom(lower),
    pickRandom(digits),
    pickRandom(symbols)
  ]
  const rest = Array.from({ length: Math.max(0, length - required.length) }, () => pickRandom(all))
  return shuffleSecure([...required, ...rest])
}

async function generatePartnerReferralCode(tx = prisma) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase()
    const existing = await tx.partner.findUnique({ where: { referralCode: code } })
    if (!existing) return code
  }

  return `P${Date.now().toString(36).toUpperCase()}`
}

async function ensurePartnerForUser(tx, userId) {
  const existingPartner = await tx.partner.findUnique({ where: { userId } })

  if (existingPartner) {
    if (!existingPartner.isActive) {
      return tx.partner.update({
        where: { id: existingPartner.id },
        data: { isActive: true }
      })
    }
    return existingPartner
  }

  return tx.partner.create({
    data: {
      userId,
      percentage: 5,
      referralCode: await generatePartnerReferralCode(tx),
      isActive: true
    }
  })
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

async function sendPartnerWelcomeEmail({ to, name, partnerUrl }) {
  const rawName = String(name || 'партнёр')
  const safeName = escapeHtml(rawName)
  const safeEmail = escapeHtml(to)
  const safePartnerUrl = escapeHtml(partnerUrl)

  return emailService.sendMail({
    to,
    subject: 'Ваша заявка в партнёрскую программу Angel Wings одобрена',
    text: [
      `Здравствуйте, ${rawName}!`,
      '',
      'Ваша заявка в партнёрскую программу Angel Wings одобрена.',
      `Личный кабинет партнёра: ${partnerUrl}`,
      `Email для входа: ${to}`,
      'Для входа получите код подтверждения на этот email.',
      '',
      'Партнёрский кабинет уже доступен в вашем аккаунте.'
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;padding:28px;background:#f6f7fb;color:#151722">
        <div style="background:#fff;border-radius:24px;padding:30px;border:1px solid #e7e9f2">
          <div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#8da2ff;font-weight:700;margin-bottom:12px">Angel Wings</div>
          <h1 style="margin:0 0 14px;font-size:25px;line-height:1.2">Заявка одобрена</h1>
          <p style="margin:0 0 18px;font-size:16px;line-height:1.55">Здравствуйте, ${safeName}! Мы подключили для вас партнёрский кабинет.</p>
          <div style="background:#f3f5ff;border-radius:18px;padding:20px;margin:0 0 20px;border:1px solid #dfe5ff">
            <p style="margin:0 0 8px;color:#687087;font-size:14px">Email для входа</p>
            <div style="font-size:17px;font-weight:700;color:#22305f;margin-bottom:16px">${safeEmail}</div>
            <p style="margin:0;color:#687087;font-size:14px;line-height:1.5">Для входа получите код на этот email. Партнёрский кабинет уже доступен в аккаунте.</p>
          </div>
          <a href="${safePartnerUrl}" style="display:block;text-align:center;background:#9fb3ff;color:#10131f;text-decoration:none;font-weight:700;border-radius:16px;padding:16px 20px">Открыть кабинет партнёра</a>
        </div>
      </div>
    `
  })
}

async function sendPartnerApplicationRejectedEmail({ to, name, adminNote }) {
  const rawName = String(name || 'партнёр')
  const rawNote = String(adminNote || '').trim()
  const safeName = escapeHtml(rawName)
  const safeNote = escapeHtml(rawNote)

  return emailService.sendMail({
    to,
    subject: 'Статус заявки в партнёрскую программу Angel Wings',
    text: [
      `Здравствуйте, ${rawName}!`,
      '',
      'Спасибо за интерес к партнёрской программе Angel Wings.',
      'По итогам проверки сейчас мы не можем принять вашу заявку.',
      rawNote ? `Комментарий: ${rawNote}` : '',
      '',
      'Если появятся новые вводные по формату сотрудничества, вы можете подать заявку повторно позже.'
    ].filter(Boolean).join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;padding:28px;background:#f6f7fb;color:#151722">
        <div style="background:#fff;border-radius:24px;padding:30px;border:1px solid #e7e9f2">
          <div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#8da2ff;font-weight:700;margin-bottom:12px">Angel Wings</div>
          <h1 style="margin:0 0 14px;font-size:25px;line-height:1.2">Заявка рассмотрена</h1>
          <p style="margin:0 0 18px;font-size:16px;line-height:1.55">Здравствуйте, ${safeName}! Спасибо за интерес к партнёрской программе.</p>
          <div style="background:#fff6f6;border-radius:18px;padding:20px;margin:0 0 20px;border:1px solid #ffdada">
            <p style="margin:0;color:#6f3b3b;font-size:15px;line-height:1.55">По итогам проверки сейчас мы не можем принять вашу заявку.</p>
            ${safeNote ? `<p style="margin:16px 0 8px;color:#8a5454;font-size:14px">Комментарий</p><div style="font-size:15px;line-height:1.55;color:#151722">${safeNote}</div>` : ''}
          </div>
          <p style="margin:0;color:#73788a;font-size:14px;line-height:1.5">Если появятся новые вводные по формату сотрудничества, вы можете подать заявку повторно позже.</p>
        </div>
      </div>
    `
  })
}

function normalizePaymentStatus(status) {
  const raw = String(status || '').trim().toUpperCase()

  if (!raw) return 'PENDING'
  if (['PAID', 'APPROVED', 'SUCCESS', 'SUCCEEDED', 'COMPLETED', 'AUTHORIZED', 'CAPTURED', 'EXECUTED', 'SETTLED'].some(code => raw.includes(code))) {
    return 'PAID'
  }
  if (['CANCEL', 'FAILED', 'ERROR', 'EXPIRED', 'REFUND', 'REJECT', 'DECLIN'].some(code => raw.includes(code))) {
    return 'FAILED'
  }
  return 'PENDING'
}

function parseImagesField(images) {
  if (!images) return []
  if (Array.isArray(images)) return images
  try {
    const parsed = JSON.parse(images)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function attachPartnerBonusInfoToOrders(orders) {
  const ordersWithBonus = (orders || []).filter(order =>
    Math.max(0, Number(order?.partnerBonusAmount || 0)) > 0 && order?.user?.partner?.id
  )
  if (!ordersWithBonus.length) return orders

  const partnerIds = [...new Set(ordersWithBonus.map(order => order.user.partner.id))]
  const balances = new Map()

  await Promise.all(partnerIds.map(async (partnerId) => {
    balances.set(partnerId, await calculatePartnerBalance(prisma, partnerId))
  }))

  for (const order of ordersWithBonus) {
    const partner = order.user.partner
    order.partnerBonusInfo = {
      amount: Math.max(0, Number(order.partnerBonusAmount || 0)),
      partnerId: partner.id,
      partnerName: partner.user?.name || null,
      partnerEmail: partner.user?.email || null,
      balance: balances.get(partner.id) || null
    }
  }

  return orders
}

router.get('/stats', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const [usersCount, productsCount, ordersCount, recentOrders, lowStock] = await Promise.all([
      prisma.user.count({ where: { role: { not: 'DELETED' } } }),
      prisma.product.count(),
      prisma.order.count(),
      prisma.order.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          items: { include: { product: { select: { title: true } } } }
        }
      }),
      prisma.product.findMany({
        where: { stock: { lte: 10 } },
        select: { id: true, title: true, stock: true }
      })
    ])
    
    const totalRevenue = await prisma.order.aggregate({
      _sum: { total: true },
      where: { status: { not: 'CANCELLED' } }
    })
    
    res.json({
      stats: {
        usersCount,
        productsCount,
        ordersCount,
        totalRevenue: totalRevenue._sum.total || 0,
        recentOrders,
        lowStock
      }
    })
  } catch (error) {
    next(error)
  }
})

router.get('/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { limit = 50, offset = 0, q = '' } = req.query
    const search = String(q || '').trim()
    const where = { role: { not: 'DELETED' } }
    let unicodeMatches = null

    if (search && needsUnicodeSearch(search)) {
      const query = normalizeSearchText(search)
      const numericId = Number.parseInt(search, 10)
      const digitsSearch = search.replace(/\D/g, '')
      const candidates = await prisma.user.findMany({
        where,
        select: { id: true, email: true, name: true, phone: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
      })
      unicodeMatches = candidates.filter(user =>
        user.id === numericId ||
        matchesAnySearchText(query, [user.email, user.name, user.phone]) ||
        (digitsSearch && String(user.phone || '').includes(digitsSearch))
      ).map(user => user.id)
      where.id = { in: unicodeMatches.slice(Number(offset), Number(offset) + Number(limit)) }
    } else if (search) {
      const numericId = Number.parseInt(search, 10)
      const digitsSearch = search.replace(/\D/g, '')
      where.OR = [
        ...(Number.isFinite(numericId) ? [{ id: numericId }] : []),
        { email: { contains: search } },
        { name: { contains: search } },
        ...(digitsSearch ? [{ phone: { contains: digitsSearch } }] : []),
        { phone: { contains: search } }
      ]
    }
    
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          phone: true,
          pointsBalance: true,
          createdAt: true,
          _count: { select: { orders: true } }
        },
        take: unicodeMatches ? undefined : parseInt(limit),
        skip: unicodeMatches ? undefined : parseInt(offset),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
      }),
      unicodeMatches ? Promise.resolve(unicodeMatches.length) : prisma.user.count({ where })
    ])
    
    res.json({ users, total })
  } catch (error) {
    next(error)
  }
})

router.get('/partner-applications', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { status = 'PENDING', limit = 50, offset = 0 } = req.query
    const normalizedStatus = String(status || '').trim().toUpperCase()
    const where = ['PENDING', 'APPROVED', 'REJECTED'].includes(normalizedStatus)
      ? { status: normalizedStatus }
      : {}

    const [applications, total, pendingCount] = await Promise.all([
      prisma.partnerApplication.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, name: true, role: true } },
          partner: { select: { id: true, referralCode: true, percentage: true, isActive: true } },
          reviewedBy: { select: { id: true, name: true, email: true } }
        },
        take: Math.min(100, Math.max(1, parseInt(limit, 10) || 50)),
        skip: Math.max(0, parseInt(offset, 10) || 0),
        orderBy: { createdAt: 'desc' }
      }),
      prisma.partnerApplication.count({ where }),
      prisma.partnerApplication.count({ where: { status: 'PENDING' } })
    ])

    res.json({ applications, total, pendingCount })
  } catch (error) {
    next(error)
  }
})

router.post('/partner-applications/:id/approve', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const applicationId = parseInt(req.params.id, 10)
    const adminNote = String(req.body.adminNote || '').trim() || null
    const partnerUrl = `${getClientUrl().replace(/\/$/, '')}/partner`
    let createdUser = false
    let generatedPassword = null

    const result = await prisma.$transaction(async (tx) => {
      const application = await tx.partnerApplication.findUnique({
        where: { id: applicationId }
      })

      if (!application) {
        const error = new Error('Заявка не найдена')
        error.status = 404
        throw error
      }

      if (application.status !== 'PENDING') {
        const error = new Error('Эта заявка уже обработана')
        error.status = 400
        throw error
      }

      let user = await findUserByEmail(tx, application.email)

      if (user?.role === 'DELETED') {
        user = null
      }

      if (!user) {
        createdUser = true
        generatedPassword = generateSecureAdminPassword()
        const hashedPassword = await bcrypt.hash(generatedPassword, 10)

        user = await tx.user.create({
          data: {
            email: application.email,
            password: hashedPassword,
            name: application.name,
            role: 'PARTNER',
            phone: application.phone,
            emailVerified: true
          }
        })
      } else if (user.role !== 'PARTNER') {
        user = await tx.user.update({
          where: { id: user.id },
          data: {
            role: 'PARTNER',
            name: user.name || application.name,
            phone: user.phone || application.phone || null
          }
        })
      }

      const partner = await ensurePartnerForUser(tx, user.id)

      const updatedApplication = await tx.partnerApplication.update({
        where: { id: application.id },
        data: {
          status: 'APPROVED',
          adminNote,
          userId: user.id,
          partnerId: partner.id,
          reviewedById: req.user.id,
          reviewedAt: new Date()
        },
        include: {
          user: { select: { id: true, email: true, name: true, role: true } },
          partner: { select: { id: true, referralCode: true, percentage: true, isActive: true } },
          reviewedBy: { select: { id: true, name: true, email: true } }
        }
      })

      return { application: updatedApplication, user, partner }
    })

    let welcomeEmailSent = false
    try {
      await sendPartnerWelcomeEmail({
        to: result.user.email,
        name: result.user.name,
        partnerUrl
      })
      welcomeEmailSent = true
    } catch (emailError) {
      console.error('[PARTNER_APPLICATION] approval email failed', emailError?.message || emailError)
    }

    res.json({
      ...result,
      createdUser,
      welcomeEmailSent
    })
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message })
    }
    next(error)
  }
})

router.post('/partner-applications/:id/reject', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const applicationId = parseInt(req.params.id, 10)
    const adminNote = String(req.body.adminNote || '').trim()

    const current = await prisma.partnerApplication.findUnique({
      where: { id: applicationId },
      select: { id: true, status: true }
    })

    if (!current) {
      return res.status(404).json({ error: 'Заявка не найдена' })
    }

    if (current.status !== 'PENDING') {
      return res.status(400).json({ error: 'Эта заявка уже обработана' })
    }

    const application = await prisma.partnerApplication.update({
      where: { id: applicationId },
      data: {
        status: 'REJECTED',
        adminNote,
        reviewedById: req.user.id,
        reviewedAt: new Date()
      },
      include: {
        user: { select: { id: true, email: true, name: true, role: true } },
        partner: { select: { id: true, referralCode: true, percentage: true, isActive: true } },
        reviewedBy: { select: { id: true, name: true, email: true } }
      }
    })

    let rejectionEmailSent = false
    try {
      await sendPartnerApplicationRejectedEmail({
        to: application.email,
        name: application.name,
        adminNote
      })
      rejectionEmailSent = true
    } catch (emailError) {
      console.error('[PARTNER_APPLICATION] rejection email failed', emailError?.message || emailError)
    }

    res.json({ application, rejectionEmailSent })
  } catch (error) {
    next(error)
  }
})

router.get('/users/partner-options', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const partners = await prisma.partner.findMany({
      where: { isActive: true, archivedAt: null, user: { role: 'PARTNER' } },
      select: { id: true, userId: true, user: { select: { name: true, email: true } } },
      orderBy: { user: { name: 'asc' } }
    })
    res.set('Cache-Control', 'no-store')
    res.json({ partners })
  } catch (error) { next(error) }
})

router.put('/users/:id/partner-binding', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const userId = Number(req.params.id)
    const rawPartnerId = req.body?.partnerId
    const partnerId = rawPartnerId === null ? null : Number(rawPartnerId)
    if (!Number.isSafeInteger(userId) || userId <= 0 || (partnerId !== null && (!Number.isSafeInteger(partnerId) || partnerId <= 0))) {
      return res.status(400).json({ error: 'Некорректный пользователь или партнёр' })
    }
    const result = await prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true } })
      if (!user || user.role === 'DELETED') throw Object.assign(new Error('Пользователь не найден'), { status: 404 })
      if (partnerId === null) {
        await tx.partnerUser.deleteMany({ where: { userId } })
        await tx.user.update({ where: { id: userId }, data: { partnerBindingDisabled: true } })
        return null
      }
      const partner = await tx.partner.findUnique({
        where: { id: partnerId },
        select: { id: true, userId: true, isActive: true, archivedAt: true, user: { select: { role: true } } }
      })
      if (!partner || !partner.isActive || partner.archivedAt || partner.user?.role !== 'PARTNER') {
        throw Object.assign(new Error('Партнёр не найден или неактивен'), { status: 400 })
      }
      if (partner.userId === userId) throw Object.assign(new Error('Нельзя привязать пользователя к самому себе'), { status: 400 })
      const binding = await tx.partnerUser.upsert({
        where: { userId },
        update: { partnerId, promoCodeId: null, referralSource: 'admin_assignment', boundAt: new Date() },
        create: { userId, partnerId, referralSource: 'admin_assignment' },
        select: { partnerId: true, boundAt: true, partner: { select: { id: true, user: { select: { name: true, email: true } } } } }
      })
      await tx.user.update({ where: { id: userId }, data: { partnerBindingDisabled: false } })
      return binding
    })
    res.set('Cache-Control', 'no-store')
    res.json({ partnerUser: result, partnerBindingDisabled: partnerId === null })
  } catch (error) { next(error) }
})

router.get('/users/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const userId = Number.parseInt(req.params.id, 10)
    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Некорректный ID пользователя' })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        address: true,
        pointsBalance: true,
        partnerBindingDisabled: true,
        createdAt: true,
        partner: {
          select: {
            id: true,
            percentage: true,
            isActive: true,
            promoCodes: {
              select: { id: true, code: true, discountType: true, discountValue: true, isActive: true }
            }
          }
        },
        partnerUser: {
          select: {
            boundAt: true,
            partner: {
              select: {
                id: true,
                percentage: true,
                user: { select: { name: true, email: true } }
              }
            }
          }
        },
        orders: {
          include: {
            items: {
              include: {
                product: {
                  select: { id: true, title: true, image: true, price: true }
                }
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    })

    if (!user || user.role === 'DELETED') {
      return res.status(404).json({ error: 'Пользователь не найден' })
    }

    if (!user.partnerBindingDisabled && !user.partnerUser) {
      const historicalOrder = await prisma.order.findFirst({
        where: { userId, partnerId: { not: null } },
        orderBy: { createdAt: 'desc' },
        select: { partnerId: true }
      })
      if (historicalOrder?.partnerId && !await isRetiredPartner(prisma, historicalOrder.partnerId)) {
        user.historicalPartner = await prisma.partner.findUnique({
          where: { id: historicalOrder.partnerId },
          select: { id: true, user: { select: { name: true, email: true } } }
        })
      }
    }

    const promoCodeIds = [...new Set(user.orders.map(order => order.promoCodeId).filter(Boolean))]
    const promoCodes = promoCodeIds.length
      ? await prisma.promoCode.findMany({
          where: { id: { in: promoCodeIds } },
          include: {
            partner: {
              include: {
                user: { select: { id: true, name: true, email: true } }
              }
            }
          }
        })
      : []
    const promoCodeMap = new Map(promoCodes.map(promoCode => [promoCode.id, promoCode]))
    const orders = user.orders.map(order => ({
      ...order,
      promoCode: order.promoCodeId ? promoCodeMap.get(order.promoCodeId) || null : null
    }))

    const paidStatuses = new Set(['PAID', 'CASH_ON_DELIVERY'])
    const successfulOrders = orders.filter(order =>
      !['CANCELLED', 'RETURNED'].includes(order.status) && paidStatuses.has(String(order.paymentStatus || '').toUpperCase())
    )
    const totalSpent = successfulOrders.reduce((sum, order) => sum + getRecognizedOrderRevenue(order), 0)
    const products = new Map()

    for (const order of successfulOrders) {
      for (const item of order.items || []) {
        const current = products.get(item.productId) || {
          productId: item.productId,
          title: item.product?.title || `Товар #${item.productId}`,
          units: 0,
          revenue: 0
        }
        current.units += Number(item.quantity || 0)
        current.revenue += Number(item.price || 0) * Number(item.quantity || 0)
        products.set(item.productId, current)
      }
    }

    const stats = {
      totalOrders: orders.length,
      successfulOrders: successfulOrders.length,
      cancelledOrders: orders.filter(order => order.status === 'CANCELLED').length,
      returnedOrders: orders.filter(order => order.status === 'RETURNED').length,
      totalSpent,
      avgOrderValue: successfulOrders.length ? totalSpent / successfulOrders.length : 0,
      lastOrderAt: orders[0]?.createdAt || null,
      favoriteProducts: [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5)
    }

    res.json({ user: { ...user, orders }, stats })
  } catch (error) {
    next(error)
  }
})

router.post('/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { name, role = 'USER', phone } = req.body
    const email = normalizeEmail(req.body.email)
    const normalizedRole = String(role || 'USER').toUpperCase()

    if (!await isAssignableRole(normalizedRole)) {
      return res.status(400).json({ error: 'Некорректная роль пользователя' })
    }

    const generatedStaffPassword = (['ADMIN', 'OBSERVER', 'COPYWRITER'].includes(normalizedRole) || isCustomAdminRole(normalizedRole)) ? generateSecureAdminPassword() : null
    const effectivePassword = generatedStaffPassword || crypto.randomBytes(32).toString('hex')
    
    const existing = await findUserByEmail(prisma, email)
    if (existing) {
      return res.status(400).json({ error: 'Пользователь с таким email уже существует' })
    }
    
    const hashedPassword = await bcrypt.hash(effectivePassword, 10)
    
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { email, password: hashedPassword, name, role: normalizedRole, phone },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          phone: true,
          pointsBalance: true,
          createdAt: true
        }
      })

      if (normalizedRole === 'PARTNER') {
        await ensurePartnerForUser(tx, createdUser.id)
      }

      return createdUser
    })

    if (generatedStaffPassword) {
      try {
        await emailService.sendAdminInvite({
          to: user.email,
          name: user.name,
          password: generatedStaffPassword,
          adminUrl: getAdminLoginUrl(),
          role: normalizedRole
        })
      } catch (emailError) {
        await prisma.user.delete({ where: { id: user.id } }).catch(() => null)
        throw emailError
      }
    }
    
    res.status(201).json({ user, adminInviteSent: Boolean(generatedStaffPassword) })
  } catch (error) {
    next(error)
  }
})

router.post('/users/:id/resend-admin-invite', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id)

    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Нельзя переотправить данные самому себе. Для своей учётной записи используйте смену пароля.' })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        password: true
      }
    })

    if (!user || user.role === 'DELETED') {
      return res.status(404).json({ error: 'Пользователь не найден' })
    }

    if (!['ADMIN', 'OBSERVER', 'COPYWRITER'].includes(user.role) && !isCustomAdminRole(user.role)) {
      return res.status(400).json({ error: 'Повторная отправка доступна только для сотрудников админки' })
    }

    const generatedAdminPassword = generateSecureAdminPassword()
    const hashedPassword = await bcrypt.hash(generatedAdminPassword, 10)

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword }
    })

    try {
      await emailService.sendAdminInvite({
        to: user.email,
        name: user.name,
        password: generatedAdminPassword,
        adminUrl: getAdminLoginUrl(),
        role: user.role
      })
    } catch (emailError) {
      await prisma.user.update({
        where: { id: userId },
        data: { password: user.password }
      }).catch(() => null)
      throw emailError
    }

    res.json({ message: 'Письмо с новыми данными для входа отправлено', adminInviteSent: true })
  } catch (error) {
    next(error)
  }
})

router.put('/users/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { name, role, phone } = req.body
    const userId = parseInt(req.params.id)
    const normalizedRole = role !== undefined ? String(role).toUpperCase() : undefined

    if (normalizedRole !== undefined && !await isAssignableRole(normalizedRole)) {
      return res.status(400).json({ error: 'Некорректная роль пользователя' })
    }

    if (userId === req.user.id && normalizedRole && normalizedRole !== 'ADMIN') {
      return res.status(400).json({ error: 'Нельзя изменить собственную роль администратора' })
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, password: true }
    })

    if (!currentUser || currentUser.role === 'DELETED') {
      return res.status(404).json({ error: 'Пользователь не найден' })
    }
    
    const passwordUpdate = {}
    const generatedAdminPassword = normalizedRole === 'ADMIN' && currentUser.role !== 'ADMIN'
      ? generateSecureAdminPassword()
      : null

    if (generatedAdminPassword) {
      passwordUpdate.password = await bcrypt.hash(generatedAdminPassword, 10)
    }

    const user = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          name,
          role: normalizedRole,
          phone,
          ...passwordUpdate
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          phone: true,
          pointsBalance: true,
          createdAt: true,
          _count: { select: { orders: true } }
        }
      })

      if (normalizedRole === 'PARTNER') {
        await ensurePartnerForUser(tx, userId)
      } else if (normalizedRole && normalizedRole !== 'PARTNER') {
        await tx.partner.updateMany({
          where: { userId },
          data: { isActive: false }
        })
      }

      return updatedUser
    })

    if (generatedAdminPassword) {
      try {
        await emailService.sendAdminInvite({
          to: user.email,
          name: user.name,
          password: generatedAdminPassword,
          adminUrl: getAdminLoginUrl(),
          role: normalizedRole
        })
      } catch (emailError) {
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: userId },
            data: {
              role: currentUser.role,
              password: currentUser.password
            }
          })

          if (currentUser.role === 'PARTNER') {
            await tx.partner.updateMany({
              where: { userId },
              data: { isActive: true }
            })
          } else {
            await tx.partner.updateMany({
              where: { userId },
              data: { isActive: false }
            })
          }
        }).catch(() => null)

        throw emailError
      }
    }
    
    res.json({ user, adminInviteSent: Boolean(generatedAdminPassword) })
  } catch (error) {
    next(error)
  }
})

router.delete('/users/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id)

    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Нельзя архивировать свою учётную запись' })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true }
    })

    if (!user || user.role === 'DELETED') {
      return res.status(404).json({ error: 'Пользователь не найден' })
    }

    const archivedEmail = `archived-user-${userId}-${Date.now()}@angel-wings.local`
    const archivedPassword = await bcrypt.hash(`archived-${userId}-${Date.now()}`, 10)

    await prisma.$transaction(async tx => {
      const partner = await tx.partner.findUnique({ where: { userId }, select: { id: true } })
      if (partner) {
        await tx.partner.update({ where: { id: partner.id }, data: { isActive: false, archivedAt: new Date() } })
        await tx.promoCode.updateMany({ where: { partnerId: partner.id }, data: { isActive: false } })
        await tx.user.updateMany({
          where: { partnerUser: { is: { partnerId: partner.id } } },
          data: { partnerBindingDisabled: true }
        })
        await tx.partnerUser.deleteMany({ where: { partnerId: partner.id } })
      }
      await tx.user.update({
        where: { id: userId },
        data: {
          email: archivedEmail,
          password: archivedPassword,
          name: `Архивный пользователь #${userId}`,
          role: 'DELETED',
          phone: null,
          address: null
        }
      })
    })
    
    res.json({ message: 'Пользователь архивирован' })
  } catch (error) {
    next(error)
  }
})

router.post('/email-campaigns/image', authenticate, requireAdmin, (req, res, next) => {
  upload.single('image')(req, res, error => {
    if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Изображение должно быть не больше 5 МБ' : 'Выберите PNG, JPEG или WebP до 5 МБ' })
    next()
  })
}, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Выберите изображение PNG, JPEG или WebP до 5 МБ' })
    const content = await readFile(req.file.path)
    const isPng = req.file.mimetype === 'image/png' && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    const isJpeg = req.file.mimetype === 'image/jpeg' && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff
    const isWebp = req.file.mimetype === 'image/webp' && content.toString('ascii', 0, 4) === 'RIFF' && content.toString('ascii', 8, 12) === 'WEBP'
    if (!isPng && !isJpeg && !isWebp) {
      await unlink(req.file.path)
      return res.status(400).json({ error: 'Файл не является изображением PNG, JPEG или WebP' })
    }
    const pathname = `/uploads/${req.file.filename}`
    res.status(201).json({ imageUrl: `https://angel-wings.ru${pathname}`, previewUrl: pathname })
  } catch (error) { next(error) }
})

router.get('/email-campaigns', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const campaigns = await prisma.emailCampaign.findMany({
      take: Math.min(100, Number(req.query.limit) || 50),
      orderBy: { createdAt: 'desc' }
    })
    const ids = campaigns.map(campaign => campaign.id)
    const notices = ids.length ? await prisma.marketingNotice.groupBy({ by: ['campaignId', 'emailStatus', 'telegramStatus', 'siteEnabled'], where: { campaignId: { in: ids } }, _count: { _all: true } }) : []
    const channels = new Map()
    for (const row of notices) {
      const current = channels.get(row.campaignId) || { site: 0, telegramSent: 0, telegramFailed: 0, processed: 0 }
      if (row.siteEnabled) current.site += row._count._all
      if (row.telegramStatus === 'SENT') current.telegramSent += row._count._all
      if (row.telegramStatus === 'FAILED') current.telegramFailed += row._count._all
      if (!['PENDING', 'SENDING'].includes(row.emailStatus) && !['PENDING', 'SENDING'].includes(row.telegramStatus)) current.processed += row._count._all
      channels.set(row.campaignId, current)
    }
    res.set('Cache-Control', 'no-store').json({ campaigns: campaigns.map(campaign => ({ ...campaign, settingsJson: undefined, channels: channels.get(campaign.id) || { site: 0, telegramSent: 0, telegramFailed: 0, processed: campaign.status === 'SENDING' ? 0 : campaign.total } })) })
  } catch (error) {
    next(error)
  }
})

router.get('/email-campaigns/analysis-index', authenticate, requireAdmin, async (_req, res, next) => {
  try {
    const campaigns = await prisma.emailCampaign.findMany({ select: { id: true, subject: true, createdAt: true }, orderBy: { id: 'desc' } })
    res.set('Cache-Control', 'no-store').json({ campaigns })
  } catch (error) { next(error) }
})

router.get('/email-campaigns/:id/analytics', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректная рассылка' })
    const campaign = await prisma.emailCampaign.findUnique({ where: { id } })
    if (!campaign) return res.status(404).json({ error: 'Рассылка не найдена' })
    const settings = campaign.settingsJson ? JSON.parse(campaign.settingsJson) : {}
    const notices = await prisma.marketingNotice.findMany({ where: { campaignId: id }, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { id: 'asc' } })
    const ids = notices.map(notice => notice.userId)
    const [orders, promo, offers] = await Promise.all([
      ids.length ? prisma.order.findMany({ where: { userId: { in: ids }, createdAt: { gte: campaign.createdAt }, paymentStatus: 'PAID', status: { notIn: ['CANCELLED', 'RETURNED'] } }, select: { id: true, userId: true, total: true, createdAt: true, promoCodeId: true } }) : [],
      settings.promoCode ? prisma.promoCode.findUnique({ where: { code: settings.promoCode }, select: { id: true, code: true } }) : null,
      ids.length && settings.pointsCampaignKey ? prisma.pointCampaignOffer.findMany({ where: { campaignKey: settings.pointsCampaignKey, userId: { in: ids } }, include: { spends: { include: { order: { select: { paymentStatus: true, status: true } } } } } }) : []
    ])
    const offersByUser = new Map(offers.map(offer => [offer.userId, offer]))
    const ordersByUser = new Map()
    for (const order of orders) {
      const items = ordersByUser.get(order.userId) || []
      items.push(order)
      ordersByUser.set(order.userId, items)
    }
    const recipients = notices.map(notice => {
      const userOrders = ordersByUser.get(notice.userId) || []
      const afterClick = notice.clickedAt ? userOrders.filter(order => order.createdAt >= notice.clickedAt) : []
      const promoOrders = promo ? userOrders.filter(order => order.promoCodeId === promo.id) : []
      const offer = offersByUser.get(notice.userId)
      const spentPoints = offer?.spends.filter(spend => spend.createdAt >= campaign.createdAt && spend.order.paymentStatus === 'PAID' && !['CANCELLED', 'RETURNED'].includes(spend.order.status)).reduce((sum, spend) => sum + spend.amount, 0) || 0
      return {
        user: notice.user, emailStatus: notice.emailStatus, telegramStatus: notice.telegramStatus,
        siteSeenAt: notice.seenAt, clickedAt: notice.clickedAt, clickCount: notice.clickCount,
        paidOrders: userOrders.length, paidTotal: userOrders.reduce((sum, order) => sum + order.total, 0),
        paidOrdersAfterClick: afterClick.length, paidTotalAfterClick: afterClick.reduce((sum, order) => sum + order.total, 0),
        promoUses: promoOrders.length, promoTotal: promoOrders.reduce((sum, order) => sum + order.total, 0),
        pointsClaimed: Boolean(offer?.claimedAt && offer.claimedAt >= campaign.createdAt), spentPoints
      }
    })
    const sum = key => recipients.reduce((total, recipient) => total + recipient[key], 0)
    res.set('Cache-Control', 'no-store').json({
      campaign: { id: campaign.id, subject: campaign.subject, audience: campaign.audience, status: campaign.status, createdAt: campaign.createdAt, total: campaign.total, sent: campaign.sent, failed: campaign.failed, trackingAvailable: Boolean(settings.trackingVersion) },
      promoCode: promo?.code || null, pointsCampaignKey: settings.pointsCampaignKey || null,
      totals: { recipients: campaign.audience === 'blog' ? campaign.total : recipients.length, emailSent: campaign.audience === 'blog' ? campaign.sent : recipients.filter(row => row.emailStatus === 'SENT').length, telegramSent: recipients.filter(row => row.telegramStatus === 'SENT').length, siteSeen: recipients.filter(row => row.siteSeenAt).length, clicked: recipients.filter(row => row.clickedAt).length, clicks: sum('clickCount'), purchased: recipients.filter(row => row.paidOrders > 0).length, purchasedAfterClick: recipients.filter(row => row.paidOrdersAfterClick > 0).length, paidTotalAfterClick: sum('paidTotalAfterClick'), promoUsers: recipients.filter(row => row.promoUses > 0).length, promoUses: sum('promoUses'), pointsClaimed: recipients.filter(row => row.pointsClaimed).length, pointsSpentUsers: recipients.filter(row => row.spentPoints > 0).length, spentPoints: sum('spentPoints') },
      recipients
    })
  } catch (error) { next(error) }
})

function marketingAudienceFingerprint(recipients) {
  return crypto.createHash('sha256').update(JSON.stringify({
    emails: recipients.emails.map(item => `${item.id}:${String(item.email).trim().toLowerCase()}`),
    users: recipients.users.map(item => `${item.user.id}:${item.emailStatus}:${item.telegramStatus}`)
  })).digest('hex')
}

router.post('/email-campaigns/preview', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const settings = validateEmailCampaign(req.body)
    const audience = await resolveMarketingAudience(prisma, settings)
    res.set('Cache-Control', 'no-store').json({ count: audience.counts.total, channels: audience.counts, selectedCount: audience.selectedCount, excluded: audience.excluded || [], audienceHash: marketingAudienceFingerprint(audience), sample: renderEmailCampaign(settings, 'Анна') })
  } catch (error) { next(error) }
})

router.post('/email-campaigns', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const settings = validateEmailCampaign(req.body)
    if (settings.promoCode && !await prisma.promoCode.findUnique({ where: { code: settings.promoCode } })) return res.status(400).json({ error: 'Промокод для анализа не найден' })
    if (settings.pointsCampaignKey && !await prisma.pointsCampaign.findUnique({ where: { key: settings.pointsCampaignKey } })) return res.status(400).json({ error: 'Бонусная кампания для анализа не найдена' })
    const { subject, body, audience } = settings
    const recipients = await resolveMarketingAudience(prisma, settings)
    if (!Number.isInteger(req.body.expectedCount) || req.body.expectedCount !== recipients.counts.total || (req.body.expectedAudienceHash && req.body.expectedAudienceHash !== marketingAudienceFingerprint(recipients))) {
      return res.status(409).json({ error: `Аудитория изменилась: сейчас ${recipients.counts.total} получателей. Проверьте письмо и аудиторию ещё раз.` })
    }

    if (!recipients.counts.total) {
      return res.status(400).json({ error: 'Не найдено получателей для выбранной аудитории' })
    }

    const campaign = await prisma.$transaction(async tx => {
      const created = await tx.emailCampaign.create({
        data: {
          subject, body, audience, total: recipients.counts.total, status: 'SENDING',
          settingsJson: audience === 'blog' ? null : JSON.stringify({ ...settings, trackingVersion: 1 }), createdById: req.user.id
        }
      })
      if (audience !== 'blog') {
        const notices = recipients.users.map(({ user, emailStatus, telegramStatus }) => ({
          campaignId: created.id, userId: user.id,
          title: settings.headline.replace(/\{\{\s*name\s*\}\}/gi, user.name || 'клиент'),
          body: settings.siteBody.replace(/\{\{\s*name\s*\}\}/gi, user.name || 'клиент'),
          buttonText: settings.buttonText || 'Открыть сайт', buttonUrl: settings.buttonUrl || 'https://angel-wings.ru/', imageUrl: settings.imageUrl || null,
          siteEnabled: settings.siteEnabled, emailStatus, telegramStatus
        }))
        for (let offset = 0; offset < notices.length; offset += 100) {
          await tx.marketingNotice.createMany({ data: notices.slice(offset, offset + 100) })
        }
      }
      return created
    }, { timeout: 30000 })

    if (audience !== 'blog') {
      return res.status(202).json({ campaign: { ...campaign, settingsJson: undefined, channels: { site: recipients.counts.site, telegramSent: 0, telegramFailed: 0 } } })
    }

    let sent = 0
    let failed = 0
    const errors = []

    for (const recipient of recipients.emails) {
      try {
        const unsubscribeToken = audience === 'blog'
          ? crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(recipient.id)).digest('hex')
          : null
        const unsubscribeUrl = unsubscribeToken
          ? `https://angel-wings.ru/blog?unsubscribe=${recipient.id}.${unsubscribeToken}`
          : `https://angel-wings.ru/api/recovery/unsubscribe?token=${encodeURIComponent(jwt.sign({ userId: recipient.id, purpose: 'marketing_unsubscribe' }, process.env.JWT_SECRET, { expiresIn: '90d' }))}`
        const unsubscribe = `\n\nОтписаться от рассылки: ${unsubscribeUrl}`
        const content = renderEmailCampaign(settings, recipient.name || 'читатель')
        await emailService.sendCampaignEmail({
          to: recipient.email,
          subject,
          body: content.text + unsubscribe,
          text: content.text + unsubscribe,
          html: content.html + `<p style="text-align:center;font:12px Arial,sans-serif"><a href="${unsubscribeUrl}">Отписаться от рассылки</a></p>`
        })
        sent += 1
      } catch (error) {
        failed += 1
        errors.push(`${recipient.email}: ${error.message || error}`)
      }
    }

    const updatedCampaign = await prisma.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        sent,
        failed,
        status: failed > 0 ? (sent > 0 ? 'PARTIAL' : 'FAILED') : 'SENT',
        errorLog: errors.length ? errors.slice(0, 30).join('\n') : null,
        sentAt: new Date()
      }
    })

    res.status(201).json({ campaign: updatedCampaign })
  } catch (error) {
    next(error)
  }
})

router.post('/orders/promo/validate', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const userId = Number(req.body.userId)
    const subtotal = Number(req.body.subtotal)
    const requestedPartnerId = req.body.partnerId === undefined || req.body.partnerId === null || req.body.partnerId === '' ? null : Number(req.body.partnerId)
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isFinite(subtotal) || subtotal < 0 || (requestedPartnerId !== null && (!Number.isInteger(requestedPartnerId) || requestedPartnerId <= 0))) {
      return res.status(400).json({ error: 'Выберите клиента и проверьте сумму товаров' })
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, partnerBindingDisabled: true, partnerUser: { select: { partnerId: true } } } })
    if (!user || user.role === 'DELETED') return res.status(404).json({ error: 'Клиент не найден' })
    const activeBindingId = !user.partnerBindingDisabled && user.partnerUser?.partnerId && !await isRetiredPartner(prisma, user.partnerUser.partnerId) ? user.partnerUser.partnerId : null
    const historical = !user.partnerBindingDisabled && !activeBindingId ? await prisma.order.findFirst({ where: { userId, partnerId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { partnerId: true } }) : null
    const historicalPartnerId = historical?.partnerId && !await isRetiredPartner(prisma, historical.partnerId) ? historical.partnerId : null
    const boundPartnerId = activeBindingId || historicalPartnerId
    if (boundPartnerId && requestedPartnerId && boundPartnerId !== requestedPartnerId) return res.status(409).json({ error: 'Клиент уже закреплён за другим партнёром' })
    const userPointsUsed = Number(req.body.userPointsUsed || 0)
    if (!Number.isSafeInteger(userPointsUsed) || userPointsUsed < 0 || userPointsUsed > subtotal || userPointsUsed > Number((await prisma.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }))?.pointsBalance || 0)) {
      return res.status(400).json({ error: 'Проверьте количество списываемых баллов' })
    }
    const result = await resolveManualOrderPromo(prisma, { code: req.body.promoCode, userId, subtotal, userPointsUsed, boundPartnerId, requestedPartnerId, suppressPartnerAttribution: user.partnerBindingDisabled && !requestedPartnerId })
    res.set('Cache-Control', 'no-store')
    res.json({ promoCode: result.promoCode?.code || null, discountAmount: result.discountAmount, partnerId: result.partnerId })
  } catch (error) {
    next(error)
  }
})

router.get('/orders/filter-options', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const [products, categories, partners] = await Promise.all([
      prisma.product.findMany({ select: { id: true, title: true }, orderBy: { title: 'asc' } }),
      prisma.category.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      prisma.partner.findMany({ select: { id: true, user: { select: { name: true, email: true } } }, orderBy: { id: 'desc' } })
    ])
    res.json({ products, categories, partners })
  } catch (error) { next(error) }
})

router.get('/orders/customer/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный ID клиента' })
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, address: true, pointsBalance: true, partner: { select: { id: true, isActive: true } }, partnerUser: { select: { partner: { select: { id: true } } } } }
    })
    if (!user) return res.status(404).json({ error: 'Клиент не найден' })
    const partnerBalance = user.partner?.isActive ? await calculatePartnerBalance(prisma, user.partner.id) : null
    res.set('Cache-Control', 'no-store')
    res.json({ user, partnerAvailableBalance: Math.round(Number(partnerBalance?.availableBalance || 0) * 100) / 100 })
  } catch (error) { next(error) }
})

router.post('/orders', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const rawUserId = req.body.userId
    const userId = rawUserId === null || rawUserId === undefined || rawUserId === '' ? null : Number(rawUserId)
    const paymentStatus = String(req.body.paymentStatus || 'PENDING').toUpperCase()
    const paymentType = String(req.body.paymentType || '').trim().toLowerCase()
    const status = String(req.body.status || 'PENDING').toUpperCase()
    const items = req.body.items
    if (userId !== null && (!Number.isInteger(userId) || userId <= 0)) return res.status(400).json({ error: 'Некорректный клиент' })
    if (!['PENDING', 'PAID', 'FAILED', 'CASH_ON_DELIVERY'].includes(paymentStatus)) return res.status(400).json({ error: 'Некорректный статус оплаты' })
    if (!MANUAL_PAYMENT_TYPES.includes(paymentType)) return res.status(400).json({ error: 'Укажите способ оплаты ручного заказа' })
    if (paymentStatus === 'CASH_ON_DELIVERY' && paymentType !== 'cash_on_delivery') return res.status(400).json({ error: 'Для оплаты курьеру выберите наличные курьеру' })
    if (!['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(status)) return res.status(400).json({ error: 'Некорректный статус заказа' })
    if (!Array.isArray(items) || !items.length || items.length > 100 || items.some(item => !item || !Number.isInteger(Number(item.productId)) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0 || !Number.isFinite(Number(item.price)) || Number(item.price) < 0 || Math.abs(Math.round(Number(item.price) * 100) - Number(item.price) * 100) > 1e-6 || String(item.dosage || '').length > 200)) {
      return res.status(400).json({ error: 'Проверьте состав заказа' })
    }
    const deliveryMode = String(req.body.deliveryMode || '').trim()
    if (!['', 'cdek', 'address', 'self_pickup'].includes(deliveryMode)) return res.status(400).json({ error: 'Некорректный способ доставки' })
    const isSelfPickup = deliveryMode === 'self_pickup'
    if (isSelfPickup && (paymentStatus === 'CASH_ON_DELIVERY' || paymentType === 'cash_on_delivery')) return res.status(400).json({ error: 'Для самовывоза выберите другой способ оплаты' })
    const deliveryPrice = isSelfPickup ? 0 : Number(req.body.deliveryPrice || 0)
    if (!Number.isFinite(deliveryPrice) || deliveryPrice < 0) return res.status(400).json({ error: 'Некорректная стоимость доставки' })
    const user = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, phone: true, address: true, role: true, partnerBindingDisabled: true, partnerUser: { select: { partnerId: true } } } }) : null
    if (userId && (!user || user.role === 'DELETED')) return res.status(404).json({ error: 'Клиент не найден' })
    const requestedPartnerId = req.body.partnerId === undefined || req.body.partnerId === null || req.body.partnerId === '' ? null : Number(req.body.partnerId)
    if (requestedPartnerId !== null && (!Number.isInteger(requestedPartnerId) || requestedPartnerId <= 0)) return res.status(400).json({ error: 'Некорректный партнёр' })
    if (requestedPartnerId !== null && !userId) return res.status(400).json({ error: 'Для начисления партнёру выберите зарегистрированного клиента' })
    const activeBindingId = !user?.partnerBindingDisabled && user?.partnerUser?.partnerId && !await isRetiredPartner(prisma, user.partnerUser.partnerId) ? user.partnerUser.partnerId : null
    const historical = user && !user.partnerBindingDisabled && !activeBindingId ? await prisma.order.findFirst({ where: { userId, partnerId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { partnerId: true } }) : null
    const activeHistorical = historical?.partnerId && !await isRetiredPartner(prisma, historical.partnerId) ? historical : null
    const boundPartnerId = activeBindingId || activeHistorical?.partnerId || null
    if (boundPartnerId && requestedPartnerId && boundPartnerId !== requestedPartnerId) return res.status(409).json({ error: 'Клиент уже закреплён за другим партнёром' })
    const partnerId = boundPartnerId || requestedPartnerId
    if (partnerId) {
      if (!await isActivePartner(prisma, partnerId)) return res.status(400).json({ error: 'Партнёр не найден или неактивен' })
    }
    const productIds = [...new Set(items.map(item => Number(item.productId)))]
    const products = await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true } })
    if (products.length !== productIds.length) return res.status(400).json({ error: 'Один из товаров не найден' })
    const customerName = String(req.body.customerName || user?.name || '').trim()
    const customerEmail = String(req.body.customerEmail ?? user?.email ?? '').trim()
    const rawPhone = String(req.body.customerPhone || user?.phone || '').trim()
    const customerPhone = normalizeRussianPhone(rawPhone) || rawPhone
    if (!customerName || !customerPhone) return res.status(400).json({ error: 'Укажите имя и телефон клиента' })
    if ([customerName, customerPhone].some(value => value.length > 500)) return res.status(400).json({ error: 'Проверьте данные клиента' })
    const normalizedItems = items.map(item => ({ productId: Number(item.productId), quantity: Number(item.quantity), price: Number(item.price), dosage: String(item.dosage || '').trim() || null }))
    const subtotal = normalizedItems.reduce((sum, item) => sum + item.quantity * item.price, 0)
    const userPointsUsed = Number(req.body.userPointsUsed || 0)
    if (!Number.isSafeInteger(userPointsUsed) || userPointsUsed < 0 || userPointsUsed > Math.floor(subtotal) || (userPointsUsed > 0 && !userId)) {
      return res.status(400).json({ error: 'Проверьте количество списываемых баллов' })
    }
    const partnerBonusAmount = Number(req.body.partnerBonusAmount || 0)
    if (!Number.isFinite(partnerBonusAmount) || partnerBonusAmount < 0 || Math.abs(Math.round(partnerBonusAmount * 100) - partnerBonusAmount * 100) > 1e-6 || (partnerBonusAmount > 0 && !userId)) {
      return res.status(400).json({ error: 'Проверьте сумму списания партнёрских баллов' })
    }
    const promoCode = String(req.body.promoCode || '').trim()
    const deliveryTariffCode = isSelfPickup || req.body.deliveryTariffCode === '' || req.body.deliveryTariffCode == null ? null : Number(req.body.deliveryTariffCode)
    if (deliveryTariffCode !== null && (!Number.isInteger(deliveryTariffCode) || deliveryTariffCode < 0)) return res.status(400).json({ error: 'Некорректный тариф доставки' })
    const deliveryPickupPoint = isSelfPickup ? null : String(req.body.deliveryPickupPoint || '').trim() || null
    const siteDelivery = deliveryTariffCode || deliveryPickupPoint ? 0 : deliveryPrice
    const order = await prisma.$transaction(async tx => {
      const promo = await resolveManualOrderPromo(tx, { code: promoCode, userId, subtotal, userPointsUsed, boundPartnerId, requestedPartnerId, suppressPartnerAttribution: user?.partnerBindingDisabled && !requestedPartnerId })
      const effectivePartnerId = promo.partnerId
      let spendingPartnerId = null
      if (partnerBonusAmount > 0) {
        const buyerPartner = await tx.partner.findUnique({ where: { userId }, select: { id: true, isActive: true } })
        if (!buyerPartner?.isActive) throw Object.assign(new Error('Партнёрский баланс недоступен для этого клиента'), { status: 400 })
        const balance = await calculatePartnerBalance(tx, buyerPartner.id)
        const remainingCents = Math.round((subtotal + siteDelivery - promo.discountAmount - userPointsUsed) * 100)
        if (Math.round(partnerBonusAmount * 100) > Math.round(Number(balance.availableBalance || 0) * 100)) throw Object.assign(new Error('Недостаточно партнёрских баллов'), { status: 400 })
        if (Math.round(partnerBonusAmount * 100) > remainingCents) throw Object.assign(new Error('Партнёрские баллы превышают оставшуюся сумму заказа'), { status: 400 })
        spendingPartnerId = buyerPartner.id
      }
      const offers = await claimOffers(tx, normalizedItems, subtotal - promo.discountAmount - userPointsUsed - partnerBonusAmount, Boolean(promo.promoCode), req.body)
      const totalDiscountAmount = Math.round((promo.discountAmount + userPointsUsed + partnerBonusAmount + offers.discount) * 100) / 100
      const total = Math.round((subtotal + siteDelivery - totalDiscountAmount) * 100) / 100
      if (total <= 0 && !String(req.body.notes || '').trim()) throw Object.assign(new Error('Укажите, почему сумма ручного заказа равна 0 ₽'), { status: 400 })
      if (effectivePartnerId && !activeBindingId && !activeHistorical) {
        const bindingData = { partnerId: effectivePartnerId, promoCodeId: promo.promoCode?.id || null, referralSource: promo.promoCode?.partnerId ? 'promo_code' : 'admin', boundAt: new Date() }
        if (user?.partnerUser) await tx.partnerUser.update({ where: { userId }, data: bindingData })
        else await tx.partnerUser.create({ data: { userId, ...bindingData } })
        if (user?.partnerBindingDisabled) await tx.user.update({ where: { id: userId }, data: { partnerBindingDisabled: false } })
      }
      await claimManualOrderPromo(tx, promo.promoCode, userId)
      const manualOrderItems = normalizedItems.map(item => ({ ...item, stockDeductedQuantity: 0, dosageStockDeducted: 0 }))
      const created = await tx.order.create({
        data: {
          createdAt: new Date(),
          origin: 'ADMIN_MANUAL', userId, partnerId: effectivePartnerId, promoCodeId: promo.promoCode?.id || null,
          discountAmount: totalDiscountAmount, userPointsUsed, partnerBonusAmount, customerName, customerEmail, customerPhone,
          shippingAddress: isSelfPickup ? null : String(req.body.shippingAddress || '').trim() || null,
          notes: String(req.body.notes || '').trim() || null,
          status, paymentStatus, total, paymentAmount: paymentStatus === 'PAID' ? total : null,
          paymentType, acquiringFee: 0,
          deliveryPrice, deliveryTariffCode,
          deliveryTariffName: isSelfPickup ? 'Самовывоз' : String(req.body.deliveryTariffName || '').trim() || null,
          deliveryCity: isSelfPickup ? null : String(req.body.deliveryCity || '').trim() || null,
          deliveryPickupPoint,
          deliveryPickupName: isSelfPickup ? null : String(req.body.deliveryPickupName || '').trim() || null,
          items: { create: [...manualOrderItems, ...offers.gifts] }
        }
      })
      if (partnerBonusAmount > 0) await tx.partnerPayment.create({ data: {
        partnerId: spendingPartnerId, orderId: created.id, amount: partnerBonusAmount,
        type: 'ORDER_SPEND', status: 'SPENT_ON_ORDER', paidAt: new Date()
      } })
      if (userPointsUsed > 0) await spendUserPoints(tx, { userId, amount: userPointsUsed, orderId: created.id })
      if (paymentStatus === 'PAID') {
        await deductPaidOrderStock(tx, created.id)
        await syncOrderCashback(tx, created.id, { confirmedPayment: true, createdById: req.user.id })
        await syncPartnerCommissionForOrder(tx, created.id)
      }
      return created
    })
    if (paymentStatus === 'PAID' && order.total > 0) {
      try {
        await sendCloudKassirIncomeReceiptOnPaidTransition(prisma, order.id, 'PENDING', 'PAID', 'admin-manual-order')
      } catch (receiptError) {
        console.error('[ADMIN] Manual order receipt failed', { orderId: order.id, error: receiptError })
      }
    }
    res.status(201).json({ order })
  } catch (error) {
    next(error)
  }
})

router.post('/orders/:id/cdek-register', authenticate, requireAdmin, async (req, res, next) => {
  const id = Number(req.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный номер заказа' })
  try {
    res.json(await ensureCdekOrderRegistered(prisma, id))
  } catch (error) {
    const cdekErrors = (error?.data?.requests || []).flatMap(request => request.errors || [])
    const details = cdekErrors.map(item => item.message || item.code).filter(Boolean)
    console.error('[CDEK] Admin registration failed', JSON.stringify({
      orderId: id,
      httpStatus: error?.status || null,
      codes: cdekErrors.map(item => item.code).filter(Boolean),
      message: error?.message || null
    }))
    res.status(error?.data ? 502 : (error?.status || 502)).json({
      error: details.join('; ') || error?.message || 'СДЭК не принял заказ. Проверьте ответ сервиса в журнале сервера.'
    })
  }
})

router.post('/orders/:id/cdek-waybill', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный номер заказа' })
  try {
    const order = await prisma.order.findUnique({
      where: { id },
      select: { paymentStatus: true, cdekOrderUuid: true }
    })
    if (!order) return res.status(404).json({ error: 'Заказ не найден' })
    if (order.paymentStatus !== 'PAID') return res.status(409).json({ error: 'Накладная СДЭК доступна после оплаты заказа' })
    if (!order.cdekOrderUuid) return res.status(409).json({ error: 'Сначала создайте заказ в СДЭК' })

    const { printUuid } = await createReadyCdekWaybill(order.cdekOrderUuid)
    const pdf = await cdek.downloadPrintFormPdf(printUuid)
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="cdek-waybill-order-${id}.pdf"`,
      'Content-Length': pdf.length,
      'Cache-Control': 'no-store'
    })
    res.send(pdf)
  } catch (error) {
    const details = (error?.data?.requests || []).flatMap(request => request.errors || [])
      .map(item => item.message || item.code).filter(Boolean)
    console.error('[CDEK] Admin waybill failed', JSON.stringify({ orderId: id, printUuid: error?.printUuid || null, message: error?.message || null }))
    res.status([400, 404, 409, 429, 503].includes(error?.status) ? error.status : 502).json({
      error: details.join('; ') || error?.message || 'СДЭК не смог сформировать накладную'
    })
  }
})

router.get('/orders/:id/waybill', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10)
    const format = String(req.query.format || '').toLowerCase()
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный номер заказа' })
    if (!['pdf', 'docx'].includes(format)) return res.status(400).json({ error: 'Доступны форматы pdf и docx' })
    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: { include: { product: { select: { title: true } } }, orderBy: { id: 'asc' } } }
    })
    if (!order) return res.status(404).json({ error: 'Заказ не найден' })
    const data = buildOrderWaybill(order)
    const buffer = format === 'pdf' ? await createOrderWaybillPdf(data) : await createOrderWaybillDocx(data)
    res.set({
      'Content-Type': format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="waybill-order-${id}.${format}"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'no-store'
    })
    res.send(buffer)
  } catch (error) {
    next(error)
  }
})

router.get('/orders/pending-count', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const pendingCount = await prisma.order.count({ where: { status: 'PENDING' } })
    res.set('Cache-Control', 'no-store').json({ pendingCount })
  } catch (error) {
    next(error)
  }
})

router.get('/orders', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { status, favorites, limit = 50, offset = 0, q = '', dateFrom: requestedDateFrom, dateTo: requestedDateTo } = req.query
    const search = String(q || '').trim()
    const dateFrom = search ? undefined : requestedDateFrom
    const dateTo = search ? undefined : requestedDateTo
    const parseCalendarDate = value => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
      const date = new Date(`${value}T00:00:00+03:00`)
      return Number.isFinite(date.getTime()) && new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(date) === value ? date : null
    }
    if ((dateFrom && !dateTo) || (dateTo && !dateFrom)) return res.status(400).json({ error: 'Выберите начало и конец периода' })
    const fromDate = dateFrom ? parseCalendarDate(dateFrom) : null
    const toDate = dateTo ? parseCalendarDate(dateTo) : null
    if ((dateFrom && !fromDate) || (dateTo && !toDate) || (fromDate && toDate && fromDate > toDate)) return res.status(400).json({ error: 'Некорректный период заказов' })
    const dateWhere = fromDate ? { createdAt: { gte: fromDate, lt: new Date(toDate.getTime() + 24 * 60 * 60 * 1000) } } : {}
    const baseWhere = { ...dateWhere, ...(status ? { status } : {}) }
    if (String(favorites || '').toLowerCase() === 'true') baseWhere.isFavorite = true
    const where = await applyOrderSearch(prisma, await applyOrderFilters(prisma, req.query, baseWhere), search)

    const [orders, total, statusGroups] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: {
            include: {
              product: { select: { title: true, image: true } }
            }
          },
          commission: {
            select: {
              amount: true,
              percentage: true,
              partner: { select: { id: true, user: { select: { name: true, email: true } } } }
            }
          },
          pointTransactions: {
            where: { type: { in: [USER_POINT_TYPES.CONSULTATION_REWARD, USER_POINT_TYPES.ORDER_CASHBACK, USER_POINT_TYPES.ORDER_CASHBACK_REVERSAL] } },
            select: { id: true, amount: true, type: true, createdAt: true }
          },
          user: {
            select: {
              email: true,
              name: true,
              partner: {
                select: {
                  id: true,
                  user: {
                    select: {
                      name: true,
                      email: true
                    }
                  }
                }
              }
            }
          }
        },
        take: Math.min(1000, Math.max(1, parseInt(limit) || 50)),
        skip: Math.max(0, parseInt(offset) || 0),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
      }),
      prisma.order.count({ where }),
      prisma.order.groupBy({
        by: ['status'],
        where,
        _count: { _all: true }
      })
    ])

    const promoCodeIds = [...new Set(orders.map(order => order.promoCodeId).filter(Boolean))]
    const promoCodes = promoCodeIds.length
      ? await prisma.promoCode.findMany({
          where: { id: { in: promoCodeIds } },
          select: {
            id: true,
            code: true,
            discountType: true,
            discountValue: true,
            partnerId: true,
            partner: {
              select: {
                id: true,
                user: {
                  select: {
                    name: true,
                    email: true
                  }
                }
              }
            }
          }
        })
      : []
    const promoById = new Map(promoCodes.map(promo => [promo.id, promo]))
    for (const order of orders) {
      order.promoCode = order.promoCodeId ? (promoById.get(order.promoCodeId) || null) : null
    }
    
    const maybeUnsynced = orders
      .filter(order => order.paymentId && order.paymentStatus !== 'PAID')
      .slice(0, 10)
    if (maybeUnsynced.length) {
      const syncResults = await Promise.allSettled(
        maybeUnsynced.map(async (order) => {
          const statusResult = await tochkaService.getPaymentStatus(order.paymentId)
          if (!statusResult.success) return null
          const normalized = normalizePaymentStatus(statusResult.status)
          const paymentType = normalized === 'PAID' ? statusResult.paymentType : null
          if (normalized === order.paymentStatus && (!paymentType || order.paymentType === paymentType)) return null

          await updatePaymentStatusWithStock(prisma, order.id, { paymentStatus: normalized, ...(paymentType ? { paymentType } : {}) })
          await syncPartnerCommissionForOrder(prisma, order.id)
          queueCdekWaybillAfterPayment({ ...order, paymentStatus: normalized }, order.paymentStatus)
          return { id: order.id, paymentStatus: normalized, paymentType }
        })
      )

      const updates = new Map(
        syncResults
          .filter(item => item.status === 'fulfilled' && item.value)
          .map(item => [item.value.id, item.value])
      )
      if (updates.size) {
        for (const order of orders) {
          if (updates.has(order.id)) {
            order.paymentStatus = updates.get(order.id).paymentStatus
            if (updates.get(order.id).paymentType) order.paymentType = updates.get(order.id).paymentType
          }
        }
      }
    }

    await attachPartnerBonusInfoToOrders(orders)

    const stats = statusGroups.reduce((result, group) => {
      result[group.status] = group._count._all
      return result
    }, {})

    res.json({ orders, total, stats })
  } catch (error) {
    next(error)
  }
})

router.put('/orders/:id/favorite', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const orderId = parseInt(req.params.id, 10)
    const { isFavorite } = req.body

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Некорректный ID заказа' })
    }
    if (typeof isFavorite !== 'boolean') {
      return res.status(400).json({ error: 'Некорректная отметка избранного' })
    }

    const order = await prisma.order.update({
      where: { id: orderId },
      data: { isFavorite }
    })

    res.json({ order })
  } catch (error) {
    next(error)
  }
})

router.put('/orders/:id/status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { status, cancelReason } = req.body
    const normalizedStatus = String(status || '').trim().toUpperCase()
    const allowedStatuses = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED', 'CANCELLED']

    if (!allowedStatuses.includes(normalizedStatus)) {
      return res.status(400).json({ error: 'Некорректный статус заказа' })
    }

    const orderId = parseInt(req.params.id, 10)
    const order = await prisma.$transaction(async (tx) => {
      const previousOrder = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true, userId: true, status: true, paymentStatus: true, createdAt: true,
          userPointsUsed: true, partnerBonusAmount: true, promoCodeId: true,
          items: { select: { id: true, productId: true, dosage: true, quantity: true, stockDeductedQuantity: true, dosageStockDeducted: true } }
        }
      })

      if (!previousOrder) {
        throw Object.assign(new Error('Заказ не найден'), { status: 404 })
      }
      const restoringCancelled = previousOrder.status === 'CANCELLED' && normalizedStatus !== 'CANCELLED'
      if (restoringCancelled) {
        if (normalizedStatus === 'RETURNED') throw Object.assign(new Error('Сначала возобновите заказ, затем оформите возврат'), { status: 409 })
        if (['SHIPPED', 'DELIVERED'].includes(normalizedStatus) && previousOrder.paymentStatus !== 'PAID') {
          throw Object.assign(new Error('Нельзя отправить или доставить неоплаченный заказ. Сначала подтвердите оплату.'), { status: 409 })
        }
        await reverseUserPointsRefundForOrder(tx, { order: previousOrder, createdById: req.user.id })
        if (previousOrder.promoCodeId) {
          const promo = await tx.promoCode.findUnique({ where: { id: previousOrder.promoCodeId }, select: { usageType: true } })
          if (promo?.usageType === 'single' && previousOrder.userId) {
            const anotherUse = await tx.order.count({ where: {
              id: { not: orderId }, userId: previousOrder.userId, promoCodeId: previousOrder.promoCodeId,
              status: { notIn: ['CANCELLED', 'RETURNED'] }
            } })
            if (anotherUse) throw Object.assign(new Error('Клиент уже использовал этот одноразовый промокод в другом заказе. Сначала отмените тот заказ.'), { status: 409 })
          }
          await tx.promoCode.update({
            where: { id: previousOrder.promoCodeId },
            data: { activationCount: { increment: 1 } }
          })
        }
      }

      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: normalizedStatus,
          cancelReason: normalizedStatus === 'CANCELLED'
            ? (String(cancelReason || 'other').trim() || 'other')
            : null
        }
      })

      const wasFinalNegativeStatus = ['CANCELLED', 'RETURNED'].includes(String(previousOrder.status || '').toUpperCase())
      const isFinalNegativeStatus = ['CANCELLED', 'RETURNED'].includes(normalizedStatus)
      if (!wasFinalNegativeStatus && isFinalNegativeStatus) {
        await refundUserPointsForOrder(tx, {
          order: previousOrder,
          createdById: req.user.id
        })
      }

      if (normalizedStatus === 'CANCELLED' && previousOrder.status !== 'CANCELLED') {
        await releaseOrderStock(tx, previousOrder.items)

        if (previousOrder.promoCodeId) {
          await tx.promoCode.updateMany({
            where: { id: previousOrder.promoCodeId, activationCount: { gt: 0 } },
            data: { activationCount: { decrement: 1 } }
          })
        }

        if (Number(previousOrder.partnerBonusAmount || 0) > 0) {
          let spend = await tx.partnerPayment.findUnique({ where: { orderId } })
          if (!spend) {
            const partner = await tx.partner.findUnique({ where: { userId: previousOrder.userId }, select: { id: true } })
            const candidates = partner ? await tx.partnerPayment.findMany({
              where: {
                partnerId: partner.id,
                orderId: null,
                type: 'ORDER_SPEND',
                status: 'SPENT_ON_ORDER',
                amount: previousOrder.partnerBonusAmount,
                createdAt: {
                  gte: new Date(previousOrder.createdAt.getTime() - 60_000),
                  lte: new Date(previousOrder.createdAt.getTime() + 60_000)
                }
              },
              take: 2
            }) : []
            const similarOrders = candidates.length === 1 ? await tx.order.count({
              where: {
                id: { not: orderId },
                userId: previousOrder.userId,
                partnerBonusAmount: previousOrder.partnerBonusAmount,
                createdAt: {
                  gte: new Date(previousOrder.createdAt.getTime() - 60_000),
                  lte: new Date(previousOrder.createdAt.getTime() + 60_000)
                }
              }
            }) : 0
            if (candidates.length === 1 && similarOrders === 0) {
              spend = await tx.partnerPayment.update({ where: { id: candidates[0].id }, data: { orderId } })
            }
          }
          if (!spend || spend.type !== 'ORDER_SPEND' || spend.status !== 'SPENT_ON_ORDER' || Number(spend.amount) !== Number(previousOrder.partnerBonusAmount)) {
            throw Object.assign(new Error('Не удалось однозначно найти списание партнёрского баланса для возврата'), { status: 409 })
          }
          await tx.partnerPayment.update({
            where: { id: spend.id },
            data: { status: 'ORDER_SPEND_REFUNDED', comment: `Возврат по отменённому заказу #${orderId}` }
          })
        }
      }

      if (restoringCancelled && previousOrder.paymentStatus === 'PAID') {
        await deductPaidOrderStock(tx, orderId)
      }
      if (wasFinalNegativeStatus !== isFinalNegativeStatus) {
        await syncOrderCashback(tx, orderId, {
          confirmedPayment: wasFinalNegativeStatus && updatedOrder.paymentStatus === 'PAID',
          createdById: req.user.id
        })
      }

      await syncPartnerCommissionForOrder(tx, orderId)

      if (restoringCancelled && Number(previousOrder.partnerBonusAmount || 0) > 0) {
        const spend = await tx.partnerPayment.findUnique({ where: { orderId } })
        if (!spend || spend.type !== 'ORDER_SPEND' || Number(spend.amount) !== Number(previousOrder.partnerBonusAmount) ||
            !['ORDER_SPEND_REFUNDED', 'SPENT_ON_ORDER'].includes(spend.status)) {
          throw Object.assign(new Error('Не удалось найти возврат партнёрского баланса для возобновления заказа'), { status: 409 })
        }
        if (spend.status === 'ORDER_SPEND_REFUNDED') {
          const balance = await calculatePartnerBalance(tx, spend.partnerId)
          if (balance.availableBalance < spend.amount) {
            throw Object.assign(new Error('Возвращённый партнёрский баланс уже использован. Пополните его перед возобновлением заказа.'), { status: 409 })
          }
          await tx.partnerPayment.update({ where: { id: spend.id }, data: { status: 'SPENT_ON_ORDER', comment: `Списание по возобновлённому заказу #${orderId}` } })
        }
      }

      return updatedOrder
    })

    res.json({ order })
  } catch (error) {
    next(error)
  }
})

router.put('/orders/:id/payment-status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const orderId = parseInt(req.params.id, 10)
    const { paymentStatus } = req.body
    const allowedStatuses = ['PENDING', 'PAID', 'FAILED']
    const normalizedStatus = String(paymentStatus || '').trim().toUpperCase()

    if (!Number.isFinite(orderId)) {
      return res.status(400).json({ error: 'Некорректный ID заказа' })
    }

    if (!allowedStatuses.includes(normalizedStatus)) {
      return res.status(400).json({ error: 'Некорректный статус оплаты' })
    }

    const previousOrder = await prisma.order.findUnique({
      where: { id: orderId },
      select: { paymentStatus: true, cdekOrderUuid: true }
    })

    const order = await updatePaymentStatusWithStock(prisma, orderId, { paymentStatus: normalizedStatus })

    await syncPartnerCommissionForOrder(prisma, order.id)
    queueCdekWaybillAfterPayment(order, previousOrder?.paymentStatus)
    if (normalizedStatus === 'PAID') {
      await grantConsultationRewardsForPaidOrder(prisma, order)
    }
    await sendCloudKassirIncomeReceiptOnPaidTransition(
      prisma,
      order.id,
      previousOrder?.paymentStatus,
      normalizedStatus,
      'admin-payment-status'
    )

    res.json({ order })
  } catch (error) {
    next(error)
  }
})

router.post('/orders/:id/promo', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id)
    const code = typeof req.body?.promoCode === 'string' ? req.body.promoCode.trim() : ''
    if (!Number.isSafeInteger(orderId) || orderId < 1 || !code || code.length > 100) {
      return res.status(400).json({ error: 'Укажите корректный промокод и заказ' })
    }
    if (!Number.isInteger(req.body?.expectedEditVersion) || typeof req.body?.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(req.body.expectedUpdatedAt))) {
      return res.status(400).json({ error: 'Обновите заказ перед применением промокода' })
    }
    const order = await prisma.$transaction(async tx => {
      const previous = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } })
      if (!previous) throw Object.assign(new Error('Заказ не найден'), { status: 404 })
      if (previous.editVersion !== req.body.expectedEditVersion || previous.updatedAt.toISOString() !== new Date(req.body.expectedUpdatedAt).toISOString()) {
        throw Object.assign(new Error('Заказ уже изменён. Обновите страницу и повторите попытку'), { status: 409 })
      }
      if (previous.promoCodeId) throw Object.assign(new Error('К заказу уже применён промокод'), { status: 409 })
      if (!previous.userId) throw Object.assign(new Error('Промокод можно добавить только к заказу зарегистрированного клиента'), { status: 400 })
      const paid = String(previous.paymentStatus || '').toUpperCase() === 'PAID'
      const billingStarted = Boolean(previous.paymentId || previous.paymentLinkId || previous.paymentUrl || previous.paymentCreationToken || previous.paymentCreationStartedAt)
      if ((billingStarted && !paid) || previous.cdekOrderUuid || ['CANCELLED', 'RETURNED', 'SHIPPED', 'DELIVERED'].includes(previous.status)) {
        throw Object.assign(new Error('Промокод нельзя применить к выставленному, отправленному или завершённому заказу. Оплаченный заказ можно скорректировать до отправки.'), { status: 409 })
      }
      const user = await tx.user.findUnique({ where: { id: previous.userId }, select: { id: true, role: true, partnerBindingDisabled: true, partnerUser: { select: { partnerId: true } } } })
      if (!user || user.role === 'DELETED') throw Object.assign(new Error('Клиент не найден'), { status: 404 })
      const historical = !user.partnerBindingDisabled && !user.partnerUser ? await tx.order.findFirst({ where: { userId: user.id, id: { not: orderId }, partnerId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { partnerId: true } }) : null
      const boundPartnerId = previous.partnerId || (!user.partnerBindingDisabled ? user.partnerUser?.partnerId || historical?.partnerId : null) || null
      const subtotalCents = previous.items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0)
      const existingDiscountCents = Math.round(Number(previous.discountAmount || 0) * 100)
      const promo = await resolveManualOrderPromo(tx, {
        code, userId: user.id, subtotal: subtotalCents / 100, boundPartnerId,
        userPointsUsed: previous.userPointsUsed,
        requestedPartnerId: previous.partnerId, excludeOrderId: orderId,
        suppressPartnerAttribution: user.partnerBindingDisabled && !previous.partnerId
      })
      const promoDiscountCents = Math.min(Math.max(0, subtotalCents - existingDiscountCents), Math.round(promo.discountAmount * 100))
      if (promoDiscountCents < 1) throw Object.assign(new Error('В заказе не осталось суммы товаров для скидки'), { status: 400 })
      const deliveryCents = previous.deliveryTariffCode || previous.deliveryPickupPoint ? 0 : Math.round(Number(previous.deliveryPrice || 0) * 100)
      const nextTotalCents = subtotalCents + deliveryCents - existingDiscountCents - promoDiscountCents
      if (nextTotalCents < 0) throw Object.assign(new Error('Скидка превышает стоимость заказа'), { status: 400 })
      const nextPartnerId = promo.partnerId || previous.partnerId || null
      const nextUnbilledAdjustment = paid
        ? (Math.round(Number(previous.unbilledAdjustment || 0) * 100) - promoDiscountCents) / 100
        : previous.unbilledAdjustment
      await claimManualOrderPromo(tx, promo.promoCode, user.id)
      if (promo.promoCode.partnerId === nextPartnerId && nextPartnerId && !previous.partnerId && !user.partnerUser && !historical && !user.partnerBindingDisabled) {
        await tx.partnerUser.create({ data: { userId: user.id, partnerId: nextPartnerId, promoCodeId: promo.promoCode.id, referralSource: 'promo_code' } })
      }
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          promoCodeId: promo.promoCode.id, partnerId: nextPartnerId,
          discountAmount: (existingDiscountCents + promoDiscountCents) / 100,
          total: nextTotalCents / 100,
          unbilledAdjustment: nextUnbilledAdjustment,
          ...(!paid ? { paymentAmount: previous.paymentStatus === 'CASH_ON_DELIVERY' ? null : nextTotalCents / 100 } : {}),
          editVersion: { increment: 1 }
        }
      })
      if (paid) await syncOrderCashback(tx, orderId, { createdById: req.user.id })
      await syncPartnerCommissionForOrder(tx, updated.id)
      await tx.orderEditLog.create({ data: {
        orderId, adminId: req.user.id,
        beforeJson: JSON.stringify({ promoCodeId: null, discountAmount: previous.discountAmount, total: previous.total, paymentAmount: previous.paymentAmount, unbilledAdjustment: previous.unbilledAdjustment, partnerId: previous.partnerId }),
        afterJson: JSON.stringify({ promoCodeId: promo.promoCode.id, promoCode: promo.promoCode.code, promoDiscountAmount: promoDiscountCents / 100, discountAmount: updated.discountAmount, total: updated.total, paymentAmount: updated.paymentAmount, unbilledAdjustment: updated.unbilledAdjustment, partnerId: updated.partnerId })
      } })
      return updated
    })
    res.set('Cache-Control', 'no-store')
    res.json({ order })
  } catch (error) { next(error) }
})

router.put('/orders/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id)
    if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ error: 'Некорректный ID заказа' })

    const editableText = ['customerName', 'customerEmail', 'customerPhone', 'shippingAddress', 'notes', 'deliveryTariffName', 'deliveryCity', 'deliveryPickupPoint', 'deliveryPickupName']
    const data = {}
    for (const field of editableText) {
      if (req.body[field] === undefined) continue
      if (req.body[field] !== null && typeof req.body[field] !== 'string') return res.status(400).json({ error: `Некорректное поле ${field}` })
      const value = String(req.body[field] || '').trim()
      if (field !== 'customerEmail' && value.length > (field === 'notes' ? 4000 : 500)) return res.status(400).json({ error: `Поле ${field} слишком длинное` })
      if (['customerName', 'customerPhone'].includes(field) && !value) return res.status(400).json({ error: `Поле ${field} обязательно` })
      data[field] = value || (['customerName', 'customerEmail', 'customerPhone'].includes(field) ? value : null)
    }
    if (req.body.cdekOrderUuid !== undefined) {
      if (req.body.cdekOrderUuid !== null && typeof req.body.cdekOrderUuid !== 'string') return res.status(400).json({ error: 'Некорректный UUID СДЭК' })
      data.cdekOrderUuid = req.body.cdekOrderUuid || null
    }
    if (req.body.deliveryTariffCode !== undefined) {
      const code = Number(req.body.deliveryTariffCode)
      if (req.body.deliveryTariffCode !== null && (!Number.isInteger(code) || code < 0)) return res.status(400).json({ error: 'Некорректный код тарифа' })
      data.deliveryTariffCode = req.body.deliveryTariffCode === null ? null : code
    }
    if (req.body.deliveryPrice !== undefined) {
      const price = Number(req.body.deliveryPrice)
      if (req.body.deliveryPrice !== null && (!Number.isFinite(price) || price < 0)) return res.status(400).json({ error: 'Некорректная стоимость доставки' })
      data.deliveryPrice = req.body.deliveryPrice === null ? null : Math.round(price * 100) / 100
    }

    const wantsItems = req.body.items !== undefined
    if (wantsItems && (!Array.isArray(req.body.items) || !req.body.items.length || req.body.items.length > 100)) {
      return res.status(400).json({ error: 'Добавьте хотя бы один товар' })
    }
    if (wantsItems && (typeof req.body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(req.body.expectedUpdatedAt)))) {
      return res.status(400).json({ error: 'Обновите заказ перед изменением состава' })
    }
    if (wantsItems && (!Number.isInteger(req.body.expectedEditVersion) || req.body.expectedEditVersion < 0)) {
      return res.status(400).json({ error: 'Обновите заказ перед изменением состава' })
    }
    const order = await prisma.$transaction(async tx => {
      const previous = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } })
      if (!previous) throw Object.assign(new Error('Заказ не найден'), { status: 404 })
      // Use the persisted origin; the request cannot turn a website order into
      // a manual order to bypass its email requirements.
      if (previous.origin !== 'ADMIN_MANUAL' && data.customerEmail !== undefined) {
        if (!data.customerEmail) throw Object.assign(new Error('Поле customerEmail обязательно'), { status: 400 })
        if (data.customerEmail.length > 500 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customerEmail)) {
          throw Object.assign(new Error('Некорректный email'), { status: 400 })
        }
      }
      if (req.body.paymentType !== undefined) {
        if (previous.origin !== 'ADMIN_MANUAL') throw Object.assign(new Error('Способ оплаты можно менять только у ручного заказа'), { status: 400 })
        const paymentType = String(req.body.paymentType || '').trim().toLowerCase()
        if (!MANUAL_PAYMENT_TYPES.includes(paymentType)) throw Object.assign(new Error('Укажите способ оплаты ручного заказа'), { status: 400 })
        if (previous.paymentStatus === 'CASH_ON_DELIVERY' && paymentType !== 'cash_on_delivery') throw Object.assign(new Error('Для оплаты курьеру выберите наличные курьеру'), { status: 400 })
        data.paymentType = paymentType
      }
      if (wantsItems && (previous.editVersion !== req.body.expectedEditVersion || previous.updatedAt.toISOString() !== new Date(req.body.expectedUpdatedAt).toISOString())) {
        throw Object.assign(new Error('Заказ уже изменён другим администратором. Обновите страницу и повторите изменение'), { status: 409 })
      }
      const changesDeliveryAmount = (data.deliveryPrice !== undefined && data.deliveryPrice !== previous.deliveryPrice) ||
        (data.deliveryTariffCode !== undefined && data.deliveryTariffCode !== previous.deliveryTariffCode) ||
        (data.deliveryPickupPoint !== undefined && data.deliveryPickupPoint !== previous.deliveryPickupPoint)
      const finalized = ['CANCELLED', 'RETURNED', 'SHIPPED', 'DELIVERED'].includes(previous.status)
      const financialLocked = Boolean(previous.paymentId || previous.paymentLinkId || previous.paymentUrl || ['PAID', 'APPROVED', 'SUCCESS', 'SUCCEEDED', 'COMPLETED'].includes(String(previous.paymentStatus || '').toUpperCase()) || (previous.paymentStatus === 'CASH_ON_DELIVERY' && ['SHIPPED', 'DELIVERED', 'RETURNED'].includes(previous.status)))
      if (changesDeliveryAmount && (financialLocked || previous.cdekOrderUuid || finalized)) {
        throw Object.assign(new Error('Стоимость доставки нельзя менять после создания счёта, оплаты или отправки'), { status: 409 })
      }
      if (previous.cdekOrderUuid && ['customerName', 'customerEmail', 'customerPhone', 'shippingAddress', 'deliveryTariffCode', 'deliveryTariffName', 'deliveryCity', 'deliveryPickupPoint', 'deliveryPickupName'].some(field => data[field] !== undefined && data[field] !== previous[field])) {
        throw Object.assign(new Error('Данные доставки уже переданы в СДЭК. Измените их сначала в СДЭК'), { status: 409 })
      }
      if (data.customerPhone && data.customerPhone !== previous.customerPhone) {
        data.customerPhone = normalizeRussianPhone(data.customerPhone) || data.customerPhone
      }
      if (wantsItems) {
        if (['CANCELLED', 'RETURNED'].includes(previous.status)) {
          throw Object.assign(new Error('Состав отменённого или возвращённого заказа менять нельзя'), { status: 409 })
        }
        if (req.body.items.some(item => !item || typeof item !== 'object' || Array.isArray(item) || item.productId == null || item.quantity == null || item.price == null || item.productId === '' || item.quantity === '' || item.price === '')) {
          throw Object.assign(new Error('Некорректный состав заказа'), { status: 400 })
        }
        const nextItems = req.body.items.map(item => ({
          id: item.id == null ? null : Number(item.id),
          productId: Number(item.productId),
          quantity: Number(item.quantity),
          price: Number(item.price),
          dosage: item.dosage ? String(item.dosage).trim() : null
        }))
        if (nextItems.some(item => (item.id !== null && (!Number.isInteger(item.id) || item.id <= 0)) || !Number.isInteger(item.productId) || item.productId <= 0 || !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.price) || item.price < 0 || Math.abs(Math.round(item.price * 100) - item.price * 100) > 1e-6 || (item.dosage && item.dosage.length > 200))) {
          throw Object.assign(new Error('Проверьте товары, количество и цены'), { status: 400 })
        }
        const previousById = new Map(previous.items.map(item => [item.id, item]))
        const providedIds = nextItems.filter(item => item.id !== null).map(item => item.id)
        if (new Set(providedIds).size !== providedIds.length) {
          throw Object.assign(new Error('Одна позиция указана дважды'), { status: 400 })
        }
        if (providedIds.some(id => !previousById.has(id))) {
          throw Object.assign(new Error('Состав заказа уже изменился. Обновите страницу перед сохранением'), { status: 409 })
        }
        const productIds = [...new Set(nextItems.map(item => item.productId))]
        const products = await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true } })
        if (products.length !== productIds.length) throw Object.assign(new Error('Один из товаров не найден'), { status: 400 })
        for (const item of nextItems) {
          const old = item.id === null ? null : previousById.get(item.id)
          const sameVariant = old && old.productId === item.productId && old.dosage === item.dosage
          const oldDeducted = old ? (old.stockDeductedQuantity < 0 ? old.quantity : old.stockDeductedQuantity) : 0
          item.stockDeductedQuantity = previous.paymentStatus === 'PAID'
            ? item.quantity : (sameVariant ? Math.min(item.quantity, oldDeducted) : 0)
          item.dosageStockDeducted = previous.paymentStatus === 'PAID' && item.dosage
            ? item.quantity
            : (sameVariant && item.dosage ? Math.min(item.quantity, Math.max(0, old.dosageStockDeducted || 0)) : 0)
        }
        await applyOrderStockChanges(tx, [
          ...previous.items.map(item => ({ productId: item.productId, dosage: item.dosage, quantity: item.stockDeductedQuantity < 0 ? item.quantity : item.stockDeductedQuantity, variantQuantity: Math.max(0, item.dosageStockDeducted || 0) })),
          ...nextItems.map(item => ({ productId: item.productId, dosage: item.dosage, quantity: -item.stockDeductedQuantity, variantQuantity: -item.dosageStockDeducted }))
        ])
        await tx.orderItem.deleteMany({ where: { orderId } })
        await tx.orderItem.createMany({ data: nextItems.map(({ id, ...item }) => {
          const oldItem = id === null ? null : previousById.get(id)
          const sameProduct = oldItem?.productId === item.productId
          const changed = !oldItem || oldItem.productId !== item.productId || oldItem.dosage !== item.dosage || oldItem.quantity !== item.quantity || Math.round(oldItem.price * 100) !== Math.round(item.price * 100)
          return {
            ...item,
            orderId,
            adminAddedAt: sameProduct ? oldItem.adminAddedAt : new Date(),
            adminAddedById: sameProduct ? oldItem.adminAddedById : req.user.id,
            adminUnbilled: Boolean(oldItem?.adminUnbilled || (financialLocked && changed))
          }
        }) })
        const nextTariffCode = data.deliveryTariffCode !== undefined ? data.deliveryTariffCode : previous.deliveryTariffCode
        const nextPickupPoint = data.deliveryPickupPoint !== undefined ? data.deliveryPickupPoint : previous.deliveryPickupPoint
        const promoCode = previous.promoCodeId
          ? await tx.promoCode.findUnique({ where: { id: previous.promoCodeId } })
          : null
        data.discountAmount = calculateEditedOrderDiscount({
          previousItems: previous.items,
          nextItems,
          previousDiscountAmount: previous.discountAmount,
          partnerBonusAmount: previous.partnerBonusAmount,
          userPointsUsed: previous.userPointsUsed,
          promoCode
        })
        const amounts = calculateOrderEditAmounts({
          items: nextItems,
          deliveryPrice: data.deliveryPrice ?? previous.deliveryPrice,
          deliveryTariffCode: nextTariffCode,
          deliveryPickupPoint: nextPickupPoint,
          discountAmount: data.discountAmount,
          financialLocked,
          previousTotal: previous.total,
          previousUnbilledAdjustment: previous.unbilledAdjustment
        })
        if (!amounts) throw Object.assign(new Error('Скидка и списанные баллы превышают новую стоимость заказа'), { status: 400 })
        data.total = amounts.total
        data.unbilledAdjustment = amounts.unbilledAdjustment
        if (!financialLocked) data.paymentAmount = amounts.paymentAmount
      } else if (changesDeliveryAmount) {
        const subtotal = previous.items.reduce((sum, item) => sum + item.quantity * item.price, 0)
        const nextTariffCode = data.deliveryTariffCode !== undefined ? data.deliveryTariffCode : previous.deliveryTariffCode
        const nextPickupPoint = data.deliveryPickupPoint !== undefined ? data.deliveryPickupPoint : previous.deliveryPickupPoint
        const siteDelivery = nextTariffCode || nextPickupPoint ? 0 : (data.deliveryPrice ?? previous.deliveryPrice ?? 0)
        if (subtotal + siteDelivery < Number(previous.discountAmount || 0)) throw Object.assign(new Error('Скидка и списанные баллы превышают новую стоимость заказа'), { status: 400 })
        data.total = Math.round(Math.max(0, subtotal + siteDelivery - Number(previous.discountAmount || 0)) * 100) / 100
        data.paymentAmount = data.total
      }
      if (previous.origin === 'ADMIN_MANUAL' && Number(data.total ?? previous.total) === 0 && !String(data.notes ?? previous.notes ?? '').trim()) {
        throw Object.assign(new Error('Укажите, почему сумма ручного заказа составляет 0 ₽'), { status: 400 })
      }
      if (wantsItems) data.editVersion = { increment: 1 }
      const updated = await tx.order.update({ where: { id: orderId }, data, include: { items: { include: { product: { select: { title: true, image: true } } } } } })
      if (wantsItems) {
        await tx.orderEditLog.create({
          data: {
            orderId,
            adminId: req.user.id,
            beforeJson: JSON.stringify({ total: previous.total, discountAmount: previous.discountAmount, paymentAmount: previous.paymentAmount, unbilledAdjustment: previous.unbilledAdjustment, items: previous.items.map(({ id, productId, dosage, quantity, price, adminAddedById, adminUnbilled }) => ({ id, productId, dosage, quantity, price, adminAddedById, adminUnbilled })) }),
            afterJson: JSON.stringify({ total: updated.total, discountAmount: updated.discountAmount, paymentAmount: updated.paymentAmount, unbilledAdjustment: updated.unbilledAdjustment, items: updated.items.map(({ id, productId, dosage, quantity, price, adminAddedById, adminUnbilled }) => ({ id, productId, dosage, quantity, price, adminAddedById, adminUnbilled })) })
          }
        })
        await syncPartnerCommissionForOrder(tx, updated.id)
      }
      if (previous.paymentStatus === 'PAID' && (wantsItems || changesDeliveryAmount)) {
        await syncOrderCashback(tx, orderId, { createdById: req.user.id })
      }
      return updated
    })

    res.json({ order })
  } catch (error) {
    next(error)
  }
})

router.delete('/orders/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const orderId = parseInt(req.params.id)

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true }
    })

    if (!order) {
      return res.status(404).json({ error: 'Заказ не найден' })
    }

    if (order.status !== 'CANCELLED') {
      return res.status(400).json({ error: 'Удалять можно только отменённые заказы' })
    }

    await prisma.$transaction(async (tx) => {
      await tx.partnerCommission.deleteMany({
        where: { orderId }
      })
      await tx.orderItem.deleteMany({
        where: { orderId }
      })
      await tx.order.delete({
        where: { id: orderId }
      })
    })

    res.json({ message: 'Заказ удалён' })
  } catch (error) {
    next(error)
  }
})

router.get('/products', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { active, limit = 100, offset = 0, q = '' } = req.query
    const search = String(q || '').trim()

    const where = {}
    if (active !== undefined) {
      where.active = active === 'true'
    }
    let unicodeMatches = null

    if (search && needsUnicodeSearch(search)) {
      const query = normalizeSearchText(search)
      const numericId = Number.parseInt(search, 10)
      const numericPrice = Number.parseFloat(search.replace(',', '.'))
      const isHiddenSearch = ['скрыт', 'hidden', 'inactive', 'неактив'].some(token => query.includes(token))
      const isActiveSearch = !isHiddenSearch && ['актив', 'active', 'видим', 'visible'].some(token => query.includes(token))
      const candidates = await prisma.product.findMany({
        where,
        select: {
          id: true, title: true, slug: true, sku: true, country: true,
          stock: true, weight: true, price: true, active: true,
          categories: { select: { name: true, slug: true } }
        },
        orderBy: [{ active: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
      })
      unicodeMatches = candidates.filter(product =>
        product.id === numericId || product.stock === numericId || product.weight === numericId ||
        product.price === numericPrice ||
        (isActiveSearch && product.active) || (isHiddenSearch && !product.active) ||
        matchesAnySearchText(query, [
          product.title, product.slug, product.sku, product.country,
          ...product.categories.flatMap(category => [category.name, category.slug])
        ])
      ).map(product => product.id)
      where.id = { in: unicodeMatches.slice(Number(offset), Number(offset) + Number(limit)) }
    } else if (search) {
      const numericId = Number.parseInt(search, 10)
      const numericPrice = Number.parseFloat(search.replace(',', '.'))
      const normalizedSearch = search.toLowerCase()
      const isHiddenSearch = ['скрыт', 'hidden', 'inactive', 'неактив'].some(token => normalizedSearch.includes(token))
      const isActiveSearch = !isHiddenSearch && ['актив', 'active', 'видим', 'visible'].some(token => normalizedSearch.includes(token))

      where.OR = [
        ...(Number.isFinite(numericId) ? [{ id: numericId }, { stock: numericId }, { weight: numericId }] : []),
        ...(Number.isFinite(numericPrice) ? [{ price: numericPrice }] : []),
        { title: { contains: search } },
        { slug: { contains: search } },
        { sku: { contains: search } },
        { country: { contains: search } },
        { categories: { some: { name: { contains: search } } } },
        { categories: { some: { slug: { contains: search } } } },
        ...(isActiveSearch ? [{ active: true }] : []),
        ...(isHiddenSearch ? [{ active: false }] : [])
      ]
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          categories: { select: { id: true, name: true, slug: true } }
        },
        take: unicodeMatches ? undefined : parseInt(limit),
        skip: unicodeMatches ? undefined : parseInt(offset),
        orderBy: [{ active: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
      }),
      unicodeMatches ? Promise.resolve(unicodeMatches.length) : prisma.product.count({ where })
    ])

    const parsedProducts = products.map(p => ({
      ...p,
      specs: p.specs ? JSON.parse(p.specs) : {},
      images: parseImagesField(p.images)
    }))

    res.json({ products: parsedProducts, total })
  } catch (error) {
    next(error)
  }
})

router.post('/products/stock-adjustments', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { mode, entries } = parseStockAdjustmentRequest(req.body)
    const changes = await prisma.$transaction(tx => applyStockAdjustments(tx, { mode, entries }))
    res.json({ changes })
  } catch (error) {
    if (error.status === 409 && error.productId) {
      const current = await prisma.product.findUnique({ where: { id: error.productId }, select: { stock: true, specs: true } })
      let currentStock = current?.stock ?? null
      if (error.dosage && current) {
        try {
          const variant = JSON.parse(current.specs || '{}').dosages?.find(item => String(item?.dosage || '').trim() === error.dosage)
          currentStock = Number.isInteger(variant?.quantity) ? variant.quantity : null
        } catch { currentStock = null }
      }
      return res.status(409).json({ error: error.message, productId: error.productId, dosage: error.dosage || null, currentStock })
    }
    next(error)
  }
})

router.get('/products/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        categories: { select: { id: true, name: true, slug: true } },
        recommendationsFrom: { orderBy: [{ placement: 'asc' }, { position: 'asc' }] }
      }
    })

    if (!product) {
      return res.status(404).json({ error: 'Товар не найден' })
    }

    const parsedProduct = {
      ...product,
      productRecommendationIds: product.recommendationsFrom.filter(item => item.placement === 'PRODUCT').map(item => item.targetProductId),
      cartRecommendationIds: product.recommendationsFrom.filter(item => item.placement === 'CART').map(item => item.targetProductId),
      recommendationsFrom: undefined,
      specs: product.specs ? JSON.parse(product.specs) : {},
      images: parseImagesField(product.images)
    }

    res.json({ product: parsedProduct })
  } catch (error) {
    next(error)
  }
})

router.delete('/products/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const productId = parseInt(req.params.id, 10)
    const result = await deleteProductForAdmin(prisma, productId)
    res.json(result)
  } catch (error) {
    next(error)
  }
})

export default router
