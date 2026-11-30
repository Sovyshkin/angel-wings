<template>
  <div class="partner-applications-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">Заявки</h1>
        <p class="page-subtitle">{{ requestType === 'contact' ? 'Обращения с контактной формы сайта' : requestType === 'express' ? 'Заявки на экспресс-консультацию и их сопровождение' : 'Проверка кандидатов и назначение партнёрского доступа' }}</p>
      </div>
      <div v-if="requestType === 'partner'" class="status-tabs">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          type="button"
          :class="{ active: status === tab.value }"
          @click="setStatus(tab.value)"
        >
          {{ tab.label }}
          <span v-if="tab.value === 'PENDING' && pendingCount">{{ pendingCount }}</span>
        </button>
      </div>
      <div v-else-if="requestType === 'contact'" class="status-tabs">
        <button
          v-for="tab in contactTabs"
          :key="tab.value"
          type="button"
          :class="{ active: contactStatus === tab.value }"
          @click="setContactStatus(tab.value)"
        >
          {{ tab.label }}
          <span v-if="tab.value === 'NEW' && newContactCount">{{ newContactCount }}</span>
        </button>
      </div>
      <div v-else class="status-tabs">
        <button
          v-for="tab in consultationTabs"
          :key="tab.value"
          type="button"
          :class="{ active: consultationStatus === tab.value }"
          @click="setConsultationStatus(tab.value)"
        >
          {{ tab.label }}
          <span v-if="tab.value === 'NEW' && newConsultationCount">{{ newConsultationCount }}</span>
        </button>
      </div>
    </div>

    <div class="request-type-tabs card">
      <button type="button" :class="{ active: requestType === 'contact' }" @click="setRequestType('contact')">
        <span>С сайта</span>
        <strong>Контактные обращения</strong>
        <small v-if="newContactCount">Новых: {{ newContactCount }}</small>
      </button>
      <button type="button" :class="{ active: requestType === 'partner' }" @click="setRequestType('partner')">
        <span>Партнёрство</span>
        <strong>Заявки партнёров</strong>
        <small v-if="pendingCount">На рассмотрении: {{ pendingCount }}</small>
      </button>
      <button type="button" :class="{ active: requestType === 'express' }" @click="setRequestType('express')">
        <span>Консультации</span>
        <strong>Экспресс-заявки</strong>
        <small v-if="newConsultationCount">Новых: {{ newConsultationCount }}</small>
      </button>
    </div>

    <div v-if="requestType === 'partner'" class="logic-panel card">
      <div>
        <span class="logic-panel__eyebrow">Логика назначения</span>
        <h2>Что происходит при принятии заявки</h2>
      </div>
      <div class="logic-panel__steps">
        <div>Если email уже есть в системе, пользователь переводится в роль партнёра.</div>
        <div>Если email новый, создаётся партнёрский аккаунт и отправляется письмо с доступом.</div>
        <div>Партнёрский профиль активируется, появляется реферальный код, кабинет и выплаты.</div>
      </div>
    </div>

    <div v-if="activeLoading" class="loading-state">
      <div class="spinner"></div>
    </div>

    <div v-else-if="requestType === 'contact' && !contactRequests.length" class="empty-state card">
      <h3>Заявок нет</h3>
      <p>В выбранном статусе пока нет обращений с контактной формы.</p>
    </div>

    <div v-else-if="requestType === 'partner' && !applications.length" class="empty-state card">
      <h3>Заявок нет</h3>
      <p>В выбранном статусе пока нет заявок на партнёрство.</p>
    </div>

    <div v-else-if="requestType === 'express' && !consultations.length" class="empty-state card">
      <h3>Заявок нет</h3>
      <p>В выбранном статусе пока нет заявок на экспресс-консультацию.</p>
    </div>

    <div v-else-if="requestType === 'contact'" class="contact-requests-list">
      <article v-for="request in contactRequests" :key="request.id" class="contact-request-card card">
        <div class="contact-request-card__head">
          <div>
            <div class="application-id">Обращение #{{ request.id }}</div>
            <h3>{{ request.name }}</h3>
            <p>{{ request.email }}</p>
          </div>
          <span class="application-status" :class="`application-status--${request.status.toLowerCase().replace('_', '-')}`">
            {{ getContactStatusLabel(request.status) }}
          </span>
        </div>

        <div class="application-meta">
          <div v-if="request.phone">
            <span>Телефон</span>
            <a :href="`tel:${request.phone}`">{{ request.phone }}</a>
          </div>
          <div v-if="request.goal">
            <span>Тема</span>
            <strong>{{ getGoalLabel(request.goal) }}</strong>
          </div>
          <div>
            <span>Дата обращения</span>
            <strong>{{ formatDate(request.createdAt) }}</strong>
          </div>
          <div v-if="request.handledBy">
            <span>Обработал</span>
            <strong>{{ request.handledBy.name || request.handledBy.email }}</strong>
          </div>
        </div>

        <div class="application-details">
          <div>
            <span>Сообщение</span>
            <p>{{ request.message }}</p>
          </div>
        </div>

        <div v-if="request.adminNote" class="admin-note">
          <span>Комментарий администратора</span>
          <p>{{ request.adminNote }}</p>
        </div>

        <div class="application-actions">
          <textarea
            v-model="contactNotes[request.id]"
            rows="2"
            placeholder="Комментарий администратора или результат обработки"
          ></textarea>
          <div>
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="contactProcessingId === request.id"
              @click="updateContactRequest(request, 'ARCHIVED')"
            >
              В архив
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="contactProcessingId === request.id"
              @click="updateContactRequest(request, 'IN_PROGRESS')"
            >
              В работе
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="contactProcessingId === request.id"
              @click="updateContactRequest(request, 'DONE')"
            >
              {{ contactProcessingId === request.id ? 'Сохраняем...' : 'Закрыть заявку' }}
            </button>
          </div>
        </div>
      </article>
    </div>

    <div v-else-if="requestType === 'express'" class="contact-requests-list">
      <article v-for="consultation in consultations" :key="consultation.id" class="contact-request-card card">
        <div class="contact-request-card__head">
          <div>
            <div class="application-id">Экспресс-заявка #{{ consultation.id }}</div>
            <h3>{{ specialistLabel(consultation.specialist) }}</h3>
            <p>{{ consultation.customerName }} · {{ consultation.customerEmail }}</p>
          </div>
          <span class="application-status" :class="`application-status--${consultation.status.toLowerCase().replace('_', '-')}`">
            {{ getConsultationStatusLabel(consultation.status) }}
          </span>
        </div>

        <div class="application-meta">
          <div>
            <span>Связь</span>
            <a :href="`tel:${consultation.customerPhone}`">{{ consultation.customerPhone }}</a>
          </div>
          <div>
            <span>Формат</span>
            <strong>{{ consultationFormatLabel(consultation.contactFormat) }}</strong>
          </div>
          <div>
            <span>Оплата</span>
            <strong>Напрямую специалисту</strong>
          </div>
          <div>
            <span>Дата заявки</span>
            <strong>{{ formatDate(consultation.createdAt) }}</strong>
          </div>
        </div>

        <div class="application-details">
          <div>
            <span>Запрос клиента</span>
            <p>{{ consultation.question }}</p>
          </div>
        </div>

        <div v-if="consultation.adminNote" class="admin-note">
          <span>Комментарий администратора</span>
          <p>{{ consultation.adminNote }}</p>
        </div>

        <div class="application-actions">
          <textarea
            v-model="consultationNotes[consultation.id]"
            rows="2"
            placeholder="Комментарий для команды или результат консультации"
          ></textarea>
          <div>
            <button type="button" class="btn btn-secondary" :disabled="consultationProcessingId === consultation.id" @click="updateConsultation(consultation, 'CANCELLED')">Отменить</button>
            <button type="button" class="btn btn-secondary" :disabled="consultationProcessingId === consultation.id" @click="updateConsultation(consultation, 'IN_PROGRESS')">В работе</button>
            <button type="button" class="btn btn-primary" :disabled="consultationProcessingId === consultation.id" @click="updateConsultation(consultation, 'DONE')">
              {{ consultationProcessingId === consultation.id ? 'Сохраняем...' : 'Завершить консультацию' }}
            </button>
          </div>
        </div>
      </article>
    </div>

    <div v-else class="applications-list">
      <article v-for="application in applications" :key="application.id" class="application-card card">
        <div class="application-card__head">
          <div>
            <div class="application-id">Заявка #{{ application.id }}</div>
            <h3>{{ application.name }}</h3>
            <p>{{ application.email }}</p>
          </div>
          <span class="application-status" :class="`application-status--${application.status.toLowerCase()}`">
            {{ getStatusLabel(application.status) }}
          </span>
        </div>

        <div class="application-meta">
          <div v-if="application.phone">
            <span>Телефон</span>
            <a :href="`tel:${application.phone}`">{{ application.phone }}</a>
          </div>
          <div v-if="application.telegram">
            <span>Telegram</span>
            <a :href="getTelegramUrl(application.telegram)" target="_blank" rel="noopener noreferrer">{{ application.telegram }}</a>
          </div>
          <div v-if="application.city">
            <span>Город</span>
            <strong>{{ application.city }}</strong>
          </div>
          <div>
            <span>Дата заявки</span>
            <strong>{{ formatDate(application.createdAt) }}</strong>
          </div>
        </div>

        <div class="application-details">
          <div v-if="application.audience">
            <span>Канал / аудитория</span>
            <p>{{ application.audience }}</p>
          </div>
          <div v-if="application.experience">
            <span>Опыт и формат</span>
            <p>{{ application.experience }}</p>
          </div>
          <div v-if="application.message">
            <span>Комментарий</span>
            <p>{{ application.message }}</p>
          </div>
        </div>

        <div v-if="application.user || application.partner || application.reviewedBy" class="application-result">
          <div v-if="application.user">
            Пользователь:
            <router-link :to="`/users/${application.user.id}`">{{ application.user.name || application.user.email }}</router-link>
            <small>{{ application.user.role }}</small>
          </div>
          <div v-if="application.partner">
            Партнёр:
            <router-link :to="`/partners/${application.partner.id}`">#{{ application.partner.id }}</router-link>
            <small>{{ application.partner.referralCode }}</small>
          </div>
          <div v-if="application.reviewedBy">
            Обработал:
            <strong>{{ application.reviewedBy.name || application.reviewedBy.email }}</strong>
            <small>{{ formatDate(application.reviewedAt) }}</small>
          </div>
        </div>

        <div v-if="application.adminNote" class="admin-note">
          <span>Комментарий администратора</span>
          <p>{{ application.adminNote }}</p>
        </div>

        <div v-if="application.status === 'PENDING'" class="application-actions">
          <textarea
            v-model="adminNotes[application.id]"
            rows="2"
            placeholder="Комментарий администратора (необязательно): условия, причина отклонения или заметка"
          ></textarea>
          <div>
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="processingId === application.id"
              @click="rejectApplication(application)"
            >
              Отклонить
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="processingId === application.id"
              @click="approveApplication(application)"
            >
              {{ processingId === application.id ? 'Обработка...' : 'Принять и назначить партнёром' }}
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import axios from 'axios'
import { useQuerySelection } from '../composables/useQuerySelection'

