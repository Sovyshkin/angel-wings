<template>
  <div class="ai-workspace">
    <header class="ai-heading">
      <div>
        <h1>Angel Wings AI</h1>
        <p>Тестируйте ответы консультанта по документации Angel Wings.</p>
      </div>
      <nav class="ai-tabs" aria-label="Разделы Angel Wings AI">
        <button type="button" :aria-pressed="tab === 'chat'" @click="tab = 'chat'">Чат</button>
        <button type="button" :aria-pressed="tab === 'knowledge'" @click="tab = 'knowledge'">База знаний</button>
      </nav>
    </header>

    <p v-if="error" class="ai-error" role="alert">{{ error }}</p>

    <section v-show="tab === 'chat'" class="ai-grid" :class="{ 'no-history': !showHistory, 'no-settings': !showSettings }">
      <aside v-if="showHistory" class="ai-pane ai-history" aria-label="История диалогов">
        <div class="ai-pane-title"><h2>Диалоги</h2><button class="ai-icon" type="button" aria-label="Свернуть историю" @click="showHistory = false">‹</button></div>
        <button class="btn btn-primary ai-new" type="button" :disabled="busy || switching" @click="newChat">＋ Новый чат</button>
        <input v-model="search" class="input ai-search" type="search" placeholder="Поиск по диалогам" aria-label="Поиск по диалогам">
        <div class="ai-thread-list">
          <div v-for="chat in chats" :key="chat.id" class="ai-thread" :class="{ selected: active?.id === chat.id }">
            <form v-if="renaming === chat.id" class="ai-rename" @submit.prevent="renameChat(chat)">
              <input v-model="title" class="input" maxlength="120" aria-label="Название диалога" required @keydown.esc="renaming = ''">
              <button type="submit" class="ai-icon" aria-label="Сохранить название" :disabled="!title.trim()">✓</button>
              <button type="button" class="ai-icon" aria-label="Отменить переименование" @click="renaming = ''">×</button>
            </form>
            <template v-else>
              <button type="button" class="ai-thread-open" :disabled="busy || switching" :aria-current="active?.id === chat.id ? 'true' : undefined" @click="openChat(chat.id)">
                <span>{{ chat.title }}</span><small>{{ chat.lastMessageAt ? formatDate(chat.lastMessageAt) : 'Без сообщений' }}</small>
              </button>
              <button type="button" class="ai-icon" :aria-label="'Действия с диалогом ' + chat.title" :aria-expanded="menu === chat.id" @click="menu = menu === chat.id ? '' : chat.id">···</button>
              <div v-if="menu === chat.id" class="ai-thread-menu">
                <button type="button" @click="beginRename(chat)">Переименовать</button>
                <button type="button" :disabled="busy" @click="deleteChat(chat)">Удалить</button>
              </div>
            </template>
          </div>
          <p v-if="!chats.length" class="ai-muted ai-empty-list">{{ search ? 'Диалоги не найдены' : 'Здесь появятся ваши диалоги' }}</p>
        </div>
      </aside>

      <div class="ai-pane ai-chat">
        <div class="ai-pane-title ai-chat-title">
          <button v-if="!showHistory" class="ai-small" type="button" @click="showHistory = true">☰ Диалоги</button>
          <h2>{{ active?.title || 'Новый диалог' }}</h2>
          <button v-if="!showSettings" class="ai-small" type="button" @click="showSettings = true">Параметры</button>
        </div>
        <div ref="transcript" class="ai-transcript" :aria-busy="busy" @scroll.passive="updateFollow">
          <div v-if="!messages.length && !busy" class="ai-welcome">
            <span class="ai-mark" aria-hidden="true">✦</span>
            <h2>Чем помочь?</h2>
            <p>Задайте вопрос о продукте из базы знаний. В ответе можно проверить ссылки на опубликованные протоколы.</p>
            <button type="button" class="ai-suggestion" @click="setDraft('Какие характеристики продукта указаны в документации?')">Характеристики продукта ↗</button>
            <button type="button" class="ai-suggestion" @click="setDraft('Сравни продукты по опубликованным документам.')">Сравнение продуктов ↗</button>
          </div>
          <article v-for="message in messages" :key="message.id" class="ai-message" :class="'ai-message-' + message.role">
            <span class="ai-speaker">{{ message.role === 'user' ? 'Вы' : 'Angel Wings AI' }}</span>
            <p v-if="message.role === 'user'" class="ai-user-text">{{ message.text }}</p>
            <div v-else-if="message.text" class="ai-markdown" v-html="markdown.render(message.text)"></div>
            <div v-if="message.role === 'assistant' && message.status === 'COMPLETE' && cardsFor(message).length" class="ai-product-cards">
              <AiProductCard v-for="card in cardsFor(message)" :key="card.id" :card="card" />
            </div>
            <p v-if="message.status === 'RUNNING'" class="ai-processing"><i></i>{{ message.text ? 'Формируется ответ…' : 'Проверяем источники…' }}</p>
            <p v-if="message.status === 'STOPPED' || message.status === 'ERROR'" class="ai-muted">{{ message.status === 'STOPPED' ? 'Генерация остановлена' : 'Генерация прервалась' }}</p>
            <div v-if="message.role === 'assistant' && message.status !== 'RUNNING'" class="ai-message-tools">
              <button v-if="message.text" type="button" class="ai-small" @click="copy(message)">{{ copied === message.id ? 'Скопировано' : 'Копировать' }}</button>
              <button v-if="message.sources?.length" type="button" class="ai-small" @click="inspectReply(message)">Источники · {{ message.sources.length }}</button>
              <button v-if="message === latestReply" type="button" class="ai-small" :disabled="!canSend" @click="send(true)">Повторить ответ</button>
            </div>
          </article>
          <p v-if="busy && !messages.some(item => item.status === 'RUNNING')" class="ai-processing"><i></i>Готовим запрос…</p>
        </div>
        <form class="ai-composer" @submit.prevent="send()">
          <textarea ref="composer" v-model="draft" class="input" rows="2" maxlength="2000" placeholder="Сообщение для Angel Wings AI" aria-label="Сообщение для Angel Wings AI" @keydown="composerKey"></textarea>
          <div class="ai-composer-tools">
            <span class="ai-muted">{{ selectedProvider?.configured ? (dirty ? 'Сохраните параметры перед отправкой' : 'Enter — отправить · Shift + Enter — новая строка') : 'Подключите API в параметрах' }}</span>
            <button v-if="busy" type="button" class="btn btn-secondary" :disabled="stopping" @click="stop">{{ stopping ? 'Останавливаем…' : 'Остановить' }}</button>
            <button v-else type="submit" class="btn btn-primary" :disabled="!canSend || !draft.trim()">Отправить ↑</button>
          </div>
        </form>
      </div>

      <aside v-if="showSettings" class="ai-pane ai-settings" aria-label="Параметры тестирования">
        <div class="ai-pane-title"><h2>Параметры</h2><button class="ai-icon" type="button" aria-label="Свернуть параметры" @click="showSettings = false">›</button></div>
        <form v-if="config" class="ai-options" @submit.prevent="saveSettings">
          <label>Поставщик<select v-model="settings.provider" class="input" :disabled="busy" @change="selectProvider"><option v-for="provider in config.providers" :key="provider.id" :value="provider.id" :disabled="!provider.implemented">{{ provider.label }}{{ provider.implemented ? '' : ' · адаптер не подключён' }}</option></select></label>
          <label>Модель<select v-model="settings.model" class="input" :disabled="busy" @change="connection = null"><option v-for="model in selectedProvider?.models" :key="model.id" :value="model.id">{{ model.id }}</option></select></label>
          <div class="ai-connection"><span :class="'ai-state-' + connection?.state">{{ connectionLabel }}</span><button type="button" class="ai-small" :disabled="checking || !selectedProvider?.configured" @click="checkConnection">Проверить</button></div>
          <small v-if="connection?.error" class="ai-muted">{{ connection.error }}</small>
          <label>Аудитория<select v-model="settings.audience" class="input" :disabled="busy"><option value="customer">Покупатели</option><option value="specialist">Специалисты</option></select></label>
          <label>Системный промпт<textarea v-model="settings.prompt" class="input" rows="4" maxlength="2400" :disabled="busy" placeholder="Дополнения к формату и тону ответа"></textarea></label>
          <button type="submit" class="btn btn-secondary ai-save" :disabled="!dirty || busy || savingSettings">Сохранить параметры</button>
        </form>

        <div class="ai-metrics">
          <h3>{{ inspectedReply ? 'Выбранный ответ' : 'Последний ответ' }}</h3>
          <dl>
            <div><dt>Токены · ввод / вывод</dt><dd>{{ displayedReply?.inputTokens != null ? displayedReply.inputTokens + ' / ' + displayedReply.outputTokens : '—' }}</dd></div>
            <div><dt>{{ displayedReply?.inputTokens == null && displayedReply?.costMicros != null ? 'Резерв расходов' : 'Оценка стоимости' }}</dt><dd>{{ displayedReply?.costMicros != null ? formatCost(displayedReply.costMicros) : '—' }}</dd></div>
            <div><dt>Время</dt><dd>{{ displayedReply?.durationMs != null ? (displayedReply.durationMs / 1000).toFixed(1) + ' с' : '—' }}</dd></div>
          </dl>
          <h3>Источники</h3>
          <ul v-if="displayedReply?.sources?.length" class="ai-sources">
            <li v-for="source in displayedReply.sources" :key="source.ref">
              <a v-if="source.catalogProductId" class="ai-source" :href="'https://angel-wings.ru/product/' + source.catalogProductId" target="_blank" rel="noopener noreferrer"><b>{{ '[' + source.ref + '] ' + source.title }}</b><span>Каталог сайта</span></a>
              <a v-else-if="storeSourceLinks[source.kind]" class="ai-source" :href="storeSourceLinks[source.kind]" target="_blank" rel="noopener noreferrer"><b>{{ '[' + source.ref + '] ' + source.title }}</b></a>
              <button v-else class="ai-source" type="button" @click="openSource(source.versionId)"><b>{{ '[' + source.ref + '] ' + source.title }}</b><span>{{ source.product }} · версия {{ source.version }} · фрагмент {{ source.fragment }}</span></button>
            </li>
          </ul>
          <p v-else class="ai-muted">Здесь появятся источники ответа.</p>
        </div>
      </aside>
    </section>

    <AiKnowledge v-if="tab === 'knowledge'" :source-id="sourceId" />
  </div>
