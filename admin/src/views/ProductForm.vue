<template>
  <div class="product-form">
    <div class="page-header">
      <div class="header-left">
        <button type="button" @click="goBack" class="back-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
          </svg>
          Назад
        </button>
        <h1 class="page-title" style="font-size: 1.75rem; margin-bottom: 0.25rem;">
          {{ isEdit ? 'Редактирование товара' : 'Новый товар' }}
        </h1>
      </div>
    </div>
    
    <form @submit.prevent="handleSubmit" class="form-grid card">
      <div class="form-section">
        <h3 class="section-title">Основная информация</h3>
        
        <div class="form-group">
          <label class="form-label">Название *</label>
          <input type="text" v-model="form.title" required class="input" placeholder="CJC-1295">
        </div>
        
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">SKU</label>
            <input type="text" v-model="form.sku" class="input" placeholder="CJC-1295">
          </div>
          <div class="form-group">
            <label class="form-label">Цена *</label>
            <input type="number" v-model.number="form.price" required min="0" class="input" placeholder="4500">
          </div>
        </div>
        
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Себестоимость по умолчанию</label>
            <input type="number" v-model.number="form.costPrice" min="0" step="0.01" class="input" placeholder="Например 1800">
          </div>
          <div class="form-group">
            <label class="form-label">Старая цена</label>
            <input type="number" v-model.number="form.comparePrice" min="0" class="input" placeholder="5000">
          </div>
          <div class="form-group">
            <label class="form-label">На складе</label>
            <input type="number" v-model.number="form.stock" min="0" class="input" placeholder="25">
          </div>
          <div class="form-group">
            <label class="form-label">Вес (г) *</label>
            <input type="number" v-model.number="form.weight" required min="1" class="input" placeholder="500">
          </div>
          <div class="form-group package-size-group">
            <label class="form-label">Размер упаковки (см)</label>
            <div class="package-size-inputs">
              <label class="package-size-field">
                <span>Длина</span>
                <input type="number" v-model.number="form.packageLength" min="0" class="input" placeholder="0">
              </label>
              <span>×</span>
              <label class="package-size-field">
                <span>Ширина</span>
                <input type="number" v-model.number="form.packageWidth" min="0" class="input" placeholder="0">
              </label>
              <span>×</span>
              <label class="package-size-field">
                <span>Высота</span>
                <input type="number" v-model.number="form.packageHeight" min="0" class="input" placeholder="0">
              </label>
            </div>
            <small class="field-hint">Внутреннее поле для логистики, пользователям не показывается.</small>
          </div>
          <div class="form-group">
            <label class="form-label">Цикл повтора (дней)</label>
            <input type="number" v-model.number="form.repeatCycleDays" min="1" class="input" placeholder="Например 30">
            <small class="field-hint">Через сколько дней после покупки напоминать о повторном заказе. Если пусто, будет 30 дней.</small>
          </div>
        </div>
        <div v-if="isEdit" class="price-history">
          <h3>История цен</h3>
          <p v-if="!priceHistory.length">Изменений цены пока нет.</p>
          <div v-for="change in priceHistory" :key="change.id" class="price-history__row">
            <span>{{ new Date(change.createdAt).toLocaleString('ru-RU') }} · {{ change.source === 'BULK' ? 'Массовое изменение' : 'Редактирование' }}<br>Цена: {{ change.before.price }} ₽ → {{ change.after.price }} ₽ · Старая цена: {{ change.before.comparePrice ?? '—' }} → {{ change.after.comparePrice ?? '—' }} · Себестоимость: {{ change.before.costPrice }} → {{ change.after.costPrice }} ₽<small v-if="change.before.dosages.length"> · Цены дозировок сохранены</small></span>
            <button type="button" class="btn btn-secondary btn-sm" :disabled="loading" @click="restorePrice(change)">Вернуть прежние цены</button>
          </div>
        </div>
        
        <fieldset class="form-group category-picker">
          <legend class="form-label">Категории <span>{{ form.categoryIds.length }} выбрано</span></legend>
          <p class="field-hint">Товар появится в каждом выбранном разделе каталога.</p>
          <div class="category-picker__options">
            <label v-for="cat in categories" :key="cat.term_id" class="category-picker__option" :class="{ 'is-selected': form.categoryIds.includes(cat.term_id) }">
              <input v-model="form.categoryIds" type="checkbox" :value="cat.term_id">
              <span>{{ cat.name }}</span>
            </label>
            <span v-if="!categories.length" class="field-hint">Категорий пока нет</span>
          </div>
        </fieldset>

        <div class="form-group">
          <label class="form-label">Страна</label>
          <input type="text" v-model="form.country" class="input" placeholder="Россия">
        </div>
      </div>
      
      <div class="form-section">
        <h3 class="section-title">Описание</h3>
        
        <div class="form-group">
          <label class="form-label">Описание товара</label>
          <textarea v-model="form.description" rows="5" class="input" placeholder="Описание..."></textarea>
        </div>
        
        <div class="form-group">
          <label class="form-label">Характеристики</label>
          <div class="specs-editor">
            <div class="specs-list">
              <div class="spec-row" v-for="(spec, index) in specsArray" :key="index">
                <input
                  type="text"
                  v-model="spec.key"
                  class="input spec-key-input"
                  placeholder="Название характеристики"
                >
                <input
                  type="text"
                  v-model="spec.value"
                  class="input spec-value-input"
                  placeholder="Значение (например 99.9%)"
                >
                <button type="button" @click="removeSpec(index)" class="btn-remove-spec">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            </div>
            <button type="button" @click="addSpec" class="btn-add-spec">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Добавить характеристику
            </button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Дозировки, цены, себестоимость и остатки</label>
          <p class="dosage-cost-hint">Если себестоимость дозировки не указана, используется себестоимость по умолчанию. Скидка товара применяется к дозировкам с отдельной ценой; собственная старая цена дозировки задаёт для неё отдельную скидку.</p>
          <div class="specs-editor dosage-editor">
            <div class="specs-list">
              <div class="dosage-row" v-for="(item, index) in dosageVariants" :key="index">
                <label class="dosage-field dosage-field--name">
                  Дозировка
                  <input type="text" v-model="item.dosage" class="input" placeholder="Например, 50 мл">
                </label>
                <label class="dosage-field dosage-field--stock">
                  Остаток, шт.
                  <input type="number" v-model.number="item.quantity" min="0" class="input">
                </label>
                <label class="dosage-field dosage-field--price">
                  Цена, ₽
                  <input type="number" v-model.number="item.price" min="0" step="0.01" class="input">
                </label>
                <label class="dosage-field dosage-field--compare">
                  Старая цена, ₽
                  <input type="number" v-model.number="item.comparePrice" min="0" step="0.01" class="input">
                </label>
                <label class="dosage-field dosage-field--cost">
                  Себестоимость, ₽
                  <input type="number" v-model.number="item.costPrice" min="0" step="0.01" class="input">
                </label>
                <button type="button" @click="removeDosage(index)" class="btn-remove-spec dosage-remove"
                  :aria-label="`Удалить дозировку ${item.dosage || index + 1}`">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            </div>
            <div class="dosage-actions">
              <button type="button" @click="addDosage" class="btn-add-spec">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Добавить дозировку
              </button>
              <button type="button" @click="applyDosagesTotalToStock" class="btn btn-secondary btn-sync-stock">
                В общий остаток: {{ dosageTotal }}
              </button>
            </div>
          </div>
        </div>
        
      </div>

      <div class="form-section recommendations-section">
        <div class="recommendations-heading">
          <div>
            <h3 class="section-title">Рекомендации товаров</h3>
            <p>Настройте, что покупатель увидит под товаром и в корзине. Порядок можно менять стрелками.</p>
          </div>
          <span class="recommendations-limit">До 8 в каждом блоке</span>
        </div>

        <div class="recommendations-grid">
          <div v-for="placement in recommendationPlacements" :key="placement.key" class="recommendations-panel">
            <div class="recommendations-panel__heading">
              <span class="recommendations-panel__number">{{ placement.number }}</span>
              <div>
                <h4>{{ placement.title }}</h4>
                <p>{{ placement.description }}</p>
              </div>
            </div>

            <div v-if="recommendationIds[placement.key].length" class="recommendations-selected">
              <div v-for="(id, index) in recommendationIds[placement.key]" :key="id" class="recommendation-selected-item">
                <span class="recommendation-selected-item__position">{{ index + 1 }}</span>
                <span class="recommendation-selected-item__title">{{ recommendationTitle(id) }}</span>
                <button type="button" class="recommendation-move" :disabled="index === 0" :aria-label="`Поднять ${recommendationTitle(id)}`" @click="moveRecommendation(placement.key, index, -1)">↑</button>
                <button type="button" class="recommendation-move" :disabled="index === recommendationIds[placement.key].length - 1" :aria-label="`Опустить ${recommendationTitle(id)}`" @click="moveRecommendation(placement.key, index, 1)">↓</button>
                <button type="button" class="recommendation-remove" :aria-label="`Удалить ${recommendationTitle(id)}`" @click="removeRecommendation(placement.key, id)">×</button>
              </div>
            </div>
            <p v-else class="recommendations-empty">Пока нет рекомендаций для этого блока.</p>

            <div class="recommendations-add">
              <input v-model="recommendationSearch[placement.key]" type="search" class="input" :placeholder="'Найти товар по названию или артикулу'" :aria-label="`Поиск товаров для блока ${placement.title}`">
              <div class="recommendations-add__controls">
                <select v-model.number="recommendationPicker[placement.key]" class="input" :aria-label="`Выбрать товар для блока ${placement.title}`">
                  <option :value="0">{{ availableRecommendations(placement.key).length ? 'Выберите товар' : 'Нет подходящих товаров' }}</option>
                  <option v-for="candidate in availableRecommendations(placement.key)" :key="candidate.id" :value="candidate.id">{{ candidate.title }}</option>
                </select>
                <button type="button" class="btn btn-secondary" :disabled="!recommendationPicker[placement.key] || recommendationIds[placement.key].length >= 8" @click="addRecommendation(placement.key)">Добавить</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <div class="form-section">
        <h3 class="section-title">Изображение</h3>
        
        <div class="form-group">
          <label class="form-label">Фото товара</label>
          <p class="product-photo-hint">Единый формат на сайте — 1:1. Рекомендуем квадратное фото от 1200 × 1200 px на белом или прозрачном фоне, без лишних полей. Фото других пропорций отображается целиком.</p>
          <div class="file-input-wrapper">
            <input type="file" @change="handleFileChange" accept="image/*" class="file-input">
            <div class="file-input-trigger">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
              </svg>
              <span>Выбрать изображение</span>
            </div>
          </div>
          <div v-if="form.image" class="image-preview">
            <img :src="form.image" alt="Preview">
            <button type="button" @click="removeImage" class="remove-image">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Галерея (несколько фото)</label>
          <div class="file-input-wrapper">
            <input type="file" @change="handleGalleryFilesChange" accept="image/*" multiple class="file-input">
            <div class="file-input-trigger">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
              </svg>
              <span>Добавить фото в галерею</span>
            </div>
          </div>
          <div v-if="galleryPreviewUrls.length" class="gallery-preview-grid">
            <div class="gallery-preview-item" v-for="(imageUrl, index) in galleryPreviewUrls" :key="`${imageUrl}-${index}`">
              <img :src="imageUrl" alt="Gallery preview">
              <button type="button" @click="removeGalleryImage(index)" class="remove-image">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
      
      <div class="form-section">
        <h3 class="section-title">Настройки</h3>
        
        <div class="toggle-group">
          <label class="toggle">
            <input type="checkbox" v-model="form.featured" @change="handleFeaturedToggle">
            <span class="toggle-slider"></span>
            <span class="toggle-label">Популярный товар</span>
          </label>
        </div>

        <div v-if="form.featured" class="featured-position-panel">
          <div class="featured-position-heading">
            <div>
              <span class="featured-position-label">Позиция в блоке</span>
              <small>На главной странице показывается максимум 4 товара</small>
            </div>
            <span class="featured-position-value">№ {{ form.featuredPosition }}</span>
          </div>
          <div class="featured-position-options" role="radiogroup" aria-label="Позиция популярного товара">
            <label
              v-for="position in 4"
              :key="position"
              class="featured-position-option"
              :class="{ active: form.featuredPosition === position }"
            >
              <input v-model.number="form.featuredPosition" type="radio" :value="position">
              <span>{{ position }}</span>
            </label>
          </div>
          <small class="field-hint">Если позиция уже занята, этот товар заменит предыдущий в выбранном месте.</small>
        </div>
        
        <div class="toggle-group">
          <label class="toggle">
            <input type="checkbox" v-model="form.active" @change="handleActiveToggle">
            <span class="toggle-slider"></span>
            <span class="toggle-label">Активен (видим на сайте)</span>
          </label>
        </div>
        
        <div v-if="error" class="error-message">{{ error }}</div>
        <div v-if="success" class="success-message">{{ success }}</div>
        
        <div class="form-actions">
          <router-link :to="returnToProducts" class="btn btn-secondary">Отмена</router-link>
          <button type="submit" class="btn btn-primary" :disabled="loading">
            {{ loading ? 'Сохранение...' : 'Сохранить' }}
          </button>
        </div>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'

