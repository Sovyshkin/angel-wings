import { formatRussianPhone, maskPhoneInput, normalizeRussianPhone, phoneDigits } from './phone.mjs'

const listeners = new WeakMap()

function formatSavedNumber(input) {
  const phone = normalizeRussianPhone(input.value)
  if (phone) input.value = formatRussianPhone(phone)
}

export const phoneMask = {
  mounted(input) {
    formatSavedNumber(input)
    let previous = input.value
    const remember = () => { previous = input.value }
    const onInput = event => {
      const raw = input.value
      // Other international prefixes keep their own country code.
      if (!event.isComposing && raw !== '+' && !/^\s*\+(?!7)\d/.test(raw) && phoneDigits(raw).length <= 11) {
        const masked = maskPhoneInput(raw, input.selectionStart ?? raw.length, event.inputType, previous)
        if (raw !== masked.value) {
          input.value = masked.value
          input.setSelectionRange(masked.caret, masked.caret)
        }
      }
      remember()
    }

    input.addEventListener('beforeinput', remember)
    // Vue's v-model should read the formatted value from the same input event.
    input.addEventListener('input', onInput, true)
    listeners.set(input, { remember, onInput })
  },
  updated(input) {
    formatSavedNumber(input)
  },
  unmounted(input) {
    const { remember, onInput } = listeners.get(input)
    input.removeEventListener('beforeinput', remember)
    input.removeEventListener('input', onInput, true)
    listeners.delete(input)
  }
}
