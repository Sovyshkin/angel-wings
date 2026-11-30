import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

// Keep a page's selected subsection in its URL so reloads and shared links restore it.
export function useQuerySelection(key, allowedValues, fallback) {
  const route = useRoute()
  const router = useRouter()
  const allowed = new Set(allowedValues)
  const read = () => {
    const value = route.query[key]
    return typeof value === 'string' && allowed.has(value) ? value : fallback
  }
  const selected = ref(read())
  watch(() => route.query[key], () => { selected.value = read() })

  return computed({
    get: () => selected.value,
    set(value) {
      if (!allowed.has(value) || value === selected.value) return
      selected.value = value
      router.replace({ query: { ...route.query, [key]: value } })
    }
  })
}