const route = useRoute()
const router = useRouter()

const API_URL = '/api/products'
const isEdit = computed(() => !!route.params.id)
const returnToProducts = computed(() => ({
  path: '/products',
  query: {
    ...(Number.isSafeInteger(Number(route.query.page)) && Number(route.query.page) > 1 ? { page: String(route.query.page) } : {}),
    ...(String(route.query.q || '').trim() ? { q: String(route.query.q).trim() } : {})
  }
}))

const form = ref({
  title: '',
  sku: '',
  price: 0,
  costPrice: 0,
  comparePrice: null,
  stock: 0,
  weight: 0,
  packageLength: 0,
  packageWidth: 0,
  packageHeight: 0,
  repeatCycleDays: null,
  categoryIds: [],
  description: '',
  specs: {},
  country: '',
  featured: false,
  featuredPosition: 1,
  active: true,
  image: null
})
const priceHistory = ref([])

async function fetchPriceHistory() {
  try {
    const { data } = await axios.get(`${API_URL}/${route.params.id}/price-history`)
    priceHistory.value = data.changes || []
  } catch { priceHistory.value = [] }
}

async function restorePrice(change) {
  if (!confirm(`Вернуть прежние цены товара от ${new Date(change.createdAt).toLocaleString('ru-RU')}?`)) return
  form.value.price = change.before.price
  form.value.comparePrice = change.before.comparePrice
  form.value.costPrice = change.before.costPrice
  for (const variant of dosageVariants.value) {
    const previous = change.before.dosages.find(item => item.dosage === variant.dosage)
    if (previous) Object.assign(variant, { price: previous.price, comparePrice: previous.comparePrice, costPrice: previous.costPrice })
  }
  await handleSubmit()
}