const tabs = [
  { label: 'На рассмотрении', value: 'PENDING' },
  { label: 'Принятые', value: 'APPROVED' },
  { label: 'Отклонённые', value: 'REJECTED' },
  { label: 'Все', value: 'ALL' }
]

const applications = ref([])
const contactRequests = ref([])
const consultations = ref([])
const loading = ref(true)
const contactLoading = ref(true)
const consultationLoading = ref(true)
const requestType = useQuerySelection('tab', ['contact', 'partner', 'express'], 'contact')
const status = useQuerySelection('partnerStatus', ['PENDING', 'APPROVED', 'REJECTED', 'ALL'], 'PENDING')
const contactStatus = useQuerySelection('contactStatus', ['NEW', 'IN_PROGRESS', 'DONE', 'ARCHIVED', 'ALL'], 'NEW')
const consultationStatus = useQuerySelection('consultationStatus', ['NEW', 'IN_PROGRESS', 'DONE', 'CANCELLED', ''], 'NEW')
const pendingCount = ref(0)
const newContactCount = ref(0)
const newConsultationCount = ref(0)
const processingId = ref(null)
const contactProcessingId = ref(null)
const consultationProcessingId = ref(null)
const adminNotes = reactive({})
const contactNotes = reactive({})
const consultationNotes = reactive({})

