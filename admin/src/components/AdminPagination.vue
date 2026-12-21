<template>
  <nav v-if="totalPages > 1" class="admin-pagination" aria-label="Пагинация">
    <div class="admin-pagination__summary">
      {{ fromItem }}-{{ toItem }} из {{ total }}
    </div>

    <div class="admin-pagination__controls">
      <button
        type="button"
        class="admin-pagination__btn admin-pagination__btn--wide admin-pagination__previous"
        :disabled="!canScrollBack"
        aria-label="Прокрутить номера страниц назад"
        @click="scrollPages(-1)"
      >
        <span class="admin-pagination__label">Назад</span><span class="admin-pagination__arrow" aria-hidden="true">‹</span>
      </button>

      <div ref="pageList" class="admin-pagination__pages" :class="{ 'is-dragging': dragging }"
        :style="{ '--digits': String(totalPages).length }" role="group" aria-label="Номера страниц"
        @scroll.passive="updateScrollControls" @wheel="scrollWithWheel" @keydown="movePageFocus"
        @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag"
        @pointercancel="endDrag" @lostpointercapture="endDrag" @pointerleave="leavePageList"
        @click.capture="preventDragClick">
        <button v-for="number in totalPages" :key="number" type="button"
          class="admin-pagination__btn admin-pagination__page" :class="{ active: number === page }"
          :aria-current="number === page ? 'page' : undefined" :tabindex="number === page ? 0 : -1"
          :aria-label="`Страница ${number}`" @click="goTo(number)">
          {{ number }}
        </button>
      </div>

      <button
        type="button"
        class="admin-pagination__btn admin-pagination__btn--wide admin-pagination__next"
        :disabled="!canScrollForward"
        aria-label="Прокрутить номера страниц вперёд"
        @click="scrollPages(1)"
      >
        <span class="admin-pagination__label">Вперёд</span><span class="admin-pagination__arrow" aria-hidden="true">›</span>
      </button>
    </div>
  </nav>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  total: {
    type: Number,
    default: 0
  },
  page: {
    type: Number,
    default: 1
  },
  perPage: {
    type: Number,
    default: 20
  }
})

const emit = defineEmits(['update:page'])

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.perPage)))
const fromItem = computed(() => props.total ? ((props.page - 1) * props.perPage) + 1 : 0)
const toItem = computed(() => Math.min(props.total, props.page * props.perPage))

const pageList = ref(null)
const dragging = ref(false)
const canScrollBack = ref(false)
const canScrollForward = ref(false)
let dragStart = null
let suppressClick = false

function updateScrollControls() {
  const list = pageList.value
  const left = list?.scrollLeft ?? 0
  canScrollBack.value = left > 1
  canScrollForward.value = Boolean(list && left < list.scrollWidth - list.clientWidth - 1)
}

function scrollPages(direction) {
  const list = pageList.value
  if (list) list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: 'auto' })
}

function showPage(number, behavior = 'auto') {
  const list = pageList.value
  const button = list?.children[number - 1]
  if (!button) return
  list.scrollTo({
    left: button.offsetLeft + (button.offsetWidth - list.clientWidth) / 2,
    behavior
  })
}

