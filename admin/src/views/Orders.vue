<template>
  <div class="orders-page">
    <div class="page-header">
      <div>
        <h1 class="page-title" style="font-size: 1.75rem; margin-bottom: 0.25rem;">Заказы</h1>
        <p class="page-subtitle">Управление заказами</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" @click="openManualOrder">+ Добавить заказ</button>
        <OrderReportExport :loading="exportLoading" button-text="Выгрузить отчёт" title="Отчёт по выбранным заказам" description="С учётом поиска и фильтров · выберите период" menu-id="all-orders-report-period" @export="exportAllOrders" />
        <button
          type="button"
          :class="['favorite-filter', { active: filterFavorites }]"
          :aria-pressed="filterFavorites"
          title="Показать избранные заказы"
          @click="toggleFavoritesFilter"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.53 5.13 5.66.82-4.1 4 0.97 5.64L12 16.73 6.94 19.4l.97-5.64-4.1-4 5.66-.82L12 3.8Z"/></svg>
          <span>Избранные</span>
        </button>
        <button ref="filtersTrigger" type="button" class="btn btn-secondary orders-filters-trigger" :aria-expanded="filtersOpen" @click="filtersOpen = true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--bg-card)"/><circle cx="15" cy="17" r="3" fill="var(--bg-card)"/></svg>
          Фильтры <span v-if="activeFilterCount" class="orders-filters-count">{{ activeFilterCount }}</span>
        </button>
      </div>
    </div>

    <AdminSearchPanel
      v-model="search"
      :total="total"
      placeholder="Поиск по заказу, клиенту, телефону, email, адресу, ПВЗ, СДЭК или промокоду"
      total-label="заказов"
      found-label="заказов найдено"
    />

    <div v-if="activeFilterCount" class="orders-active-filters" aria-label="Применённые фильтры">
      <button v-for="chip in activeFilterChips" :key="chip.key" type="button" :title="`Убрать: ${chip.label}`" @click="removeOrderFilter(chip.key)">{{ chip.label }}<span aria-hidden="true">×</span></button>
      <button type="button" class="orders-clear-filters" @click="clearOrderFilters">Сбросить фильтры</button>
    </div>
    <OrderFiltersDrawer v-if="filtersOpen" :model-value="{ ...advancedFilters, ...(filterStatus ? { statuses: filterStatus } : {}) }" @close="filtersOpen = false" @apply="applyOrderFilters" @options="filterOptions = $event" />
    <p v-if="ordersLoadError" class="edit-error" role="alert">{{ ordersLoadError }}</p>

    <div class="orders-period" aria-label="Период заказов">
      <div class="orders-period__presets">
        <button type="button" :class="['orders-period__preset', { active: isCurrentWeek }]" :aria-pressed="isCurrentWeek" @click="showCurrentWeek">Эта неделя</button>
        <button type="button" :class="['orders-period__preset', { active: periodMode === 'all' }]" :aria-pressed="periodMode === 'all'" @click="showAllTime">Всё время</button>
      </div>
      <div v-if="periodMode !== 'all'" class="orders-period__range">
        <label><span>С</span><input v-model="dateFrom" class="input" type="date" :max="dateTo || undefined" @change="handlePeriodChange"></label>
        <span class="orders-period__range-separator" aria-hidden="true">—</span>
        <label><span>По</span><input v-model="dateTo" class="input" type="date" :min="dateFrom || undefined" @change="handlePeriodChange"></label>
      </div>
      <span v-if="search.trim()" class="orders-period__hint">Поиск по заказам за всё время</span>
      <span v-else-if="periodMode !== 'all'" class="orders-period__hint">По дате создания заказа, МСК</span>
      <span v-else class="orders-period__hint">Заказы за всё время</span>
    </div>
    <p v-if="periodError" class="orders-period__error" role="alert">{{ periodError }}</p>

    <div v-if="loading" class="loading-state">
      <div class="spinner"></div>
    </div>

    <div v-else>
      <div class="orders-stats">
        <div class="stat-card">
          <div class="stat-icon" style="background: #f59e0b22; color: #f59e0b;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-value">{{ stats.PENDING || 0 }}</span>
            <span class="stat-label">Ожидают</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background: var(--accent-dim); color: var(--accent);">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-value">{{ stats.PROCESSING || 0 }}</span>
            <span class="stat-label">В обработке</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background: #3b82f622; color: #3b82f6;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-value">{{ stats.SHIPPED || 0 }}</span>
            <span class="stat-label">Отправлено</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background: #22c55e22; color: #22c55e;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-value">{{ stats.DELIVERED || 0 }}</span>
            <span class="stat-label">Доставлено</span>
          </div>
        </div>
      </div>

      <div ref="ordersTableWrapper" class="orders-table-wrapper card">
        <table class="data-table orders-table">
          <colgroup>
            <col class="orders-table__favorite-col">
            <col class="orders-table__customer-col">
            <col class="orders-table__delivery-col">
            <col class="orders-table__amount-col">
            <col class="orders-table__status-col">
            <col class="orders-table__actions-col">
          </colgroup>
          <thead>
            <tr>
              <th class="favorite-column"><span class="sr-only">Избранное</span></th>
              <th>Заказ и клиент</th>
              <th>Доставка</th>
              <th>Сумма и начисления</th>
              <th>Статус и оплата</th>
              <th><span class="sr-only">Действия</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders" :key="order.id">
              <td class="favorite-cell">
                <button
                  type="button"
                  :class="['favorite-order-btn', { active: order.isFavorite }]"
                  :aria-label="order.isFavorite ? `Убрать заказ #${order.id} из избранного` : `Добавить заказ #${order.id} в избранное`"
                  :aria-pressed="Boolean(order.isFavorite)"
                  :disabled="favoriteSavingId === order.id"
                  @click="toggleOrderFavorite(order)"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.53 5.13 5.66.82-4.1 4 .97 5.64L12 16.73 6.94 19.4l.97-5.64-4.1-4 5.66-.82L12 3.8Z"/></svg>
                </button>
              </td>
              <td class="order-summary-cell">
                <div class="order-summary-cell__meta">
                  <button type="button" class="order-number-link" @click="viewOrder(order)">#{{ order.id }}</button>
                  <span>{{ formatDate(order.createdAt) }}</span>
                </div>
                <router-link v-if="order.userId && authStore.can('ADMIN_ONLY')" :to="`/users/${order.userId}`" class="order-summary-cell__name order-user-link">{{ order.customerName }}</router-link>
                <div v-else class="order-summary-cell__name">{{ order.customerName }}</div>
                <div class="order-summary-cell__phone">{{ order.customerPhone }}</div>
                <div v-if="order.promoCode?.code" class="order-summary-cell__promo">
                  <span class="promo-code-tag" :title="order.promoCode.code">{{ order.promoCode.code }}<template v-if="promoDiscountLabel(order.promoCode)"> · {{ promoDiscountLabel(order.promoCode) }}</template></span>
                  <span v-if="order.promoCode.partner?.id">Промокод партнёра:</span>
                  <router-link
                    v-if="order.promoCode.partner?.id"
                    :to="`/partners/${order.promoCode.partner.id}`"
                    class="promo-partner-link"
                    :title="order.promoCode.partner.user?.email || ''"
                  >{{ order.promoCode.partner.user?.name || `Партнёр #${order.promoCode.partner.id}` }}</router-link>
                </div>
              </td>
              <td class="order-delivery-cell">
                <div v-if="order.deliveryTariffName" class="delivery-badge" :title="order.deliveryTariffName">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
                  </svg>
                  <span>{{ order.deliveryTariffName }}</span>
                </div>
                <div v-else class="order-delivery-cell__type">Адресная доставка</div>
                <div v-if="order.deliveryCity" class="order-delivery-cell__city">{{ order.deliveryCity }}</div>
                <div v-if="order.deliveryPickupName || order.shippingAddress" class="order-delivery-cell__detail" :title="order.deliveryPickupName || order.shippingAddress">{{ order.deliveryPickupName || order.shippingAddress }}</div>
              </td>
              <td class="order-amount-cell">
                <div class="order-amount-cell__total">{{ formatPrice(getOrderDetailTotal(order)) }}</div>
                <div class="order-amount-cell__items">{{ order.items?.length || 0 }} позиций</div>
                <div v-if="order.origin === 'ADMIN_MANUAL' && Number(order.total) === 0" class="order-amount-cell__reason" :title="order.notes || 'Причина не указана'">{{ order.notes || 'Причина нулевой суммы не указана' }}</div>
                <div v-if="order.commission || earnedCustomerPoints(order)" class="order-amount-cell__rewards">
                  <div v-if="order.commission">Партнёру <strong>+{{ formatPrice(order.commission.amount) }}</strong><span v-if="order.commission.partner?.id && order.promoCode?.partner?.id && order.commission.partner.id !== order.promoCode.partner.id" :title="`Комиссия начислена партнёру #${order.commission.partner.id}, а промокод принадлежит партнёру #${order.promoCode.partner.id}`"> · партнёр #{{ order.commission.partner.id }}</span></div>
                  <div v-if="earnedCustomerPoints(order)">Клиенту <strong>+{{ earnedCustomerPoints(order).toLocaleString('ru-RU') }} баллов</strong></div>
                </div>
              </td>
              <td class="order-state-cell">
                <select :value="order.status" :aria-label="`Статус заказа #${order.id}`" @change="updateStatus(order.id, $event.target.value, $event.target)" class="status-select">
                  <option value="PENDING">Ожидает</option>
                  <option value="PROCESSING">В обработке</option>
                  <option value="SHIPPED">Отправлен</option>
                  <option value="DELIVERED">Доставлен</option>
                  <option value="RETURNED">Возврат</option>
                  <option value="CANCELLED">Отменён</option>
                </select>
                <div class="order-state-cell__payment">
                  <span :class="['payment-badge', getPaymentBadge(order.paymentStatus)]">
                    {{ getPaymentLabel(order.paymentStatus) }}
                  </span>
                  <span v-if="order.origin === 'ADMIN_MANUAL'" class="manual-origin-badge">Вручную</span>
                  <PaymentMethodChip v-if="order.paymentType && (isOrderPaid(order.paymentStatus) || order.origin === 'ADMIN_MANUAL')" :type="order.paymentType" />
                  <span v-else-if="order.origin === 'ADMIN_MANUAL'" class="manual-method-missing">Способ не указан</span>
                </div>
                <button
                  v-if="!isOrderPaid(order.paymentStatus)"
                  @click="markAsPaid(order)"
                  class="pay-now-btn"
                >
                  Отметить как оплаченный
                </button>
              </td>
              <td class="order-actions-cell">
                <div class="order-actions-cell__buttons">
                  <button @click="viewOrder(order)" class="order-open-btn" :aria-label="`Открыть заказ #${order.id}`">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                    </svg>
                    Подробнее
                  </button>
                  <button
                    v-if="order.status === 'CANCELLED'"
                    @click="deleteOrder(order)"
                    class="action-btn danger"
                    :aria-label="`Удалить заказ #${order.id}`"
                    title="Удалить заказ"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="orders-cards">
        <div v-for="order in orders" :key="`mobile-${order.id}`" class="order-card card">
          <div class="order-card__header">
            <div class="order-card__title">
              <button
                type="button"
                :class="['favorite-order-btn', { active: order.isFavorite }]"
                :aria-label="order.isFavorite ? `Убрать заказ #${order.id} из избранного` : `Добавить заказ #${order.id} в избранное`"
                :aria-pressed="Boolean(order.isFavorite)"
                :disabled="favoriteSavingId === order.id"
                @click="toggleOrderFavorite(order)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.53 5.13 5.66.82-4.1 4 .97 5.64L12 16.73 6.94 19.4l.97-5.64-4.1-4 5.66-.82L12 3.8Z"/></svg>
              </button>
              <div class="order-card__id">Заказ #{{ order.id }}</div>
            </div>
            <div class="order-card__payment">
              <span :class="['payment-badge', getPaymentBadge(order.paymentStatus)]">
                {{ getPaymentLabel(order.paymentStatus) }}
              </span>
              <span v-if="order.origin === 'ADMIN_MANUAL'" class="manual-origin-badge">Вручную</span>
              <PaymentMethodChip v-if="order.paymentType && (isOrderPaid(order.paymentStatus) || order.origin === 'ADMIN_MANUAL')" :type="order.paymentType" />
              <span v-else-if="order.origin === 'ADMIN_MANUAL'" class="manual-method-missing">Способ не указан</span>
            </div>
          </div>

          <div class="order-card__body">
            <div class="order-card__row">
              <span class="order-card__label">Клиент</span>
              <router-link v-if="order.userId && authStore.can('ADMIN_ONLY')" :to="`/users/${order.userId}`" class="order-card__value order-user-link">{{ order.customerName }}</router-link>
              <span v-else class="order-card__value">{{ order.customerName }}</span>
            </div>
            <div class="order-card__row">
              <span class="order-card__label">Телефон</span>
              <span class="order-card__value">{{ order.customerPhone }}</span>
            </div>
            <div class="order-card__row">
              <span class="order-card__label">Сумма</span>
              <span class="order-card__value">{{ formatPrice(getOrderDetailTotal(order)) }}</span>
            </div>
            <div v-if="order.commission" class="order-card__row"><span class="order-card__label">Партнёру</span><span class="order-card__value">+{{ formatPrice(order.commission.amount) }}</span></div>
            <div v-if="earnedCustomerPoints(order)" class="order-card__row"><span class="order-card__label">Клиенту</span><span class="order-card__value">+{{ earnedCustomerPoints(order).toLocaleString('ru-RU') }} баллов</span></div>
            <div class="order-card__row">
              <span class="order-card__label">Статус</span>
              <span class="order-card__value">{{ getStatusLabel(order.status) }}</span>
            </div>
            <div class="order-card__row">
              <span class="order-card__label">Доставка</span>
              <span class="order-card__value">{{ order.deliveryTariffName || 'Адресная доставка' }}</span>
            </div>
            <div class="order-card__row">
              <span class="order-card__label">Дата</span>
              <span class="order-card__value">{{ formatDate(order.createdAt) }}</span>
            </div>
            <div v-if="order.origin === 'ADMIN_MANUAL' && Number(order.total) === 0" class="order-card__row"><span class="order-card__label">Почему 0 ₽</span><span class="order-card__value">{{ order.notes || 'Причина не указана' }}</span></div>
            <div class="order-card__row">
              <span class="order-card__label">Промокод</span>
              <span v-if="order.promoCode?.code" class="order-card__value">
                {{ order.promoCode.code }}<template v-if="promoDiscountLabel(order.promoCode)"> · {{ promoDiscountLabel(order.promoCode) }}</template>
              </span>
              <span v-else class="order-card__value">—</span>
            </div>
            <div v-if="getPromoDiscountAmount(order) > 0" class="order-card__row"><span class="order-card__label">Скидка по промокоду</span><span class="order-card__value">−{{ formatPrice(getPromoDiscountAmount(order)) }}</span></div>
            <div v-if="Number(order.userPointsUsed) > 0" class="order-card__row"><span class="order-card__label">Списано баллов клиента</span><span class="order-card__value">−{{ formatPrice(order.userPointsUsed) }}</span></div>
            <div v-if="getOtherDiscountAmount(order) > 0" class="order-card__row"><span class="order-card__label">Другая скидка</span><span class="order-card__value">−{{ formatPrice(getOtherDiscountAmount(order)) }}</span></div>
            <div v-if="order.promoCode?.partner?.id" class="order-card__row">
              <span class="order-card__label">Владелец промокода</span>
              <router-link :to="`/partners/${order.promoCode.partner.id}`" class="promo-partner-link">
                {{ order.promoCode.partner.user?.name || `Партнёр #${order.promoCode.partner.id}` }}
              </router-link>
            </div>
            <div v-if="order.commission?.partner?.id && order.promoCode?.partner?.id && order.commission.partner.id !== order.promoCode.partner.id" class="order-card__row">
              <span class="order-card__label">Получатель комиссии</span>
              <router-link :to="`/partners/${order.commission.partner.id}`" class="promo-partner-link">{{ order.commission.partner.user?.name || `Партнёр #${order.commission.partner.id}` }}</router-link>
            </div>
          </div>

          <div class="order-card__controls">
            <select :value="order.status" @change="updateStatus(order.id, $event.target.value)" class="status-select-full">
              <option value="PENDING">Ожидает</option>
              <option value="PROCESSING">В обработке</option>
              <option value="SHIPPED">Отправлен</option>
              <option value="DELIVERED">Доставлен</option>
              <option value="RETURNED">Возврат</option>
              <option value="CANCELLED">Отменён</option>
            </select>
            <div class="order-card__actions">
              <button @click="viewOrder(order)" class="btn btn-secondary btn-sm">Подробнее</button>
              <button
                v-if="!isOrderPaid(order.paymentStatus)"
                @click="markAsPaid(order)"
                class="btn btn-outline btn-sm"
              >
                Отметить оплаченным
              </button>
              <button
                v-if="order.status === 'CANCELLED'"
                @click="deleteOrder(order)"
                class="btn btn-danger btn-sm"
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      </div>

      <AdminPagination
        v-model:page="currentPage"
        :total="total"
        :per-page="ORDERS_PER_PAGE"
      />
    </div>

    <div v-if="showManualOrder" class="modal-overlay" @click.self="closeManualOrder">
      <div class="modal manual-order-modal card" role="dialog" aria-modal="true" aria-label="Добавить заказ">
        <div class="modal-header manual-order-header">
          <div>
            <span class="manual-order-kicker">Оформление в админке</span>
            <h3 class="modal-title">Новый заказ</h3>
            <p>Выберите клиента, товары и способ доставки.</p>
          </div>
          <button type="button" class="modal-close" aria-label="Закрыть" @click="closeManualOrder">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <form class="order-edit-form manual-order-form" @submit.prevent="createManualOrder">
          <section class="manual-order-section">
            <div class="manual-section-heading"><span>1</span><div><h4>Клиент</h4><p>Можно выбрать аккаунт или оформить без регистрации</p></div></div>
            <label class="manual-user-search">Поиск клиента
              <input v-model.trim="manualUserQuery" class="input" type="search" autocomplete="off" placeholder="Имя, телефон или email">
            </label>
            <div v-if="manualUserQuery.length >= 2 && !manualDraft.userId && (manualUsers.length || manualUsersLoading || manualUserSearchError)" class="manual-user-matches">
              <div v-if="manualUsers.length" class="manual-user-results">
                <button v-for="user in manualUsers" :key="user.id" type="button" @click="selectManualUser(user)">
                  <span><strong>{{ user.name || 'Без имени' }}</strong> · {{ user.email }}<br v-if="user.phone"><small v-if="user.phone">{{ user.phone }}</small></span>
                  <small>#{{ user.id }}</small>
                </button>
              </div>
              <div class="manual-user-results-footer">
                <span v-if="manualUserSearchError">{{ manualUserSearchError }}</span>
                <span v-else-if="manualUsers.length">Показано {{ manualUsers.length }} из {{ manualUsersTotal }}</span>
                <span v-else>Ищем клиентов…</span>
                <button v-if="manualUsers.length < manualUsersTotal" type="button" :disabled="manualUsersLoading" @click="loadManualUsers(true)">{{ manualUsersLoading ? 'Загрузка…' : 'Показать ещё' }}</button>
              </div>
            </div>
            <div v-if="manualDraft.userId" class="manual-selected-user">
              <span>Аккаунт #{{ manualDraft.userId }} выбран<template v-if="manualOwnPartnerId"> · партнёрский аккаунт #{{ manualOwnPartnerId }}</template><template v-if="manualBoundPartnerId"> · клиент закреплён за партнёром #{{ manualBoundPartnerId }}</template></span>
              <button type="button" @click="clearManualUser">Сбросить</button>
            </div>
            <div class="edit-grid manual-customer-fields">
              <label>Имя<input v-model.trim="manualDraft.customerName" class="input" required placeholder="Имя получателя"></label>
              <label>Email (необязательно)<input v-model.trim="manualDraft.customerEmail" class="input" type="text" inputmode="email" placeholder="email@example.com"></label>
              <label>Телефон<input v-model.trim="manualDraft.customerPhone" class="input" type="tel" v-phone-mask required placeholder="+7 (999) 123-45-67"></label>
            </div>
          </section>

          <section class="manual-order-section">
            <div class="manual-section-heading"><span>2</span><div><h4>Товары</h4><p>Цена за штуку подставляется из каталога, её можно изменить</p></div></div>
            <div v-for="(item, index) in manualDraft.items" :key="item.key" class="edit-item manual-item">
              <label>Товар<select v-model.number="item.productId" class="input" required @change="setManualProductPrice(item)"><option v-for="product in manualProducts" :key="product.id" :value="product.id">{{ product.title }}</option></select></label>
              <label>Дозировка
                <select v-if="productDosages(manualProducts, item.productId).length" v-model="item.dosage" class="input" required @change="setManualDosagePrice(item)">
                  <option v-for="variant in productDosages(manualProducts, item.productId)" :key="variant.dosage" :value="variant.dosage">{{ variant.dosage }} · {{ variant.quantity }} шт.</option>
                </select>
                <input v-else class="input" value="Без дозировки" disabled>
              </label>
              <label>Кол-во<input v-model.number="item.quantity" class="input" type="number" min="1" step="1" required></label>
              <label>Цена за штуку, ₽<input v-model="item.price" class="input" type="text" inputmode="decimal" autocomplete="off" required @focus="$event.target.select()" @blur="normalizeItemPrice(item)"></label>
              <button type="button" class="edit-remove" :disabled="manualDraft.items.length === 1" :aria-label="`Удалить товар ${index + 1}`" @click="manualDraft.items.splice(index, 1)"><span aria-hidden="true">×</span><span class="edit-remove-text" aria-hidden="true">Удалить товар</span></button>
            </div>
            <button type="button" class="btn btn-secondary manual-add-item" :disabled="!manualProducts.length" @click="addManualItem">+ Добавить товар</button>
            <p v-for="gift in manualOffers.gifts" :key="gift.ruleId" class="edit-notice">Подарок · {{ gift.title }} {{ gift.dosage }} · 1 шт. · 0 ₽</p>
            <p v-for="name in manualOffers.unavailable" :key="name" class="edit-notice">{{ name }} · Подарок недоступен</p>
          </section>

          <section class="manual-order-section">
            <div class="manual-section-heading"><span>3</span><div><h4>Доставка</h4><p>Выберите способ, затем заполните только нужные поля</p></div></div>
            <div class="manual-delivery-choices" role="radiogroup" aria-label="Способ доставки">
              <label :class="['manual-delivery-choice', { selected: manualDeliveryMode === 'cdek' }]">
                <input type="radio" name="manual-delivery" value="cdek" :checked="manualDeliveryMode === 'cdek'" @change="setManualDeliveryMode('cdek')">
                <strong>ПВЗ СДЭК</strong><small>Найдите город и пункт выдачи</small>
              </label>
              <label :class="['manual-delivery-choice', { selected: manualDeliveryMode === 'address' }]">
                <input type="radio" name="manual-delivery" value="address" :checked="manualDeliveryMode === 'address'" @change="setManualDeliveryMode('address')">
                <strong>Доставка по адресу</strong><small>Курьер или другой способ</small>
              </label>
              <label :class="['manual-delivery-choice', { selected: manualDeliveryMode === 'self_pickup' }]">
                <input type="radio" name="manual-delivery" value="self_pickup" :checked="manualDeliveryMode === 'self_pickup'" @change="setManualDeliveryMode('self_pickup')">
                <strong>Самовывоз</strong><small>Без адреса и платы за доставку</small>
              </label>
            </div>

            <div v-if="manualDeliveryMode === 'cdek'" class="manual-cdek-panel">
              <label class="manual-field">Город получателя
                <input v-model="manualCityQuery" class="input" type="search" autocomplete="off" placeholder="Начните вводить город, например Казань" @keydown.enter.prevent="searchManualCities">
              </label>
              <div v-if="manualCityLoading" class="manual-search-state">Ищем города СДЭК…</div>
              <div v-else-if="manualCityResults.length" class="manual-city-results">
                <button v-for="city in manualCityResults" :key="`${city.code}-${city.city}`" type="button" @click="selectManualCity(city)">
                  <strong>{{ city.city }}</strong><span>{{ [city.region, city.country].filter(Boolean).join(', ') }}</span>
                </button>
              </div>
              <p v-else-if="manualCityQuery.trim().length >= 3 && !manualSelectedCity && manualCitySearched" class="manual-search-state">Город не найден. Уточните название.</p>

              <div v-if="manualSelectedCity" class="manual-cdek-selected-city">Выбран город: <strong>{{ manualSelectedCity.city }}</strong><span v-if="manualPointsLoading"> · загружаем ПВЗ…</span></div>
              <template v-if="manualSelectedCity && !manualPointsLoading">
                <div v-if="manualSelectedPoint" class="manual-selected-point">
                  <div><strong>{{ manualSelectedPoint.name }}</strong><span>{{ manualSelectedPoint.address }}</span></div>
                  <button type="button" @click="clearManualPoint">Изменить ПВЗ</button>
                </div>
                <template v-else>
                  <label class="manual-field">Найти пункт выдачи
                    <input v-model="manualPointQuery" class="input" type="search" placeholder="Улица, дом, название или код ПВЗ">
                  </label>
                  <p class="manual-search-state">{{ manualPointMatchCount ? `Найдено ${manualPointMatchCount} ПВЗ. Выберите нужный.` : 'По запросу ПВЗ не найдены.' }}</p>
                  <div v-if="manualFilteredPoints.length" class="manual-point-list">
                    <button v-for="point in manualFilteredPoints" :key="point.code" type="button" @click="selectManualPoint(point)">
                      <strong>{{ point.name }}</strong><span>{{ point.address }}</span><small v-if="point.work_time">{{ point.work_time }}</small>
                    </button>
                  </div>
                  <p v-if="manualPointMatchCount > manualFilteredPoints.length" class="manual-search-state">Показаны первые {{ manualFilteredPoints.length }} — уточните улицу или дом в поиске.</p>
                </template>
              </template>
              <label class="manual-field">Стоимость доставки СДЭК, ₽
                <input v-model.number="manualDraft.deliveryPrice" class="input" type="number" min="0" step="0.01" @input="manualDeliveryPriceEdited = true">
              </label>
              <p class="manual-delivery-note">{{ manualCdekCalculating ? 'Рассчитываем доставку…' : 'Доставка оплачивается клиентом напрямую СДЭКу и не входит в сумму заказа.' }}</p>
              <button v-if="manualSelectedPoint" type="button" class="manual-recalculate" :disabled="manualCdekCalculating" @click="calculateManualCdekPrice">Пересчитать стоимость</button>
            </div>
            <div v-else-if="manualDeliveryMode === 'address'" class="edit-grid manual-address-fields">
              <label>Город<input v-model.trim="manualDraft.deliveryCity" class="input" required placeholder="Город доставки"></label>
              <label>Стоимость доставки, ₽<input v-model.number="manualDraft.deliveryPrice" class="input" type="number" min="0" step="0.01"></label>
              <label class="edit-wide">Адрес доставки<input v-model.trim="manualDraft.shippingAddress" class="input" required placeholder="Улица, дом, квартира"></label>
              <p class="manual-delivery-note edit-wide">Стоимость доставки по адресу включается в сумму заказа.</p>
            </div>
            <p v-else class="manual-delivery-note manual-pickup-note">Клиент заберёт заказ самостоятельно. Стоимость доставки — 0 ₽.</p>
            <p v-if="manualCdekError" class="edit-error" role="status">{{ manualCdekError }}</p>
          </section>

          <section class="manual-order-section manual-final-section">
            <div class="manual-section-heading"><span>4</span><div><h4>Оплата и детали</h4><p>Выберите текущий статус; его можно изменить позже</p></div></div>
            <div class="edit-grid">
              <label class="edit-wide">Промокод
                <span class="manual-promo-row"><input v-model.trim="manualDraft.promoCode" class="input" type="text" maxlength="100" autocomplete="off" placeholder="Введите промокод"><button type="button" class="btn btn-secondary" :disabled="manualPromoLoading || !manualDraft.promoCode || !manualDraft.userId" @click="validateManualPromo">{{ manualPromoLoading ? 'Проверяем…' : 'Применить' }}</button></span>
              </label>
              <p v-if="manualDraft.promoCode && !manualDraft.userId" class="manual-delivery-note edit-wide">Для промокода выберите зарегистрированного клиента.</p>
              <p v-if="manualPromoError" class="edit-error edit-wide" role="alert">{{ manualPromoError }}</p>
              <p v-else-if="manualAppliedPromo" class="manual-promo-success edit-wide">Промокод {{ manualAppliedPromo.promoCode }} применён · скидка {{ formatPrice(manualAppliedPromo.discountAmount) }}<span v-if="manualAppliedPromo.partnerId"> · партнёр #{{ manualAppliedPromo.partnerId }}</span></p>
              <p v-else-if="manualDraft.promoCode" class="manual-delivery-note edit-wide">Проверьте промокод, чтобы увидеть итоговую сумму. При создании заказа он будет проверен ещё раз.</p>
              <label>Списать баллы клиента
                <input v-model.number="manualDraft.userPointsUsed" class="input" type="number" min="0" step="1" :max="Math.min(manualUserPointsBalance, Math.floor(manualDraftSubtotal))" :disabled="!manualDraft.userId" placeholder="0">
                <small v-if="manualDraft.userId">Доступно: {{ manualUserPointsBalance.toLocaleString('ru-RU') }} баллов</small>
              </label>
              <label v-if="manualOwnPartnerId">Списать партнёрские баллы
                <input v-model.number="manualDraft.partnerBonusAmount" class="input" type="number" min="0" step="0.01" :max="manualPartnerPointsMax" placeholder="0">
                <small>Доступный баланс: {{ formatPrice(manualPartnerPointsBalance) }} · 1 балл = 1 ₽</small>
                <small>Можно списать в этом заказе: {{ formatPrice(manualPartnerPointsMax) }}</small>
              </label>
              <label>Статус оплаты<select v-model="manualDraft.paymentStatus" class="input" @change="handleManualPaymentStatusChange"><option value="PENDING">Не оплачен</option><option value="PAID">Оплачен</option><option value="FAILED">Ошибка оплаты</option><option v-if="manualDeliveryMode !== 'self_pickup'" value="CASH_ON_DELIVERY">Наличными курьеру</option></select></label>
              <label>Способ оплаты
                <select v-model="manualDraft.paymentType" class="input" required>
                  <option value="" disabled>Выберите способ</option>
                  <option value="cash">Наличные</option>
                  <option value="bank_transfer">Банковский перевод</option>
                  <option value="external_card">Картой вне сайта</option>
                  <option value="external_sbp">СБП вне сайта</option>
                  <option v-if="manualDeliveryMode !== 'self_pickup'" value="cash_on_delivery">Наличными курьеру</option>
                  <option value="prepaid">Оплачено ранее вне сайта</option>
                  <option value="discount">Баллы и скидки</option>
                  <option value="no_payment">Без оплаты / подарок</option>
                  <option value="other">Другой способ</option>
                </select>
              </label>
              <label>Статус заказа<select v-model="manualDraft.status" class="input"><option value="PENDING">Ожидает</option><option value="PROCESSING">В обработке</option><option value="SHIPPED">Отправлен</option><option value="DELIVERED">Доставлен</option></select></label>
              <label v-if="manualDraft.userId && !manualBoundPartnerId">ID партнёра (необязательно)<input v-model.number="manualDraft.partnerId" class="input" type="number" min="1" placeholder="Если нужно начисление партнёру"></label>
              <label class="edit-wide">{{ manualDraftTotal === 0 ? 'Почему сумма заказа 0 ₽' : 'Комментарий к заказу' }}<textarea v-model.trim="manualDraft.notes" class="input" rows="2" maxlength="4000" :required="manualDraftTotal === 0" :placeholder="manualDraftTotal === 0 ? 'Укажите причину нулевой суммы' : 'Необязательно'"></textarea></label>
            </div>
            <p class="edit-notice">Промокод и списанные баллы уменьшают сумму заказа. Комиссия партнёра начисляется после оплаты по сумме со скидкой. В период акции зарегистрированному клиенту начисляется 10% баллами за оплаченные товары.</p>
          </section>

          <p v-if="manualError" class="edit-error" role="alert">{{ manualError }}</p>
          <div class="manual-order-footer">
            <div><small>Итого по заказу</small><strong>{{ formatPrice(manualDraftTotal) }}</strong><span v-if="manualOffers.discount">Акции: −{{ formatPrice(manualOffers.discount) }}</span><span v-if="manualAppliedPromo?.discountAmount">Промокод: −{{ formatPrice(manualAppliedPromo.discountAmount) }}</span><span v-if="Number(manualDraft.userPointsUsed) > 0">Баллы: −{{ formatPrice(manualDraft.userPointsUsed) }}</span><span v-if="Number(manualDraft.partnerBonusAmount) > 0">Партнёрские баллы: −{{ formatPrice(manualDraft.partnerBonusAmount) }}</span><span v-if="manualDeliveryMode === 'cdek'">Без оплаты доставки СДЭК</span><span v-else-if="manualDeliveryMode === 'self_pickup'">Самовывоз · бесплатно</span></div>
            <div class="manual-order-footer__actions"><button type="button" class="btn btn-secondary" @click="closeManualOrder">Отмена</button><button type="submit" class="btn btn-primary" :disabled="manualSaving || manualCdekCalculating || manualPointsLoading || !manualDraft.items.length">{{ manualSaving ? 'Создаём…' : 'Создать заказ' }}</button></div>
          </div>
        </form>
      </div>
    </div>

    <div v-if="selectedOrder" class="modal-overlay" @click.self="closeOrder">
      <div :class="['modal', 'card', { 'modal--editing': editingOrder }]">
        <div class="modal-header">
          <h3 class="modal-title">Заказ #{{ selectedOrder.id }}</h3>
          <button @click="closeOrder" class="modal-close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="order-edit-actions">
          <button v-if="!editingOrder" type="button" class="btn btn-secondary" @click="startEditingOrder">Редактировать заказ</button>
          <template v-if="!editingOrder">
            <button v-if="isCdekDelivery(selectedOrder) && !selectedOrder.cdekOrderUuid" type="button" class="btn btn-primary" :disabled="creatingCdek" @click="createCdekOrder">
              {{ creatingCdek ? 'Создаём заказ СДЭК…' : 'Создать заказ СДЭК' }}
            </button>
            <button v-if="isCdekDelivery(selectedOrder) && selectedOrder.cdekOrderUuid && isOrderPaid(selectedOrder.paymentStatus)" type="button" class="btn btn-primary" :disabled="downloadingCdekWaybill" @click="downloadCdekWaybill">
              {{ downloadingCdekWaybill ? 'Готовим накладную СДЭК…' : 'Накладная СДЭК PDF' }}
            </button>
            <button type="button" class="btn btn-secondary" :disabled="downloadingWaybill" @click="downloadWaybill('pdf')">Накладная сайта PDF</button>
            <button type="button" class="btn btn-secondary" :disabled="downloadingWaybill" @click="downloadWaybill('docx')">Накладная Word</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-secondary" :disabled="savingOrder" @click="editingOrder = false">Отмена</button>
            <button type="submit" form="order-edit-form" class="btn btn-primary" :disabled="savingOrder">{{ savingOrder ? 'Сохраняем…' : 'Сохранить изменения' }}</button>
          </template>
        </div>

        <form v-if="editingOrder" id="order-edit-form" class="order-edit-form" @submit.prevent="saveOrder">
          <div class="edit-section-title">Клиент и доставка</div>
          <div class="edit-grid">
            <label>Имя<input v-model.trim="orderDraft.customerName" class="input" required maxlength="500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label>{{ selectedOrder.origin === 'ADMIN_MANUAL' ? 'Email (необязательно)' : 'Email' }}<input v-model.trim="orderDraft.customerEmail" class="input" :type="selectedOrder.origin === 'ADMIN_MANUAL' ? 'text' : 'email'" inputmode="email" :required="selectedOrder.origin !== 'ADMIN_MANUAL'" :maxlength="selectedOrder.origin === 'ADMIN_MANUAL' ? undefined : 500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label>Телефон<input v-model.trim="orderDraft.customerPhone" class="input" type="tel" v-phone-mask required maxlength="500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label>Город<input v-model.trim="orderDraft.deliveryCity" class="input" maxlength="500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label>Тариф доставки<input v-model.trim="orderDraft.deliveryTariffName" class="input" maxlength="500" :disabled="!canEditOrderAmount"></label>
            <label>Код тарифа<input v-model.number="orderDraft.deliveryTariffCode" class="input" type="number" min="0" :disabled="!canEditOrderAmount"></label>
            <label>Стоимость доставки, ₽<input v-model.number="orderDraft.deliveryPrice" class="input" type="number" min="0" step="0.01" :disabled="!canEditOrderAmount"></label>
            <label>Код ПВЗ<input v-model.trim="orderDraft.deliveryPickupPoint" class="input" maxlength="500" :disabled="!canEditOrderAmount"></label>
            <label class="edit-wide">Название ПВЗ<input v-model.trim="orderDraft.deliveryPickupName" class="input" maxlength="500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label class="edit-wide">Адрес доставки<input v-model.trim="orderDraft.shippingAddress" class="input" maxlength="500" :disabled="Boolean(selectedOrder.cdekOrderUuid)"></label>
            <label v-if="selectedOrder.origin === 'ADMIN_MANUAL'">Способ оплаты<select v-model="orderDraft.paymentType" class="input" required><option value="" disabled>Выберите способ</option><option value="cash">Наличные</option><option value="bank_transfer">Банковский перевод</option><option value="external_card">Картой вне сайта</option><option value="external_sbp">СБП вне сайта</option><option value="cash_on_delivery">Наличными курьеру</option><option value="prepaid">Оплачено ранее вне сайта</option><option value="discount">Баллы и скидки</option><option value="no_payment">Без оплаты / подарок</option><option value="other">Другой способ</option></select></label>
            <label class="edit-wide">{{ selectedOrder.origin === 'ADMIN_MANUAL' && Number(selectedOrder.total) === 0 ? 'Почему сумма заказа 0 ₽' : 'Комментарий' }}<textarea v-model.trim="orderDraft.notes" class="input" rows="3" maxlength="4000" :required="selectedOrder.origin === 'ADMIN_MANUAL' && Number(selectedOrder.total) === 0"></textarea></label>
          </div>
          <div class="edit-section-title">Состав заказа</div>
          <p v-if="hasFixedPayment" class="edit-notice">Сумма заказа и оборот пересчитаются по итоговым ценам и составу. Выставленный счёт, платёж и чек сохранят прежнюю сумму; доплату или возврат при необходимости оформите отдельно.</p>
          <p v-if="selectedOrder.cdekOrderUuid" class="edit-notice">Изменение состава здесь не обновит накладную СДЭК — проверьте отправку отдельно.</p>
          <p v-if="['SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'].includes(selectedOrder.status)" class="edit-notice">Заказ уже завершён или отменён. Убедитесь, что изменение состава соответствует фактическому движению товара.</p>
          <div v-for="(item, index) in orderDraft.items" :key="item.key" class="edit-item">
            <label>Товар
              <select v-model.number="item.productId" class="input" required @change="setDraftProductPrice(item)">
                <option v-for="product in editProducts" :key="product.id" :value="product.id">{{ product.title }}</option>
              </select>
            </label>
            <label>Дозировка
              <select v-if="productDosages(editProducts, item.productId).length" v-model="item.dosage" class="input" required @change="setDraftDosagePrice(item)">
                <option v-for="variant in productDosages(editProducts, item.productId)" :key="variant.dosage" :value="variant.dosage">{{ variant.dosage }} · {{ variant.quantity }} шт.</option>
              </select>
              <input v-else class="input" value="Без дозировки" disabled>
            </label>
            <label>Кол-во<input v-model.number="item.quantity" class="input" type="number" min="1" step="1" required></label>
            <label>Цена за штуку, ₽<input v-model="item.price" class="input" type="text" inputmode="decimal" autocomplete="off" required @focus="$event.target.select()" @blur="normalizeItemPrice(item)"></label>
            <button type="button" class="edit-remove" :disabled="orderDraft.items.length === 1" :aria-label="`Удалить товар ${index + 1}`" @click="orderDraft.items.splice(index, 1)"><span aria-hidden="true">×</span><span class="edit-remove-text" aria-hidden="true">Удалить товар</span></button>
          </div>
          <button type="button" class="btn btn-secondary" @click="addOrderItem">+ Добавить товар</button>
          <div class="edit-summary"><span>Новая сумма заказа после скидок</span><strong>{{ formatPrice(draftTotal) }}</strong></div>
          <p v-if="hasFixedPayment" class="edit-notice">Ранее выставлено к оплате: {{ formatPrice(getFixedPaymentAmount(selectedOrder)) }}. В обороте будет учтена итоговая сумма заказа после сохранения.</p>
          <p v-if="editError" class="edit-error" role="alert">{{ editError }}</p>
        </form>

        <div v-else class="order-details">
          <div class="detail-section">
            <h4 class="section-title">Клиент</h4>
            <div class="detail-row">
              <span class="detail-label">Имя</span>
              <router-link v-if="selectedOrder.userId && authStore.can('ADMIN_ONLY')" :to="`/users/${selectedOrder.userId}`" class="detail-value order-user-link" @click="selectedOrder = null">{{ selectedOrder.customerName }}</router-link>
              <span v-else class="detail-value">{{ selectedOrder.customerName }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Email</span>
              <span class="detail-value">{{ selectedOrder.customerEmail }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Телефон</span>
              <span class="detail-value">{{ selectedOrder.customerPhone }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Дата заказа</span>
              <span class="detail-value">{{ formatDate(selectedOrder.createdAt) }} МСК</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Оплата</span>
              <div class="payment-control">
                <div class="payment-control__badges">
                  <span :class="['payment-badge', getPaymentBadge(selectedOrder.paymentStatus)]">
                    {{ getPaymentLabel(selectedOrder.paymentStatus) }}
                  </span>
                  <span v-if="selectedOrder.origin === 'ADMIN_MANUAL'" class="manual-origin-badge">Вручную</span>
                </div>
                <button
                  v-if="!isOrderPaid(selectedOrder.paymentStatus)"
                  @click="markAsPaid(selectedOrder)"
                  class="pay-now-btn"
                >
                  Отметить как оплаченный
                </button>
              </div>
            </div>
            <div v-if="selectedOrder.origin === 'ADMIN_MANUAL' && Number(selectedOrder.total) === 0" class="detail-row"><span class="detail-label">Почему 0 ₽</span><span class="detail-value">{{ selectedOrder.notes || 'Причина не указана' }}</span></div>
            <div v-if="isOrderPaid(selectedOrder.paymentStatus) || selectedOrder.origin === 'ADMIN_MANUAL'" class="detail-row">
              <span class="detail-label">Способ оплаты</span>
              <PaymentMethodChip v-if="selectedOrder.paymentType" :type="selectedOrder.paymentType" />
              <span v-else class="detail-value">Не указан</span>
            </div>
            <div v-if="selectedOrder.status === 'CANCELLED'" class="detail-row">
              <span class="detail-label">Причина отмены</span>
              <span class="detail-value cancel-reason-value">{{ getCancelReasonLabel(selectedOrder.cancelReason) }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Промокод и его владелец</span>
              <div class="promo-meta promo-meta--right">
                <span v-if="selectedOrder.promoCode?.code" class="promo-code-tag">{{ selectedOrder.promoCode.code }}<template v-if="promoDiscountLabel(selectedOrder.promoCode)"> · {{ promoDiscountLabel(selectedOrder.promoCode) }}</template></span>
                <span v-else class="promo-empty">—</span>
                <router-link
                  v-if="selectedOrder.promoCode?.partner?.id"
                  :to="`/partners/${selectedOrder.promoCode.partner.id}`"
                  class="promo-partner-link"
                  :title="selectedOrder.promoCode.partner.user?.email || ''"
                  @click="selectedOrder = null"
                >
                  {{ selectedOrder.promoCode.partner.user?.name || `Партнёр #${selectedOrder.promoCode.partner.id}` }}
                </router-link>
                <button v-if="!selectedOrder.promoCodeId && !showOrderPromo" type="button" class="order-promo-toggle" :disabled="!canAddOrderPromo" @click="showOrderPromo = true">+ Добавить промокод</button>
                <small v-if="!selectedOrder.promoCodeId && !canAddOrderPromo" class="order-promo-hint">{{ !selectedOrder.userId ? 'Нужен зарегистрированный клиент' : 'Промокод доступен до отправки заказа; выставленный, но неоплаченный счёт нужно отменить' }}</small>
              </div>
            </div>
            <form v-if="showOrderPromo && !selectedOrder.promoCodeId" class="order-promo-form" @submit.prevent="applyOrderPromo">
              <div class="order-promo-form__row">
                <input v-model.trim="orderPromoCode" class="input" maxlength="100" autocomplete="off" aria-label="Промокод для заказа" placeholder="Введите промокод" required>
                <button type="submit" class="btn btn-primary" :disabled="applyingOrderPromo || !orderPromoCode">{{ applyingOrderPromo ? 'Применяем…' : 'Применить' }}</button>
                <button type="button" class="btn btn-secondary" :disabled="applyingOrderPromo" @click="showOrderPromo = false; orderPromoError = ''">Отмена</button>
              </div>
              <p class="edit-notice">{{ isOrderPaid(selectedOrder.paymentStatus) ? 'Скидка уменьшит итог заказа и партнёрскую комиссию. Уже полученная оплата не возвращается автоматически: разницу нужно вернуть клиенту отдельно.' : 'Скидка изменит сумму к оплате и партнёрскую комиссию после оплаты.' }}</p>
              <p v-if="orderPromoError" class="edit-error" role="alert">{{ orderPromoError }}</p>
            </form>
            <div v-if="getPartnerBonusAmount(selectedOrder) > 0" class="partner-bonus-card">
              <div class="partner-bonus-card__icon">₽</div>
              <div class="partner-bonus-card__content">
                <span>Списано партнёрских баллов</span>
                <strong>-{{ formatPrice(getPartnerBonusAmount(selectedOrder)) }}</strong>
                <small v-if="selectedOrder.partnerBonusInfo?.partnerName || selectedOrder.partnerBonusInfo?.partnerEmail">
                  {{ selectedOrder.partnerBonusInfo?.partnerName || selectedOrder.partnerBonusInfo?.partnerEmail }}
                </small>
              </div>
              <div class="partner-bonus-card__balance">
                <span>Баланс</span>
                <strong>{{ formatPrice(getPartnerAvailableBalance(selectedOrder)) }}</strong>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <h4 class="section-title">Начисления после покупки</h4>
            <div class="detail-row"><span class="detail-label">Партнёру</span><span class="detail-value">{{ selectedOrder.commission ? `+${formatPrice(selectedOrder.commission.amount)} (${selectedOrder.commission.percentage}%)` : 'Нет начисления' }}</span></div>
            <div v-if="selectedOrder.commission?.partner" class="detail-row"><span class="detail-label">Получатель комиссии</span><router-link :to="`/partners/${selectedOrder.commission.partner.id}`" class="detail-value promo-partner-link" @click="selectedOrder = null">{{ selectedOrder.commission.partner.user?.name || selectedOrder.commission.partner.user?.email || `Партнёр #${selectedOrder.commission.partner.id}` }} (#{{ selectedOrder.commission.partner.id }})</router-link></div>
            <p v-if="selectedOrder.commission?.partner?.id && selectedOrder.promoCode?.partner?.id && selectedOrder.commission.partner.id !== selectedOrder.promoCode.partner.id" class="edit-notice">Промокод принадлежит другому партнёру. Комиссия начислена получателю, указанному выше: клиент был закреплён за ним при оформлении заказа.</p>
            <div class="detail-row"><span class="detail-label">Клиенту</span><span class="detail-value">{{ earnedCustomerPoints(selectedOrder) ? `+${earnedCustomerPoints(selectedOrder).toLocaleString('ru-RU')} баллов` : 'Нет начисления' }}</span></div>
            <p class="edit-notice">Здесь учитываются баллы за консультацию и 10% за заказы, оформленные с 22 по 31 декабря 2026 года по московскому времени.</p>
          </div>

          <div class="detail-section" v-if="selectedOrder.deliveryTariffName">
            <h4 class="section-title">{{ getDeliverySectionTitle(selectedOrder) }}</h4>
            <div class="cdek-info">
              <div class="cdek-tariff">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
                </svg>
                <div>
                  <strong>{{ selectedOrder.deliveryTariffName }}</strong>
                  <span v-if="isCdekDelivery(selectedOrder)">
                    {{ Number(selectedOrder.deliveryPrice) > 0
                      ? `Сбор за доставку с получателя: ${formatPrice(selectedOrder.deliveryPrice)}`
                      : 'Стоимость доставки не указана — перед созданием заявки заполните её' }}
                  </span>
                  <span v-else>{{ selectedOrder.deliveryPrice ? formatPrice(selectedOrder.deliveryPrice) : 'Не рассчитана' }}</span>
                </div>
              </div>
              <div class="cdek-location">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
                </svg>
                <span>{{ selectedOrder.deliveryCity }}</span>
              </div>
              <div v-if="selectedOrder.deliveryPickupName" class="cdek-pvz">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
                </svg>
                <div>
                  <strong>{{ selectedOrder.deliveryPickupName }}</strong>
                </div>
              </div>
              <div v-if="selectedOrder.cdekOrderUuid" class="cdek-uuid">
                <span class="uuid-label">UUID СДЭК:</span>
                <code>{{ selectedOrder.cdekOrderUuid }}</code>
              </div>
            </div>

            <div v-if="isCdekDelivery(selectedOrder)" class="cdek-actions">
              <p v-if="cdekRegisterError" class="cdek-register-error" role="alert">{{ cdekRegisterError }}</p>
              <button v-if="selectedOrder.cdekOrderUuid" @click="syncCdekStatus" class="btn btn-secondary" :disabled="syncingCdek">
                <span v-if="syncingCdek" class="spinner-sm"></span>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/>
                </svg>
                Проверить статус СДЭК
              </button>
            </div>

            <div v-if="cdekStatus" class="cdek-status-block">
              <h5>Статус СДЭК:</h5>
              <div class="status-timeline">
                <div 
                  v-for="(status, idx) in cdekStatus" 
                  :key="idx" 
                  class="status-step"
                  :class="{ active: idx === 0 }"
                >
                  <div class="step-dot"></div>
                  <div class="step-info">
                    <strong>{{ status.name }}</strong>
                    <span>{{ status.date }}</span>
                  </div>
                </div>
              </div>
            </div>

            <section v-if="cdekMessages.length" class="cdek-warning" role="alert">
              <div class="cdek-warning__heading">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 8v4.5M12 16.4h.01M10.3 3.4 2.8 17a2.25 2.25 0 0 0 1.97 3.34h14.46A2.25 2.25 0 0 0 21.2 17L13.7 3.4a1.95 1.95 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span>Сообщение СДЭК</span>
              </div>
              <p v-for="message in cdekMessages" :key="message">{{ message }}</p>
            </section>
          </div>

          <div class="detail-section" v-if="selectedOrder.shippingAddress">
            <h4 class="section-title">Адрес</h4>
            <div class="detail-row">
              <span class="detail-value full-width">{{ selectedOrder.shippingAddress }}</span>
            </div>
          </div>

          <div class="detail-section">
            <h4 class="section-title">Товары</h4>
            <div class="order-items-cards">
              <div v-for="item in selectedOrder.items" :key="item.id" class="order-item-card">
                <div class="order-item-card__media">
                  <img
                    v-if="item.product?.image"
                    :src="item.product.image"
                    :alt="item.product?.title || 'Товар'"
                    class="order-item-card__img"
                  >
                  <div v-else class="order-item-card__placeholder">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/>
                    </svg>
                  </div>
                </div>
                <div class="order-item-card__content">
                  <span class="item-name">{{ item.product?.title || 'Товар #' + item.productId }}</span>
                  <span v-if="item.adminAddedAt" class="admin-added-label">Добавлено администратором</span>
                  <span v-else-if="item.adminUnbilled" class="admin-added-label">Изменено администратором</span>
                  <span v-if="item.dosage" class="item-qty">Дозировка: {{ item.dosage }}</span>
                  <span class="item-qty">{{ item.quantity }} шт × {{ formatPrice(item.price) }}</span>
                </div>
                <div class="order-item-card__sum">
                  {{ formatPrice(item.quantity * item.price) }}
                </div>
              </div>
            </div>
          </div>

          <div class="order-totals">
            <div class="total-row" v-if="selectedOrder.deliveryPrice && !isCdekDelivery(selectedOrder)">
              <span>Доставка</span>
              <span>{{ formatPrice(selectedOrder.deliveryPrice) }}</span>
            </div>
            <div class="total-row" v-if="getPromoDiscountAmount(selectedOrder) > 0">
              <span>Промокод {{ selectedOrder.promoCode?.code || '' }}</span>
              <span class="discount">-{{ formatPrice(getPromoDiscountAmount(selectedOrder)) }}</span>
            </div>
            <div class="total-row" v-if="Number(selectedOrder.userPointsUsed) > 0">
              <span>Списано баллов клиента</span>
              <span class="discount">-{{ formatPrice(selectedOrder.userPointsUsed) }}</span>
            </div>
            <div class="total-row total-row--bonus" v-if="getPartnerBonusAmount(selectedOrder) > 0">
              <span>Списано баллов партнёра</span>
              <span class="discount">-{{ formatPrice(getPartnerBonusAmount(selectedOrder)) }}</span>
            </div>
            <div class="total-row" v-if="getOtherDiscountAmount(selectedOrder) > 0"><span>Другая скидка</span><span class="discount">-{{ formatPrice(getOtherDiscountAmount(selectedOrder)) }}</span></div>
            <div class="total-row final">
              <span>{{ isCdekDelivery(selectedOrder) ? 'Итого без доставки СДЭК' : 'Итого' }}</span>
              <span class="total-value">{{ formatPrice(getOrderDetailTotal(selectedOrder)) }}</span>
            </div>
            <div v-if="hasFixedPayment && Math.round(getFixedPaymentAmount(selectedOrder) * 100) !== Math.round(Number(selectedOrder.total || 0) * 100)" class="total-row">
              <span>Ранее выставлено к оплате</span>
              <span>{{ formatPrice(getFixedPaymentAmount(selectedOrder)) }}</span>
            </div>
          </div>

          <div v-if="selectedOrder.notes" class="order-notes">
            <h5>Комментарий:</h5>
            <p>{{ selectedOrder.notes }}</p>
          </div>
        </div>

        <div class="modal-footer">
          <div class="modal-status-select">
            <label class="form-label">Изменить статус:</label>
            <select :value="selectedOrder.status" @change="updateStatus(selectedOrder.id, $event.target.value, $event.target)" class="status-select-full">
              <option value="PENDING">Ожидает</option>
              <option value="PROCESSING">В обработке</option>
              <option value="SHIPPED">Отправлен</option>
              <option value="DELIVERED">Доставлен</option>
              <option value="RETURNED">Возврат</option>
              <option value="CANCELLED">Отменён</option>
            </select>
          </div>
          <button
            v-if="selectedOrder.status === 'CANCELLED'"
            @click="deleteOrder(selectedOrder)"
            class="btn btn-danger btn-full"
          >
            Удалить заказ
          </button>
          <button @click="closeOrder" class="btn btn-secondary btn-full">Закрыть</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { calculateOffers, offerSummary } from '../../../server/src/utils/checkoutRules.js'

import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import deliveryApi from '../api/delivery'
import AdminSearchPanel from '../components/AdminSearchPanel.vue'
import AdminPagination from '../components/AdminPagination.vue'
import OrderReportExport from '../components/OrderReportExport.vue'
import OrderFiltersDrawer from '../components/OrderFiltersDrawer.vue'
import { cleanOrderFilters, orderFilterLabel } from '../components/orderFilterFields'
import PaymentMethodChip from '../components/PaymentMethodChip.vue'
import { useAuthStore } from '../store/auth'

const API_URL = '/api/admin'
const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const initialPage = Number(route.query.page)
function currentMoscowWeek() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const day = new Date(`${today}T12:00:00Z`)
  const monday = new Date(day)
  monday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  const sunday = new Date(monday)
  sunday.setUTCDate(monday.getUTCDate() + 6)
  return { from: monday.toISOString().slice(0, 10), to: sunday.toISOString().slice(0, 10) }
}
const initialWeek = currentMoscowWeek()
const validCalendarDay = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
const initialDates = validCalendarDay(route.query.dateFrom) && validCalendarDay(route.query.dateTo) && String(route.query.dateFrom) <= String(route.query.dateTo)
const periodMode = ref(route.query.period === 'all' ? 'all' : initialDates ? 'custom' : 'week')
const dateFrom = ref(initialDates ? String(route.query.dateFrom) : initialWeek.from)
const dateTo = ref(initialDates ? String(route.query.dateTo) : initialWeek.to)
const isCurrentWeek = computed(() => {
  if (periodMode.value === 'all') return false
  const week = currentMoscowWeek()
  return dateFrom.value === week.from && dateTo.value === week.to
})
const periodError = ref('')
const scrollStorageKey = 'admin-orders-list-scroll'
const allowedOrderStatuses = new Set(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED', 'CANCELLED'])

const orders = ref([])
const ordersTableWrapper = ref(null)
const total = ref(0)
const loading = ref(true)
const filterStatus = ref(allowedOrderStatuses.has(String(route.query.status || '')) ? String(route.query.status) : '')
const filterFavorites = ref(route.query.favorites === '1')
const filtersOpen = ref(false)
const filtersTrigger = ref(null)
const advancedFilters = ref(cleanOrderFilters(route.query))
const ordersLoadError = ref('')
const filterOptions = ref({ products: [], categories: [], partners: [] })
function filterChipLabel(key, value) {
  const item = key === 'productId' ? filterOptions.value.products.find(p => p.id === Number(value)) : key === 'categoryId' ? filterOptions.value.categories.find(p => p.id === Number(value)) : key === 'partnerId' ? filterOptions.value.partners.find(p => p.id === Number(value)) : null
  return orderFilterLabel(key, item?.title || item?.name || item?.user?.name || item?.user?.email || value)
}
const activeFilterChips = computed(() => [
  ...Object.entries(advancedFilters.value).map(([key, value]) => ({ key, label: filterChipLabel(key, value) })),
  ...(filterStatus.value ? [{ key: 'legacyStatus', label: orderFilterLabel('statuses', filterStatus.value) }] : []),
  ...(filterFavorites.value ? [{ key: 'favorites', label: 'Избранные' }] : [])
])
const activeFilterCount = computed(() => activeFilterChips.value.length)
function applyOrderFilters(filters) {
  advancedFilters.value = cleanOrderFilters(filters)
  filterStatus.value = ''
  filtersOpen.value = false
  handleStatusFilterChange()
}
function removeOrderFilter(key) {
  if (key === 'legacyStatus') filterStatus.value = ''
  else if (key === 'favorites') filterFavorites.value = false
  else { const next = { ...advancedFilters.value }; delete next[key]; advancedFilters.value = next }
  handleStatusFilterChange()
}
function clearOrderFilters() {
  advancedFilters.value = {}
  filterStatus.value = ''
  filterFavorites.value = false
  handleStatusFilterChange()
}

const search = ref(String(route.query.q || ''))
const favoriteSavingId = ref(null)
const selectedOrder = ref(null)
const cdekRegisterError = ref('')
const downloadingWaybill = ref(false)
const downloadingCdekWaybill = ref(false)
const exportLoading = ref(false)
const showManualOrder = ref(false)
const manualSaving = ref(false)
const manualError = ref('')
const manualUserQuery = ref('')
const manualSelectedUserLabel = ref('')
const manualUsers = ref([])
const manualUsersTotal = ref(0)
const manualUsersLoading = ref(false)
const manualUserSearchError = ref('')
const manualProducts = ref([])
const manualBoundPartnerId = ref(null)
const manualOwnPartnerId = ref(null)
const manualUserPointsBalance = ref(0)
const manualPartnerPointsBalance = ref(0)
const manualDeliveryMode = ref('cdek')
const manualCityQuery = ref('')
const manualCityResults = ref([])
const manualCityLoading = ref(false)
const manualCitySearched = ref(false)
const manualSelectedCity = ref(null)
const manualPoints = ref([])
const manualPointsLoading = ref(false)
const manualPointQuery = ref('')
const manualSelectedPoint = ref(null)
const manualCdekCalculating = ref(false)
const manualCdekError = ref('')
const manualCdekQuoteKey = ref('')
const manualDeliveryPriceEdited = ref(false)
const manualDraft = ref(emptyManualDraft())
const manualPromoPreview = ref(null)
const manualPromoLoading = ref(false)
const manualPromoError = ref('')
const manualMatchedPoints = computed(() => {
  const query = manualPointQuery.value.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim()
  if (!query) return manualPoints.value
  return manualPoints.value.filter(point => `${point.name || ''} ${point.address || ''} ${point.code || ''}`.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').includes(query))
})
const manualPointMatchCount = computed(() => manualMatchedPoints.value.length)
const manualFilteredPoints = computed(() => manualMatchedPoints.value.slice(0, manualPointQuery.value ? 60 : 12))
function parseItemPrice(value) {
  const normalized = String(value ?? '').trim().replace(',', '.')
  return /^\d+(?:\.\d{1,2})?$/.test(normalized) ? Number(normalized) : NaN
}

function normalizeItemPrice(item) {
  const price = parseItemPrice(item.price)
  if (Number.isFinite(price)) item.price = price
}

const manualDraftSubtotal = computed(() => manualDraft.value.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (parseItemPrice(item.price) || 0), 0))
const manualGiftOffer = ref(null)
const manualOffers = computed(() => calculateOffers(manualGiftOffer.value?.rules || [],
  manualDraft.value.items.map(i => ({ ...i, price: parseItemPrice(i.price) })),
  manualDraftSubtotal.value - Number(manualAppliedPromo.value?.discountAmount || 0) - Number(manualDraft.value.userPointsUsed || 0) - Number(manualDraft.value.partnerBonusAmount || 0),
  Boolean(manualAppliedPromo.value)))
const manualGiftWeight = computed(() => manualOffers.value.gifts.reduce((n, g) => n + g.weight, 0))
watch(showManualOrder, (open, _previous, onCleanup) => {
  if (!open) return
  let disposed = false
  const refresh = async () => {
    try {
      const { data } = await axios.get('/api/products/checkout-gift', { timeout: 10000 })
      if (!disposed) manualGiftOffer.value = data
    } catch { if (!disposed) manualGiftOffer.value = null }
  }
  refresh()
  const timer = setInterval(refresh, 60000)
  onCleanup(() => { disposed = true; clearInterval(timer); manualGiftOffer.value = null })
})
const manualPromoKey = computed(() => JSON.stringify([String(manualDraft.value.promoCode || '').trim().toUpperCase(), manualDraft.value.userId, manualDraft.value.partnerId || null, Math.round(manualDraftSubtotal.value * 100), Number(manualDraft.value.userPointsUsed || 0)]))
const manualAppliedPromo = computed(() => manualPromoPreview.value?.key === manualPromoKey.value ? manualPromoPreview.value : null)
const manualPartnerPointsMax = computed(() => {
  const draft = manualDraft.value
  const remaining = manualDraftSubtotal.value + (draft.deliveryTariffCode || draft.deliveryPickupPoint ? 0 : Number(draft.deliveryPrice || 0)) - Number(manualAppliedPromo.value?.discountAmount || 0) - Number(draft.userPointsUsed || 0)
  return Math.max(0, Math.round(Math.min(manualPartnerPointsBalance.value, remaining) * 100) / 100)
})
const manualDraftTotal = computed(() => {
  const draft = manualDraft.value
  return Math.round(Math.max(0, manualDraftSubtotal.value + (draft.deliveryTariffCode || draft.deliveryPickupPoint ? 0 : (Number(draft.deliveryPrice) || 0)) - Number(manualAppliedPromo.value?.discountAmount || 0) - Number(draft.userPointsUsed || 0) - Number(draft.partnerBonusAmount || 0) - manualOffers.value.discount) * 100) / 100
})
const editingOrder = ref(false)
const savingOrder = ref(false)
const orderDraft = ref(null)
const editProducts = ref([])
const editError = ref('')
const showOrderPromo = ref(false)
const orderPromoCode = ref('')
const orderPromoError = ref('')
const applyingOrderPromo = ref(false)
const hasFixedPayment = computed(() => Boolean(selectedOrder.value && (selectedOrder.value.paymentId || selectedOrder.value.paymentLinkId || selectedOrder.value.paymentUrl || selectedOrder.value.paymentCreationToken || selectedOrder.value.paymentCreationStartedAt || isOrderPaid(selectedOrder.value.paymentStatus) || (selectedOrder.value.paymentStatus === 'CASH_ON_DELIVERY' && ['SHIPPED', 'DELIVERED', 'RETURNED'].includes(selectedOrder.value.status)))))
const canEditOrderAmount = computed(() => {
  const order = selectedOrder.value
  return Boolean(order && !hasFixedPayment.value && !order.cdekOrderUuid && !['CANCELLED', 'RETURNED', 'SHIPPED', 'DELIVERED'].includes(order.status))
})
const canAddOrderPromo = computed(() => {
  const order = selectedOrder.value
  return Boolean(order && order.userId && !order.promoCodeId && !order.cdekOrderUuid &&
    !['CANCELLED', 'RETURNED', 'SHIPPED', 'DELIVERED'].includes(order.status) &&
    (!hasFixedPayment.value || String(order.paymentStatus || '').toUpperCase() === 'PAID'))
})
const draftCompositionTotal = computed(() => orderDraft.value?.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (parseItemPrice(item.price) || 0), 0) || 0)
const draftTotal = computed(() => {
  if (!orderDraft.value) return 0
  const subtotal = draftCompositionTotal.value
  const delivery = orderDraft.value.deliveryTariffCode || orderDraft.value.deliveryPickupPoint ? 0 : (Number(orderDraft.value.deliveryPrice) || 0)
  return Math.round(Math.max(0, subtotal + delivery - Number(selectedOrder.value?.discountAmount || 0)) * 100) / 100
})
const creatingCdek = ref(false)
const syncingCdek = ref(false)
const cdekStatus = ref(null)
const cdekMessages = ref([])
const cancelReasonOptions = [
  { value: 'high_price', label: 'Высокая цена' },
  { value: 'long_delivery', label: 'Долгая доставка' },
  { value: 'scheme_mismatch', label: 'Не подошел по схеме приема' },
  { value: 'changed_mind', label: 'Передумал принимать пептиды' },
  { value: 'other', label: 'Другое' }
]
const currentPage = ref(Number.isSafeInteger(initialPage) && initialPage > 0 ? initialPage : 1)
const ORDERS_PER_PAGE = 10
const listQuery = computed(() => ({
  ...advancedFilters.value,
  ...(currentPage.value > 1 ? { page: String(currentPage.value) } : {}),
  ...(search.value.trim() ? { q: search.value.trim() } : {}),
  ...(filterStatus.value ? { status: filterStatus.value } : {}),
  ...(filterFavorites.value ? { favorites: '1' } : {}),
  ...(periodMode.value === 'all' ? { period: 'all' } : { dateFrom: dateFrom.value, dateTo: dateTo.value })
}))

function saveScrollPosition() {
  try {
    sessionStorage.setItem(scrollStorageKey, JSON.stringify({
      path: route.fullPath, y: window.scrollY, x: ordersTableWrapper.value?.scrollLeft || 0
    }))
  } catch { /* Storage can be disabled by the browser. */ }
}

async function restoreScrollPosition() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(scrollStorageKey) || 'null')
    if (saved?.path !== route.fullPath || !Number.isFinite(saved.y)) return
    await nextTick()
    requestAnimationFrame(() => {
      window.scrollTo(0, saved.y)
      if (ordersTableWrapper.value) ordersTableWrapper.value.scrollLeft = Number(saved.x) || 0
    })
  } catch { /* Keep the normal browser scroll position. */ }
}

function syncListQuery() {
  const target = router.resolve({ path: '/orders', query: listQuery.value })
  if (target.fullPath !== route.fullPath) router.replace({ path: '/orders', query: listQuery.value })
}
const stats = ref({
  PENDING: 0,
  PROCESSING: 0,
  SHIPPED: 0,
  DELIVERED: 0
})

let searchTimer = null
let ordersRequestId = 0
let manualSearchTimer = null
let manualUserSearchRequestId = 0
let manualCustomerRequestId = 0
let manualCitySearchTimer = null
let manualCityRequestId = 0
let manualQuoteRequestId = 0

function emptyManualDraft() {
  return { userId: null, partnerId: '', customerName: '', customerEmail: '', customerPhone: '', status: 'PENDING', paymentStatus: 'PENDING',
    paymentType: '', promoCode: '', userPointsUsed: 0, partnerBonusAmount: 0, items: [], deliveryPrice: 0, deliveryTariffName: '', deliveryTariffCode: '', deliveryCity: '', deliveryPickupPoint: '', deliveryPickupName: '', shippingAddress: '', notes: '' }
}

function handleManualPaymentStatusChange() {
  if (manualDraft.value.paymentStatus === 'CASH_ON_DELIVERY') manualDraft.value.paymentType = 'cash_on_delivery'
  else if (manualDraft.value.paymentType === 'cash_on_delivery') manualDraft.value.paymentType = ''
}

function earnedCustomerPoints(order) {
  return (order?.pointTransactions || []).reduce((sum, transaction) => sum + (Number(transaction.amount) || 0), 0)
}

async function openManualOrder() {
  manualDraft.value = emptyManualDraft()
  manualPromoPreview.value = null
  manualPromoError.value = ''
  manualDraft.value.deliveryTariffCode = 136
  manualDraft.value.deliveryTariffName = 'ПВЗ СДЭК'
  manualDeliveryMode.value = 'cdek'
  manualCityQuery.value = ''
  manualCityResults.value = []
  manualCityLoading.value = false
  manualCitySearched.value = false
  manualSelectedCity.value = null
  manualPoints.value = []
  manualPointsLoading.value = false
  manualPointQuery.value = ''
  manualSelectedPoint.value = null
  manualCdekCalculating.value = false
  manualCdekError.value = ''
  manualCdekQuoteKey.value = ''
  manualDeliveryPriceEdited.value = false
  manualCityRequestId++
  manualQuoteRequestId++
  manualUserQuery.value = ''
  manualSelectedUserLabel.value = ''
  manualUsers.value = []
  manualUsersTotal.value = 0
  manualUserSearchError.value = ''
  manualProducts.value = []
  manualBoundPartnerId.value = null
  manualOwnPartnerId.value = null
  manualUserPointsBalance.value = 0
  manualPartnerPointsBalance.value = 0
  manualCustomerRequestId++
  manualError.value = ''
  showManualOrder.value = true
  try {
    const { data } = await axios.get(`${API_URL}/products`, { params: { limit: 1000 } })
    manualProducts.value = data.products || []
    if (manualProducts.value.length) addManualItem()
  } catch {
    manualError.value = 'Не удалось загрузить товары'
  }
}

function closeManualOrder() {
  if (!manualSaving.value) {
    showManualOrder.value = false
    clearTimeout(manualSearchTimer)
    manualUserSearchRequestId++
    manualCustomerRequestId++
    manualUsersLoading.value = false
    clearTimeout(manualCitySearchTimer)
    manualCityRequestId++
    manualQuoteRequestId++
  }
}

function clearManualCdekSelection() {
  manualQuoteRequestId++
  manualCdekCalculating.value = false
  manualSelectedPoint.value = null
  manualDraft.value.deliveryPickupPoint = ''
  manualDraft.value.deliveryPickupName = ''
  manualDraft.value.shippingAddress = ''
  manualDraft.value.deliveryPrice = 0
  manualCdekQuoteKey.value = ''
  manualDeliveryPriceEdited.value = false
}

function setManualDeliveryMode(mode) {
  if (manualDeliveryMode.value === mode) return
  manualDeliveryMode.value = mode
  if (mode === 'self_pickup' && (manualDraft.value.paymentStatus === 'CASH_ON_DELIVERY' || manualDraft.value.paymentType === 'cash_on_delivery')) {
    manualDraft.value.paymentStatus = 'PENDING'
    manualDraft.value.paymentType = ''
  }
  manualCdekError.value = ''
  clearManualCdekSelection()
  if (mode === 'cdek') {
    manualDraft.value.deliveryTariffCode = 136
    manualDraft.value.deliveryTariffName = 'ПВЗ СДЭК'
    manualDraft.value.deliveryCity = ''
  } else {
    manualCityRequestId++
    clearTimeout(manualCitySearchTimer)
    manualCityQuery.value = ''
    manualCityResults.value = []
    manualSelectedCity.value = null
    manualPoints.value = []
    manualDraft.value.deliveryTariffCode = ''
    manualDraft.value.deliveryTariffName = mode === 'self_pickup' ? 'Самовывоз' : 'Доставка по адресу'
    manualDraft.value.deliveryCity = ''
  }
}

async function searchManualCities() {
  const query = manualCityQuery.value.trim()
  if (!showManualOrder.value || manualDeliveryMode.value !== 'cdek' || query.length < 3) return
  const requestId = ++manualCityRequestId
  manualCityLoading.value = true
  manualCitySearched.value = false
  manualCdekError.value = ''
  try {
    const { data } = await deliveryApi.post('/find-city', { name: query })
    if (requestId !== manualCityRequestId) return
    manualCityResults.value = Array.isArray(data) ? data.slice(0, 20) : []
    manualCitySearched.value = true
  } catch (error) {
    if (requestId !== manualCityRequestId) return
    manualCityResults.value = []
    manualCdekError.value = error.response?.data?.error || 'Не удалось найти город СДЭК. Попробуйте ещё раз.'
  } finally {
    if (requestId === manualCityRequestId) manualCityLoading.value = false
  }
}

async function selectManualCity(city) {
  const requestId = ++manualCityRequestId
  manualSelectedCity.value = city
  manualCityQuery.value = city.city
  manualCityResults.value = []
  manualCitySearched.value = false
  manualPoints.value = []
  manualPointQuery.value = ''
  clearManualCdekSelection()
  manualDraft.value.deliveryCity = city.city
  manualDraft.value.deliveryTariffCode = 136
  manualDraft.value.deliveryTariffName = 'ПВЗ СДЭК'
  manualPointsLoading.value = true
  manualCdekError.value = ''
  try {
    const { data } = await deliveryApi.get('/pickup-points', { params: { city_code: city.code, limit: 1000 } })
    if (requestId !== manualCityRequestId) return
    manualPoints.value = Array.isArray(data) ? data : []
    if (!manualPoints.value.length) manualCdekError.value = 'В этом городе ПВЗ не найдены. Выберите другой город.'
  } catch (error) {
    if (requestId !== manualCityRequestId) return
    manualCdekError.value = error.response?.data?.error || 'Не удалось загрузить пункты выдачи СДЭК.'
  } finally {
    if (requestId === manualCityRequestId) manualPointsLoading.value = false
  }
}

function clearManualPoint() {
  clearManualCdekSelection()
  manualCdekError.value = ''
}

function manualCdekCurrentQuoteKey() {
  return JSON.stringify({
    city: manualSelectedCity.value?.code,
    point: manualSelectedPoint.value?.code,
    giftWeight: manualGiftWeight.value, discount: manualOffers.value.discount,
    items: manualDraft.value.items.map(item => [item.productId, item.quantity, item.price])
  })
}

async function selectManualPoint(point) {
  manualSelectedPoint.value = point
  manualDraft.value.deliveryPickupPoint = point.code
  manualDraft.value.deliveryPickupName = point.name
  manualDraft.value.shippingAddress = point.address || ''
  manualCdekError.value = ''
  await calculateManualCdekPrice()
}

async function calculateManualCdekPrice() {
  if (!manualSelectedCity.value || !manualSelectedPoint.value) return false
  const requestId = ++manualQuoteRequestId
  const quoteKey = manualCdekCurrentQuoteKey()
  const weight = manualDraft.value.items.reduce((sum, item) => {
    const product = manualProducts.value.find(product => product.id === item.productId)
    return sum + Math.max(1, Number(item.quantity) || 0) * Math.max(0, Number.parseInt(product?.weight, 10) || 0)
  }, 0)
  const subtotal = manualDraftSubtotal.value
  manualCdekCalculating.value = true
  manualCdekError.value = ''
  try {
    const { data } = await deliveryApi.post('/calculate-by-tariff', {
      tariff_code: 136,
      from_code: 44,
      to_code: manualSelectedCity.value.code,
      to_location: {
        code: manualSelectedCity.value.code,
        city: manualSelectedCity.value.city,
        country: manualSelectedCity.value.country || manualSelectedCity.value.country_name || '',
        country_code: manualSelectedCity.value.country_code || manualSelectedCity.value.countryCode || ''
      },
      weight: Math.max(1, Math.round(weight + (manualGiftWeight.value))),
      declared_value: Math.max(0, subtotal - manualOffers.value.discount)
    })
    if (requestId !== manualQuoteRequestId || quoteKey !== manualCdekCurrentQuoteKey()) return false
    const price = Number(data?.total_sum ?? data?.total_price ?? data?.delivery_sum)
    if (!Number.isFinite(price) || price < 0) throw new Error('СДЭК не вернул стоимость доставки')
    manualDraft.value.deliveryPrice = price
    manualDraft.value.deliveryTariffCode = Number(data?.selected_tariff_code || data?.tariff_code || 136)
    manualDraft.value.deliveryTariffName = data?.selected_tariff_name || data?.tariff_name || 'ПВЗ СДЭК'
    manualCdekQuoteKey.value = quoteKey
    manualDeliveryPriceEdited.value = false
    return true
  } catch (error) {
    if (requestId !== manualQuoteRequestId) return false
    manualCdekError.value = error.response?.data?.error || error.message || 'Не удалось рассчитать доставку. Укажите стоимость вручную.'
    return false
  } finally {
    if (requestId === manualQuoteRequestId) manualCdekCalculating.value = false
  }
}

async function selectManualUser(user) {
  const requestId = ++manualCustomerRequestId
  manualDraft.value.userId = user.id
  manualBoundPartnerId.value = null
  manualOwnPartnerId.value = null
  manualDraft.value.partnerId = ''
  manualDraft.value.userPointsUsed = 0
  manualDraft.value.partnerBonusAmount = 0
  manualUserPointsBalance.value = 0
  manualPartnerPointsBalance.value = 0
  manualDraft.value.customerName = user.name || ''
  manualDraft.value.customerEmail = user.email || ''
  manualDraft.value.customerPhone = user.phone || ''
  manualSelectedUserLabel.value = `${user.name} · ${user.email}`
  manualUserQuery.value = manualSelectedUserLabel.value
  manualUsers.value = []
  try {
    const { data } = await axios.get(`${API_URL}/orders/customer/${user.id}`)
    if (requestId !== manualCustomerRequestId || manualDraft.value.userId !== user.id) return
    manualPartnerPointsBalance.value = Math.max(0, Number(data.partnerAvailableBalance || 0))
    manualOwnPartnerId.value = data.user?.partner?.id || null
    manualBoundPartnerId.value = data.user?.partnerUser?.partner?.id || null
    manualUserPointsBalance.value = Math.max(0, Number(data.user?.pointsBalance || 0))
    manualDraft.value.partnerId = manualBoundPartnerId.value || ''
    if (manualDeliveryMode.value === 'address') manualDraft.value.shippingAddress = data.user?.address || ''
  } catch {
    if (requestId === manualCustomerRequestId) manualError.value = 'Не удалось проверить партнёрский статус и закрепление клиента'
  }
}

function clearManualUser() {
  manualCustomerRequestId++
  manualDraft.value.userId = null
  manualDraft.value.partnerId = ''
  manualDraft.value.userPointsUsed = 0
  manualDraft.value.partnerBonusAmount = 0
  manualUserPointsBalance.value = 0
  manualPartnerPointsBalance.value = 0
  manualBoundPartnerId.value = null
  manualOwnPartnerId.value = null
  manualSelectedUserLabel.value = ''
  manualUserQuery.value = ''
  manualUsers.value = []
}

function addManualItem() {
  const product = manualProducts.value[0]
  if (!product) return
  const variant = productDosages(manualProducts.value, product.id)[0]
  manualDraft.value.items.push({ key: `manual-${Date.now()}-${Math.random()}`, productId: product.id, dosage: variant?.dosage || '', quantity: 1, price: Number(variant?.price ?? product.price) || 0 })
}

function productDosages(products, productId) {
  const product = products.find(entry => entry.id === productId)
  const dosages = Array.isArray(product?.specs?.dosages) ? product.specs.dosages : []
  return dosages.filter(entry => String(entry?.dosage || '').trim())
}

function setManualProductPrice(item) {
  const product = manualProducts.value.find(product => product.id === item.productId)
  if (!product) return
  const variant = productDosages(manualProducts.value, item.productId)[0]
  item.dosage = variant?.dosage || ''
  item.price = Number(variant?.price ?? product.price) || 0
}

function setManualDosagePrice(item) {
  const variant = productDosages(manualProducts.value, item.productId).find(entry => entry.dosage === item.dosage)
  const product = manualProducts.value.find(entry => entry.id === item.productId)
  if (product) item.price = Number(variant?.price ?? product.price) || 0
}

async function validateManualPromo() {
  const key = manualPromoKey.value
  manualPromoPreview.value = null
  manualPromoError.value = ''
  if (!manualDraft.value.userId) {
    manualPromoError.value = 'Для промокода выберите зарегистрированного клиента'
    return
  }
  manualPromoLoading.value = true
  try {
    const { data } = await axios.post(`${API_URL}/orders/promo/validate`, {
      promoCode: manualDraft.value.promoCode,
      userId: manualDraft.value.userId,
      partnerId: manualDraft.value.partnerId || null,
      subtotal: manualDraftSubtotal.value,
      userPointsUsed: Number(manualDraft.value.userPointsUsed || 0)
    })
    if (key === manualPromoKey.value) manualPromoPreview.value = { ...data, key }
  } catch (error) {
    if (key === manualPromoKey.value) manualPromoError.value = error.response?.data?.error || 'Не удалось проверить промокод'
  } finally {
    manualPromoLoading.value = false
  }
}

async function createManualOrder() {
  if (manualSaving.value) return
  manualError.value = ''
  if (!manualDraft.value.paymentType) {
    manualError.value = 'Укажите способ оплаты'
    return
  }
  if (manualDraft.value.items.some(item => !Number.isFinite(parseItemPrice(item.price)))) {
    manualError.value = 'Проверьте цену товара: укажите сумму в рублях, не более двух знаков после запятой'
    return
  }
  const pointsUsed = Number(manualDraft.value.userPointsUsed || 0)
  if (!Number.isSafeInteger(pointsUsed) || pointsUsed < 0 || pointsUsed > manualUserPointsBalance.value || pointsUsed > Math.floor(manualDraftSubtotal.value)) {
    manualError.value = 'Проверьте количество списываемых баллов'
    return
  }
  if (manualDeliveryMode.value === 'cdek') {
    if (!manualSelectedCity.value || !manualSelectedPoint.value) {
      manualError.value = 'Выберите город и пункт выдачи СДЭК'
      return
    }
    if (!manualDeliveryPriceEdited.value && manualCdekQuoteKey.value !== manualCdekCurrentQuoteKey()) {
      const calculated = await calculateManualCdekPrice()
      if (!calculated) {
        manualError.value = 'Не удалось обновить стоимость доставки. Повторите расчёт или укажите цену вручную.'
        return
      }
    }
  }
  if (manualDraft.value.promoCode && !manualAppliedPromo.value) {
    await validateManualPromo()
    if (!manualAppliedPromo.value) {
      manualError.value = manualPromoError.value || 'Проверьте промокод перед созданием заказа'
      return
    }
  }
  const partnerPoints = Number(manualDraft.value.partnerBonusAmount || 0)
  if (!Number.isFinite(partnerPoints) || partnerPoints < 0 || Math.abs(Math.round(partnerPoints * 100) - partnerPoints * 100) > 1e-6 || partnerPoints > manualPartnerPointsMax.value) {
    manualError.value = 'Проверьте сумму списания партнёрских баллов'
    return
  }
  if (manualDraftTotal.value === 0 && !manualDraft.value.notes.trim()) {
    manualError.value = 'Укажите, почему сумма ручного заказа равна 0 ₽'
    return
  }
  manualSaving.value = true
  try {
    const payload = { ...manualDraft.value, expectedOffers: manualGiftOffer.value?.rules ? offerSummary(manualOffers.value) : undefined, deliveryMode: manualDeliveryMode.value, items: manualDraft.value.items.map(({ productId, dosage, quantity, price }) => ({ productId, dosage, quantity, price: parseItemPrice(price) })) }
    delete payload.partnerId
    if (manualDraft.value.partnerId) payload.partnerId = Number(manualDraft.value.partnerId)
    await axios.post(`${API_URL}/orders`, payload)
    if (payload.status === 'PENDING') window.dispatchEvent(new Event('admin-orders-changed'))
    showManualOrder.value = false
    if (currentPage.value !== 1) currentPage.value = 1
    else await fetchOrders()
  } catch (error) {
    manualError.value = error.response?.data?.error || 'Не удалось создать заказ'
    if (error.response?.status === 409 && manualError.value.includes('Подарок')) manualGiftOffer.value = null
  } finally {
    manualSaving.value = false
  }
}

async function fetchOrders() {
  if (!search.value.trim() && periodMode.value !== 'all' && (!dateFrom.value || !dateTo.value || dateFrom.value > dateTo.value)) return
  const requestId = ++ordersRequestId
  loading.value = true
  ordersLoadError.value = ''
  try {
    const params = {
      ...advancedFilters.value,
      ...(filterStatus.value ? { status: filterStatus.value } : {}),
      ...(filterFavorites.value ? { favorites: 'true' } : {}),
      ...(search.value.trim() ? { q: search.value.trim() } : {}),
      ...(search.value.trim() || periodMode.value === 'all' ? {} : { dateFrom: dateFrom.value, dateTo: dateTo.value }),
      limit: ORDERS_PER_PAGE,
      offset: (currentPage.value - 1) * ORDERS_PER_PAGE
    }
    const { data } = await axios.get(`${API_URL}/orders`, { params })
    if (requestId !== ordersRequestId) return
    orders.value = data.orders
    total.value = data.total || 0
    stats.value = data.stats || {}
    const lastPage = Math.max(1, Math.ceil(total.value / ORDERS_PER_PAGE))
    if (currentPage.value > lastPage) currentPage.value = lastPage
  } catch (e) {
    if (requestId === ordersRequestId) ordersLoadError.value = e.response?.data?.error || 'Не удалось загрузить заказы. Попробуйте ещё раз.'
  } finally {
    if (requestId === ordersRequestId) loading.value = false
  }
}

function applyPeriod() {
  periodError.value = ''
  if (currentPage.value === 1) {
    syncListQuery()
    fetchOrders()
  } else {
    currentPage.value = 1
  }
}

function showCurrentWeek() {
  const week = currentMoscowWeek()
  dateFrom.value = week.from
  dateTo.value = week.to
  periodMode.value = 'week'
  applyPeriod()
}

function showAllTime() {
  periodMode.value = 'all'
  applyPeriod()
}

function handlePeriodChange() {
  if (!dateFrom.value || !dateTo.value || dateFrom.value > dateTo.value) {
    ordersRequestId += 1
    loading.value = false
    periodError.value = 'Укажите корректный период: дата начала должна быть не позже даты окончания'
    return
  }
  periodMode.value = 'custom'
  applyPeriod()
}

function scheduleOrdersSearch() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (currentPage.value === 1) {
      syncListQuery()
      fetchOrders()
    } else {
      currentPage.value = 1
    }
  }, 250)
}