const specsArray = ref([])
const dosageVariants = ref([])
const categories = ref([])
const recommendationPlacements = [
  { key: 'product', number: '01', title: 'На странице товара', description: 'Покажем под описанием и характеристиками.' },
  { key: 'cart', number: '02', title: 'В корзине', description: 'Покажем, когда этот товар находится в корзине.' }
]
const recommendationOptions = ref([])
const recommendationIds = ref({ product: [], cart: [] })
const recommendationPicker = ref({ product: 0, cart: 0 })
const recommendationSearch = ref({ product: '', cart: '' })
const error = ref('')
const success = ref('')
const loading = ref(false)
const file = ref(null)
const mainImageRemoved = ref(false)
const galleryFiles = ref([])
const existingGalleryImages = ref([])
const galleryPreviewUrls = ref([])
const dosageTotal = computed(() =>
  dosageVariants.value.reduce((sum, item) => sum + Math.max(0, parseInt(item.quantity) || 0), 0)
)

function goBack() {
  router.push(returnToProducts.value)
}

async function fetchCategories() {
  const { data } = await axios.get(`/api/categories`)
  categories.value = data.categories
}

async function fetchRecommendationOptions() {
  try {
    const { data } = await axios.get('/api/admin/products', { params: { limit: 1000, active: true } })
    recommendationOptions.value = data.products || []
  } catch {
    error.value = 'Не удалось загрузить каталог для рекомендаций'
  }
}

