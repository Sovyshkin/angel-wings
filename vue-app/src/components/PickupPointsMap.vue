<template>
  <div class="pickup-map-shell">
    <div ref="mapElement" class="pickup-map" role="application" aria-label="Карта пунктов выдачи СДЭК"></div>
    <div v-if="mapState === 'ready' && mappablePoints.length" class="pickup-map-zoom" aria-label="Масштаб карты">
      <button type="button" aria-label="Приблизить карту" title="Приблизить" :disabled="mapZoom >= 19" @click.stop="changeZoom(1)">+</button>
      <button type="button" aria-label="Отдалить карту" title="Отдалить" :disabled="mapZoom <= 0" @click.stop="changeZoom(-1)">−</button>
    </div>
    <div v-if="mapState === 'ready' && mappablePoints.length" class="pickup-map-actions">
      <button type="button" class="pickup-map-actions__locate" aria-label="Показать моё местоположение" title="Моё местоположение" :disabled="geoBusy" @click.stop="emit('locate')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="7"/>
          <circle cx="12" cy="12" r="2"/>
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
        </svg>
      </button>
      <button type="button" class="pickup-map-actions__nearest" :disabled="geoBusy" @click.stop="emit('nearest')">{{ geoBusy ? 'Определяем…' : 'Ближайший ко мне' }}</button>
    </div>
    <p v-if="geoError" class="pickup-map-geo-error" role="alert">{{ geoError }}</p>
    <div v-if="mapState !== 'ready'" class="pickup-map-message" role="status">
      {{ mapState === 'loading' ? 'Загружаем карту ПВЗ…' : mapState === 'missing-key' ? 'Карта не настроена на сайте. Выберите ПВЗ в списке рядом.' : 'Не удалось загрузить карту. Выберите ПВЗ в списке рядом.' }}
    </div>
    <div v-else-if="points.length && !mappablePoints.length" class="pickup-map-message">У этих пунктов нет координат. Выберите ПВЗ в списке рядом.</div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { distanceKm, pickupCoordinates } from '../utils/pickupMap'
import { loadYandexMaps } from '../utils/yandexMaps'
import { resolvePickupMapKey } from '../utils/pickupMapConfig'

const props = defineProps({
  points: { type: Array, default: () => [] },
  activeCode: { type: String, default: '' },
  favoriteCodes: { type: Array, default: () => [] },
  userLocation: { type: Object, default: null },
  focusLocation: { type: Number, default: 0 },
  focusUserLocation: { type: Number, default: 0 },
  geoBusy: { type: Boolean, default: false },
  geoError: { type: String, default: '' }
})
const emit = defineEmits(['preview', 'locate', 'nearest'])
const mapElement = ref(null)
const mapState = ref('loading')
const mapZoom = ref(10)
const mappablePoints = computed(() => props.points.filter(point => pickupCoordinates(point)))
let ymaps = null
let map = null
let pointCollection = null
let userCollection = null
let resizeObserver = null
let unmounted = false
const markers = new Map()

function markerColor(code) {
  if (code === props.activeCode) return '#4468f6'
  return props.favoriteCodes.includes(code) ? '#e4a632' : '#8faaff'
}

function changeZoom(step) {
  if (!map) return
  map.setZoom(Math.max(0, Math.min(19, map.getZoom() + step)), { duration: 220 })
}

function fitPoints(collection, maxZoom = 14) {
  const count = collection.getGeoObjects ? collection.getGeoObjects().length : collection.getLength()
  if (!map || !count) return
  if (count === 1) {
    map.setCenter(collection.getBounds()[0], maxZoom)
    return
  }
  map.setBounds(collection.getBounds(), { zoomMargin: 36 }).then(() => {
    if (map && map.getZoom() > maxZoom) map.setZoom(maxZoom)
  })
}

