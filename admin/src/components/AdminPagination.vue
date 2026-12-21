<template>
  <nav v-if="totalPages > 1" class="admin-pagination" aria-label="Пагинация">
    <div class="admin-pagination__summary">
      {{ fromItem }}-{{ toItem }} из {{ total }}
    </div>

    <div class="admin-pagination__controls">
      <button
        type="button"
        class="admin-pagination__btn admin-pagination__btn--wide admin-pagination__previous"
        :disabled="page <= 1"
        aria-label="Предыдущая страница"
        @click="goTo(page - 1)"
      >
        <span class="admin-pagination__label">Назад</span><span class="admin-pagination__arrow" aria-hidden="true">‹</span>
      </button>

      <div ref="pageList" class="admin-pagination__pages" :style="{ '--digits': String(totalPages).length }">
        <template v-for="item in visiblePages" :key="item.key">
          <span v-if="item.type === 'dots'" class="admin-pagination__page dots" aria-hidden="true">…</span>
          <button v-else type="button" class="admin-pagination__btn admin-pagination__page"
            :class="{ active: item.value === page }" :aria-current="item.value === page ? 'page' : undefined"
            :aria-label="`Страница ${item.value}`" @click="goTo(item.value)">
            {{ item.value }}
          </button>
        </template>
      </div>

      <button
        type="button"
        class="admin-pagination__btn admin-pagination__btn--wide admin-pagination__next"
        :disabled="page >= totalPages"
        aria-label="Следующая страница"
        @click="goTo(page + 1)"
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
const slots = ref(5)

watch([pageList, totalPages], ([list], _previous, onCleanup) => {
  if (!list) return
  const measure = () => {
    const button = list.querySelector('.admin-pagination__page')
    if (!button) return
    const width = button.getBoundingClientRect().width
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0
    slots.value = Math.max(5, Math.floor((list.clientWidth + gap) / (width + gap)))
  }
  const observer = new ResizeObserver(measure)
  observer.observe(list)
  measure()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const visiblePages = computed(() => {
  const total = totalPages.value
  const current = props.page
  const range = (start, end) => Array.from({ length: end - start + 1 }, (_, index) => start + index)
  let numbers

  if (total <= slots.value) {
    numbers = range(1, total)
  } else if (current <= slots.value - 2) {
    numbers = [...range(1, slots.value - 2), total]
  } else if (current >= total - slots.value + 3) {
    numbers = [1, ...range(total - slots.value + 3, total)]
  } else {
    const neighbors = slots.value - 5
    numbers = [1, ...range(current - Math.floor(neighbors / 2), current + Math.ceil(neighbors / 2)), total]
  }

  return numbers.flatMap((value, index) => {
    const previous = numbers[index - 1]
    const item = { type: 'page', value, key: `page-${value}` }
    if (value - previous === 2) return [{ type: 'page', value: value - 1, key: `page-${value - 1}` }, item]
    if (value - previous > 2) return [{ type: 'dots', key: `gap-${previous}` }, item]
    return [item]
  })
})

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
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.45rem;
  min-width: 0;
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

.admin-pagination__page.dots {
  display: grid;
  place-items: center;
  color: var(--text-muted);
  font-weight: 700;
}

.admin-pagination__arrow { display: none; }

@container (max-width: 670px) {
  .admin-pagination__controls { flex-basis: 100%; }
  .admin-pagination__pages { justify-content: center; }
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
</style>
