<template>
  <div class="cart checkout-redesign" :class="{ 'checkout-redesign--pickup': isPickupPage }">


    <Transition name="modal">
      <div v-if="orderComplete" class="order-success-overlay">
        <div class="order-success-card">
          <div class="success-checkmark">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <h3>Заказ оформлен!</h3>
          <p>Мы свяжемся с вами в ближайшее время для подтверждения заказа</p>
          <div class="success-order-id">Заказ #{{ lastOrderId }}</div>
          <button class="btn btn-primary" @click="continueShopping">Продолжить покупки</button>
        </div>
      </div>
    </Transition>

    <Transition name="modal">
      <div v-if="orderError" class="order-success-overlay">
        <div class="order-error-card">
          <div class="error-icon">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="15" y1="9" x2="9" y2="15"/>
              <line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
          </div>
          <h3>Что-то пошло не так</h3>
          <p>{{ orderError }}</p>
          <div v-if="lastOrderId" class="error-order-id">Заказ #{{ lastOrderId }}</div>
          <div class="error-actions">
            <button class="btn btn-secondary" @click="orderError = null">Закрыть</button>
            <button class="btn btn-primary" @click="retryOrder">Попробовать снова</button>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="modal">
      <div v-if="paymentRedirecting" class="payment-redirect-overlay" role="status" aria-live="polite">
        <div class="payment-redirect-card">
          <div class="payment-redirect-spinner" aria-hidden="true"></div>
          <h3>Переходим к оплате</h3>
          <p>Создаем защищенную платежную страницу. Это может занять несколько секунд.</p>
          <div class="payment-redirect-steps">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Login Required Modal -->
    <Transition name="modal">
      <div v-if="showLoginModal" class="login-modal-overlay" @click.self="showLoginModal = false">
        <div class="login-modal-card">
          <button class="login-modal-close" @click="showLoginModal = false">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
          
          <div class="login-modal-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
          </div>
          
          <h3 class="login-modal-title">Вход в аккаунт</h3>
          <p class="login-modal-subtitle">Получите код на почту, чтобы оформить заказ. Корзина сохранится.</p>
          
          <div class="login-form">
            <router-link :to="{ path: '/auth', query: { redirect: '/cart' } }" class="login-btn login-btn-primary" @click="showLoginModal = false">Получить код для входа</router-link>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="support-slide">
      <div
        v-if="showCheckoutSupportNotice && !orderComplete"
        class="checkout-support-notice"
        role="status"
        aria-live="polite"
      >
        <button
          type="button"
          class="checkout-support-notice__close"
          aria-label="Скрыть подсказку"
          @click="showCheckoutSupportNotice = false"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
        <div class="checkout-support-notice__icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M21 15a4 4 0 01-4 4H8l-5 3V7a4 4 0 014-4h10a4 4 0 014 4z"/>
            <path d="M8 9h8M8 13h5"/>
          </svg>
        </div>
        <div class="checkout-support-notice__content">
          <strong>Возникла проблема с оформлением</strong>
          <p>Напишите нам или позвоните, поможем оформить заказ вручную.</p>
          <div class="checkout-support-notice__actions">
            <button type="button" @click="copyCheckoutSupportText">
              {{ supportCartCopyStatus === 'copied' ? 'Скопировано' : 'Скопировать корзину' }}
            </button>
            <a href="tel:+79661790013">8 966 179-00-13</a>
            <a href="https://t.me/Seraphim_angelwings" target="_blank" rel="noopener noreferrer">Telegram</a>
          </div>
        </div>
      </div>
    </Transition>


    <section v-if="isPickupPage" class="checkout-pickup-page" :class="'checkout-pickup-page--' + pickupSheetState">
      <header class="checkout-pickup-heading"><button type="button" class="checkout-back-link" @click="backToCheckout">← Назад к оформлению</button><h1>Выбор пункта выдачи СДЭК</h1><p>Найдите удобный пункт на карте или в списке. Доставка оплачивается напрямую СДЭК.</p></header>
      <div class="checkout-pickup-workspace">
        <div id="pickup-points-map-panel" class="checkout-pickup-map">
          <PickupPointsMap
                      :points="filteredPickupPoints"
                      :active-code="pickupPreviewPoint?.code || ''"
                      :favorite-codes="favoritePickups.map(point => point.code)"
                      :user-location="pickupUserLocation"
                      :focus-location="pickupMapFocusCounter"
                      :focus-user-location="pickupUserFocusCounter"
                      :geo-busy="pickupGeoBusy"
                      :geo-error="pickupGeoError"
                      @preview="previewPickupPoint"
                      @locate="focusMyLocation"
                      @nearest="findNearestPickup"
                    />
        </div>
        <aside class="checkout-pickup-sidebar" tabindex="0" aria-label="Поиск и список пунктов выдачи">
          <button type="button" class="checkout-sheet-handle" @click="cyclePickupSheet">{{ pickupSheetState === 'full' ? 'Свернуть список' : 'Показать пункты' }} <span aria-hidden="true">↕</span></button>
          <div class="checkout-pickup-tools">
            <OrderPickupHistory :authenticated="authStore.isAuthenticated" :points="orderedPickups" :loading="orderedPickupsLoading" :error="orderedPickupsError" :active-code="pickupPreviewPoint?.code || ''" :loading-code="recentPickupLoadingCode" :busy="Boolean(recentPickupLoadingCode) || loadingPickup || loadingDelivery" @select="selectRecentPickup" @retry="loadRecentDeliveryHistory"/>
            <details v-if="favoritePickups.length" class="favorite-pickup-panel"><summary>Избранные пункты · {{ favoritePickups.length }}</summary>
                <div class="favorite-pickup-panel__heading">
                  <div><span class="favorite-pickup-panel__eyebrow">ВАШИ ПУНКТЫ</span><strong>★ Избранные ПВЗ</strong></div>
                  <small>{{ authStore.isAuthenticated ? 'Доступны в вашем аккаунте' : 'Сохранены в этом браузере' }}</small>
                </div>
                <div class="favorite-pickup-panel__list">
                  <div v-for="point in favoritePickups" :key="point.code" class="favorite-pickup-panel__item">
                    <div class="favorite-pickup-panel__details">
                      <strong>{{ point.city }} · {{ point.name }}</strong>
                      <small>{{ point.address || `ПВЗ ${point.code}` }}</small>
                    </div>
                    <button type="button" class="favorite-pickup-panel__select" :disabled="favoritesLoading || Boolean(recentPickupLoadingCode) || loadingPickup" @click="selectRecentPickup(point)">
                      {{ recentPickupLoadingCode === point.code ? 'Проверяем…' : 'Выбрать' }}
                    </button>
                    <button type="button" class="pickup-favorite-toggle is-favorite" :disabled="favoritesLoading || Boolean(favoriteChangingCode)" :aria-label="`Убрать ${point.name} из избранного`" :title="`Убрать ${point.name} из избранного`" @click="toggleFavoritePickup(point)">★</button>
                  </div>
                </div>
              </details>
              <p v-if="favoriteError" class="field-error" role="status">{{ favoriteError }}</p>
              <details v-if="recentUnfavoritePickups.length || recentCities.length" class="recent-pickup-panel"><summary>Последние пункты и города</summary>
                <div class="recent-pickup-panel__heading">
                  <span class="recent-pickup-panel__eyebrow">БЫСТРЫЙ ВЫБОР</span>
                  <strong>Ваши последние пункты и города</strong>
                </div>
                <div v-if="recentUnfavoritePickups.length" class="recent-pickup-list">
                  <div v-for="point in recentUnfavoritePickups" :key="point.code" class="recent-pickup-card">
                    <span class="recent-pickup-card__pin" aria-hidden="true">↗</span>
                    <span class="recent-pickup-card__details">
                      <strong>{{ point.city ? `${point.city} · ` : '' }}{{ point.name }}</strong>
                      <small>{{ point.address || `ПВЗ ${point.code}` }}</small>
                    </span>
                    <button type="button" class="recent-pickup-card__choose" :disabled="Boolean(recentPickupLoadingCode) || loadingPickup" @click="selectRecentPickup(point)">
                      {{ recentPickupLoadingCode === point.code ? 'Проверяем…' : 'Выбрать' }}
                    </button>
                    <button type="button" class="pickup-favorite-toggle" :disabled="favoritesLoading || Boolean(favoriteChangingCode)" :aria-label="`Добавить ${point.name} в избранное`" :title="`Добавить ${point.name} в избранное`" @click="toggleFavoritePickup(point)">☆</button>
                  </div>
                </div>
                <div v-if="recentCities.length" class="recent-cities">
                  <span>Найти другой ПВЗ в городе:</span>
                  <div class="recent-cities__chips">
                    <button v-for="city in recentCities" :key="city.code" type="button" :disabled="loadingPickup || Boolean(recentPickupLoadingCode)" @click="selectRecentCity(city)">{{ city.name }}</button>
                  </div>
                </div>
              </details>

              <div class="pickup-search"><label class="sr-only" for="checkout-pickup-search">Город, адрес или название пункта выдачи</label>
                <div class="pickup-city-input">
                  <input
                    id="checkout-pickup-search"
                    v-model="pickupCombinedSearch"
                    type="text"
                    class="input"
                    role="combobox"
                    aria-autocomplete="list"
                    :aria-expanded="citySuggestionsOpen && citySuggestions.length > 0"
                    aria-controls="pickup-city-options"
                    :aria-activedescendant="citySuggestionsOpen && citySuggestionIndex >= 0 ? `pickup-city-option-${citySuggestionIndex}` : undefined"
                    autocomplete="off"
                    placeholder="Город, улица и дом, например: Казань, Большая Красная 64"
                    @focus="openCitySuggestions"
                    @blur="closeCitySuggestionsSoon"
                    @keydown.down.prevent="moveCitySuggestion(1)"
                    @keydown.up.prevent="moveCitySuggestion(-1)"
                    @keydown.esc="citySuggestionsOpen = false"
                    @keydown.enter.prevent="chooseCitySuggestionOrSearch"
                  >
                  <div v-if="citySuggestionsOpen && (citySuggestions.length || citySuggestionsLoading)" id="pickup-city-options" class="pickup-city-suggestions" role="listbox" aria-label="Подходящие города">
                    <span v-if="citySuggestionsLoading && !citySuggestions.length" class="pickup-city-suggestions__loading">Ищем города…</span>
                    <button v-for="(city, index) in citySuggestions" :id="`pickup-city-option-${index}`" :key="`${city.code}-${city.country_code}`" type="button" role="option" :aria-selected="citySuggestionIndex === index" :class="{ 'is-active': citySuggestionIndex === index }" @mousedown.prevent @click="selectCitySuggestion(city)">
                      <strong>{{ city.city }}</strong><small>{{ [city.region, city.country || city.country_name].filter(Boolean).join(' · ') }}</small>
                    </button>
                  </div>
                </div>
                <button type="button" class="btn btn-secondary" @click="searchCityAndPickup" :disabled="loadingPickup || Boolean(recentPickupLoadingCode)">
                  {{ loadingPickup ? 'Ищем…' : 'Найти' }}
                </button>
              </div>
              <p class="pickup-search-hint">
                Введите город и выберите подсказку. Улицу и дом можно указать через запятую.
              </p>
              <p v-if="pickupSearchError" class="field-error" role="alert">{{ pickupSearchError }}</p>

              <div v-if="foundCityName" class="found-info">
                ПВЗ в г. {{ foundCityName }}<span v-if="pickupSearchDisplayLabel">, поиск: {{ pickupSearchDisplayLabel }}</span>
              </div>
          </div>
          <div v-if="pickupPoints.length" class="checkout-pickup-results">
            <div class="pickup-explorer__toolbar">
                  <label class="pickup-explorer__field">
                    <span>Улица или адрес</span>
                    <input v-model="pickupFilter" type="search" class="input" placeholder="Поиск по улице или ПВЗ">
                  </label>
                  <label class="pickup-explorer__field pickup-explorer__hours">
                    <span>Часы работы</span>
                    <select v-model="pickupHoursFilter" class="input">
                      <option value="all">Любые</option>
                      <option value="everyday">Ежедневно</option>
                      <option value="late">До 20:00 и позже</option>
                    </select>
                  </label>
                  <button type="button" class="pickup-explorer__geo" :disabled="pickupGeoBusy" @click="findNearestPickup">
                    {{ pickupGeoBusy ? 'Определяем…' : 'Ближайший ко мне' }}
                  </button>
                  <button v-if="favoritePickups.length" type="button" class="pickup-explorer__favorite-filter" :class="{ 'is-active': showOnlyFavoritePickups }" :aria-pressed="showOnlyFavoritePickups" :disabled="!favoritePickups.length" @click="showOnlyFavoritePickups = !showOnlyFavoritePickups">★ Только избранные</button>
                </div>
            <p v-if="pickupResultsTruncated" class="pickup-explorer__notice">СДЭК показал не все пункты города. Уточните адрес поиском или попробуйте позже.</p>
            <div class="pickup-explorer__list-column">

                    <div class="pickup-explorer__count">{{ filteredPickupPoints.length }} ПВЗ · нажмите на пункт или метку</div>
                    <p v-if="favoriteError" class="field-error" role="alert">{{ favoriteError }}</p>
                    <div class="pickup-list">
                      <div v-for="point in filteredPickupPoints" :key="point.code" :data-pickup-code="point.code" class="pickup-explorer__list-entry">
                        <button
                          type="button"
                          class="pickup-point pickup-explorer__item"
                          :class="{ selected: pickupPreviewPoint?.code === point.code }"
                          @click="previewPickupPoint(point)"
                        >
                          <span class="point-content">
                            <strong>{{ point.name }}</strong>
                            <span class="point-address">{{ point.address }}</span>
                            <span v-if="point.work_time" class="point-time">{{ point.work_time }}</span>
                            <span v-if="pickupDistanceLabel(point)" class="pickup-explorer__distance">{{ pickupDistanceLabel(point) }} по прямой</span>
                          </span>
                        </button>
                        <button type="button" class="pickup-favorite-toggle pickup-explorer__list-favorite" :class="{ 'is-favorite': isFavoritePickup(point.code) }" :disabled="favoritesLoading || Boolean(favoriteChangingCode)" :aria-label="isFavoritePickup(point.code) ? `Убрать ${point.name} из избранного` : `Добавить ${point.name} в избранное`" :aria-pressed="isFavoritePickup(point.code)" @click="toggleFavoritePickup(point)">{{ isFavoritePickup(point.code) ? '★' : '☆' }}</button>

                      </div>
                      <div v-if="!filteredPickupPoints.length" class="no-points-found">По этим фильтрам ПВЗ не найдено.</div>
                    </div>
                  </div>
          </div>
          <div v-else class="checkout-pickup-sidebar-empty" role="status">
            <span v-if="loadingPickup" class="spinner"></span>
            <h2>{{ loadingPickup ? 'Загружаем пункты выдачи' : (pickupSearchError ? 'Пункты не найдены' : 'Выберите город') }}</h2>
            <p>{{ pickupSearchError || 'Введите город в поиске выше, затем выберите удобный пункт в списке или на карте.' }}</p>
          </div>
        </aside>
      </div>
      <footer class="checkout-pickup-confirm" :class="{ 'has-selection': pickupPreviewPoint }">
        <span class="checkout-pickup-confirm__icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span>
        <div class="checkout-pickup-confirm__details"><strong>{{ pickupPreviewPoint?.name || 'Выберите пункт выдачи' }}</strong><span>{{ pickupPreviewPoint?.address || 'Нажмите на метку на карте или пункт в списке' }}</span><small v-if="pickupSearchError" role="alert">{{ pickupSearchError }}</small></div><button type="button" class="btn btn-primary" :disabled="!pickupPreviewPoint || loadingDelivery || loadingPickup || Boolean(recentPickupLoadingCode) || !foundCityCode" @click="confirmPickupAndReturn">{{ loadingDelivery ? 'Рассчитываем доставку…' : 'Выбрать этот ПВЗ' }}</button></footer>
    </section>
    <div v-show="!isPickupPage" class="container checkout-container">
      <p v-if="isCheckoutPreview" class="checkout-preview-notice" role="status">Предпросмотр на localhost · 3 примера товаров. Цены для демонстрации интерфейса. Оформление заказа отключено; ваша обычная корзина сохранена.</p>
      <div v-if="pendingUnpaidOrder && !isOrderAdditionMode" class="pending-payment-card" data-aos="fade-up">
        <div class="pending-payment-card__icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 6v6l4 2"/>
          </svg>
        </div>
        <div class="pending-payment-card__content">
          <span class="pending-payment-card__eyebrow">Неоплаченный заказ</span>
          <h3>Заказ #{{ pendingUnpaidOrder.orderId }} ждёт оплату</h3>
          <p>
            Мы сохранили этот заказ, чтобы не создавать дубль. Можно продолжить оплату
            или сбросить его и оформить новый.
          </p>
          <div v-if="pendingPaymentError" class="pending-payment-card__error">{{ pendingPaymentError }}</div>
        </div>
        <div class="pending-payment-card__actions">
          <button class="btn btn-primary" @click="continuePendingOrderPayment" :disabled="continuingPendingOrder">
            <span v-if="continuingPendingOrder" class="spinner"></span>
            {{ continuingPendingOrder ? 'Открываем оплату...' : `Оплатить ${pendingUnpaidOrderAmountLabel}` }}
          </button>
          <button class="btn btn-secondary" @click="forgetPendingUnpaidOrder">
            Оформить новый
          </button>
        </div>
      </div>

      <div v-if="cartStore.items.length === 0 && !isOrderAdditionMode && !isOrderAdditionRequested" class="empty" data-aos="fade-up">
        <div class="empty-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/>
            <line x1="3" y1="6" x2="21" y2="6"/>
            <path d="M16 10a4 4 0 0 1-8 0"/>
          </svg>
        </div>
        <h3>Корзина пуста</h3>
        <p>Добавьте товары из каталога для оформления заказа</p>
        <router-link to="/catalog" class="btn btn-primary">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M5 12h14M12 5l7 7-7 7"/>
          </svg>
          В каталог
        </router-link>
      </div>
      
      <CheckoutWizard v-else-if="!isOrderAdditionMode && !isOrderAdditionRequested"
        :step="checkoutStep" :completed="wizardCompleted" :allowed="wizardAllowed" :progress="wizardProgress"
        :count="cartStore.count" :total="visibleTotal" :busy="wizardValidating || ordering || paymentRedirecting"
        :switching="wizardSwitching" :errors="validationErrors" :preview="isCheckoutPreview"
        :can-continue="checkoutStep !== 1 || wizardCartValid" @navigate="navigateCheckoutStep"
        @continue="continueCheckoutStep" @submit="submitWizardOrder" @transition-end="wizardTransitionEnded">
        <template #step-1>
          <div class="cart__items" >
          <div v-if="priceUpdateNotice" class="price-update-notice" role="status">{{ priceUpdateNotice }}</div>
          <div v-if="isOrderAdditionMode" class="addition-mode-card">
            <div class="addition-mode-card__head">
              <span class="addition-mode-card__badge">Дозаказ</span>
              <div>
                <h3>Текущий заказ #{{ additionOrder?.id }}</h3>
                <p>Эти товары уже оформлены и не входят в сумму доплаты.</p>
              </div>
            </div>

            <div v-if="loadingAdditionOrder" class="addition-loading">
              <span class="spinner"></span>
              Загружаем текущий заказ...
            </div>

            <div v-else class="existing-order-items">
              <article
                v-for="item in additionExistingItems"
                :key="`existing-${item.id}`"
                class="existing-order-item"
              >
                <router-link :to="`/product/${item.productId}`" class="item-image item-product-link" :aria-label="`Открыть товар ${item.product?.title || `#${item.productId}`}`">
                  <img
                    :src="item.product?.image || '/angel-wings-logo-light.svg'"
                    :alt="item.product?.title || `Товар #${item.productId}`"
                    width="96"
                    height="96"
                    loading="lazy"
                    decoding="async"
                    @error="handleImageError"
                  >
                </router-link>
                <div class="existing-order-item__body">
                  <router-link :to="`/product/${item.productId}`" class="item-product-name-link"><h4>{{ item.product?.title || `Товар #${item.productId}` }}</h4></router-link>
                  <span v-if="item.dosage" class="item-category">Дозировка: {{ item.dosage }}</span>
                  <span class="existing-order-item__note">Уже в заказе, не оплачивается повторно</span>
                </div>
                <div class="existing-order-item__meta">
                  <span>{{ item.quantity }} шт</span>
                  <strong>{{ ((item.price || 0) * (item.quantity || 0)).toLocaleString('ru-RU') }} ₽</strong>
                </div>
              </article>
            </div>

            <div class="addition-mode-actions">
              <router-link to="/catalog" class="btn btn-secondary">Добавить товары из каталога</router-link>
              <button class="btn-cancel-addition" @click="cancelOrderAddition">Отменить дозаказ</button>
            </div>
          </div>



          <div v-if="cartStore.items.length === 0" class="addition-empty">
            <p>Новые товары ещё не добавлены. Перейдите в каталог и добавьте нужные позиции.</p>
            <router-link to="/catalog" class="btn btn-primary">Перейти в каталог</router-link>
          </div>

          <template v-else>
          

          <div class="wizard-cart-table-head" aria-hidden="true"><span>Товар</span><span>Цена</span><span>Количество</span><span>Сумма</span><span></span></div>
<TransitionGroup name="checkout-item" tag="div" class="checkout-items-list" :css="false" @enter="enterCartRow" @leave="leaveCartRow">
          <div class="cart-item" v-for="item in cartStore.items" :key="item.cartKey || `${item.id}::${item.selectedDosage || ''}`">
            <div class="col-product">
              <router-link :to="`/product/${item.id}`" class="item-image item-product-link" :aria-label="`Открыть товар ${item.title}`">
                <img
                  v-if="item.image"
                  :src="item.image"
                  :alt="item.title"
                  width="120"
                  height="120"
                  loading="lazy"
                  decoding="async"
                  @error="handleImageError"
                >
                <div v-else class="item-placeholder">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                </div>
              </router-link>
              <div class="item-info"><span class="checkout-unit-price">{{ item.price.toLocaleString('ru-RU') }} ₽ / шт.</span>
                <router-link :to="`/product/${item.id}`" class="item-product-name-link"><h4>{{ item.title }}</h4></router-link>
                <span v-if="item.selectedDosage" class="item-category">Дозировка: {{ item.selectedDosage }}</span><span v-if="item.stock != null && item.quantity > item.stock" class="field-error">Доступно {{ item.stock }} шт. Уменьшите количество.</span>
                <button
                  v-if="requiresDosageSelection(item)"
                  type="button"
                  class="item-dosage-warning"
                  @click="chooseDosageForItem(item)"
                >
                  Удалить позицию и выбрать дозировку
                </button>
                <button v-else-if="item.priceStatus === 'unavailable'" type="button" class="item-dosage-warning" @click="cartStore.removeItem(item.id, item.selectedDosage)">Удалить недоступный товар</button>
                <span class="item-category">{{ getCategoryName(item.categories?.[0]?.slug) }}</span>
              </div>
            </div>
            <div class="col-price">{{ item.price.toLocaleString() }} ₽</div>
            <div class="col-quantity">
              <div class="quantity-selector">
                <button type="button" :aria-label="`Уменьшить количество ${item.title}`" @click="decreaseQty(item)" :disabled="item.quantity <= 1">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                </button>
                <span>{{ item.quantity }}</span>
                <button type="button" :aria-label="`Увеличить количество ${item.title}`" @click="increaseQty(item)" :disabled="item.stock != null && item.quantity >= item.stock">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div class="col-total">{{ (item.price * item.quantity).toLocaleString() }} ₽</div>
            <button class="col-remove item-remove" :aria-label="`Удалить ${item.title}`" @click="cartStore.removeItem(item.id, item.selectedDosage)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
            </button>
          </div>
          
          </TransitionGroup>
          <CheckoutGift v-for="gift in offers.gifts" :key="gift.ruleId" :gift="gift"/>
          <p v-for="name in offers.unavailable" :key="name" role="status">{{ name }} · Подарок временно недоступен</p>
          <div class="checkout-cart-subtotal"><span>Всего: {{ cartStore.count }} шт.<template v-if="offers.gifts.length"> + подарки ({{ offers.gifts.length }})</template></span><strong>{{ cartStore.total.toLocaleString('ru-RU') }} ₽</strong></div>
          <div class="cart-actions">
            <button class="btn-clear" @click="clearCartItems">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
              {{ isOrderAdditionMode ? 'Очистить новые товары' : 'Очистить корзину' }}
            </button>
          </div>
          </template>
        </div>
          <CheckoutRecommendations v-if="cartStore.items.length" title="Рекомендуем к заказу" :products="visibleRecommendations" />
        </template>
        <template #step-2>
          <div class="cart__summary-grid" :class="{ 'cart__summary-grid--addition': isOrderAdditionMode }">


          <!-- Delivery Type Selection -->
          <div v-if="!isOrderAdditionMode" ref="pickupSectionRef" class="pickup-section" :class="{ 'pickup-section--error': showValidationErrors && isDeliveryMissing }" tabindex="-1">
            <h4>Способ получения <span class="required-mark">*</span></h4>

            <div class="delivery-type-options">
              <label
                v-if="ENABLE_PVZ"
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'pvz' }"
              >
                <input
                  type="radio"
                  value="pvz"
                  v-model="deliveryType"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>Пункт выдачи</strong>
                  <span>Забрать в ПВЗ СДЭК</span>
                </div>
                <div class="option-meta">
                  <span class="option-price">по тарифу</span>
                  <span class="option-check"></span>
                </div>
              </label>

              <label
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'courier', 'delivery-type-option--blocked': isCourierMinOrderBlocked }"
                @click="handleCourierOptionClick"
              >
                <input
                  type="radio"
                  value="courier"
                  v-model="deliveryType"
                  :disabled="isCourierMinOrderBlocked"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="1" y="3" width="15" height="13"/>
                    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                    <circle cx="5.5" cy="18.5" r="2.5"/>
                    <circle cx="18.5" cy="18.5" r="2.5"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>Курьер</strong>
                  <span>Только по Москве, в пределах МКАД</span>
                  <span class="option-note" :class="{ 'option-note--warning': isCourierMinOrderBlocked }">
                    {{ courierMinOrderText }}
                  </span>
                </div>
                <div class="option-meta">
                  <span class="option-price">{{ INTERNAL_COURIER_PRICE.toLocaleString('ru-RU') }} ₽</span>
                  <span class="option-check"></span>
                </div>
              </label>

              <label
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'self_pickup' && SELF_PICKUP_AVAILABLE, 'delivery-type-option--disabled': !SELF_PICKUP_AVAILABLE }"
              >
                <input
                  type="radio"
                  value="self_pickup"
                  v-model="deliveryType"
                  :disabled="!SELF_PICKUP_AVAILABLE"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 21h18"/>
                    <path d="M5 21V7l8-4 8 4v14"/>
                    <path d="M9 21v-8h6v8"/>
                    <path d="M9 9h.01M15 9h.01"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>
                    Самовывоз
                    <span v-if="!SELF_PICKUP_AVAILABLE" class="option-unavailable-badge">Временно недоступен</span>
                  </strong>
                  <span>Москва, ул. Маршала Рыбалко, 2, корп. 3</span>
                </div>
                <div class="option-meta">
                  <span v-if="SELF_PICKUP_AVAILABLE" class="option-price option-price--free">Бесплатно</span>
                  <span v-else class="option-unavailable-dot" aria-hidden="true"></span>
                  <span class="option-check"></span>
                </div>
              </label>
            </div>

            <section v-if="SELF_PICKUP_AVAILABLE && deliveryType === 'self_pickup'" class="wizard-self-pickup">
  <div><span class="wizard-self-pickup__label">Пункт самовывоза</span><h3>Коворкинг-М1</h3><address>{{ SELF_PICKUP_ADDRESS }}</address><a :href="SELF_PICKUP_YANDEX_URL" target="_blank" rel="noopener noreferrer">Открыть в Яндекс Картах ↗</a></div>
  <iframe :src="SELF_PICKUP_MAP_URL" title="Коворкинг-М1 на Яндекс Картах" loading="lazy" allowfullscreen></iframe>