function handleStatusFilterChange() {
  if (currentPage.value === 1) {
    syncListQuery()
    fetchOrders()
  } else {
    currentPage.value = 1
  }
}

function toggleFavoritesFilter() {
  filterFavorites.value = !filterFavorites.value
  if (currentPage.value === 1) {
    syncListQuery()
    fetchOrders()
  } else {
    currentPage.value = 1
  }
}

async function toggleOrderFavorite(order) {
  if (!order?.id || favoriteSavingId.value === order.id) return

  const nextValue = !Boolean(order.isFavorite)
  favoriteSavingId.value = order.id
  try {
    const { data } = await axios.put(`${API_URL}/orders/${order.id}/favorite`, { isFavorite: nextValue })
    order.isFavorite = Boolean(data.order?.isFavorite)
    if (selectedOrder.value?.id === order.id) selectedOrder.value.isFavorite = order.isFavorite
    if (filterFavorites.value && !order.isFavorite) await fetchOrders()
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось обновить избранное')
  } finally {
    favoriteSavingId.value = null
  }
}

async function updateStatus(id, status, selectElement = null) {
  const previousStatus = orders.value.find(order => order.id === id)?.status || selectedOrder.value?.status
  try {
    let cancelReason = null
    if (status === 'CANCELLED') {
      cancelReason = promptCancelReason()
      if (!cancelReason) {
        if (selectElement) selectElement.value = previousStatus
        return
      }
    }

    await axios.put(`${API_URL}/orders/${id}/status`, { status, cancelReason })
    if ((previousStatus === 'PENDING') !== (status === 'PENDING')) {
      window.dispatchEvent(new Event('admin-orders-changed'))
    }
    const order = orders.value.find(o => o.id === id)
    if (order) {
      order.status = status
      order.cancelReason = status === 'CANCELLED' ? cancelReason : null
    }
    if (selectedOrder.value?.id === id) {
      selectedOrder.value.status = status
      selectedOrder.value.cancelReason = status === 'CANCELLED' ? cancelReason : null
    }
  } catch (e) {
    if (selectElement) selectElement.value = previousStatus
    alert(e.response?.data?.error || 'Ошибка обновления статуса')
  }
}

