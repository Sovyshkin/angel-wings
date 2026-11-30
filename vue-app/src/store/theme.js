import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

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

  function toggleSeason() {
    isWinter.value = !isWinter.value
  }

  watch(isWinter, value => {
    const season = value ? 'winter' : 'default'
    localStorage.setItem('siteSeason', season)
    applyAppearance(season)
  }, { flush: 'sync' })

  initializeAppearance()
  return { isDark, isWinter, toggleSeason }
})
