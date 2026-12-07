// This is the completed universal mailing, not all grants of 4,000 points.
export const CLOSED_POINTS_CAMPAIGN_KEYS = Object.freeze(['points-4000-2026-10-30'])
export const isClosedPointsCampaign = key => CLOSED_POINTS_CAMPAIGN_KEYS.includes(key)
