import { Worker } from 'node:worker_threads'
import { aiError, embeddingModel, upstreamId } from './providers.js'

export const maxDocumentBytes = 8 * 1024 * 1024
export const maxChunks = 120
export const maxIndexChunks = 1800

export function redactContactDetails(text) {
  return text.replace(/[\w.+-]+@[\w.-]+\.[a-zа-я]{2,}/giu, '[email удалён]')
    .replace(/(?<![\p{L}\d])(?:\+\d{1,3}|8)[\s().-]*(?:\d[\s().-]*){9,13}\d(?!\d)/gu, '[телефон удалён]')
    .replace(/(?<![\p{L}\d])9(?:[\s().-]*\d){9}(?!\d)/gu, '[телефон удалён]')
}

export function chunkText(text) {
  const paragraphs = text.trim().split(/\n\s*\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const chunks = []
  let current = ''
  const flush = () => {
    if (current) chunks.push(current)
    current = ''
  }
  for (const paragraph of paragraphs) {
    if (paragraph.length > 1100) {
      flush()
      let rest = paragraph
      while (rest.length > 1100) {
        const boundary = rest.lastIndexOf(' ', 1100)
        const end = boundary > 600 ? boundary : 1100
        chunks.push(rest.slice(0, end))
        // Retain a little local context at boundaries of long paragraphs.
        rest = rest.slice(Math.max(0, end - 80)).trim()
      }
      current = rest
    } else {
      if (current.length + paragraph.length + 2 > 1100) flush()
      current += (current ? '\n\n' : '') + paragraph
    }
  }
  flush()
  if (chunks.length > maxChunks) throw aiError(400, 'Разделите документ на более короткие части')
  return chunks
}

export function extractDocument(bytes, type) {
  return new Promise(resolve => {
    let worker, timer, settled = false
    function finish(result) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
      if (worker) void worker.terminate()
    }

    function workerFailed(error) {
      if (settled) return
      console.warn('[AI_EXTRACT]', type, error.code || error.name)
      const details = {
        ERR_MODULE_NOT_FOUND: 'На сервере не найдены модули обработки документов. Обновите зависимости API и повторите извлечение.',
        MODULE_NOT_FOUND: 'На сервере не найдены модули обработки документов. Обновите зависимости API и повторите извлечение.',
        ERR_WORKER_OUT_OF_MEMORY: 'Извлечение остановлено из-за нехватки памяти. Попробуйте загрузить документ меньшего размера.'
      }
      finish({ error: details[error.code] || 'Сбой модуля извлечения текста. Повторите обработку или проверьте журнал API.' })
    }

    try {
      worker = new Worker(new URL('./extract.js', import.meta.url), {
        workerData: { bytes, type },
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 128 }
      })
    } catch (error) {
      workerFailed(error)
      return
    }
    timer = setTimeout(() => finish({ error: 'Истекло время извлечения текста' }), 20_000)
    worker.once('message', finish)
    worker.once('error', workerFailed)
    worker.once('exit', () => finish({ error: 'Обработка файла прервана' }))
  })
}

export function fileInfo(file) {
  if (!file) throw aiError(400, 'Выберите файл PDF или DOCX')
  const extension = file.originalname.split('.').at(-1)?.toLowerCase()
  const signature = file.buffer.subarray(0, 5).toString('latin1')
  const isPdf = extension === 'pdf' && signature === '%PDF-'
  const isDocx = extension === 'docx' && file.buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]))
  if (!isPdf && !isDocx) throw aiError(400, 'Поддерживаются только файлы PDF и DOCX')
  // Multipart clients commonly send UTF-8 filenames in Latin-1 parameters.
  const rawName = file.originalname
  const decoded = /^[\u0000-\u00ff]+$/.test(rawName) ? Buffer.from(rawName, 'latin1').toString('utf8') : rawName
  const filename = decoded.includes('\ufffd') ? rawName : decoded
  return {
    file: file.buffer, type: extension,
    filename: filename.replace(/[\/\\\u0000-\u001f]/g, '_').slice(-220),
    mime: isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }
}

