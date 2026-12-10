<template>
  <div ref="entranceRoot" class="winter-scene" aria-hidden="true">
    <div class="winter-scene__corner winter-scene__corner--left">
      <img src="/season/winter/snow-bottom-left-compact.webp" alt="" width="414" height="243">
      <img class="winter-scene__corner-branch" src="/season/winter/fir-top-right-compact.webp" alt="" width="449" height="249">
    </div>
    <div class="winter-scene__corner winter-scene__corner--right">
      <img src="/season/winter/snow-bottom-right-compact.webp" alt="" width="306" height="153">
      <img class="winter-scene__corner-branch" src="/season/winter/fir-top-left-compact.webp" alt="" width="509" height="273">
    </div>
    <div class="winter-scene__bokeh"></div>
    <div class="winter-scene__particles" data-winter-physics="atmosphere">
      <span v-for="particle in particles" :key="particle.id" :class="`winter-particle--${particle.id % 3}`" :style="particle.style"></span>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useWinterEntrance } from '../composables/useWinterEntrance'
const entranceRoot = ref(null)
useWinterEntrance(entranceRoot, '.winter-scene__corner, .winter-scene__particles')

// Fixed, deterministic particles avoid layout shifts and animation work in JavaScript.
const particles = Array.from({ length: 36 }, (_, id) => ({
  id,
  style: {
    '--x': `${(id * 73 + 19) % 100}%`,
    '--size': `${2 + (id * 7) % 4}px`,
    '--duration': `${12 + (id * 11) % 15}s`,
    '--delay': `${-((id * 13) % 27)}s`,
    '--opacity': `${0.22 + ((id * 7) % 6) / 12}`
  }
}))
</script>