</template>

<script setup>
import axios from 'axios'
import MarkdownIt from 'markdown-it'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useAuthStore } from '../store/auth'
import AiKnowledge from '../components/ai/AiKnowledge.vue'
import AiProductCard from '../components/ai/AiProductCard.vue'
import './angelWingsAi.css'

const endpoint = '/api/admin/ai'
const markdown = new MarkdownIt({ html: false, breaks: true })
const storeSourceLinks = {
  catalog: 'https://angel-wings.ru/catalog',
  promotions: 'https://angel-wings.ru/cart',
  quote: 'https://angel-wings.ru/cart',
  support: 'https://angel-wings.ru/delivery-payment',
  contact: 'https://angel-wings.ru/contact'
}
markdown.disable('image')
markdown.validateLink = href => /^https?:\/\//i.test(href)
const defaultLink = markdown.renderer.rules.link_open
markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  tokens[index].attrSet('rel', 'noopener noreferrer')
  tokens[index].attrSet('target', '_blank')
  return defaultLink ? defaultLink(tokens, index, options, env, renderer) : renderer.renderToken(tokens, index, options)
}

const auth = useAuthStore()
const tab = ref('chat')
const sourceId = ref('')
const error = ref('')
const search = ref('')
const chats = ref([])
const active = ref(null)
const messages = ref([])
const menu = ref('')
const renaming = ref('')
const title = ref('')
const draft = ref('')
const busy = ref(false)
const stopping = ref(false)
const switching = ref(false)
const checking = ref(false)
const savingSettings = ref(false)
const copied = ref(null)
const inspectedReply = ref(null)
const showHistory = ref(window.innerWidth > 760)
const showSettings = ref(window.innerWidth >= 1200)
const config = ref(null)
const settings = reactive({ provider: 'openai', model: '', prompt: '', audience: 'customer' })
const connection = ref(null)
const transcript = ref(null)
const composer = ref(null)
const catalogCards = ref({})
let followsTail = true
let searchTimer
let listRequest
let streamRequest
let disposed = false

