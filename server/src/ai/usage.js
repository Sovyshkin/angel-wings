import { randomUUID } from 'node:crypto'
import { aiError } from './providers.js'

export function estimateTokens(items) {
  return items.reduce((total, item) => total + Buffer.byteLength(item) + 32, 256)
}

export async function reserveUsage(db, ownerId, operation, provider, model, costMicros) {
  const now = new Date()
  const startOfDay = new Date(now.toISOString().slice(0, 10) + 'T00:00:00Z')
  const minute = new Date(now.getTime() - 60_000)
  const dailyLimit = Number(process.env.AW_AI_DAILY_USD ?? 2)
  const minuteLimit = Number(process.env.AW_AI_CALLS_PER_MINUTE ?? 12)
  if (!Number.isFinite(dailyLimit) || dailyLimit <= 0 || dailyLimit > 1000 ||
      !Number.isInteger(minuteLimit) || minuteLimit < 1 || minuteLimit > 300) {
    throw aiError(503, 'Проверьте серверные лимиты AI')
  }

  const id = randomUUID()
  const inserted = await db.$executeRaw`
    INSERT INTO ai_usage (id, ownerId, operation, provider, model, status, costMicros, createdAt)
    SELECT ${id}, ${ownerId}, ${operation}, ${provider}, ${model}, 'RESERVED', ${costMicros}, ${now}
    WHERE COALESCE((SELECT SUM(costMicros) FROM ai_usage WHERE createdAt >= ${startOfDay}), 0)
          + ${costMicros} <= ${Math.floor(dailyLimit * 1_000_000)}
      AND (SELECT COUNT(*) FROM ai_usage WHERE ownerId = ${ownerId} AND createdAt >= ${minute}) < ${minuteLimit}
  `
  if (!inserted) throw aiError(429, 'Достигнут лимит запросов или дневной бюджет Angel Wings AI')
  return id
}

export async function finalizeUsage(db, id, usage, durationMs) {
  if (!id) return
  const received = usage && ['costMicros', 'inputTokens', 'outputTokens']
    .every(field => Number.isSafeInteger(usage[field]) && usage[field] >= 0)
  await db.aiUsage.update({
    where: { id },
    data: { status: received ? 'REPORTED' : 'UNREPORTED', durationMs, ...(received ? usage : {}) }
  })
}
