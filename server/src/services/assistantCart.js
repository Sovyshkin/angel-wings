import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { assertOrderStockAvailable } from '../utils/orderStock.js'
import { publicProductSpecs } from '../utils/publicProduct.js'

export const storefrontOrigin = 'https://angel-wings.ru'
const purpose = 'assistant-cart'
const productFields = {
  id: true, title: true, image: true, price: true, comparePrice: true, stock: true, weight: true, specs: true
}

function imageUrl(path) {
  if (!path) return null
  try {
    const url = new URL(path, storefrontOrigin)
    return url.origin === storefrontOrigin ? url.href : null
  } catch {
    return null
  }
}

export async function listAssistantCards(db, ids) {
  const rows = await db.product.findMany({
    where: { id: { in: ids }, active: true },
    select: productFields
  })
  return rows.map(product => {
    const variants = publicProductSpecs(product.specs, product).dosages
    return {
      id: product.id,
      title: product.title,
      image: imageUrl(product.image),
      price: product.price,
      comparePrice: product.comparePrice,
      inStock: product.stock > 0,
      variants: Array.isArray(variants) ? variants.filter(item => item?.dosage?.trim?.()).map(item => ({
        label: item.dosage.trim(),
        price: item.price ?? product.price,
        comparePrice: item.comparePrice,
        inStock: product.stock > 0 && Number(item.quantity) > 0
      })) : []
    }
  })
}

const error = (status, message) => Object.assign(new Error(message), { status })

async function cartProduct(db, productId, dosage) {
  if (!Number.isSafeInteger(productId) || productId <= 0 ||
      typeof dosage !== 'string' || dosage.length > 100) throw error(400, 'Проверьте товар и выбранный вариант')
  const product = await db.product.findFirst({ where: { id: productId, active: true }, select: productFields })
  if (!product) throw error(404, 'Товар больше не доступен')
  assertOrderStockAvailable(product, dosage, 1)
  const variants = publicProductSpecs(product.specs, product).dosages
  const variant = Array.isArray(variants) ? variants.find(item => item?.dosage?.trim?.() === dosage) : null
  return {
    id: product.id, title: product.title, image: imageUrl(product.image), weight: product.weight,
    price: variant?.price ?? product.price,
    comparePrice: variant ? variant.comparePrice : product.comparePrice,
    stock: product.stock, variantStock: variant ? Number(variant.quantity) : product.stock,
    selectedDosage: dosage || null
  }
}

export async function createAssistantCartLink(db, productId, dosage) {
  if (typeof dosage !== 'string') throw error(400, 'Выберите вариант товара')
  const selected = dosage.trim()
  await cartProduct(db, productId, selected)
  const token = jwt.sign({ purpose, productId, dosage: selected }, process.env.JWT_SECRET, {
    expiresIn: '5m', algorithm: 'HS256', jwtid: randomUUID()
  })
  const url = new URL('/cart/assistant', storefrontOrigin)
  url.hash = token
  return url.href
}

export async function resolveAssistantCartLink(db, token) {
  let claims
  try {
    if (typeof token !== 'string' || token.length > 1500) throw new Error()
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
    if (claims.purpose !== purpose || !claims.jti) throw new Error()
  } catch {
    throw error(400, 'Ссылка недействительна или устарела. Добавьте товар из чата ещё раз.')
  }
  return { requestId: claims.jti, item: await cartProduct(db, claims.productId, claims.dosage) }
}