function recommendationTitle(id) {
  return recommendationOptions.value.find(product => product.id === id)?.title || `Товар #${id}`
}

function availableRecommendations(placement) {
  const search = recommendationSearch.value[placement].trim().toLocaleLowerCase('ru')
  return recommendationOptions.value.filter(product =>
    product.id !== Number(route.params.id) &&
    !recommendationIds.value[placement].includes(product.id) &&
    (!search || `${product.title} ${product.sku || ''} ${product.slug || ''}`.toLocaleLowerCase('ru').includes(search))
  )
}

function addRecommendation(placement) {
  const id = Number(recommendationPicker.value[placement])
  if (!id || recommendationIds.value[placement].length >= 8 || !availableRecommendations(placement).some(product => product.id === id)) return
  recommendationIds.value[placement].push(id)
  recommendationPicker.value[placement] = 0
  recommendationSearch.value[placement] = ''
}

function removeRecommendation(placement, id) {
  recommendationIds.value[placement] = recommendationIds.value[placement].filter(item => item !== id)
}

function moveRecommendation(placement, index, direction) {
  const items = recommendationIds.value[placement]
  const destination = index + direction
  if (destination < 0 || destination >= items.length) return
  ;[items[index], items[destination]] = [items[destination], items[index]]
}

async function fetchProduct() {
  const { data } = await axios.get(`/api/admin/products/${route.params.id}`)
  const p = data.product
  form.value = {
    title: p.title,
    sku: p.sku || '',
    price: parseFloat(p.price),
    costPrice: parseFloat(p.costPrice || 0),
    comparePrice: p.comparePrice ? parseFloat(p.comparePrice) : null,
    stock: p.stock,
    weight: p.weight || 0,
    packageLength: p.packageLength || 0,
    packageWidth: p.packageWidth || 0,
    packageHeight: p.packageHeight || 0,
    repeatCycleDays: p.repeatCycleDays || null,
    categoryIds: p.categories?.map(category => category.id) || [],
    description: p.description,
    specs: p.specs || {},
    country: p.country || '',
    featured: p.featured,
    featuredPosition: p.featuredPosition || 1,
    active: p.active,
    image: p.image
  }
  existingGalleryImages.value = Array.isArray(p.images) ? [...p.images] : []
  galleryFiles.value = []
  mainImageRemoved.value = false
  galleryPreviewUrls.value = [...existingGalleryImages.value]
  const specs = p.specs || {}
  specsArray.value = jsonToSpecsArray(specs)
  dosageVariants.value = parseDosageVariants(specs)
  recommendationIds.value = {
    product: Array.isArray(p.productRecommendationIds) ? p.productRecommendationIds : [],
    cart: Array.isArray(p.cartRecommendationIds) ? p.cartRecommendationIds : []
  }
}

