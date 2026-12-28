import 'dotenv/config'
import { parseArgs } from 'node:util'
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { chunkText, extractDocument, fileInfo, localSearchIndex, maxIndexChunks, redactContactDetails, usesLocalKnowledgeSearch } from '../src/ai/knowledge.js'

const { values } = parseArgs({
  options: {
    apply: { type: 'boolean' },
    publish: { type: 'boolean' },
    batch: { type: 'string', default: 'reference-2026-12' },
    'actor-id': { type: 'string' }
  }
})
const allowedBatches = ['reference-2026-12', 'reference-addendum-2026-12']
const documentPrefix = values.batch
if (!allowedBatches.includes(documentPrefix)) {
  console.error(`Неизвестный пакет. Доступны: ${allowedBatches.join(', ')}`)
  process.exit(1)
}
const batch = new URL(`../knowledge/${documentPrefix}/`, import.meta.url)
const db = new PrismaClient()

async function validateCatalog(client, manifest) {
  const rows = await client.product.findMany({
    where: { id: { in: manifest.map(item => item.id) } },
    select: { id: true, slug: true, title: true, active: true }
  })
  const products = new Map(rows.map(row => [row.id, row]))
  const mismatches = manifest.filter(item => {
    const product = products.get(item.id)
    return !product?.active || product.slug !== item.slug
  })
  if (mismatches.length) {
    throw new Error('Проверьте товары каталога: ' + mismatches.map(item => `#${item.id} ${item.slug}`).join(', '))
  }
  return products
}

async function resolveActor(client) {
  const id = Number(values['actor-id'])
  const admins = await client.user.findMany({ where: { role: 'ADMIN' }, select: { id: true }, orderBy: { id: 'asc' } })
  const actor = values['actor-id'] ? admins.find(user => user.id === id) : admins.length === 1 ? admins[0] : null
  if (!actor) throw new Error('Укажите --actor-id администратора. Доступные ID: ' + (admins.map(user => user.id).join(', ') || 'нет'))
  return actor.id
}

async function loadFiles(manifest) {
  const files = []
  for (const item of manifest) {
    const bytes = await readFile(new URL(encodeURIComponent(item.file), batch))
    const { type, ...stored } = fileInfo({ originalname: item.file, buffer: bytes })
    const { text, error } = await extractDocument(bytes, type)
    if (!text) throw new Error(`${item.file}: ${error || 'пустой документ'}`)
    const chunks = chunkText(redactContactDetails(text))
    if (!chunks.length) throw new Error(`${item.file}: пустой индекс`)
    files.push({ ...item, stored, text, chunks, documentId: `${documentPrefix}-${item.id}` })
  }
  return files
}

async function buildPlan(client, files) {
  const existing = await client.aiVersion.findMany({
    where: { documentId: { in: files.map(item => item.documentId) }, number: 1 },
    select: {
      id: true, status: true, documentId: true, file: true,
      document: { select: { productId: true, latestVersion: true } }
    }
  })
  const byDocument = new Map(existing.map(version => [version.documentId, version]))
  return files.map(item => {
    const version = byDocument.get(item.documentId)
    if (version && (version.document.productId !== item.id || !Buffer.from(version.file).equals(item.stored.file))) {
      throw new Error(`Обнаружено несовпадение существующего импорта для #${item.id}`)
    }
    const action = !version ? 'import'
      : values.publish && version.status === 'REVIEW' && version.document.latestVersion === 1 ? 'publish'
        : 'skip'
    return { ...item, version, action }
  })
}

try {
  if (values.publish && !usesLocalKnowledgeSearch()) {
    throw new Error('Для публикации через этот скрипт нужен режим AW_AI_UPSTREAM=tokengate с локальной индексацией')
  }
  const manifest = JSON.parse(await readFile(new URL('catalog.json', batch), 'utf8'))
  if (new Set(manifest.map(item => item.id)).size !== manifest.length ||
      new Set(manifest.map(item => item.file)).size !== manifest.length) throw new Error('В списке импорта есть дубликаты')
  const products = await validateCatalog(db, manifest)
  const files = await loadFiles(manifest)

  if (!values.apply) {
    const plan = await buildPlan(db, files)
    for (const item of plan) {
      console.log(`#${item.id} ${products.get(item.id).title} ← ${item.file} [${item.action}]`)
    }
    console.log(`Проверено: ${plan.length}. Для записи добавьте --apply.`)
  } else {
    const actorId = await resolveActor(db)
    const counts = await db.$transaction(async tx => {
      const currentProducts = await validateCatalog(tx, manifest)
      const plan = await buildPlan(tx, files)
      const added = plan.filter(item => item.action === 'import').length
      const published = values.publish ? plan.length - plan.filter(item => item.action === 'skip').length : 0
      if (added && await tx.aiVersion.count() + added > 240) throw new Error('Достигнут лимит хранения версий')
      if (published) {
        const activeChunks = await tx.aiChunk.count({ where: { version: { status: 'PUBLISHED' } } })
        const newChunks = plan.filter(item => item.action !== 'skip').reduce((count, item) => count + item.chunks.length, 0)
        if (activeChunks + newChunks > maxIndexChunks) throw new Error('Достигнут лимит индекса')
      }

      const publishFields = values.publish
        ? { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: actorId }
        : { status: 'REVIEW' }
      for (const item of plan) {
        if (item.action === 'skip') continue
        let versionId = item.version?.id
        if (item.action === 'import') {
          await tx.aiDocument.create({ data: {
            id: item.documentId,
            productId: item.id,
            productTitle: currentProducts.get(item.id).title,
            title: `Справочная карточка ${item.file.slice(0, -5)}`
          } })
          const created = await tx.aiVersion.create({ data: {
            ...item.stored, documentId: item.documentId, number: 1, uploadedBy: actorId, extracted: item.text, ...publishFields
          }, select: { id: true } })
          versionId = created.id
        } else {
          await tx.aiVersion.update({ where: { id: versionId }, data: publishFields })
        }
        if (values.publish) {
          await tx.aiChunk.createMany({ data: item.chunks.map((text, position) => ({
            versionId, position, text, embeddingModel: localSearchIndex, embedding: '[]'
          })) })
        }
      }
      return { added, published, skipped: plan.filter(item => item.action === 'skip').length }
    }, { timeout: 30_000 })
    console.log(`Добавлено: ${counts.added}. Опубликовано: ${counts.published}. Пропущено: ${counts.skipped}.`)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