</section>

            <div v-if="loadingDelivery" class="loading-pickup">
              <span class="spinner"></span>
              Расчёт стоимости...
            </div>

            <button v-if="ENABLE_PVZ && deliveryType === 'pvz' && !selectedPickupPoint" type="button" class="checkout-pvz-action" @click="openPickupPage"><span class="checkout-pvz-action__icon" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18-6 3V6l6-3 6 3 6-3v10M9 3v15m6-12v5"/><path d="M22 16c0 3-4 6-4 6s-4-3-4-6a4 4 0 0 1 8 0Z"/><circle cx="18" cy="16" r="1"/></svg></span><span class="checkout-pvz-action__copy"><strong>Выбрать ПВЗ СДЭК</strong><small>Открыть карту и список пунктов выдачи</small></span><span class="checkout-pvz-action__arrow" aria-hidden="true">↗</span></button>


            <!-- Selected PVZ -->
            <div v-if="ENABLE_PVZ && !loadingDelivery && selectedPickupPoint && deliveryType === 'pvz'" class="selected-pickup">
              <div class="pickup-point selected">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                <div class="point-content">
                  <strong>{{ selectedPickupPoint.name }}</strong>
                  <span class="point-address">{{ selectedPickupPoint.address }}</span>
                  <span v-if="selectedPickupPoint.work_time" class="point-time">{{ selectedPickupPoint.work_time }}</span>
                </div>
              </div>
              <div class="selected-pickup__actions">
                <button type="button" class="pickup-favorite-toggle" :class="{ 'is-favorite': isFavoritePickup(selectedPickupPoint.code) }" :disabled="favoritesLoading || Boolean(favoriteChangingCode)" :aria-label="isFavoritePickup(selectedPickupPoint.code) ? 'Убрать выбранный ПВЗ из избранного' : 'Добавить выбранный ПВЗ в избранное'" :aria-pressed="isFavoritePickup(selectedPickupPoint.code)" @click="toggleFavoritePickup(selectedPickupPoint)">{{ isFavoritePickup(selectedPickupPoint.code) ? '★ В избранном' : '☆ В избранное' }}</button>
                <button class="btn-change-pickup" @click="deliveryType === 'pvz' ? openPickupPage() : changeDelivery()">Изменить</button>
              </div>
              <p v-if="favoriteError" class="field-error" role="status">{{ favoriteError }}</p>
            </div>

            <p class="checkout-courier-condition" :class="{ 'checkout-courier-condition--blocked': isCourierMinOrderBlocked }">Курьер — только по Москве, в пределах МКАД. {{ courierMinOrderText }}</p>
            <!-- Courier Address -->
            <div v-if="!loadingDelivery && deliveryType === 'courier' && !courierAddress" class="courier-section">
              <div class="found-info">
                Курьерская доставка работает только в пределах Москвы.
              </div>

              <div class="courier-home-type" role="group" aria-label="Тип жилья">
                <button
                  type="button"
                  class="courier-home-type__option"
                  :class="{ active: courierHousingType === 'apartment' }"
                  :aria-pressed="courierHousingType === 'apartment'"
                  @click="setCourierHousingType('apartment')"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="4" y="2" width="16" height="20" rx="2"/>
                    <path d="M8 6h2M14 6h2M8 10h2M14 10h2M8 14h2M14 14h2M10 22v-4h4v4"/>
                  </svg>
                  <span><strong>Квартира</strong><small>Многоквартирный дом</small></span>
                </button>
                <button
                  type="button"
                  class="courier-home-type__option"
                  :class="{ active: courierHousingType === 'private_house' }"
                  :aria-pressed="courierHousingType === 'private_house'"
                  @click="setCourierHousingType('private_house')"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 11l9-8 9 8"/>
                    <path d="M5 10v11h14V10M9 21v-7h6v7"/>
                  </svg>
                  <span><strong>Частный дом</strong><small>Без квартиры и подъезда</small></span>
                </button>
              </div>

              <div class="form-group courier-address-field">
                <label>Адрес доставки <span class="required-mark">*</span></label>
                <textarea
                  ref="courierAddressInputRef"
                  v-model="addressInput"
                  class="input"
                  :class="{ 'input--error': (showValidationErrors && (isCourierAddressMissing || serverFieldError === 'shippingAddress')) || Boolean(courierAddressError) }"
                  rows="3"
                  placeholder="Например: Москва, Тверская улица, дом 7, корпус 1"
                ></textarea>
                <p v-if="courierAddressError" class="field-error">{{ courierAddressError }}</p>
                <p v-else-if="courierAddressHint" class="field-hint">{{ courierAddressHint }}</p>
                <p v-else class="field-hint">Укажите улицу, дом и при необходимости корпус или строение.</p>
              </div>

              <div v-if="courierHousingType === 'apartment'" class="courier-details">
                <div class="form-group courier-detail courier-detail--apartment">
                  <label>Квартира <span class="required-mark">*</span></label>
                  <input
                    ref="courierApartmentInputRef"
                    v-model.trim="courierApartment"
                    type="text"
                    inputmode="text"
                    autocomplete="address-line2"
                    maxlength="12"
                    class="input"
                    :class="{ 'input--error': Boolean(courierDetailsError) }"
                    placeholder="15"
                  >
                </div>
                <div class="form-group courier-detail">
                  <label>Подъезд</label>
                  <input v-model.trim="courierEntrance" type="text" inputmode="numeric" maxlength="8" class="input" placeholder="2">
                </div>
                <div class="form-group courier-detail">
                  <label>Этаж</label>
                  <input v-model.trim="courierFloor" type="text" inputmode="numeric" maxlength="8" class="input" placeholder="5">
                </div>
                <div class="form-group courier-detail">
                  <label>Домофон</label>
                  <input v-model.trim="courierIntercom" type="text" maxlength="20" class="input" placeholder="15К">
                </div>
                <p v-if="courierDetailsError" class="field-error courier-details__error">{{ courierDetailsError }}</p>
              </div>

              <button
                type="button"
                class="btn btn-primary"
                style="width: 100%; margin-top: 1rem;"
                @click="selectCourierDelivery"
                :disabled="!addressInput || validatingCourierAddress"
              >
                {{ validatingCourierAddress ? 'Проверяем адрес...' : 'Подтвердить адрес' }}
              </button>
            </div>

            <!-- Selected Courier -->
            <div v-if="!loadingDelivery && courierAddress && deliveryType === 'courier'" class="selected-pickup">
              <div class="pickup-point selected">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                <div class="point-content">
                  <strong>Доставка курьером</strong>
                  <span class="point-address">{{ INTERNAL_COURIER_CITY }}</span>
                  <span class="point-time">{{ courierAddress }}</span>
                </div>
              </div>
              <button class="btn-change-pickup" @click="changeDelivery">Изменить</button>
            </div>

            <!-- Selected Self Pickup -->

          </div>
          </div>
          <div v-if="isDeliverySelected" class="delivery-details-card">
            <div class="delivery-detail-header">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="1" y="3" width="15" height="13"/>
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                <circle cx="5.5" cy="18.5" r="2.5"/>
                <circle cx="18.5" cy="18.5" r="2.5"/>
              </svg>
              <span>Информация о доставке</span>
            </div>
            <div class="delivery-detail-row">
              <span>Срок доставки:</span>
              <span>
                {{ deliveryInfo.period_min && deliveryInfo.period_max
                  ? `${deliveryInfo.period_min}-${deliveryInfo.period_max} рабочих дней`
                  : 'Уточняется менеджером'
                }}
              </span>
            </div>
            <div v-if="deliveryInfo.delivery_date_min" class="delivery-detail-row">
              <span>Дата прибытия:</span>
              <span>{{ formatDate(deliveryInfo.delivery_date_min) }} — {{ formatDate(deliveryInfo.delivery_date_max) }}</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryInfo.base_delivery_sum > 0" class="delivery-detail-row">
              <span>Тариф СДЭК:</span>
              <span>{{ deliveryInfo.base_delivery_sum.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryInfo.insurance_sum > 0" class="delivery-detail-row">
              <span>Страхование (0,75%):</span>
              <span>{{ deliveryInfo.insurance_sum.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryPrice > 0" class="cdek-recipient-payment-note">
              <div class="cdek-recipient-payment-note__icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M20 7H4a2 2 0 00-2 2v8a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/>
                  <path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/>
                  <path d="M12 12v3"/>
                  <path d="M10.5 13.5h3"/>
                </svg>
              </div>
              <div>
                <strong>Доставка оплачивается отдельно</strong>
                <p>
                  Сейчас на сайте вы оплачиваете только товары.
                  Стоимость доставки {{ deliveryPrice.toLocaleString('ru-RU') }} ₽ нужно будет оплатить напрямую СДЭКу при получении заказа.
                </p>
              </div>
            </div>
            <div class="delivery-detail-row">
              <span>Вес посылки:</span>
              <span>{{ (checkoutShippingWeight / 1000).toFixed(2) }} кг</span>
            </div>
            <div class="delivery-detail-row">
              <span>Тариф:</span>
              <span>{{ deliveryTariffLabel }}</span>
            </div>
          </div>
          <div v-if="deliveryType === 'courier'" class="payment-method-card">
              <div class="payment-method-header">
                <span class="payment-method-eyebrow">Оплата</span>
                <h4>Способ оплаты <span class="required-mark">*</span></h4>
              </div>

              <div class="payment-method-options">
                <label
                  class="payment-method-option"
                  :class="{ selected: paymentMethod === 'online' }"
                >
                  <input type="radio" value="online" v-model="paymentMethod">
                  <span class="payment-method-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="5" width="20" height="14" rx="2"/>
                      <path d="M2 10h20"/>
                    </svg>
                  </span>
                  <span class="payment-method-content">
                    <strong>Онлайн-оплата</strong>
                    <small>Картой или СБП через платёжную страницу</small>
                  </span>
                  <span class="payment-method-check"></span>
                </label>

                <label
                  class="payment-method-option"
                  :class="{ selected: paymentMethod === 'cash_on_delivery' }"
                >
                  <input type="radio" value="cash_on_delivery" v-model="paymentMethod">
                  <span class="payment-method-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M7 7h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2V9a2 2 0 012-2z"/>
                      <circle cx="12" cy="12" r="2"/>
                      <path d="M5 10a3 3 0 003-3M16 17a3 3 0 003-3"/>
                    </svg>
                  </span>
                  <span class="payment-method-content">
                    <strong>Наличными курьеру</strong>
                    <small>Оплата при получении заказа в Москве</small>
                  </span>
                  <span class="payment-method-check"></span>
                </label>
              </div>
            </div>
        </template>
        <template #step-3><div class="checkout-form"><div class="checkout-form__content"><div class="checkout-form__heading">
                <h4>{{ authStore.isAuthenticated ? 'Данные из профиля' : 'Контактные данные' }}</h4>
                <p class="required-note">Поля, отмеченные <span class="required-mark">*</span> обязательны для заполнения</p>
              </div>
              <div class="checkout-form__contacts">
                <div class="form-group">
                  <label for="checkout-name">Имя <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isNameMissing || serverFieldError === 'customerName') }">
                    <img src="/checkout-assets/icon-user.svg" alt="" aria-hidden="true">
                    <input id="checkout-name" ref="nameInputRef" v-model="customer.name" @input="markCustomerTouched('name')" type="text" placeholder="Иван Иванов" autocomplete="name" required>
                  </div><p v-if="showValidationErrors && isNameMissing" class="field-error">Укажите имя</p>
                </div>
                <div class="form-group">
                  <label for="checkout-phone">Телефон <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isPhoneMissing || isPhoneInvalid || serverFieldError === 'customerPhone') }">
                    <img src="/checkout-assets/icon-phone.svg" alt="" aria-hidden="true">
                    <input id="checkout-phone" ref="phoneInputRef" v-model="customer.phone" @input="markCustomerTouched('phone')" type="tel" placeholder="+7 966 179-00-13" autocomplete="tel" required>
                  </div>
                  <p v-if="showValidationErrors && isPhoneMissing" class="field-error">Укажите телефон</p><p v-if="showValidationErrors && isPhoneInvalid" class="field-error">Укажите телефон в формате +7 999 999-99-99</p>
                </div>
                <div class="form-group">
                  <label for="checkout-email">Email для чека <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isEmailMissing || isEmailInvalid || serverFieldError === 'customerEmail') }">
                    <img src="/checkout-assets/icon-email.svg" alt="" aria-hidden="true">
                    <input id="checkout-email" ref="emailInputRef" v-model="customer.email" @input="markCustomerTouched('email')" type="email" placeholder="example@mail.ru" autocomplete="email" required>
                  </div>
                  <p v-if="showValidationErrors && isEmailMissing" class="field-error">Укажите email</p><p v-if="showValidationErrors && isEmailInvalid" class="field-error">Укажите корректный email для чека</p>
                </div>
              </div>
              <div class="form-group checkout-form__comment">
                <label for="checkout-comment">Комментарий к заказу</label>
                <div class="checkout-glass-field checkout-glass-field--textarea">
                  <img src="/checkout-assets/icon-comment.svg" alt="" aria-hidden="true">
                  <textarea id="checkout-comment" v-model="customer.comment" @input="markCustomerTouched('comment')" rows="2" placeholder="Дополнительные пожелания..."></textarea>
                </div>
              </div>

              <label class="consent-item checkout-remember"><input type="checkbox" v-model="consents.rememberContacts"><img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true"><span>Запомнить контакты в браузере для повторной покупки</span></label></div></div></template>
        <template #step-4><div class="checkout-form"><div class="checkout-form__content"><div class="checkout-form__offers">
                <div class="promo-code-card checkout-offer-card">
                  <div class="checkout-offer-card__head">
                    <label class="promo-code-label" for="promo-code-input"><img src="/checkout-assets/icon-promo.svg" alt="" aria-hidden="true">Промокод</label>
                  </div>
                  <div class="promo-code-controls">
                    <input id="promo-code-input" v-model="promoInput" type="text" class="input promo-code-input" placeholder="Введите промокод" autocomplete="off" @input="normalizePromoCodeInput" @keydown.enter.prevent="applyPromoCode">
                    <button type="button" class="checkout-apply-button" :disabled="validatingPromo" @click="applyPromoCode">{{ validatingPromo ? 'Проверяем…' : 'Применить' }}</button>
                  </div>
                  <button v-if="promoCodeNormalized" type="button" class="promo-code-clear" @click="clearPromoCode">Отменить промокод</button>
                  <p v-if="promoFeedbackMessage" :class="['promo-code-status', `promo-code-status--${promoFeedbackType}`]">{{ promoFeedbackType === 'success' ? `Промокод применён после баллов. Скидка: ${promoDiscountPreview.toLocaleString('ru-RU')} ₽` : promoFeedbackMessage }}</p>
                </div>
                <div class="promo-code-card user-points-card checkout-offer-card">
                  <div class="checkout-offer-card__head">
                    <label class="promo-code-label" for="user-points-input"><img src="/checkout-assets/icon-bonus.svg" alt="" aria-hidden="true">Списание бонусов</label>
                    <span class="checkout-offer-card__balance">Доступно: <strong>{{ userPointsBalance.toLocaleString('ru-RU') }}</strong> баллов</span>
                  </div>
                  <div class="promo-code-controls">
                    <div class="checkout-points-input"><input id="user-points-input" v-model="userPointsAmount" type="number" min="0" step="1" inputmode="numeric" placeholder="0" :disabled="!authStore.isAuthenticated || !userPointsBalance" @input="normalizeUserPointsInput" @keydown.enter.prevent="applyUserPoints"><span>баллов</span></div>
                    <button type="button" class="checkout-apply-button" :disabled="validatingUserPoints || !authStore.isAuthenticated || !userPointsBalance" @click="applyUserPoints">{{ validatingUserPoints ? 'Проверяем…' : 'Применить' }}</button>
                  </div>
                  <button v-if="userPointsToUse > 0" type="button" class="promo-code-clear" @click="clearUserPoints">Отменить списание</button>
                  <p v-if="userPointsError" class="promo-code-status promo-code-status--error" role="alert">{{ userPointsError }}</p>
                  <p v-else-if="userPointsToUse > 0" class="promo-code-status promo-code-status--success">Скидка баллами: {{ userPointsToUse.toLocaleString('ru-RU') }} ₽</p>
                </div>
              </div>
<div v-if="authStore.isAuthenticated && hasPartnerBalanceAccess" class="promo-code-card partner-balance-card">
              <label class="promo-code-label" for="partner-bonus-input">Списать из партнёрской прибыли</label>
              <div class="promo-code-controls">
                <input
                  id="partner-bonus-input"
                  v-model="partnerBonusAmount"
                  type="number"
                  min="0"
                  step="1"
                  class="input promo-code-input"
                  placeholder="0"
                  @input="normalizePartnerBonusInput"
                >
                <button
                  v-if="partnerBonusToUse > 0"
                  type="button"
                  class="promo-code-clear"
                  @click="partnerBonusAmount = ''"
                >
                  Сбросить
                </button>
              </div>
              <p class="promo-code-hint">
                Доступно: <strong>{{ partnerBalanceAvailable.toLocaleString('ru-RU') }} ₽</strong>.
                Можно списать до 100% суммы заказа.
              </p>
              <p v-if="partnerBalanceError" class="promo-code-status promo-code-status--error">{{ partnerBalanceError }}</p>
            </div>
