import { defineStore } from 'pinia'
import { computed, ref, watch, onScopeDispose } from 'vue'
import { prepareWinterAssets, waitForWinterAssets } from '../composables/seasonAssets'

function initialSeason() {
  const saved = localStorage.getItem('siteSeason')
  if (saved === 'winter' || saved === 'default') return saved
  return import.meta.env.VITE_SITE_SEASON === 'winter' ? 'winter' : 'default'
}

function applyAppearance(season) {
  const theme = season === 'winter' ? 'dark' : 'light'
  localStorage.setItem('theme', theme)
  document.documentElement.dataset.theme = theme
  document.documentElement.dataset.season = season
}

export function initializeAppearance() {
  applyAppearance(initialSeason())
}

export const useThemeStore = defineStore('theme', () => {
  const isWinter = ref(initialSeason() === 'winter')
  const isDark = computed(() => isWinter.value)

  const isSwitching = ref(false)
  async function toggleSeason() {
    if (isSwitching.value) return
    isSwitching.value = true
    try {
      if (!isWinter.value) await waitForWinterAssets()
      await new Promise(resolve => requestAnimationFrame(resolve))
      isWinter.value = !isWinter.value
    } finally {
      isSwitching.value = false
    }
  }

  // Warm the next edition during idle time, away from the initial entrance.
  let idleHandle
  if (!isWinter.value) {
    if ('requestIdleCallback' in window) idleHandle = window.requestIdleCallback(prepareWinterAssets)
    else idleHandle = setTimeout(prepareWinterAssets, 1500)
  }
  onScopeDispose(() => {
    if ('cancelIdleCallback' in window) window.cancelIdleCallback(idleHandle)
    else clearTimeout(idleHandle)
  })

  watch(isWinter, value => {
    const season = value ? 'winter' : 'default'
    localStorage.setItem('siteSeason', season)
    applyAppearance(season)
  }, { flush: 'sync' })

  initializeAppearance()
  return { isDark, isWinter, isSwitching, toggleSeason }
})
