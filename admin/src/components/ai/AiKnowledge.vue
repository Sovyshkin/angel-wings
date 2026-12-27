<template>
  <section class="ai-pane ai-library" aria-labelledby="ai-knowledge-title">
    <div class="ai-pane-title">
      <h2 id="ai-knowledge-title">База знаний</h2>
      <button v-if="!uploadOpen" class="btn btn-primary" type="button" @click="startUpload()">＋ Загрузить документ</button>
    </div>
    <p v-if="error" class="ai-error" role="alert">{{ error }}</p>

    <form v-if="uploadOpen" class="ai-upload" @submit.prevent="upload">
      <h3>{{ replacing ? 'Новая версия · ' + replacing.productTitle : 'Новый документ' }}</h3>
      <div v-if="!replacing" class="ai-upload-fields">
        <label>Поиск товара<input v-model="query" class="input" type="search" placeholder="Название или артикул"></label>
        <label>Товар<select v-model="productId" class="input" required><option value="" disabled>Выберите товар из каталога</option><option v-for="item in products" :key="item.id" :value="item.id">{{ item.title }}</option></select></label>
      </div>
      <label>Файл PDF или DOCX · до 8 МБ<input class="input" type="file" accept=".pdf,.docx" required @change="file = $event.target.files[0]"></label>
      <div class="ai-actions">
        <button class="btn btn-primary" type="submit" :disabled="saving || !file">{{ saving ? 'Извлекаем текст…' : 'Загрузить на проверку' }}</button>
        <button class="btn btn-secondary" type="button" :disabled="saving" @click="uploadOpen = false">Отмена</button>
      </div>
    </form>

    <section v-if="detail" class="ai-document-detail" aria-label="Просмотр версии документа">
      <div class="ai-pane-title">
        <div><h3>{{ detail.document.productTitle }}</h3><span class="ai-muted">{{ detail.filename }} · версия {{ detail.number }}</span></div>
        <button class="ai-icon" type="button" aria-label="Закрыть просмотр" @click="detail = null">×</button>
      </div>
      <div class="ai-actions">
        <span class="ai-doc-status">{{ statuses[detail.status] || detail.status }}</span>
        <button type="button" class="ai-small" @click="download(detail)">Скачать оригинал</button>
        <button v-if="canRetryExtraction(detail)" type="button" class="ai-small" :disabled="working" @click="retryExtraction(detail)">Повторить извлечение</button>
      </div>
      <p v-if="detail.error && detail.error !== error" class="ai-error">{{ detail.error }}</p>
      <pre v-if="detail.extracted" class="ai-extracted">{{ detail.extracted }}</pre>
      <div v-if="canPublish(detail)" class="ai-approval">
        <label><input v-model="approved" type="checkbox" :disabled="working"> Я проверил текст и разрешаю передать его поставщику ИИ для индексации и ответов.</label>
        <button class="btn btn-primary" type="button" :disabled="!approved || working" @click="publish(detail)">{{ working ? 'Индексируем…' : 'Опубликовать версию' }}</button>
      </div>
    </section>

    <p v-if="loading" class="ai-muted">Загружаем документы…</p>
    <p v-else-if="!documents.length" class="ai-library-empty ai-muted">Документов пока нет. Загрузите PDF или DOCX и привяжите его к товару.</p>

    <article v-for="document in documents" :key="document.id" class="ai-document">
      <div class="ai-document-header">
        <h3>{{ document.productTitle }}</h3>
        <div class="ai-actions">
          <button type="button" class="ai-small" :disabled="saving" @click="startUpload(document)">Заменить файл</button>
          <button type="button" class="ai-small ai-danger" :disabled="working" @click="removeDocument(document)">Удалить документ</button>
        </div>
      </div>
      <ul class="ai-versions">
        <li v-for="version in document.versions" :key="version.id">
          <button type="button" class="ai-version-link" @click="openVersion(version.id)"><b>Версия {{ version.number }}</b><span>{{ version.filename }}</span></button>
          <span class="ai-doc-status" :class="{ 'is-published': version.status === 'PUBLISHED' }">{{ statuses[version.status] || version.status }}</span>
          <button v-if="!['PUBLISHED', 'INDEXING'].includes(version.status)" type="button" class="ai-small" :aria-label="'Удалить версию ' + version.number" @click="removeVersion(version)">×</button>
        </li>
      </ul>
    </article>
  </section>
</template>