<div ref="consentsSectionRef" class="consents" :class="{ 'consents--error': showValidationErrors && hasConsentErrors }" tabindex="-1">
              <label class="consent-item" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptOffer }">
                <input type="checkbox" v-model="consents.acceptOffer">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Я согласен с условиями
                  <a href="/public-offer-2026.pdf" target="_blank" rel="noopener">Оферты</a>
                </span>
              </label>
              <label class="consent-item">
                <input type="checkbox" v-model="consents.acceptMarketing">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>Я согласен на получение информационных и рекламных сообщений <span class="optional-mark">(необязательно)</span></span>
              </label>
              <label class="consent-item" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptPrivacy }">
                <input type="checkbox" v-model="consents.acceptPrivacy">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Я согласен на обработку моих персональных данных для целей и на условиях, изложенных в
                  <a href="/policy.pdf" target="_blank" rel="noopener">Политике конфиденциальности</a>
                </span>
              </label>
              <label class="consent-item consent-item--full" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptResearchTerms }">
                <input type="checkbox" v-model="consents.acceptResearchTerms">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Мне уже есть полных 18 лет. Я квалифицированный специалист. Я согласен с тем, что материал,
                  представленный на этом сайте, для профессионального использования. Я согласен с тем, что Образцы,
                  приобретенные на этом сайте, для исследовательских целей, и не будут использоваться для человека
                  или животного и/или для приема внутрь. Образцы не будут использоваться в качестве лекарств,
                  биологически активных добавок, косметических средства или бытовой химии.
                </span>
              </label>
            </div></div></div></template>
        <template #summary>
          <CheckoutGift v-for="gift in offers.gifts" :key="gift.ruleId" :gift="gift"/>
          <p v-for="name in offers.unavailable" :key="name" role="status">{{ name }} · Подарок временно недоступен</p>
          <div class="cart__summary-financial">

          <div class="summary-items">
            <div v-if="isOrderAdditionMode" class="summary-row summary-row-muted">
              <span>Уже в заказе</span>
              <span>{{ additionOldTotal.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div class="summary-row">
              <span>{{ isOrderAdditionMode ? 'Новые товары' : 'Товары' }}</span>
              <span>{{ cartStore.total.toLocaleString() }} ₽</span>
            </div>
            <div v-if="!isOrderAdditionMode" class="summary-row">
              <span>{{ deliverySummaryLabel }}</span>
              <div class="delivery-info">
                <span v-if="deliveryPrice > 0" class="delivery-price">{{ deliveryPrice.toLocaleString() }} ₽</span>
                <span v-else-if="isDeliverySelected" class="delivery-calc">Бесплатно</span>
                <span v-else class="delivery-calc">Не выбрана</span>
                <span v-if="deliveryInfo.period_min && deliveryInfo.period_max" class="delivery-period">
                  {{ deliveryInfo.period_min }}-{{ deliveryInfo.period_max }} дн.
                </span>
              </div>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryPrice > 0 && !isOrderAdditionMode" class="summary-row summary-row-cdek-recipient">
              <span>Оплата доставки</span>
              <span>при получении в СДЭК</span>
            </div>
            <div v-if="isOrderAdditionMode" class="summary-row">
              <span>Доплата за доставку</span>
              <div class="delivery-info">
                <span class="delivery-price">{{ additionDeliveryAdjustment.toLocaleString('ru-RU') }} ₽</span>
                <span v-if="additionPreviewLoading" class="delivery-period">пересчитываем...</span>
              </div>
            </div>
            <div v-if="userPointsToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--points">
              <span>Списано баллов</span>
              <span>-{{ userPointsToUse.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-for="(discount, i) in offers.discounts" :key="i" class="summary-row summary-row-discount"><span>{{ discount.name }}</span><span>−{{ discount.amount.toLocaleString('ru-RU') }} ₽</span></div>
            <div v-if="promoDiscountPreview > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount">
              <span>Скидка по промокоду на товары</span>
              <span>-{{ promoDiscountPreview.toLocaleString() }} ₽</span>
            </div>
            <div v-if="partnerBonusToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--partner">
              <span>Оплата из прибыли партнёра</span>
              <span>-{{ partnerBonusToUse.toLocaleString() }} ₽</span>
            </div>

          </div>

          <!-- Delivery Details Card -->




          <div class="summary-total">
            <span>{{ isOrderAdditionMode ? additionTotalLabel : 'К оплате на сайте' }}</span>
            <Transition name="checkout-price" mode="out-in"><span :key="visibleTotal" class="total-value">{{ visibleTotal.toLocaleString('ru-RU') }} ₽</span></Transition>
          </div>
            </div>
          <dl v-if="checkoutStep > 1 && isDeliverySelected" class="wizard-recipient">
            <div><dt>Получение</dt><dd>{{ deliverySummaryLabel }}</dd></div>
            <div><dt>Адрес</dt><dd>{{ wizardDeliveryAddress }}</dd></div>
            <div v-if="checkoutStep > 2 && customer.name"><dt>Получатель</dt><dd>{{ customer.name }}<span>{{ customer.phone }}</span></dd></div>
            <div v-if="promoCodeNormalized"><dt>Промокод</dt><dd>{{ promoCodeNormalized }}</dd></div>
          </dl>
        </template>
      </CheckoutWizard>
      <div v-else class="cart__layout">
        <div ref="cartColumnRef" class="checkout-cart-column checkout-cart-column--sticky">
        <div class="cart__items" >
          <div v-if="priceUpdateNotice" class="price-update-notice" role="status">{{ priceUpdateNotice }}</div>
          <div v-if="isOrderAdditionMode" class="addition-mode-card">
            <div class="addition-mode-card__head">
              <span class="addition-mode-card__badge">Дозаказ</span>
              <div>
                <h3>Текущий заказ #{{ additionOrder?.id }}</h3>
                <p>Эти товары уже оформлены и не входят в сумму доплаты.</p>
              </div>
            </div>

            <div v-if="loadingAdditionOrder" class="addition-loading">
              <span class="spinner"></span>
              Загружаем текущий заказ...
            </div>

            <div v-else class="existing-order-items">
              <article
                v-for="item in additionExistingItems"
                :key="`existing-${item.id}`"
                class="existing-order-item"
              >
                <router-link :to="`/product/${item.productId}`" class="item-image item-product-link" :aria-label="`Открыть товар ${item.product?.title || `#${item.productId}`}`">
                  <img
                    :src="item.product?.image || '/angel-wings-logo-light.svg'"
                    :alt="item.product?.title || `Товар #${item.productId}`"
                    width="96"
                    height="96"
                    loading="lazy"
                    decoding="async"
                    @error="handleImageError"
                  >
                </router-link>
                <div class="existing-order-item__body">
                  <router-link :to="`/product/${item.productId}`" class="item-product-name-link"><h4>{{ item.product?.title || `Товар #${item.productId}` }}</h4></router-link>
                  <span v-if="item.dosage" class="item-category">Дозировка: {{ item.dosage }}</span>
                  <span class="existing-order-item__note">Уже в заказе, не оплачивается повторно</span>
                </div>
                <div class="existing-order-item__meta">
                  <span>{{ item.quantity }} шт</span>
                  <strong>{{ ((item.price || 0) * (item.quantity || 0)).toLocaleString('ru-RU') }} ₽</strong>
                </div>
              </article>
            </div>

            <div class="addition-mode-actions">
              <router-link to="/catalog" class="btn btn-secondary">Добавить товары из каталога</router-link>
              <button class="btn-cancel-addition" @click="cancelOrderAddition">Отменить дозаказ</button>
            </div>
          </div>

          <div class="cart-section-title"><h1>{{ isOrderAdditionMode ? 'Дозаказ' : 'Корзина' }}</h1><span>{{ cartStore.count }} шт.</span></div>

          <div v-if="cartStore.items.length === 0" class="addition-empty">
            <p>Новые товары ещё не добавлены. Перейдите в каталог и добавьте нужные позиции.</p>
            <router-link to="/catalog" class="btn btn-primary">Перейти в каталог</router-link>
          </div>

          <template v-else>


          <TransitionGroup name="checkout-item" tag="div" class="checkout-items-list" :css="false" @enter="enterCartRow" @leave="leaveCartRow">
          <div class="cart-item" v-for="item in cartStore.items" :key="item.cartKey || `${item.id}::${item.selectedDosage || ''}`">
            <div class="col-product">
              <router-link :to="`/product/${item.id}`" class="item-image item-product-link" :aria-label="`Открыть товар ${item.title}`">
                <img
                  v-if="item.image"
                  :src="item.image"
                  :alt="item.title"
                  width="120"
                  height="120"
                  loading="lazy"
                  decoding="async"
                  @error="handleImageError"
                >
                <div v-else class="item-placeholder">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                </div>
              </router-link>
              <div class="item-info"><span class="checkout-unit-price">{{ item.price.toLocaleString('ru-RU') }} ₽ / шт.</span>
                <router-link :to="`/product/${item.id}`" class="item-product-name-link"><h4>{{ item.title }}</h4></router-link>
                <span v-if="item.selectedDosage" class="item-category">Дозировка: {{ item.selectedDosage }}</span>
                <button
                  v-if="requiresDosageSelection(item)"
                  type="button"
                  class="item-dosage-warning"
                  @click="chooseDosageForItem(item)"
                >
                  Удалить позицию и выбрать дозировку
                </button>
                <button v-else-if="item.priceStatus === 'unavailable'" type="button" class="item-dosage-warning" @click="cartStore.removeItem(item.id, item.selectedDosage)">Удалить недоступный товар</button>
                <span class="item-category">{{ getCategoryName(item.categories?.[0]?.slug) }}</span>
              </div>
            </div>
            <div class="col-price">{{ item.price.toLocaleString() }} ₽</div>
            <div class="col-quantity">
              <div class="quantity-selector">
                <button type="button" :aria-label="`Уменьшить количество ${item.title}`" @click="decreaseQty(item)" :disabled="item.quantity <= 1">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                </button>
                <span>{{ item.quantity }}</span>
                <button type="button" :aria-label="`Увеличить количество ${item.title}`" @click="increaseQty(item)" :disabled="item.stock != null && item.quantity >= item.stock">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div class="col-total">{{ (item.price * item.quantity).toLocaleString() }} ₽</div>
            <button class="col-remove item-remove" :aria-label="`Удалить ${item.title}`" @click="cartStore.removeItem(item.id, item.selectedDosage)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
            </button>
          </div>
          
          </TransitionGroup>
          <CheckoutGift v-for="gift in offers.gifts" :key="gift.ruleId" :gift="gift"/>
          <p v-for="name in offers.unavailable" :key="name" role="status">{{ name }} · Подарок временно недоступен</p>
          <div class="checkout-cart-subtotal"><span>Всего: {{ cartStore.count }} шт.</span><strong>{{ cartStore.total.toLocaleString('ru-RU') }} ₽</strong></div>
          <div class="cart-actions">
            <button class="btn-clear" @click="clearCartItems">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
              {{ isOrderAdditionMode ? 'Очистить новые товары' : 'Очистить корзину' }}
            </button>
          </div>
          </template>
        </div>

        <CheckoutRecommendations
          v-if="cartStore.items.length"
          class="cart__recommendations"
          title="Рекомендуем к заказу"
                    :products="visibleRecommendations"
        />

        </div>
        <div class="cart__summary" >
          <div class="summary-header"><h2>{{ isOrderAdditionMode ? 'Оформление дозаказа' : 'Оформление заказа' }}</h2><p>Выберите способ получения и заполните данные.</p></div>



          <div class="cart__summary-grid" :class="{ 'cart__summary-grid--addition': isOrderAdditionMode }">


          <!-- Delivery Type Selection -->
          <div v-if="!isOrderAdditionMode" ref="pickupSectionRef" class="pickup-section" :class="{ 'pickup-section--error': showValidationErrors && isDeliveryMissing }" tabindex="-1">
            <h4>Способ получения <span class="required-mark">*</span></h4>

            <div class="delivery-type-options">
              <label
                v-if="ENABLE_PVZ"
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'pvz' }"
              >
                <input
                  type="radio"
                  value="pvz"
                  v-model="deliveryType"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>Пункт выдачи</strong>
                  <span>Забрать в ПВЗ СДЭК</span>
                </div>
                <div class="option-meta">
                  <span class="option-price">по тарифу</span>
                  <span class="option-check"></span>
                </div>
              </label>

              <label
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'courier', 'delivery-type-option--blocked': isCourierMinOrderBlocked }"
                @click="handleCourierOptionClick"
              >
                <input
                  type="radio"
                  value="courier"
                  v-model="deliveryType"
                  :disabled="isCourierMinOrderBlocked"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="1" y="3" width="15" height="13"/>
                    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                    <circle cx="5.5" cy="18.5" r="2.5"/>
                    <circle cx="18.5" cy="18.5" r="2.5"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>Курьер</strong>
                  <span>Только по Москве, в пределах МКАД</span>
                  <span class="option-note" :class="{ 'option-note--warning': isCourierMinOrderBlocked }">
                    {{ courierMinOrderText }}
                  </span>
                </div>
                <div class="option-meta">
                  <span class="option-price">{{ INTERNAL_COURIER_PRICE.toLocaleString('ru-RU') }} ₽</span>
                  <span class="option-check"></span>
                </div>
              </label>

              <label
                class="delivery-type-option"
                :class="{ selected: deliveryType === 'self_pickup' && SELF_PICKUP_AVAILABLE, 'delivery-type-option--disabled': !SELF_PICKUP_AVAILABLE }"
              >
                <input
                  type="radio"
                  value="self_pickup"
                  v-model="deliveryType"
                  :disabled="!SELF_PICKUP_AVAILABLE"
                  @change="onDeliveryTypeChange"
                >
                <div class="option-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 21h18"/>
                    <path d="M5 21V7l8-4 8 4v14"/>
                    <path d="M9 21v-8h6v8"/>
                    <path d="M9 9h.01M15 9h.01"/>
                  </svg>
                </div>
                <div class="option-content">
                  <strong>
                    Самовывоз
                    <span v-if="!SELF_PICKUP_AVAILABLE" class="option-unavailable-badge">Временно недоступен</span>
                  </strong>
                  <span>Москва, ул. Маршала Рыбалко, 2, корп. 3</span>
                </div>
                <div class="option-meta">
                  <span v-if="SELF_PICKUP_AVAILABLE" class="option-price option-price--free">Бесплатно</span>
                  <span v-else class="option-unavailable-dot" aria-hidden="true"></span>
                  <span class="option-check"></span>
                </div>
              </label>
            </div>

            <section
              v-if="SELF_PICKUP_AVAILABLE && deliveryType === 'self_pickup'"
              class="pickup-map-card"
              data-native-cursor
              aria-label="Карта пункта самовывоза Коворкинг-М1"
            >
              <iframe
                class="pickup-map-card__map"
                :src="SELF_PICKUP_MAP_URL"
                title="Коворкинг-М1 на Яндекс Картах"
                loading="lazy"
                allowfullscreen
              ></iframe>
              <div class="pickup-map-card__shade" aria-hidden="true"></div>
              <a
                class="pickup-map-card__place"
                :href="SELF_PICKUP_YANDEX_URL"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span class="pickup-map-card__pin">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 7h16v12H4z"/>
                    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M4 12h16M10 12v2h4v-2"/>
                  </svg>
                </span>
                <span>
                  <strong>Коворкинг-М1</strong>
                  <small>Пункт самовывоза</small>
                </span>
                <svg class="pickup-map-card__external" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 3h7v7M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>
                </svg>
              </a>
            </section>

            <div v-if="loadingDelivery" class="loading-pickup">
              <span class="spinner"></span>
              Расчёт стоимости...
            </div>

            <button v-if="ENABLE_PVZ && deliveryType === 'pvz' && !selectedPickupPoint" type="button" class="checkout-pvz-action" @click="openPickupPage"><span><strong>Выбрать пункт выдачи СДЭК</strong><small>Карта, адреса и график работы пунктов</small></span><span aria-hidden="true">↗</span></button>


            <!-- Selected PVZ -->
            <div v-if="ENABLE_PVZ && !loadingDelivery && selectedPickupPoint && deliveryType === 'pvz'" class="selected-pickup">
              <div class="pickup-point selected">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                <div class="point-content">
                  <strong>{{ selectedPickupPoint.name }}</strong>
                  <span class="point-address">{{ selectedPickupPoint.address }}</span>
                  <span v-if="selectedPickupPoint.work_time" class="point-time">{{ selectedPickupPoint.work_time }}</span>
                </div>
              </div>
              <div class="selected-pickup__actions">
                <button type="button" class="pickup-favorite-toggle" :class="{ 'is-favorite': isFavoritePickup(selectedPickupPoint.code) }" :disabled="favoritesLoading || Boolean(favoriteChangingCode)" :aria-label="isFavoritePickup(selectedPickupPoint.code) ? 'Убрать выбранный ПВЗ из избранного' : 'Добавить выбранный ПВЗ в избранное'" :aria-pressed="isFavoritePickup(selectedPickupPoint.code)" @click="toggleFavoritePickup(selectedPickupPoint)">{{ isFavoritePickup(selectedPickupPoint.code) ? '★ В избранном' : '☆ В избранное' }}</button>
                <button class="btn-change-pickup" @click="deliveryType === 'pvz' ? openPickupPage() : changeDelivery()">Изменить</button>
              </div>
              <p v-if="favoriteError" class="field-error" role="status">{{ favoriteError }}</p>
            </div>

            <p class="checkout-courier-condition" :class="{ 'checkout-courier-condition--blocked': isCourierMinOrderBlocked }">Курьер — только по Москве, в пределах МКАД. {{ courierMinOrderText }}</p>
            <!-- Courier Address -->
            <div v-if="!loadingDelivery && deliveryType === 'courier' && !courierAddress" class="courier-section">
              <div class="found-info">
                Курьерская доставка работает только в пределах Москвы.
              </div>

              <div class="courier-home-type" role="group" aria-label="Тип жилья">
                <button
                  type="button"
                  class="courier-home-type__option"
                  :class="{ active: courierHousingType === 'apartment' }"
                  :aria-pressed="courierHousingType === 'apartment'"
                  @click="setCourierHousingType('apartment')"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="4" y="2" width="16" height="20" rx="2"/>
                    <path d="M8 6h2M14 6h2M8 10h2M14 10h2M8 14h2M14 14h2M10 22v-4h4v4"/>
                  </svg>
                  <span><strong>Квартира</strong><small>Многоквартирный дом</small></span>
                </button>
                <button
                  type="button"
                  class="courier-home-type__option"
                  :class="{ active: courierHousingType === 'private_house' }"
                  :aria-pressed="courierHousingType === 'private_house'"
                  @click="setCourierHousingType('private_house')"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 11l9-8 9 8"/>
                    <path d="M5 10v11h14V10M9 21v-7h6v7"/>
                  </svg>
                  <span><strong>Частный дом</strong><small>Без квартиры и подъезда</small></span>
                </button>
              </div>

              <div class="form-group courier-address-field">
                <label>Адрес доставки <span class="required-mark">*</span></label>
                <textarea 
                  ref="courierAddressInputRef"
                  v-model="addressInput" 
                  class="input"
                  :class="{ 'input--error': (showValidationErrors && (isCourierAddressMissing || serverFieldError === 'shippingAddress')) || Boolean(courierAddressError) }"
                  rows="3" 
                  placeholder="Например: Москва, Тверская улица, дом 7, корпус 1"
                ></textarea>
                <p v-if="courierAddressError" class="field-error">{{ courierAddressError }}</p>
                <p v-else-if="courierAddressHint" class="field-hint">{{ courierAddressHint }}</p>
                <p v-else class="field-hint">Укажите улицу, дом и при необходимости корпус или строение.</p>
              </div>

              <div v-if="courierHousingType === 'apartment'" class="courier-details">
                <div class="form-group courier-detail courier-detail--apartment">
                  <label>Квартира <span class="required-mark">*</span></label>
                  <input
                    ref="courierApartmentInputRef"
                    v-model.trim="courierApartment"
                    type="text"
                    inputmode="text"
                    autocomplete="address-line2"
                    maxlength="12"
                    class="input"
                    :class="{ 'input--error': Boolean(courierDetailsError) }"
                    placeholder="15"
                  >
                </div>
                <div class="form-group courier-detail">
                  <label>Подъезд</label>
                  <input v-model.trim="courierEntrance" type="text" inputmode="numeric" maxlength="8" class="input" placeholder="2">
                </div>
                <div class="form-group courier-detail">
                  <label>Этаж</label>
                  <input v-model.trim="courierFloor" type="text" inputmode="numeric" maxlength="8" class="input" placeholder="5">
                </div>
                <div class="form-group courier-detail">
                  <label>Домофон</label>
                  <input v-model.trim="courierIntercom" type="text" maxlength="20" class="input" placeholder="15К">
                </div>
                <p v-if="courierDetailsError" class="field-error courier-details__error">{{ courierDetailsError }}</p>
              </div>
              
              <button 
                type="button"
                class="btn btn-primary" 
                style="width: 100%; margin-top: 1rem;"
                @click="selectCourierDelivery"
                :disabled="!addressInput || validatingCourierAddress"
              >
                {{ validatingCourierAddress ? 'Проверяем адрес...' : 'Подтвердить адрес' }}
              </button>
            </div>

            <!-- Selected Courier -->
            <div v-if="!loadingDelivery && courierAddress && deliveryType === 'courier'" class="selected-pickup">
              <div class="pickup-point selected">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                <div class="point-content">
                  <strong>Доставка курьером</strong>
                  <span class="point-address">{{ INTERNAL_COURIER_CITY }}</span>
                  <span class="point-time">{{ courierAddress }}</span>
                </div>
              </div>
              <button class="btn-change-pickup" @click="changeDelivery">Изменить</button>
            </div>

            <!-- Selected Self Pickup -->
            <div v-if="!loadingDelivery && SELF_PICKUP_AVAILABLE && deliveryType === 'self_pickup'" class="selected-pickup">
              <div class="pickup-point selected">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                <div class="point-content">
                  <strong>Самовывоз</strong>
                  <span class="point-address">{{ SELF_PICKUP_CITY }}</span>
                  <span class="point-time">{{ SELF_PICKUP_ADDRESS }}</span>
                </div>
              </div>
            </div>
          </div>
          </div>
          
          <div v-if="isOrderAdditionMode" class="delivery-details-card addition-delivery-card">
            <div class="delivery-detail-header">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="1" y="3" width="15" height="13"/>
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                <circle cx="5.5" cy="18.5" r="2.5"/>
                <circle cx="18.5" cy="18.5" r="2.5"/>
              </svg>
              <span>Доставка текущего заказа</span>
            </div>
            <div class="delivery-detail-row">
              <span>Способ:</span>
              <span>{{ additionOrder?.deliveryTariffName || 'Доставка из заказа' }}</span>
            </div>
            <div class="delivery-detail-row">
              <span>Адрес:</span>
              <span>{{ additionOrder?.shippingAddress || additionOrder?.deliveryPickupName || additionOrder?.deliveryCity || '—' }}</span>
            </div>
            <div class="delivery-detail-row">
              <span>Текущая доставка:</span>
              <span>{{ additionCurrentDeliveryPrice.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-if="additionQuote?.warning" class="addition-warning">
              {{ additionQuote.warning }}
            </div>
          </div>
<div v-else-if="isDeliverySelected" class="delivery-details-card">
            <div class="delivery-detail-header">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="1" y="3" width="15" height="13"/>
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                <circle cx="5.5" cy="18.5" r="2.5"/>
                <circle cx="18.5" cy="18.5" r="2.5"/>
              </svg>
              <span>Информация о доставке</span>
            </div>
            <div class="delivery-detail-row">
              <span>Срок доставки:</span>
              <span>
                {{ deliveryInfo.period_min && deliveryInfo.period_max
                  ? `${deliveryInfo.period_min}-${deliveryInfo.period_max} рабочих дней`
                  : 'Уточняется менеджером'
                }}
              </span>
            </div>
            <div v-if="deliveryInfo.delivery_date_min" class="delivery-detail-row">
              <span>Дата прибытия:</span>
              <span>{{ formatDate(deliveryInfo.delivery_date_min) }} — {{ formatDate(deliveryInfo.delivery_date_max) }}</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryInfo.base_delivery_sum > 0" class="delivery-detail-row">
              <span>Тариф СДЭК:</span>
              <span>{{ deliveryInfo.base_delivery_sum.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryInfo.insurance_sum > 0" class="delivery-detail-row">
              <span>Страхование (0,75%):</span>
              <span>{{ deliveryInfo.insurance_sum.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryPrice > 0" class="cdek-recipient-payment-note">
              <div class="cdek-recipient-payment-note__icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M20 7H4a2 2 0 00-2 2v8a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/>
                  <path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/>
                  <path d="M12 12v3"/>
                  <path d="M10.5 13.5h3"/>
                </svg>
              </div>
              <div>
                <strong>Доставка оплачивается отдельно</strong>
                <p>
                  Сейчас на сайте вы оплачиваете только товары.
                  Стоимость доставки {{ deliveryPrice.toLocaleString('ru-RU') }} ₽ нужно будет оплатить напрямую СДЭКу при получении заказа.
                </p>
              </div>
            </div>
            <div class="delivery-detail-row">
              <span>Вес посылки:</span>
              <span>{{ (checkoutShippingWeight / 1000).toFixed(2) }} кг</span>
            </div>
            <div class="delivery-detail-row">
              <span>Тариф:</span>
              <span>{{ deliveryTariffLabel }}</span>
            </div>
          </div>
<div v-if="!isOrderAdditionMode" class="checkout-form">
            <div class="checkout-form__content">
              <div class="checkout-form__heading">
                <h4>{{ authStore.isAuthenticated ? 'Данные из профиля' : 'Контактные данные' }}</h4>
                <p class="required-note">Поля, отмеченные <span class="required-mark">*</span> обязательны для заполнения</p>
              </div>
              <div class="checkout-form__contacts">
                <div class="form-group">
                  <label for="checkout-name">Имя <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isNameMissing || serverFieldError === 'customerName') }">
                    <img src="/checkout-assets/icon-user.svg" alt="" aria-hidden="true">
                    <input id="checkout-name" ref="nameInputRef" v-model="customer.name" @input="markCustomerTouched('name')" type="text" placeholder="Иван Иванов" autocomplete="name" required>
                  </div>
                </div>
                <div class="form-group">
                  <label for="checkout-phone">Телефон <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isPhoneMissing || isPhoneInvalid || serverFieldError === 'customerPhone') }">
                    <img src="/checkout-assets/icon-phone.svg" alt="" aria-hidden="true">
                    <input id="checkout-phone" ref="phoneInputRef" v-model="customer.phone" @input="markCustomerTouched('phone')" type="tel" placeholder="+7 966 179-00-13" autocomplete="tel" required>
                  </div>
                  <p v-if="showValidationErrors && isPhoneInvalid" class="field-error">Укажите телефон в формате +7 999 999-99-99</p>
                </div>
                <div class="form-group">
                  <label for="checkout-email">Email для чека <span class="required-mark">*</span></label>
                  <div class="checkout-glass-field" :class="{ 'checkout-glass-field--error': showValidationErrors && (isEmailMissing || isEmailInvalid || serverFieldError === 'customerEmail') }">
                    <img src="/checkout-assets/icon-email.svg" alt="" aria-hidden="true">
                    <input id="checkout-email" ref="emailInputRef" v-model="customer.email" @input="markCustomerTouched('email')" type="email" placeholder="example@mail.ru" autocomplete="email" required>
                  </div>
                  <p v-if="showValidationErrors && isEmailInvalid" class="field-error">Укажите корректный email для чека</p>
                </div>
              </div>
              <div class="form-group checkout-form__comment">
                <label for="checkout-comment">Комментарий к заказу</label>
                <div class="checkout-glass-field checkout-glass-field--textarea">
                  <img src="/checkout-assets/icon-comment.svg" alt="" aria-hidden="true">
                  <textarea id="checkout-comment" v-model="customer.comment" @input="markCustomerTouched('comment')" rows="2" placeholder="Дополнительные пожелания..."></textarea>
                </div>
              </div>

              <label class="consent-item checkout-remember"><input type="checkbox" v-model="consents.rememberContacts"><img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true"><span>Запомнить контакты в браузере для повторной покупки</span></label>
<div class="checkout-form__offers">
                <div class="promo-code-card checkout-offer-card">
                  <div class="checkout-offer-card__head">
                    <label class="promo-code-label" for="promo-code-input"><img src="/checkout-assets/icon-promo.svg" alt="" aria-hidden="true">Промокод</label>
                  </div>
                  <div class="promo-code-controls">
                    <input id="promo-code-input" v-model="promoInput" type="text" class="input promo-code-input" placeholder="Введите промокод" autocomplete="off" @input="normalizePromoCodeInput" @keydown.enter.prevent="applyPromoCode">
                    <button type="button" class="checkout-apply-button" :disabled="validatingPromo" @click="applyPromoCode">{{ validatingPromo ? 'Проверяем…' : 'Применить' }}</button>
                  </div>
                  <button v-if="promoCodeNormalized" type="button" class="promo-code-clear" @click="clearPromoCode">Отменить промокод</button>
                  <p v-if="promoFeedbackMessage" :class="['promo-code-status', `promo-code-status--${promoFeedbackType}`]">{{ promoFeedbackType === 'success' ? `Промокод применён после баллов. Скидка: ${promoDiscountPreview.toLocaleString('ru-RU')} ₽` : promoFeedbackMessage }}</p>
                </div>
                <div class="promo-code-card user-points-card checkout-offer-card">
                  <div class="checkout-offer-card__head">
                    <label class="promo-code-label" for="user-points-input"><img src="/checkout-assets/icon-bonus.svg" alt="" aria-hidden="true">Списание бонусов</label>
                    <span class="checkout-offer-card__balance">Доступно: <strong>{{ userPointsBalance.toLocaleString('ru-RU') }}</strong> баллов</span>
                  </div>
                  <div class="promo-code-controls">
                    <div class="checkout-points-input"><input id="user-points-input" v-model="userPointsAmount" type="number" min="0" step="1" inputmode="numeric" placeholder="0" :disabled="!authStore.isAuthenticated || !userPointsBalance" @input="normalizeUserPointsInput" @keydown.enter.prevent="applyUserPoints"><span>баллов</span></div>
                    <button type="button" class="checkout-apply-button" :disabled="validatingUserPoints || !authStore.isAuthenticated || !userPointsBalance" @click="applyUserPoints">{{ validatingUserPoints ? 'Проверяем…' : 'Применить' }}</button>
                  </div>
                  <button v-if="userPointsToUse > 0" type="button" class="promo-code-clear" @click="clearUserPoints">Отменить списание</button>
                  <p v-if="userPointsError" class="promo-code-status promo-code-status--error" role="alert">{{ userPointsError }}</p>
                  <p v-else-if="userPointsToUse > 0" class="promo-code-status promo-code-status--success">Скидка баллами: {{ userPointsToUse.toLocaleString('ru-RU') }} ₽</p>
                </div>
              </div>

            </div>

            <div v-if="authStore.isAuthenticated && hasPartnerBalanceAccess" class="promo-code-card partner-balance-card">
              <label class="promo-code-label" for="partner-bonus-input">Списать из партнёрской прибыли</label>
              <div class="promo-code-controls">
                <input
                  id="partner-bonus-input"
                  v-model="partnerBonusAmount"
                  type="number"
                  min="0"
                  step="1"
                  class="input promo-code-input"
                  placeholder="0"
                  @input="normalizePartnerBonusInput"
                >
                <button
                  v-if="partnerBonusToUse > 0"
                  type="button"
                  class="promo-code-clear"
                  @click="partnerBonusAmount = ''"
                >
                  Сбросить
                </button>
              </div>
              <p class="promo-code-hint">
                Доступно: <strong>{{ partnerBalanceAvailable.toLocaleString('ru-RU') }} ₽</strong>.
                Можно списать до 100% суммы заказа.
              </p>
              <p v-if="partnerBalanceError" class="promo-code-status promo-code-status--error">{{ partnerBalanceError }}</p>
            </div>

            <div v-if="deliveryType === 'courier'" class="payment-method-card">
              <div class="payment-method-header">
                <span class="payment-method-eyebrow">Оплата</span>
                <h4>Способ оплаты <span class="required-mark">*</span></h4>
              </div>

              <div class="payment-method-options">
                <label
                  class="payment-method-option"
                  :class="{ selected: paymentMethod === 'online' }"
                >
                  <input type="radio" value="online" v-model="paymentMethod">
                  <span class="payment-method-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="5" width="20" height="14" rx="2"/>
                      <path d="M2 10h20"/>
                    </svg>
                  </span>
                  <span class="payment-method-content">
                    <strong>Онлайн-оплата</strong>
                    <small>Картой или СБП через платёжную страницу</small>
                  </span>
                  <span class="payment-method-check"></span>
                </label>

                <label
                  class="payment-method-option"
                  :class="{ selected: paymentMethod === 'cash_on_delivery' }"
                >
                  <input type="radio" value="cash_on_delivery" v-model="paymentMethod">
                  <span class="payment-method-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M7 7h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2V9a2 2 0 012-2z"/>
                      <circle cx="12" cy="12" r="2"/>
                      <path d="M5 10a3 3 0 003-3M16 17a3 3 0 003-3"/>
                    </svg>
                  </span>
                  <span class="payment-method-content">
                    <strong>Наличными курьеру</strong>
                    <small>Оплата при получении заказа в Москве</small>
                  </span>
                  <span class="payment-method-check"></span>
                </label>
              </div>
            </div>

            <div ref="consentsSectionRef" class="consents" :class="{ 'consents--error': showValidationErrors && hasConsentErrors }" tabindex="-1">
              <label class="consent-item" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptOffer }">
                <input type="checkbox" v-model="consents.acceptOffer">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Я согласен с условиями
                  <a href="/public-offer-2026.pdf" target="_blank" rel="noopener">Оферты</a>
                </span>
              </label>
              <label class="consent-item">
                <input type="checkbox" v-model="consents.acceptMarketing">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>Я согласен на получение информационных и рекламных сообщений <span class="optional-mark">(необязательно)</span></span>
              </label>
              <label class="consent-item" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptPrivacy }">
                <input type="checkbox" v-model="consents.acceptPrivacy">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Я согласен на обработку моих персональных данных для целей и на условиях, изложенных в
                  <a href="/policy.pdf" target="_blank" rel="noopener">Политике конфиденциальности</a>
                </span>
              </label>
              <label class="consent-item consent-item--full" :class="{ 'consent-item--error': showValidationErrors && !consents.acceptResearchTerms }">
                <input type="checkbox" v-model="consents.acceptResearchTerms">
                <img src="/checkout-assets/icon-check.svg" alt="" aria-hidden="true">
                <span>
                  <span class="required-mark">*</span>
                  Мне уже есть полных 18 лет. Я квалифицированный специалист. Я согласен с тем, что материал,
                  представленный на этом сайте, для профессионального использования. Я согласен с тем, что Образцы,
                  приобретенные на этом сайте, для исследовательских целей, и не будут использоваться для человека
                  или животного и/или для приема внутрь. Образцы не будут использоваться в качестве лекарств,
                  биологически активных добавок, косметических средства или бытовой химии.
                </span>
              </label>
            </div>

            <div v-if="validationErrors.length" class="form-validation-card" role="alert" aria-live="polite">
              <div class="form-validation-card__title">Проверьте форму перед оформлением</div>
              <ul class="form-validation-card__list">
                <li v-for="(item, idx) in validationErrors" :key="`validation-${idx}`">{{ item }}</li>
              </ul>
            </div>

            <div class="cart__summary-financial">

          <div class="summary-items">
            <div v-if="isOrderAdditionMode" class="summary-row summary-row-muted">
              <span>Уже в заказе</span>
              <span>{{ additionOldTotal.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div class="summary-row">
              <span>{{ isOrderAdditionMode ? 'Новые товары' : 'Товары' }}</span>
              <span>{{ cartStore.total.toLocaleString() }} ₽</span>
            </div>
            <div v-if="!isOrderAdditionMode" class="summary-row">
              <span>{{ deliverySummaryLabel }}</span>
              <div class="delivery-info">
                <span v-if="deliveryPrice > 0" class="delivery-price">{{ deliveryPrice.toLocaleString() }} ₽</span>
                <span v-else-if="isDeliverySelected" class="delivery-calc">Бесплатно</span>
                <span v-else class="delivery-calc">Не выбрана</span>
                <span v-if="deliveryInfo.period_min && deliveryInfo.period_max" class="delivery-period">
                  {{ deliveryInfo.period_min }}-{{ deliveryInfo.period_max }} дн.
                </span>
              </div>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryPrice > 0 && !isOrderAdditionMode" class="summary-row summary-row-cdek-recipient">
              <span>Оплата доставки</span>
              <span>при получении в СДЭК</span>
            </div>
            <div v-if="isOrderAdditionMode" class="summary-row">
              <span>Доплата за доставку</span>
              <div class="delivery-info">
                <span class="delivery-price">{{ additionDeliveryAdjustment.toLocaleString('ru-RU') }} ₽</span>
                <span v-if="additionPreviewLoading" class="delivery-period">пересчитываем...</span>
              </div>
            </div>
            <div v-if="userPointsToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--points">
              <span>Списано баллов</span>
              <span>-{{ userPointsToUse.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-for="(discount, i) in offers.discounts" :key="i" class="summary-row summary-row-discount"><span>{{ discount.name }}</span><span>−{{ discount.amount.toLocaleString('ru-RU') }} ₽</span></div>
            <div v-if="promoDiscountPreview > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount">
              <span>Скидка по промокоду на товары</span>
              <span>-{{ promoDiscountPreview.toLocaleString() }} ₽</span>
            </div>
            <div v-if="partnerBonusToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--partner">
              <span>Оплата из прибыли партнёра</span>
              <span>-{{ partnerBonusToUse.toLocaleString() }} ₽</span>
            </div>

          </div>

          <!-- Delivery Details Card -->




          <div class="summary-total">
            <span>{{ isOrderAdditionMode ? additionTotalLabel : 'К оплате на сайте' }}</span>
            <Transition name="checkout-price" mode="out-in"><span :key="visibleTotal" class="total-value">{{ visibleTotal.toLocaleString('ru-RU') }} ₽</span></Transition>
          </div>
            </div>
<button class="btn btn-primary btn-submit" @click="placeOrder" :disabled="isCheckoutPreview || ordering || paymentRedirecting">
              <svg v-if="!ordering && !paymentRedirecting" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
              <span v-if="ordering || paymentRedirecting" class="spinner"></span>
              {{ paymentRedirecting ? 'Открываем оплату...' : (ordering ? 'Оформляем...' : 'Оформить заказ') }}
            </button>
          </div>

          <div v-else class="addition-checkout-card">
            <p>
              Старые позиции заказа отображаются выше для контроля состава, но в доплату попадут только новые товары.
            </p>

            <div v-if="validationErrors.length" class="form-validation-card" role="alert" aria-live="polite">
              <div class="form-validation-card__title">Проверьте дозаказ</div>
              <ul class="form-validation-card__list">
                <li v-for="(item, idx) in validationErrors" :key="`addition-validation-${idx}`">{{ item }}</li>
              </ul>
            </div>

            <div class="cart__summary-financial">

          <div class="summary-items">
            <div v-if="isOrderAdditionMode" class="summary-row summary-row-muted">
              <span>Уже в заказе</span>
              <span>{{ additionOldTotal.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div class="summary-row">
              <span>{{ isOrderAdditionMode ? 'Новые товары' : 'Товары' }}</span>
              <span>{{ cartStore.total.toLocaleString() }} ₽</span>
            </div>
            <div v-if="!isOrderAdditionMode" class="summary-row">
              <span>{{ deliverySummaryLabel }}</span>
              <div class="delivery-info">
                <span v-if="deliveryPrice > 0" class="delivery-price">{{ deliveryPrice.toLocaleString() }} ₽</span>
                <span v-else-if="isDeliverySelected" class="delivery-calc">Бесплатно</span>
                <span v-else class="delivery-calc">Не выбрана</span>
                <span v-if="deliveryInfo.period_min && deliveryInfo.period_max" class="delivery-period">
                  {{ deliveryInfo.period_min }}-{{ deliveryInfo.period_max }} дн.
                </span>
              </div>
            </div>
            <div v-if="deliveryType === 'pvz' && deliveryPrice > 0 && !isOrderAdditionMode" class="summary-row summary-row-cdek-recipient">
              <span>Оплата доставки</span>
              <span>при получении в СДЭК</span>
            </div>
            <div v-if="isOrderAdditionMode" class="summary-row">
              <span>Доплата за доставку</span>
              <div class="delivery-info">
                <span class="delivery-price">{{ additionDeliveryAdjustment.toLocaleString('ru-RU') }} ₽</span>
                <span v-if="additionPreviewLoading" class="delivery-period">пересчитываем...</span>
              </div>
            </div>
            <div v-if="userPointsToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--points">
              <span>Списано баллов</span>
              <span>-{{ userPointsToUse.toLocaleString('ru-RU') }} ₽</span>
            </div>
            <div v-for="(discount, i) in offers.discounts" :key="i" class="summary-row summary-row-discount"><span>{{ discount.name }}</span><span>−{{ discount.amount.toLocaleString('ru-RU') }} ₽</span></div>
            <div v-if="promoDiscountPreview > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount">
              <span>Скидка по промокоду на товары</span>
              <span>-{{ promoDiscountPreview.toLocaleString() }} ₽</span>
            </div>
            <div v-if="partnerBonusToUse > 0 && !isOrderAdditionMode" class="summary-row summary-row-discount summary-row-discount--partner">
              <span>Оплата из прибыли партнёра</span>
              <span>-{{ partnerBonusToUse.toLocaleString() }} ₽</span>
            </div>

          </div>

          <!-- Delivery Details Card -->




          <div class="summary-total">
            <span>{{ isOrderAdditionMode ? additionTotalLabel : 'К оплате на сайте' }}</span>
            <Transition name="checkout-price" mode="out-in"><span :key="visibleTotal" class="total-value">{{ visibleTotal.toLocaleString('ru-RU') }} ₽</span></Transition>
          </div>
            </div>
<button class="btn btn-primary btn-submit" @click="placeOrder" :disabled="isCheckoutPreview || ordering || paymentRedirecting || loadingAdditionOrder || !cartStore.items.length">
              <svg v-if="!ordering && !paymentRedirecting" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
              <span v-if="ordering || paymentRedirecting" class="spinner"></span>
              {{ paymentRedirecting ? 'Открываем оплату...' : (ordering ? 'Оформляем дозаказ...' : additionSubmitLabel) }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { unambiguousCity } from '../utils/citySelection'
import { ref, computed, nextTick, onMounted, onBeforeUnmount, onUnmounted, watch } from 'vue'
import CheckoutGift from '../components/checkout/CheckoutGift.vue'
import { useCheckoutGift } from '../composables/useCheckoutGift'
import { onBeforeRouteLeave, useRouter, useRoute } from 'vue-router'
import { useCartStore } from '../store/cart'
import { createCheckoutPreviewCart } from '../store/checkoutPreview'
import { useStickyCartColumn } from '../composables/useStickyCartColumn'
import { useProductStore } from '../store/products'
import { useAuthStore } from '../store/auth'
import CheckoutRecommendations from '../components/CheckoutRecommendations.vue'
import CheckoutWizard from '../components/checkout/CheckoutWizard.vue'
import OrderPickupHistory from '../components/checkout/OrderPickupHistory.vue'
import { checkoutDraftCache, previewCheckoutDraftCache } from '../utils/checkoutDraft'
import { checkoutReadiness, canOpenCheckoutStep, prefillCheckoutContacts } from '../utils/checkoutSteps'
import PickupPointsMap from '../components/PickupPointsMap.vue'
import { mergeRecent, normalizeRecentCity, normalizeRecentPickup, readRecentDelivery, writeRecentDelivery } from '../utils/recentDelivery'
import { MAX_FAVORITE_PICKUPS, normalizeFavoritePickup, readFavoritePickups, writeFavoritePickups } from '../utils/favoritePickups'
import { distanceKm, pickupCoordinates, pickupMatchesHours } from '../utils/pickupMap'
import { requestBrowserLocation } from '../utils/browserGeolocation'
import { calculatePromoDiscount } from '../utils/checkoutDiscounts.js'
import axios from 'axios'
import deliveryApi from '../api/delivery'
import {
  createPendingPurchasePayload,
  pushPurchase,
  savePendingPurchase
} from '../utils/ecommerce'
import {
  clearPendingUnpaidOrder,
  getPendingUnpaidOrder,
  savePendingUnpaidOrder
} from '../utils/checkoutRecovery'

const router = useRouter()
const route = useRoute()
const isCheckoutPreview = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && route.query.preview === '1'
const isPickupPage = computed(() => route.name === 'CheckoutPickupPoints')
const pickupSheetState = ref('half')
const cartColumnRef = ref(null)
useStickyCartColumn(cartColumnRef)
let pickupSnapshot = null
let checkoutReturnScroll = 0
const cartStore = isCheckoutPreview ? createCheckoutPreviewCart() : useCartStore()
const { offers, expectedOffers, refreshGift } = useCheckoutGift(
  computed(() => cartStore.items),
  computed(() => !isCheckoutPreview && !isOrderAdditionMode.value && !isOrderAdditionRequested.value && cartStore.total > 0),
  computed(() => cartStore.total - userPointsToUse.value - promoDiscountPreview.value - partnerBonusToUse.value),
  computed(() => Boolean(validatedPromo.value))
)
const checkoutShippingWeight = computed(() => cartStore.totalWeight + offers.value.gifts.reduce((sum, gift) => sum + gift.weight, 0))
const productStore = useProductStore()
const authStore = useAuthStore()
const recommendedProducts = ref([])
const cartProductIds = computed(() => [...new Set(cartStore.items.map(item => Number(item.id)).filter(Number.isSafeInteger))])
const visibleRecommendations = computed(() => recommendedProducts.value.filter(product => !cartProductIds.value.includes(product.id)))
let recommendationRequest = 0

watch(() => cartProductIds.value.join(','), async () => {
  const request = ++recommendationRequest
  recommendedProducts.value = []
  if (isCheckoutPreview || !cartProductIds.value.length) return
  try {
    const { data } = await axios.post('/api/products/cart-recommendations', { productIds: cartProductIds.value })
    if (request === recommendationRequest) recommendedProducts.value = data.products || []
  } catch {
    if (request === recommendationRequest) recommendedProducts.value = []
  }
}, { immediate: true })
const ENABLE_PVZ = true
const ENABLE_CDEK = true
const INTERNAL_COURIER_CITY = 'Москва'
const INTERNAL_COURIER_CITY_CODE = '44'
const INTERNAL_COURIER_PRICE = 690
const INTERNAL_COURIER_MIN_ORDER_AMOUNT = 5000
const SELF_PICKUP_CITY = 'Москва'
const SELF_PICKUP_ADDRESS = 'г. Москва, ул. Маршала Рыбалко, 2, корп. 3, Коворкинг-М1'
const SELF_PICKUP_MAP_QUERY = encodeURIComponent('Коворкинг-М1, Москва, улица Маршала Рыбалко, 2, корпус 3')
const SELF_PICKUP_MAP_URL = `https://yandex.ru/map-widget/v1/?mode=search&text=${SELF_PICKUP_MAP_QUERY}&z=16`
const SELF_PICKUP_YANDEX_URL = `https://yandex.ru/maps/?mode=search&text=${SELF_PICKUP_MAP_QUERY}`
const SELF_PICKUP_PRICE = 0
const SELF_PICKUP_AVAILABLE = true
const CHECKOUT_REQUEST_KEY = 'peptidi_checkout_request_guard'
const ATTRIBUTION_STORAGE_KEY = 'angel_wings_attribution'
const ATTRIBUTION_KEYS = ['aw_m', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'direct_campaign_id', 'direct_group_id', 'direct_ad_id', 'direct_phrase_id', 'yclid']

function captureAttributionFromUrl() {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  const attribution = {}

  ATTRIBUTION_KEYS.forEach(key => {
    const value = params.get(key)
    if (value) attribution[key] = value.slice(0, 160)
  })

  if (!Object.keys(attribution).length) return

  try {
    localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify({
      ...attribution,
      capturedAt: new Date().toISOString()
    }))
  } catch {
    // UTM-метки не должны ломать оформление заказа.
  }
}

function getStoredAttribution() {
  if (typeof window === 'undefined') return {}
  try {
    const parsed = JSON.parse(localStorage.getItem(ATTRIBUTION_STORAGE_KEY) || '{}')
    const capturedAt = new Date(parsed.capturedAt).getTime()
    if (!Number.isFinite(capturedAt) || Date.now() - capturedAt > 30 * 86400000 || capturedAt > Date.now()) return {}
    return ATTRIBUTION_KEYS.reduce((result, key) => {
      if (parsed?.[key]) result[key] = parsed[key]
      return result
    }, {})
  } catch {
    return {}
  }
}

function normalizeRussianPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')

  if (digits.length === 11 && digits.startsWith('8')) {
    return `+7${digits.slice(1)}`
  }

  if (digits.length === 11 && digits.startsWith('7')) {
    return `+${digits}`
  }

  if (digits.length === 10 && digits.startsWith('9')) {
    return `+7${digits}`
  }

  return null
}

const customer = ref({ name: '', phone: '', email: '', comment: '' })
const customerEdited = new Set()
function markCustomerTouched(field) { customerEdited.add(field) }
const consents = ref({
  rememberContacts: true,
  acceptOffer: true,
  acceptMarketing: localStorage.getItem('peptidi_marketing_consent') === 'true',
  acceptPrivacy: true,
  acceptResearchTerms: true
})
const promoCode = ref('')
const promoInput = ref('')
const validatedPromo = ref(null)
const promoDiscountPreview = computed(() => calculatePromoDiscount(cartStore.total, validatedPromo.value, userPointsToUse.value))
const promoFeedbackType = ref('idle')
const promoFeedbackMessage = ref('')
const hasPartnerBalanceAccess = ref(false)
const partnerBalanceAvailable = ref(0)
const partnerBalanceLoading = ref(false)
const partnerBalanceError = ref('')
const partnerBonusAmount = ref('')
const userPointsBalance = ref(0)
const userPointsAmount = ref('')
const appliedUserPointsAmount = ref(0)
const userPointsError = ref('')
const validatingUserPoints = ref(false)
let userPointsPreviewSeq = 0
const validatingPromo = ref(false)
const ordering = ref(false)
const paymentRedirecting = ref(false)
const validationErrors = ref([])
const serverFieldError = ref(null)
const orderComplete = ref(false)
const orderError = ref(null)
const priceUpdateNotice = ref('')
const lastOrderId = ref(null)
const completedOrderAddition = ref(false)
const pendingUnpaidOrder = ref(null)
const continuingPendingOrder = ref(false)
const pendingPaymentError = ref('')
const showLoginModal = ref(false)
const showCheckoutSupportNotice = ref(false)
const supportCartCopyStatus = ref('idle')

// Delivery state
const deliveryType = ref(ENABLE_PVZ ? 'pvz' : 'courier') // 'pvz', 'courier' or 'self_pickup'
const citySearch = ref('')
const pickupCombinedSearch = ref('')
const citySuggestions = ref([])
const citySuggestionsOpen = ref(false)
const citySuggestionsLoading = ref(false)
const citySuggestionIndex = ref(-1)
let citySuggestionTimer = null
let citySuggestionRequest = 0
let citySuggestionBlurTimer = null
let skipSuggestionInput = ''
const foundCityName = ref('')
const foundCityCode = ref('')
const foundCityCountry = ref('')
const foundCityCountryCode = ref('')
const pickupPoints = ref([])
const pickupFilter = ref('')
const pickupHouseFilter = ref('')
const pickupHoursFilter = ref('all')
const pickupPreviewPoint = ref(null)
const pickupMapOpen = ref(false)
const pickupUserLocation = ref(null)
const pickupGeoBusy = ref(false)
const pickupGeoError = ref('')
const pickupMapFocusCounter = ref(0)
const pickupUserFocusCounter = ref(0)
const pickupResultsTruncated = ref(false)
const selectedPickupPoint = ref(null)
const recentCities = ref([])
const recentPickups = ref([])
const orderedPickups = ref([])
const orderedPickupsLoading = ref(false)
const orderedPickupsError = ref('')
const favoritePickups = ref([])
const favoritesLoading = ref(false)
const favoriteChangingCode = ref('')
const favoriteError = ref('')
const showOnlyFavoritePickups = ref(false)
let favoriteRequest = 0
const recentPickupLoadingCode = ref('')
const pickupSearchError = ref('')
let pickupSearchRequest = 0
let recentHistoryRequest = 0
const courierAddress = ref('')
const addressInput = ref('')
const courierHousingType = ref('apartment')
const courierApartment = ref('')
const courierEntrance = ref('')
const courierFloor = ref('')
const courierIntercom = ref('')
const courierDetailsError = ref('')
const courierAddressError = ref('')
const courierAddressHint = ref('')
const validatingCourierAddress = ref(false)
const loadingPickup = ref(false)
const loadingDelivery = ref(false)
const deliveryPrice = ref(0)
const deliveryInfo = ref({})
const paymentMethod = ref('online')
const additionOrder = ref(null)
const additionQuote = ref(null)
const loadingAdditionOrder = ref(false)
const additionPreviewLoading = ref(false)
let additionPreviewTimer = null
let promoValidateTimer = null
let deliveryRecalculationTimer = null
let supportCartCopyTimer = null
let promoValidateSeq = 0
const pickupSectionRef = ref(null)
const consentsSectionRef = ref(null)
const nameInputRef = ref(null)
const phoneInputRef = ref(null)
const emailInputRef = ref(null)
const courierAddressInputRef = ref(null)
const courierApartmentInputRef = ref(null)

const isNameMissing = computed(() => !String(customer.value.name || '').trim())
const isPhoneMissing = computed(() => !String(customer.value.phone || '').trim())
const normalizedCustomerPhone = computed(() => normalizeRussianPhone(customer.value.phone))
const isPhoneInvalid = computed(() => {
  return !isPhoneMissing.value && !normalizedCustomerPhone.value
})
const isEmailMissing = computed(() => !String(customer.value.email || '').trim())
const isEmailInvalid = computed(() => !isEmailMissing.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(customer.value.email || '').trim()))
const isCourierAddressMissing = computed(() => {
  return deliveryType.value === 'courier' && !String(courierAddress.value || '').trim()
})
const isCourierApartmentMissing = computed(() => {
  return deliveryType.value === 'courier' &&
    courierHousingType.value === 'apartment' &&
    !String(courierApartment.value || '').trim()
})
const isDeliveryMissing = computed(() => {
  if (!ENABLE_CDEK) return false
  if (deliveryType.value === 'pvz') return !selectedPickupPoint.value
  if (deliveryType.value === 'courier') return isCourierAddressMissing.value
  return false
})
const hasConsentErrors = computed(() => {
  return !consents.value.acceptOffer ||
    !consents.value.acceptPrivacy ||
    !consents.value.acceptResearchTerms
})
const showValidationErrors = computed(() => validationErrors.value.length > 0)

const isOrderAdditionMode = computed(() => Boolean(additionOrder.value?.id))
const isOrderAdditionRequested = computed(() => Boolean(getOrderAdditionId()))
const additionExistingItems = computed(() => additionOrder.value?.items || [])
const additionOldTotal = computed(() => Math.max(0, Number(additionOrder.value?.total || 0)))
const additionCurrentDeliveryPrice = computed(() => Math.max(0, Number(additionOrder.value?.deliveryPrice || 0)))
const additionDeliveryAdjustment = computed(() => Math.max(0, Number(additionQuote.value?.deliveryAdjustment || 0)))
const additionPaymentAmount = computed(() => {
  if (!isOrderAdditionMode.value) return 0
  return Math.max(0, Number(additionQuote.value?.paymentAmount ?? cartStore.total))
})
const additionTotalLabel = computed(() => {
  return additionQuote.value?.paymentMode === 'cash_on_delivery' ? 'Доплата курьеру' : 'К оплате сейчас'
})
const additionSubmitLabel = computed(() => {
  return additionQuote.value?.paymentMode === 'cash_on_delivery' ? 'Добавить к заказу' : 'Добавить и оплатить'
})
const visibleTotal = computed(() => {
  return isOrderAdditionMode.value ? additionPaymentAmount.value : totalAfterUserPoints.value
})
const pendingUnpaidOrderAmountLabel = computed(() => {
  const amount = Number(pendingUnpaidOrder.value?.amount || 0)
  return amount > 0 ? `${amount.toLocaleString('ru-RU')} ₽` : 'заказ'
})

function normalizePickupSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\b(ул|улица|пр|пр-т|проспект|пер|переулок|д|дом)\.?\b/g, ' ')
    .replace(/[.,;:()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function splitStreetAndHouse(value) {
  const source = String(value || '').trim().replace(/\s+/g, ' ')
  if (!source) return { street: '', house: '' }

  const houseMatch = source.match(/(?:^|\s)(?:д\.?\s*)?(\d+[а-яa-z]?)(?:\s*(?:к|корп\.?|корпус)\s*\d+[а-яa-z]?|\s*к\d+[а-яa-z]?)?(?:\s*(?:стр\.?|строение)\s*\d+[а-яa-z]?)?$/i)
  if (!houseMatch) return { street: source, house: '' }

  const street = source.slice(0, houseMatch.index).trim()
  if (!street) return { street: source, house: '' }

  return {
    street,
    house: houseMatch[0].trim().replace(/^д\.?\s*/i, '')
  }
}

function getPickupPointSearchText(point) {
  return normalizePickupSearchText(`${point?.name || ''} ${point?.address || point?.location?.address || ''}`)
}

function getPickupHouseRank(point, house) {
  const normalizedHouse = normalizePickupSearchText(house)
  if (!normalizedHouse) return 0

  const pointText = getPickupPointSearchText(point)
  const houseNumber = normalizedHouse.match(/\d+/)?.[0] || ''

  if (pointText.includes(normalizedHouse)) return 2
  if (houseNumber && pointText.includes(houseNumber)) return 1
  return 0
}

const pickupSearchDisplayLabel = computed(() => {
  const street = String(pickupFilter.value || '').trim()
  const house = String(pickupHouseFilter.value || '').trim()
  if (street && house) return `${street}, дом ${house}`
  return street
})

const filteredPickupPoints = computed(() => {
  const q = normalizePickupSearchText(pickupFilter.value)
  const house = String(pickupHouseFilter.value || '').trim()
  const streetMatches = q
    ? pickupPoints.value.filter(point => getPickupPointSearchText(point).includes(q))
    : [...pickupPoints.value]

  const favoriteCodes = new Set(favoritePickups.value.map(point => point.code))
  const hoursMatches = streetMatches.filter(point =>
    pickupMatchesHours(point, pickupHoursFilter.value) && (!showOnlyFavoritePickups.value || favoriteCodes.has(point.code))
  )
  return [...hoursMatches].sort((a, b) => {
    if (house) {
      const houseRank = getPickupHouseRank(b, house) - getPickupHouseRank(a, house)
      if (houseRank) return houseRank
    }
    if (pickupUserLocation.value) {
      const aCoordinates = pickupCoordinates(a)
      const bCoordinates = pickupCoordinates(b)
      if (aCoordinates && bCoordinates) {
        return distanceKm(pickupUserLocation.value, aCoordinates) - distanceKm(pickupUserLocation.value, bCoordinates)
      }
      if (aCoordinates !== bCoordinates) return aCoordinates ? -1 : 1
    }
    const favoriteRank = Number(favoriteCodes.has(b.code)) - Number(favoriteCodes.has(a.code))
    if (favoriteRank) return favoriteRank
    return 0
  })
})

const recentUnfavoritePickups = computed(() => {
  const favoriteCodes = new Set(favoritePickups.value.map(point => point.code))
  const seen = new Set([...favoriteCodes, ...orderedPickups.value.map(point => point.code)])
  return recentPickups.value.filter(point => {
    if (seen.has(point.code)) return false
    seen.add(point.code)
    return true
  })
})

watch(favoritePickups, points => {
  if (!points.length) showOnlyFavoritePickups.value = false
})

watch(filteredPickupPoints, points => {
  if (pickupPreviewPoint.value && !points.some(point => point.code === pickupPreviewPoint.value.code)) {
    pickupPreviewPoint.value = null
  }
})

function pickupDistanceLabel(point) {
  const coordinates = pickupCoordinates(point)
  if (!pickupUserLocation.value || !coordinates) return ''
  const distance = distanceKm(pickupUserLocation.value, coordinates)
  return distance < 1 ? `${Math.round(distance * 1000)} м` : `${distance.toFixed(1).replace('.', ',')} км`
}

const parsedPickupSearch = computed(() => {
  const raw = String(pickupCombinedSearch.value || '').trim()
  if (!raw) return { city: '', street: '', house: '' }

  const commaParts = raw.split(',').map(part => part.trim()).filter(Boolean)
  if (commaParts.length > 1) {
    const streetQuery = splitStreetAndHouse(commaParts.slice(1).join(' '))
    return {
      city: commaParts[0],
      street: streetQuery.street,
      house: streetQuery.house
    }
  }

  const words = raw.split(/\s+/).filter(Boolean)
  if (words.length === 1) {
    return { city: raw, street: '', house: '' }
  }

  const first = words[0].toLowerCase()
  const second = words[1]?.toLowerCase() || ''
  const threeWordCityStarts = new Set(['ростов'])
  const twoWordCityStarts = new Set([
    'санкт',
    'нижний',
    'великий',
    'великие',
    'старый',
    'новый',
    'новая',
    'набережные',
    'минеральные',
    'сергиев'
  ])

  if (threeWordCityStarts.has(first) && second === 'на' && words.length >= 3) {
    const streetQuery = splitStreetAndHouse(words.slice(3).join(' '))
    return {
      city: words.slice(0, 3).join(' '),
      street: streetQuery.street,
      house: streetQuery.house
    }
  }

  if (twoWordCityStarts.has(first) && words.length >= 2) {
    const streetQuery = splitStreetAndHouse(words.slice(2).join(' '))
    return {
      city: words.slice(0, 2).join(' '),
      street: streetQuery.street,
      house: streetQuery.house
    }
  }

  const streetQuery = splitStreetAndHouse(words.slice(1).join(' '))
  return {
    city: words[0],
    street: streetQuery.street,
    house: streetQuery.house
  }
})

function requestCitySuggestions() {
  clearTimeout(citySuggestionTimer)
  const request = ++citySuggestionRequest
  const query = citySuggestionQuery()
  citySuggestions.value = []
  citySuggestionIndex.value = -1
  citySuggestionsLoading.value = false
  if (query.length < 2 || deliveryType.value !== 'pvz' || selectedPickupPoint.value) {
    citySuggestionsOpen.value = false
    return
  }
  citySuggestionsOpen.value = true
  citySuggestionTimer = setTimeout(async () => {
    citySuggestionsLoading.value = true
    try {
      let { data } = await deliveryApi.get('/city-suggestions', { params: { q: query } })
      const fallback = parsedPickupSearch.value.city.trim()
      if ((!Array.isArray(data) || !data.length) && fallback !== query && fallback.length >= 2) {
        ;({ data } = await deliveryApi.get('/city-suggestions', { params: { q: fallback } }))
      }
      if (request === citySuggestionRequest && deliveryType.value === 'pvz') citySuggestions.value = Array.isArray(data) ? data : []
    } catch {
      if (request === citySuggestionRequest) citySuggestions.value = []
    } finally {
      if (request === citySuggestionRequest) citySuggestionsLoading.value = false
    }
  }, 250)
}

watch(pickupCombinedSearch, value => {
  if (!isPickupPage.value) return
  if (value === skipSuggestionInput) { skipSuggestionInput = ''; return }
  requestCitySuggestions()
})

function citySuggestionQuery() {
  const raw = String(pickupCombinedSearch.value || '').trim()
  if (!raw.includes(',') && !/\d/.test(raw) && !/(?:^|\s)(?:ул|улица|проспект|переулок|шоссе|дом)(?=\s|\.|$)/i.test(raw)) return raw
  return parsedPickupSearch.value.city.trim()
}

function selectedCityFilters(city) {
  const raw = String(pickupCombinedSearch.value || '').trim()
  if (raw && citySuggestionQuery() === raw) return { street: '', house: '' }
  return { street: parsedPickupSearch.value.street, house: parsedPickupSearch.value.house }
}

function openCitySuggestions() {
  clearTimeout(citySuggestionBlurTimer)
  if (citySuggestions.value.length) citySuggestionsOpen.value = true
  else if (citySuggestionQuery().length >= 2) requestCitySuggestions()
}

function closeCitySuggestionsSoon() {
  citySuggestionBlurTimer = setTimeout(() => { citySuggestionsOpen.value = false }, 150)
}

function moveCitySuggestion(direction) {
  if (!citySuggestions.value.length) return
  citySuggestionsOpen.value = true
  citySuggestionIndex.value = citySuggestionIndex.value < 0
    ? direction > 0 ? 0 : citySuggestions.value.length - 1
    : (citySuggestionIndex.value + direction + citySuggestions.value.length) % citySuggestions.value.length
}

function chooseCitySuggestionOrSearch() {
  if (citySuggestionsOpen.value && citySuggestions.value.length) {
    selectCitySuggestion(citySuggestions.value[Math.max(0, citySuggestionIndex.value)])
  } else searchCityAndPickup()
}


async function selectCitySuggestion(suggestion) {
  if (!suggestion?.code || loadingPickup.value) return
  clearTimeout(citySuggestionBlurTimer)
  clearTimeout(citySuggestionTimer)
  citySuggestionRequest++
  citySuggestionsOpen.value = false
  const { street, house } = selectedCityFilters(suggestion)
  const city = normalizeRecentCity({ name: suggestion.city, code: suggestion.code, country: suggestion.country || suggestion.country_name, countryCode: suggestion.country_code || suggestion.countryCode })
  if (!city) return
  skipSuggestionInput = `${city.name}${street || house ? `, ${[street, house].filter(Boolean).join(' ')}` : ''}`
  pickupCombinedSearch.value = skipSuggestionInput
  citySearch.value = city.name
  const request = ++pickupSearchRequest
  pickupSearchError.value = ''
  loadingPickup.value = true
  try { await loadPickupPointsForCity(city, { street, house }, request) }
  catch { if (request === pickupSearchRequest) pickupSearchError.value = 'Не удалось загрузить ПВЗ. Попробуйте ещё раз.' }
  finally { if (request === pickupSearchRequest) loadingPickup.value = false }
}

const isDeliverySelected = computed(() => {
  if (deliveryType.value === 'pvz') return Boolean(selectedPickupPoint.value)
  if (deliveryType.value === 'courier') return Boolean(courierAddress.value) && !courierAddressError.value
  return deliveryType.value === 'self_pickup' && SELF_PICKUP_AVAILABLE
})

const deliverySummaryLabel = computed(() => {
  if (deliveryType.value === 'pvz') return 'Доставка СДЭК'
  if (deliveryType.value === 'courier') return 'Курьер по Москве'
  return 'Самовывоз'
})

const deliveryTariffLabel = computed(() => {
  if (deliveryType.value === 'pvz') {
    return deliveryInfo.value.selected_tariff_name || deliveryInfo.value.tariff_name || 'ПВЗ СДЭК'
  }
  if (deliveryType.value === 'courier') return 'Курьер по Москве (внутренняя)'
  return 'Самовывоз'
})

const courierMinOrderRemaining = computed(() => {
  return Math.max(0, INTERNAL_COURIER_MIN_ORDER_AMOUNT - Math.max(0, Number(cartStore.total || 0)))
})
const isCourierMinOrderBlocked = computed(() => courierMinOrderRemaining.value > 0)
const courierMinOrderError = computed(() => {
  return `Курьер по Москве доступен от ${INTERNAL_COURIER_MIN_ORDER_AMOUNT.toLocaleString('ru-RU')} ₽`
})
const courierMinOrderText = computed(() => {
  if (!isCourierMinOrderBlocked.value) return 'Минимум заказа 5 000 ₽'
  return `От 5 000 ₽, добавьте ещё ${courierMinOrderRemaining.value.toLocaleString('ru-RU')} ₽`
})
const promoCodeNormalized = computed(() => String(promoCode.value || '').trim().toUpperCase())

function normalizePromoCodeInput() {
  promoInput.value = String(promoInput.value || '')
    .toUpperCase()
    .replace(/\s+/g, '')
  if (promoInput.value !== promoCode.value) {
    promoCode.value = ''
    validatedPromo.value = null
    promoFeedbackMessage.value = ''
    promoValidateSeq++
    validatingPromo.value = false
    if (promoValidateTimer) clearTimeout(promoValidateTimer)
  }
}

function normalizePartnerBonusInput() {
  const raw = String(partnerBonusAmount.value || '')
  if (!raw.trim()) {
    partnerBonusAmount.value = ''
    return
  }
  const normalized = raw.replace(',', '.').replace(/[^\d.]/g, '')
  const numeric = Math.max(0, Number(normalized) || 0)
  const maxAllowed = Math.min(
    Math.max(0, Number(partnerBalanceAvailable.value || 0)),
    Math.max(0, Number(totalWithPromo.value || 0))
  )
  partnerBonusAmount.value = String(Math.min(numeric, maxAllowed))
}

function normalizeUserPointsInput() {
  userPointsPreviewSeq++
  validatingUserPoints.value = false
  appliedUserPointsAmount.value = 0
  userPointsError.value = ''
  const raw = String(userPointsAmount.value || '')
  if (!raw.trim()) {
    userPointsAmount.value = ''
    return
  }

  const numeric = Math.max(0, Math.floor(Number(raw.replace(/[^\d]/g, '')) || 0))
  const maxAllowed = Math.min(
    Math.max(0, Number(userPointsBalance.value || 0)),
    Math.max(0, Number(userPointsMaxSpendable.value || 0))
  )
  userPointsAmount.value = String(Math.min(numeric, maxAllowed))
}

function clearPromoCode() {
  promoInput.value = ''
  promoCode.value = ''
  validatedPromo.value = null
  promoFeedbackType.value = 'idle'
  promoFeedbackMessage.value = ''
  promoValidateSeq++
  validatingPromo.value = false
  if (promoValidateTimer) clearTimeout(promoValidateTimer)
}

async function applyPromoCode() {
  const nextCode = String(promoInput.value || '').trim().toUpperCase()
  if (!nextCode) {
    setPromoFeedback('error', 'Введите промокод')
    return
  }
  promoCode.value = nextCode
  const result = await validatePromoCode()
  if (!result.valid && result.reason !== 'stale') {
    promoCode.value = ''
    validatedPromo.value = null
  }
}

function clearUserPoints() {
  userPointsPreviewSeq++
  validatingUserPoints.value = false
  userPointsAmount.value = ''
  appliedUserPointsAmount.value = 0
  userPointsError.value = ''
}

async function applyUserPoints() {
  const amount = Math.floor(Number(userPointsAmount.value) || 0)
  if (!authStore.isAuthenticated) {
    userPointsError.value = 'Войдите в аккаунт, чтобы списать баллы'
    return
  }
  if (amount <= 0) {
    userPointsError.value = 'Введите количество баллов больше нуля'
    return
  }
  validatingUserPoints.value = true
  userPointsError.value = ''
  const seq = ++userPointsPreviewSeq
  try {
    const { data } = await axios.post('/api/points/spend/preview', {
      amount,
      maxSpendable: userPointsMaxSpendable.value
    })
    if (seq !== userPointsPreviewSeq) return
    userPointsBalance.value = Math.max(0, Number(data.balance || 0))
    appliedUserPointsAmount.value = Number(data.amount || 0)
  } catch (error) {
    if (seq !== userPointsPreviewSeq) return
    appliedUserPointsAmount.value = 0
    userPointsError.value = error.response?.data?.error || 'Не удалось применить баллы'
    await fetchUserPoints()
  } finally {
    if (seq === userPointsPreviewSeq) validatingUserPoints.value = false
  }
}

function setPromoFeedback(type, message) {
  promoFeedbackType.value = type
  promoFeedbackMessage.value = message
}

function schedulePromoValidation(delayMs = 450) {
  if (promoValidateTimer) clearTimeout(promoValidateTimer)
  promoValidateTimer = setTimeout(() => {
    validatePromoCode()
  }, delayMs)
}

async function validatePromoCode(options = {}) {
  const { silent = false } = options
  const code = promoCodeNormalized.value
  const currentAmount = Number(cartStore.total || 0)

  if (!code) {
    validatedPromo.value = null
    if (!silent) {
      setPromoFeedback('idle', '')
    }
    return { valid: false, reason: 'empty' }
  }

  if (!authStore.isAuthenticated) {
    validatedPromo.value = null
    setPromoFeedback('info', 'Войдите в аккаунт, чтобы применить промокод')
    return { valid: false, reason: 'auth_required', message: 'Войдите в аккаунт, чтобы применить промокод' }
  }

  const seq = ++promoValidateSeq
  validatingPromo.value = true
  if (!silent) {
    setPromoFeedback('info', 'Проверяем промокод...')
  }

  try {
    const { data } = await axios.post('/api/orders/promo/validate', {
      code,
      amount: currentAmount,
      userPointsAmount: userPointsToUse.value
    })

    if (seq !== promoValidateSeq) {
      return { valid: false, reason: 'stale' }
    }

    validatedPromo.value = { discountType: data.discountType, discountValue: data.discountValue }
    setPromoFeedback('success', 'Промокод применяется к стоимости товаров после списания баллов.')
    return { valid: true, data }
  } catch (e) {
    if (seq !== promoValidateSeq) {
      return { valid: false, reason: 'stale' }
    }

    const message = e.response?.data?.error || 'Промокод не применён'
    validatedPromo.value = null
    setPromoFeedback('error', message)
    return { valid: false, reason: 'invalid', message }
  } finally {
    if (seq === promoValidateSeq) {
      validatingPromo.value = false
    }
  }
}

function refreshPromoValidation() {
  if (
    document.visibilityState === 'visible' &&
    promoCodeNormalized.value &&
    authStore.isAuthenticated
  ) {
    validatePromoCode({ silent: true })
  }
}

async function fetchPartnerBalance() {
  if (!authStore.isAuthenticated) {
    hasPartnerBalanceAccess.value = false
    partnerBalanceAvailable.value = 0
    partnerBonusAmount.value = ''
    partnerBalanceError.value = ''
    return
  }

  partnerBalanceLoading.value = true
  partnerBalanceError.value = ''

  try {
    const { data } = await axios.get('/api/orders/partner-balance')
    const available = Math.max(0, Number(data?.availableBalance || 0))
    hasPartnerBalanceAccess.value = Boolean(data?.hasPartnerAccess)
    partnerBalanceAvailable.value = available
    if (!hasPartnerBalanceAccess.value) {
      partnerBonusAmount.value = ''
    } else {
      normalizePartnerBonusInput()
    }
  } catch (error) {
    hasPartnerBalanceAccess.value = false
    partnerBalanceAvailable.value = 0
    partnerBonusAmount.value = ''
    partnerBalanceError.value = error?.response?.data?.error || 'Не удалось получить партнёрский баланс'
  } finally {
    partnerBalanceLoading.value = false
  }
}

async function fetchUserPoints() {
  if (!authStore.isAuthenticated) {
    userPointsBalance.value = 0
    clearUserPoints()
    userPointsError.value = ''
    return
  }

  try {
    const { data } = await axios.get('/api/points/summary')
    userPointsBalance.value = Math.max(0, Number(data?.balance || 0))
    if (appliedUserPointsAmount.value > userPointsBalance.value) clearUserPoints()
  } catch (error) {
    userPointsBalance.value = 0
    clearUserPoints()
    userPointsError.value = error?.response?.data?.error || 'Не удалось получить баланс баллов'
  }
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}

function getCategoryName(slug) {
  if (!slug) return ''
  const cat = productStore.categories.find(c => c.slug === slug)
  return cat ? cat.name : slug
}

function requiresDosageSelection(item) {
  if (item?.priceStatus === 'select_dosage') return true
  const dosages = item?.specs?.dosages
  if (!Array.isArray(dosages) || dosages.length === 0) return false
  return dosages.filter(variant => String(variant?.dosage || '').trim() === String(item.selectedDosage || '').trim()).length !== 1
}

function chooseDosageForItem(item) {
  cartStore.removeItem(item.id, item.selectedDosage)
  router.push(`/product/${item.id}`)
}

function increaseQty(item) {
  if (item.stock != null && item.quantity >= Number(item.stock)) return
  cartStore.updateQuantity(item.id, item.quantity + 1, item.selectedDosage)
}

function decreaseQty(item) {
  if (item.quantity > 1) {
    cartStore.updateQuantity(item.id, item.quantity - 1, item.selectedDosage)
  }
}

function handleImageError(e) {
  const img = e.target
  if (img.dataset.fallbackApplied === 'true') return
  img.dataset.fallbackApplied = 'true'
  img.src = '/angel-wings-logo.svg'
}

function getOrderAdditionId() {
  const fromQuery = route.query.addToOrder
  const queryValue = Array.isArray(fromQuery) ? fromQuery[0] : fromQuery
  return queryValue || localStorage.getItem('peptidi_order_addition_id') || ''
}

function getAdditionPayloadItems() {
  return cartStore.items.map(item => ({
    productId: item.id,
    quantity: item.quantity,
    selectedDosage: item.selectedDosage || null
  }))
}

async function loadOrderAdditionContext() {
  const orderId = getOrderAdditionId()
  if (!orderId) return

  loadingAdditionOrder.value = true
  orderError.value = null
  try {
    const { data } = await axios.get(`/api/orders/${orderId}`)
    additionOrder.value = data.order
    localStorage.setItem('peptidi_order_addition_id', String(data.order.id))
    prefillFromAdditionOrder(data.order)
    await previewOrderAddition()
  } catch (error) {
    additionOrder.value = null
    localStorage.removeItem('peptidi_order_addition_id')
    orderError.value = error.response?.data?.error || 'Не удалось загрузить заказ для дозаказа'
  } finally {
    loadingAdditionOrder.value = false
  }
}

function prefillFromAdditionOrder(order) {
  customer.value = {
    name: order.customerName || authStore.user?.name || '',
    phone: order.customerPhone || authStore.user?.phone || '',
    email: order.customerEmail || authStore.user?.email || '',
    comment: ''
  }

  deliveryPrice.value = Math.max(0, Number(order.deliveryPrice || 0))
  deliveryInfo.value = {}
}

async function previewOrderAddition() {
  if (!additionOrder.value?.id || !cartStore.items.length) {
    additionQuote.value = null
    return null
  }

  additionPreviewLoading.value = true
  try {
    const { data } = await axios.post(`/api/orders/${additionOrder.value.id}/add-items/preview`, {
      items: getAdditionPayloadItems()
    })
    additionQuote.value = data.quote
    return data.quote
  } catch (error) {
    additionQuote.value = null
    orderError.value = error.response?.data?.error || 'Не удалось пересчитать дозаказ'
    return null
  } finally {
    additionPreviewLoading.value = false
  }
}

function scheduleOrderAdditionPreview() {
  if (!isOrderAdditionMode.value) return
  if (additionPreviewTimer) clearTimeout(additionPreviewTimer)
  additionPreviewTimer = setTimeout(() => {
    previewOrderAddition()
  }, 350)
}

function clearOrderAdditionContext() {
  additionOrder.value = null
  additionQuote.value = null
  localStorage.removeItem('peptidi_order_addition_id')
}

function cancelOrderAddition() {
  cartStore.clear()
  clearOrderAdditionContext()
  router.push('/profile?tab=orders')
}

function clearCartItems() {
  cartStore.clear()
  if (isOrderAdditionMode.value) {
    additionQuote.value = null
  }
}

function prefillFromProfile() {
  let source = authStore.isAuthenticated ? authStore.user : null
  if (!source) {
    try { source = JSON.parse(localStorage.getItem('peptidi_guest_contacts') || 'null') }
    catch { source = null }
  }
  if (source) customer.value = prefillCheckoutContacts(customer.value, source, customerEdited)
}

function continueShopping() {
  orderComplete.value = false
  router.push(completedOrderAddition.value ? '/profile?tab=orders' : '/catalog')
  completedOrderAddition.value = false
}

function retryOrder() {
  orderError.value = null
  // User can try again
}

function recentDeliveryStorageKey() {
  return `peptidi_recent_delivery_v1_${authStore.user?.id || 'guest'}`
}

function persistRecentDelivery() {
  writeRecentDelivery(localStorage, recentDeliveryStorageKey(), {
    cities: recentCities.value,
    pickups: recentPickups.value
  })
}

function rememberRecentCity(value) {
  const city = normalizeRecentCity(value)
  if (!city) return
  recentCities.value = mergeRecent(recentCities.value, city)
  persistRecentDelivery()
}

function rememberRecentPickup(value) {
  const pickup = normalizeRecentPickup(value)
  if (!pickup) return
  recentPickups.value = mergeRecent(recentPickups.value, pickup)
  persistRecentDelivery()
}

function favoritePickupStorageKey() {
  return `peptidi_favorite_pickups_v1_${authStore.user?.id || 'guest'}`
}

function isFavoritePickup(code) {
  return favoritePickups.value.some(point => point.code === code)
}

function favoritePointFromSelection(point) {
  return normalizeFavoritePickup({
    ...point,
    address: point?.address || point?.location?.address_full || point?.location?.address,
    city: point?.city || point?.location?.city || foundCityName.value,
    cityCode: point?.cityCode || point?.city_code || point?.location?.city_code || point?.location?.cityCode || foundCityCode.value,
    country: point?.country || point?.location?.country || foundCityCountry.value,
    countryCode: point?.countryCode || point?.country_code || point?.location?.country_code || foundCityCountryCode.value
  })
}

async function loadFavoritePickups() {
  const request = ++favoriteRequest
  const key = favoritePickupStorageKey()
  favoritePickups.value = readFavoritePickups(localStorage, key)
  favoriteError.value = ''
  if (!authStore.isAuthenticated || !authStore.user?.id) {
    favoritesLoading.value = false
    return
  }
  favoritesLoading.value = true
  const token = authStore.token
  const headers = { Authorization: `Bearer ${token}` }
  try {
    const { data } = await axios.get('/api/delivery/favorite-pickups', { headers })
    if (request !== favoriteRequest || key !== favoritePickupStorageKey()) return
    const serverPoints = (data.points || []).map(normalizeFavoritePickup).filter(Boolean)
    const guestKey = 'peptidi_favorite_pickups_v1_guest'
    const guestPoints = readFavoritePickups(localStorage, guestKey)
    const remainingGuest = []
    for (const guestPoint of guestPoints) {
      if (request !== favoriteRequest || key !== favoritePickupStorageKey()) return
      if (serverPoints.some(point => point.code === guestPoint.code)) continue
      if (serverPoints.length >= MAX_FAVORITE_PICKUPS) {
        remainingGuest.push(guestPoint)
        continue
      }
      try {
        const saved = await axios.put(`/api/delivery/favorite-pickups/${encodeURIComponent(guestPoint.code)}`, {}, { headers })
        const normalized = normalizeFavoritePickup(saved.data.point)
        if (normalized) serverPoints.unshift(normalized)
      } catch {
        remainingGuest.push(guestPoint)
      }
    }
    if (request !== favoriteRequest || key !== favoritePickupStorageKey()) return
    writeFavoritePickups(localStorage, guestKey, remainingGuest)
    favoritePickups.value = serverPoints.slice(0, MAX_FAVORITE_PICKUPS)
    writeFavoritePickups(localStorage, key, favoritePickups.value)
    if (remainingGuest.length) favoriteError.value = 'Некоторые гостевые ПВЗ пока не перенеслись. Проверьте свободное место и попробуйте позже.'
  } catch {
    if (request === favoriteRequest) favoriteError.value = 'Не удалось обновить избранные ПВЗ. Показаны сохранённые в этом браузере.'
  } finally {
    if (request === favoriteRequest) favoritesLoading.value = false
  }
}

async function toggleFavoritePickup(point) {
  if (favoriteChangingCode.value || favoritesLoading.value) return
  const code = String(point?.code || '')
  const wasFavorite = isFavoritePickup(code)
  let normalized = wasFavorite ? null : favoritePointFromSelection(point)
  if (!code) return
  if (!wasFavorite && favoritePickups.value.length >= MAX_FAVORITE_PICKUPS) {
    favoriteError.value = `Можно закрепить не более ${MAX_FAVORITE_PICKUPS} ПВЗ. Уберите ненужный из избранного.`
    return
  }
  const key = favoritePickupStorageKey()
  favoriteChangingCode.value = code
  favoriteError.value = ''
  try {
    if (!wasFavorite && !normalized && !authStore.isAuthenticated) {
      const { data: livePoint } = await deliveryApi.get(`/pickup-point/${encodeURIComponent(code)}`)
      normalized = favoritePointFromSelection(livePoint)
      if (!normalized) throw new Error('Pickup point city unavailable')
    }
    let savedPoint = normalized
    if (authStore.isAuthenticated && authStore.user?.id) {
      if (wasFavorite) {
        await axios.delete(`/api/delivery/favorite-pickups/${encodeURIComponent(code)}`)
      } else {
        const { data } = await axios.put(`/api/delivery/favorite-pickups/${encodeURIComponent(code)}`)
        savedPoint = normalizeFavoritePickup(data.point)
        if (!savedPoint) throw new Error('Invalid favorite response')
      }
    }
    if (key !== favoritePickupStorageKey()) return
    favoritePickups.value = wasFavorite
      ? favoritePickups.value.filter(saved => saved.code !== code)
      : [savedPoint, ...favoritePickups.value]
    writeFavoritePickups(localStorage, key, favoritePickups.value)
  } catch (error) {
    favoriteError.value = error.response?.data?.error || 'Не удалось изменить избранное. Попробуйте ещё раз.'
  } finally {
    favoriteChangingCode.value = ''
  }
}

async function loadRecentDeliveryHistory() {
  const request = ++recentHistoryRequest
  const key = recentDeliveryStorageKey()
  const stored = readRecentDelivery(localStorage, key)
  recentCities.value = stored.cities
  recentPickups.value = stored.pickups
  orderedPickups.value = []
  orderedPickupsLoading.value = false
  orderedPickupsError.value = ''

  const saved = cartStore.delivery || {}
  if (saved.type === 'pvz' && saved.pickupPoint?.code) {
    rememberRecentPickup({ ...saved.pickupPoint, city: saved.city, cityCode: saved.cityCode, country: saved.cityCountry, countryCode: saved.cityCountryCode })
    rememberRecentCity({ name: saved.city, code: saved.cityCode, country: saved.cityCountry, countryCode: saved.cityCountryCode })
  }

  if (!authStore.isAuthenticated || !authStore.user?.id) return
  orderedPickupsLoading.value = true
  try {
    const { data } = await axios.get('/api/orders/recent-pickups')
    if (request !== recentHistoryRequest || key !== recentDeliveryStorageKey()) return
    orderedPickups.value = (data.pickups || []).map(normalizeRecentPickup).filter(Boolean).slice(0, 8)
  } catch {
    if (request === recentHistoryRequest && key === recentDeliveryStorageKey()) orderedPickupsError.value = 'Не удалось загрузить ПВЗ из заказов.'
  } finally {
    if (request === recentHistoryRequest) orderedPickupsLoading.value = false
  }
}

function changeDelivery() {
  pickupSearchRequest++
  pickupMapOpen.value = false
  selectedPickupPoint.value = null
  pickupPreviewPoint.value = null
  pickupHoursFilter.value = 'all'
  pickupResultsTruncated.value = false
  pickupGeoError.value = ''
  pickupFilter.value = ''
  pickupHouseFilter.value = ''
  pickupCombinedSearch.value = ''
  citySearch.value = ''
  courierAddress.value = ''
  addressInput.value = ''
  courierHousingType.value = 'apartment'
  courierApartment.value = ''
  courierEntrance.value = ''
  courierFloor.value = ''
  courierIntercom.value = ''
  courierDetailsError.value = ''
  courierAddressError.value = ''
  courierAddressHint.value = ''
  pickupSearchError.value = ''
  loadingPickup.value = false
  deliveryPrice.value = 0
  deliveryInfo.value = {}
  foundCityCountry.value = ''
  foundCityCountryCode.value = ''
  cartStore.setDeliveryPrice(0)
  cartStore.setDelivery({})
}

function setCourierHousingType(type) {
  courierHousingType.value = type === 'private_house' ? 'private_house' : 'apartment'
  courierDetailsError.value = ''

  if (courierHousingType.value === 'private_house') {
    courierApartment.value = ''
    courierEntrance.value = ''
    courierFloor.value = ''
    courierIntercom.value = ''
  }
}

function cleanCourierDetail(value) {
  return String(value || '')
    .replace(/[;,\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
}

function buildCourierAddress(baseAddress) {
  const normalizedBase = String(baseAddress || '').trim().replace(/[;,\s]+$/g, '')
  if (!normalizedBase) return normalizedBase
  if (courierHousingType.value === 'private_house') return `${normalizedBase}, частный дом`

  const details = [
    courierApartment.value ? `кв. ${cleanCourierDetail(courierApartment.value)}` : '',
    courierEntrance.value ? `подъезд ${cleanCourierDetail(courierEntrance.value)}` : '',
    courierFloor.value ? `этаж ${cleanCourierDetail(courierFloor.value)}` : '',
    courierIntercom.value ? `домофон ${cleanCourierDetail(courierIntercom.value)}` : ''
  ].filter(Boolean)

  return details.length ? `${normalizedBase}, ${details.join(', ')}` : normalizedBase
}

function handleCourierOptionClick(event) {
  if (!isCourierMinOrderBlocked.value) return
  event.preventDefault()
  validationErrors.value = [courierMinOrderError.value]
  focusAndScrollToField(pickupSectionRef)
}

const deliveryDrafts = new Map()
watch(deliveryType, (next, previous) => {
  deliveryDrafts.set(previous, {
    ...capturePickupSnapshot(), type: previous,
    courier: { address: courierAddress.value, input: addressInput.value, housing: courierHousingType.value,
      apartment: courierApartment.value, entrance: courierEntrance.value, floor: courierFloor.value, intercom: courierIntercom.value }
  })
}, { flush: 'sync' })

function onDeliveryTypeChange() {
  if (!ENABLE_PVZ && deliveryType.value === 'pvz') {
    deliveryType.value = 'courier'
  }
  if (deliveryType.value === 'courier' && isCourierMinOrderBlocked.value) {
    deliveryType.value = ENABLE_PVZ ? 'pvz' : 'self_pickup'
    validationErrors.value = [courierMinOrderError.value]
    focusAndScrollToField(pickupSectionRef)
    return
  }
  if (!SELF_PICKUP_AVAILABLE && deliveryType.value === 'self_pickup') {
    deliveryType.value = ENABLE_PVZ ? 'pvz' : 'courier'
  }
  const saved = deliveryDrafts.get(deliveryType.value)
  changeDelivery()
  if (saved) {
    pickupSnapshot = saved
    restorePickupSnapshot()
    courierAddress.value = saved.courier.address
    addressInput.value = saved.courier.input
    courierHousingType.value = saved.courier.housing
    courierApartment.value = saved.courier.apartment
    courierEntrance.value = saved.courier.entrance
    courierFloor.value = saved.courier.floor
    courierIntercom.value = saved.courier.intercom
  }
  if (deliveryType.value === 'self_pickup') selectSelfPickup()
}

async function searchCityAndPickup() {
  const city = citySuggestionQuery()
  const { street, house } = parsedPickupSearch.value
  citySuggestionsOpen.value = false
  if (!city || city.length < 2) {
    pickupSearchError.value = 'Введите название города — минимум 2 буквы.'
    return
  }
  citySearch.value = city
  const request = ++pickupSearchRequest
  pickupSearchError.value = ''
  loadingPickup.value = true
  pickupPoints.value = []
  pickupFilter.value = street
  pickupHouseFilter.value = house
  foundCityName.value = ''
  foundCityCode.value = ''
  foundCityCountry.value = ''
  foundCityCountryCode.value = ''
  
  try {
    let res = await deliveryApi.post('/find-city', { name: city })
    const fallback = parsedPickupSearch.value.city.trim()
    if ((!Array.isArray(res.data) || !res.data.length) && fallback !== city && fallback.length >= 2) res = await deliveryApi.post('/find-city', { name: fallback })
    if (request !== pickupSearchRequest || deliveryType.value !== 'pvz') return
    if (res.data && Array.isArray(res.data) && res.data.length > 0) {
      const match = unambiguousCity(city, res.data)
      if (!match) {
        citySuggestions.value = res.data.slice(0, 8)
        citySuggestionIndex.value = -1
        citySuggestionsOpen.value = true
        pickupSearchError.value = 'Найдено несколько городов. Выберите нужный из списка.'
        return
      }
      const { street, house } = selectedCityFilters(match)
      const normalized = normalizeRecentCity({ name: match.city, code: match.code, country: match.country || match.country_name, countryCode: match.country_code || match.countryCode })
      if (!normalized) throw new Error('City code missing')
      await loadPickupPointsForCity(normalized, { street, house }, request)
    } else {
      pickupSearchError.value = 'Город не найден. Проверьте название и попробуйте ещё раз.'
    }
  } catch (e) {
    console.error('City search error:', e)
    if (request === pickupSearchRequest) pickupSearchError.value = 'Не удалось загрузить ПВЗ. Попробуйте ещё раз.'
  } finally {
    if (request === pickupSearchRequest) loadingPickup.value = false
  }
}

async function loadPickupPointsForCity(city, filters = {}, request = ++pickupSearchRequest) {
  pickupMapOpen.value = isPickupPage.value
  pickupFilter.value = filters.street || ''
  pickupHouseFilter.value = filters.house || ''
  pickupPoints.value = []
  pickupPreviewPoint.value = null
  const { data } = await deliveryApi.get(`/pickup-points/city/${encodeURIComponent(city.code)}`)
  if (request !== pickupSearchRequest || deliveryType.value !== 'pvz') return
  foundCityName.value = city.name
  foundCityCode.value = city.code
  foundCityCountry.value = city.country
  foundCityCountryCode.value = city.countryCode
  pickupResultsTruncated.value = Boolean(data?.truncated)
  pickupPoints.value = (Array.isArray(data?.points) ? data.points : []).map(point => ({
    ...point,
    address: point.location?.address_full || point.location?.address || point.address_full || point.address || ''
  }))
  pickupSearchError.value = pickupPoints.value.length ? '' : 'В этом городе пока не нашлось доступных ПВЗ.'
  rememberRecentCity(city)
}

function previewPickupPoint(point) {
  pickupPreviewPoint.value = point
}

function selectPickupFromExplorer(point) {
  if (isPickupPage.value) { pickupPreviewPoint.value = point; return }
  selectedPickupPoint.value = point
  return onPickupSelect()
}

async function requestPickupLocation(onSuccess) {
  if (pickupGeoBusy.value) return
  const searchRequest = pickupSearchRequest
  pickupGeoError.value = ''
  if (window.isSecureContext === false || !navigator.geolocation) {
    pickupGeoError.value = 'Геопозиция недоступна. Откройте сайт по HTTPS и проверьте разрешение браузера или выберите ПВЗ вручную.'
    return
  }
  pickupGeoBusy.value = true
  let location
  try {
    location = await requestBrowserLocation(navigator.geolocation)
    pickupUserLocation.value = location
  } catch (error) {
    pickupGeoError.value = error?.code === 1
      ? 'Доступ к геопозиции запрещён. Разрешите его для сайта в настройках браузера или выберите ПВЗ вручную.'
      : error?.code === 'TIMEOUT' || error?.code === 3
        ? 'Браузер не ответил на запрос геопозиции. Проверьте разрешение и службы геолокации или выберите ПВЗ вручную.'
        : 'Не удалось определить местоположение. Проверьте разрешение браузера или выберите ПВЗ вручную.'
  } finally {
    pickupGeoBusy.value = false
  }
  if (location && searchRequest === pickupSearchRequest && deliveryType.value === 'pvz' && !selectedPickupPoint.value) {
    await onSuccess(location)
  }
}

function focusMyLocation() {
  requestPickupLocation(() => {
    pickupUserFocusCounter.value++
  })
}

function findNearestPickup() {
  requestPickupLocation(async location => {
    pickupFilter.value = ''
    pickupHouseFilter.value = ''
    pickupHoursFilter.value = 'all'
    const nearest = pickupPoints.value
      .filter(point => pickupCoordinates(point))
      .sort((a, b) => distanceKm(location, pickupCoordinates(a)) - distanceKm(location, pickupCoordinates(b)))[0]
    if (!nearest) {
      pickupGeoError.value = 'У ПВЗ этого города нет координат. Выберите пункт в списке.'
      return
    }
    pickupPreviewPoint.value = nearest
    const distance = distanceKm(location, pickupCoordinates(nearest))
    pickupMapFocusCounter.value++
    if (distance > 50) {
      pickupGeoError.value = 'Вы далеко от выбранного города. На карте показано ваше местоположение; найдите свой город в поиске выше.'
      return
    }
    await selectPickupFromExplorer(nearest)
  })
}

async function selectRecentCity(city) {
  const request = ++pickupSearchRequest
  pickupCombinedSearch.value = city.name
  pickupSearchError.value = ''
  loadingPickup.value = true
  try {
    await loadPickupPointsForCity(city, {}, request)
  } catch (error) {
    console.error('Recent city pickup search error:', error)
    if (request === pickupSearchRequest) pickupSearchError.value = 'Не удалось загрузить ПВЗ. Попробуйте ещё раз.'
  } finally {
    if (request === pickupSearchRequest) loadingPickup.value = false
  }
}

async function selectRecentPickup(choice) {
  if (recentPickupLoadingCode.value) return
  const request = ++pickupSearchRequest
  recentPickupLoadingCode.value = choice.code
  pickupSearchError.value = ''
  try {
    const { data: point } = await deliveryApi.get(`/pickup-point/${encodeURIComponent(choice.code)}`)
    if (request !== pickupSearchRequest || deliveryType.value !== 'pvz') return
    if (!point?.code) throw new Error('Pickup point unavailable')
    const city = normalizeRecentCity({
      name: point.location?.city || choice.city,
      code: point.location?.city_code || point.location?.cityCode || point.city_code || point.cityCode || choice.cityCode,
      country: point.location?.country || choice.country,
      countryCode: point.location?.country_code || choice.countryCode
    })
    if (!city) throw new Error('Pickup point city unavailable')
    foundCityName.value = city.name
    foundCityCode.value = city.code
    foundCityCountry.value = city.country
    foundCityCountryCode.value = city.countryCode
    clearTimeout(citySuggestionTimer)
    citySuggestionRequest++
    citySuggestionsOpen.value = false
    citySuggestionsLoading.value = false
    citySuggestions.value = []
    if (pickupCombinedSearch.value !== city.name) skipSuggestionInput = city.name
    pickupCombinedSearch.value = city.name
    pickupFilter.value = ''
    pickupHouseFilter.value = ''
    pickupHoursFilter.value = 'all'
    showOnlyFavoritePickups.value = false
    const recentPoint = {
      ...point,
      code: point.code,
      name: point.name || choice.name,
      address: point.location?.address_full || point.location?.address || point.address_full || point.address || choice.address,
      work_time: point.work_time || ''
    }
    if (isPickupPage.value) {
      pickupPoints.value = [recentPoint, ...pickupPoints.value.filter(p => p.code !== recentPoint.code)]
      pickupPreviewPoint.value = recentPoint
    } else { selectedPickupPoint.value = recentPoint; await onPickupSelect() }
  } catch (error) {
    console.error('Recent pickup selection error:', error)
    if (request === pickupSearchRequest) pickupSearchError.value = 'Этот ПВЗ сейчас недоступен. Найдите другой пункт ниже.'
  } finally {
    if (request === pickupSearchRequest) recentPickupLoadingCode.value = ''
  }
}

async function onPickupSelect() {
  const wizardQuoteAtRequest = wizardCurrentQuoteKey.value
  if (!selectedPickupPoint.value || !foundCityCode.value) return false
  const selectedCode = selectedPickupPoint.value.code
  const selectedCityCode = foundCityCode.value
  const selectionStillCurrent = () => deliveryType.value === 'pvz' && selectedPickupPoint.value?.code === selectedCode && foundCityCode.value === selectedCityCode
  loadingDelivery.value = true
  try {
    const safeWeight = Math.max(1, parseInt(checkoutShippingWeight.value) || 0)
    const res = await deliveryApi.post('/calculate-by-tariff', {
      tariff_code: 136, // PVZ tariff
      from_code: 44,
      to_code: selectedCityCode,
      to_location: {
        code: foundCityCode.value,
        city: foundCityName.value,
        country: foundCityCountry.value,
        country_code: foundCityCountryCode.value
      },
      weight: safeWeight,
      declared_value: Math.max(0, cartStore.total - userPointsToUse.value - promoDiscountPreview.value - offers.value.discount)
    })
    
    if (!selectionStillCurrent() || wizardQuoteAtRequest !== wizardCurrentQuoteKey.value) return false
    // Handle both response formats (total_sum or total_price)
    const price = Number(res.data?.total_sum || res.data?.total_price || res.data?.delivery_sum)
    if (Number.isFinite(price) && price > 0) {
      deliveryPrice.value = price
      deliveryInfo.value = {
        period_min: res.data.period_min,
        period_max: res.data.period_max,
        delivery_date_min: res.data.delivery_date_range?.min,
        delivery_date_max: res.data.delivery_date_range?.max,
        base_delivery_sum: Number(res.data.base_delivery_sum || 0),
        insurance_sum: Number(res.data.insurance_sum || 0),
        insurance_rate: Number(res.data.insurance_rate || 0),
        selected_tariff_code: res.data.selected_tariff_code || res.data.tariff_code || null,
        selected_tariff_name: res.data.selected_tariff_name || res.data.tariff_name || null,
        tariff_overridden: Boolean(res.data.tariff_overridden)
      }
      cartStore.setDeliveryPrice(price)
      cartStore.setDelivery({
        type: 'pvz',
        city: foundCityName.value,
        cityCode: foundCityCode.value,
        cityCountry: foundCityCountry.value,
        cityCountryCode: foundCityCountryCode.value,
        pickupPoint: selectedPickupPoint.value,
        deliveryPrice: price,
        deliveryInfo: deliveryInfo.value
      })
      pickupSearchError.value = ''
      wizardDeliveryQuote.value = wizardQuoteAtRequest
      rememberRecentCity({ name: foundCityName.value, code: foundCityCode.value, country: foundCityCountry.value, countryCode: foundCityCountryCode.value })
      rememberRecentPickup({ ...selectedPickupPoint.value, city: foundCityName.value, cityCode: foundCityCode.value, country: foundCityCountry.value, countryCode: foundCityCountryCode.value })
      return true
    }
    throw new Error('Delivery price unavailable')
  } catch (e) {
    console.error('Delivery calculation error:', e)
    if (!selectionStillCurrent()) return false
    deliveryPrice.value = 0
    deliveryInfo.value = {}
    cartStore.setDeliveryPrice(0)
    cartStore.setDelivery({})
    selectedPickupPoint.value = null
    pickupSearchError.value = 'Не удалось рассчитать доставку до ПВЗ. Выберите пункт ещё раз или попробуйте позже.'
    return false
  } finally {
    loadingDelivery.value = false
  }
}

async function validateCourierAddress(address) {
  const normalizedAddress = String(address || '').trim()
  if (!normalizedAddress) {
    courierAddressError.value = 'Укажите адрес доставки'
    return null
  }

  courierAddressError.value = ''
  courierAddressHint.value = ''
  validatingCourierAddress.value = true

  try {
    const { data } = await deliveryApi.post('/validate-courier-address', {
      address: normalizedAddress
    })

    if (!data?.valid) {
      courierAddressError.value = data?.message || data?.error || 'Адрес не прошёл проверку'
      return null
    }

    return data
  } catch (error) {
    courierAddressError.value =
      error.response?.data?.message ||
      error.response?.data?.error ||
      'Не удалось проверить адрес через Яндекс. Попробуйте ещё раз.'
    return null
  } finally {
    validatingCourierAddress.value = false
  }
}

async function selectCourierDelivery() {
  if (isCourierMinOrderBlocked.value) {
    validationErrors.value = [courierMinOrderError.value]
    focusAndScrollToField(pickupSectionRef)
    return
  }

  const normalizedAddress = String(addressInput.value || '').trim()
  if (!normalizedAddress) return

  if (courierHousingType.value === 'apartment' && !String(courierApartment.value || '').trim()) {
    courierDetailsError.value = 'Укажите номер квартиры'
    focusAndScrollToField(courierApartmentInputRef)
    return
  }
  courierDetailsError.value = ''

  const validation = await validateCourierAddress(normalizedAddress)
  if (!validation) return

  foundCityName.value = INTERNAL_COURIER_CITY
  foundCityCode.value = INTERNAL_COURIER_CITY_CODE
  const validatedBaseAddress = validation.normalizedAddress || normalizedAddress
  addressInput.value = validatedBaseAddress
  courierAddress.value = buildCourierAddress(validatedBaseAddress)
  courierAddressHint.value = 'Адрес проверен через Яндекс'
  deliveryPrice.value = INTERNAL_COURIER_PRICE
  deliveryInfo.value = {
    period_min: 1,
    period_max: 2
  }
  cartStore.setDeliveryPrice(INTERNAL_COURIER_PRICE)
  cartStore.setDelivery({
    type: 'courier',
    city: INTERNAL_COURIER_CITY,
    cityCode: INTERNAL_COURIER_CITY_CODE,
    courierAddress: courierAddress.value,
    courierBaseAddress: addressInput.value,
    courierHousingType: courierHousingType.value,
    courierApartment: courierApartment.value,
    courierEntrance: courierEntrance.value,
    courierFloor: courierFloor.value,
    courierIntercom: courierIntercom.value,
    deliveryPrice: INTERNAL_COURIER_PRICE,
    deliveryInfo: deliveryInfo.value
  })
}

function selectSelfPickup() {
  if (!SELF_PICKUP_AVAILABLE) return

  foundCityName.value = SELF_PICKUP_CITY
  foundCityCode.value = ''
  deliveryPrice.value = SELF_PICKUP_PRICE
  deliveryInfo.value = {
    period_min: 0,
    period_max: 0
  }
  cartStore.setDeliveryPrice(SELF_PICKUP_PRICE)
  cartStore.setDelivery({
    type: 'self_pickup',
    city: SELF_PICKUP_CITY,
    pickupPoint: null,
    pickupPointName: SELF_PICKUP_ADDRESS,
    deliveryPrice: SELF_PICKUP_PRICE,
    deliveryInfo: deliveryInfo.value
  })
}

function clearCheckoutRequestGuard() {
  try {
    sessionStorage.removeItem(CHECKOUT_REQUEST_KEY)
  } catch {
    // ignore storage errors
  }
}

function refreshPendingUnpaidOrder() {
  pendingUnpaidOrder.value = getPendingUnpaidOrder()
}

function persistPendingUnpaidOrder({ orderId, amount, clientRequestId, paymentUrl = '' }) {
  if (!orderId || amount <= 0) return

  savePendingUnpaidOrder({
    orderId,
    amount,
    clientRequestId,
    paymentUrl,
    itemsCount: cartStore.count,
    customerEmail: customer.value.email,
    customerPhone: customer.value.phone
  })
  refreshPendingUnpaidOrder()
}

function forgetPendingUnpaidOrder() {
  clearPendingUnpaidOrder()
  clearCheckoutRequestGuard()
  pendingPaymentError.value = ''
  showCheckoutSupportNotice.value = false
  pendingUnpaidOrder.value = null
}

async function continuePendingOrderPayment() {
  const pendingOrder = pendingUnpaidOrder.value
  if (!pendingOrder?.orderId) return

  if (!authStore.isAuthenticated) {
    showLoginModal.value = true
    pendingPaymentError.value = 'Войдите в аккаунт, чтобы продолжить оплату сохранённого заказа.'
    return
  }

  continuingPendingOrder.value = true
  paymentRedirecting.value = true
  pendingPaymentError.value = ''
  showCheckoutSupportNotice.value = false

  try {
    const { data } = await axios.post(`/api/payment/create-for-order/${pendingOrder.orderId}`, {
      description: `Оплата заказа #${pendingOrder.orderId}`
    })

    if (data?.success && data?.paymentUrl) {
      window.location.href = data.paymentUrl
      return
    }

    if (data?.alreadyPaid) {
      clearPendingUnpaidOrder(pendingOrder.orderId)
      clearCheckoutRequestGuard()
      router.push({ path: '/order-success', query: { orderId: pendingOrder.orderId } })
      return
    }

    pendingPaymentError.value = data?.error || 'Не удалось открыть оплату. Попробуйте ещё раз.'
    paymentRedirecting.value = false
    showCheckoutSupport()
  } catch (error) {
    pendingPaymentError.value = error.response?.data?.error || 'Не удалось открыть оплату. Попробуйте ещё раз.'
    paymentRedirecting.value = false
    showCheckoutSupport()
  } finally {
    if (!paymentRedirecting.value) {
      continuingPendingOrder.value = false
    }
  }
}

function getOrCreateCheckoutRequestId(signature) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(CHECKOUT_REQUEST_KEY) || 'null')
    if (stored && stored.signature === signature && stored.requestId) {
      return stored.requestId
    }
  } catch {
    // ignore broken storage payload
  }

  const requestId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `req_${Date.now()}_${Math.random().toString(16).slice(2)}`

  try {
    sessionStorage.setItem(CHECKOUT_REQUEST_KEY, JSON.stringify({ signature, requestId }))
  } catch {
    // ignore storage errors
  }

  return requestId
}

function buildCheckoutSignature(orderData) {
  return JSON.stringify({
    items: orderData.items,
    customerName: orderData.customerName,
    customerEmail: orderData.customerEmail,
    customerPhone: orderData.customerPhone,
    shippingAddress: orderData.shippingAddress,
    notes: orderData.notes,
    paymentMethod: orderData.paymentMethod,
    delivery: orderData.delivery,
    promoCode: orderData.promoCode || '',
    partnerBonusAmount: orderData.partnerBonusAmount || 0,
    userPointsAmount: orderData.userPointsAmount || 0,
    attribution: orderData.attribution || {}
  })
}

const sitePaidDeliveryPrice = computed(() => {
  return deliveryType.value === 'pvz' ? 0 : deliveryPrice.value
})

const totalWithDelivery = computed(() => {
  return cartStore.total + sitePaidDeliveryPrice.value
})

// Customer points are applied independently of the coupon, so changing one
// cannot feed back into the other's maximum and silently alter the input.
const userPointsMaxSpendable = computed(() => Math.max(0, Math.floor(totalWithDelivery.value)))
const userPointsToUse = computed(() => Math.min(
  Math.max(0, Math.floor(Number(appliedUserPointsAmount.value) || 0)),
  Math.max(0, Math.floor(Number(userPointsBalance.value) || 0)),
  userPointsMaxSpendable.value
))

const totalWithPromo = computed(() => {
  return Math.round(Math.max(0, totalWithDelivery.value - userPointsToUse.value - promoDiscountPreview.value) * 100) / 100
})

const partnerBonusToUse = computed(() => {
  if (!hasPartnerBalanceAccess.value) return 0
  const requested = Math.max(0, Number(partnerBonusAmount.value) || 0)
  const maxAllowed = Math.min(
    Math.max(0, Number(partnerBalanceAvailable.value || 0)),
    totalWithPromo.value
  )
  return Math.round(Math.min(requested, maxAllowed) * 100) / 100
})

const totalAfterPartnerBonus = computed(() => {
  return Math.round(Math.max(0, totalWithPromo.value - partnerBonusToUse.value - offers.value.discount) * 100) / 100
})

const totalAfterUserPoints = computed(() => totalAfterPartnerBonus.value)

const isFormValid = computed(() => {
  if (isOrderAdditionMode.value) {
    return Boolean(additionOrder.value?.id) && cartStore.items.length > 0
  }

  const hasContact = customer.value.name && normalizedCustomerPhone.value && customer.value.email && !isEmailInvalid.value
  const hasDelivery = ENABLE_CDEK
    ? (deliveryType.value === 'pvz' ? selectedPickupPoint.value : (deliveryType.value === 'courier' ? courierAddress.value : true))
    : true
  const hasAllConsents =
    consents.value.acceptOffer &&
    consents.value.acceptPrivacy &&
    consents.value.acceptResearchTerms
  return hasContact && hasDelivery && hasAllConsents && !(deliveryType.value === 'courier' && isCourierMinOrderBlocked.value)
})

function getValidationErrors() {
  const errors = []

  if (isOrderAdditionMode.value) {
    if (!additionOrder.value?.id) {
      errors.push('Не удалось загрузить текущий заказ для дозаказа')
    }
    if (!cartStore.items.length) {
      errors.push('Добавьте хотя бы один новый товар для дозаказа')
    }
    return errors
  }

  if (!String(customer.value.name || '').trim()) {
    errors.push('Укажите имя')
  }
  if (!String(customer.value.phone || '').trim()) {
    errors.push('Укажите телефон')
  } else if (!normalizeRussianPhone(customer.value.phone)) {
    errors.push('Укажите телефон в формате +7 999 999-99-99')
  }
  if (!String(customer.value.email || '').trim()) {
    errors.push('Укажите email')
  } else if (isEmailInvalid.value) {
    errors.push('Укажите корректный email для чека')
  }

  if (ENABLE_CDEK) {
    if (deliveryType.value === 'pvz' && !selectedPickupPoint.value) {
      errors.push('Выберите пункт выдачи СДЭК')
    }
    if (deliveryType.value === 'courier' && !String(courierAddress.value || '').trim()) {
      errors.push('Укажите адрес для курьерской доставки по Москве')
    }
    if (deliveryType.value === 'courier' && isCourierMinOrderBlocked.value) {
      errors.push(courierMinOrderError.value)
    }
    if (isCourierApartmentMissing.value) {
      errors.push('Укажите номер квартиры')
    }
  }

  if (!consents.value.acceptOffer) {
    errors.push('Подтвердите согласие с условиями Оферты')
  }
  if (!consents.value.acceptPrivacy) {
    errors.push('Подтвердите согласие с Политикой конфиденциальности')
  }
  if (!consents.value.acceptResearchTerms) {
    errors.push('Подтвердите согласие с условиями исследовательского использования')
  }

  return errors
}

function focusAndScrollToField(elementRef) {
  const el = elementRef?.value
  if (!el) return
  if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  setTimeout(() => {
    if (typeof el.focus === 'function') {
      el.focus()
    }
  }, 120)
}

function scrollToFirstInvalidField() {
  if (serverFieldError.value) {
    const refs = { customerName: nameInputRef, customerPhone: phoneInputRef, customerEmail: emailInputRef, shippingAddress: courierAddressInputRef }
    if (refs[serverFieldError.value]) {
      focusAndScrollToField(refs[serverFieldError.value])
      return
    }
  }
  if (courierDetailsError.value && courierApartmentInputRef.value) {
    focusAndScrollToField(courierApartmentInputRef)
    return
  }
  if (courierAddressError.value && courierAddressInputRef.value) {
    focusAndScrollToField(courierAddressInputRef)
    return
  }
  if (isNameMissing.value) {
    focusAndScrollToField(nameInputRef)
    return
  }
  if (isPhoneMissing.value || isPhoneInvalid.value) {
    focusAndScrollToField(phoneInputRef)
    return
  }
  if (isEmailMissing.value) {
    focusAndScrollToField(emailInputRef)
    return
  }
  if (isDeliveryMissing.value) {
    if (deliveryType.value === 'courier' && courierAddressInputRef.value) {
      if (isCourierApartmentMissing.value && courierApartmentInputRef.value) {
        focusAndScrollToField(courierApartmentInputRef)
        return
      }
      focusAndScrollToField(courierAddressInputRef)
      return
    }
    focusAndScrollToField(pickupSectionRef)
    return
  }
  if (deliveryType.value === 'courier' && isCourierMinOrderBlocked.value) {
    focusAndScrollToField(pickupSectionRef)
    return
  }
  if (hasConsentErrors.value) {
    focusAndScrollToField(consentsSectionRef)
  }
}

function showCheckoutSupport() {
  showCheckoutSupportNotice.value = true
}

function formatSupportMoney(value) {
  return `${Math.max(0, Number(value) || 0).toLocaleString('ru-RU')} ₽`
}

function getCheckoutSupportDeliveryText() {
  if (deliveryType.value === 'pvz') {
    const price = Number(deliveryPrice.value || 0)
    const lines = [
      `Способ доставки: СДЭК, ${deliveryTariffLabel.value}`,
      price > 0
        ? `Стоимость доставки: ${formatSupportMoney(price)} (оплата напрямую СДЭК при получении)`
        : 'Стоимость доставки: оплата напрямую СДЭК при получении'
    ]

    if (selectedPickupPoint.value) {
      lines.push(`ПВЗ: ${selectedPickupPoint.value.code || ''} ${selectedPickupPoint.value.name || ''}`.trim())
      lines.push(`Адрес ПВЗ: ${selectedPickupPoint.value.address || 'не выбран'}`)
    } else {
      lines.push('ПВЗ: не выбран')
    }

    if (foundCityName.value) {
      lines.push(`Город: ${foundCityName.value}`)
    }

    return lines
  }

  if (deliveryType.value === 'courier') {
    return [
      'Способ доставки: Курьер по Москве',
      `Стоимость доставки: ${formatSupportMoney(INTERNAL_COURIER_PRICE)}`,
      `Адрес: ${courierAddress.value || addressInput.value || 'не указан'}`
    ]
  }

  return [
    'Способ доставки: Самовывоз',
    `Адрес самовывоза: ${SELF_PICKUP_ADDRESS}`
  ]
}

function buildCheckoutSupportText() {
  const items = cartStore.items.map((item, index) => {
    const title = item.title || item.name || 'Товар'
    const dosage = item.selectedDosage ? ` (${item.selectedDosage})` : ''
    const quantity = Math.max(1, Number(item.quantity) || 1)
    const price = Math.max(0, Number(item.price) || 0)
    return `${index + 1}. ${title}${dosage} — ${quantity} шт. x ${formatSupportMoney(price)} = ${formatSupportMoney(price * quantity)}`
  })

  const lines = [
    'Здравствуйте! Возникла проблема с оформлением заказа на сайте Angel Wings.',
    'Помогите, пожалуйста, оформить заказ вручную.',
    '',
    'Товары:',
    ...(items.length ? items : ['Корзина пустая']),
    '',
    `Сумма товаров: ${formatSupportMoney(cartStore.total)}`
  ]

  if (promoCodeNormalized.value) {
    lines.push(`Промокод: ${promoCodeNormalized.value}`)
  }

  if (promoDiscountPreview.value > 0) {
    lines.push(`Скидка по промокоду: ${formatSupportMoney(promoDiscountPreview.value)}`)
  }

  if (partnerBonusToUse.value > 0) {
    lines.push(`Списано баллов партнера: ${formatSupportMoney(partnerBonusToUse.value)}`)
  }

  if (userPointsToUse.value > 0) {
    lines.push(`Списано пользовательских баллов: ${formatSupportMoney(userPointsToUse.value)}`)
  }

  lines.push(`Итого к оплате на сайте: ${formatSupportMoney(visibleTotal.value)}`)
  lines.push('')
  lines.push(...getCheckoutSupportDeliveryText())
  lines.push('')
  lines.push('Контакты клиента:')
  lines.push(`Имя: ${customer.value.name || 'не указано'}`)
  lines.push(`Телефон: ${normalizedCustomerPhone.value || customer.value.phone || 'не указан'}`)
  lines.push(`Email: ${customer.value.email || 'не указан'}`)

  if (String(customer.value.comment || '').trim()) {
    lines.push('')
    lines.push(`Комментарий: ${customer.value.comment.trim()}`)
  }

  return lines.join('\n')
}

function fallbackCopyToClipboard(text) {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

async function copyCheckoutSupportText() {
  const text = buildCheckoutSupportText()

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      fallbackCopyToClipboard(text)
    }

    supportCartCopyStatus.value = 'copied'
    if (supportCartCopyTimer) clearTimeout(supportCartCopyTimer)
    supportCartCopyTimer = setTimeout(() => {
      supportCartCopyStatus.value = 'idle'
    }, 2200)
  } catch (error) {
    fallbackCopyToClipboard(text)
    supportCartCopyStatus.value = 'copied'
  }
}

async function placeOrder() {
  if (isCheckoutPreview) return
  showCheckoutSupportNotice.value = false
  serverFieldError.value = null

  if (!isOrderAdditionMode.value && pendingUnpaidOrder.value?.orderId) {
    await continuePendingOrderPayment()
    return
  }

  try {
    const { changes, problems } = await cartStore.refreshPrices()
    if (changes.length || problems.length) {
      priceUpdateNotice.value = [...changes, ...problems].join('. ')
      orderError.value = `Корзина обновлена. ${priceUpdateNotice.value}. Проверьте товары и повторите оформление.`
      if (!isOrderAdditionMode.value) { wizardCartReviewed.value = false; revealWizardError(1) }
      return
    }
  } catch {
    orderError.value = 'Не удалось проверить актуальные цены товаров. Попробуйте ещё раз.'
    return
  }

  const itemWithoutDosage = cartStore.items.find(requiresDosageSelection)
  if (itemWithoutDosage) {
    orderError.value = `Выберите существующую дозировку товара «${itemWithoutDosage.title}» в корзине`
    return
  }

  if (!isFormValid.value) {
    validationErrors.value = getValidationErrors()
    scrollToFirstInvalidField()
    return
  }
  validationErrors.value = []
  
  // Check if user is authenticated
  if (!authStore.isAuthenticated) {
    showLoginModal.value = true
    return
  }

  const orderPhone = normalizedCustomerPhone.value
  if (!orderPhone) {
    validationErrors.value = ['Укажите телефон в формате +7 999 999-99-99']
    scrollToFirstInvalidField()
    return
  }
  customer.value.phone = orderPhone
  
  ordering.value = true
  try {
    if (isOrderAdditionMode.value) {
      const quote = additionQuote.value || await previewOrderAddition()
      if (!quote) {
        ordering.value = false
        return
      }

      const { data } = await axios.post(`/api/orders/${additionOrder.value.id}/add-items`, {
        items: getAdditionPayloadItems()
      })

      lastOrderId.value = additionOrder.value.id
      const paymentAmount = Math.max(0, Number(data?.meta?.paymentAmount || 0))

      if (data?.meta?.requiresOnlinePayment && paymentAmount > 0) {
        paymentRedirecting.value = true
        const paymentResponse = await axios.post('/api/payment/create', {
          orderId: additionOrder.value.id,
          amount: paymentAmount,
          description: `Доплата по заказу #${additionOrder.value.id}`
        })

        if (paymentResponse.data.success && paymentResponse.data.paymentUrl) {
          clearCheckoutRequestGuard()
          cartStore.clear()
          clearOrderAdditionContext()
          window.location.href = paymentResponse.data.paymentUrl
          return
        }
        if (paymentResponse.data.alreadyPaid) {
          const paidOrderId = additionOrder.value.id
          clearCheckoutRequestGuard()
          cartStore.clear()
          clearOrderAdditionContext()
          router.push({ path: '/order-success', query: { orderId: paidOrderId } })
          return
        }

        paymentRedirecting.value = false
      }

      clearCheckoutRequestGuard()
      cartStore.clear()
      clearOrderAdditionContext()
      completedOrderAddition.value = true
      orderComplete.value = true
      setTimeout(() => {
        orderComplete.value = false
      }, 10000)
      return
    }

    if (deliveryType.value === 'courier') {
      if (courierHousingType.value === 'apartment' && !String(courierApartment.value || '').trim()) {
        courierDetailsError.value = 'Укажите номер квартиры'
        validationErrors.value = [courierDetailsError.value]
        scrollToFirstInvalidField()
        ordering.value = false
        return
      }

      const validation = await validateCourierAddress(addressInput.value || courierAddress.value)
      if (!validation) {
        validationErrors.value = [courierAddressError.value || 'Проверьте адрес курьерской доставки']
        scrollToFirstInvalidField()
        ordering.value = false
        return
      }

      const validatedBaseAddress = validation.normalizedAddress || addressInput.value || courierAddress.value
      addressInput.value = validatedBaseAddress
      courierAddress.value = buildCourierAddress(validatedBaseAddress)
    }

    if (promoCodeNormalized.value) {
      const promoValidation = await validatePromoCode({ silent: true })
      if (!promoValidation.valid) {
        orderError.value = promoValidation.message || 'Промокод не прошёл проверку'
        ordering.value = false
        return
      }
    }

    if (consents.value.rememberContacts) {
      localStorage.setItem('peptidi_guest_contacts', JSON.stringify({
        name: customer.value.name,
        phone: orderPhone,
        email: customer.value.email
      }))
    } else {
      localStorage.removeItem('peptidi_guest_contacts')
    }

    const deliveryData = { price: 0, city: '' }
    if (deliveryType.value === 'pvz') {
      deliveryData.price = deliveryPrice.value
      deliveryData.city = foundCityName.value
      deliveryData.type = 'pvz_cdek'
      deliveryData.tariff_code = Number(deliveryInfo.value.selected_tariff_code || deliveryInfo.value.tariff_code || 136)
      deliveryData.tariff_name = deliveryInfo.value.selected_tariff_name || deliveryInfo.value.tariff_name || 'Экспресс лайт склад-склад'
      deliveryData.city_country = foundCityCountry.value
      deliveryData.city_country_code = foundCityCountryCode.value
      deliveryData.pickup_point = selectedPickupPoint.value.code
      deliveryData.pickup_point_name = selectedPickupPoint.value.name
      deliveryData.address = selectedPickupPoint.value.address
      deliveryData.base_price = Number(deliveryInfo.value.base_delivery_sum || deliveryPrice.value)
      deliveryData.insurance_price = Number(deliveryInfo.value.insurance_sum || 0)
      deliveryData.insurance_rate = Number(deliveryInfo.value.insurance_rate || 0.0075)
    } else if (deliveryType.value === 'courier') {
      deliveryData.price = INTERNAL_COURIER_PRICE
      deliveryData.city = INTERNAL_COURIER_CITY
      deliveryData.type = 'courier_internal_moscow'
      deliveryData.tariff_name = 'Курьер по Москве (внутренняя доставка)'
      deliveryData.address = courierAddress.value
    } else {
      deliveryData.price = SELF_PICKUP_PRICE
      deliveryData.city = SELF_PICKUP_CITY
      deliveryData.type = 'self_pickup'
      deliveryData.tariff_name = 'Самовывоз'
      deliveryData.pickup_point = null
      deliveryData.pickup_point_name = SELF_PICKUP_ADDRESS
      deliveryData.address = SELF_PICKUP_ADDRESS
    }
    
    const orderData = {
      expectedOffers: expectedOffers.value,
      items: cartStore.items.map(item => ({
        productId: item.id,
        quantity: item.quantity,
        selectedDosage: item.selectedDosage || null,
        expectedPrice: Number(item.price)
      })),
      customerName: customer.value.name,
      customerEmail: customer.value.email,
      customerPhone: orderPhone,
      shippingAddress: deliveryType.value === 'courier'
        ? courierAddress.value
        : (deliveryType.value === 'self_pickup' ? SELF_PICKUP_ADDRESS : (selectedPickupPoint.value?.address || null)),
      notes: customer.value.comment,
      paymentMethod: deliveryType.value === 'courier' ? paymentMethod.value : 'online',
      marketingConsent: consents.value.acceptMarketing,
      delivery: deliveryData,
      attribution: getStoredAttribution()
    }

    if (partnerBonusToUse.value > 0) {
      orderData.partnerBonusAmount = partnerBonusToUse.value
    }

    if (userPointsToUse.value > 0) {
      orderData.userPointsAmount = userPointsToUse.value
    }

    const normalizedPromoCode = String(promoCode.value || '').trim().toUpperCase()
    if (normalizedPromoCode) {
      orderData.promoCode = normalizedPromoCode
    }
    
    if (authStore.isAuthenticated && authStore.user?.id) {
      orderData.userId = authStore.user.id
    }

    const checkoutSignature = buildCheckoutSignature(orderData)
    orderData.clientRequestId = getOrCreateCheckoutRequestId(checkoutSignature)

    const { data } = await axios.post('/api/orders', orderData)
    lastOrderId.value = data.order?.id
    const createdOrderTotal = Number(data?.order?.total ?? totalAfterPartnerBonus.value)
    if (lastOrderId.value && createdOrderTotal > 0) {
      persistPendingUnpaidOrder({
        orderId: lastOrderId.value,
        amount: createdOrderTotal,
        clientRequestId: orderData.clientRequestId
      })
    }

    if (data?.meta?.duplicate && lastOrderId.value) {
      const duplicatePaymentStatus = String(data?.order?.paymentStatus || '').toUpperCase()

      if (duplicatePaymentStatus === 'PAID') {
        clearPendingUnpaidOrder(lastOrderId.value)
        clearCheckoutRequestGuard()
        cartStore.clear()
        router.push({ path: '/order-success', query: { orderId: lastOrderId.value } })
        return
      }

      if (createdOrderTotal > 0) {
        paymentRedirecting.value = true
        await continuePendingOrderPayment()
        return
      }
    }

    const purchasePayload = createPendingPurchasePayload(data?.order, cartStore.items, {
      revenue: createdOrderTotal,
      shipping: sitePaidDeliveryPrice.value,
      coupon: normalizedPromoCode
    })
    const actualPartnerBonusUsed = Math.max(0, Number(data?.meta?.partnerBonusUsed || 0))
    const actualUserPointsUsed = Math.max(0, Number(data?.meta?.userPointsUsed || 0))
    if (actualPartnerBonusUsed > 0) {
      partnerBalanceAvailable.value = Math.max(0, partnerBalanceAvailable.value - actualPartnerBonusUsed)
      partnerBonusAmount.value = ''
    }
    if (actualUserPointsUsed > 0) {
      userPointsBalance.value = Math.max(0, userPointsBalance.value - actualUserPointsUsed)
      userPointsAmount.value = ''
      authStore.user = {
        ...authStore.user,
        pointsBalance: userPointsBalance.value
      }
      localStorage.setItem('peptidi_user', JSON.stringify(authStore.user))
    }
    if (data?.meta?.partnerNotice) {
      alert(data.meta.partnerNotice)
    }
    
    if (deliveryType.value === 'courier' && paymentMethod.value === 'cash_on_delivery') {
      pushPurchase(purchasePayload)
      clearCheckoutRequestGuard()
      cartStore.clear()
      orderComplete.value = true
      setTimeout(() => {
        orderComplete.value = false
      }, 10000)
      return
    }

    if (createdOrderTotal <= 0) {
      pushPurchase(purchasePayload)
      clearCheckoutRequestGuard()
      cartStore.clear()
      orderComplete.value = true
      setTimeout(() => {
        orderComplete.value = false
      }, 10000)
      return
    }

    // Create Tochka payment link
    try {
      paymentRedirecting.value = true
      const paymentResponse = await axios.post('/api/payment/create', {
        orderId: lastOrderId.value,
        amount: createdOrderTotal,
        description: `Оплата заказа #${lastOrderId.value}`
      })

      if (paymentResponse.data.success && paymentResponse.data.paymentUrl) {
        savePendingPurchase(purchasePayload)
        persistPendingUnpaidOrder({
          orderId: lastOrderId.value,
          amount: createdOrderTotal,
          clientRequestId: orderData.clientRequestId,
          paymentUrl: paymentResponse.data.paymentUrl
        })
        // Redirect to Tochka payment page
        window.location.href = paymentResponse.data.paymentUrl
        return // Don't clear cart - user will return from payment
      }
      if (paymentResponse.data.alreadyPaid) {
        clearPendingUnpaidOrder(lastOrderId.value)
        clearCheckoutRequestGuard()
        cartStore.clear()
        router.push({ path: '/order-success', query: { orderId: lastOrderId.value } })
        return
      }

      paymentRedirecting.value = false
    } catch (e) {
      console.error('Payment creation error:', e)
      // Payment failed but order was created - show warning
      persistPendingUnpaidOrder({
        orderId: lastOrderId.value,
        amount: createdOrderTotal,
        clientRequestId: orderData.clientRequestId
      })
      orderError.value = 'Заказ создан, но не удалось открыть оплату. Закройте это окно и нажмите «Оплатить заказ» в корзине.'
      showCheckoutSupport()
      paymentRedirecting.value = false
      ordering.value = false
      return
    }
    
    // If we get here without redirect, something unexpected happened
    pushPurchase(purchasePayload)
    clearCheckoutRequestGuard()
    cartStore.clear()
    orderComplete.value = true
    setTimeout(() => {
      orderComplete.value = false
    }, 10000)
  } catch (e) {
    refreshGift()
    const responseError = e.response?.data
    if (['customerName', 'customerPhone', 'customerEmail', 'shippingAddress'].includes(responseError?.field)) {
      serverFieldError.value = responseError.field
      if (responseError.field === 'shippingAddress') courierAddressError.value = responseError.error
      validationErrors.value = [responseError.error || 'Проверьте выделенное поле']
      scrollToFirstInvalidField()
    } else {
      orderError.value = responseError?.error || responseError?.message || e.message || 'Ошибка оформления заказа'
      if (responseError?.errorId) orderError.value += ` Код: ${responseError.errorId}`
    }
    showCheckoutSupport()
    paymentRedirecting.value = false
  } finally {
    if (!paymentRedirecting.value) {
      ordering.value = false
    }
  }
}

// Animate only the changed row. The remaining checkout stays mounted and interactive.
function animateCartRow(element, done, entering) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return }
  const style = getComputedStyle(element)
  const expanded = { height: `${element.getBoundingClientRect().height}px`, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 1, transform: 'translateY(0)' }
  const collapsed = { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(8px)' }
  const previousOverflow = element.style.overflow
  element.style.overflow = 'hidden'
  const animation = element.animate(entering ? [collapsed, expanded] : [expanded, collapsed], { duration: 250, easing: 'cubic-bezier(.2,.7,.2,1)' })
  animation.finished.catch(() => {}).finally(() => { element.style.overflow = previousOverflow; done() })
}
const enterCartRow = (element, done) => animateCartRow(element, done, true)
const leaveCartRow = (element, done) => animateCartRow(element, done, false)
let deliveryPanelAnimation
watch(deliveryType, async () => {
  const element = pickupSectionRef.value
  if (!element || isPickupPage.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = element.getBoundingClientRect().height
  deliveryPanelAnimation?.cancel()
  await nextTick()
  const to = element.getBoundingClientRect().height
  if (Math.abs(to - from) < 1) return
  deliveryPanelAnimation = element.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' })
})
onUnmounted(() => deliveryPanelAnimation?.cancel())

function capturePickupSnapshot() {
  return JSON.parse(JSON.stringify({
    point: selectedPickupPoint.value, type: deliveryType.value, payment: paymentMethod.value, quote: wizardDeliveryQuote.value,
    city: foundCityName.value, code: foundCityCode.value,
    country: foundCityCountry.value, countryCode: foundCityCountryCode.value,
    price: deliveryPrice.value, info: deliveryInfo.value, delivery: cartStore.delivery,
    query: pickupCombinedSearch.value, cityQuery: citySearch.value,
    filter: pickupFilter.value, house: pickupHouseFilter.value, points: pickupPoints.value
  }))
}
function restorePickupSnapshot() {
  if (!pickupSnapshot) return
  pickupSearchRequest++
  citySuggestionRequest++
  clearTimeout(citySuggestionTimer)
  citySuggestionsOpen.value = false
  citySuggestionsLoading.value = false
  const saved = pickupSnapshot
  recentPickupLoadingCode.value = ''
  loadingPickup.value = false
  selectedPickupPoint.value = saved.point
  deliveryType.value = saved.type
  paymentMethod.value = saved.payment
  wizardDeliveryQuote.value = saved.quote || ''
  pickupCombinedSearch.value = saved.query
  citySearch.value = saved.cityQuery
  pickupFilter.value = saved.filter
  pickupHouseFilter.value = saved.house
  pickupPoints.value = saved.points
  foundCityName.value = saved.city
  foundCityCode.value = saved.code
  foundCityCountry.value = saved.country
  foundCityCountryCode.value = saved.countryCode
  deliveryPrice.value = saved.price
  deliveryInfo.value = saved.info
  cartStore.setDeliveryPrice(saved.price)
  cartStore.setDelivery(saved.delivery)
  pickupSnapshot = null
}
async function openPickupPage() {
  pickupSnapshot = capturePickupSnapshot()
  checkoutReturnScroll = window.scrollY
  pickupPreviewPoint.value = selectedPickupPoint.value
  pickupMapOpen.value = true
  pickupSheetState.value = 'half'
  if (selectedPickupPoint.value && !pickupPoints.value.some(p => p.code === selectedPickupPoint.value.code)) pickupPoints.value = [selectedPickupPoint.value]
  await router.push({ path: '/cart/pickup-points', query: route.query })
}
function backToCheckout() {
  restorePickupSnapshot()
  checkoutStep.value = 2
  wizardFurthest.value = Math.max(2, wizardFurthest.value)
  router.push({ path: '/cart', query: { ...route.query, step: '2' } })
}
async function confirmPickupAndReturn() {
  if (!pickupPreviewPoint.value || loadingDelivery.value || loadingPickup.value || recentPickupLoadingCode.value || !foundCityCode.value) return
  selectedPickupPoint.value = pickupPreviewPoint.value
  const success = await onPickupSelect()
  if (!success) return
  pickupSnapshot = null
  checkoutStep.value = 2
  wizardFurthest.value = Math.max(2, wizardFurthest.value)
  router.push({ path: '/cart', query: { ...route.query, step: '2' } })
}
function cyclePickupSheet() {
  const states = ['compact', 'half', 'full']
  pickupSheetState.value = states[(states.indexOf(pickupSheetState.value) + 1) % states.length]
}
watch(isPickupPage, async (picker, wasPicker) => {
  if (picker) { pickupMapOpen.value = true; if (!pickupSnapshot) pickupSnapshot = capturePickupSnapshot() }
  else if (wasPicker) { restorePickupSnapshot(); await nextTick(); requestAnimationFrame(() => window.scrollTo(0, checkoutReturnScroll)) }
})
watch(pickupPreviewPoint, async point => {
  if (!isPickupPage.value || !point) return
  await nextTick()
  document.querySelector(`[data-pickup-code="${CSS.escape(String(point.code))}"]`)?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
})
onBeforeRouteLeave(() => { if (isPickupPage.value) restorePickupSnapshot() })

const checkoutStep = ref(1)
const wizardFurthest = ref(1)
const wizardSwitching = ref(false)
const wizardValidating = ref(false)
const wizardCartReviewed = ref(isCheckoutPreview)
const wizardConfirmationVisited = ref(false)
const wizardDeliveryQuote = ref('')
let wizardFocusStep = 0
let wizardHistoryTarget = null
const wizardCartSignature = computed(() => JSON.stringify(cartStore.items.map(item => [item.id,item.selectedDosage,item.quantity,item.price,item.priceStatus,item.stock])))
watch(wizardCartSignature, () => { wizardCartReviewed.value = false }, { flush:'sync' })
const wizardCartErrors = computed(() => {
  if (!cartStore.items.length) return ['Добавьте товары в корзину']
  return cartStore.items.flatMap(item => {
    if (requiresDosageSelection(item)) return [`Выберите актуальную дозировку товара «${item.title}»`]
    if (item.priceStatus === 'unavailable' || (item.stock != null && item.stock <= 0)) return [`Товар «${item.title}» недоступен`]
    if (item.stock != null && item.quantity > item.stock) return [`Уменьшите количество товара «${item.title}»: доступно ${item.stock} шт.`]
    return []
  })
})
const wizardCartValid = computed(() => !wizardCartErrors.value.length)
const wizardCurrentQuoteKey = computed(() => JSON.stringify([selectedPickupPoint.value?.code,foundCityCode.value,cartStore.total,checkoutShippingWeight.value,offers.value.discount,promoDiscountPreview.value,userPointsToUse.value]))
const wizardDeliveryReady = computed(() => {
  if (!isDeliverySelected.value || loadingDelivery.value || validatingCourierAddress.value) return false
  if (deliveryType.value === 'pvz') return deliveryPrice.value > 0 && wizardDeliveryQuote.value === wizardCurrentQuoteKey.value
  if (deliveryType.value === 'courier') return !isCourierMinOrderBlocked.value && !isCourierApartmentMissing.value && !courierAddressError.value && !courierDetailsError.value
  return SELF_PICKUP_AVAILABLE
})
const wizardContactsReady = computed(() => !isNameMissing.value && !isPhoneMissing.value && !isPhoneInvalid.value && !isEmailMissing.value && !isEmailInvalid.value)
const wizardReadiness = computed(() => checkoutReadiness([
  wizardCartReviewed.value && wizardCartValid.value,
  wizardDeliveryReady.value,
  wizardContactsReady.value,
  wizardConfirmationVisited.value && !hasConsentErrors.value && !orderError.value && !validatingPromo.value && !validatingUserPoints.value && promoFeedbackType.value !== 'error' && !userPointsError.value
]))
const wizardCompleted = computed(() => wizardReadiness.value.completed)
const wizardProgress = computed(() => wizardReadiness.value.progress)
const wizardAllowed = computed(() => [1,2,3,4].map(step => canOpenCheckoutStep(step,wizardFurthest.value,wizardCompleted.value)))
const wizardDeliveryAddress = computed(() => deliveryType.value === 'pvz' ? selectedPickupPoint.value?.address || 'ПВЗ не выбран' : deliveryType.value === 'courier' ? courierAddress.value : SELF_PICKUP_ADDRESS)
function wizardContactErrors() {
  const errors=[]
  if (isNameMissing.value) errors.push('Укажите имя')
  if (isPhoneMissing.value) errors.push('Укажите телефон')
  else if (isPhoneInvalid.value) errors.push('Укажите телефон в формате +7 999 999-99-99')
  if (isEmailMissing.value) errors.push('Укажите email')
  else if (isEmailInvalid.value) errors.push('Укажите корректный email для чека')
  return errors
}
function wizardDeliveryErrors() {
  if (deliveryType.value === 'pvz') return !selectedPickupPoint.value ? ['Выберите пункт выдачи СДЭК'] : !wizardDeliveryReady.value ? [pickupSearchError.value || 'Дождитесь актуального расчёта доставки СДЭК'] : []
  if (deliveryType.value === 'courier') return [isCourierMinOrderBlocked.value && courierMinOrderError.value,isCourierAddressMissing.value && 'Укажите и подтвердите адрес курьерской доставки',isCourierApartmentMissing.value && 'Укажите номер квартиры',courierAddressError.value,courierDetailsError.value].filter(Boolean)
  return SELF_PICKUP_AVAILABLE ? [] : ['Самовывоз временно недоступен']
}
async function reviewWizardCart() {
  wizardCartReviewed.value=false
  try {
    const {changes,problems}=await cartStore.refreshPrices()
    if(changes.length || problems.length) {
      priceUpdateNotice.value=`Корзина обновлена: ${[...changes,...problems].join('. ')}`
      validationErrors.value=[priceUpdateNotice.value]
      return false
    }
    validationErrors.value=wizardCartErrors.value
    wizardCartReviewed.value=!validationErrors.value.length
    return wizardCartReviewed.value
  } catch {
    validationErrors.value=['Не удалось проверить актуальные цены. Повторите попытку.']
    return false
  }
}
function focusWizardError(step) {
  if(step===2) focusAndScrollToField(deliveryType.value==='courier' ? (isCourierApartmentMissing.value ? courierApartmentInputRef : courierAddressInputRef) : pickupSectionRef)
  if(step===3) {
    const fields={customerName:nameInputRef,customerPhone:phoneInputRef,customerEmail:emailInputRef}
    focusAndScrollToField(fields[serverFieldError.value] || (isNameMissing.value ? nameInputRef : isPhoneMissing.value || isPhoneInvalid.value ? phoneInputRef : emailInputRef))
  }
  if(step===4 && hasConsentErrors.value) focusAndScrollToField(consentsSectionRef)
}
function wizardTransitionEnded() {
  wizardSwitching.value=false
  if(wizardHistoryTarget !== null) {
    const target=wizardHistoryTarget
    wizardHistoryTarget=null
    syncWizardHistory(target)
  }
  if(wizardFocusStep) { focusWizardError(wizardFocusStep);wizardFocusStep=0 }
}
function changeWizardView(step) {
  if(step===checkoutStep.value) return
  wizardSwitching.value=true
  checkoutStep.value=step
  wizardFurthest.value=Math.max(wizardFurthest.value,step)
  if(step===4) wizardConfirmationVisited.value=true
  nextTick(() => {
    const root=document.querySelector('.checkout-wizard')
    const headerBottom = Math.max(0, document.querySelector('.app > .header')?.getBoundingClientRect().bottom || 0)
    const safeTop = headerBottom + 24
    const rootTop = root?.getBoundingClientRect().top
    if (root && (rootTop < safeTop || rootTop > window.innerHeight * .45)) {
      window.scrollTo({ top: Math.max(0, rootTop + window.scrollY - safeTop), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
  })
}
function navigateCheckoutStep(step) {
  if(wizardSwitching.value || wizardValidating.value || ordering.value || paymentRedirecting.value || !wizardAllowed.value[step-1]) return
  validationErrors.value=[]
  changeWizardView(step)
  router.push({path:'/cart',query:{...route.query,step:String(step)}})
}
async function continueCheckoutStep() {
  if(wizardValidating.value || wizardSwitching.value) return
  wizardValidating.value=true
  const sourceStep=checkoutStep.value
  validationErrors.value=[]
  try {
    if(checkoutStep.value===1 && !await reviewWizardCart()) return
    if(checkoutStep.value===2) {
      if(deliveryType.value==='courier' && addressInput.value && !courierAddress.value) await selectCourierDelivery()
      if(deliveryType.value==='pvz' && selectedPickupPoint.value && !wizardDeliveryReady.value && !loadingDelivery.value) {
        clearTimeout(deliveryRecalculationTimer)
        await onPickupSelect()
      }
      if(checkoutStep.value!==sourceStep) return
      validationErrors.value=wizardDeliveryErrors()
    }
    if(checkoutStep.value===3) validationErrors.value=wizardContactErrors()
    if(validationErrors.value.length) { await nextTick();focusWizardError(checkoutStep.value);return }
    if(checkoutStep.value!==sourceStep) return
    const next=checkoutStep.value+1
    changeWizardView(next)
    await router.push({path:'/cart',query:{...route.query,step:String(next)}})
  } finally { wizardValidating.value=false }
}
function revealWizardError(step) {
  wizardFocusStep=step
  if(step===checkoutStep.value) { nextTick(()=>focusWizardError(step));wizardFocusStep=0;return }
  changeWizardView(step)
  router.replace({path:'/cart',query:{...route.query,step:String(step)}})
}
async function submitWizardOrder() {
  if(wizardValidating.value || wizardSwitching.value || ordering.value || paymentRedirecting.value || isCheckoutPreview) return
  wizardValidating.value=true
  try {
    if(!wizardCartReviewed.value && !await reviewWizardCart()) {revealWizardError(1);return}
    if(wizardCartErrors.value.length) {validationErrors.value=wizardCartErrors.value;revealWizardError(1);return}
    if(deliveryType.value==='pvz' && selectedPickupPoint.value && !wizardDeliveryReady.value && !loadingDelivery.value) {
      clearTimeout(deliveryRecalculationTimer)
      await onPickupSelect()
    }
    if(!wizardDeliveryReady.value) {validationErrors.value=wizardDeliveryErrors();revealWizardError(2);return}
    if(!wizardContactsReady.value) {validationErrors.value=wizardContactErrors();revealWizardError(3);return}
    if(hasConsentErrors.value) {validationErrors.value=getValidationErrors();focusWizardError(4);return}
    if(validatingPromo.value || validatingUserPoints.value) {validationErrors.value=['Дождитесь проверки промокода и баллов'];return}
    if(userPointsError.value) {validationErrors.value=[userPointsError.value];return}
    if(checkoutStep.value!==4) return
    await placeOrder()
    if(['customerName','customerEmail','customerPhone'].includes(serverFieldError.value)) revealWizardError(3)
    else if(serverFieldError.value==='shippingAddress') {
      if(deliveryType.value==='courier') courierAddress.value=''
      revealWizardError(2)
    }
  } finally {wizardValidating.value=false}
}
function syncWizardHistory(requested) {
  if(requested===checkoutStep.value) return
  const step=canOpenCheckoutStep(requested,wizardFurthest.value,wizardCompleted.value) ? requested : 1
  validationErrors.value=[]
  changeWizardView(step)
  if(step!==requested) router.replace({path:'/cart',query:{...route.query,step:String(step)}})
}
watch(()=>route.query.step, value => {
  if(isPickupPage.value || isOrderAdditionRequested.value) return
  const requested=Number(value || 1)
  if(requested===checkoutStep.value) return
  if(wizardSwitching.value) {wizardHistoryTarget=requested;return}
  syncWizardHistory(requested)
})

// Preserve the draft across component remounts (catalog, auth and other pages).
// Request flags, errors and payment state deliberately start fresh.
const draftCache = isCheckoutPreview ? previewCheckoutDraftCache : checkoutDraftCache
const draftOwner = () => authStore.isAuthenticated ? `user:${authStore.user?.id}` : 'guest'
const draftInitialOwner = draftOwner()
const draftFields = {
  customer, consents, promoCode, promoInput, validatedPromo, promoFeedbackType, promoFeedbackMessage,
  userPointsAmount, appliedUserPointsAmount, userPointsBalance, partnerBonusAmount,
  hasPartnerBalanceAccess, partnerBalanceAvailable,
  deliveryType, paymentMethod, citySearch, pickupCombinedSearch, foundCityName, foundCityCode,
  foundCityCountry, foundCityCountryCode, pickupPoints, pickupFilter, pickupHouseFilter,
  pickupHoursFilter, selectedPickupPoint, pickupPreviewPoint, deliveryPrice, deliveryInfo,
  courierAddress, addressInput, courierHousingType, courierApartment, courierEntrance,
  courierFloor, courierIntercom, checkoutStep, wizardFurthest, wizardConfirmationVisited,
  wizardDeliveryQuote
}
const restoredDraft = cartStore.items.length && !isOrderAdditionRequested.value ? draftCache.read(draftInitialOwner) : null
if (restoredDraft) {
  for (const [key, state] of Object.entries(draftFields)) {
    if (Object.hasOwn(restoredDraft.fields, key)) state.value = restoredDraft.fields[key]
  }
  for (const field of restoredDraft.edited || []) customerEdited.add(field)
  for (const [type, saved] of restoredDraft.deliveryDrafts || []) deliveryDrafts.set(type, saved)
  if (isCheckoutPreview && restoredDraft.items) cartStore.items = restoredDraft.items
  wizardCartReviewed.value = restoredDraft.cartSignature === wizardCartSignature.value && wizardCartValid.value
}
onBeforeUnmount(() => {
  if (isPickupPage.value) restorePickupSnapshot()
  if (!cartStore.items.length || orderComplete.value || lastOrderId.value || isOrderAdditionRequested.value || draftOwner() !== draftInitialOwner) {
    draftCache.clear()
    return
  }
  draftCache.save(draftInitialOwner, {
    fields: Object.fromEntries(Object.entries(draftFields).map(([key, state]) => [key, state.value])),
    edited: [...customerEdited], deliveryDrafts: [...deliveryDrafts], cartSignature: wizardCartSignature.value,
    ...(isCheckoutPreview ? { items: cartStore.items } : {})
  })
})
watch(() => cartStore.items.length, count => { if (!count) draftCache.clear() })
watch(draftOwner, () => draftCache.clear())

onMounted(async () => {
  if (isCheckoutPreview) { prefillFromProfile(); return }
  await cartStore.syncRecovery()
  try {
    const { changes, problems } = await cartStore.refreshPrices()
    wizardCartReviewed.value = !changes.length && !problems.length && wizardCartValid.value
    if (changes.length || problems.length) priceUpdateNotice.value = `Корзина обновлена: ${[...changes, ...problems].join('. ')}`
  } catch {
    priceUpdateNotice.value = 'Не удалось проверить актуальные цены товаров. Повторите попытку перед оформлением.'
  }
  refreshPendingUnpaidOrder()
  captureAttributionFromUrl()
  await productStore.fetchCategories()
  prefillFromProfile()
  await fetchPartnerBalance()
  await fetchUserPoints()
  await loadOrderAdditionContext()

  const savedDelivery = restoredDraft ? {} : cartStore.delivery || {}
  if (savedDelivery.type) {
    if (savedDelivery.type === 'self_pickup' && !SELF_PICKUP_AVAILABLE) {
      deliveryType.value = ENABLE_PVZ ? 'pvz' : 'courier'
      cartStore.setDeliveryPrice(0)
      cartStore.setDelivery({})
    } else {
      deliveryType.value = !ENABLE_PVZ && savedDelivery.type === 'pvz' ? 'courier' : savedDelivery.type
    }
  }
  if (savedDelivery.city) {
    foundCityName.value = savedDelivery.city
    citySearch.value = savedDelivery.city
    pickupCombinedSearch.value = savedDelivery.city
  }
  if (savedDelivery.cityCode) {
    foundCityCode.value = savedDelivery.cityCode
  }
  if (savedDelivery.cityCountry) {
    foundCityCountry.value = savedDelivery.cityCountry
  }
  if (savedDelivery.cityCountryCode) {
    foundCityCountryCode.value = savedDelivery.cityCountryCode
  }
  if (ENABLE_PVZ && savedDelivery.type === 'pvz' && savedDelivery.pickupPoint) {
    selectedPickupPoint.value = savedDelivery.pickupPoint
  }
  if (savedDelivery.type === 'courier' && savedDelivery.courierAddress) {
    courierAddress.value = savedDelivery.courierAddress
    addressInput.value = savedDelivery.courierBaseAddress || savedDelivery.courierAddress
    courierHousingType.value = savedDelivery.courierHousingType === 'private_house' ? 'private_house' : 'apartment'
    courierApartment.value = savedDelivery.courierApartment || ''
    courierEntrance.value = savedDelivery.courierEntrance || ''
    courierFloor.value = savedDelivery.courierFloor || ''
    courierIntercom.value = savedDelivery.courierIntercom || ''
    foundCityName.value = INTERNAL_COURIER_CITY
    foundCityCode.value = INTERNAL_COURIER_CITY_CODE
  }
  if (savedDelivery.type === 'self_pickup' && SELF_PICKUP_AVAILABLE) {
    foundCityName.value = SELF_PICKUP_CITY
    foundCityCode.value = ''
    deliveryPrice.value = SELF_PICKUP_PRICE
    deliveryInfo.value = savedDelivery.deliveryInfo || {}
    cartStore.setDeliveryPrice(SELF_PICKUP_PRICE)
  }
  if (savedDelivery.deliveryPrice) {
    deliveryPrice.value = savedDelivery.deliveryPrice
    cartStore.setDeliveryPrice(savedDelivery.deliveryPrice)
  }
  if (savedDelivery.deliveryInfo) {
    deliveryInfo.value = savedDelivery.deliveryInfo
  }

  if (promoCodeNormalized.value && authStore.isAuthenticated) {
    await validatePromoCode({ silent: true })
  }
  window.addEventListener('focus', refreshPromoValidation)
  document.addEventListener('visibilitychange', refreshPromoValidation)
  if (isPickupPage.value) {
    pickupSnapshot = capturePickupSnapshot()
    deliveryType.value = 'pvz'
    pickupMapOpen.value = true
    if (!cartStore.items.length) router.replace('/cart')
  }
})

watch(() => authStore.user, () => {
  prefillFromProfile()
}, { deep: true })

watch([() => authStore.user?.id, () => authStore.isAuthenticated], () => {
  loadRecentDeliveryHistory()
}, { immediate: true })

watch([() => authStore.user?.id, () => authStore.isAuthenticated], () => {
  loadFavoritePickups()
}, { immediate: true })

watch(
  [
    () => customer.value.name,
    () => customer.value.phone,
    () => customer.value.email,
    () => consents.value.acceptOffer,
    () => consents.value.acceptMarketing,
    () => consents.value.acceptPrivacy,
    () => consents.value.acceptResearchTerms,
    () => deliveryType.value,
    () => selectedPickupPoint.value,
    () => courierAddress.value,
    () => courierHousingType.value,
    () => courierApartment.value
  ],
  () => {
    if (!validationErrors.value.length) return
    validationErrors.value = isOrderAdditionMode.value || isOrderAdditionRequested.value ? getValidationErrors()
      : checkoutStep.value === 1 ? wizardCartErrors.value
      : checkoutStep.value === 2 ? wizardDeliveryErrors()
      : checkoutStep.value === 3 ? wizardContactErrors()
      : getValidationErrors().filter(error => error.startsWith('Подтвердите'))
  }
)

watch(
  () => consents.value.acceptMarketing,
  value => cartStore.setMarketingConsent(value),
  { immediate: true }
)

watch(deliveryType, (nextType) => {
  if (nextType !== 'courier') {
    paymentMethod.value = 'online'
  }
})

watch(addressInput, (nextAddress) => {
  if (String(nextAddress || '').trim() !== String(courierAddress.value || '').trim()) {
    courierAddressError.value = ''
    courierAddressHint.value = ''
  }
})

watch(
  [courierApartment, courierEntrance, courierFloor, courierIntercom],
  () => {
    courierDetailsError.value = ''
  }
)

watch(
  [() => cartStore.total, () => checkoutShippingWeight.value, () => promoDiscountPreview.value, () => offers.value.discount, () => userPointsToUse.value],
  ([nextTotal, nextWeight, nextDiscount, nextPoints], [previousTotal, previousWeight, previousDiscount, previousPoints]) => {
    if (
      nextTotal === previousTotal &&
      nextWeight === previousWeight &&
      nextDiscount === previousDiscount &&
      nextPoints === previousPoints
    ) return
    if (deliveryType.value !== 'pvz' || !selectedPickupPoint.value || !foundCityCode.value) return

    if (deliveryRecalculationTimer) clearTimeout(deliveryRecalculationTimer)
    deliveryRecalculationTimer = setTimeout(() => {
      onPickupSelect()
    }, 350)
  }
)

watch(
  () => cartStore.total,
  () => {
    if (deliveryType.value !== 'courier' || !isCourierMinOrderBlocked.value) return
    changeDelivery()
    deliveryType.value = ENABLE_PVZ ? 'pvz' : 'self_pickup'
    validationErrors.value = [courierMinOrderError.value]
  }
)

watch([totalWithDelivery, userPointsToUse], () => {
  if (!promoCodeNormalized.value || !authStore.isAuthenticated) return
  promoValidateSeq++
  schedulePromoValidation(250)
})

watch(
  () => cartStore.items.map(item => `${item.id}:${item.selectedDosage || ''}:${item.quantity}`).join('|'),
  () => {
    scheduleOrderAdditionPreview()
  }
)

watch(totalWithPromo, () => {
  if (hasPartnerBalanceAccess.value) {
    normalizePartnerBonusInput()
  }
})

watch(userPointsMaxSpendable, () => {
  if (appliedUserPointsAmount.value > userPointsMaxSpendable.value) {
    appliedUserPointsAmount.value = userPointsMaxSpendable.value
    userPointsAmount.value = String(appliedUserPointsAmount.value)
  }
})

watch(() => authStore.isAuthenticated, (isAuthenticated) => {
  if (!isAuthenticated) {
    validatedPromo.value = null
    if (promoCodeNormalized.value) {
      setPromoFeedback('info', 'Войдите в аккаунт, чтобы применить промокод')
    }
    fetchPartnerBalance()
    fetchUserPoints()
    return
  }
  if (promoCodeNormalized.value) {
    schedulePromoValidation(100)
  }
  fetchPartnerBalance()
  fetchUserPoints()
})

onUnmounted(() => {
  clearTimeout(citySuggestionTimer)
  clearTimeout(citySuggestionBlurTimer)
  citySuggestionRequest++
  window.removeEventListener('focus', refreshPromoValidation)
  document.removeEventListener('visibilitychange', refreshPromoValidation)
  if (promoValidateTimer) clearTimeout(promoValidateTimer)
  if (additionPreviewTimer) clearTimeout(additionPreviewTimer)
  if (deliveryRecalculationTimer) clearTimeout(deliveryRecalculationTimer)
  if (supportCartCopyTimer) clearTimeout(supportCartCopyTimer)
})
</script>

<style scoped>
.cart {
  padding-bottom: 6rem;
}

.cart__hero {
  padding: 4rem 0;
  background: linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%);
  border-bottom: 1px solid var(--border);
  margin-bottom: 3rem;
}

.empty {
  text-align: center;
  padding: 5rem 0;
}

.empty-icon {
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.empty h3 {
  font-family: var(--font-display);
  font-size: 1.5rem;
  margin-bottom: 0.75rem;
}

.empty p {
  color: var(--text-muted);
  margin-bottom: 2rem;
}

.cart__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2rem;
  align-items: start;
}

.cart__items {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  overflow: hidden;
}

.price-update-notice {
  padding: 1rem 1.25rem;
  color: #ffe8ad;
  background: rgba(176, 119, 27, 0.18);
  border-bottom: 1px solid rgba(255, 205, 112, 0.35);
  line-height: 1.5;
}

:global([data-theme="light"] .price-update-notice) {
  color: #68430d;
  background: #fff2d3;
  border-bottom-color: #e7c886;
}

.cart__recommendations {
  margin: 0;
  min-width: 0;
}

.checkout-support-notice {
  position: fixed;
  right: clamp(1rem, 3vw, 2rem);
  bottom: clamp(5.5rem, 7vw, 6.5rem);
  z-index: 900;
  width: min(380px, calc(100vw - 2rem));
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 0.9rem;
  padding: 1rem 1rem 1rem 0.95rem;
  border: 1px solid rgba(166, 185, 248, 0.32);
  border-radius: 22px;
  background:
    radial-gradient(circle at 15% 0, rgba(166, 185, 248, 0.22), transparent 42%),
    linear-gradient(145deg, rgba(26, 28, 37, 0.96), rgba(14, 15, 21, 0.94));
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.03) inset;
  backdrop-filter: blur(18px);
}

.checkout-support-notice__icon {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  color: var(--accent);
  background: rgba(166, 185, 248, 0.14);
  box-shadow: 0 12px 32px rgba(166, 185, 248, 0.14);
}

.checkout-support-notice__content {
  min-width: 0;
  padding-right: 1.6rem;
}

.checkout-support-notice__content strong {
  display: block;
  margin-bottom: 0.3rem;
  color: var(--text);
  font-size: 0.95rem;
  line-height: 1.25;
}

.checkout-support-notice__content p {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.82rem;
  line-height: 1.45;
}

.checkout-support-notice__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.checkout-support-notice__actions a,
.checkout-support-notice__actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0.45rem 0.7rem;
  border: 1px solid rgba(166, 185, 248, 0.24);
  border-radius: 999px;
  color: var(--accent);
  background: rgba(166, 185, 248, 0.1);
  font-size: 0.8rem;
  font-weight: 700;
  font-family: inherit;
  text-decoration: none;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.checkout-support-notice__actions button {
  flex: 1 1 100%;
  color: #10131d;
  background: var(--accent);
  border-color: rgba(166, 185, 248, 0.72);
}

.checkout-support-notice__actions a:hover,
.checkout-support-notice__actions button:hover {
  transform: translateY(-1px);
  border-color: rgba(166, 185, 248, 0.5);
  background: rgba(166, 185, 248, 0.18);
}

.checkout-support-notice__actions button:hover {
  background: #b7c6ff;
}

.checkout-support-notice__close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 10px;
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.04);
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.checkout-support-notice__close:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.08);
}

.support-slide-enter-active,
.support-slide-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.support-slide-enter-from,
.support-slide-leave-to {
  opacity: 0;
  transform: translate3d(18px, 12px, 0) scale(0.96);
}

.addition-mode-card {
  padding: 1.25rem;
  border-bottom: 1px solid var(--border);
  background:
    radial-gradient(circle at 0 0, rgba(166, 185, 248, 0.14), transparent 35%),
    linear-gradient(135deg, rgba(166, 185, 248, 0.06), rgba(255, 255, 255, 0.02));
}

.addition-mode-card__head {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 1rem;
}

.addition-mode-card__badge {
  flex-shrink: 0;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  background: var(--accent-dim);
  color: var(--accent);
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.addition-mode-card__head h3 {
  margin: 0 0 0.2rem;
  font-family: var(--font-display);
  font-size: 1rem;
}

.addition-mode-card__head p,
.cart-section-title p,
.addition-empty p {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.addition-loading {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.existing-order-items {
  display: grid;
  gap: 0.65rem;
}

.existing-order-item {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) auto;
  gap: 0.8rem;
  align-items: center;
  padding: 0.7rem;
  border: 1px solid rgba(166, 185, 248, 0.14);
  border-radius: 13px;
  background: rgba(0, 0, 0, 0.12);
  opacity: 0.82;
}

.existing-order-item .item-image {
  width: 58px;
  height: 58px;
}

.existing-order-item__body {
  min-width: 0;
}

.existing-order-item__body h4 {
  margin: 0 0 0.25rem;
  color: var(--text-primary);
  font-size: 0.9rem;
}

.existing-order-item__note {
  display: inline-flex;
  margin-top: 0.25rem;
  color: var(--accent);
  font-size: 0.72rem;
}

.existing-order-item__meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.2rem;
  white-space: nowrap;
}

.existing-order-item__meta span {
  color: var(--text-muted);
  font-size: 0.75rem;
}

.existing-order-item__meta strong {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.addition-mode-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-top: 1rem;
}

.btn-cancel-addition {
  padding: 0.72rem 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-weight: 700;
  cursor: pointer;
}

.cart-section-title {
  padding: 1.1rem 1.25rem 0.7rem;
}

.cart-section-title h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1rem;
}

.cart-section-title p {
  margin-top: 0.25rem;
}

.addition-empty {
  padding: 1rem 1.25rem 1.35rem;
}

.addition-empty p {
  margin-bottom: 0.9rem;
}

.cart-header {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr 50px;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  background: var(--bg-secondary);
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
}

.cart-item {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr 50px;
  gap: 1rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
  align-items: center;
}

.col-product {
  display: flex;
  gap: 1rem;
  align-items: center;
}

.item-image {
  width: 80px;
  height: 80px;
  border-radius: 12px;
  overflow: hidden;
  background: var(--bg-secondary);
  flex-shrink: 0;
}

.item-product-link,
.item-product-name-link { color: inherit; text-decoration: none; }
.item-product-name-link:hover h4,
.item-product-name-link:focus-visible h4 { color: var(--accent); text-decoration: underline; text-underline-offset: .2em; }
.item-product-link:focus-visible,
.item-product-name-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }

.item-image img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  background: #fff;
}

.item-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.item-info h4 {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  margin-bottom: 0.25rem;
}

.item-category {
  display: block;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.item-dosage-warning {
  display: block;
  margin: 0.35rem 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: #f59e0b;
  font-size: 0.75rem;
  font-weight: 700;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}

.col-price,
.col-total {
  font-family: var(--font-mono);
  font-weight: 700;
}

.col-total {
  color: var(--accent);
}

.quantity-selector {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: var(--bg-secondary);
  border-radius: 10px;
  padding: 0.25rem;
}

.quantity-selector button {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--text-secondary);
  border-radius: 8px;
  transition: all 0.2s ease;
}

.quantity-selector button:hover:not(:disabled) {
  background: var(--accent);
  color: var(--bg-primary);
}

.quantity-selector button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.quantity-selector span {
  min-width: 32px;
  text-align: center;
  font-weight: 700;
}

.item-remove {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text-muted);
  transition: all 0.3s ease;
}

