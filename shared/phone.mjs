export function phoneDigits(value) {
  return String(value ?? '').replace(/\D/g, '')
}

export function normalizeRussianPhone(value) {
  const raw = String(value ?? '').trim()
  const digits = phoneDigits(raw)
  if (digits.length === 11 && (digits.startsWith('7') || (!raw.startsWith('+') && digits.startsWith('8')))) {
    return `+7${digits.slice(1)}`
  }
  if (!raw.startsWith('+') && digits.length === 10 && /^[3489]/.test(digits)) return `+7${digits}`
  return null
}

export function subscriberDigits(value) {
  const raw = String(value ?? '').trim()
  const digits = phoneDigits(raw)
  const hasPrefix = raw.startsWith('+7') || (digits.length !== 10 && /^[78]/.test(digits))
  return (hasPrefix ? digits.slice(1) : digits).slice(0, 10)
}

export function formatRussianPhone(value) {
  const rawDigits = phoneDigits(value)
  if (!rawDigits) return ''
  const digits = subscriberDigits(value)
  if (!digits) return '+7'
  let formatted = `+7 (${digits.slice(0, 3)}`
  if (digits.length > 3) formatted += `) ${digits.slice(3, 6)}`
  if (digits.length > 6) formatted += `-${digits.slice(6, 8)}`
  if (digits.length > 8) formatted += `-${digits.slice(8, 10)}`
  return formatted
}

function caretAfterDigits(formatted, count) {
  if (!formatted) return 0
  if (!count) return 2
  let seen = 0
  for (let index = 2; index < formatted.length; index++) {
    if (/\d/.test(formatted[index]) && ++seen === count) return index + 1
  }
  return formatted.length
}

export function maskPhoneInput(raw, caret, inputType = '', previous = '') {
  let digits = subscriberDigits(raw)
  // Interpret the prefix using the full number, including when a pasted
  // ten-digit number starts with an area code such as 812.
  const digitsBeforeCaret = phoneDigits(raw.slice(0, caret)).length
  const prefixLength = phoneDigits(raw).length - digits.length
  let beforeCaret = Math.max(0, digitsBeforeCaret - Math.min(1, prefixLength))
  const previousDigits = subscriberDigits(previous)
  if (digits === previousDigits && inputType === 'deleteContentBackward' && beforeCaret > 0) {
    digits = digits.slice(0, beforeCaret - 1) + digits.slice(beforeCaret)
    beforeCaret--
  } else if (digits === previousDigits && inputType === 'deleteContentForward' && beforeCaret < digits.length) {
    digits = digits.slice(0, beforeCaret) + digits.slice(beforeCaret + 1)
  }
  const formatted = formatRussianPhone(digits ? `+7${digits}` : phoneDigits(raw) ? '+7' : '')
  return { value: formatted, caret: caretAfterDigits(formatted, beforeCaret) }
}

