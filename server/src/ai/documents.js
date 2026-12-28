import { Router } from 'express'
import multer from 'multer'
import { aiError, embedRate, embeddingModel, embeddingsProvider, providerAdapter } from './providers.js'
import { chunkText, extractDocument, fileInfo, localSearchIndex, maxDocumentBytes, maxIndexChunks, redactContactDetails, usesLocalKnowledgeSearch, validateVectors } from './knowledge.js'
import { estimateTokens, finalizeUsage, reserveUsage } from './usage.js'

const versionInfo = {
  id: true, number: true, filename: true, status: true, error: true, createdAt: true, updatedAt: true, publishedAt: true
}
const versionList = { select: versionInfo, orderBy: { number: 'desc' } }
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxDocumentBytes, files: 1, fields: 2, fieldSize: 1024, parts: 4 } }).single('file')
const noFile = res => res.status(404).json({ error: 'Документ не найден' })

async function extractVersion(db, id, file, type) {
  const { text, error } = await extractDocument(file, type)
  return db.aiVersion.update({
    where: { id },
    data: { status: text ? 'REVIEW' : 'FAILED', extracted: text ?? null, error: error ?? null },
    select: versionInfo
  })
}

export function documentsRoutes(db, route) {
  const router = Router()
  let processingUploads = 0
  function limitExtraction(_req, res, next) {
    if (processingUploads >= 4) return res.status(429).json({ error: 'Обрабатываются другие документы. Повторите попытку позже' })
    processingUploads++
    res.once('close', () => { processingUploads-- })
    next()
  }
  router.get('/products', route(async (req, res) => {
    const search = String(req.query.q || '').trim().slice(0, 100)
    const items = await db.product.findMany({ select: { id: true, title: true, sku: true }, orderBy: { title: 'asc' }, take: 2000 })
    res.json(items.filter(item => `${item.title} ${item.sku || ''}`.toLowerCase().includes(search.toLowerCase())).slice(0, 100))
  }))

  router.get('/documents', route(async (_req, res) => {
    res.json(await db.aiDocument.findMany({
      orderBy: { createdAt: 'desc' }, take: 200, include: { versions: versionList }
    }))
  }))

  router.post(['/documents', '/documents/:id/versions'], limitExtraction, (req, res, next) => {
    upload(req, res, error => {
      if (!error) return next()
      res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Допустимый размер файла — до 8 МБ' : 'Некорректная загрузка файла' })
    })
  }, route(async (req, res) => {
    const { type, ...stored } = fileInfo(req.file)
    const title = stored.filename.replace(/\.[^.]+$/, '').trim().slice(0, 180) || stored.filename
    const productId = Number(req.body.productId)
    if (!req.params.id && (!Number.isInteger(productId) || productId <= 0)) {
      throw aiError(400, 'Выберите товар из каталога')
    }
    const version = await db.$transaction(async tx => {
      // Write first to serialize version numbers and storage limits in SQLite.
      const doc = req.params.id
        ? await tx.aiDocument.update({ where: { id: req.params.id }, data: { latestVersion: { increment: 1 } } })
        : await tx.aiDocument.create({ data: { productId, title, productTitle: '' } })
      if (doc.latestVersion > 8 || await tx.aiVersion.count() >= 240) throw aiError(409, 'Достигнут лимит хранения документов или версий')
      if (!req.params.id) {
        const product = await tx.product.findUnique({ where: { id: productId }, select: { title: true } })
        if (!product) throw aiError(404, 'Товар не найден')
        await tx.aiDocument.update({ where: { id: doc.id }, data: { productTitle: product.title } })
      }
      return tx.aiVersion.create({
        data: { ...stored, documentId: doc.id, number: doc.latestVersion, status: 'PROCESSING', uploadedBy: req.user.id },
        select: { id: true }
      })
    })
    res.status(201).json(await extractVersion(db, version.id, stored.file, type))
  }))

  router.post('/versions/:id/extract', limitExtraction, route(async (req, res) => {
    const id = req.params.id
    const version = await db.$transaction(async tx => {
      const claimed = await tx.aiVersion.updateMany({
        where: { id, OR: [{ status: 'FAILED' }, { status: 'PROCESSING', updatedAt: { lt: new Date(Date.now() - 45_000) } }] },
        data: { status: 'PROCESSING', error: null }
      })
      if (!claimed.count) throw aiError(409, 'Повторное извлечение доступно для версий с ошибкой или прерванной обработкой')
      return tx.aiVersion.findUniqueOrThrow({ where: { id }, select: { file: true, mime: true } })
    })
    res.json(await extractVersion(db, id, version.file, version.mime === 'application/pdf' ? 'pdf' : 'docx'))
  }))

  router.get('/versions/:id', route(async (req, res) => {
    const data = await db.aiVersion.findUnique({
      where: { id: req.params.id },
      select: { ...versionInfo, extracted: true, document: { select: { title: true, productTitle: true } } }
    })
    if (!data) return noFile(res)
    res.json(data)
  }))

  router.get('/versions/:id/file', route(async (req, res) => {
    const version = await db.aiVersion.findUnique({
      where: { id: req.params.id }, select: { filename: true, mime: true, file: true }
    })
    if (!version) return noFile(res)
    res.attachment(version.filename).type(version.mime).set('X-Content-Type-Options', 'nosniff').send(Buffer.from(version.file))
  }))

  router.post('/versions/:id/publish', route(async (req, res) => {
    const id = req.params.id
    const version = await db.aiVersion.findUnique({
      where: { id }, select: { id: true, number: true, extracted: true, documentId: true, document: { select: { productId: true } } }
    })
    if (!version) return noFile(res)
    if (!version.extracted) throw aiError(409, 'Сначала нужен документ с извлечённым текстом')
    const newerPublished = { documentId: version.documentId, number: { gt: version.number }, status: 'PUBLISHED' }
    if (await db.aiVersion.count({ where: newerPublished })) throw aiError(409, 'Уже опубликована более новая версия документа')
    const product = await db.product.findUnique({ where: { id: version.document.productId }, select: { title: true } })
    if (!product) throw aiError(409, 'Привязанный товар удалён')
    if (req.body?.approved !== true) throw aiError(400, 'Подтвердите проверку текста и разрешение на передачу провайдеру')
    const localSearch = usesLocalKnowledgeSearch()
    const adapter = localSearch ? null : providerAdapter(embeddingsProvider)
    if (!localSearch && !adapter) throw aiError(503, 'Настройте подключение OpenAI для индексации')
    const chunks = chunkText(redactContactDetails(version.extracted))
    const input = chunks.map(text => `${product.title.slice(0, 180)}\n${text}`)
    const claim = await db.aiVersion.updateMany({
      where: { id, OR: [{ status: { in: ['REVIEW', 'INDEX_FAILED'] } }, { status: 'INDEXING', updatedAt: { lt: new Date(Date.now() - 120_000) } }] },
      data: { status: 'INDEXING', error: null }
    })
    if (!claim.count) throw aiError(409, 'Эта версия уже обработана или обрабатывается')

    let usageId, usage, vectors
    const start = Date.now()
    try {
      if (adapter) {
        usageId = await reserveUsage(db, req.user.id, 'INDEX', embeddingsProvider, embeddingModel, Math.ceil(estimateTokens(input) * embedRate()))
        const result = await adapter.embed(input)
        usage = result.usage
        vectors = result.vectors
        validateVectors(vectors, chunks.length)
      }
      await db.$transaction(async tx => {
        await tx.aiVersion.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: req.user.id } })
        if (await tx.aiVersion.count({ where: newerPublished })) throw aiError(409, 'Уже опубликована более новая версия документа')
        await tx.aiVersion.updateMany({ where: { documentId: version.documentId, id: { not: id }, status: 'PUBLISHED' }, data: { status: 'ARCHIVED' } })
        if (await tx.aiChunk.count({ where: { version: { status: 'PUBLISHED' } } }) + chunks.length > maxIndexChunks) {
          throw aiError(409, 'Достигнут лимит индекса. Удалите устаревшие документы')
        }
        await tx.aiChunk.createMany({ data: chunks.map((text, position) => ({
          versionId: id, position, text,
          embeddingModel: localSearch ? localSearchIndex : embeddingModel,
          embedding: vectors ? JSON.stringify(vectors[position]) : '[]'
        })) })
      })
      res.json({ status: 'PUBLISHED' })
    } catch (error) {
      await db.aiVersion.updateMany({
        where: { id, status: 'INDEXING' },
        data: { status: 'INDEX_FAILED', error: error.status ? error.message : 'Ошибка индексации' }
      })
      throw error
    } finally {
      await finalizeUsage(db, usageId, usage, Date.now() - start)
    }
  }))

  router.delete('/documents/:id', route(async (req, res) => {
    if (!(await db.aiDocument.deleteMany({ where: { id: req.params.id } })).count) return noFile(res)
    res.sendStatus(204)
  }))

  router.delete('/versions/:id', route(async (req, res) => {
    const count = await db.aiVersion.deleteMany({ where: { id: req.params.id, status: { notIn: ['PUBLISHED', 'INDEXING'] } } })
    if (!count.count) throw aiError(409, 'Нельзя удалить опубликованную или обрабатываемую версию отдельно')
    res.sendStatus(204)
  }))
  return router
}