const contactTabs = [
  { label: 'Новые', value: 'NEW' },
  { label: 'В работе', value: 'IN_PROGRESS' },
  { label: 'Закрытые', value: 'DONE' },
  { label: 'Архив', value: 'ARCHIVED' },
  { label: 'Все', value: 'ALL' }
]

const consultationTabs = [
  { label: 'Новые', value: 'NEW' },
  { label: 'В работе', value: 'IN_PROGRESS' },
  { label: 'Завершённые', value: 'DONE' },
  { label: 'Отменённые', value: 'CANCELLED' },
  { label: 'Все', value: '' }
]

const activeLoading = computed(() => requestType.value === 'contact'
  ? contactLoading.value
  : requestType.value === 'express'
    ? consultationLoading.value
    : loading.value)

async function fetchApplications() {
  loading.value = true
  try {
    const { data } = await axios.get('/api/admin/partner-applications', {
      params: { status: status.value, limit: 100 }
    })
    applications.value = data.applications || []
    pendingCount.value = data.pendingCount || 0
    dispatchRequestsCount()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось загрузить заявки')
  } finally {
    loading.value = false
  }
}

async function fetchContactRequests() {
  contactLoading.value = true
  try {
    const { data } = await axios.get('/api/admin/contact-requests', {
      params: { status: contactStatus.value, limit: 100 }
    })
    contactRequests.value = data.requests || []
    newContactCount.value = data.newCount || 0
    contactRequests.value.forEach((request) => {
      if (request.adminNote && !contactNotes[request.id]) {
        contactNotes[request.id] = request.adminNote
      }
    })
    dispatchRequestsCount()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось загрузить обращения')
  } finally {
    contactLoading.value = false
  }
}

