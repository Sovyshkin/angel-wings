<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="age-gate"
      :class="{ 'age-gate--light': !theme.isDark }"
      aria-labelledby="age-gate-title"
      aria-describedby="age-gate-description"
      @cancel.prevent
    >
      <div class="age-gate__layout">
        <div class="age-gate__art" aria-hidden="true">
          <img class="age-gate__wordmark" :src="theme.isDark ? '/angel-wings-wordmark-light.svg' : '/angel-wings-wordmark-dark.svg'" alt="" width="1030" height="200">
          <span class="age-gate__orbit"></span>
          <span class="age-gate__age">18<sup>+</sup></span>
        </div>
        <div class="age-gate__content">
          <h1 id="age-gate-title" ref="heading" tabindex="-1" autofocus>
            {{ denied ? 'Доступ ограничен' : 'Вам уже есть 18\u00a0лет?' }}
          </h1>
          <p id="age-gate-description">
            {{ denied ? 'Сайт доступен посетителям от 18 лет.' : 'Подтвердите возраст, чтобы продолжить.' }}
          </p>
          <div v-if="denied" class="age-gate__actions">
            <a class="age-gate__action age-gate__action--primary" href="about:blank">Покинуть сайт</a>
            <button type="button" class="age-gate__action" @click="returnToQuestion">Вернуться к вопросу</button>
          </div>
          <div v-else class="age-gate__actions" :aria-busy="saving">
            <button type="button" class="age-gate__action age-gate__action--primary" :disabled="saving" @click="confirmAge">
              {{ saving ? 'Сохраняем…' : 'Да, мне есть 18' }}
            </button>
            <button type="button" class="age-gate__action" :disabled="saving" @click="denyAccess">Нет</button>
          </div>
          <p v-if="error" class="age-gate__error" role="alert">{{ error }}</p>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup>
import axios from 'axios'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '../store/auth'
import { useThemeStore } from '../store/theme'

const emit = defineEmits(['update:blocked'])
const auth = useAuthStore()
const theme = useThemeStore()
const dialog = ref(null)
const heading = ref(null)
const denied = ref(false)
const saving = ref(false)
const error = ref('')
const confirmed = ref(false)
const sessionToken = computed(() => auth.isAuthenticated ? auth.token : '')
const checking = ref(Boolean(sessionToken.value))
const blocked = computed(() => !confirmed.value || checking.value)

function resetGuestAfterPageRestore(event) {
  if (!event.persisted || sessionToken.value) return
  confirmed.value = false
  denied.value = false
}

onMounted(() => window.addEventListener('pageshow', resetGuestAfterPageRestore))
onBeforeUnmount(() => window.removeEventListener('pageshow', resetGuestAfterPageRestore))

watch(sessionToken, async (token, _, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  confirmed.value = false
  denied.value = false
  saving.value = false
  error.value = ''
  checking.value = Boolean(token)
  if (!token) return

  try {
    const { data } = await axios.get('/api/auth/age-confirmation', {
      signal: request.signal, timeout: 5000
    })
    if (!request.signal.aborted) confirmed.value = data.confirmed === true
  } catch (cause) {
    if (!request.signal.aborted && cause.response?.status === 401 && cause.response.data?.error === 'User not found') {
      auth.logout()
    }
  } finally {
    if (!request.signal.aborted) checking.value = false
  }
}, { immediate: true, flush: 'sync' })

watch(blocked, value => emit('update:blocked', value), { immediate: true })

watch([blocked, checking, dialog], async () => {
  await nextTick()
  const element = dialog.value
  if (!element) return
  if (blocked.value && !checking.value && !element.open) {
    element.showModal()
    heading.value?.focus()
  } else if ((!blocked.value || checking.value) && element.open) {
    element.close()
  }
}, { flush: 'post' })

async function confirmAge() {
  if (saving.value) return
  const token = sessionToken.value
  if (!token) {
    confirmed.value = true
    return
  }
  saving.value = true
  error.value = ''
  try {
    const { data } = await axios.put('/api/auth/age-confirmation', { confirmed: true }, { timeout: 8000 })
    if (sessionToken.value !== token) return
    if (data.confirmed !== true) throw new Error('Age confirmation was not saved')
    confirmed.value = true
  } catch {
    if (sessionToken.value === token) error.value = 'Не удалось сохранить подтверждение. Попробуйте ещё раз.'
  } finally {
    if (sessionToken.value === token) saving.value = false
  }
}

async function denyAccess() {
  denied.value = true
  error.value = ''
  await nextTick()
  heading.value?.focus()
}

async function returnToQuestion() {
  denied.value = false
  await nextTick()
  heading.value?.focus()
}
</script>

<style scoped>
:global(html:has(.age-gate[open])) {
  overflow: hidden;
}

