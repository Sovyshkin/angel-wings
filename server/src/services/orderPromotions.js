import { randomUUID } from 'node:crypto'
import { DECEMBER_GIFT } from './decemberGift.js'
import { applyOrderStockChanges } from '../utils/orderStock.js'
import { calculateOffers, offerSummary } from '../utils/checkoutRules.js'

const common = { enabled: true, stackable: true, requiredId: null, kind: 'gift', value: 0, endsAt: DECEMBER_GIFT.endsAt }
const defaults = [
  { ...common, id: 'gel', name: 'Гепагель в подарок', productId: 179, dosage: '50 мл', minAmount: 15000, startsAt: '2026-12-11T21:00:00.000Z' },
  { ...common, id: 'needles', name: 'Иглы в подарок', productId: 169, dosage: '', minAmount: 0, startsAt: DECEMBER_GIFT.startsAt }
]
const invalid = message => { throw Object.assign(new Error(message), { status: 400 }) }
function variants(p) {
  try {
    const rows = JSON.parse(p.specs || '{}').dosages || []
    return rows.map(v => ({ dosage: String(v.dosage).trim(), quantity: Number(v.quantity) }))
  } catch { return null }
}

export async function listRules(db) {
  const tables = await db.$queryRaw`SELECT name FROM sqlite_master WHERE type='table' AND name='order_promotions'`
  if (!tables.length) return defaults
  const rows = await db.$queryRaw`SELECT config FROM order_promotions ORDER BY rowid DESC`
  const saved = rows.map(row => JSON.parse(row.config))
  return [...saved.filter(r => !defaults.some(d => d.id === r.id)), ...defaults.map(d => saved.find(r => r.id === d.id) || d)]
}

export async function adminOffers(db) {
  const products = await db.product.findMany({ select: { id: true, title: true, specs: true, active: true, stock: true }, orderBy: { title: 'asc' } })
  return { rules: await listRules(db), products: products.map(({ specs, ...p }) => ({ ...p, variants: variants({ specs }) })) }
}

export async function saveRule(db, input, id) {
  const name = String(input.name || '').trim()
  const { kind, enabled, stackable, minAmount, startsAt, endsAt } = input
  const value = kind === 'gift' ? 0 : input.value
  const productId = kind === 'gift' ? input.productId : null
  const dosage = productId ? String(input.dosage || '').trim() : ''
  const requiredId = input.requiredId ?? null
  const money = n => Number.isFinite(n) && n >= 0 && n <= 1e9 && Number(n.toFixed(2)) === n
  if (!name || name.length > 120 || !['gift','percent','fixed'].includes(kind) || typeof enabled !== 'boolean' || typeof stackable !== 'boolean') invalid('Проверьте название и тип акции')
  if (!money(minAmount) || !money(value) || (kind !== 'gift' && !value) || (kind === 'percent' && value > 100)) invalid('Проверьте порог и размер скидки')
  if (!(Date.parse(startsAt) < Date.parse(endsAt))) invalid('Окончание должно быть позже начала')
  if (id && !(await listRules(db)).some(r => r.id === id)) invalid('Акция не найдена')
  if (enabled && requiredId !== null && (!Number.isSafeInteger(requiredId) || !await db.product.findFirst({ where: { id: requiredId, active: true } }))) invalid('Проверьте обязательный товар')
  if (kind === 'gift' && enabled) {
    const p = Number.isSafeInteger(productId) && await db.product.findUnique({ where: { id: productId } })
    const options = p && variants(p)
    if (!p?.active || !options || (options.length ? options.filter(v => v.dosage === dosage).length !== 1 : dosage)) invalid('Выберите доступный товар и его вариант')
  }
  const rule = { id: id || randomUUID(), name, kind, enabled, stackable, minAmount, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), value, productId, dosage, requiredId }
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS order_promotions (id TEXT PRIMARY KEY, config TEXT NOT NULL)`
  await db.$executeRaw`INSERT INTO order_promotions (id, config) VALUES (${rule.id}, ${JSON.stringify(rule)}) ON CONFLICT(id) DO UPDATE SET config=excluded.config`
  return rule
}

export async function checkoutOffers(db, now = new Date()) {
  const all = (await listRules(db)).filter(r => r.enabled)
  const active = all.filter(r => Date.parse(r.startsAt) <= +now && +now < Date.parse(r.endsAt))
  const ids = active.filter(r => r.kind === 'gift').map(r => r.productId)
  const products = ids.length ? await db.product.findMany({ where: { id: { in: ids }, active: true } }) : []
  const rules = active.map(r => {
    if (r.kind !== 'gift') return r
    const p = products.find(p => p.id === r.productId)
    const originalTitle = r.id === 'needles' && r.productId === 169 ? 'Иглы для шприц-ручек'
      : r.id === 'gel' && r.productId === 179 ? 'Гепагель' : null
    const options = p && (!originalTitle || p.title === originalTitle) && variants(p)
    const variantStock = options?.length ? options.find(v => v.dosage === r.dosage)?.quantity : !r.dosage && options ? p.stock : null
    const product = Number.isSafeInteger(variantStock) ? { id: p.id, title: p.title, stock: p.stock, variantStock, image: p.image, weight: Math.max(0, p.weight), quantity: 1, price: 0 } : null
    return { ...r, product }
  })
  const next = all.flatMap(r => [r.startsAt, r.endsAt]).filter(t => Date.parse(t) > +now).sort()[0]
  const needles = rules.find(r => r.id === 'needles' && r.productId === 169 && r.minAmount === 0 && !r.requiredId)
  return { rules, serverNow: now.toISOString(), next, state: needles ? 'active' : 'ended', product: needles?.product || null, endsAt: needles?.endsAt }
}

export async function claimOffers(tx, items, amount, hasPromo, body) {
  const { rules } = await checkoutOffers(tx)
  const result = calculateOffers(rules, items, amount, hasPromo)
  const expected = body.expectedOffers
  if ((expected && (expected.discount !== result.discount || JSON.stringify(expected.gifts) !== JSON.stringify(offerSummary(result).gifts))) ||
      (body.expectedPromotionGift && !result.gifts.some(g => g.id === 169))) {
    throw Object.assign(new Error('Подарок или скидка изменились. Обновите корзину и проверьте заказ.'), { status: 409 })
  }
  const gifts = result.gifts.map(g => ({ productId: g.id, dosage: g.dosage || null, quantity: 1, price: 0, stockDeductedQuantity: 1, dosageStockDeducted: g.dosage ? 1 : 0 }))
  await applyOrderStockChanges(tx, gifts.map(g => ({ ...g, quantity: -1 })))
  return { gifts, discount: result.discount }
}
