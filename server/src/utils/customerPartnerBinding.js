import { isRetiredPartner } from './promoEligibility.js'

export async function customerPartnerBinding(db, user) {
  if (!user || user.partnerBindingDisabled) return { partnerId: null, blocked: Boolean(user?.partnerBindingDisabled) }

  const binding = await db.partnerUser.findUnique({
    where: { userId: user.id },
    select: { partnerId: true }
  })
  const historicalOrder = binding ? null : await db.order.findFirst({
    where: {
      partnerId: { not: null },
      OR: [{ userId: user.id }, { customerEmail: user.email }, ...(user.phone ? [{ customerPhone: user.phone }] : [])]
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { partnerId: true }
  })
  const partnerId = binding?.partnerId ?? historicalOrder?.partnerId ?? null
  const blocked = partnerId !== null && await isRetiredPartner(db, partnerId)
  return { partnerId: blocked ? null : partnerId, blocked }
}
