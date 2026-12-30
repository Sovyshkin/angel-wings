import sanitizeHtml from 'sanitize-html'
import { checkoutOffers } from '../services/orderPromotions.js'
import { activeOrderCashback } from '../utils/orderCashback.js'
import { normalizeSearchText } from '../utils/searchText.js'
import { publicProductSpecs } from '../utils/publicProduct.js'
import { redactContactDetails } from './knowledge.js'

const publicCatalog = { active: true }
const normalize = text => normalizeSearchText(text).replace(/[^\p{L}\d]+/gu, ' ').trim()
const plain = text => redactContactDetails(sanitizeHtml(String(text ?? ''), { allowedTags: [], allowedAttributes: {} }))
  .replace(/\s+/g, ' ').trim()
const mentions = (query, name) => name && ` ${query} `.includes(` ${name} `)
const budgetPattern = /(?:^|\s)(до|бюджет(?:ом)?(?: до)?)\s+(\d+(?:[ \u00a0]\d{3})*(?:[,.]\d+)?)(?:\s*(тыс\p{L}*|руб\p{L}*|₽))?(?![\d,.])/iu
const offerPattern = /(?:^| )(?:акци|скид|бонус|подар|промокод|кешб|кэшб)/u
const catalogPattern = /(?:^| )(?:каталог|категори|товар|ассортимент|подоб|выб(?:ор|ра|ер)|сравни|посовет|порекоменд|вариант|купить|ищу|недорог)/u
const followupPattern = /^(?:а )?(?:сколько стоит|сколько будет с доставкой|какая цена|есть ли в наличии|что в описании|что дешевле|что лучше|чем отличаются|чем они отличаются|какие еще|что еще)(?: |$)/u
export const asksForProductLink = question => /(?:^| )(?:ссылк[ауи]|страниц[ауе]|карточк[ауи]|где купить)(?: |$)/u.test(normalize(question))

function findMatches(products, question) {
  const exact = products.filter(product => mentions(question, normalize(product.title)))
  if (exact.length) return exact
  const name = /^(?:расскажи(?:те)? (?:про|о)|что такое|сколько стоит|есть ли) (.+)$/.exec(question)?.[1]
  if (name?.length >= 3) {
    const partial = products.filter(product => mentions(normalize(product.title), name))
    if (partial.length) return partial
  }
  return products.filter(product => product.categories.some(category => {
    const name = normalize(category.name)
    return name.length >= 4 && mentions(question, name)
  }))
}