function handleFileChange(e) {
  file.value = e.target.files[0]
  if (file.value) {
    mainImageRemoved.value = false
    form.value.image = URL.createObjectURL(file.value)
  }
}

function removeImage() {
  form.value.image = null
  file.value = null
  mainImageRemoved.value = true
}

function handleGalleryFilesChange(e) {
  const incoming = Array.from(e.target.files || [])
  if (!incoming.length) return
  galleryFiles.value.push(...incoming)
  syncGalleryPreviewUrls()
}

function syncGalleryPreviewUrls() {
  const localUrls = galleryFiles.value.map(fileItem => URL.createObjectURL(fileItem))
  galleryPreviewUrls.value = [...existingGalleryImages.value, ...localUrls]
}

function removeGalleryImage(index) {
  if (index < existingGalleryImages.value.length) {
    existingGalleryImages.value.splice(index, 1)
  } else {
    const localIndex = index - existingGalleryImages.value.length
    galleryFiles.value.splice(localIndex, 1)
  }
  syncGalleryPreviewUrls()
}

function addSpec() {
  specsArray.value.push({ key: '', value: '' })
}

function removeSpec(index) {
  specsArray.value.splice(index, 1)
}

function addDosage() {
  dosageVariants.value.push({ dosage: '', quantity: 0, price: null, comparePrice: null, costPrice: null })
}

function removeDosage(index) {
  dosageVariants.value.splice(index, 1)
}

function parseDosageVariants(specs) {
  if (!Array.isArray(specs?.dosages)) return []

  return specs.dosages
    .map(item => ({
      dosage: typeof item?.dosage === 'string' ? item.dosage : '',
      quantity: Math.max(0, parseInt(item?.quantity) || 0),
      price: item?.price !== undefined && item?.price !== null ? Math.max(0, parseFloat(item.price) || 0) : null,
      comparePrice: item?.comparePrice !== undefined && item?.comparePrice !== null && item?.comparePrice !== '' ? Math.max(0, parseFloat(item.comparePrice) || 0) : null,
      costPrice: item?.costPrice !== undefined && item?.costPrice !== null && item?.costPrice !== '' ? Math.max(0, parseFloat(item.costPrice) || 0) : null
    }))
    .filter(item => item.dosage.trim() || item.quantity > 0)
}

function normalizeDosageVariants() {
  return dosageVariants.value
    .map(item => ({
      dosage: (item.dosage || '').trim(),
      quantity: Math.max(0, parseInt(item.quantity) || 0),
      price: item.price === '' || item.price === null || item.price === undefined
        ? null
        : Math.max(0, parseFloat(item.price) || 0),
      comparePrice: item.comparePrice === '' || item.comparePrice === null || item.comparePrice === undefined
        ? null
        : Math.max(0, parseFloat(item.comparePrice) || 0),
      costPrice: item.costPrice === '' || item.costPrice === null || item.costPrice === undefined
        ? null
        : Math.max(0, parseFloat(item.costPrice) || 0)
    }))
    .filter(item => item.dosage || item.quantity > 0)
}

function applyDosagesTotalToStock() {
  form.value.stock = dosageTotal.value
}

function handleFeaturedToggle() {
  if (form.value.featured && ![1, 2, 3, 4].includes(Number(form.value.featuredPosition))) {
    form.value.featuredPosition = 1
  }
}

function handleActiveToggle() {
  if (!form.value.active) form.value.featured = false
}

function specsToJson() {
  const obj = {}
  specsArray.value.forEach(s => {
    const key = s.key.trim()
    if (key && key !== 'dosages') {
      obj[key] = s.value
    }
  })
  const dosages = normalizeDosageVariants()
  if (dosages.length) obj.dosages = dosages
  return JSON.stringify(obj)
}

function jsonToSpecsArray(obj) {
  if (!obj || typeof obj !== 'object') return []
  return Object.entries(obj)
    .filter(([key]) => key !== 'dosages')
    .map(([key, value]) => ({ key, value }))
}