.age-gate {
  --age-surface: var(--winter-glass, var(--bg-card));
  --age-edge: var(--winter-edge, var(--border-hover));
  --age-glow: var(--winter-glow, var(--accent-dim));
  --age-button-text: var(--bg-primary);
  position: fixed;
  inset: 0;
  margin: auto;
  padding: 0;
  width: min(45rem, calc(100vw - 2rem));
  max-width: none;
  max-height: calc(100% - 2rem);
  overflow: auto;
  color: var(--text-primary);
  background: var(--age-surface);
  border: 1px solid var(--age-edge);
  border-radius: 1.5rem;
  box-shadow: 0 28px 96px var(--shadow-strong);
}

.age-gate--light {
  --age-button-text: var(--bg-card);
}

.age-gate[open] {
  animation: age-arrive 460ms cubic-bezier(.2, .75, .25, 1) both;
}

.age-gate::backdrop {
  background: color-mix(in srgb, var(--bg-primary) 76%, transparent);
  backdrop-filter: blur(9px);
  animation: age-fade 260ms ease both;
}

.age-gate__layout {
  display: grid;
  grid-template-columns: minmax(0, .8fr) minmax(0, 1fr);
}

.age-gate__art {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 20rem;
  overflow: hidden;
  isolation: isolate;
  border-right: 1px solid var(--border-hover);
  background:
    radial-gradient(ellipse at 38% 25%, var(--age-glow), transparent 68%),
    linear-gradient(150deg, var(--accent-dim), transparent 70%);
}

.age-gate__wordmark {
  position: absolute;
  top: 1.5rem;
  left: 1.5rem;
  width: 7.25rem;
  height: auto;
}

.age-gate__orbit {
  position: absolute;
  z-index: -1;
  width: 72%;
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--accent) 38%, transparent);
  border-radius: 50%;
  box-shadow:
    0 0 0 1.1rem var(--accent-dim),
    0 0 0 2.2rem color-mix(in srgb, var(--accent-dim) 55%, transparent),
    inset 0 0 2rem var(--age-glow);
  transform: rotate(-26deg) scaleY(.8);
}

.age-gate__age {
  font: 800 clamp(4.4rem, 11vw, 7rem)/1 var(--font-body);
  font-variant-numeric: lining-nums tabular-nums;
  letter-spacing: -.035em;
  color: var(--text-primary);
  animation: age-fade 520ms 100ms both;
}

.age-gate__age sup {
  vertical-align: top;
  margin-left: .1em;
  font-size: .43em;
  color: var(--accent);
}

.age-gate__content {
  align-self: center;
  padding: clamp(1.5rem, 5vw, 2.7rem);
  animation: age-arrive 470ms 90ms both;
}

.age-gate__content h1 {
  margin: 0;
  color: inherit;
  font: 800 clamp(1.9rem, 4vw, 2.45rem)/1.15 var(--font-body);
  letter-spacing: -.035em;
  text-wrap: balance;
}

.age-gate__content h1:focus {
  outline: none;
}

.age-gate__content p {
  margin: .9rem 0 0;
  color: var(--text-secondary);
  font-size: .95rem;
  line-height: 1.5;
}

.age-gate__actions {
  display: flex;
  flex-wrap: wrap;
  gap: .55rem;
  margin-top: 1.55rem;
}

.age-gate__action {
  display: inline-flex;
  flex: 1 0 auto;
  min-height: 3rem;
  padding: .7rem .95rem;
  align-items: center;
  justify-content: center;
  color: inherit;
  background: var(--bg-card);
  border: 1px solid var(--border-hover);
  border-radius: .75rem;
  font-size: .91rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 180ms ease, transform 180ms ease;
}

.age-gate__action--primary {
  color: var(--age-button-text);
  background: var(--accent);
  border-color: var(--accent);
}

.age-gate__action:hover:not(:disabled) {
  background: var(--bg-hover);
  transform: translateY(-2px);
}

.age-gate__action--primary:hover:not(:disabled) {
  background: var(--accent-hover);
}

.age-gate__action:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.age-gate__action:disabled {
  cursor: wait;
}

.age-gate__content .age-gate__error {
  color: var(--danger);
  font-size: .85rem;
}

@keyframes age-arrive {
  from { opacity: 0; transform: translateY(10px) scale(.985); }
  to { opacity: 1; transform: none; }
}

@keyframes age-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (max-width: 600px) {
  .age-gate__layout { grid-template-columns: minmax(0, 1fr); }
  .age-gate__art { min-height: 10rem; border-right: 0; border-bottom: 1px solid var(--border-hover); }
  .age-gate__wordmark { top: 1rem; left: 1rem; width: 5.6rem; }
  .age-gate__age { margin-top: 1rem; }
  .age-gate__orbit { width: 10rem; }
}

@media (prefers-reduced-motion: reduce) {
  .age-gate[open], .age-gate::backdrop, .age-gate__content, .age-gate__age { animation: none; }
  .age-gate__action { transition: none; }
  .age-gate__action:hover:not(:disabled) { transform: none; }
}
</style>