function promptCancelReason() {
  const message = [
    'Укажите причину отмены заказа:',
    ...cancelReasonOptions.map((item, index) => `${index + 1}. ${item.label}`)
  ].join('\n')
  const answer = window.prompt(message, '1')
  if (answer === null) return null
  const normalized = String(answer).trim().toLowerCase()
  const byIndex = cancelReasonOptions[Number.parseInt(normalized, 10) - 1]
  if (byIndex) return byIndex.value
  const byValue = cancelReasonOptions.find(item => item.value === normalized || item.label.toLowerCase() === normalized)
  return byValue?.value || 'other'
}

async function deleteOrder(order) {
  if (!order?.id) return
  if (order.status !== 'CANCELLED') {
    alert('Удалять можно только отменённые заказы')
    return
  }

  const confirmed = confirm(`Удалить заказ #${order.id}? Это действие нельзя отменить.`)
  if (!confirmed) return

  try {
    await axios.delete(`${API_URL}/orders/${order.id}`)
    const nextTotal = Math.max(0, total.value - 1)
    const nextLastPage = Math.max(1, Math.ceil(nextTotal / ORDERS_PER_PAGE))
    if (currentPage.value > nextLastPage) {
      currentPage.value = nextLastPage
    } else {
      await fetchOrders()
    }
    if (selectedOrder.value?.id === order.id) {
      selectedOrder.value = null
    }
  } catch (e) {
    alert(e.response?.data?.error || 'Ошибка удаления заказа')
  }
}

