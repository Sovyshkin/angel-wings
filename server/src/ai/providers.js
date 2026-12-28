import { timingSafeEqual } from 'node:crypto'

export const embeddingModel = 'text-embedding-3-small'
const embeddingDimensions = 256
export const embeddingsProvider = 'openai'
export const outputLimit = 1600
export const providerErrorHeader = 'X-AW-AI-Error-Code'
const upstreamErrors = new Map([
  ['UPSTREAM_UNREACHABLE', 'Не удалось подключиться к поставщику ИИ или дождаться ответа'],
  ['EMBED_INVALID_RESPONSE', 'Поставщик ИИ вернул ответ без корректных эмбеддингов'],
  ['EMBED_WRONG_MODEL', 'Поставщик ИИ вернул другую модель эмбеддингов'],
  ['EMBED_WRONG_DIMENSIONS', 'Поставщик ИИ должен вернуть эмбеддинги из 256 измерений'],
  ['MODEL_UNAVAILABLE', 'Выбранная модель недоступна для ключа TokenGate']
])
const rateLimitMessages = new Map([
  ['credit_balance_exhausted', 'У OpenAI закончились средства на балансе API'],
  ['insufficient_quota', 'Исчерпана квота OpenAI API. Проверьте баланс и лимиты'],
  ['billing_hard_limit_reached', 'Достигнут лимит расходов OpenAI API'],
  ['organization_spend_limit_exceeded', 'Достигнут лимит расходов организации OpenAI'],
  ['organization_usage_limit_exceeded', 'Исчерпан лимит использования OpenAI API для организации'],
  ['project_spend_limit_exceeded', 'Достигнут лимит расходов проекта OpenAI'],
  ['api_key_spend_limit_exceeded', 'Достигнут лимит расходов для ключа OpenAI API'],
  ['rate_limit_exceeded', 'Превышен временный лимит запросов или токенов OpenAI. Повторите попытку позже'],
  ['rate_limit_error', 'Превышен временный лимит запросов или токенов OpenAI. Повторите попытку позже'],
  ['slow_down', 'OpenAI просит снизить частоту запросов. Повторите попытку позже']
])
function rate(name, fallback) {
  const value = Number(process.env[name] || fallback)
  return Number.isFinite(value) && value > 0 && value <= 1000 ? value : fallback
}

export const embedRate = () => rate('AW_AI_EMBED_INPUT_USD', 0.02)
const openAiModels = [
  {
    id: 'gpt-5.4-mini',
    get inputRate() { return rate('AW_AI_MINI_INPUT_USD', 0.75) },
    get outputRate() { return rate('AW_AI_MINI_OUTPUT_USD', 4.50) }
  },
  {
    id: 'gpt-5.4',
    get inputRate() { return rate('AW_AI_FULL_INPUT_USD', 2.50) },
    get outputRate() { return rate('AW_AI_FULL_OUTPUT_USD', 15) }
  }
]

const upstreams = {
  openai: {
    endpoint: 'https://api.openai.com/v1',
    keyVariable: 'OPENAI_API_KEY',
    label: 'OpenAI',
    models: openAiModels
  },
  tokengate: {
    endpoint: 'https://tokengateai.ru/v1',
    keyVariable: 'TOKENGATE_API_KEY',
    label: 'TokenGate',
    listModels: true,
    models: [
      {
        id: 'gpt-5.6-luna',
        get inputRate() { return rate('AW_AI_MINI_INPUT_USD', 0.40) },
        get outputRate() { return rate('AW_AI_MINI_OUTPUT_USD', 3.20) }
      },
      {
        id: 'gpt-6.1-terra',
        get inputRate() { return rate('AW_AI_FULL_INPUT_USD', 1) },
        get outputRate() { return rate('AW_AI_FULL_OUTPUT_USD', 5) }
      }
    ]
  }
}

export function upstreamId() {
  return process.env.AW_AI_UPSTREAM?.trim() || 'openai'
}

function activeUpstream() {
  const name = upstreamId()
  return Object.hasOwn(upstreams, name) ? upstreams[name] : null
}

export function providerChoices() {
  const upstream = activeUpstream()
  return [
    { id: 'openai', label: upstream?.label || 'OpenAI', models: upstream?.models || [] },
    { id: 'yandex', label: 'Yandex AI Studio', models: [] },
    { id: 'gigachat', label: 'GigaChat', models: [] }
  ]
}