async function handleSubmit() {
  error.value = ''
  success.value = ''
  loading.value = true
  
  try {
    if (!Number.isFinite(Number(form.value.weight)) || Number(form.value.weight) <= 0) {
      error.value = 'Укажите корректный вес товара в граммах (больше 0)'
      loading.value = false
      return
    }

    const formData = new FormData()
    formData.append('title', form.value.title)
    formData.append('description', form.value.description)
    formData.append('price', form.value.price)
    formData.append('costPrice', form.value.costPrice || 0)
    if (form.value.comparePrice) formData.append('comparePrice', form.value.comparePrice)
    if (form.value.sku) formData.append('sku', form.value.sku)
    formData.append('stock', form.value.stock)
    formData.append('weight', form.value.weight)
    formData.append('packageLength', form.value.packageLength || 0)
    formData.append('packageWidth', form.value.packageWidth || 0)
    formData.append('packageHeight', form.value.packageHeight || 0)
    if (form.value.repeatCycleDays) formData.append('repeatCycleDays', form.value.repeatCycleDays)
    formData.append('specs', specsToJson())
    formData.append('productRecommendationIds', JSON.stringify(recommendationIds.value.product))
    formData.append('cartRecommendationIds', JSON.stringify(recommendationIds.value.cart))
    formData.append('featured', form.value.featured)
    formData.append('featuredPosition', form.value.featuredPosition)
    formData.append('active', form.value.active)
    if (form.value.country) formData.append('country', form.value.country)
    formData.append('categories', JSON.stringify(form.value.categoryIds))
    if (file.value) formData.append('image', file.value)
    if (isEdit.value && mainImageRemoved.value && !file.value) formData.append('removeMainImage', 'true')
    formData.append('existingImages', JSON.stringify(existingGalleryImages.value))
    galleryFiles.value.forEach(fileItem => formData.append('images', fileItem))
    
    if (isEdit.value) {
      await axios.put(`${API_URL}/${route.params.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      success.value = 'Товар обновлен!'
      await fetchPriceHistory()
    } else {
      await axios.post(API_URL, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      success.value = 'Товар создан!'
      setTimeout(() => router.push(returnToProducts.value), 1500)
    }
  } catch (e) {
    error.value = e.response?.data?.error || 'Ошибка сохранения'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchCategories()
  fetchRecommendationOptions()
  if (isEdit.value) { fetchProduct(); fetchPriceHistory() }
})
</script>

<style scoped>
.price-history { margin: 1rem 0; padding: 1rem; border: 1px solid var(--border); border-radius: 12px; }
.price-history__row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .75rem 0; border-top: 1px solid var(--border); }
@media (max-width: 640px) { .price-history__row { flex-direction: column; align-items: stretch; } }
.page-header {
  margin-bottom: 2rem;
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  align-self: flex-start;
  width: auto;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 0.875rem;
  color: var(--text-secondary);
  cursor: pointer;
  transition: var(--transition);
}

.back-link:hover {
  color: var(--accent);
}

.product-form {
  min-width: 0;
  container-type: inline-size;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  padding: 0;
  overflow: hidden;
}

.form-section {
  min-width: 0;
  padding: 2rem;
  border-right: 1px solid var(--border);
}

.form-section:last-child {
  border-right: none;
}

.form-section:first-child {
  border-radius: var(--radius) 0 0 var(--radius);
}

.form-section:last-child {
  border-radius: 0 var(--radius) var(--radius) 0;
}

.section-title {
  font-family: var(--font-display);
  font-size: 0.875rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-secondary);
  margin-bottom: 1.5rem;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.field-hint {
  display: block;
  margin-top: 0.45rem;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.45;
}

.category-picker {
  min-width: 0;
  padding: 0;
  border: 0;
}

.category-picker legend span {
  margin-left: 0.45rem;
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 500;
}

.category-picker__options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  margin-top: 0.85rem;
}

.category-picker__option {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  max-width: 100%;
  padding: 0.55rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: 0.82rem;
  cursor: pointer;
  transition: border-color 0.18s, background 0.18s, color 0.18s;
}

.category-picker__option.is-selected {
  border-color: var(--accent);
  background: rgba(166, 185, 248, 0.14);
  color: var(--text-primary);
}

.category-picker__option input {
  width: auto;
  margin: 0;
  accent-color: var(--accent);
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.package-size-group {
  grid-column: span 2;
}

.package-size-inputs {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
}

.package-size-inputs span {
  color: var(--text-muted);
  font-weight: 700;
}

.package-size-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.package-size-field span {
  color: var(--text-secondary);
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.file-input-wrapper {
  position: relative;
}

.file-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.file-input-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 2.5rem;
  background: var(--bg-secondary);
  border: 2px dashed var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: var(--transition);
  text-align: center;
}

.file-input-wrapper:hover .file-input-trigger {
  border-color: var(--accent);
  color: var(--accent);
}

.image-preview {
  position: relative;
  margin-top: 1rem;
  display: block;
  width: min(100%, 200px);
  aspect-ratio: 1;
  border-radius: var(--radius-sm);
  background: #fff;
}

.product-photo-hint {
  margin-bottom: .75rem;
  color: var(--text-secondary);
  font-size: .8rem;
  line-height: 1.5;
}

.image-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  border-radius: var(--radius-sm);
  display: block;
}

.gallery-preview-grid {
  margin-top: 1rem;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.gallery-preview-item {
  position: relative;
  border-radius: var(--radius-sm);
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg-secondary);
  aspect-ratio: 1;
}

.gallery-preview-item img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  background: #fff;
}

.remove-image {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--danger);
  border-radius: 50%;
  color: white;
  border: 2px solid var(--bg-card);
}

.toggle-group {
  margin-bottom: 1rem;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
}

.toggle input {
  display: none;
}

.toggle-slider {
  position: relative;
  width: 48px;
  height: 26px;
  background: var(--bg-secondary);
  border-radius: 13px;
  transition: var(--transition);
  flex-shrink: 0;
}

.toggle-slider::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  background: var(--text-muted);
  border-radius: 50%;
  transition: var(--transition);
}

.toggle input:checked + .toggle-slider {
  background: var(--accent);
}

.toggle input:checked + .toggle-slider::after {
  left: 25px;
  background: white;
}

.toggle-label {
  font-size: 0.9375rem;
}

.featured-position-panel {
  margin: 0.25rem 0 1.25rem;
  padding: 1rem;
  border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--border));
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--accent) 7%, var(--bg-secondary));
}

.featured-position-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.85rem;
}

.featured-position-heading > div {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.featured-position-heading small {
  color: var(--text-muted);
  font-size: 0.75rem;
  line-height: 1.4;
}

.featured-position-label {
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 700;
}

.featured-position-value {
  flex: 0 0 auto;
  color: var(--accent);
  font-family: var(--font-display);
  font-size: 0.8125rem;
  font-weight: 700;
}

.featured-position-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}

.featured-position-option {
  height: 42px;
  display: grid;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg-card);
  color: var(--text-secondary);
  font-family: var(--font-display);
  font-weight: 700;
  cursor: pointer;
  transition: var(--transition);
}

.featured-position-option:hover {
  border-color: var(--accent);
  color: var(--text-primary);
}

.featured-position-option.active {
  border-color: var(--accent);
  background: var(--accent);
  color: white;
  box-shadow: 0 8px 22px color-mix(in srgb, var(--accent) 24%, transparent);
}

.featured-position-option input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.featured-position-panel .field-hint {
  margin-top: 0.75rem;
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 1rem;
  margin-top: 1.5rem;
}

.form-actions .btn {
  flex-shrink: 0;
  max-width: 100%;
}

/* The expanded sidebar reduces the editor width without changing the viewport. */
@container (max-width: 900px) {
  .form-grid { grid-template-columns: minmax(0, 1fr); }
  .form-section { border-right: 0; border-bottom: 1px solid var(--border); }
  .form-section:last-child { border-bottom: 0; }
  .form-section:first-child { border-radius: var(--radius) var(--radius) 0 0; }
  .form-section:last-child { border-radius: 0 0 var(--radius) var(--radius); }
  .recommendations-grid { grid-template-columns: minmax(0, 1fr); }
}

.error-message {
  background: var(--danger);
  color: white;
  padding: 1rem;
  border-radius: var(--radius-sm);
  margin-top: 1rem;
}

.success-message {
  background: #22c55e22;
  color: #22c55e;
  padding: 1rem;
  border-radius: var(--radius-sm);
  margin-top: 1rem;
}

.font-mono {
  font-family: var(--font-body);
  font-size: 0.8125rem;
}

.specs-editor {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.specs-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.spec-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.spec-key-input {
  flex: 1;
  min-width: 100px;
}

.spec-value-input {
  flex: 2;
  min-width: 140px;
}

.dosage-editor {
  container: dosage-editor / inline-size;
}

.dosage-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, .8fr) repeat(3, minmax(0, 1fr)) auto;
  grid-template-areas: "name stock price compare cost remove";
  align-items: end;
  gap: .65rem;
  padding: .8rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.dosage-field {
  display: grid;
  gap: .3rem;
  min-width: 0;
  color: var(--text-secondary);
  font-size: .75rem;
  line-height: 1.35;
}

.dosage-field .input {
  width: 100%;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

.dosage-field--name { grid-area: name; }
.dosage-field--stock { grid-area: stock; }
.dosage-field--price { grid-area: price; }
.dosage-field--compare { grid-area: compare; }
.dosage-field--cost { grid-area: cost; }
.dosage-remove { grid-area: remove; align-self: end; }

@container dosage-editor (max-width: 640px) {
  .dosage-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px;
    grid-template-areas:
      "name name remove"
      "stock price price"
      "compare cost cost";
  }
}

@container dosage-editor (max-width: 450px) {
  .dosage-actions { grid-template-columns: minmax(0, 1fr); }
}

@container dosage-editor (max-width: 300px) {
  .dosage-row {
    grid-template-columns: minmax(0, 1fr) 36px;
    grid-template-areas:
      "name remove"
      "stock stock"
      "price price"
      "compare compare"
      "cost cost";
  }
}

.dosage-cost-hint {
  margin: -.15rem 0 .75rem;
  color: var(--text-secondary);
  font-size: .8125rem;
  line-height: 1.45;
}

.dosage-actions {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.75rem;
}

.btn-sync-stock {
  white-space: nowrap;
}

.btn-remove-spec {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--danger);
  border-radius: var(--radius-sm);
  color: white;
  flex-shrink: 0;
}

.btn-add-spec {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  font-size: 0.875rem;
  transition: var(--transition);
  width: 100%;
}

.btn-add-spec:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.recommendations-section {
  grid-column: 1 / -1;
  border-top: 1px solid var(--border);
}

.recommendations-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.recommendations-heading .section-title { margin-bottom: 0.45rem; }
.recommendations-heading p,
.recommendations-panel__heading p { color: var(--text-secondary); font-size: 0.875rem; line-height: 1.5; }
.recommendations-limit { color: var(--accent); font-size: 0.75rem; white-space: nowrap; letter-spacing: 0.04em; }
.recommendations-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.recommendations-panel { min-width: 0; padding: 1.4rem; border: 1px solid var(--border); border-radius: 18px; background: var(--bg-secondary); }
.recommendations-panel__heading { display: flex; align-items: start; gap: 0.8rem; margin-bottom: 1.1rem; }
.recommendations-panel__number { color: var(--accent); font-family: monospace; font-size: 0.75rem; line-height: 1.7rem; }
.recommendations-panel__heading h4 { color: var(--text-primary); font-size: 1rem; margin: 0 0 0.25rem; }
.recommendations-selected { display: grid; gap: 0.45rem; margin-bottom: 1rem; }
.recommendation-selected-item { display: flex; align-items: center; gap: 0.45rem; min-width: 0; padding: 0.5rem 0.55rem; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card); }
.recommendation-selected-item__position { color: var(--accent); font-size: 0.75rem; min-width: 1.4rem; text-align: center; }
.recommendation-selected-item__title { color: var(--text-primary); font-size: 0.85rem; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.recommendation-move,
.recommendation-remove { flex: 0 0 1.75rem; height: 1.75rem; border: 0; border-radius: 7px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.recommendation-remove { color: var(--danger); font-size: 1.1rem; }
.recommendation-move:hover:not(:disabled),
.recommendation-remove:hover { background: var(--bg-hover); color: var(--text-primary); }
.recommendation-move:disabled { opacity: 0.3; cursor: default; }
.recommendations-empty { color: var(--text-muted); font-size: 0.825rem; padding: 0.65rem 0; }
.recommendations-add { display: grid; gap: 0.55rem; margin-top: 0.9rem; }
.recommendations-add__controls { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.55rem; }
.recommendations-add .input { width: 100%; min-width: 0; color: var(--text-primary); background: var(--bg-card); }
.recommendations-add select option { color: var(--text-primary); background: var(--bg-card); }
.recommendations-add .btn { white-space: nowrap; }

@media (max-width: 900px) {
  .recommendations-grid { grid-template-columns: 1fr; }
}

@media (max-width: 1024px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .form-section {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .form-section:last-child {
    border-bottom: none;
  }

  .form-section:first-child {
    border-radius: var(--radius) var(--radius) 0 0;
  }

  .form-section:last-child {
    border-radius: 0 0 var(--radius) var(--radius);
  }
}

@media (max-width: 640px) {
  .recommendations-heading { flex-direction: column; }
  .recommendations-panel { padding: 1rem; }
  .recommendations-add__controls { grid-template-columns: 1fr; }
  .page-header {
    margin-bottom: 1.5rem;
  }

  .form-section {
    padding: 1.5rem 1rem;
  }

  .section-title {
    margin-bottom: 1rem;
    font-size: 0.75rem;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 0.75rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .package-size-group {
    grid-column: auto;
  }

  .package-size-inputs {
    grid-template-columns: 1fr;
  }

  .package-size-inputs span {
    display: none;
  }

  .package-size-field span {
    display: inline;
  }

  .form-label {
    font-size: 0.8125rem;
  }

  .file-input-trigger {
    padding: 1.5rem;
  }

  .gallery-preview-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .form-actions {
    flex-direction: column-reverse;
    gap: 0.75rem;
    margin-top: 1rem;
  }

  .form-actions .btn {
    width: 100%;
    justify-content: center;
  }

  .spec-row {
    flex-wrap: wrap;
  }

  .spec-key-input,
  .spec-value-input {
    flex: 1 1 100%;
    min-width: unset;
  }

  .dosage-actions {
    grid-template-columns: 1fr;
  }

  .btn-remove-spec {
    align-self: flex-end;
    margin-top: 0.25rem;
  }
}
</style>
