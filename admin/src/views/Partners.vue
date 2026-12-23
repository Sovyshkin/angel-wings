<template>
  <div class="partners-page">
    <div class="page-header">
      <div>
        <h1 class="page-title" style="font-size: 1.75rem; margin-bottom: 0.25rem;">Партнёры</h1>
        <p class="page-subtitle">Управление партнёрской программой</p>
      </div>
      <div class="page-actions">
        <OrderReportExport :loading="exportLoading" button-text="Выгрузить отчёт" title="Отчёт по всем партнёрам" description="Заказы партнёров · по дате создания" menu-id="partners-report-period" @export="exportAllPartnerOrders" />
        <button @click="openModal()" class="btn btn-primary">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          <span class="btn-text">Добавить партнёра</span>
        </button>
      </div>
    </div>

    <div class="stats-grid" style="margin-bottom: 2rem;">
      <div class="stat-card card">
        <div class="stat-card__value">{{ stats.partnersCount || 0 }}</div>
        <div class="stat-card__label">Партнёров в программе</div>
      </div>
      <div class="stat-card card">
        <div class="stat-card__value">{{ stats.promoCodesCount || 0 }}</div>
        <div class="stat-card__label">Промокодов</div>
      </div>
      <div class="stat-card card">
        <div class="stat-card__value">{{ stats.activeBindings || 0 }}</div>
        <div class="stat-card__label">Активных привязок</div>
      </div>
      <div class="stat-card card">
        <div class="stat-card__value">{{ formatCurrency(stats.totalCommissions || 0) }}</div>
        <div class="stat-card__label">Всего комиссий</div>
      </div>
      <div class="stat-card card">
        <div class="stat-card__value">{{ formatCurrency(totalAvailableBalance) }}</div>
        <div class="stat-card__label">{{ archivedView ? 'Балансы партнёров в архиве' : 'Сумма балансов партнёров' }}</div>
      </div>
    </div>

    <div class="archive-filter">
      <button class="btn btn-secondary" type="button" @click="showArchived(false)" :aria-pressed="!archivedView" :disabled="loading">В программе</button>
      <button class="btn btn-secondary" type="button" @click="showArchived(true)" :aria-pressed="archivedView" :disabled="loading">Архив</button>
    </div>

    <AdminSearchPanel
      v-model="search"
      :total="filteredPartners.length"
      placeholder="Поиск по имени, email, ID, проценту, статусу или сумме комиссии"
      total-label="партнёров"
      found-label="партнёров найдено"
    />

    <div v-if="loading" class="loading-state">
      <div class="spinner"></div>
    </div>

    <div v-else>
      <div class="table-wrapper card">
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Имя</th>
              <th>Email</th>
              <th>Процент</th>
              <th>Пользователей</th>
              <th>Заказов</th>
              <th>Комиссия</th>
              <th>Баланс</th>
              <th>Статус</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="partner in filteredPartners" :key="partner.id" class="clickable-row" @click="goToPartner(partner.id)">
              <td class="cell-id">{{ partner.id }}</td>
              <td class="cell-name">{{ partner.user.name }}</td>
              <td class="cell-email">{{ partner.user.email }}</td>
              <td>
                <div v-if="!archivedView" class="percentage-edit">
                  <input type="number" :value="partner.percentage" @blur="updatePercentage(partner.id, $event.target.value)"
                    min="0" max="100" step="0.5" class="input input-sm">
                  <span>%</span>
                </div>
                <span v-else>{{ partner.percentage }}%</span>
              </td>
              <td class="cell-num">{{ partner.usersCount }}</td>
              <td class="cell-num">{{ partner.ordersCount }}</td>
              <td class="cell-amount">{{ formatCurrency(partner.totalCommission) }}</td>
              <td class="cell-balance">
                <div class="balance-stack">
                  <strong>{{ formatCurrency(getAvailableBalance(partner)) }}</strong>
                  <span v-if="getPendingPayouts(partner) > 0">Заморожено: {{ formatCurrency(getPendingPayouts(partner)) }}</span>
                </div>
              </td>
              <td>
                <label v-if="!archivedView" class="toggle">
                  <input type="checkbox" :checked="partner.isActive" @change="toggleActive(partner.id, $event.target.checked)">
                  <span class="toggle-slider"></span>
                </label>
                <span v-else>В архиве</span>
              </td>
              <td>
                <button v-if="!archivedView" @click.stop="deletePartner(partner.id)" class="action-btn danger" title="Убрать из программы" aria-label="Убрать партнёра из программы">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                  </svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="partners-cards">
        <div v-for="partner in filteredPartners" :key="`mobile-partner-${partner.id}`" class="partner-card card">
          <button class="partner-card__link" @click="goToPartner(partner.id)">
            <div class="partner-card__name">{{ partner.user.name }}</div>
            <div class="partner-card__email">{{ partner.user.email }}</div>
          </button>

          <div class="partner-card__stats">
            <div><span>Пользователи:</span><strong>{{ partner.usersCount }}</strong></div>
            <div><span>Заказы:</span><strong>{{ partner.ordersCount }}</strong></div>
            <div><span>Комиссия:</span><strong>{{ formatCurrency(partner.totalCommission) }}</strong></div>
            <div><span>Баланс:</span><strong>{{ formatCurrency(getAvailableBalance(partner)) }}</strong></div>
            <div v-if="getPendingPayouts(partner) > 0"><span>Заморожено:</span><strong>{{ formatCurrency(getPendingPayouts(partner)) }}</strong></div>
          </div>

          <div v-if="!archivedView" class="partner-card__controls">
            <label class="form-label">Процент комиссии</label>
            <div class="percentage-edit">
              <input
                type="number"
                :value="partner.percentage"
                @blur="updatePercentage(partner.id, $event.target.value)"
                min="0"
                max="100"
                step="0.5"
                class="input input-sm"
              >
              <span>%</span>
            </div>
            <label class="toggle">
              <input type="checkbox" :checked="partner.isActive" @change="toggleActive(partner.id, $event.target.checked)">
              <span class="toggle-slider"></span>
              <span class="toggle-label">{{ partner.isActive ? 'Активен' : 'Отключён' }}</span>
            </label>
          </div>

          <div v-else class="partner-card__archived">В архиве · комиссия {{ partner.percentage }}%</div>

          <div class="partner-card__actions">
            <button class="btn btn-secondary btn-sm" @click="goToPartner(partner.id)">Подробнее</button>
            <button v-if="!archivedView" class="btn btn-danger btn-sm" @click="deletePartner(partner.id)">Убрать</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showModal" class="modal-overlay">
      <div class="modal card">
        <div class="modal-header">
          <h3 class="modal-title">Новый партнёр</h3>
          <button @click="closeModal" class="modal-close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <form @submit.prevent="handleSubmit" class="modal-form">
          <div class="form-group">
            <label class="form-label">Имя</label>
            <input type="text" v-model="form.name" required class="input" placeholder="Иван Петров">
          </div>

          <div class="form-group">
            <label class="form-label">Email</label>
            <input type="email" v-model="form.email" required class="input" placeholder="partner@example.com">
          </div>

          <div class="form-group">
            <label class="form-label">Телефон</label>
            <input type="tel" v-phone-mask v-model="form.phone" class="input" placeholder="+7 (999) 123-45-67">
          </div>

          <div class="form-group">
            <label class="form-label">Процент комиссии</label>
            <input type="number" v-model="form.percentage" required class="input" min="0" max="100" step="0.5" placeholder="5">
          </div>

          <div v-if="error" class="error-message">{{ error }}</div>

          <div class="modal-actions">
            <button type="button" @click="closeModal" class="btn btn-secondary">Отмена</button>
            <button type="submit" class="btn btn-primary" :disabled="loadingForm">Создать</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import AdminSearchPanel from '../components/AdminSearchPanel.vue'