function renderPoints(fit = true) {
  if (!map || !pointCollection) return
  pointCollection.removeAll()
  markers.clear()
  for (const point of mappablePoints.value) {
    const coordinates = pickupCoordinates(point)
    const marker = new ymaps.Placemark(
      [coordinates.latitude, coordinates.longitude],
      {},
      { preset: 'islands#circleDotIcon', iconColor: markerColor(point.code), hasBalloon: false, hasHint: false }
    )
    marker.events.add('click', () => emit('preview', point))
    markers.set(point.code, marker)
  }
  pointCollection.add([...markers.values()])
  if (fit) fitPoints(pointCollection)
}

function renderUser() {
  if (!map || !userCollection) return
  userCollection.removeAll()
  if (!props.userLocation) return
  const { latitude, longitude, accuracy } = props.userLocation
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return
  const position = [latitude, longitude]
  userCollection.add(new ymaps.Placemark(position, { hintContent: 'Вы здесь' }, {
    preset: 'islands#circleDotIcon', iconColor: '#2563eb', hasBalloon: false
  }))
  if (Number.isFinite(accuracy) && accuracy > 0 && accuracy < 5000) {
    userCollection.add(new ymaps.Circle([position, accuracy], {}, {
      strokeColor: '#3b82f6', strokeWidth: 1, fillColor: '#3b82f617'
    }))
  }
}

onMounted(async () => {
  await nextTick()
  if (!mapElement.value || unmounted) return
  try {
    const apiKey = await resolvePickupMapKey(import.meta.env.VITE_YANDEX_MAPS_API_KEY)
    if (unmounted) return
    if (!apiKey) {
      console.warn('[PickupPointsMap] Ключ JavaScript API отсутствует в сборке и настройках API')
      mapState.value = 'missing-key'
      return
    }
    ymaps = await loadYandexMaps(apiKey)
    if (unmounted || !mapElement.value) return
    map = new ymaps.Map(mapElement.value, {
      center: [55.75, 37.62], zoom: 10, controls: []
    }, { suppressMapOpenBlock: true })
    map.behaviors.enable(['scrollZoom', 'multiTouch'])
    map.events.add('boundschange', event => {
      if (event.get('newZoom') !== event.get('oldZoom')) mapZoom.value = event.get('newZoom')
    })
    pointCollection = new ymaps.Clusterer({ preset: 'islands#invertedBlueClusterIcons', groupByCoordinates: false, clusterDisableClickZoom: false, clusterOpenBalloonOnClick: false })
    userCollection = new ymaps.GeoObjectCollection()
    map.geoObjects.add(pointCollection).add(userCollection)
    renderPoints()
    renderUser()
    resizeObserver = new ResizeObserver(() => map?.container.fitToViewport())
    resizeObserver.observe(mapElement.value)
    mapState.value = 'ready'
  } catch (error) {
    console.error('[PickupPointsMap] Не удалось загрузить Яндекс Карты:', error)
    mapState.value = 'error'
  }
})