async function fetchConsultations() {
  consultationLoading.value = true
  try {
    const { data } = await axios.get('/api/admin/consultations', {
      params: consultationStatus.value ? { status: consultationStatus.value, limit: 100 } : { limit: 100 }
    })
    consultations.value = data.consultations || []
    newConsultationCount.value = data.newCount || 0
    consultations.value.forEach((consultation) => {
      if (consultation.adminNote && !consultationNotes[consultation.id]) {
        consultationNotes[consultation.id] = consultation.adminNote
      }
    })
    dispatchRequestsCount()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось загрузить экспресс-заявки')
  } finally {
    consultationLoading.value = false
  }
}

function dispatchRequestsCount() {
  window.dispatchEvent(new CustomEvent('partner-applications-count', {
    detail: {
      pendingCount: pendingCount.value,
      contactCount: newContactCount.value,
      consultationCount: newConsultationCount.value,
      totalCount: pendingCount.value + newContactCount.value + newConsultationCount.value
    }
  }))
}

function setRequestType(type) {
  requestType.value = type
  if (type === 'contact') {
    fetchContactRequests()
  } else if (type === 'express') {
    fetchConsultations()
  } else {
    fetchApplications()
  }
}

function setStatus(nextStatus) {
  status.value = nextStatus
  fetchApplications()
}

function setContactStatus(nextStatus) {
  contactStatus.value = nextStatus
  fetchContactRequests()
}

function setConsultationStatus(nextStatus) {
  consultationStatus.value = nextStatus
  fetchConsultations()
}

async function updateContactRequest(request, nextStatus) {
  contactProcessingId.value = request.id
  try {
    await axios.patch(`/api/admin/contact-requests/${request.id}`, {
      status: nextStatus,
      adminNote: contactNotes[request.id] || ''
    })
    await fetchContactRequests()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось обновить обращение')
  } finally {
    contactProcessingId.value = null
  }
}

async function updateConsultation(consultation, nextStatus) {
  consultationProcessingId.value = consultation.id
  try {
    await axios.patch(`/api/admin/consultations/${consultation.id}`, {
      status: nextStatus,
      adminNote: consultationNotes[consultation.id] || ''
    })
    await fetchConsultations()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось обновить экспресс-заявку')
  } finally {
    consultationProcessingId.value = null
  }
}