import OrderReportExport from '../components/OrderReportExport.vue'

const router = useRouter()
const route = useRoute()
const API_URL = '/api/admin/partners'
const STATS_URL = '/api/admin/partners/stats/partner'
const PARTNERS_PAGE_SIZE = 50

const partners = ref([])
const stats = ref({})
const loading = ref(true)
const showModal = ref(false)
const error = ref('')
const loadingForm = ref(false)
const search = ref('')
const exportLoading = ref(false)
const archivedView = ref(route.query.archived === '1')

function showArchived(value) {
  if (archivedView.value === value) return
  archivedView.value = value
  router.replace({ path: route.path, query: value ? { archived: '1' } : {} })
  search.value = ''
  loading.value = true
  fetchPartners()
}

async function exportAllPartnerOrders(format, period = {}) {
  if (exportLoading.value) return
  exportLoading.value = true
  try {
    const response = await axios.get(`${API_URL}/orders-export/all`, {
      params: { format, ...period },
      responseType: 'blob',
      headers: { Accept: format === 'pdf' ? 'application/pdf' : format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    })
    const fileUrl = window.URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = fileUrl
    link.download = `partners-orders-${period.dateFrom ? `${period.dateFrom}-${period.dateTo}` : new Date().toISOString().slice(0, 10)}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => window.URL.revokeObjectURL(fileUrl), 1000)
  } catch (error) {
    alert('Не удалось сформировать отчёт по партнёрам')
  } finally {
    exportLoading.value = false
  }
}

const form = ref({ name: '', email: '', phone: '', percentage: 5 })

const filteredPartners = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return partners.value

  return partners.value.filter((partner) => {
    const status = archivedView.value ? 'в архиве' : partner.isActive ? 'активен active' : 'отключён inactive'
    const haystack = [
      partner.id,
      partner.user?.id,
      partner.user?.name,
      partner.user?.email,
      partner.percentage,
      partner.usersCount,
      partner.ordersCount,
      partner.totalCommission,
      partner.availableBalance,
      partner.balance?.pendingPayouts,
      status
    ].join(' ').toLowerCase()

    return haystack.includes(query)
  })
})

const totalAvailableBalance = computed(() =>
  partners.value.reduce((sum, partner) => sum + Math.round(getAvailableBalance(partner) * 100), 0) / 100
)

async function fetchPartners() {
  try {
    const allPartners = []
    let total = Infinity

    while (allPartners.length < total) {
      const { data } = await axios.get(API_URL, {
        params: { limit: PARTNERS_PAGE_SIZE, offset: allPartners.length, archived: archivedView.value }
      })
      const page = Array.isArray(data.partners) ? data.partners : []
      if (!page.length) break

      allPartners.push(...page)
      total = Number.isFinite(Number(data.total)) ? Number(data.total) : allPartners.length
    }

    partners.value = allPartners
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function fetchStats() {
  try {
    const { data } = await axios.get(STATS_URL)
    stats.value = data.stats
  } catch (e) {
    console.error(e)
  }
}

async function updatePercentage(id, value) {
  const percentage = parseFloat(value)
  if (isNaN(percentage) || percentage < 0 || percentage > 100) return
  try {
    await axios.put(`${API_URL}/${id}`, { percentage })
  } catch (e) {
    console.error(e)
  }
}

async function toggleActive(id, isActive) {
  try {
    await axios.put(`${API_URL}/${id}`, { isActive })
  } catch (e) {
    console.error(e)
  }
}

async function deletePartner(id) {
  if (!confirm('Убрать партнёра из программы? Он исчезнет из списка, его промокоды отключатся, а клиенты смогут выбрать другого партнёра. История заказов, комиссий и выплат сохранится.')) return
  try {
    await axios.delete(`${API_URL}/${id}`)
    partners.value = partners.value.filter(p => p.id !== id)
    fetchStats()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось удалить партнёра. Попробуйте ещё раз.')
  }
}

function openModal() {
  form.value = { name: '', email: '', phone: '', percentage: 5 }
  error.value = ''
  showModal.value = true
}

function closeModal() {
  showModal.value = false
}

async function handleSubmit() {
  error.value = ''
  loadingForm.value = true
  try {
    await axios.post(API_URL, form.value)
    closeModal()
    fetchPartners()
    fetchStats()
  } catch (e) {
    error.value = e.response?.data?.error || 'Ошибка создания'
  } finally {
    loadingForm.value = false
  }
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' }).format(value)
}

function getAvailableBalance(partner) {
  return Number(partner?.availableBalance ?? partner?.balance?.availableBalance ?? 0)
}

function getPendingPayouts(partner) {
  return Number(partner?.balance?.pendingPayouts || 0)
}

function goToPartner(id) {
  router.push({ path: `/partners/${id}`, query: archivedView.value ? { archived: '1' } : {} })
}

onMounted(() => {
  fetchPartners()
  fetchStats()
})
</script>

<style scoped>
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 2rem;
}

.page-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.archive-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.archive-filter .btn[aria-pressed="true"] {
  border-color: var(--primary-color, #a8bafb);
  color: var(--primary-color, #a8bafb);
}

.export-picker {
  position: relative;
}

.export-menu {
  position: absolute;
  top: calc(100% + 0.55rem);
  right: 0;
  z-index: 20;
  width: 220px;
  padding: 0.35rem;
  border: 1px solid var(--border-color, rgba(158, 180, 230, 0.22));
  border-radius: 14px;
  background: var(--bg-card, #1c2030);
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.28);
}

.export-menu button {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.7rem 0.8rem;
  color: var(--text-primary, #f7f8ff);
  background: transparent;
  border: 0;
  border-radius: 9px;
  text-align: left;
  cursor: pointer;
}

.export-menu button:hover,
.export-menu button:focus-visible {
  background: var(--accent-dim, rgba(142, 166, 255, 0.16));
}

.export-menu span {
  color: var(--text-muted, #98a0b5);
  font-size: 0.8rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.stat-card {
  padding: 1.5rem;
  text-align: center;
}

.stat-card__value {
  font-size: 2rem;
  font-weight: 700;
  color: var(--accent);
  margin-bottom: 0.25rem;
}

.stat-card__label {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.table-wrapper {
  overflow-x: auto;
}

.partners-cards {
  display: none;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 900px;
}

.data-table th,
.data-table td {
  padding: 1rem 1.25rem;
  text-align: left;
  border-bottom: 1px solid var(--border);
}

.data-table th {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-secondary);
  background: var(--bg-secondary);
}

.data-table tr:last-child td {
  border-bottom: none;
}

.data-table tr:hover td {
  background: var(--bg-hover);
}

.cell-id {
  font-family: var(--font-body);
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.cell-name {
  font-weight: 600;
}

.cell-email {
  color: var(--text-secondary);
}

.cell-num {
  font-family: var(--font-body);
}

.cell-amount {
  font-weight: 600;
  color: var(--accent);
}

.cell-balance {
  min-width: 150px;
  vertical-align: middle;
}

.balance-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
}

.balance-stack strong {
  color: #22c55e;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.balance-stack span {
  color: var(--text-secondary);
  font-size: 0.78rem;
  white-space: nowrap;
}

.code-tag {
  background: var(--bg-secondary);
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
  font-size: 0.8125rem;
  font-family: var(--font-body);
}

.percentage-edit {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.percentage-edit .input {
  width: 60px;
  padding: 0.375rem 0.5rem;
}

.percentage-edit span {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.input-sm {
  font-size: 0.875rem;
  padding: 0.375rem 0.5rem;
}

.toggle {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
}

.toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background: var(--bg-secondary);
  border-radius: 24px;
  transition: var(--transition);
}

.toggle-slider:before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background: white;
  border-radius: 50%;
  transition: var(--transition);
}

.toggle input:checked + .toggle-slider {
  background: var(--accent);
}

.toggle input:checked + .toggle-slider:before {
  transform: translateX(20px);
}

.action-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: var(--transition);
}

.action-btn:hover {
  background: var(--accent);
  color: #fff;
}

.action-btn.danger:hover {
  background: var(--danger);
}

.loading-state {
  display: flex;
  justify-content: center;
  padding: 4rem;
}

.spinner {
  width: 32px;
  height: 32px;
  border: 3px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
  padding: 1rem;
}

.modal {
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 1.5rem;
  animation: modalIn 0.3s ease;
}

@keyframes modalIn {
  from { opacity: 0; transform: scale(0.95) translateY(10px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.modal-title {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 700;
}

.modal-close {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: var(--transition);
  flex-shrink: 0;
}

.modal-close:hover {
  background: var(--danger);
  color: white;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.modal-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
}

.error-message {
  background: var(--danger);
  color: white;
  padding: 0.875rem 1rem;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
}

.partner-card {
  padding: 1rem;
}

.partner-card__link {
  width: 100%;
  text-align: left;
  background: transparent;
  color: inherit;
  margin-bottom: 0.8rem;
}

.partner-card__name {
  font-weight: 700;
  font-size: 1rem;
}

.partner-card__email {
  margin-top: 0.2rem;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.partner-card__stats {
  display: grid;
  gap: 0.45rem;
  margin-bottom: 0.8rem;
}

.partner-card__stats > div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.9rem;
}

.partner-card__stats span {
  color: var(--text-muted);
}

.partner-card__controls {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin-bottom: 0.9rem;
}

.partner-card__archived {
  margin-bottom: 0.9rem;
  color: var(--text-muted);
}

.partner-card__controls .toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  width: fit-content;
  max-width: 100%;
  height: 28px;
  margin-top: 0.25rem;
  cursor: pointer;
}

.partner-card__controls .toggle-slider {
  position: relative;
  inset: auto;
  display: block;
  flex: 0 0 44px;
  width: 44px;
  height: 24px;
}

.partner-card__controls .toggle-label {
  color: var(--text-secondary);
  font-size: 0.875rem;
  line-height: 1.25;
  white-space: nowrap;
}

.partner-card__actions {
  display: flex;
  gap: 0.5rem;
}

.partner-card__actions .btn {
  flex: 1;
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    gap: 1rem;
  }

  .page-header .btn {
    width: 100%;
    justify-content: center;
  }

  .page-actions {
    width: 100%;
    flex-direction: column;
  }

  .export-picker {
    width: 100%;
  }

  .export-menu {
    left: 0;
    right: auto;
    width: 100%;
  }

  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .table-wrapper {
    display: none;
  }

  .partners-cards {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .modal-overlay {
    padding: 0;
  }

  .modal {
    max-width: 100%;
    max-height: 90vh;
    border-radius: var(--radius);
    padding: 1.25rem;
    margin: 1rem;
  }
}

.clickable-row {
  cursor: pointer;
}

.clickable-row:hover td {
  background: var(--bg-hover);
}
</style>
