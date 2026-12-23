export { formatRussianPhone, maskPhoneInput, subscriberDigits } from '../../../shared/phone.mjs'

const emailDomains = ['mail.ru', 'gmail.com', 'yandex.ru', 'bk.ru', 'list.ru', 'inbox.ru', 'outlook.com']
const commonEmailTypos = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.con': 'gmail.com', 'yadnex.ru': 'yandex.ru', 'yandex.r': 'yandex.ru', 'mail.r': 'mail.ru' }

export function normalizeEmailInput(value) {
  const cleaned = String(value ?? '').replace(/[\s\u00a0]+/g, '').replace(/[＠﹫]/g, '@').replace(/[．。]/g, '.')
  const at = cleaned.indexOf('@')
  return at < 0 ? cleaned : `${cleaned.slice(0, at)}@${cleaned.slice(at + 1).toLowerCase()}`
}

export function emailSuggestions(value) {
  const email = normalizeEmailInput(value)
  const at = email.indexOf('@')
  if (at <= 0 || email.indexOf('@', at + 1) !== -1) return []
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (emailDomains.includes(domain)) return []
  const candidates = domain ? emailDomains.filter(item => item.startsWith(domain)) : emailDomains.slice(0, 4)
  if (!candidates.length && commonEmailTypos[domain]) candidates.push(commonEmailTypos[domain])
  return candidates.slice(0, 3).map(item => `${local}@${item}`)
}
