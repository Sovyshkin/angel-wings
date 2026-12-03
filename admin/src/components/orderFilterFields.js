export const orderFilterGroups = [
  { title: 'Заказ и оплата', fields: [
    { key: 'statuses', label: 'Статус заказа', type: 'multi', options: [['PENDING','Ожидает'],['PROCESSING','В обработке'],['SHIPPED','Отправлен'],['DELIVERED','Доставлен'],['RETURNED','Возврат'],['CANCELLED','Отменён']] },
    { key: 'paymentStatuses', label: 'Статус оплаты', type: 'multi', options: [['PAID','Оплачен'],['PENDING','Не оплачен'],['FAILED','Ошибка оплаты'],['CASH_ON_DELIVERY','При получении']] },
    { key: 'paymentTypes', label: 'Способ оплаты', type: 'multi', options: [['sbp','СБП'],['card','Карта'],['tinkoff','Т-Pay'],['dolyame','Долями'],['digitalruble','Цифровой рубль'],['cash','Наличные'],['bank_transfer','Банковский перевод'],['external_card','Карта вне сайта'],['external_sbp','СБП вне сайта'],['cash_on_delivery','Курьеру'],['prepaid','Оплачено ранее'],['discount','Баллы и скидки'],['no_payment','Без оплаты'],['other','Другое'],['unknown','Не указан']] },
    { key: 'origin', label: 'Где создан заказ', options: [['CHECKOUT','На сайте'],['ADMIN_MANUAL','Вручную в админке']] },
    { key: 'amountMin', label: 'Сумма от, ₽', type: 'number' }, { key: 'amountMax', label: 'Сумма до, ₽', type: 'number' },
    { key: 'unpaidHours', label: 'Без оплаты дольше, часов', type: 'number', step: 1 }
  ] },
  { title: 'Доставка', fields: [
    { key: 'deliveryType', label: 'Способ доставки', options: [['cdek','СДЭК'],['courier','Наш курьер по Москве'],['self_pickup','Самовывоз'],['other','Другая доставка']] },
    { key: 'city', label: 'Город доставки', placeholder: 'Например, Москва' },
    { key: 'hasWaybill', label: 'Заказ зарегистрирован в СДЭК', type: 'boolean' }
  ] },
  { title: 'Товары', fields: [
    { key: 'productId', label: 'Товар', type: 'product' },
    { key: 'categoryId', label: 'Категория', type: 'category' },
    { key: 'dosage', label: 'Дозировка', placeholder: 'Например, 10 мг' },
    { key: 'quantityMin', label: 'Количество единиц от', type: 'number', step: 1 },
    { key: 'quantityMax', label: 'Количество единиц до', type: 'number', step: 1 },
    { key: 'hasManualItems', label: 'Есть товары, добавленные администратором', type: 'boolean' }
  ] },
  { title: 'Партнёры, скидки и баллы', fields: [
    { key: 'partnerId', label: 'Партнёр', type: 'partner' },
    { key: 'hasPartner', label: 'Есть партнёр', type: 'boolean' },
    { key: 'hasCommission', label: 'Есть начисленная комиссия', type: 'boolean' },
    { key: 'hasPromo', label: 'Применён промокод', type: 'boolean' },
    { key: 'hasDiscount', label: 'Есть скидка или списание баллов', type: 'boolean' },
    { key: 'hasClientPoints', label: 'Списаны клиентские баллы', type: 'boolean' },
    { key: 'hasPartnerPoints', label: 'Списаны партнёрские баллы', type: 'boolean' }
  ] },
  { title: 'Клиенты и источник', fields: [
    { key: 'registered', label: 'Клиент зарегистрирован', type: 'boolean' },
    { key: 'hasEdits', label: 'Состав заказа редактировали', type: 'boolean' },
    { key: 'utmSource', label: 'Источник UTM', placeholder: 'Например, yandex' }
  ] }
]
export const orderFilterFields = orderFilterGroups.flatMap(group => group.fields)
export function cleanOrderFilters(filters = {}) {
  return Object.fromEntries(orderFilterFields.map(field => [field.key, String(filters[field.key] ?? '').trim()]).filter(([, value]) => value))
}
export function orderFilterLabel(key, value) {
  const field = orderFilterFields.find(field => field.key === key)
  const label = String(value).split(',').map(v => field?.options?.find(option => option[0] === v)?.[1] || (field?.type === 'boolean' ? v === 'yes' ? 'Да' : 'Нет' : v)).join(', ')
  return `${field?.label || key}: ${label}`
}