export function validateVectors(vectors, length) {
  if (!Array.isArray(vectors) || vectors.length !== length ||
      vectors.some(vector => !Array.isArray(vector) || vector.length !== 256 || !vector.every(Number.isFinite))) {
    throw aiError(502, 'API вернул неполные векторы')
  }
}

function cosine(a, b) {
  let dot = 0, aa = 0, bb = 0
  for (let index = 0; index < a.length; index++) {
    dot += a[index] * b[index]
    aa += a[index] ** 2
    bb += b[index] ** 2
  }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0
}

export const localSearchIndex = 'keyword'
export const usesLocalKnowledgeSearch = () => upstreamId() === 'tokengate'
const publishedChunks = { version: { status: 'PUBLISHED' } }
export const publishedVectorChunks = { ...publishedChunks, embeddingModel }
const normalize = value => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\d]+/gu, ' ').trim()
const ignoredWords = new Set('что как где чем чего когда какой какая какие можно есть это для про или при мне его ее него нее расскажи скажи который которая которые'.split(' '))

export async function searchKnowledge(db, query, question, previousQuestion = '') {
  const rows = await db.aiChunk.findMany({
    where: { ...publishedChunks, embeddingModel: { in: [embeddingModel, localSearchIndex] } },
    take: maxIndexChunks,
    select: {
      text: true, position: true, embedding: Boolean(query), embeddingModel: true,
      version: { select: {
        id: true, number: true, document: { select: { title: true, productTitle: true, productId: true } }
      } }
    }
  })
  if (!rows.length) return []
  const products = await db.product.findMany({
    where: { id: { in: [...new Set(rows.map(row => row.version.document.productId))] } },
    select: { id: true, title: true }
  })
  const titles = new Map(products.map(product => [product.id, product.title]))
  const threshold = Number(process.env.AW_AI_MIN_SIMILARITY || 0.39)
  const phrase = ` ${normalize(question)} `
  const previous = ` ${normalize(previousQuestion)} `
  const terms = new Set(phrase.trim().split(' ').filter(term => term.length >= 3 && !ignoredWords.has(term)))
  const namedProducts = text => products.filter(product => {
    const title = normalize(product.title)
    return title.length > 2 && text.includes(` ${title} `)
  }).map(product => product.id)
  const currentProducts = namedProducts(phrase)
  const named = new Set(currentProducts.length ? currentProducts : namedProducts(previous))
  const ranked = rows.flatMap(row => {
    const productId = row.version.document.productId
    const title = titles.get(productId)
    if (!title) return []
    if (query && row.embeddingModel === embeddingModel) {
      const score = cosine(query, JSON.parse(row.embedding))
      if (score < threshold) return []
      return [{ ...row, score: score + (currentProducts.includes(productId) ? 0.12 : 0), title }]
    }

    if (named.size && !named.has(productId)) return []
    const words = new Set(normalize(row.text).split(' '))
    let matches = 0
    for (const term of terms) if (words.has(term)) matches++
    if (!matches && !currentProducts.includes(productId)) return []
    const score = matches / Math.max(terms.size, 1) + (named.has(productId) ? 0.12 : 0)
    return [{ ...row, score, title }]
  }).sort((a, b) => b.score - a.score)
  const countByVersion = new Map()
  const results = []
  for (const row of ranked) {
    const count = countByVersion.get(row.version.id) || 0
    if (count >= 2) continue
    countByVersion.set(row.version.id, count + 1)
    results.push({
      ref: results.length + 1, title: row.version.document.title, product: row.title,
      version: row.version.number, versionId: row.version.id, fragment: row.position + 1,
      linkedProductId: row.version.document.productId,
      text: row.text
    })
    if (results.length === 6) break
  }
  return results
}
