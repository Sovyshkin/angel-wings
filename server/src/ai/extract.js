import { parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import yauzl from 'yauzl'
import { SaxesParser } from 'saxes'

const maxText = 90_000
const maxXml = 4 * 1024 * 1024

function readDocxXml(file) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(file, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(error)
      zip.on('error', reject)
      zip.on('end', () => reject(new Error('В архиве отсутствует документ Word')))
      zip.on('entry', entry => {
        if (entry.fileName !== 'word/document.xml') return zip.readEntry()
        if (entry.uncompressedSize > maxXml) {
          zip.close()
          return reject(new Error('Документ Word слишком велик после распаковки'))
        }
        zip.openReadStream(entry, async (failure, stream) => {
          try {
            if (failure) throw failure
            const chunks = []
            let size = 0
            for await (const chunk of stream) {
              size += chunk.length
              if (size > maxXml) throw new Error('Документ Word слишком велик после распаковки')
              chunks.push(chunk)
            }
            resolve(Buffer.concat(chunks).toString('utf8'))
          } catch (cause) {
            reject(cause)
          } finally {
            zip.close()
          }
        })
      })
      zip.readEntry()
    })
  })
}

async function docxText(file) {
  const parser = new SaxesParser({ xmlns: true })
  const xml = await readDocxXml(file)
  const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  const strictWord = 'http://purl.oclc.org/ooxml/wordprocessingml/main'
  const paragraphs = []
  let current = ''
  let inText = false
  let size = 0
  parser.on('doctype', () => { throw new Error('Некорректный DOCX') })
  parser.on('opentag', tag => {
    if (tag.uri !== word && tag.uri !== strictWord) return
    if (tag.local === 't') inText = true
    if (tag.local === 'tab' || tag.local === 'br') current += ' '
  })
  parser.on('text', text => {
    if (!inText) return
    size += text.length
    if (size > maxText) throw new Error('В документе слишком много текста. Разделите его на части')
    current += text
  })
  parser.on('closetag', tag => {
    if (tag.uri !== word && tag.uri !== strictWord) return
    if (tag.local === 't') inText = false
    if (tag.local === 'p' && current.trim()) {
      paragraphs.push(current.trim())
      current = ''
    }
  })
  parser.write(xml).close()
  return paragraphs.join('\n\n')
}

async function pdfText(file) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const standardFontDataUrl = fileURLToPath(new URL('../../standard_fonts/', import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs')))
  const loading = getDocument({
    data: new Uint8Array(file), standardFontDataUrl,
    isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  })
  try {
    const document = await loading.promise
    if (document.numPages > 100) throw new Error('PDF содержит больше 100 страниц')
    const pages = []
    let size = 0
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const content = await page.getTextContent()
      const text = content.items.map(item => item.str === undefined ? '' : item.str + (item.hasEOL ? '\n' : ' ')).join('').trim()
      page.cleanup()
      size += text.length
      if (size > maxText) throw new Error('В документе слишком много текста. Разделите его на части')
      pages.push(text)
    }
    return pages.join('\n\n')
  } finally {
    await loading.destroy()
  }
}

if (parentPort) {
  try {
    const file = Buffer.from(workerData.bytes)
    const type = workerData.type
    const text = (await (type === 'pdf' ? pdfText(file) : docxText(file))).replace(/\u0000/g, '').trim()
    if (!text) parentPort.postMessage({ error: 'Текст не найден. Для сканов требуется предварительное распознавание' })
    else parentPort.postMessage({ text })
  } catch (error) {
    const safeErrors = /^(Текст не найден|В документе слишком|PDF содержит|Документ Word слишком|В архиве отсутствует)/
    parentPort.postMessage({ error: safeErrors.test(error.message) ? error.message : 'Не удалось прочитать файл. Проверьте формат и отсутствие пароля' })
  }
}