const productIdsFor = message => [...new Set((message.sources || [])
  .map(source => source.catalogProductId || source.linkedProductId).filter(Number.isSafeInteger))]
const cardsFor = message => productIdsFor(message).map(id => catalogCards.value[id]).filter(Boolean)
const catalogKey = computed(() => [...new Set(messages.value.flatMap(productIdsFor))].sort((a, b) => a - b).join(','))
watch(catalogKey, async (key, _, onCleanup) => {
  catalogCards.value = {}
  if (!key) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const ids = key.split(',')
  const batches = []
  for (let index = 0; index < ids.length; index += 40) {
    batches.push(axios.get(endpoint + '/catalog-cards', {
      params: { ids: ids.slice(index, index + 40).join(',') }, signal: controller.signal
    }))
  }
  const results = await Promise.allSettled(batches)
  if (controller.signal.aborted) return
  catalogCards.value = Object.fromEntries(results.flatMap(result =>
    result.status === 'fulfilled' ? result.value.data.map(card => [card.id, card]) : []))
  await scrollBottom()
})

const selectedProvider = computed(() => config.value?.providers.find(provider => provider.id === settings.provider))
const dirty = computed(() => config.value && Object.keys(settings).some(key => settings[key] !== config.value.settings[key]))
const canSend = computed(() => selectedProvider.value?.configured && !busy.value && !switching.value && !savingSettings.value && !dirty.value)
const latestReply = computed(() => messages.value.findLast(message => message.role === 'assistant'))
const displayedReply = computed(() => messages.value.find(message => message.id === inspectedReply.value) || latestReply.value)
const connectionLabel = computed(() => {
  if (checking.value) return 'Проверяем API…'
  if (!selectedProvider.value?.configured) return 'Требуется ключ API'
  return { connected: 'API доступен', error: 'Ошибка подключения', unconfigured: 'Требуется ключ API' }[connection.value?.state] || 'Подключение настроено'
})