<script setup>
import axios from 'axios'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({ sourceId: { type: String, default: '' } })
const endpoint = '/api/admin/ai'
const statuses = {
  PROCESSING: 'Извлечение текста', REVIEW: 'На проверке', FAILED: 'Ошибка извлечения',
  INDEXING: 'Индексация', INDEX_FAILED: 'Ошибка индексации', PUBLISHED: 'Опубликована', ARCHIVED: 'Архив'
}
const documents = ref([])
const products = ref([])
const detail = ref(null)
const error = ref('')
const loading = ref(true)
const saving = ref(false)
const working = ref(false)
const approved = ref(false)
const uploadOpen = ref(false)
const replacing = ref(null)
const query = ref('')
const productId = ref('')
const file = ref(null)
let timer
let productRequest
let versionRequest

const message = cause => cause.response?.data?.error || cause.message || 'Ошибка работы с документом'
const canPublish = version => ['REVIEW', 'INDEX_FAILED'].includes(version.status) ||
  (version.status === 'INDEXING' && Date.now() - new Date(version.updatedAt).getTime() > 120_000)
const canRetryExtraction = version => version.status === 'FAILED' ||
  (version.status === 'PROCESSING' && Date.now() - new Date(version.updatedAt).getTime() > 45_000)

async function loadDocuments() {
  try {
    const { data } = await axios.get(endpoint + '/documents')
    documents.value = data
  } catch (cause) { error.value = message(cause) }
  finally { loading.value = false }
}

async function loadProducts() {
  productRequest?.abort()
  const controller = new AbortController()
  productRequest = controller
  try {
    const { data } = await axios.get(endpoint + '/products', { params: { q: query.value }, signal: controller.signal })
    if (!controller.signal.aborted) {
      products.value = data
      if (!data.some(item => item.id === productId.value)) productId.value = ''
    }
  } catch (cause) {
    if (!controller.signal.aborted) error.value = message(cause)
  }
}

async function startUpload(document = null) {
  uploadOpen.value = false
  await nextTick()
  replacing.value = document
  error.value = ''
  file.value = null
  query.value = ''
  productId.value = ''
  uploadOpen.value = true
  if (!document) void loadProducts()
}

async function upload() {
  saving.value = true
  error.value = ''
  try {
    const form = new FormData()
    form.append('file', file.value)
    if (!replacing.value) form.append('productId', productId.value)
    const path = replacing.value ? '/documents/' + replacing.value.id + '/versions' : '/documents'
    const { data } = await axios.post(endpoint + path, form)
    uploadOpen.value = false
    await loadDocuments()
    await openVersion(data.id)
  } catch (cause) { error.value = message(cause) }
  finally { saving.value = false }
}

async function openVersion(id) {
  approved.value = false
  versionRequest?.abort()
  const controller = new AbortController()
  versionRequest = controller
  try {
    const { data } = await axios.get(endpoint + '/versions/' + id, { signal: controller.signal })
    if (!controller.signal.aborted) detail.value = data
  } catch (cause) {
    if (!controller.signal.aborted) error.value = message(cause)
  }
}

async function publish(version) {
  error.value = ''
  working.value = true
  const id = version.id
  detail.value = { ...version, status: 'INDEXING' }
  try {
    await axios.post(endpoint + '/versions/' + id + '/publish', { approved: true })
  } catch (cause) { error.value = message(cause) }
  finally {
    await loadDocuments()
    if (detail.value?.id === id) await openVersion(id)
    working.value = false
  }
}

async function retryExtraction(version) {
  const id = version.id
  working.value = true
  error.value = ''
  detail.value = { ...version, status: 'PROCESSING', error: null }
  try {
    await axios.post(endpoint + '/versions/' + id + '/extract')
  } catch (cause) {
    error.value = message(cause)
  } finally {
    await loadDocuments()
    if (detail.value?.id === id) await openVersion(id)
    working.value = false
  }
}

async function download(version) {
  try {
    const { data } = await axios.get(endpoint + '/versions/' + version.id + '/file', { responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = version.filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (cause) { error.value = message(cause) }
}

async function removeDocument(document) {
  if (!window.confirm('Удалить документ и все его версии?')) return
  try {
    await axios.delete(endpoint + '/documents/' + document.id)
    if (document.versions.some(version => version.id === detail.value?.id)) detail.value = null
    await loadDocuments()
  } catch (cause) { error.value = message(cause) }
}

async function removeVersion(version) {
  if (!window.confirm('Удалить версию документа?')) return
  try {
    await axios.delete(endpoint + '/versions/' + version.id)
    if (detail.value?.id === version.id) detail.value = null
    await loadDocuments()
  } catch (cause) { error.value = message(cause) }
}

watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(loadProducts, 200)
})
watch(() => props.sourceId, id => { if (id) void openVersion(id) }, { immediate: true })
onMounted(loadDocuments)
onBeforeUnmount(() => {
  clearTimeout(timer)
  productRequest?.abort()
  versionRequest?.abort()
})
</script>