.item-remove:hover {
  border-color: var(--danger);
  color: var(--danger);
  background: rgba(255, 100, 100, 0.1);
}

.cart-actions {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border);
}

.btn-clear {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text-muted);
  font-size: 0.85rem;
  font-weight: 500;
  transition: all 0.3s ease;
}

.btn-clear:hover {
  border-color: var(--danger);
  color: var(--danger);
}

.cart__summary {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 2rem;
  width: 100%;
  min-width: 0;
}

.cart__summary-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  align-items: start;
  gap: 2rem;
}

.cart__summary-grid--addition {
  grid-template-columns: minmax(0, 1fr);
}

.cart__summary-financial,
.cart__summary-grid .pickup-section {
  min-width: 0;
}

.cart__summary-grid .pickup-section,
.cart__summary-grid .summary-total {
  margin-bottom: 0;
}

.checkout-form {
  position: relative;
  isolation: isolate;
  width: 100%;
  margin: 2.25rem auto 0;
  padding: clamp(1.5rem, 3vw, 3rem);
  overflow: hidden;
  border: 1px solid rgba(154, 189, 255, 0.12);
  border-radius: 22px;
  background: radial-gradient(circle at 2% 2%, rgba(120, 150, 215, 0.13), transparent 26%),
    radial-gradient(circle at 100% 10%, rgba(24, 75, 154, 0.11), transparent 30%), #070f20;
  color: #f5f7ff;
}