const formatDate = date => new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(date))
const formatCost = micros => new Intl.NumberFormat('ru', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 }).format(micros / 1e6)
const diagnostic = error => error.response?.data?.error || error.message || 'Ошибка Angel Wings AI'

async function loadChats() {
  listRequest?.abort()
  const controller = new AbortController()
  listRequest = controller
  try {
    const { data } = await axios.get(endpoint + '/conversations', { params: { q: search.value }, signal: controller.signal })
    if (!controller.signal.aborted) chats.value = data
  } catch (cause) {
    if (!controller.signal.aborted) error.value = diagnostic(cause)
  }
}

async function openChat(id) {
  switching.value = true
  error.value = ''
  try {
    const { data } = await axios.get(endpoint + '/conversations/' + id)
    active.value = data
    messages.value = data.messages
    inspectedReply.value = null
    followsTail = true
    await scrollBottom()
  } catch (cause) {
    error.value = diagnostic(cause)
  } finally { switching.value = false }
}

async function createChat() {
  const { data } = await axios.post(endpoint + '/conversations')
  active.value = data
  messages.value = []
  inspectedReply.value = null
  await loadChats()
  return data
}

async function newChat() {
  error.value = ''
  switching.value = true
  try {
    await createChat()
    draft.value = ''
    composer.value?.focus()
  } catch (cause) {
    error.value = diagnostic(cause)
  } finally { switching.value = false }
}

function beginRename(chat) {
  menu.value = ''
  renaming.value = chat.id
  title.value = chat.title
}

async function renameChat(chat) {
  try {
    const { data } = await axios.patch(endpoint + '/conversations/' + chat.id, { title: title.value })
    if (active.value?.id === chat.id) active.value.title = data.title
    renaming.value = ''
    await loadChats()
  } catch (cause) { error.value = diagnostic(cause) }
}

async function deleteChat(chat) {
  menu.value = ''
  if (!window.confirm('Удалить диалог и его сообщения?')) return
  try {
    await axios.delete(endpoint + '/conversations/' + chat.id)
    if (active.value?.id === chat.id) {
      active.value = null
      messages.value = []
      draft.value = ''
    }
    await loadChats()
  } catch (cause) { error.value = diagnostic(cause) }
}

async function saveSettings() {
  savingSettings.value = true
  error.value = ''
  try {
    const { data } = await axios.put(endpoint + '/settings', { ...settings })
    Object.assign(settings, data)
    config.value.settings = data
  } catch (cause) { error.value = diagnostic(cause) }
  finally { savingSettings.value = false }
}