async function markAsPaid(order) {
  if (!order?.id) return

  const confirmed = confirm(`Отметить заказ #${order.id} как оплаченный?`)
  if (!confirmed) return

  try {
    await axios.put(`${API_URL}/orders/${order.id}/payment-status`, { paymentStatus: 'PAID' })

    const localOrder = orders.value.find(o => o.id === order.id)
    if (localOrder) {
      localOrder.paymentStatus = 'PAID'
    }
    if (selectedOrder.value?.id === order.id) {
      selectedOrder.value.paymentStatus = 'PAID'
    }
    await fetchOrders()
    if (selectedOrder.value?.id === order.id) {
      selectedOrder.value = orders.value.find(item => item.id === order.id) || selectedOrder.value
    }
  } catch (e) {
    alert(e.response?.data?.error || 'Не удалось обновить статус оплаты')
  }
}

function viewOrder(order) {
  selectedOrder.value = order
  showOrderPromo.value = false
  orderPromoCode.value = ''
  orderPromoError.value = ''
  editingOrder.value = false
  cdekStatus.value = null
  cdekMessages.value = []
  cdekRegisterError.value = ''

  if (order.cdekOrderUuid) void syncCdekStatus()
}

async function downloadWaybill(format) {
  if (!selectedOrder.value || downloadingWaybill.value) return
  downloadingWaybill.value = true
  try {
    const id = selectedOrder.value.id
    const { data } = await axios.get(`${API_URL}/orders/${id}/waybill`, {
      params: { format },
      responseType: 'blob'
    })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `Накладная-заказ-${id}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    let message = 'Не удалось скачать накладную'
    if (error.response?.data instanceof Blob) {
      try { message = JSON.parse(await error.response.data.text()).error || message } catch { /* fallback */ }
    }
    alert(message)
  } finally {
    downloadingWaybill.value = false
  }
}

async function downloadCdekWaybill() {
  if (!selectedOrder.value?.cdekOrderUuid || downloadingCdekWaybill.value) return
  downloadingCdekWaybill.value = true
  try {
    const id = selectedOrder.value.id
    const { data } = await axios.post(`${API_URL}/orders/${id}/cdek-waybill`, null, { responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `Накладная-СДЭК-${id}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    let message = 'Не удалось получить накладную СДЭК'
    if (error.response?.data instanceof Blob) {
      try { message = JSON.parse(await error.response.data.text()).error || message } catch { /* fallback */ }
    }
    alert(message)
  } finally {
    downloadingCdekWaybill.value = false
  }
}

