export function normalizePointValidityDays(value) {
  if (value === undefined || value === null) return null
  const days = Number(value)
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw Object.assign(new Error('Срок действия баллов: укажите целое число от 1 до 365 дней'), { status: 400 })
  }
  return days
}
