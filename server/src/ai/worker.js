import 'dotenv/config'
import express from 'express'
import { once } from 'node:events'
import { getModel, providerAdapter, providerErrorHeader, sameSecret, upstreamId } from './providers.js'

const secret = process.env.AW_AI_SERVICE_TOKEN?.trim()
if (!secret || secret.length < 32) throw new Error('AW_AI_SERVICE_TOKEN must contain at least 32 characters')

const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => sameSecret(secret, req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1])
  ? next()
  : res.sendStatus(401))
app.use(express.json({ limit: '512kb' }))

app.post(['/check', '/embed', '/chat'], async (req, res) => {
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  const { provider, model, input, messages } = req.body || {}
  if (provider !== upstreamId()) return res.set('X-AW-AI-Status', 'UPSTREAM_MISMATCH').sendStatus(503)
  const adapter = providerAdapter('openai', { localOnly: true })
  if (!adapter) return res.set('X-AW-AI-Status', 'UNCONFIGURED').sendStatus(503)
  const selected = getModel('openai', model)
  try {
    if (req.path === '/embed') {
      if (!Array.isArray(input) || !input.length || input.length > 120 ||
          input.some(text => typeof text !== 'string' || !text.trim() || text.length > 2400)) return res.sendStatus(400)
      return res.json(await adapter.embed(input, controller.signal))
    }
    if (!selected) return res.sendStatus(400)
    if (req.path === '/check') {
      await adapter.check(selected.id)
      return res.sendStatus(204)
    }
    if (!Array.isArray(messages) || !messages.length || messages.length > 24 ||
        messages.some(item => !['developer', 'assistant', 'user'].includes(item?.role) ||
          typeof item.content !== 'string' || item.content.length > 22_000)) return res.sendStatus(400)
    res.type('application/x-ndjson').set('Cache-Control', 'no-store')
    for await (const frame of adapter.stream(selected, messages, controller.signal)) {
      if (!res.write(JSON.stringify(frame) + '\n')) await once(res, 'drain', { signal: controller.signal })
    }
    res.end('{"done":true}\n')
  } catch (error) {
    if (res.destroyed) return
    console.warn('[AI_WORKER]', req.path, error.status || 502, error.providerCode || '')
    if (res.headersSent) return res.end('{"error":true}\n')
    if (error.status === 429 && error.providerCode) res.set(providerErrorHeader, error.providerCode)
    res.sendStatus(error.status || 502)
  }
})

app.listen(Number(process.env.AW_AI_WORKER_PORT || 3105), process.env.AW_AI_WORKER_HOST || '127.0.0.1', () => {
  console.log('Angel Wings AI worker ready')
})