export function getModel(provider, model) {
  return providerChoices().find(item => item.id === provider)?.models.find(item => item.id === model)
}

export function effectiveAiSettings(settings) {
  const defaults = { audience: 'customer', prompt: '' }
  const model = getModel(settings?.provider, settings?.model) || activeUpstream()?.models[0]
  return { ...defaults, ...settings, provider: 'openai', model: model?.id || '' }
}

export function aiError(status, message) {
  return Object.assign(new Error(message), { status })
}

export function sameSecret(expected, supplied) {
  const a = Buffer.from(expected || '')
  const b = Buffer.from(supplied || '')
  return a.length >= 32 && a.length === b.length && timingSafeEqual(a, b)
}

export async function* readLines(stream) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true })
    let index
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trimEnd()
      buffer = buffer.slice(index + 1)
      if (line) yield line
    }
    if (buffer.length > 4_000_000) throw aiError(502, 'Слишком большой ответ API')
  }
  buffer += decoder.decode()
  if (buffer.trim()) yield buffer.trim()
}

function upstreamFailure(code, path) {
  const status = /^UPSTREAM_HTTP_([45][0-9]{2})$/.exec(code)?.[1]
  const label = activeUpstream()?.label || 'Поставщик ИИ'
  let message = upstreamErrors.get(code)
  if (status) {
    message = `${label} вернул HTTP ${status}`
    if (path.endsWith('/embed') || path.endsWith('/embeddings')) {
      message += ` при запросе эмбеддингов (${embeddingModel})`
    }
    if (status === '401' || status === '403') message += '. Проверьте ключ и доступ к модели'
  }
  return message ? Object.assign(aiError(502, message), { providerCode: code }) : null
}

async function request(url, secret, body, signal, { timeout = 60_000, worker = false } = {}) {
  try {
    const response = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${secret}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout)
    })
    if (!response.ok) {
      if (response.status === 503 && response.headers.get('X-AW-AI-Status') === 'UPSTREAM_MISMATCH') {
        await response.body?.cancel()
        throw aiError(503, 'На основном API и AI-воркере выбраны разные поставщики')
      }
      if (response.status === 503 && response.headers.get('X-AW-AI-Status') === 'UNCONFIGURED') {
        await response.body?.cancel()
        throw aiError(503, 'На AI-сервисе отсутствует ключ API')
      }
      if (response.status === 429) {
        const forwardedCode = worker ? response.headers.get(providerErrorHeader) : null
        const payload = await response.json().catch(() => null)
        const providerError = payload?.error
        const providerCode = [forwardedCode, providerError?.code, providerError?.type]
          .find(code => rateLimitMessages.has(code))
        const message = rateLimitMessages.get(providerCode) || 'Достигнут лимит запросов или средств у поставщика'
        throw Object.assign(
          aiError(429, message.replace('OpenAI', activeUpstream()?.label || 'OpenAI')),
          { providerCode }
        )
      }
      await response.body?.cancel()
      if (worker) {
        const code = response.headers.get(providerErrorHeader)
        throw (response.status === 502 && upstreamFailure(code, url)) ||
          aiError(502, `AI-воркер вернул HTTP ${response.status}`)
      }
      const failure = upstreamFailure(`UPSTREAM_HTTP_${response.status}`, url)
      if (failure) throw failure
      throw aiError(502, `Поставщик ИИ вернул ошибку HTTP ${response.status}`)
    }
    return response
  } catch (error) {
    if (signal?.aborted || error.status) throw error
    if (worker) throw aiError(502, 'Нет связи с AI-воркером или истекло время ожидания')
    throw upstreamFailure('UPSTREAM_UNREACHABLE', url)
  }
}

function providerCost({ prompt_tokens, completion_tokens = 0 }, model) {
  if (!Number.isSafeInteger(prompt_tokens) || !Number.isSafeInteger(completion_tokens)) {
    throw aiError(502, 'API не вернул статистику токенов')
  }
  return {
    inputTokens: prompt_tokens, outputTokens: completion_tokens,
    costMicros: Math.ceil(prompt_tokens * model.inputRate + completion_tokens * model.outputRate)
  }
}