.checkout-form__content { position: relative; z-index: 1; }
.checkout-form__molecule { position: absolute; z-index: 0; width: clamp(150px, 20vw, 260px); opacity: .34; pointer-events: none; user-select: none; }
.checkout-form__molecule--top { top: -95px; right: -90px; }
.checkout-form__molecule--bottom { bottom: -120px; left: -120px; }
.checkout-form .checkout-form__heading { margin-bottom: 2.2rem; }
.checkout-form .checkout-form__heading h4 { margin: 0 0 .25rem; color: #f6f8ff; font-size: clamp(1.6rem, 2.55vw, 2.65rem); line-height: 1.16; letter-spacing: -.035em; text-transform: none; }
.checkout-form .required-note { margin: 0; color: #9fb6e7; font-size: clamp(.9rem, 1.15vw, 1.2rem); }
.checkout-form__contacts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(1rem, 2.4vw, 2.8rem); }
.checkout-form .form-group { min-width: 0; margin-bottom: 1.4rem; }
.checkout-form .form-group label { display: block; margin: 0 0 .55rem .2rem; color: #f1f4ff; font-size: clamp(.88rem, 1.08vw, 1.14rem); font-weight: 500; letter-spacing: 0; text-transform: none; }
.checkout-form .checkout-glass-field { position: relative; display: flex; align-items: center; min-width: 0; height: 68px; border: 1px solid rgba(166, 195, 255, .68); border-radius: 17px; background: linear-gradient(180deg, rgba(145, 179, 241, .15), rgba(119, 153, 220, .075) 23%, rgba(118, 145, 212, .11) 100%); box-shadow: inset 0 1px rgba(233, 243, 255, .3), inset 1px 0 rgba(184, 212, 255, .11), inset 0 -3px 9px rgba(127, 170, 250, .09), 0 14px 32px rgba(0, 0, 0, .12); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.checkout-form .checkout-glass-field:focus-within { border-color: #d3e4ff; box-shadow: inset 0 1px rgba(255,255,255,.42), 0 0 0 3px rgba(146, 182, 255, .12); }
.checkout-form .checkout-glass-field--error { border-color: #ff7c8d; }
.checkout-form .checkout-glass-field > img { width: 28px; height: 28px; margin: 0 1.2rem 0 1.5rem; flex: none; }
.checkout-form .checkout-glass-field input, .checkout-form .checkout-glass-field textarea { min-width: 0; width: 100%; height: 100%; padding: 0 1rem 0 0; border: 0; outline: 0; background: transparent; color: #f5f7ff; font: inherit; font-size: clamp(.98rem, 1.25vw, 1.25rem); }
.checkout-form .checkout-glass-field input::placeholder, .checkout-form .checkout-glass-field textarea::placeholder { color: #aab9d9; opacity: 1; }
.checkout-form .checkout-glass-field input:read-only { cursor: default; }
.checkout-form .checkout-glass-field--textarea { min-height: 104px; height: auto; align-items: flex-start; }
.checkout-form .checkout-glass-field--textarea img { margin-top: 1.2rem; }
.checkout-form .checkout-glass-field textarea { min-height: 102px; padding-top: 1.15rem; resize: vertical; }
.checkout-form__offers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(1rem, 1.8vw, 1.8rem); margin-top: .5rem; }
.checkout-form .checkout-offer-card { min-width: 0; margin: 0; padding: 1rem 1.25rem 1.1rem; border: 1px solid rgba(166, 195, 255, .73); border-radius: 17px; background: linear-gradient(165deg, rgba(154, 186, 245, .16), rgba(55, 83, 139, .09) 45%, rgba(126, 160, 225, .17)); box-shadow: inset 0 1px rgba(236, 245, 255, .3), inset 0 -3px 8px rgba(136, 172, 248, .11), 0 15px 35px rgba(0,0,0,.12); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.checkout-form .checkout-offer-card__head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 36px; margin-bottom: .65rem; }
.checkout-form .checkout-offer-card .promo-code-label { display: inline-flex; align-items: center; gap: .8rem; min-width: 0; margin: 0; color: #f5f7ff; font-size: clamp(.9rem, 1.1vw, 1.17rem); font-weight: 600; letter-spacing: 0; text-transform: none; white-space: nowrap; }
.checkout-form .checkout-offer-card .promo-code-label img { width: 28px; height: 28px; flex: none; }
.checkout-form .checkout-offer-card__balance { padding: .3rem .65rem; border-radius: 999px; background: rgba(149, 177, 235, .14); color: #a9c4ff; font-size: clamp(.7rem, .92vw, .99rem); white-space: nowrap; }
.checkout-form .checkout-offer-card__balance strong { font-weight: 700; }
.checkout-form .checkout-offer-card .promo-code-controls { display: grid; grid-template-columns: minmax(0, 1fr) minmax(120px, 27%); gap: 1rem; }
.checkout-form .checkout-offer-card .promo-code-input, .checkout-form .checkout-points-input { width: 100%; min-width: 0; height: 56px; margin: 0; border: 1px solid rgba(166, 195, 255, .45); border-radius: 14px; background: rgba(8, 20, 45, .25); color: #f6f8ff; font-size: clamp(.94rem, 1.1vw, 1.12rem); box-shadow: inset 0 1px rgba(225, 237, 255, .13); }
.checkout-form .checkout-offer-card .promo-code-input { padding: 0 1.2rem; }
.checkout-form .checkout-offer-card .promo-code-input::placeholder, .checkout-form .checkout-points-input input::placeholder { color: #b8c5dd; opacity: 1; }
.checkout-form .checkout-points-input { display: flex; align-items: center; padding: 0 1rem; }
.checkout-form .checkout-points-input input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: #f6f8ff; font: inherit; font-size: clamp(.94rem, 1.1vw, 1.12rem); }
.checkout-form .checkout-points-input input::-webkit-inner-spin-button, .checkout-form .checkout-points-input input::-webkit-outer-spin-button { appearance: none; }
.checkout-form .checkout-points-input span { color: #b8c5dd; white-space: nowrap; }
.checkout-form .checkout-apply-button { min-width: 0; height: 56px; padding: 0 .8rem; border: 1px solid rgba(226, 237, 255, .5); border-radius: 999px; background: linear-gradient(180deg, #bcd0ff, #9ebaff 55%, #b5c9ff); color: #07112b; font: inherit; font-size: clamp(.88rem, 1.08vw, 1.12rem); font-weight: 600; cursor: pointer; box-shadow: inset 0 2px rgba(255,255,255,.5), 0 8px 18px rgba(77, 110, 190, .15); }
.checkout-form .checkout-apply-button:hover:not(:disabled) { background: linear-gradient(180deg, #d3e0ff, #acc5ff); }
.checkout-form .checkout-apply-button:disabled { opacity: .56; cursor: not-allowed; }
.checkout-form .checkout-offer-card .promo-code-clear { margin-top: .65rem; padding: .2rem 0; border: 0; color: #b9cefc; text-decoration: underline; }
.checkout-form .checkout-offer-card .promo-code-status { margin-top: .55rem; font-size: .83rem; }
.checkout-form .checkout-remember { position: relative; display: flex; align-items: flex-start; gap: .6rem; width: fit-content; margin: 1.2rem 0 0; color: #f3f5ff; font-size: clamp(.85rem, 1.05vw, 1.09rem); cursor: pointer; }
.checkout-form .consent-item input[type="checkbox"] { position: absolute; top: 0; left: 0; width: 26px; height: 26px; margin: 0; appearance: none; border: 1px solid #9eb9f6; border-radius: 6px; background: rgba(123, 155, 221, .12); cursor: pointer; }
.checkout-form .consent-item input:checked { background: #a9c3ff; }
.checkout-form .consent-item img { position: relative; width: 26px; height: 26px; flex: none; opacity: 0; pointer-events: none; }
.checkout-form .consent-item input:checked + img { opacity: 1; filter: brightness(.25); }
.checkout-form .consent-item input:focus-visible + img { outline: 2px solid #d2e3ff; border-radius: 4px; }

/* The checkout glass has its own palette; inherit the page's light theme explicitly. */
:global([data-theme="light"] .checkout-form) {
  color: #13264a;
  border-color: rgba(95, 143, 221, .4);
  background:
    radial-gradient(circle at 98% 0, rgba(142, 190, 255, .28), transparent 35%),
    radial-gradient(circle at 0 100%, rgba(124, 179, 249, .16), transparent 32%),
    linear-gradient(135deg, #f9fcff, #ecf4ff 58%, #e4efff);
  box-shadow: inset 0 1px rgba(255, 255, 255, .95), 0 24px 60px rgba(39, 83, 154, .11);
}
:global([data-theme="light"] .checkout-form .checkout-form__heading h4),
:global([data-theme="light"] .checkout-form .form-group label),
:global([data-theme="light"] .checkout-form .checkout-offer-card .promo-code-label) {
  color: #0b2045;
}
:global([data-theme="light"] .checkout-form .required-note),
:global([data-theme="light"] .checkout-form .checkout-points-input span) {
  color: #526b93;
}
:global([data-theme="light"] .checkout-form .checkout-glass-field),
:global([data-theme="light"] .checkout-form .checkout-offer-card) {
  border-color: rgba(105, 150, 222, .58);
  background: linear-gradient(170deg, rgba(255, 255, 255, .88), rgba(235, 244, 255, .76) 70%, rgba(218, 234, 255, .7));
  box-shadow: inset 0 1px rgba(255, 255, 255, .98), inset 0 -2px 7px rgba(98, 145, 223, .08), 0 12px 28px rgba(48, 94, 170, .09);
}
:global([data-theme="light"] .checkout-form .checkout-glass-field:focus-within) {
  border-color: #4d8de9;
  box-shadow: inset 0 1px #fff, 0 0 0 3px rgba(70, 135, 227, .16);
}
:global([data-theme="light"] .checkout-form .checkout-glass-field--error) {
  border-color: #d84b62;
}
:global([data-theme="light"] .checkout-form .checkout-glass-field input),
:global([data-theme="light"] .checkout-form .checkout-glass-field textarea),
:global([data-theme="light"] .checkout-form .checkout-offer-card .promo-code-input),
:global([data-theme="light"] .checkout-form .checkout-points-input input) {
  color: #10284f;
}
:global([data-theme="light"] .checkout-form .checkout-glass-field input::placeholder),
:global([data-theme="light"] .checkout-form .checkout-glass-field textarea::placeholder),
:global([data-theme="light"] .checkout-form .checkout-offer-card .promo-code-input::placeholder),
:global([data-theme="light"] .checkout-form .checkout-points-input input::placeholder) {
  color: #627a9e;
}
:global([data-theme="light"] .checkout-form .checkout-offer-card .promo-code-input),
:global([data-theme="light"] .checkout-form .checkout-points-input) {
  border-color: rgba(109, 151, 217, .48);
  background: rgba(255, 255, 255, .64);
  box-shadow: inset 0 1px rgba(255, 255, 255, .95);
}
:global([data-theme="light"] .checkout-form .checkout-offer-card__balance) {
  background: rgba(58, 119, 215, .12);
  color: #28559f;
}
:global([data-theme="light"] .checkout-form .checkout-offer-card .promo-code-clear) {
  color: #2458ac;
}
:global([data-theme="light"] .checkout-form .checkout-remember) {
  color: #173259;
}
:global([data-theme="light"] .checkout-form .consent-item input[type="checkbox"]) {
  border-color: #6c9de4;
  background: rgba(255, 255, 255, .8);
}
:global([data-theme="light"] .checkout-form .consent-item input:checked) {
  background: #8db8f6;
}
:global([data-theme="light"] .checkout-form .consent-item) {
  color: #203a60;
}
:global([data-theme="light"] .checkout-form .consent-item a) {
  color: #1e5bc2;
}
:global([data-theme="light"] .checkout-form .consent-item--error),
:global([data-theme="light"] .checkout-form .form-validation-card__title),
:global([data-theme="light"] .checkout-form .form-validation-card__list) {
  color: #a82e47;
}
:global([data-theme="light"] .checkout-form .promo-code-status--success) { color: #187044; }
:global([data-theme="light"] .checkout-form .promo-code-status--error) { color: #b02f45; }
:global([data-theme="light"] .checkout-form .checkout-form__molecule) { opacity: .25; }

@media (max-width: 1100px) { .checkout-form__contacts { grid-template-columns: repeat(2, minmax(0, 1fr)); } .checkout-form__contacts .form-group:last-child { grid-column: 1 / -1; } }
@media (max-width: 1000px) { .checkout-form__offers { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 700px) { .checkout-form { width: calc(100% + 4rem); margin-left: -2rem; padding: 1.25rem; border-radius: 18px; } .checkout-form__contacts, .checkout-form__offers { grid-template-columns: minmax(0, 1fr); gap: .25rem; } .checkout-form__contacts .form-group:last-child { grid-column: auto; } .checkout-form .checkout-form__heading { margin-bottom: 1.5rem; } .checkout-form .checkout-glass-field { height: 58px; } .checkout-form .checkout-glass-field--textarea { height: auto; } .checkout-form .checkout-glass-field textarea { min-height: 96px; } .checkout-form .checkout-offer-card { margin-bottom: .75rem; padding: 1rem; } .checkout-form .checkout-offer-card__head { flex-wrap: wrap; } .checkout-form .checkout-offer-card__balance { margin-left: auto; } .checkout-form .checkout-remember { align-items: flex-start; line-height: 1.4; } .checkout-form__molecule { opacity: .2; } }
@media (max-width: 390px) { .checkout-form .checkout-offer-card .promo-code-controls { grid-template-columns: minmax(0, 1fr) 105px; gap: .5rem; } .checkout-form .checkout-offer-card .promo-code-input, .checkout-form .checkout-points-input, .checkout-form .checkout-apply-button { height: 50px; } .checkout-form .checkout-points-input { padding: 0 .6rem; } .checkout-form .checkout-points-input span { font-size: .75rem; } }

@media (max-width: 1100px) {
  .cart__summary-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
  }
}

.pending-payment-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 1.25rem;
  align-items: center;
  margin-bottom: 1.5rem;
  padding: 1.25rem;
  border: 1px solid rgba(165, 183, 255, 0.35);
  border-radius: 22px;
  background:
    radial-gradient(circle at 15% 15%, rgba(165, 183, 255, 0.18), transparent 34%),
    linear-gradient(135deg, rgba(34, 36, 50, 0.96), rgba(18, 19, 28, 0.96));
  color: #fff;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.22);
}

[data-theme="light"] .pending-payment-card {
  border-color: rgba(40, 89, 212, 0.28);
  background:
    radial-gradient(circle at 15% 15%, rgba(92, 139, 248, 0.18), transparent 36%),
    linear-gradient(135deg, #f3f7ff, #ffffff);
  color: #172340;
  box-shadow: 0 18px 44px rgba(42, 76, 148, 0.12);
}

.pending-payment-card__icon {
  width: 54px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  color: var(--accent);
  background: rgba(165, 183, 255, 0.16);
}

[data-theme="light"] .pending-payment-card__icon {
  background: rgba(40, 89, 212, 0.11);
}

.pending-payment-card__eyebrow {
  display: inline-flex;
  margin-bottom: 0.35rem;
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.pending-payment-card h3 {
  margin: 0 0 0.35rem;
  font-family: var(--font-display);
  font-size: 1.15rem;
}

.pending-payment-card p {
  margin: 0;
  color: rgba(235, 240, 255, 0.72);
  line-height: 1.5;
}

[data-theme="light"] .pending-payment-card p {
  color: rgba(23, 35, 64, 0.72);
}

.pending-payment-card__actions {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.pending-payment-card__actions .btn {
  white-space: nowrap;
}

.pending-payment-card__error {
  margin-top: 0.6rem;
  color: #fecaca;
  font-size: 0.9rem;
}

[data-theme="light"] .pending-payment-card__error {
  color: #b4233c;
}

.summary-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.summary-header h3 {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 700;
}

.item-count {
  font-size: 0.8rem;
  color: var(--text-muted);
  background: var(--bg-secondary);
  padding: 0.35rem 0.75rem;
  border-radius: 100px;
}

.order-composition {
  margin-bottom: 2rem;
}

.order-composition__heading {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.85rem;
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.order-composition__list {
  display: grid;
  gap: 0.65rem;
  padding: 0;
  margin: 0;
  list-style: none;
}

.order-composition__item {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
  min-width: 0;
  padding: 0.7rem 0.9rem 0.7rem 0.7rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 16px;
}

.order-composition__image {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  overflow: hidden;
  border-radius: 11px;
  background: #fff;
  color: #5a72ac;
  font-family: var(--font-display);
  font-size: 0.85rem;
  font-weight: 700;
}

.order-composition__image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.order-composition__details {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.35;
}

.order-composition__details strong {
  overflow-wrap: anywhere;
  color: var(--text-primary);
  font-size: 0.9rem;
  font-weight: 650;
}

.order-composition__price {
  color: var(--accent);
  font-family: var(--font-display);
  font-size: 0.98rem;
  white-space: nowrap;
}

@media (max-width: 520px) {
  .order-composition__item {
    grid-template-columns: 52px minmax(0, 1fr);
    gap: 0.7rem;
    padding: 0.65rem;
  }

  .order-composition__image {
    width: 52px;
    height: 52px;
  }

  .order-composition__price {
    grid-column: 2;
    margin-top: -0.25rem;
  }
}

.summary-items {
  margin-bottom: 1rem;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  padding: 0.875rem 0;
  font-size: 0.9375rem;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border);
}

.summary-row-muted {
  color: var(--text-muted);
}

.summary-row-muted span:last-child {
  color: var(--text-muted);
  text-decoration: line-through;
}

.summary-row-cdek-recipient {
  align-items: center;
  color: #a6b9f8;
}

.summary-row-cdek-recipient span:first-child {
  color: var(--text-secondary);
}

.summary-row-cdek-recipient span:last-child {
  max-width: 55%;
  color: #a6b9f8;
  font-size: 0.82rem;
  font-weight: 700;
  text-align: right;
}

.delivery-price {
  color: var(--accent);
  font-weight: 700;
}

.delivery-calc {
  color: var(--text-muted);
  font-style: italic;
}

.delivery-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.125rem;
}

.delivery-period {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.delivery-details-card {
  background: var(--bg-secondary);
  border-radius: 10px;
  padding: 1rem;
  margin-bottom: 1rem;
}

.addition-delivery-card {
  border: 1px solid rgba(166, 185, 248, 0.18);
}

.delivery-detail-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border);
  font-weight: 700;
  font-size: 0.875rem;
}

.delivery-detail-row {
  display: flex;
  justify-content: space-between;
  padding: 0.375rem 0;
  font-size: 0.8125rem;
}

.addition-warning {
  margin-top: 0.75rem;
  padding: 0.7rem;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.12);
  color: #ffd28a;
  font-size: 0.82rem;
  line-height: 1.4;
}

.delivery-detail-row span:first-child {
  color: var(--text-muted);
}

.delivery-detail-row span:last-child {
  font-weight: 600;
}

.cdek-recipient-payment-note {
  display: flex;
  gap: 0.75rem;
  margin: 0.85rem 0;
  padding: 0.85rem;
  border: 1px solid rgba(166, 185, 248, 0.25);
  border-radius: 12px;
  background:
    linear-gradient(135deg, rgba(166, 185, 248, 0.14), rgba(34, 197, 94, 0.08)),
    rgba(166, 185, 248, 0.06);
}

.cdek-recipient-payment-note__icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 12px;
  color: #a6b9f8;
  background: rgba(166, 185, 248, 0.15);
}

.cdek-recipient-payment-note strong {
  display: block;
  margin-bottom: 0.25rem;
  color: var(--text-primary);
  font-size: 0.88rem;
}

.cdek-recipient-payment-note p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.78rem;
  line-height: 1.45;
}

.summary-total {
  display: flex;
  justify-content: space-between;
  padding: 1.25rem 0;
  margin-bottom: 2rem;
}

.promo-code-card {
  margin-bottom: 1rem;
  padding: 0.9rem;
  border: 1px solid var(--border);
  background: var(--bg-secondary);
  border-radius: 10px;
}

.partner-balance-card {
  border-color: rgba(34, 197, 94, 0.3);
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.08), rgba(34, 197, 94, 0.03));
}

.user-points-card {
  border-color: rgba(152, 177, 255, 0.36);
  background: linear-gradient(135deg, rgba(152, 177, 255, 0.12), rgba(35, 50, 92, 0.08));
}

.promo-code-label {
  display: block;
  margin-bottom: 0.45rem;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
}

.promo-code-controls {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.promo-code-input {
  flex: 1;
}

.promo-code-clear {
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  border-radius: 8px;
  padding: 0.55rem 0.7rem;
  font-size: 0.78rem;
  cursor: pointer;
}

.promo-code-clear:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.promo-code-hint {
  margin: 0.45rem 0 0;
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.35;
}

.promo-code-status {
  margin: 0.45rem 0 0;
  font-size: 0.76rem;
  line-height: 1.35;
  font-weight: 600;
}

.promo-code-status--success {
  color: #22c55e;
}

.promo-code-status--error {
  color: #ef4444;
}

.promo-code-status--info {
  color: var(--accent);
}

.form-validation-card {
  margin: 0.5rem 0 1rem;
  padding: 0.9rem 1rem;
  border-radius: 12px;
  border: 1px solid rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.1);
}

.form-validation-card__title {
  font-weight: 700;
  font-size: 0.9rem;
  color: #fecaca;
  margin-bottom: 0.45rem;
}

.form-validation-card__list {
  margin: 0;
  padding-left: 1.1rem;
  color: #fee2e2;
  font-size: 0.84rem;
  line-height: 1.45;
}

.required-note {
  margin: 0 0 0.75rem;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.required-mark {
  color: #ef4444;
  font-weight: 700;
}

.optional-mark {
  color: var(--text-muted);
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
}

.summary-total span:first-child {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
}

.summary-row-discount span:first-child {
  color: #22c55e;
}

.summary-row-discount span:last-child {
  color: #22c55e;
  font-weight: 700;
}

.summary-row-discount--partner span:first-child,
.summary-row-discount--partner span:last-child {
  color: #16a34a;
}

.summary-row-discount--points span:first-child,
.summary-row-discount--points span:last-child {
  color: var(--accent);
}

.total-value {
  font-family: var(--font-mono);
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--accent);
}

.addition-checkout-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.25rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
}

.addition-checkout-card p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
  line-height: 1.5;
}

/* Pickup Section */
.pickup-section {
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border-radius: 12px;
}

.pickup-section--error {
  border: 1px solid rgba(239, 68, 68, 0.45);
}

.pickup-section h4 {
  font-family: var(--font-display);
  font-size: 0.9rem;
  font-weight: 700;
  margin-bottom: 1rem;
  color: var(--text-secondary);
}

/* Delivery Type Options */
.delivery-type-options {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.delivery-type-option {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.85rem;
  min-height: 74px;
  padding: 0.9rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
}

.delivery-type-option:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.delivery-type-option.selected {
  border-color: var(--accent);
  background: linear-gradient(135deg, var(--accent-dim), rgba(166, 185, 248, 0.04));
}

.delivery-type-option--disabled {
  cursor: not-allowed;
  position: relative;
  overflow: hidden;
  opacity: 0.78;
  border-color: rgba(245, 158, 11, 0.38);
  background:
    radial-gradient(circle at 100% 0, rgba(245, 158, 11, 0.16), transparent 36%),
    linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(166, 185, 248, 0.03)),
    var(--bg-card);
}

.delivery-type-option--disabled::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    -45deg,
    transparent 0,
    transparent 9px,
    rgba(245, 158, 11, 0.055) 9px,
    rgba(245, 158, 11, 0.055) 10px
  );
}

.delivery-type-option--disabled:hover {
  border-color: rgba(245, 158, 11, 0.46);
  transform: none;
}

.delivery-type-option--blocked {
  cursor: not-allowed;
  opacity: 0.86;
  border-color: rgba(255, 95, 103, 0.36);
  background:
    radial-gradient(circle at 100% 0, rgba(255, 95, 103, 0.12), transparent 34%),
    var(--bg-card);
}

.delivery-type-option--blocked:hover {
  border-color: rgba(255, 95, 103, 0.48);
  transform: none;
}

.delivery-type-option input {
  display: none;
}

.option-icon {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
  border-radius: 8px;
  color: var(--text-secondary);
}

.option-icon svg {
  display: block;
}

.delivery-type-option.selected .option-icon {
  background: var(--accent);
  color: var(--bg-primary);
}

.option-content {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.option-content strong {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  font-size: 0.875rem;
  line-height: 1.2;
}

.option-content span {
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.35;
}

.option-content .option-note {
  color: var(--accent);
  font-weight: 800;
}

.option-content .option-note--warning {
  color: #ff6b75;
}

.option-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  justify-self: end;
}

.option-price {
  white-space: nowrap;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.option-price--free {
  color: var(--accent);
}

.option-unavailable-badge {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0.25rem 0.55rem;
  border: 1px solid rgba(245, 158, 11, 0.34);
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
  font-size: 0.64rem;
  font-weight: 900;
  letter-spacing: 0.02em;
  line-height: 1;
}

.option-unavailable-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 0 6px rgba(245, 158, 11, 0.14);
}

.option-check {
  width: 18px;
  height: 18px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--bg-secondary);
  position: relative;
  flex-shrink: 0;
}

.delivery-type-option.selected .option-check {
  border-color: var(--accent);
  background: var(--accent);
}

.delivery-type-option.selected .option-check::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 3px;
  width: 5px;
  height: 9px;
  border: solid var(--bg-primary);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.pickup-map-card {
  position: relative;
  min-height: 250px;
  margin: 0.25rem 0 1rem;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: #151925;
  box-shadow: 0 18px 44px rgba(4, 7, 16, 0.22);
  isolation: isolate;
}

.pickup-map-card__map {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  filter: saturate(0.82) contrast(1.05);
}

.pickup-map-card__shade {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(9, 11, 18, 0.42) 0%, transparent 38%),
    linear-gradient(0deg, rgba(9, 11, 18, 0.58) 0%, transparent 45%);
}

.pickup-map-card__place {
  position: absolute;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  color: #f8fafc;
  text-decoration: none;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.pickup-map-card__place {
  top: 14px;
  left: 14px;
  max-width: calc(100% - 28px);
  padding: 0.6rem 0.7rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 13px;
  background: rgba(17, 20, 30, 0.88);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
}

.pickup-map-card__pin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 11px;
  background: #ff4d45;
  box-shadow: 0 8px 18px rgba(255, 77, 69, 0.3);
}

.pickup-map-card__place > span:nth-child(2) {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.08rem;
}

.pickup-map-card__place strong {
  font-size: 0.82rem;
  line-height: 1.2;
}

.pickup-map-card__place small {
  color: rgba(248, 250, 252, 0.62);
  font-size: 0.66rem;
  line-height: 1.25;
}

.pickup-map-card__external {
  flex: 0 0 auto;
  margin-left: 0.3rem;
  color: rgba(248, 250, 252, 0.6);
}

.pickup-map-card__place:hover {
  transform: translateY(-2px);
  border-color: rgba(166, 185, 248, 0.75);
  background: rgba(26, 30, 43, 0.96);
}

.payment-method-card {
  margin: 1rem 0 1.25rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background:
    radial-gradient(circle at top right, rgba(166, 185, 248, 0.14), transparent 34%),
    var(--bg-secondary);
}

.payment-method-header {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin-bottom: 0.85rem;
}

.payment-method-header h4 {
  margin: 0;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 0.95rem;
}

.payment-method-eyebrow {
  color: var(--accent);
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.payment-method-options {
  display: grid;
  gap: 0.7rem;
}

.payment-method-option {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 0.8rem;
  padding: 0.85rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
}

.payment-method-option:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.payment-method-option.selected {
  border-color: var(--accent);
  background: linear-gradient(135deg, var(--accent-dim), rgba(166, 185, 248, 0.05));
}

.payment-method-option input {
  display: none;
}

.payment-method-icon {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  color: var(--text-secondary);
  background: var(--bg-secondary);
}

.payment-method-option.selected .payment-method-icon {
  color: var(--bg-primary);
  background: var(--accent);
}

.payment-method-content {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
  min-width: 0;
}

.payment-method-content strong {
  color: var(--text-primary);
  font-size: 0.88rem;
  line-height: 1.2;
}

.payment-method-content small {
  color: var(--text-muted);
  font-size: 0.74rem;
  line-height: 1.35;
}

.payment-method-check {
  width: 18px;
  height: 18px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-secondary);
  position: relative;
}

.payment-method-option.selected .payment-method-check {
  border-color: var(--accent);
  background: var(--accent);
}

.payment-method-option.selected .payment-method-check::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 3px;
  width: 5px;
  height: 9px;
  border: solid var(--bg-primary);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.favorite-pickup-panel {
  margin-bottom: 1rem;
  padding: 1rem;
  border: 1px solid rgba(245, 190, 97, 0.42);
  border-radius: 1rem;
  background: linear-gradient(125deg, rgba(245, 190, 97, 0.11), transparent 64%), var(--bg-secondary);
}
.favorite-pickup-panel__heading { display: flex; align-items: end; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.8rem; }
.favorite-pickup-panel__heading > div { display: grid; gap: 0.2rem; }
.favorite-pickup-panel__heading strong { color: var(--text-primary); font-size: 0.96rem; }
.favorite-pickup-panel__heading small { color: var(--text-muted); font-size: 0.72rem; text-align: right; }
.favorite-pickup-panel__eyebrow { color: #d9a64d; font-size: 0.63rem; font-weight: 800; letter-spacing: 0.14em; }
.favorite-pickup-panel__list { display: grid; gap: 0.4rem; max-height: 290px; overflow-y: auto; }
.favorite-pickup-panel__item { display: flex; align-items: center; gap: 0.6rem; padding: 0.65rem; border: 1px solid var(--border); border-radius: 0.8rem; background: var(--bg-primary); }
.favorite-pickup-panel__details { display: grid; gap: 0.15rem; min-width: 0; flex: 1; overflow-wrap: anywhere; }
.favorite-pickup-panel__details strong { color: var(--text-primary); font-size: 0.82rem; }
.favorite-pickup-panel__details small { color: var(--text-muted); line-height: 1.35; }
.favorite-pickup-panel__select { padding: 0.55rem 0.75rem; border: 1px solid rgba(245, 190, 97, 0.58); border-radius: 0.6rem; background: rgba(245, 190, 97, 0.1); color: var(--text-primary); font: inherit; font-size: 0.78rem; font-weight: 700; cursor: pointer; }
.favorite-pickup-panel__select:hover:not(:disabled) { background: rgba(245, 190, 97, 0.2); }
.favorite-pickup-panel__select:disabled { opacity: 0.6; cursor: wait; }
.pickup-favorite-toggle { display: inline-flex; align-items: center; justify-content: center; min-width: 38px; min-height: 38px; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-radius: 0.6rem; background: var(--bg-secondary); color: var(--text-muted); font: inherit; font-size: 1.15rem; line-height: 1; white-space: nowrap; cursor: pointer; }
.pickup-favorite-toggle:hover:not(:disabled) { border-color: #e4b660; color: #e4b660; }
.pickup-favorite-toggle.is-favorite { border-color: rgba(245, 190, 97, 0.6); background: rgba(245, 190, 97, 0.14); color: #e8b25e; }
[data-theme="light"] .pickup-favorite-toggle.is-favorite { color: #85560b; border-color: #c49339; background: #fff0c9; }
[data-theme="light"] .favorite-pickup-panel__eyebrow { color: #85560b; }
.pickup-favorite-toggle:disabled { opacity: 0.6; cursor: wait; }
.selected-pickup__actions { display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem; margin-top: 0.75rem; }
.selected-pickup__actions .btn-change-pickup { margin-top: 0; }

.recent-pickup-panel {
  margin-bottom: 1.25rem;
  padding: 1.1rem;
  border: 1px solid var(--border);
  border-radius: 1.15rem;
  background: linear-gradient(135deg, rgba(158, 182, 255, 0.12), rgba(158, 182, 255, 0.025) 65%), var(--bg-secondary);
}

.recent-pickup-panel__heading {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.85rem;
  color: var(--text-primary);
}

.recent-pickup-panel__heading strong { font-size: 0.95rem; }
.recent-pickup-panel__eyebrow { color: var(--accent); font-size: 0.65rem; font-weight: 800; letter-spacing: 0.14em; }
.recent-pickup-list { display: grid; gap: 0.55rem; }
.recent-pickup-card {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 0.8rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}
.recent-pickup-card__pin {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  flex: none;
  border-radius: 0.6rem;
  background: rgba(158, 182, 255, 0.14);
  color: var(--accent);
  font-size: 1.15rem;
}
.recent-pickup-card__details { display: grid; gap: 0.15rem; min-width: 0; flex: 1; }
.recent-pickup-card__details strong { font-size: 0.86rem; line-height: 1.35; overflow-wrap: anywhere; }
.recent-pickup-card__details small { color: var(--text-muted); line-height: 1.35; overflow-wrap: anywhere; }
.recent-pickup-card__source { color: var(--accent); font-size: 0.68rem; font-weight: 700; }
.recent-pickup-card__choose {
  flex: none;
  padding: 0.55rem 0.8rem;
  border: 1px solid var(--accent);
  border-radius: 0.6rem;
  background: rgba(158, 182, 255, 0.12);
  color: var(--text-primary);
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}
.recent-pickup-card__choose:hover:not(:disabled) { background: rgba(158, 182, 255, 0.22); }
.recent-pickup-card__choose:disabled, .recent-cities button:disabled { opacity: 0.6; cursor: wait; }
.recent-cities { display: grid; gap: 0.5rem; margin-top: 0.9rem; color: var(--text-muted); font-size: 0.8rem; }
.recent-cities__chips { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.recent-cities button {
  padding: 0.45rem 0.7rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-primary);
  color: var(--text-primary);
  font: inherit;
  cursor: pointer;
}
.recent-cities button:hover:not(:disabled) { border-color: var(--accent); }

@media (max-width: 640px) {
  .recent-pickup-panel { padding: 0.85rem; }
  .recent-pickup-card { flex-wrap: wrap; }
  .recent-pickup-card__choose { width: 100%; }
  .pickup-search { flex-wrap: wrap; }
  .pickup-search .input { min-width: 100%; }
  .pickup-search .btn { width: 100%; }
}

.pickup-search {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 0.4rem;
}

.pickup-city-input { position: relative; flex: 1; min-width: 0; }
.pickup-city-input .input { width: 100%; }
.pickup-city-suggestions { position: absolute; z-index: 30; top: calc(100% + 6px); left: 0; right: 0; max-height: 290px; overflow-y: auto; padding: 6px; border: 1px solid var(--border-hover, var(--border)); border-radius: 13px; background: var(--bg-secondary); box-shadow: 0 18px 40px rgba(0, 0, 0, .3); }
.pickup-city-suggestions button { display: flex; flex-direction: column; width: 100%; gap: 3px; padding: 10px 12px; border: 0; border-radius: 9px; background: transparent; color: var(--text-primary); text-align: left; cursor: pointer; }
.pickup-city-suggestions button:hover, .pickup-city-suggestions button.is-active, .pickup-city-suggestions button:focus-visible { background: rgba(128, 164, 255, .17); outline: none; }
.pickup-city-suggestions button strong { font-size: .88rem; }
.pickup-city-suggestions button small, .pickup-city-suggestions__loading { color: var(--text-muted); font-size: .75rem; }
.pickup-city-suggestions__loading { display: block; padding: 12px; }

.pickup-search .input {
  flex: 1;
}

.pickup-search-hint {
  margin: 0 0 1rem;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.4;
}

.pickup-filter {
  margin-bottom: 0.75rem;
}

.loading-pickup {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  color: var(--text-muted);
  font-size: 0.9rem;
}

.found-info {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.pickup-explorer { display: grid; gap: 0.8rem; margin-top: 1rem; }
.pickup-explorer__toolbar { display: flex; align-items: end; gap: 0.7rem; flex-wrap: wrap; }
.pickup-explorer__field { display: grid; gap: 0.35rem; flex: 1 1 220px; min-width: 0; color: var(--text-muted); font-size: 0.78rem; }
.pickup-explorer__field .input { width: 100%; margin: 0; color: var(--text-primary); background: var(--bg-secondary); }
.pickup-explorer__hours { flex: 0 1 185px; }
.pickup-explorer__geo {
  min-height: 46px;
  padding: 0.7rem 1rem;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--accent-dim);
  color: var(--text-primary);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}
.pickup-explorer__geo:hover:not(:disabled) { border-color: var(--text-primary); }
.pickup-explorer__geo:disabled { cursor: wait; opacity: 0.7; }
.pickup-explorer__favorite-filter { min-height: 46px; padding: 0.6rem 0.8rem; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-secondary); color: var(--text-muted); font: inherit; font-size: 0.8rem; cursor: pointer; }
.pickup-explorer__favorite-filter.is-active { border-color: rgba(245, 190, 97, 0.6); background: rgba(245, 190, 97, 0.13); color: var(--text-primary); }
.pickup-explorer__favorite-filter:disabled { opacity: 0.5; cursor: not-allowed; }
.pickup-explorer__notice { margin: 0; color: var(--text-muted); font-size: 0.8rem; line-height: 1.45; }
.pickup-explorer__map-action { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
.pickup-explorer__map-action > span { color: var(--text-muted); font-size: 0.8rem; }
.pickup-explorer__map-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 0.65rem; min-height: 46px; padding: 0.7rem 1rem; border: 1px solid var(--accent); border-radius: 11px; background: var(--accent-dim); color: var(--text-primary); font: inherit; font-size: 0.86rem; font-weight: 700; cursor: pointer; transition: background 180ms ease, border-color 180ms ease, transform 180ms ease; }
.pickup-explorer__map-toggle > span { margin-left: 0.3rem; color: var(--accent); font-size: 1.1rem; }
.pickup-explorer__map-toggle:hover { border-color: var(--text-primary); background: rgba(143, 170, 255, 0.18); transform: translateY(-2px); }
.pickup-explorer__map-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.pickup-explorer__content { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(220px, 0.85fr); gap: 0.8rem; min-width: 0; }
.pickup-explorer__content--list-only { grid-template-columns: minmax(0, 1fr); }
.pickup-explorer__map-column, .pickup-explorer__list-column { min-width: 0; }
.pickup-explorer__list-column { display: flex; flex-direction: column; padding: 0.65rem; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-secondary); }
.pickup-explorer__count { padding: 0.45rem 0.35rem 0.7rem; color: var(--text-muted); font-size: 0.76rem; }
.pickup-explorer__list-column .pickup-list { max-height: 376px; }
.pickup-explorer__list-entry { position: relative; display: grid; gap: 0.35rem; }
.pickup-explorer__item { width: 100%; min-height: 76px; padding-right: 3.75rem; text-align: left; color: var(--text-primary); font: inherit; }
.pickup-explorer__list-favorite { position: absolute; z-index: 1; top: 0.6rem; right: 0.6rem; width: 38px; height: 38px; }
.pickup-explorer__list-favorite:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pickup-explorer__item .point-content { min-width: 0; overflow-wrap: anywhere; }
.pickup-explorer__distance { color: var(--accent); font-size: 0.76rem; }
.pickup-explorer__list-confirm { justify-self: end; padding: 0.55rem 0.7rem; border: 1px solid var(--accent); border-radius: 9px; background: var(--accent-dim); color: var(--text-primary); font: inherit; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
.pickup-explorer__preview { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; min-width: 0; margin-top: 0.65rem; padding: 0.9rem; border: 1px solid var(--accent); border-radius: 12px; background: var(--bg-card); }
.pickup-explorer__preview > div:first-child { display: grid; flex: 1 1 260px; min-width: 0; gap: 0.25rem; overflow-wrap: anywhere; }
.pickup-explorer__preview strong { color: var(--text-primary); font-size: 0.9rem; }
.pickup-explorer__preview span, .pickup-explorer__preview small { color: var(--text-muted); font-size: 0.78rem; line-height: 1.4; }
.pickup-explorer__preview .btn { min-width: 0; font-size: 0.8rem; white-space: normal; }
.pickup-explorer__preview-actions { display: flex; flex: 0 1 auto; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.45rem; max-width: 100%; }

@media (max-width: 800px) {
  .pickup-explorer__content { grid-template-columns: minmax(0, 1fr); }
  .pickup-explorer__list-column .pickup-list { max-height: 260px; }
}

@media (max-width: 520px) {
  .favorite-pickup-panel__heading { align-items: start; flex-direction: column; }
  .favorite-pickup-panel__heading small { text-align: left; }
  .favorite-pickup-panel__item { flex-wrap: wrap; }
  .favorite-pickup-panel__details { flex-basis: 100%; }
  .favorite-pickup-panel__select { flex: 1; }
  .pickup-explorer__hours { flex: 1 1 130px; }
  .pickup-explorer__geo { width: 100%; }
  .pickup-explorer__map-toggle { width: 100%; }
  .pickup-explorer__preview { align-items: stretch; flex-direction: column; }
  .pickup-explorer__preview-actions { width: 100%; }
  .pickup-explorer__preview .btn { flex: 1; }
}

.field-error,
.field-hint {
  margin: 0.45rem 0 0;
  font-size: 0.8rem;
  line-height: 1.35;
}

.field-error {
  color: #ef4444;
}

.field-hint {
  color: #22c55e;
}

.pickup-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 200px;
  overflow-y: auto;
}

.no-points-found {
  color: var(--text-muted);
  font-size: 0.9rem;
  padding: 0.5rem 0.25rem;
}

.pickup-point {
  display: flex;
  padding: 0.75rem;
  background: var(--bg-card);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.pickup-point:hover {
  border-color: var(--accent);
}

.pickup-point.selected {
  border-color: var(--accent);
  background: var(--accent-dim);
}

.pickup-point input {
  margin-right: 0.75rem;
  margin-top: 0.25rem;
}

.point-content {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.point-content strong {
  font-size: 0.9rem;
}

.point-address,
.point-time {
  font-size: 0.8rem;
  color: var(--text-muted);
}

/* Selected Pickup */
.selected-pickup {
  margin-top: 1rem;
}

.selected-pickup .pickup-point {
  flex: 1;
}

.btn-change-pickup {
  margin-top: 0.75rem;
  padding: 0.5rem 1rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-muted);
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-change-pickup:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.courier-home-type {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  margin-top: 1rem;
}

.courier-home-type__option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.9rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  text-align: left;
  transition: border-color 0.25s ease, background 0.25s ease, color 0.25s ease, transform 0.25s ease;
}

.courier-home-type__option:hover {
  border-color: var(--border-hover);
  color: var(--text-primary);
  transform: translateY(-1px);
}

.courier-home-type__option.active {
  border-color: rgba(166, 185, 248, 0.65);
  background: var(--accent-dim);
  color: var(--accent);
  box-shadow: inset 0 0 0 1px rgba(166, 185, 248, 0.12);
}

.courier-home-type__option svg {
  flex: 0 0 auto;
}

.courier-home-type__option span {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.courier-home-type__option strong {
  font-size: 0.86rem;
  color: currentColor;
}

.courier-home-type__option small {
  margin-top: 0.15rem;
  color: var(--text-muted);
  font-size: 0.68rem;
  line-height: 1.3;
}

.courier-address-field {
  margin-top: 1rem;
}

.courier-details {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: linear-gradient(145deg, var(--bg-secondary), rgba(166, 185, 248, 0.04));
  animation: courier-details-reveal 0.3s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.courier-detail {
  min-width: 0;
  margin-bottom: 0;
}

.courier-detail label {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 1.25rem;
  white-space: nowrap;
}

.courier-detail label .required-mark {
  flex: 0 0 auto;
}

.courier-detail .input {
  width: 100%;
  padding: 0.75rem;
  text-align: center;
}

.courier-details__error {
  grid-column: 1 / -1;
  margin: 0;
}

@keyframes courier-details-reveal {
  from { opacity: 0; translate: 0 -8px; }
  to { opacity: 1; translate: 0 0; }
}

/* Form */
.checkout-form h4 {
  font-family: var(--font-display);
  font-size: 0.9rem;
  font-weight: 700;
  margin-bottom: 1rem;
  color: var(--text-secondary);
}

.form-group {
  margin-bottom: 1rem;
}

.form-group label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.input--error {
  border-color: rgba(239, 68, 68, 0.8) !important;
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.12);
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

@media (max-width: 640px) {
  .courier-home-type {
    grid-template-columns: 1fr;
  }

  .courier-details {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem;
    padding: 0.8rem;
  }

  .pickup-map-card {
    min-height: 220px;
    border-radius: 15px;
  }

  .pickup-map-card__place {
    top: 10px;
    left: 10px;
    max-width: calc(100% - 20px);
  }

}

.btn-submit {
  width: 100%;
  margin-top: 1rem;
  padding: 1rem;
}

.consents {
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.consents--error {
  padding: 0.6rem;
  border: 1px solid rgba(239, 68, 68, 0.35);
  border-radius: 10px;
}

.consent-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  font-size: 0.8rem;
  color: var(--text-secondary);
  line-height: 1.45;
  cursor: pointer;
}

.consent-item input[type="checkbox"] {
  margin-top: 0.15rem;
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
  flex-shrink: 0;
}

.consent-item a {
  color: var(--accent);
  text-decoration: underline;
}

.consent-item--error {
  color: #fecaca;
}

/* Modal Overlay */
.order-success-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
}

.payment-redirect-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background:
    radial-gradient(circle at 50% 42%, rgba(166, 185, 248, 0.18), transparent 34%),
    rgba(5, 6, 12, 0.86);
  backdrop-filter: blur(10px);
}

.payment-redirect-card {
  width: min(100%, 420px);
  padding: 2.4rem 2rem;
  border: 1px solid rgba(166, 185, 248, 0.24);
  border-radius: 22px;
  background:
    linear-gradient(145deg, rgba(166, 185, 248, 0.08), transparent 38%),
    var(--bg-card);
  text-align: center;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.42);
}

.payment-redirect-spinner {
  width: 58px;
  height: 58px;
  margin: 0 auto 1.25rem;
  border-radius: 50%;
  border: 3px solid rgba(166, 185, 248, 0.18);
  border-top-color: var(--accent);
  box-shadow: 0 0 28px rgba(166, 185, 248, 0.24);
  animation: checkoutSpin 0.9s linear infinite;
}

.payment-redirect-card h3 {
  font-family: var(--font-display);
  font-size: 1.35rem;
  margin-bottom: 0.7rem;
}

.payment-redirect-card p {
  color: var(--text-secondary);
  line-height: 1.55;
  margin: 0 auto 1.2rem;
}

.payment-redirect-steps {
  display: inline-flex;
  gap: 0.45rem;
}

.payment-redirect-steps span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.35;
  animation: checkoutPulse 1.2s ease-in-out infinite;
}

.payment-redirect-steps span:nth-child(2) {
  animation-delay: 0.16s;
}

.payment-redirect-steps span:nth-child(3) {
  animation-delay: 0.32s;
}

.spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-right-color: transparent;
  display: inline-block;
  flex: 0 0 auto;
  animation: checkoutSpin 0.8s linear infinite;
}

@keyframes checkoutSpin {
  to { transform: rotate(360deg); }
}

@keyframes checkoutPulse {
  0%, 100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.order-success-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 2.5rem;
  max-width: 420px;
  width: 100%;
  text-align: center;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.order-success-card .success-checkmark {
  color: var(--accent);
  margin-bottom: 1.5rem;
}

.order-success-card h3 {
  font-family: var(--font-display);
  font-size: 1.5rem;
  margin-bottom: 0.75rem;
}

.order-success-card p {
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.success-order-id {
  display: inline-block;
  background: var(--accent-dim);
  color: var(--accent);
  font-weight: 700;
  padding: 0.5rem 1rem;
  border-radius: 10px;
  margin-bottom: 1.5rem;
}

/* Error Card */
.order-error-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 2.5rem;
  max-width: 420px;
  width: 100%;
  text-align: center;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.order-error-card .error-icon {
  color: var(--danger);
  margin-bottom: 1.5rem;
}

.order-error-card h3 {
  font-family: var(--font-display);
  font-size: 1.5rem;
  margin-bottom: 0.75rem;
}

.order-error-card p {
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.error-order-id {
  display: inline-block;
  background: rgba(255, 100, 100, 0.1);
  color: var(--danger);
  font-weight: 700;
  padding: 0.5rem 1rem;
  border-radius: 10px;
  margin-bottom: 1.5rem;
}

.error-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: center;
}

.error-actions .btn {
  min-width: 120px;
}

/* Login Modal */
.login-modal {
  position: relative;
  padding: 0;
}

.login-icon {
  color: var(--accent);
  margin-bottom: 1rem;
}

.login-modal p {
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.login-form {
  width: 100%;
}

.login-error {
  color: var(--danger);
  font-size: 0.85rem;
  margin-bottom: 0.5rem;
  padding: 0.5rem;
  background: rgba(255, 100, 100, 0.1);
  border-radius: 8px;
  text-align: center;
}

.login-divider {
  text-align: center;
  color: var(--text-muted);
  margin: 1rem 0;
  font-size: 0.85rem;
}

.login-modal .btn-secondary {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  color: var(--text);
}

.login-modal .btn-secondary:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.btn-close-modal {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0.5rem;
  border-radius: 8px;
  transition: all 0.2s;
}

.btn-close-modal:hover {
  background: var(--bg-secondary);
  color: var(--text);
}

@media (max-width: 768px) {
  .checkout-support-notice {
    left: 1rem;
    right: 1rem;
    bottom: 5.25rem;
    width: auto;
  }

  .pending-payment-card {
    grid-template-columns: 1fr;
    gap: 1rem;
  }

  .pending-payment-card__actions {
    flex-direction: column;
    align-items: stretch;
  }

  .pending-payment-card__actions .btn {
    width: 100%;
    justify-content: center;
  }

  .cart__layout {
    grid-template-columns: 1fr;
    gap: 1rem;
  }

  .cart-header {
    display: none;
  }

  .cart-item {
    grid-template-columns: 1fr;
    gap: 0.75rem;
    padding: 1rem;
  }

  .col-product {
    align-items: flex-start;
  }

  .item-image {
    width: 64px;
    height: 64px;
  }

  .item-info h4 {
    font-size: 0.9rem;
    line-height: 1.35;
  }

  .col-qty,
  .col-price,
  .col-total {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
  }

  .col-qty::before {
    content: 'Количество';
    color: var(--text-muted);
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .col-price::before {
    content: 'Цена';
    color: var(--text-muted);
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .col-total::before {
    content: 'Сумма';
    color: var(--text-muted);
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .col-remove {
    justify-self: end;
  }

  .item-remove.col-remove {
    width: 40px;
    height: 40px;
    min-width: 40px;
    padding: 0;
    display: inline-flex;
    justify-content: center;
  }

  .cart-actions {
    padding: 0.75rem 1rem;
  }

  .addition-mode-card {
    padding: 1rem;
  }

  .addition-mode-card__head {
    align-items: flex-start;
    flex-direction: column;
  }

  .existing-order-item {
    grid-template-columns: 52px minmax(0, 1fr);
    align-items: start;
  }

  .existing-order-item .item-image {
    width: 52px;
    height: 52px;
  }

  .existing-order-item__meta {
    grid-column: 2;
    align-items: flex-start;
  }

  .addition-mode-actions .btn,
  .btn-cancel-addition {
    width: 100%;
    justify-content: center;
  }

  .cart-section-title {
    padding: 1rem;
  }

  .checkout-card {
    position: static;
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .delivery-price {
    font-size: 0.95rem;
  }

  .checkout-total {
    font-size: 1.5rem;
  }

  .order-summary-row {
    font-size: 0.875rem;
  }

  .delivery-type-options {
    gap: 0.6rem;
  }

  .delivery-type-option {
    grid-template-columns: 40px minmax(0, 1fr);
    align-items: start;
  }

  .delivery-type-option .option-icon {
    width: 40px;
    height: 40px;
  }

  .option-meta {
    grid-column: 2;
    justify-self: start;
    margin-top: 0.15rem;
  }
}

/* New Login Modal Styles */
.login-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(12px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
}

.login-modal-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 24px;
  padding: 2.5rem;
  max-width: 380px;
  width: 100%;
  text-align: center;
  box-shadow: 0 25px 80px rgba(0, 0, 0, 0.4);
  position: relative;
}

.login-modal-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: var(--bg-secondary);
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0.5rem;
  border-radius: 10px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.login-modal-close:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.login-modal-icon {
  width: 72px;
  height: 72px;
  margin: 0 auto 1.5rem;
  background: var(--accent-dim);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
}

.login-modal-title {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 800;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
}

.login-modal-subtitle {
  font-size: 0.9rem;
  color: var(--text-muted);
  margin-bottom: 1.75rem;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.login-input-group {
  text-align: left;
}

.login-input-group label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.login-input {
  width: 100%;
  padding: 0.875rem 1rem;
  background: var(--bg-secondary);
  border: 2px solid var(--border);
  border-radius: 12px;
  font-size: 0.9375rem;
  color: var(--text-primary);
  transition: all 0.2s;
}

.login-input:focus {
  outline: none;
  border-color: var(--accent);
  background: var(--bg-primary);
}

.login-input::placeholder {
  color: var(--text-muted);
}

.login-error {
  color: var(--danger);
  font-size: 0.8125rem;
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: rgba(255, 100, 100, 0.1);
  border-radius: 10px;
  text-align: center;
}

.login-btn {
  width: 100%;
  padding: 1rem;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.login-btn-primary {
  background: var(--accent);
  border: none;
  color: var(--bg-primary);
}

.login-btn-primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 25px rgba(163, 255, 18, 0.3);
}

.login-btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.login-or {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: var(--text-muted);
  font-size: 0.875rem;
}

.login-link {
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
  transition: color 0.2s;
}

.login-link:hover {
  color: var(--accent-hover);
  text-decoration: underline;
}
</style>

<style scoped src="./cartCheckout.css"></style>
<style scoped src="./cartPickup.css"></style>