async function checkConnection() {
  checking.value = true
  const model = settings.model
  try {
    const { data } = await axios.post(endpoint + '/check', { provider: settings.provider, model })
    if (settings.model === model) connection.value = data
  } catch (cause) {
    if (settings.model === model) connection.value = { state: 'error', error: diagnostic(cause) }
  } finally { checking.value = false }
}

function selectProvider() {
  settings.model = selectedProvider.value?.models[0]?.id || ''
  connection.value = null
}

function updateFollow() {
  const pane = transcript.value
  if (pane) followsTail = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 65
}

async function scrollBottom() {
  await nextTick()
  if (followsTail && transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight
}

function setDraft(text) {
  draft.value = text
  composer.value?.focus()
}

function composerKey(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}

async function copy(message) {
  try {
    await navigator.clipboard.writeText(message.text)
    copied.value = message.id
  } catch { error.value = 'Не удалось скопировать ответ' }
}

function openSource(id) {
  sourceId.value = id
  tab.value = 'knowledge'
}

function inspectReply(message) {
  inspectedReply.value = message.id
  showSettings.value = true
  nextTick(() => document.querySelector('.ai-metrics')?.scrollIntoView({ block: 'nearest' }))
}

async function refreshAfterStop(chatId) {
  for (let attempt = 0; attempt < 8 && !disposed; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 270))
    const { data } = await axios.get(endpoint + '/conversations/' + chatId)
    if (!data.messages.some(message => message.status === 'RUNNING')) {
      active.value = data
      messages.value = data.messages
      return
    }
  }
  messages.value = messages.value.map(message => message.status === 'RUNNING' ? { ...message, status: 'STOPPED' } : message)
}

async function send(regenerate = false) {
  if (!canSend.value || (!regenerate && !draft.value.trim())) return
  const text = draft.value.trim()
  const controller = new AbortController()
  streamRequest = controller
  let chat, responseStarted = false, done = false, failure = ''
  error.value = ''
  busy.value = true
  followsTail = true

  try {
    chat = active.value || await createChat()
    const response = await fetch(endpoint + '/conversations/' + chat.id + '/generate', {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.token },
      body: JSON.stringify(regenerate ? { regenerate: true } : { text })
    })
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Не удалось начать генерацию')
    responseStarted = true
    if (!regenerate) {
      messages.value.push({ id: 'pending', role: 'user', text, status: 'COMPLETE' })
      if (draft.value.trim() === text) draft.value = ''
    }
    let reply
    const handleFrame = line => {
      if (!line.trim()) return
      const frame = JSON.parse(line)
      if (frame.type === 'start') {
        messages.value.push({ id: frame.id, role: 'assistant', text: '', status: 'RUNNING', sources: [] })
        reply = messages.value.at(-1)
      }
      if (frame.type === 'delta' && reply) reply.text += frame.text
      if (frame.type === 'done') {
        if (reply) Object.assign(reply, frame.message)
        failure = frame.failure || ''
        done = true
      }
      if (frame.type === 'error') throw new Error(frame.error)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      while (true) {
        const { done: closed, value } = await reader.read()
        if (closed) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()
        lines.forEach(handleFrame)
        await scrollBottom()
      }
      handleFrame(buffer + decoder.decode())
    } finally { reader.releaseLock() }
    if (!done) throw new Error('Поток прервался. Откройте диалог повторно или повторите ответ.')
    await openChat(chat.id)
    if (failure) error.value = failure
  } catch (cause) {
    if (!controller.signal.aborted) error.value = diagnostic(cause)
    if (chat && (responseStarted || controller.signal.aborted) && !disposed) {
      try { await refreshAfterStop(chat.id) } catch { /* The thread can be opened again when the API recovers. */ }
    }
  } finally {
    busy.value = false
    stopping.value = false
    streamRequest = undefined
    if (!disposed) void loadChats()
  }
}

function stop() {
  stopping.value = true
  streamRequest?.abort()
}

watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadChats, 220)
})

onMounted(async () => {
  try {
    const { data } = await axios.get(endpoint + '/config')
    config.value = data
    connection.value = data.status
    Object.assign(settings, data.settings)
  } catch (cause) {
    error.value = diagnostic(cause)
  }
  await loadChats()
  if (chats.value[0]) await openChat(chats.value[0].id)
})

onBeforeUnmount(() => {
  disposed = true
  clearTimeout(searchTimer)
  listRequest?.abort()
  streamRequest?.abort()
})
</script>
