import { PrismaClient } from '@prisma/client'
import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { generateReply, messageResult } from '../ai/chat.js'
import { documentsRoutes } from '../ai/documents.js'
import { aiError, effectiveAiSettings, getModel, providerAdapter, providerChoices } from '../ai/providers.js'
import { redactContactDetails } from '../ai/knowledge.js'
import { createAssistantCartLink, listAssistantCards } from '../services/assistantCart.js'

const db = new PrismaClient()
const router = Router()
const checks = new Map()

router.use(authenticate, (req, res, next) => {
  if (req.auth?.adminPanel !== true || req.user.role === 'OBSERVER' ||
      (req.user.role !== 'ADMIN' && !req.adminPermissions?.includes('AI'))) {
    return res.status(403).json({ error: 'Доступ к Angel Wings AI запрещён' })
  }
  res.set('Cache-Control', 'no-store')
  next()
})

const route = handler => async (req, res) => {
  try {
    await handler(req, res)
  } catch (error) {
    const status = error.code === 'P2025' ? 404 : (error.status || 500)
    if (status >= 500) console.warn('[AI_API]', req.method, req.route?.path, error.code || error.name)
    if (res.destroyed) return
    if (res.headersSent) return res.end('{"type":"error","error":"Не удалось сохранить результат"}\n')
    res.status(status).json({
      error: error.status ? error.message : status === 404 ? 'Запись не найдена' : 'Ошибка обработки запроса Angel Wings AI'
    })
  }
}

router.get('/config', route(async (req, res) => {
  const settings = effectiveAiSettings(await db.aiSettings.findUnique({ where: { userId: req.user.id } }))
  res.json({
    settings,
    providers: providerChoices().map(provider => ({
      ...provider, configured: Boolean(providerAdapter(provider.id)), implemented: provider.models.length > 0
    })),
    status: checks.get(`${settings.provider}:${settings.model}`)?.result ?? null
  })
}))

router.get('/catalog-cards', route(async (req, res) => {
  const rawIds = typeof req.query.ids === 'string' ? req.query.ids.split(',') : []
  const ids = [...new Set(rawIds.map(Number))]
  if (!ids.length || ids.length > 40 || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw aiError(400, 'Проверьте список товаров')
  }
  res.json(await listAssistantCards(db, ids))
}))

router.post('/catalog-cards/:id/cart', route(async (req, res) => {
  const url = await createAssistantCartLink(db, Number(req.params.id), req.body?.dosage ?? '')
  res.json({ url })
}))

router.post('/check', route(async (req, res) => {
  const { provider, model } = req.body || {}
  if (!getModel(provider, model)) throw aiError(400, 'Выберите поддерживаемую модель')
  const adapter = providerAdapter(provider)
  if (!adapter) return res.json({ state: 'unconfigured', checkedAt: new Date() })
  const key = `${provider}:${model}`
  const cached = checks.get(key)
  if (cached && Date.now() - cached.at < 15_000) return res.json(await cached.pending)
  const check = { at: Date.now(), result: null }
  check.pending = adapter.check(model)
    .then(() => ({ state: 'connected', checkedAt: new Date() }))
    .catch(error => ({ state: 'error', checkedAt: new Date(), error: error.status ? error.message : 'Проверка API не удалась' }))
    .then(result => (check.result = result))
  checks.set(key, check)
  res.json(await check.pending)
}))

router.put('/settings', route(async (req, res) => {
  const { provider, model, audience, prompt } = req.body || {}
  if (!getModel(provider, model) ||
      !['customer', 'specialist'].includes(audience) || typeof prompt !== 'string' || prompt.length > 2400) {
    throw aiError(400, 'Проверьте модель, аудиторию и длину системного промпта (до 2400 символов)')
  }
  const data = { provider, model, audience, prompt: redactContactDetails(prompt.trim()) }
  const userId = req.user.id
  res.json(await db.aiSettings.upsert({ where: { userId }, update: data, create: { userId, ...data } }))
}))

router.get('/conversations', route(async (req, res) => {
  const search = String(req.query.q || '').trim().toLowerCase().slice(0, 100)
  const where = { ownerId: req.user.id }
  const rows = await db.aiConversation.findMany({
    where, orderBy: { updatedAt: 'desc' }, take: 500,
    include: { messages: { orderBy: { id: 'desc' }, take: 1, select: { createdAt: true } } }
  })
  const chats = rows.map(({ messages, ...chat }) => ({ ...chat, lastMessageAt: messages[0]?.createdAt }))
  if (!search) return res.json(chats)
  // SQLite's default case-insensitive search handles ASCII only.
  const messages = await db.aiMessage.findMany({
    where: { conversation: where }, select: { conversationId: true, text: true }, orderBy: { id: 'desc' }, take: 5000
  })
  const mentioned = new Set(messages.filter(message => message.text.toLowerCase().includes(search)).map(message => message.conversationId))
  res.json(chats.filter(chat => chat.title.toLowerCase().includes(search) || mentioned.has(chat.id)))
}))

router.post('/conversations', route(async (req, res) => {
  const ownerId = req.user.id
  const chat = await db.$transaction(async tx => {
    const created = await tx.aiConversation.create({ data: { ownerId, title: 'Новый чат' } })
    if (await tx.aiConversation.count({ where: { ownerId } }) > 500) throw aiError(409, 'Удалите старый диалог, чтобы создать новый')
    return created
  })
  res.status(201).json(chat)
}))

router.get('/conversations/:id', route(async (req, res) => {
  const chat = await db.aiConversation.findFirst({
    where: { id: req.params.id, ownerId: req.user.id },
    include: { messages: { orderBy: { id: 'asc' } } }
  })
  if (!chat) throw aiError(404, 'Диалог не найден')
  res.json({ ...chat, messages: chat.messages.map(messageResult) })
}))

router.patch('/conversations/:id', route(async (req, res) => {
  const title = typeof req.body?.title === 'string' ? redactContactDetails(req.body.title.trim()) : ''
  if (!title || title.length > 120) throw aiError(400, 'Введите название до 120 символов')
  const result = await db.aiConversation.updateMany({
    where: { id: req.params.id, ownerId: req.user.id }, data: { title }
  })
  if (!result.count) throw aiError(404, 'Диалог не найден')
  res.json({ title })
}))

router.delete('/conversations/:id', route(async (req, res) => {
  const result = await db.aiConversation.deleteMany({
    where: { id: req.params.id, ownerId: req.user.id, messages: { none: { status: 'RUNNING', createdAt: { gte: new Date(Date.now() - 150_000) } } } }
  })
  if (!result.count) throw aiError(409, 'Диалог недоступен или ещё формируется ответ')
  res.sendStatus(204)
}))

router.post('/conversations/:id/generate', route((req, res) => generateReply(db, req, res)))
router.use(documentsRoutes(db, route))

export default router