async function exportAllOrders(format, period = {}) {
  if (exportLoading.value) return
  exportLoading.value = true
  try {
    const { data } = await axios.get('/api/admin/partners/orders-export/all-orders', {
      params: { ...advancedFilters.value, ...(filterStatus.value ? { status: filterStatus.value } : {}), ...(filterFavorites.value ? { favorites: 'true' } : {}), ...(search.value.trim() ? { q: search.value.trim() } : period), format },
      responseType: 'blob'
    })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `all-orders-${period.dateFrom ? `${period.dateFrom}-${period.dateTo}` : new Date().toISOString().slice(0, 10)}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    let message = 'Не удалось выгрузить все заказы'
    if (error.response?.data instanceof Blob) {
      try { message = JSON.parse(await error.response.data.text()).error || message } catch { /* fallback */ }
    }
    alert(message)
  } finally {
    exportLoading.value = false
  }
}

function closeOrder() {
  if (savingOrder.value) return
  editingOrder.value = false
  selectedOrder.value = null
  showOrderPromo.value = false
}

async function applyOrderPromo() {
  const current = selectedOrder.value
  if (!current || applyingOrderPromo.value || !orderPromoCode.value.trim()) return
  orderPromoError.value = ''
  applyingOrderPromo.value = true
  try {
    const { data } = await axios.post(`${API_URL}/orders/${current.id}/promo`, {
      promoCode: orderPromoCode.value.trim(), expectedUpdatedAt: current.updatedAt,
      expectedEditVersion: current.editVersion
    })
    await fetchOrders()
    selectedOrder.value = orders.value.find(order => order.id === current.id) || {
      ...current, ...data.order, promoCode: { code: orderPromoCode.value.trim().toUpperCase() }
    }
    showOrderPromo.value = false
    orderPromoCode.value = ''
  } catch (error) {
    orderPromoError.value = error.response?.data?.error || 'Не удалось применить промокод'
  } finally {
    applyingOrderPromo.value = false
  }
}

async function startEditingOrder() {
  if (!selectedOrder.value) return
  editError.value = ''
  const order = selectedOrder.value
  orderDraft.value = {
    customerName: order.customerName || '', customerEmail: order.customerEmail || '', customerPhone: order.customerPhone || '',
    shippingAddress: order.shippingAddress || '', notes: order.notes || '', paymentType: order.paymentType || '', deliveryTariffName: order.deliveryTariffName || '',
    deliveryTariffCode: order.deliveryTariffCode ?? '', deliveryPrice: order.deliveryPrice ?? 0,
    deliveryCity: order.deliveryCity || '', deliveryPickupPoint: order.deliveryPickupPoint || '', deliveryPickupName: order.deliveryPickupName || '',
    items: order.items.map((item, index) => ({ key: `existing-${index}`, id: item.id, productId: item.productId, dosage: item.dosage || '', quantity: item.quantity, price: item.price }))
  }
  editProducts.value = order.items.map(item => ({ id: item.productId, title: item.product?.title || `Товар #${item.productId}` }))
  editingOrder.value = true
  try {
    const { data } = await axios.get(`${API_URL}/products`, { params: { limit: 1000 } })
    editProducts.value = [...new Map([...editProducts.value, ...(data.products || [])].map(product => [product.id, product])).values()]
  } catch {
    editError.value = 'Не удалось загрузить каталог. Уже выбранные товары доступны для редактирования.'
  }
}

function addOrderItem() {
  if (!editProducts.value.length) return
  const product = editProducts.value[0]
  const variant = productDosages(editProducts.value, product.id)[0]
  orderDraft.value.items.push({ key: `new-${Date.now()}-${Math.random()}`, id: null, productId: product.id, dosage: variant?.dosage || '', quantity: 1, price: variant?.price ?? product.price ?? 0 })
}

function setDraftProductPrice(item) {
  const product = editProducts.value.find(product => product.id === item.productId)
  if (!product) return
  const variant = productDosages(editProducts.value, item.productId)[0]
  item.dosage = variant?.dosage || ''
  item.price = Number(variant?.price ?? product.price) || 0
}

function setDraftDosagePrice(item) {
  const variant = productDosages(editProducts.value, item.productId).find(entry => entry.dosage === item.dosage)
  const product = editProducts.value.find(entry => entry.id === item.productId)
  if (product) item.price = Number(variant?.price ?? product.price) || 0
}

function orderItemsChanged() {
  const normalize = item => [item.id ?? null, Number(item.productId), String(item.dosage || '').trim(), Number(item.quantity), parseItemPrice(item.price)]
  return JSON.stringify(orderDraft.value.items.map(normalize)) !== JSON.stringify((selectedOrder.value?.items || []).map(normalize))
}

async function saveOrder() {
  if (!orderDraft.value || savingOrder.value) return
  editError.value = ''
  const draft = orderDraft.value
  if (selectedOrder.value?.origin === 'ADMIN_MANUAL' && Number(selectedOrder.value.total) === 0 && !draft.notes.trim()) {
    editError.value = 'Укажите, почему сумма ручного заказа равна 0 ₽'
    return
  }
  if (draft.items.some(item => !Number.isFinite(parseItemPrice(item.price)))) {
    editError.value = 'Проверьте цену товара: укажите сумму в рублях, не более двух знаков после запятой'
    return
  }
  const payload = {
    customerName: draft.customerName, customerEmail: draft.customerEmail, customerPhone: draft.customerPhone,
    shippingAddress: draft.shippingAddress, notes: draft.notes, deliveryTariffName: draft.deliveryTariffName,
    deliveryCity: draft.deliveryCity, deliveryPickupPoint: draft.deliveryPickupPoint, deliveryPickupName: draft.deliveryPickupName,
    deliveryTariffCode: draft.deliveryTariffCode === '' ? null : draft.deliveryTariffCode
  }
  if (selectedOrder.value?.origin === 'ADMIN_MANUAL') payload.paymentType = draft.paymentType
  if (canEditOrderAmount.value) {
    payload.deliveryPrice = draft.deliveryPrice
  }
  if (orderItemsChanged()) {
    payload.expectedUpdatedAt = selectedOrder.value.updatedAt
    payload.expectedEditVersion = selectedOrder.value.editVersion
    payload.items = draft.items.map(({ id, productId, dosage, quantity, price }) => ({ id, productId, dosage, quantity, price: parseItemPrice(price) }))
  }
  savingOrder.value = true
  try {
    const { data } = await axios.put(`${API_URL}/orders/${selectedOrder.value.id}`, payload)
    const updated = { ...selectedOrder.value, ...data.order }
    selectedOrder.value = updated
    const index = orders.value.findIndex(order => order.id === updated.id)
    if (index !== -1) orders.value[index] = updated
    editingOrder.value = false
  } catch (error) {
    editError.value = error.response?.data?.error || 'Не удалось сохранить заказ'
  } finally {
    savingOrder.value = false
  }
}

function getDeliveryType(order) {
  const tariffName = String(order?.deliveryTariffName || '').toLowerCase()

  if (tariffName.includes('самовывоз')) {
    return 'self_pickup'
  }

  if (tariffName.includes('курьер по москве') || tariffName.includes('внутренняя доставка')) {
    return 'courier'
  }

  if (order?.deliveryPickupPoint || order?.cdekOrderUuid || order?.deliveryTariffCode || tariffName.includes('сдэк') || tariffName.includes('cdek')) {
    return 'cdek'
  }

  return 'delivery'
}

function isCdekDelivery(order) {
  return getDeliveryType(order) === 'cdek'
}

function getOrderDetailTotal(order) {
  if (!isCdekDelivery(order) || !order?.items?.length) return Number(order?.total || 0)
  const itemsCents = order.items.reduce((sum, item) => sum + Math.round(Number(item.price || 0) * 100) * Number(item.quantity || 0), 0)
  return Math.max(0, itemsCents - Math.round(Number(order?.discountAmount || 0) * 100)) / 100
}

function getFixedPaymentAmount(order) {
  return Math.round((Number(order?.total || 0) - Number(order?.unbilledAdjustment || 0)) * 100) / 100
}

function getPartnerBonusAmount(order) {
  return Math.max(0, Number(order?.partnerBonusInfo?.amount ?? order?.partnerBonusAmount ?? 0))
}

function getPromoDiscountAmount(order) {
  if (!order?.promoCodeId && !order?.promoCode?.code) return 0
  return Math.round(Math.max(0, Number(order.discountAmount || 0) - Number(order.userPointsUsed || 0) - getPartnerBonusAmount(order)) * 100) / 100
}

function getOtherDiscountAmount(order) {
  return Math.round(Math.max(0, Number(order?.discountAmount || 0) - Number(order?.userPointsUsed || 0) - getPartnerBonusAmount(order) - getPromoDiscountAmount(order)) * 100) / 100
}

function getPartnerAvailableBalance(order) {
  return Math.max(0, Number(order?.partnerBonusInfo?.balance?.availableBalance ?? 0))
}

function getDeliverySectionTitle(order) {
  const type = getDeliveryType(order)
  if (type === 'courier') return 'Курьерская доставка'
  if (type === 'self_pickup') return 'Самовывоз'
  if (type === 'cdek') return 'Доставка СДЭК'
  return 'Доставка'
}

async function createCdekOrder() {
  if (!selectedOrder.value) return
  if (!isCdekDelivery(selectedOrder.value)) {
    alert('Создание заказа в СДЭК доступно только для доставки СДЭК')
    return
  }
  
  cdekRegisterError.value = ''
  creatingCdek.value = true
  try {
    const { data } = await axios.post(`${API_URL}/orders/${selectedOrder.value.id}/cdek-register`)
    selectedOrder.value.cdekOrderUuid = data.uuid
    const listedOrder = orders.value.find(order => order.id === selectedOrder.value?.id)
    if (listedOrder) listedOrder.cdekOrderUuid = data.uuid
    alert(data.created ? 'Заказ успешно создан в СДЭК!' : 'Существующий заказ СДЭК найден и привязан!')
  } catch (e) {
    console.error('CDEK order error:', e)
    cdekRegisterError.value = e.response?.data?.error || e.response?.data?.message || e.message || 'Неизвестная ошибка СДЭК'
  } finally {
    creatingCdek.value = false
  }
}

async function syncCdekStatus() {
  if (!selectedOrder.value?.cdekOrderUuid) return
  
  syncingCdek.value = true
  try {
    const { data } = await deliveryApi.post(`/orders/${selectedOrder.value.cdekOrderUuid}/sync-status`)

    cdekStatus.value = (data.cdekStatuses || []).map(status => ({
      name: status.name,
      date: status.dateTime ? new Date(status.dateTime).toLocaleString('ru-RU') : ''
    }))
    cdekMessages.value = data.cdekMessages || []
  } catch (e) {
    console.error('Sync error:', e)
    cdekMessages.value = [e.response?.data?.message || e.response?.data?.error || 'Не удалось получить статус СДЭК.']
  } finally {
    syncingCdek.value = false
  }
}

function formatPrice(val) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 }).format(val)
}

