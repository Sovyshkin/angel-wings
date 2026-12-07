import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { POINTS_CAMPAIGN_KEY, expireDuePointsCampaignOffers } from '../src/services/pointsCampaign.js'

const db = new PrismaClient()
try {
  const offers = await db.pointCampaignOffer.findMany({
    where: { campaignKey: POINTS_CAMPAIGN_KEY },
    select: { claimedAt: true, expiredAt: true, remainingPoints: true }
  })
  console.log(JSON.stringify({
    campaignKey: POINTS_CAMPAIGN_KEY,
    offers: offers.length,
    unclaimed: offers.filter(offer => !offer.claimedAt).length,
    pendingClosure: offers.filter(offer => offer.claimedAt && !offer.expiredAt).length,
    unusedPoints: offers.filter(offer => offer.claimedAt && !offer.expiredAt).reduce((sum, offer) => sum + Math.max(0, offer.remainingPoints), 0)
  }, null, 2))
  if (process.argv.includes('--apply')) {
    const closed = await expireDuePointsCampaignOffers(db, new Date(), { campaignKey: POINTS_CAMPAIGN_KEY })
    console.log(`Обработано предложений: ${closed}. Другие акции и баллы не затронуты.`)
  } else console.log('Только проверка. Для аннулирования неиспользованных остатков: npm run points:campaign-close -- --apply')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally { await db.$disconnect() }