async function approveApplication(application) {
  processingId.value = application.id
  try {
    const { data } = await axios.post(`/api/admin/partner-applications/${application.id}/approve`, {
      adminNote: adminNotes[application.id] || ''
    })
    const note = data.createdUser
      ? data.welcomeEmailSent
        ? 'Партнёр создан, письмо с доступом отправлено.'
        : 'Партнёр создан, но письмо с доступом не отправилось. Проверьте настройки почты.'
      : data.welcomeEmailSent
        ? 'Пользователь назначен партнёром, письмо об одобрении отправлено.'
        : 'Пользователь назначен партнёром, но письмо об одобрении не отправилось.'
    alert(note)
    await fetchApplications()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось принять заявку')
  } finally {
    processingId.value = null
  }
}

async function rejectApplication(application) {
  const adminNote = String(adminNotes[application.id] || '').trim()

  processingId.value = application.id
  try {
    const { data } = await axios.post(`/api/admin/partner-applications/${application.id}/reject`, { adminNote })
    if (!data.rejectionEmailSent) {
      alert('Заявка отклонена, но письмо об отклонении не отправилось. Проверьте настройки почты.')
    }
    await fetchApplications()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось отклонить заявку')
  } finally {
    processingId.value = null
  }
}

function getStatusLabel(value) {
  const labels = {
    PENDING: 'На рассмотрении',
    APPROVED: 'Принята',
    REJECTED: 'Отклонена'
  }
  return labels[value] || value
}

function getContactStatusLabel(value) {
  const labels = {
    NEW: 'Новая',
    IN_PROGRESS: 'В работе',
    DONE: 'Закрыта',
    ARCHIVED: 'Архив'
  }
  return labels[value] || value
}

function getConsultationStatusLabel(value) {
  const labels = {
    NEW: 'Новая',
    IN_PROGRESS: 'В работе',
    DONE: 'Завершена',
    CANCELLED: 'Отменена'
  }
  return labels[value] || value
}

const specialistLabel = value => {
  if (value === 'MARINA_SHESTAKOVA') return 'Шестакова Марина'
  if (value === 'OLESYA_TERENKO') return 'Теренько Олеся'
  return 'Специалист будет назначен'
}
const consultationFormatLabel = value => value === 'CALL' ? 'Созвон по договорённости' : 'Текстовые сообщения'

function getGoalLabel(value) {
  const labels = {
    consult: 'Консультация по продуктам',
    order: 'Оформление заказа',
    support: 'Техническая поддержка',
    partnership: 'Сотрудничество',
    other: 'Другое'
  }
  return labels[value] || value
}

function formatDate(value) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

function getTelegramUrl(value) {
  const normalized = String(value || '').trim()
  if (normalized.startsWith('http')) return normalized
  return `https://t.me/${normalized.replace(/^@/, '')}`
}

onMounted(async () => {
  await Promise.all([fetchContactRequests(), fetchConsultations(), fetchApplications()])
})
</script>

<style scoped>
.partner-applications-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  min-width: 0;
  gap: 1.5rem;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}

.page-title {
  font-size: 1.75rem;
  margin-bottom: 0.25rem;
}

.status-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.status-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.72rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-weight: 700;
  transition: var(--transition);
}

.status-tabs button.active {
  color: var(--bg-primary);
  background: var(--accent);
  border-color: var(--accent);
}

.status-tabs span {
  min-width: 22px;
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.18);
  font-size: 0.78rem;
}

.request-type-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  min-width: 0;
  gap: 0.85rem;
  padding: 0.75rem;
}

.request-type-tabs button {
  display: grid;
  min-width: 0;
  gap: 0.35rem;
  min-height: 112px;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 16px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.015)),
    var(--bg-secondary);
  color: var(--text-secondary);
  text-align: left;
  transition: var(--transition);
}

.request-type-tabs button.active {
  border-color: rgba(166, 185, 248, 0.72);
  background:
    radial-gradient(circle at 100% 0%, rgba(166, 185, 248, 0.24), transparent 34%),
    rgba(166, 185, 248, 0.11);
}

