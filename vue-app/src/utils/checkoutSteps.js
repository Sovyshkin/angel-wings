// Readiness is cumulative: a later valid field cannot compensate for an earlier error.
export function checkoutReadiness(validity) {
  const completed = []
  let previous = true
  for (const valid of validity) { previous = previous && Boolean(valid); completed.push(previous) }
  return { completed, progress: completed.filter(Boolean).length * 25, firstInvalid: completed.indexOf(false) + 1 || null }
}
export function canOpenCheckoutStep(step, furthest, completed) {
  return Number.isInteger(step) && step >= 1 && step <= 4 && step <= furthest && completed.slice(0,step-1).every(Boolean)
}

export function prefillCheckoutContacts(current, source, edited) {
  const next = { ...current }
  for (const field of ['name', 'phone', 'email']) {
    if (!edited.has(field)) next[field] = source[field] || ''
  }
  return next
}
