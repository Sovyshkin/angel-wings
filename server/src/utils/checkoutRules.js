// Shared by the order transaction and all three checkout previews.
export function calculateOffers(rules, items, amount, hasPromo = false) {
  const cents = Math.max(0, Math.round(amount * 100))
  const result = { gifts: [], discount: 0, unavailable: [], discounts: [] }
  if (!items.some(i => Number(i.price) > 0 && i.quantity > 0)) return result
  const used = new Map()
  const key = (id, dosage) => JSON.stringify([id, dosage || ''])
  function consume(id, dosage, count) {
    for (const k of [id, key(id, dosage)]) used.set(k, (used.get(k) || 0) + Number(count))
  }
  for (const i of items) consume(Number(i.productId ?? i.id), i.selectedDosage ?? i.dosage, i.quantity)
  const eligible = rules.filter(r => {
    if (Math.round(r.minAmount * 100) > cents || (!r.stackable && hasPromo)) return false
    if (r.requiredId && !items.some(i => Number(i.productId ?? i.id) === r.requiredId && i.price > 0)) return false
    if (r.kind !== 'gift') return cents > 0
    const p = r.product
    if (items.some(i => Number(i.productId ?? i.id) === r.productId && !Number(i.price) && (i.dosage || '') === r.dosage)) return false
    if (!p || p.stock <= (used.get(p.id) || 0) || p.variantStock <= (used.get(key(p.id, r.dosage)) || 0)) {
      result.unavailable.push(r.name)
      return false
    }
    return true
  })
  // Newest exclusive offer wins. A promo code takes priority over exclusives.
  const exclusive = eligible.find(r => !r.stackable)
  let discount = 0
  for (const r of exclusive ? [exclusive] : eligible) {
    if (r.kind === 'gift') {
      const p = r.product
      if (p.stock <= (used.get(p.id) || 0) || p.variantStock <= (used.get(key(p.id, r.dosage)) || 0)) continue
      consume(p.id, r.dosage, 1)
      result.gifts.push({ ...p, dosage: r.dosage, ruleId: r.id, name: r.name })
    } else {
      const value = Math.min(cents - discount, Math.round(r.kind === 'percent' ? cents * r.value / 100 : r.value * 100))
      if (value > 0) result.discounts.push({ name: r.name, amount: value / 100 })
      discount += value
    }
  }
  result.discount = discount / 100
  return result
}

export function offerSummary(result) {
  return { discount: result.discount, gifts: result.gifts.map(g => [g.id, g.dosage]) }
}