function promoDiscountLabel(promoCode) {
  if (!promoCode || promoCode.discountValue == null) return ''
  const value = Number(promoCode.discountValue)
  if (!Number.isFinite(value)) return ''
  if (promoCode.discountType === 'percentage') return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value)}%`
  return formatPrice(value)
}

function formatDate(date) {
  if (!date) return '—'
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) return '—'

  return parsed.toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function getStatusBadge(status) {
  const badges = {
    PENDING: 'badge-warning',
    PROCESSING: 'badge-info',
    SHIPPED: 'badge-info',
    DELIVERED: 'badge-success',
    RETURNED: 'badge-danger',
    CANCELLED: 'badge-danger'
  }
  return badges[status] || 'badge-info'
}

function getStatusLabel(status) {
  const labels = {
    PENDING: 'Ожидает',
    PROCESSING: 'В обработке',
    SHIPPED: 'Отправлен',
    DELIVERED: 'Доставлен',
    RETURNED: 'Возврат',
    CANCELLED: 'Отменён'
  }
  return labels[status] || status
}

function getPaymentBadge(status) {
  const key = String(status || '').trim().toUpperCase()
  if (key === 'CASH_ON_DELIVERY') {
    return 'payment-cash'
  }
  if (['PAID', 'APPROVED', 'SUCCESS', 'SUCCEEDED', 'COMPLETED'].some(code => key.includes(code))) {
    return 'payment-paid'
  }
  if (['FAILED', 'CANCELLED', 'CANCELED', 'ERROR', 'EXPIRED', 'REFUNDED'].some(code => key.includes(code))) {
    return 'payment-failed'
  }
  return 'payment-pending'
}

function getPaymentLabel(status) {
  const key = String(status || '').trim().toUpperCase()
  if (key === 'CASH_ON_DELIVERY') {
    return 'Наличными курьеру'
  }
  if (['PAID', 'APPROVED', 'SUCCESS', 'SUCCEEDED', 'COMPLETED'].some(code => key.includes(code))) {
    return 'Оплачен'
  }
  if (['FAILED', 'CANCELLED', 'CANCELED', 'ERROR', 'EXPIRED', 'REFUNDED'].some(code => key.includes(code))) {
    return 'Не оплачен'
  }
  return 'Ожидает оплату'
}

function getCancelReasonLabel(reason) {
  const option = cancelReasonOptions.find(item => item.value === reason)
  return option?.label || 'Причина не указана'
}

function isOrderPaid(status) {
  const key = String(status || '').trim().toUpperCase()
  return ['PAID', 'APPROVED', 'SUCCESS', 'SUCCEEDED', 'COMPLETED'].some(code => key.includes(code))
}

onMounted(async () => {
  window.addEventListener('pagehide', saveScrollPosition)
  await fetchOrders()
  await restoreScrollPosition()
})

onUnmounted(() => {
  clearTimeout(searchTimer)
  window.removeEventListener('pagehide', saveScrollPosition)
})
onBeforeRouteLeave(saveScrollPosition)

watch(currentPage, () => {
  syncListQuery()
  fetchOrders()
})
watch(search, scheduleOrdersSearch)
async function loadManualUsers(append = false) {
  const query = manualUserQuery.value.trim()
  if (!showManualOrder.value || query.length < 2 || manualDraft.value.userId || (append && manualUsersLoading.value)) return
  const requestId = ++manualUserSearchRequestId
  const offset = append ? manualUsers.value.length : 0
  manualUsersLoading.value = true
  manualUserSearchError.value = ''
  try {
    const { data } = await axios.get(`${API_URL}/users`, { params: { q: query, limit: 20, offset } })
    if (requestId !== manualUserSearchRequestId || manualUserQuery.value.trim() !== query) return
    manualUsers.value = append ? [...manualUsers.value, ...(data.users || [])] : (data.users || [])
    manualUsersTotal.value = Number(data.total) || 0
  } catch {
    if (requestId === manualUserSearchRequestId) manualUserSearchError.value = 'Не удалось загрузить клиентов. Попробуйте ещё раз.'
  } finally {
    if (requestId === manualUserSearchRequestId) manualUsersLoading.value = false
  }
}

watch(manualUserQuery, query => {
  clearTimeout(manualSearchTimer)
  manualUserSearchRequestId++
  manualUsersLoading.value = false
  manualUsers.value = []
  manualUsersTotal.value = 0
  manualUserSearchError.value = ''
  if (manualDraft.value.userId && query !== manualSelectedUserLabel.value) {
    manualDraft.value.userId = null
    manualDraft.value.partnerId = ''
    manualBoundPartnerId.value = null
    manualOwnPartnerId.value = null
    manualCustomerRequestId++
    manualSelectedUserLabel.value = ''
  }
  if (!showManualOrder.value || query.length < 2 || query.includes(' · ')) return
  manualSearchTimer = setTimeout(() => loadManualUsers(), 250)
})
watch(manualCityQuery, query => {
  clearTimeout(manualCitySearchTimer)
  if (!showManualOrder.value || manualDeliveryMode.value !== 'cdek') return
  if (manualSelectedCity.value && query.trim() === manualSelectedCity.value.city) return
  manualCityRequestId++
  manualCityLoading.value = false
  manualCitySearched.value = false
  manualCityResults.value = []
  if (manualSelectedCity.value) {
    manualSelectedCity.value = null
    manualPoints.value = []
    manualPointsLoading.value = false
    manualPointQuery.value = ''
    clearManualCdekSelection()
    manualDraft.value.deliveryCity = ''
  }
  if (query.trim().length >= 3) manualCitySearchTimer = setTimeout(searchManualCities, 300)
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

.header-actions {
  display: flex;
  align-items: center;
  gap: .6rem;
  flex-shrink: 0;
}

.header-actions .btn {
  min-height: 40px;
  padding: .5rem .85rem;
  border-radius: 10px;
  font-size: .8rem;
  line-height: 1.2;
  letter-spacing: 0;
  white-space: nowrap;
}

.favorite-filter {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  gap: .4rem;
  padding: .5rem .75rem;
  border: 1px solid rgba(148, 163, 184, .28);
  border-radius: 10px;
  background: rgba(148, 163, 184, .06);
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: .82rem;
  font-weight: 650;
  white-space: nowrap;
  transition: border-color .22s ease, background .22s ease, color .22s ease, box-shadow .22s ease;
}

.favorite-filter svg,
.favorite-order-btn svg {
  width: 1.2rem;
  height: 1.2rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.favorite-filter:hover {
  border-color: rgba(250, 204, 21, .66);
  color: #fde68a;
}

.favorite-filter.active {
  border-color: rgba(250, 204, 21, .72);
  background: linear-gradient(135deg, rgba(250, 204, 21, .2), rgba(245, 158, 11, .07));
  box-shadow: inset 0 1px rgba(255, 241, 166, .25), 0 0 18px rgba(245, 158, 11, .16);
  color: #facc15;
}

.status-filter {
  width: 168px;
  min-width: 0;
  min-height: 40px;
  padding: .5rem .7rem;
  font-size: .82rem;
  line-height: 1.2;
}

.orders-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  margin-bottom: 2rem;
}

.orders-period {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  max-width: 100%;
  gap: .5rem .75rem;
  margin-bottom: 1rem;
  padding: .55rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
}

.orders-period__presets {
  display: flex;
  gap: .2rem;
  padding: .2rem;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--bg-secondary);
}
.orders-period__preset {
  min-height: 40px;
  padding: .45rem .85rem;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.orders-period__preset:hover { color: var(--text-primary); }
.orders-period__preset.active {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-dim);
}
.orders-period__range {
  display: flex;
  align-items: center;
  gap: .5rem;
  padding-left: .75rem;
  border-left: 1px solid var(--border);
}
.orders-period__range label { display: flex; align-items: center; gap: .45rem; color: var(--text-secondary); font-size: .8rem; }
.orders-period__range label > span { white-space: nowrap; }
.orders-period__range-separator { color: var(--text-muted); }
.orders-period input { width: 155px; max-width: 100%; min-height: 40px; color-scheme: dark; }
[data-theme="light"] .orders-period input { color-scheme: light; }
.orders-period__hint { padding: 0 .35rem; color: var(--text-muted); font-size: .75rem; line-height: 1.4; }
.orders-period__error { margin: -.4rem 0 1rem; color: #ef6b73; font-size: .85rem; }

.stat-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.stat-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 700;
}

.stat-label {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.orders-table-wrapper {
  overflow-x: auto;
}

.orders-cards {
  display: none;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 1100px;
}

.orders-table {
  min-width: 1150px;
  table-layout: fixed;
}

.orders-table__favorite-col { width: 5%; }
.orders-table__customer-col { width: 23%; }
.orders-table__delivery-col { width: 22%; }
.orders-table__amount-col { width: 18%; }
.orders-table__status-col { width: 17%; }
.orders-table__actions-col { width: 15%; }

.orders-table th,
.orders-table td {
  padding: 1.1rem .9rem;
  vertical-align: top;
}

.orders-table tbody tr {
  transition: background .2s ease;
}

.orders-table tbody tr:hover {
  background: rgba(166, 185, 248, .035);
}

.order-summary-cell,
.order-delivery-cell,
.order-amount-cell,
.order-state-cell {
  min-width: 0;
}

.order-summary-cell__meta {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: .35rem .7rem;
  color: var(--text-muted);
  font-size: .72rem;
  margin-bottom: .6rem;
}

.order-number-link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--accent);
  font: 700 .86rem var(--font-mono);
  cursor: pointer;
}

.order-number-link:hover { text-decoration: underline; text-underline-offset: 3px; }

.order-summary-cell__name {
  font-size: .95rem;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.order-summary-cell__phone {
  margin-top: .2rem;
  font-size: .78rem;
  color: var(--text-secondary);
}

.order-user-link {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}

.order-user-link:hover { color: var(--text-primary); }

.order-summary-cell__promo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .35rem .55rem;
  margin-top: .8rem;
  min-width: 0;
}

.order-summary-cell__promo .promo-code-tag {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-summary-cell__promo .promo-partner-link {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-delivery-cell .delivery-badge {
  max-width: 100%;
  border-radius: 9px;
  margin: 0 0 .5rem;
  padding: .38rem .55rem;
  line-height: 1.3;
}

.order-delivery-cell .delivery-badge svg { flex: 0 0 14px; }
.order-delivery-cell .delivery-badge span {
  min-width: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.order-delivery-cell__type,
.order-delivery-cell__city {
  font-size: .82rem;
  font-weight: 600;
  line-height: 1.35;
}

.order-delivery-cell__detail {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  margin-top: .3rem;
  color: var(--text-muted);
  font-size: .75rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.order-amount-cell__total {
  font: 700 1.05rem var(--font-mono);
  white-space: nowrap;
}

.order-amount-cell__items {
  margin-top: .22rem;
  color: var(--text-muted);
  font-size: .75rem;
}

.order-amount-cell__reason {
  max-width: 260px;
  margin-top: .4rem;
  color: var(--text-secondary);
  font-size: .75rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.manual-origin-badge,
.manual-method-missing {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  font-size: .72rem;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.manual-origin-badge {
  padding: .3rem .55rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-secondary);
  background: var(--surface, transparent);
  font-weight: 650;
}

.manual-method-missing { color: var(--text-muted); }

.order-amount-cell__rewards {
  margin-top: .75rem;
  padding-top: .55rem;
  border-top: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: .72rem;
  line-height: 1.6;
}

.order-amount-cell__rewards strong { color: var(--accent); font-weight: 700; }

.order-state-cell .status-select {
  display: block;
  width: 100%;
  max-width: 180px;
  min-height: 36px;
  margin: 0 0 .55rem;
  padding: .4rem .55rem;
}

.order-state-cell .payment-badge {
  min-width: 0;
  padding: .3rem .65rem;
}

.order-state-cell__payment {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .45rem .55rem;
}

.order-state-cell .pay-now-btn {
  max-width: 180px;
  text-align: left;
  line-height: 1.3;
}

.order-actions-cell__buttons {
  display: flex;
  align-items: center;
  gap: .35rem;
  white-space: nowrap;
}

.order-actions-cell__buttons .action-btn { flex: 0 0 36px; }

.order-open-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: .4rem;
  min-height: 36px;
  padding: .4rem .55rem;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: .75rem;
  font-weight: 700;
  cursor: pointer;
  transition: border-color .2s ease, color .2s ease, background .2s ease;
}

.order-open-btn:hover {
  border-color: var(--accent);
  background: var(--accent-dim);
  color: var(--accent);
}

.favorite-column,
.favorite-cell {
  width: 46px;
  padding-right: .3rem !important;
  padding-left: .8rem !important;
  text-align: center !important;
}

.favorite-order-btn {
  display: inline-grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: rgba(148, 163, 184, .78);
  cursor: pointer;
  transition: color .2s ease, border-color .2s ease, background .2s ease, box-shadow .2s ease, transform .2s ease;
}

.favorite-order-btn:hover:not(:disabled) {
  border-color: rgba(250, 204, 21, .46);
  background: rgba(250, 204, 21, .08);
  color: #fde68a;
  transform: translateY(-1px);
}

.favorite-order-btn.active {
  border-color: rgba(250, 204, 21, .62);
  background: linear-gradient(135deg, rgba(250, 204, 21, .2), rgba(245, 158, 11, .1));
  box-shadow: 0 0 13px rgba(245, 158, 11, .2), inset 0 1px rgba(255, 244, 184, .22);
  color: #facc15;
}

.favorite-order-btn.active svg {
  fill: currentColor;
}

.favorite-order-btn:disabled {
  cursor: wait;
  opacity: .55;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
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
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.cell-customer {
  font-weight: 600;
}

.cell-phone {
  font-size: 0.8125rem;
  color: var(--text-muted);
  font-weight: normal;
}

.cell-delivery {
  max-width: 200px;
}

.delivery-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  background: var(--accent-dim);
  color: var(--accent);
  border-radius: 20px;
  font-size: 0.75rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
}

.delivery-city {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.delivery-pvz {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.no-delivery {
  font-size: 0.8125rem;
  color: var(--text-muted);
  font-style: italic;
}

.cell-items {
  color: var(--text-secondary);
}

.cell-price {
  font-weight: 600;
}

.price-main {
  font-family: var(--font-mono);
}

.cell-date {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.status-select {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius-sm);
  color: inherit;
  cursor: pointer;
  font-size: 0.8125rem;
}

.order-card {
  padding: 1rem;
}

.order-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
}

.order-card__payment {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: .4rem;
  flex: none;
}

.order-card__title {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
}

.order-card__id {
  font-weight: 700;
}

.order-card__body {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.order-card__row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.order-card__label {
  color: var(--text-muted);
  font-size: 0.82rem;
}

.order-card__value {
  text-align: right;
  font-size: 0.9rem;
}

.order-card__controls {
  margin-top: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.order-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.btn-danger {
  background: var(--danger);
  color: #fff;
}

.btn-danger:hover {
  background: #ff4d4d;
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

.action-btn.danger {
  color: var(--danger);
}

.action-btn.danger:hover {
  background: var(--danger);
  color: #fff;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.badge {
  display: inline-block;
  padding: 0.25rem 0.625rem;
  border-radius: 20px;
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.badge-success { background: #22c55e22; color: #22c55e; }
.badge-warning { background: #f59e0b22; color: #f59e0b; }
.badge-danger { background: #ef444422; color: #ef4444; }
.badge-info { background: var(--accent-dim); color: var(--accent); }

.payment-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 120px;
  padding: 0.35rem 0.6rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.payment-badge.payment-paid {
  background: #22c55e22;
  color: #22c55e;
}

.payment-badge.payment-pending {
  background: #f59e0b22;
  color: #f59e0b;
}

.payment-badge.payment-cash {
  background: #38bdf822;
  color: #38bdf8;
}

.payment-badge.payment-failed {
  background: #ef444422;
  color: #ef4444;
}

.pay-now-btn {
  display: block;
  margin-top: 0.45rem;
  padding: 0.35rem 0.6rem;
  border-radius: 8px;
  font-size: 0.72rem;
  font-weight: 700;
  color: #22c55e;
  border: 1px solid #22c55e55;
  background: #22c55e12;
  transition: var(--transition);
}

.pay-now-btn:hover {
  background: #22c55e22;
  color: #86efac;
}

.payment-control {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 0;
}

.payment-control__badges {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.promo-meta {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
}

.promo-meta--right {
  align-items: flex-end;
}

.promo-code-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.5rem;
  border-radius: 999px;
  background: var(--accent-dim);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.promo-empty {
  font-size: 0.9rem;
  color: var(--text-muted);
}

.promo-partner-link {
  font-size: 0.78rem;
  color: var(--text-secondary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.promo-partner-link:hover {
  color: var(--accent);
}

.order-promo-toggle {
  border: 0;
  background: none;
  color: var(--accent);
  padding: .2rem 0;
  font: inherit;
  font-size: .8rem;
  cursor: pointer;
}

.order-promo-toggle:disabled { color: var(--text-muted); cursor: not-allowed; }
.order-promo-hint { max-width: 19rem; text-align: right; color: var(--text-muted); font-size: .72rem; line-height: 1.35; }
.order-promo-form { padding: .85rem 0 1rem; border-top: 1px solid var(--border); }
.order-promo-form__row { display: flex; gap: .55rem; flex-wrap: wrap; }
.order-promo-form__row .input { flex: 1 1 180px; min-width: 0; }
.order-promo-form .edit-notice { margin: .55rem 0 0; }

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

.spinner-sm {
  width: 16px;
  height: 16px;
  border: 2px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  display: inline-block;
  margin-right: 0.5rem;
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
  max-width: 560px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 1.5rem;
  animation: modalIn 0.3s ease;
}

.modal--editing { max-width: 820px; }

@keyframes modalIn {
  from {
    opacity: 0;
    transform: scale(0.95) translateY(10px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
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

.order-edit-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: .65rem;
  margin-bottom: 1.25rem;
}

.order-edit-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.edit-section-title {
  padding-bottom: .55rem;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: .8rem;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.edit-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .85rem;
}

.edit-grid label,
.edit-item label {
  display: flex;
  flex-direction: column;
  gap: .4rem;
  min-width: 0;
  color: var(--text-secondary);
  font-size: .8rem;
  font-weight: 600;
}

.edit-grid .input,
.edit-item .input {
  width: 100%;
  min-width: 0;
  color: var(--text-primary);
}

.edit-wide { grid-column: 1 / -1; }
.edit-grid textarea { resize: vertical; }
.edit-grid :disabled,
.edit-item :disabled { opacity: .55; cursor: not-allowed; }

.edit-item {
  display: grid;
  grid-template-columns: minmax(130px, 2fr) minmax(80px, 1fr) 75px 100px 30px;
  gap: .55rem;
  align-items: end;
}

.edit-remove {
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-secondary);
  color: var(--danger);
  font-size: 1.3rem;
}

.edit-remove-text { display: none; }

.edit-summary {
  padding: .8rem 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  text-align: right;
  font-weight: 700;
}

.edit-notice,
.edit-error { font-size: .85rem; line-height: 1.45; }
.edit-notice { color: var(--text-secondary); }
.edit-error { color: var(--danger); }

.manual-user-search {
  display: flex;
  flex-direction: column;
  gap: .4rem;
  color: var(--text-secondary);
  font-size: .8rem;
  font-weight: 600;
}

.manual-user-results {
  max-height: 180px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-secondary);
}

.manual-user-matches { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--bg-secondary); }
.manual-user-matches .manual-user-results { border: 0; border-radius: 0; }
.manual-user-results-footer { display: flex; justify-content: space-between; align-items: center; gap: .75rem; padding: .55rem .85rem; color: var(--text-secondary); font-size: .76rem; border-top: 1px solid var(--border); }
.manual-user-results-footer button { flex: 0 0 auto; color: var(--accent); background: transparent; border: 0; cursor: pointer; font-weight: 700; }
.manual-user-results-footer button:disabled { opacity: .5; cursor: default; }

.manual-user-results button {
  display: flex;
  align-items: center;
  width: 100%;
  justify-content: space-between;
  gap: 1rem;
  padding: .65rem .85rem;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text-primary);
  appearance: none;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.manual-user-results button:last-child { border-bottom: 0; }
.manual-user-results button small { flex: 0 0 auto; color: var(--accent); }
.manual-user-results button:hover,
.manual-user-results button.active { background: var(--accent-dim); }

.manual-clear-user {
  margin-left: .4rem;
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.manual-clear-user:hover { color: var(--text-primary); }

.manual-order-modal {
  max-width: 900px;
  max-height: 92vh;
  padding: 0;
  background: var(--bg-card);
  color-scheme: dark;
}

[data-theme="light"] .manual-order-modal { color-scheme: light; }

.manual-order-header {
  position: sticky;
  top: 0;
  z-index: 3;
  align-items: flex-start;
  margin: 0;
  padding: 1.3rem 1.65rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-card);
}

.manual-order-kicker {
  display: block;
  margin-bottom: .25rem;
  color: var(--accent);
  font-size: .68rem;
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
}

.manual-order-header .modal-title { font-size: 1.5rem; }
.manual-order-header p { margin-top: .25rem; color: var(--text-secondary); font-size: .85rem; }
.manual-order-form { gap: 0; }

.manual-order-section {
  padding: 1.5rem 1.65rem;
  border-bottom: 1px solid var(--border);
}

.manual-section-heading {
  display: flex;
  align-items: flex-start;
  gap: .8rem;
  margin-bottom: 1.15rem;
}

.manual-section-heading > span {
  display: grid;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 1px solid rgba(163, 180, 255, .38);
  border-radius: 9px;
  background: var(--accent-dim);
  color: var(--accent);
  font-size: .75rem;
  font-weight: 800;
}

.manual-section-heading h4 { font-size: 1rem; line-height: 1.2; }
.manual-section-heading p { margin-top: .25rem; color: var(--text-muted); font-size: .78rem; }
.manual-customer-fields { margin-top: .9rem; }
.manual-customer-fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.manual-order-section .input { min-height: 42px; }
.manual-promo-row { display: flex; gap: .6rem; margin-top: .35rem; }
.manual-promo-row .input { min-width: 0; flex: 1; }
.manual-promo-row .btn { flex: 0 0 auto; }
.manual-promo-success { margin: 0; color: var(--accent); font-size: .82rem; }
.manual-order-section .edit-item { margin-bottom: .7rem; }
.manual-add-item { margin-top: .25rem; }

.manual-selected-user,
.manual-selected-point {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  margin-top: .7rem;
  padding: .7rem .85rem;
  border: 1px solid rgba(163, 180, 255, .32);
  border-radius: 11px;
  background: var(--accent-dim);
  font-size: .82rem;
}

.manual-selected-user button,
.manual-selected-point button,
.manual-recalculate { flex: 0 0 auto; color: var(--accent); font-size: .78rem; font-weight: 700; cursor: pointer; }
.manual-selected-user button:hover,
.manual-selected-point button:hover,
.manual-recalculate:hover { text-decoration: underline; text-underline-offset: 3px; }
.manual-selected-point > div { display: flex; flex-direction: column; gap: .2rem; }
.manual-selected-point span { color: var(--text-secondary); }

.manual-delivery-choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .7rem; }
.manual-delivery-choice {
  display: grid;
  grid-template-columns: 18px 1fr;
  column-gap: .7rem;
  align-items: center;
  padding: .85rem 1rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-secondary);
  cursor: pointer;
  transition: border-color .2s ease, background .2s ease;
}
.manual-delivery-choice:hover { border-color: rgba(163, 180, 255, .45); }
.manual-delivery-choice.selected { border-color: var(--accent); background: var(--accent-dim); }
.manual-delivery-choice input { grid-row: 1 / 3; accent-color: var(--accent); }
.manual-delivery-choice strong { font-size: .88rem; }
.manual-delivery-choice small { margin-top: .2rem; color: var(--text-secondary); font-size: .72rem; }

.manual-cdek-panel {
  display: flex;
  flex-direction: column;
  gap: .65rem;
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
}
.manual-field { display: flex; flex-direction: column; gap: .4rem; color: var(--text-secondary); font-size: .8rem; font-weight: 600; }
.manual-city-results,
.manual-point-list {
  max-height: 230px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-card);
}
.manual-city-results button,
.manual-point-list button {
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: .15rem;
  padding: .6rem .8rem;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text-primary);
  appearance: none;
  text-align: left;
  cursor: pointer;
}
.manual-city-results button:last-child,
.manual-point-list button:last-child { border-bottom: 0; }
.manual-city-results button:hover,
.manual-point-list button:hover { background: var(--accent-dim); }
.manual-city-results button span,
.manual-point-list button span,
.manual-point-list button small { color: var(--text-secondary); font-size: .75rem; line-height: 1.35; }
.manual-search-state { color: var(--text-muted); font-size: .76rem; }
.manual-cdek-selected-city { color: var(--text-secondary); font-size: .8rem; }
.manual-cdek-selected-city strong { color: var(--text-primary); }
.manual-delivery-note { color: var(--text-muted); font-size: .77rem; line-height: 1.4; }
.manual-pickup-note { margin-top: 1rem; }
.manual-address-fields { margin-top: 1rem; }
.manual-order-section .edit-notice { margin-top: 1rem; }

.manual-order-footer {
  position: sticky;
  bottom: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.65rem;
  border-top: 1px solid var(--border);
  background: var(--bg-card);
  box-shadow: 0 -10px 25px rgba(0, 0, 0, .12);
}
.manual-order-footer > div:first-child { display: flex; flex-direction: column; gap: .1rem; }
.manual-order-footer small,
.manual-order-footer span { color: var(--text-muted); font-size: .7rem; }
.manual-order-footer strong { color: var(--text-primary); font: 750 1.2rem var(--font-display); }
.manual-order-footer__actions { display: flex; gap: .6rem; }
.manual-order-footer__actions .btn { min-height: 42px; padding: .55rem 1rem; }

.cell-accruals { min-width: 145px; font-size: .78rem; line-height: 1.55; color: var(--text-secondary); }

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

.order-details {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-section {
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.detail-section:last-child {
  border-bottom: none;
}

.section-title {
  font-size: 0.8125rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-secondary);
  margin-bottom: 1rem;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0;
}

.detail-label {
  color: var(--text-muted);
  font-size: 0.9375rem;
}

.detail-value {
  font-weight: 500;
  text-align: right;
}

.detail-value.full-width {
  width: 100%;
}

.cancel-reason-value {
  display: inline-flex;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  color: #ef4444;
  background: #ef444422;
  font-size: 0.82rem;
  font-weight: 700;
}

.partner-bonus-card {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 0.9rem;
  align-items: center;
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid rgba(163, 180, 255, 0.26);
  border-radius: 18px;
  background:
    radial-gradient(circle at 15% 20%, rgba(163, 180, 255, 0.18), transparent 32%),
    rgba(163, 180, 255, 0.08);
}

.partner-bonus-card__icon {
  width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: rgba(163, 180, 255, 0.18);
  color: var(--accent);
  font-weight: 800;
}

.partner-bonus-card__content,
.partner-bonus-card__balance {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.partner-bonus-card__content span,
.partner-bonus-card__balance span,
.partner-bonus-card__content small {
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.partner-bonus-card__content strong {
  color: #22c55e;
  font-size: 1.05rem;
}

.partner-bonus-card__balance {
  align-items: flex-end;
}

.partner-bonus-card__balance strong {
  color: var(--text-primary);
}

/* CDEK Info */
.cdek-info {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 12px;
  margin-bottom: 1rem;
}

.cdek-tariff {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--accent);
}

.cdek-tariff strong {
  display: block;
  color: var(--text-primary);
}

.cdek-tariff span {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.cdek-location,
.cdek-pvz {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
  color: var(--text-secondary);
}

.cdek-uuid {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.uuid-label {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.cdek-uuid code {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  background: var(--bg-primary);
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
}

.cdek-actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.cdek-register-error {
  margin: 0;
  color: var(--danger);
  font-size: .85rem;
  line-height: 1.45;
}

.cdek-actions .btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.cdek-status-block {
  margin-top: 1rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 12px;
}

.cdek-status-block h5 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
}

.cdek-warning {
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid rgba(245, 158, 11, 0.38);
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.13), rgba(120, 70, 6, 0.08));
  color: var(--text-primary);
}

.cdek-warning__heading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.55rem;
  color: #fbbf24;
  font-size: 0.84rem;
  font-weight: 700;
}

.cdek-warning p {
  margin: 0.45rem 0 0;
  color: var(--text-secondary);
  font-size: 0.84rem;
  line-height: 1.5;
}

.cdek-warning small {
  display: block;
  margin-top: 0.75rem;
  color: #fcd34d;
  font-size: 0.76rem;
  line-height: 1.4;
}

.status-timeline {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.status-step {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.step-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--border);
  margin-top: 0.25rem;
  flex-shrink: 0;
}

.status-step.active .step-dot {
  background: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-dim);
}

.step-info {
  display: flex;
  flex-direction: column;
}

.step-info strong {
  font-size: 0.9375rem;
}

.step-info span {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

/* Order Items */
.order-items {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.order-items-cards {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.order-item-card {
  display: grid;
  grid-template-columns: 48px 1fr auto;
  gap: 0.75rem;
  align-items: center;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.order-item-card__media {
  width: 48px;
  height: 48px;
}

.order-item-card__img {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  object-fit: cover;
}

.order-item-card__placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--bg-hover);
  color: var(--text-muted);
}

.order-item-card__content {
  display: flex;
  flex-direction: column;
}

.admin-added-label {
  align-self: flex-start;
  margin: .2rem 0;
  padding: .18rem .5rem;
  border: 1px solid rgba(129, 166, 255, .45);
  border-radius: 999px;
  background: rgba(129, 166, 255, .13);
  color: var(--accent);
  font-size: .68rem;
  font-weight: 700;
}

.order-item-card__sum {
  font-family: var(--font-mono);
  font-weight: 700;
  white-space: nowrap;
}

.order-item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border-radius: 8px;
}

.item-info {
  display: flex;
  flex-direction: column;
}

.item-name {
  font-weight: 500;
}

.item-qty {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.item-total {
  font-weight: 700;
  font-family: var(--font-mono);
}

/* Order Totals */
.order-totals {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 12px;
}

.total-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.9375rem;
}

.total-row.final {
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
  font-size: 1.125rem;
}

.total-row--bonus {
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.discount {
  color: #22c55e;
}

.total-value {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--accent);
}

/* Notes */
.order-notes {
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 12px;
}

.order-notes h5 {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.order-notes p {
  font-size: 0.9375rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

/* Footer */
.modal-footer {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}

.modal-status-select {
  margin-bottom: 1rem;
}

.form-label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.status-select-full {
  width: 100%;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: inherit;
  cursor: pointer;
  font-size: 0.9375rem;
}

.btn-full {
  width: 100%;
}

@media (max-width: 1100px) {
  .orders-table-wrapper { display: none; }
  .orders-cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }
}

@media (max-width: 768px) {
  .orders-period { display: flex; flex-direction: column; align-items: stretch; width: 100%; padding: .65rem; }
  .orders-period__presets { width: 100%; }
  .orders-period__preset { flex: 1; }
  .orders-period__range { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; padding: .4rem 0 0; border-left: 0; border-top: 1px solid var(--border); }
  .orders-period__range label { min-width: 0; }
  .orders-period__range input { min-width: 0; width: 100%; padding-inline: .4rem; font-size: .85rem; }
  .orders-period__range-separator { display: none; }
  .page-header {
    flex-direction: column;
    gap: 1rem;
  }

  .status-filter {
    width: 100%;
  }

  .header-actions {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .55rem;
  }

  .header-actions .btn,
  .header-actions .favorite-filter {
    width: 100%;
    min-width: 0;
  }

  .header-actions .status-filter {
    grid-column: 1 / -1;
  }

  .favorite-filter {
    justify-content: center;
  }

  .orders-stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .orders-table-wrapper {
    display: none;
  }

  .orders-cards {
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

  .manual-order-modal {
    padding: 0;
    max-height: calc(100dvh - 1rem);
    margin: .5rem;
    overscroll-behavior: contain;
  }
  .manual-order-header { padding: 1rem; }
  .manual-order-section { padding: 1.2rem 1rem; }
  .manual-order-section .input { font-size: 1rem; }
  .manual-promo-row { flex-wrap: wrap; }
  .manual-promo-row .btn { width: 100%; }
  .manual-customer-fields { grid-template-columns: 1fr; }
  .manual-delivery-choices { grid-template-columns: 1fr; }
  .manual-order-footer {
    align-items: stretch;
    flex-direction: column;
    padding: .85rem 1rem calc(.85rem + env(safe-area-inset-bottom));
  }
  .manual-order-footer__actions { display: grid; grid-template-columns: 1fr 1fr; }
  .manual-order-footer__actions .btn { width: 100%; }

  .edit-grid { grid-template-columns: 1fr; }
  .edit-wide { grid-column: auto; }
  .edit-item {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .7rem;
    padding: .85rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--bg-secondary);
  }
  .edit-item label:nth-child(-n + 2) { grid-column: 1 / -1; }
  .edit-item .input { min-height: 44px; font-size: 1rem; }
  .order-edit-form > .btn { width: 100%; min-height: 44px; }
  .edit-item .edit-remove {
    grid-column: 1 / -1;
    justify-self: end;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .4rem;
    min-width: 136px;
    min-height: 44px;
    padding: 0 .75rem;
    font-size: .85rem;
    font-weight: 600;
  }
  .edit-remove-text { display: inline; }
  .edit-summary {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: .35rem 1rem;
    text-align: left;
  }
  .edit-summary strong { margin-left: auto; white-space: nowrap; }

  .order-item-card {
    grid-template-columns: 44px 1fr;
  }

  .order-item-card__sum {
    grid-column: 2;
    justify-self: end;
    margin-top: 0.35rem;
  }

  .partner-bonus-card {
    grid-template-columns: auto 1fr;
  }

  .partner-bonus-card__balance {
    grid-column: 2;
    align-items: flex-start;
  }
}
</style>

<style>
.orders-filters-trigger { display:inline-flex; align-items:center; gap:9px; white-space:nowrap; }
.orders-filters-count { min-width:21px; padding:2px 6px; border-radius:6px; color:var(--accent); background:var(--accent-dim); font-size:12px; }
.orders-active-filters { display:flex; flex-wrap:wrap; gap:8px; margin:16px 0; }
.orders-active-filters button { display:flex; align-items:center; gap:10px; max-width:100%; border:1px solid var(--border); border-radius:9px; background:var(--accent-dim); color:var(--accent); font:inherit; font-size:12px; padding:8px 11px; cursor:pointer; }
.orders-active-filters button span { font-size:18px; line-height:1; }.orders-active-filters .orders-clear-filters { color:var(--text-secondary); background:transparent; }
</style>