.request-type-tabs span {
  color: var(--accent);
  font-size: 0.76rem;
  font-weight: 900;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.request-type-tabs strong {
  color: var(--text-primary);
  font-size: 1.1rem;
}

.request-type-tabs small {
  color: var(--text-muted);
  font-weight: 700;
}

.logic-panel {
  display: grid;
  grid-template-columns: minmax(0, 0.42fr) minmax(0, 1fr);
  min-width: 0;
  gap: 1.25rem;
  padding: 1.25rem;
}

.logic-panel__eyebrow {
  display: block;
  margin-bottom: 0.5rem;
  color: var(--accent);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.logic-panel h2 {
  font-size: 1.2rem;
}

.logic-panel__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  min-width: 0;
  gap: 0.75rem;
}

.logic-panel__steps div {
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  line-height: 1.5;
}

.applications-list,
.contact-requests-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 1rem;
}

.application-card,
.contact-request-card {
  min-width: 0;
  max-width: 100%;
  padding: 1.25rem;
  overflow: visible;
}

.application-card:hover,
.contact-request-card:hover {
  transform: none;
}

.application-card__head,
.contact-request-card__head {
  display: flex;
  min-width: 0;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
}

.application-id {
  margin-bottom: 0.35rem;
  color: var(--text-muted);
  font-size: 0.8rem;
}

.application-card h3,
.contact-request-card h3 {
  margin-bottom: 0.2rem;
  font-size: 1.25rem;
}

.application-card__head p,
.contact-request-card__head p {
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.application-status {
  align-self: flex-start;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 800;
}

.application-status--pending {
  color: #f7c948;
  background: rgba(247, 201, 72, 0.14);
}

.application-status--approved {
  color: #22c55e;
  background: rgba(34, 197, 94, 0.14);
}

.application-status--rejected {
  color: var(--danger);
  background: rgba(255, 100, 100, 0.12);
}

.application-status--new {
  color: #f7c948;
  background: rgba(247, 201, 72, 0.14);
}

.application-status--in-progress {
  color: var(--accent);
  background: rgba(166, 185, 248, 0.14);
}

.application-status--done {
  color: #22c55e;
  background: rgba(34, 197, 94, 0.14);
}

.application-status--archived {
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.08);
}

.application-meta,
.application-result {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  min-width: 0;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.application-meta div,
.application-result div,
.admin-note,
.application-details div {
  min-width: 0;
  padding: 0.9rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
}

.application-meta span,
.application-details span,
.admin-note span {
  display: block;
  margin-bottom: 0.35rem;
  color: var(--text-muted);
  font-size: 0.76rem;
  font-weight: 800;
  text-transform: uppercase;
}

.application-meta a,
.application-meta strong,
.application-result a,
.application-result strong {
  color: var(--text-primary);
  font-weight: 800;
  overflow-wrap: anywhere;
}

.application-details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.application-details p,
.admin-note p {
  color: var(--text-secondary);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.application-result {
  color: var(--text-secondary);
}

.application-result small {
  display: block;
  margin-top: 0.25rem;
  color: var(--accent);
}

.admin-note {
  margin-bottom: 1rem;
}

.application-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.application-actions textarea {
  width: 100%;
  min-width: 0;
  min-height: 72px;
  padding: 0.85rem 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  resize: vertical;
}

.application-actions div {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.empty-state {
  padding: 2rem;
  text-align: center;
}

.empty-state h3 {
  margin-bottom: 0.45rem;
}

.empty-state p {
  color: var(--text-secondary);
}

@media (max-width: 900px) {
  .page-header,
  .application-card__head {
    flex-direction: column;
  }

  .logic-panel,
  .logic-panel__steps,
  .request-type-tabs {
    grid-template-columns: minmax(0, 1fr);
  }

  .application-actions div {
    flex-direction: column-reverse;
  }

  .application-actions .btn {
    width: 100%;
  }
}

@media (max-width: 600px) {
  .partner-applications-page { gap: 1rem; }
  .page-header { min-width: 0; }
  .status-tabs {
    flex-wrap: nowrap;
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    padding-bottom: 0.25rem;
    -webkit-overflow-scrolling: touch;
  }
  .status-tabs button { flex: none; }
  .application-card,
  .contact-request-card { padding: 1rem; }
  .application-card__head > div,
  .contact-request-card__head > div { min-width: 0; }
  .application-meta,
  .application-result { grid-template-columns: minmax(0, 1fr); }
  .application-actions div { min-width: 0; }
}
</style>