export async function findCatalogSources(db, question, previousQuestion, contextIds = []) {
  const text = normalize(question)
  const previous = normalize(previousQuestion)
  const ordinal = /(?:^| )(перв[а-я]+|втор[а-я]+|трет[а-я]+|четверт[а-я]+)(?: |$)/u.exec(text)?.[1]
  const position = ordinal ? ['перв', 'втор', 'трет', 'четверт'].findIndex(prefix => ordinal.startsWith(prefix)) : -1
  const alternatives = /(?:^| )(?:аналог|замен|похож|дешев|альтернатив)/u.test(text)
  const linkRequest = asksForProductLink(question)
  const isFollowup = followupPattern.test(text) || position >= 0 || alternatives || linkRequest
  const wantsCatalog = catalogPattern.test(text) || (isFollowup && catalogPattern.test(previous))
  const budgetMatch = budgetPattern.exec(question)
  const budget = budgetMatch && (budgetMatch[3] || wantsCatalog || budgetMatch[1].startsWith('бюджет'))
    ? Number(budgetMatch[2].replace(/\s/g, '').replace(',', '.')) * (/^тыс/i.test(budgetMatch[3]) ? 1000 : 1)
    : null
  const products = await db.product.findMany({
    where: publicCatalog,
    orderBy: [{ featuredPosition: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, title: true, price: true, stock: true, categories: { select: { name: true } } }
  })
  let matches = findMatches(products, text)
  const previousCards = contextIds.map(id => products.find(product => product.id === id))
  const remembered = previousCards.filter(Boolean)
  if (!matches.length && position >= 0) {
    if (!previousCards[position]) return [{
      title: 'Публичный каталог', kind: 'catalog',
      text: 'Не удалось однозначно определить товар по номеру варианта. Уточните название.'
    }]
    matches = [previousCards[position]]
  }
  if (!matches.length && isFollowup && remembered.length) matches = remembered
  if (!matches.length && isFollowup) matches = findMatches(products, previous)
  const browse = (wantsCatalog && position < 0 && !linkRequest) || budget !== null
  const withinBudget = product => budget === null || product.price <= budget
  let candidates = (matches.length ? matches : browse ? products : []).filter(withinBudget)
  if (matches.length && (alternatives || matches.every(product => product.stock <= 0))) {
    const categories = new Set(matches.flatMap(product => product.categories.map(category => category.name)))
    const cheaper = /дешев/u.test(text)
    const originalPrice = Math.min(...matches.map(product => product.price))
    const replacements = products.filter(product => !matches.includes(product) && product.stock > 0 &&
      withinBudget(product) && (!cheaper || product.price < originalPrice) &&
      (categories.size ? product.categories.some(category => categories.has(category.name)) : cheaper))
    candidates = [...candidates, ...replacements.sort((a, b) => a.price - b.price)].slice(0, 6)
  }
  if (!matches.length) candidates.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0))
  const ids = candidates.slice(0, 6).map(product => product.id)
  const cards = ids.length ? await db.product.findMany({
    where: { ...publicCatalog, id: { in: ids } },
    select: { id: true, title: true, description: true, country: true, price: true, comparePrice: true, stock: true, specs: true, categories: { select: { name: true } } }
  }) : []

  const sources = cards.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map(card => {
    const specs = publicProductSpecs(card.specs, card)
    const publicDetails = Object.entries(specs)
      .filter(([key, value]) => /упаков|комплект|форма|об[ъь][её]м|размер|вес|инструкц|материал/iu.test(key) &&
        ['string', 'number'].includes(typeof value))
      .slice(0, 8)
      .map(([key, value]) => ({ name: plain(key).slice(0, 80), value: plain(value).slice(0, 240) }))
    return {
      title: plain(card.title),
      product: plain(card.title),
      catalogProductId: card.id,
      text: JSON.stringify({
        description: plain(card.description).slice(0, 1000),
        country: card.country ? plain(card.country).slice(0, 100) : undefined,
        publicDetails,
        categories: card.categories.slice(0, 8).map(category => plain(category.name).slice(0, 100)),
        basePriceRub: card.price,
        comparePriceRub: card.comparePrice > card.price ? card.comparePrice : undefined,
        variants: specs.dosages?.slice(0, 6).map(variant => ({
          label: plain(variant?.dosage).slice(0, 80),
          priceRub: variant?.price ?? card.price,
          inStock: card.stock > 0 && Number(variant?.quantity) > 0
        })),
        inStock: card.stock > 0
      })
    }
  })
  if (browse) {
    const categoryNames = new Set(candidates.flatMap(product => product.categories.map(category => plain(category.name).slice(0, 100))))
    sources.push({
      title: 'Публичный каталог',
      kind: 'catalog',
      text: JSON.stringify({
        total: products.length,
        budgetRub: budget,
        matchingCount: candidates.length,
        categories: [...categoryNames].sort((a, b) => a.localeCompare(b, 'ru')).slice(0, 20),
        sample: candidates.slice(0, 12).map(product => plain(product.title).slice(0, 120))
      })
    })
  }
  return sources
}

const moscowTime = date => new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Moscow'
}).format(new Date(date)) + ' МСК'

export async function findPromotionSource(db, question, hasCatalog, now = new Date()) {
  const asksForOffers = offerPattern.test(normalize(question))
  if (!asksForOffers && !hasCatalog) return null

  const { rules } = await checkoutOffers(db, now)
  const requiredIds = [...new Set(rules.map(rule => rule.requiredId).filter(Boolean))]
  const requiredProducts = requiredIds.length ? await db.product.findMany({
    where: { ...publicCatalog, id: { in: requiredIds }, stock: { gt: 0 } },
    select: { id: true, title: true }
  }) : []
  const titles = new Map(requiredProducts.map(product => [product.id, plain(product.title).slice(0, 120)]))
  const offers = rules.filter(rule => (!rule.requiredId || titles.has(rule.requiredId)) &&
    (rule.kind !== 'gift' || (rule.product?.stock > 0 && rule.product?.variantStock > 0)))
  const cashback = activeOrderCashback(now)
  if (!asksForOffers && !offers.length && !cashback) return null
  return {
    title: 'Действующие акции и бонусы',
    kind: 'promotions',
    text: JSON.stringify({
      currentCheckoutOffers: offers.slice(0, 10).map(rule => ({
        title: plain(rule.name).slice(0, 120),
        type: { gift: 'Подарок', percent: 'Скидка в процентах', fixed: 'Скидка в рублях' }[rule.kind],
        discount: rule.kind === 'gift' ? undefined : rule.value,
        minSubtotalRub: rule.minAmount,
        requiredProduct: titles.get(rule.requiredId),
        gift: rule.kind === 'gift' ? [plain(rule.product.title), plain(rule.dosage)].filter(Boolean).join(', ').slice(0, 120) : undefined,
        stackable: rule.stackable,
        endsBefore: moscowTime(rule.endsAt)
      })),
      cashback: cashback ? {
        percent: cashback.percent, endsBefore: moscowTime(cashback.endsAt),
        terms: 'Баллы после подтверждения оплаты заказа с аккаунтом. База — оплаченные товары после скидок без доставки. Совместима с другими акциями.'
      } : null,
      checkoutNotes: 'Итог зависит от состава корзины и остатков. Несуммируемая акция применяется отдельно, промокод имеет перед ней приоритет.'
    })
  }
}