watch([pageList, totalPages], ([list], _previous, onCleanup) => {
  if (!list) {
    updateScrollControls()
    return
  }
  const observer = new ResizeObserver(updateScrollControls)
  observer.observe(list)
  showPage(props.page, 'instant')
  updateScrollControls()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(() => props.page, page => showPage(page), { flush: 'post' })

function scrollWithWheel(event) {
  const list = pageList.value
  if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
  const maxScroll = list.scrollWidth - list.clientWidth
  if (event.deltaY < 0 ? list.scrollLeft <= 0 : list.scrollLeft >= maxScroll - 1) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? list.clientWidth : 1
  list.scrollBy({ left: event.deltaY * unit, behavior: 'instant' })
}

function startDrag(event) {
  suppressClick = false
  if (event.pointerType !== 'mouse' || event.button !== 0) return
  dragStart = { id: event.pointerId, x: event.clientX, left: pageList.value.scrollLeft }
}

function moveDrag(event) {
  if (!dragStart || event.pointerId !== dragStart.id) return
  const delta = event.clientX - dragStart.x
  if (!dragging.value && Math.abs(delta) < 6) return
  const list = pageList.value
  if (!dragging.value) {
    list.setPointerCapture(event.pointerId)
    dragging.value = true
    suppressClick = true
  }
  list.scrollTo({ left: dragStart.left - delta, behavior: 'instant' })
}

function endDrag(event) {
  if (!dragStart || event.pointerId !== dragStart.id) return
  dragStart = null
  dragging.value = false
}

function leavePageList(event) {
  if (!dragging.value) endDrag(event)
}

function preventDragClick(event) {
  if (!suppressClick || !event.detail) return
  event.preventDefault()
  event.stopPropagation()
  suppressClick = false
}

function movePageFocus(event) {
  const list = pageList.value
  const current = Array.from(list.children).indexOf(event.target)
  if (current < 0) return
  const destinations = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: totalPages.value - 1 }
  const next = destinations[event.key]
  if (next === undefined) return
  event.preventDefault()
  const index = Math.max(0, Math.min(totalPages.value - 1, next))
  list.children[index].focus({ preventScroll: true })
  showPage(index + 1)
}

function goTo(nextPage) {
  const safePage = Math.min(Math.max(1, nextPage), totalPages.value)
  if (safePage !== props.page) emit('update:page', safePage)
}
</script>

<style scoped>
.admin-pagination {
  container-type: inline-size;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background:
    radial-gradient(circle at 100% 0, rgba(159, 181, 255, 0.12), transparent 32%),
    var(--bg-secondary);
}

.admin-pagination__summary {
  color: var(--text-muted);
  font-size: 0.9rem;
  white-space: nowrap;
}

.admin-pagination__controls {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.45rem;
}

.admin-pagination__pages {
  display: flex;
  position: relative;
  min-width: 0;
  gap: 0.45rem;
  padding: 12px 10px 14px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-behavior: smooth;
  scrollbar-width: thin;
  scrollbar-color: var(--border-hover, var(--border)) transparent;
  cursor: grab;
  user-select: none;
}

.admin-pagination__pages.is-dragging,
.admin-pagination__pages.is-dragging button {
  cursor: grabbing;
}

.admin-pagination__page:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.admin-pagination__btn {
  min-width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 0.8rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-weight: 700;
  cursor: pointer;
  transition: var(--transition);
}

.admin-pagination__btn--wide {
  min-width: 88px;
}

.admin-pagination__btn:hover:not(:disabled),
.admin-pagination__btn.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #10121b;
  box-shadow: 0 12px 28px rgba(159, 181, 255, 0.18);
}

.admin-pagination__page:hover:not(:disabled),
.admin-pagination__page.active {
  box-shadow: 0 4px 10px -2px rgba(159, 181, 255, 0.32);
}

.admin-pagination__btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.admin-pagination__page {
  width: max(40px, calc(var(--digits) * 1ch + 14px));
  min-width: 0;
  padding-inline: 0;
  flex: none;
  font-variant-numeric: tabular-nums;
}

.admin-pagination__arrow { display: none; }

@container (max-width: 670px) {
  .admin-pagination__controls { flex-basis: 100%; }
}

@container (max-width: 480px) {
  .admin-pagination__btn--wide { min-width: 40px; }
  .admin-pagination__label { display: none; }
  .admin-pagination__arrow { display: inline; font-size: 1.4rem; }
}

@container (max-width: 380px) {
  .admin-pagination__controls {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .admin-pagination__pages {
    grid-column: 1 / -1;
    grid-row: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .admin-pagination__pages { scroll-behavior: auto; }
  .admin-pagination__btn { transition: none; }
}
</style>