function openAiCompatibleAdapter(key, { endpoint, listModels }) {
  return {
    async check(model) {
      if (listModels) {
        const response = await request(`${endpoint}/models`, key, undefined, undefined, { timeout: 8000 })
        const { data } = await response.json()
        if (!Array.isArray(data) || !data.some(item => item?.id === model)) {
          throw upstreamFailure('MODEL_UNAVAILABLE')
        }
        return
      }
      await (await request(`${endpoint}/models/${encodeURIComponent(model)}`, key, undefined, undefined, { timeout: 8000 })).body?.cancel()
    },
    async embed(input, signal) {
      const result = await (await request(`${endpoint}/embeddings`, key, {
        model: embeddingModel, input, dimensions: embeddingDimensions, encoding_format: 'float'
      }, signal)).json().catch(() => null)
      if (signal?.aborted) signal.throwIfAborted()
      if (result?.model && result.model !== embeddingModel) throw upstreamFailure('EMBED_WRONG_MODEL')
      if (!Array.isArray(result?.data) || result.data.length !== input.length ||
          result.data.some(item => !Array.isArray(item?.embedding))) {
        throw upstreamFailure('EMBED_INVALID_RESPONSE')
      }
      if (result.data.some(item => item.embedding.length !== embeddingDimensions)) {
        throw upstreamFailure('EMBED_WRONG_DIMENSIONS')
      }
      const rows = result.data.sort((a, b) => a.index - b.index)
      if (rows.some((item, index) => item.index !== index || !item.embedding.every(Number.isFinite))) {
        throw upstreamFailure('EMBED_INVALID_RESPONSE')
      }
      const usage = Number.isSafeInteger(result.usage?.prompt_tokens) && result.usage.prompt_tokens >= 0
        ? providerCost(result.usage, { inputRate: embedRate(), outputRate: 0 })
        : undefined
      return { vectors: rows.map(item => item.embedding), usage }
    },
    async *stream(model, messages, signal) {
      const response = await request(`${endpoint}/chat/completions`, key, {
        model: model.id, messages, store: false, stream: true,
        stream_options: { include_usage: true }, max_completion_tokens: outputLimit
      }, signal)
      let done = false
      for await (const line of readLines(response.body)) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (data === '[DONE]') { done = true; break }
        const frame = JSON.parse(data)
        if (frame.error) throw aiError(502, 'Поставщик прервал генерацию')
        const text = frame.choices?.[0]?.delta?.content
        if (text) yield { text }
        if (frame.usage) yield { usage: providerCost(frame.usage, model) }
      }
      if (!done) throw aiError(502, 'Поток ответа прерван')
    }
  }
}

function localAdapter(upstream) {
  const key = process.env[upstream.keyVariable]?.trim()
  return key ? openAiCompatibleAdapter(key, upstream) : null
}

export function providerAdapter(id, { localOnly = false } = {}) {
  const upstream = activeUpstream()
  if (id !== 'openai' || !upstream) return null
  if (localOnly) return localAdapter(upstream)

  const base = process.env.AW_AI_SERVICE_URL?.trim().replace(/\/+$/, '')
  if (!base) return process.env.AW_AI_REQUIRE_WORKER === 'true' ? null : localAdapter(upstream)
  const secret = process.env.AW_AI_SERVICE_TOKEN?.trim()
  if (!secret || secret.length < 32) return null
  const provider = upstreamId()
  return {
    async check(model) {
      await (await request(`${base}/check`, secret, { provider, model }, undefined, { worker: true, timeout: 8000 })).body?.cancel()
    },
    async embed(input, signal) {
      return (await request(`${base}/embed`, secret, { provider, input }, signal, { worker: true })).json()
    },
    async *stream(model, messages, signal) {
      const response = await request(`${base}/chat`, secret, { provider, model: model.id, messages }, signal, { worker: true })
      let done = false
      for await (const line of readLines(response.body)) {
        const frame = JSON.parse(line)
        if (frame.error) throw aiError(502, 'Удалённый AI-сервис прервал генерацию')
        if (frame.done) { done = true; break }
        yield frame
      }
      if (!done) throw aiError(502, 'Удалённый AI-сервис закрыл поток')
    }
  }
}