watch(() => props.points, () => renderPoints(), { deep: false })
watch(() => props.activeCode, code => {
  for (const [pointCode, marker] of markers) marker.options.set('iconColor', markerColor(pointCode))
  const marker = markers.get(code)
  if (marker) map?.panTo(marker.geometry.getCoordinates(), { flying: false })
})
watch(() => props.favoriteCodes, () => {
  for (const [pointCode, marker] of markers) marker.options.set('iconColor', markerColor(pointCode))
})
watch(() => props.userLocation, renderUser)
watch(() => props.focusUserLocation, () => {
  const { latitude, longitude } = props.userLocation || {}
  if (!map || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return
  map.setCenter([latitude, longitude], Math.max(map.getZoom(), 14), { duration: 350 })
})
watch(() => props.focusLocation, () => {
  if (!map || !props.userLocation) return
  const nearest = props.points.find(point => point.code === props.activeCode)
  const coordinates = pickupCoordinates(nearest)
  if (coordinates && distanceKm(props.userLocation, coordinates) <= 50) {
    const bounds = [
      [Math.min(props.userLocation.latitude, coordinates.latitude), Math.min(props.userLocation.longitude, coordinates.longitude)],
      [Math.max(props.userLocation.latitude, coordinates.latitude), Math.max(props.userLocation.longitude, coordinates.longitude)]
    ]
    map.setBounds(bounds, { zoomMargin: 42 }).then(() => {
      if (map && map.getZoom() > 14) map.setZoom(14)
    })
  } else {
    map.setCenter([props.userLocation.latitude, props.userLocation.longitude], 13, { duration: 350 })
  }
})

onUnmounted(() => {
  unmounted = true
  resizeObserver?.disconnect()
  map?.destroy()
  map = null
})
</script>

<style scoped>
.pickup-map-shell { position: relative; min-height: 420px; overflow: hidden; border-radius: 16px; border: 1px solid var(--border); background: var(--bg-secondary); }
.pickup-map { width: 100%; height: 420px; }
.pickup-map-zoom { position: absolute; z-index: 2; top: 14px; right: 14px; display: grid; overflow: hidden; border: 1px solid var(--border-hover); border-radius: 13px; background: color-mix(in srgb, var(--bg-secondary) 88%, transparent); box-shadow: 0 8px 24px rgba(0, 0, 0, .2); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.pickup-map-zoom button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; background: transparent; color: var(--text-primary); font: inherit; font-size: 26px; line-height: 1; cursor: pointer; touch-action: manipulation; transition: background 160ms ease, color 160ms ease; }
.pickup-map-zoom button + button { border-top: 1px solid var(--border); }
.pickup-map-zoom button:hover:not(:disabled), .pickup-map-zoom button:focus-visible { background: rgba(143, 170, 255, .2); color: #8faaff; }
.pickup-map-zoom button:focus-visible { outline: 2px solid #8faaff; outline-offset: -3px; }
.pickup-map-zoom button:disabled { opacity: .4; cursor: not-allowed; }
.pickup-map-actions { position: absolute; z-index: 2; top: 14px; left: 14px; display: flex; align-items: center; gap: 6px; max-width: calc(100% - 100px); }
.pickup-map-actions button { min-height: 40px; border: 1px solid var(--border-hover); border-radius: 11px; background: rgba(24, 26, 35, .93); color: #fff; font: inherit; cursor: pointer; box-shadow: 0 8px 24px rgba(0, 0, 0, .2); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); touch-action: manipulation; transition: background 160ms ease, border-color 160ms ease; }
.pickup-map-actions button:hover:not(:disabled), .pickup-map-actions button:focus-visible { border-color: #8faaff; background: rgba(42, 51, 77, .96); }
.pickup-map-actions button:focus-visible { outline: 2px solid #8faaff; outline-offset: 2px; }
.pickup-map-actions button:disabled { opacity: .6; cursor: wait; }
.pickup-map-actions__locate { display: grid; place-items: center; flex: 0 0 40px; width: 40px; padding: 0; }
.pickup-map-actions .pickup-map-actions__nearest { padding: 0 10px; font-size: .72rem; font-weight: 700; white-space: nowrap; }
.pickup-map-geo-error { position: absolute; z-index: 3; top: 64px; left: 14px; max-width: min(380px, calc(100% - 28px)); margin: 0; padding: 10px 12px; border: 1px solid rgba(246, 119, 119, .55); border-radius: 10px; background: rgba(24, 26, 35, .94); color: #fff; font-size: .8rem; line-height: 1.4; box-shadow: 0 8px 24px rgba(0, 0, 0, .2); }
.pickup-map-message { position: absolute; z-index: 1; inset: 0; display: grid; place-items: center; padding: 2rem; text-align: center; color: var(--text-muted); background: var(--bg-secondary); }
@media (max-width: 640px) { .pickup-map-shell { min-height: 340px; } .pickup-map { height: 340px; } .pickup-map-actions { top: 10px; left: 10px; } .pickup-map-actions__nearest { padding: 0 8px; } }
</style>
