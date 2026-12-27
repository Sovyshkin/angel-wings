import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import dns from 'node:dns'
import { PrismaClient } from '@prisma/client'
import authRoutes from './routes/auth.js'
import productRoutes from './routes/products.js'
import categoryRoutes from './routes/categories.js'
import orderRoutes from './routes/orders.js'
import paymentRoutes from './routes/payment.js'
import adminRoutes from './routes/admin.js'
import adminRolesRoutes from './routes/adminRoles.js'
import adminAiRoutes from './routes/adminAi.js'
import partnerRoutes from './routes/partner.js'
import partnerApplicationsRoutes from './routes/partnerApplications.js'
import partnerCabinetRoutes from './routes/partnerCabinet.js'
import deliveryRoutes from './routes/delivery.js'
import analyticsRoutes from './routes/analytics.js'
import dealerRoutes from './routes/dealers.js'
import adminDealerRoutes from './routes/adminDealers.js'
import pointsRoutes from './routes/points.js'
import pointsCampaignRoutes from './routes/pointsCampaign.js'
import marketingNoticesRoutes from './routes/marketingNotices.js'
import adminPointsCampaignsRoutes from './routes/adminPointsCampaigns.js'
import { startCustomCampaignWorker } from './services/customPointsCampaign.js'
import { startMarketingCampaignWorker } from './services/marketingCampaign.js'
import { startGiveawayTicketEmailWorker } from './services/giveawayTicketEmail.js'
import adminPointsRoutes from './routes/adminPoints.js'
import contactRequestsRoutes from './routes/contactRequests.js'
import adminContactRequestsRoutes from './routes/adminContactRequests.js'
import forumRoutes from './routes/forum.js'
import consultationRoutes from './routes/consultations.js'
import adminConsultationRoutes from './routes/adminConsultations.js'
import blogRoutes from './routes/blog.js'
import { recoveryRouter, adminRecoveryRouter } from './routes/recovery.js'
import { startRecoveryWorker } from './services/recovery.js'
import { startCdekRegistrationWorker } from './services/cdekRegistrationWorker.js'
import { errorHandler } from './middleware/errorHandler.js'
import { uploadDir } from './utils/fileUpload.js'
import { expireDuePointsCampaignOffers, POINTS_CAMPAIGN_KEY } from './services/pointsCampaign.js'

dotenv.config()

// Prefer IPv4 on servers where IPv6 routing is broken.
try {
  dns.setDefaultResultOrder('ipv4first')
  console.log('[NETWORK] DNS default result order set to ipv4first')
} catch (error) {
  console.warn('[NETWORK] Failed to set DNS default result order:', error?.message || error)
}

const app = express()
const prisma = new PrismaClient()

// Reconcile the completed universal campaign before accepting new requests.
try {
  const expired = await expireDuePointsCampaignOffers(prisma, new Date(), { campaignKey: POINTS_CAMPAIGN_KEY })
  if (expired) console.log('[POINTS_CAMPAIGN] closed legacy campaign offers:', expired)
} catch (error) {
  // Claim/spend guards still block these points if reconciliation needs retrying.
  console.error('[POINTS_CAMPAIGN] legacy closure failed; retry via points:campaign-close:', error.message)
}

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))
app.use('/uploads', express.static(uploadDir, {
  maxAge: '30d',
  immutable: true,
  etag: true,
  lastModified: true,
  setHeaders: res => res.setHeader('X-Content-Type-Options', 'nosniff')
}))

app.use('/api/auth', authRoutes)
app.use('/api/products', productRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/payment', paymentRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/admin/analytics', analyticsRoutes)
app.use('/api/admin/partners', partnerRoutes)
app.use('/api/admin/dealers', adminDealerRoutes)
app.use('/api/admin/points', adminPointsRoutes)
app.use('/api/admin/points-campaigns', adminPointsCampaignsRoutes)
app.use('/api/admin/contact-requests', adminContactRequestsRoutes)
app.use('/api/admin/roles', adminRolesRoutes)
app.use('/api/admin/ai', adminAiRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/partner-applications', partnerApplicationsRoutes)
app.use('/api/contact-requests', contactRequestsRoutes)
app.use('/api/forum', forumRoutes)
app.use('/api/partner', partnerCabinetRoutes)
app.use('/api/consultations', consultationRoutes)
app.use('/api/blog', blogRoutes)
app.use('/api/admin/consultations', adminConsultationRoutes)
app.use('/api/delivery', deliveryRoutes)
app.use('/api/dealers', dealerRoutes)
app.use('/api/points', pointsRoutes)
app.use('/api/points/campaign', pointsCampaignRoutes)
app.use('/api/marketing-notices', marketingNoticesRoutes)
app.use('/api/recovery', recoveryRouter)
app.use('/api/admin/recovery', adminRecoveryRouter)

app.use(errorHandler)

const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
  startRecoveryWorker()
  startCdekRegistrationWorker(prisma)
  startCustomCampaignWorker(prisma)
  startMarketingCampaignWorker(prisma)
  startGiveawayTicketEmailWorker(prisma)
})
