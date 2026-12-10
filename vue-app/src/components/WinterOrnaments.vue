<template>
  <div ref="entranceRoot" class="winter-ornaments" aria-hidden="true">
    <span class="winter-ornaments__sphere winter-ornaments__sphere--low" data-winter-physics="sphere"><span class="winter-physics__body"><img src="/hero-assets/neon-lab-sphere-small.webp" alt="" width="384" height="384"></span></span>
    <span class="winter-ornaments__sphere winter-ornaments__sphere--left" data-winter-physics="sphere"><span class="winter-physics__body"><img src="/hero-assets/neon-lab-sphere-top.webp" alt="" width="384" height="384"></span></span>
    <span class="winter-ornaments__sphere winter-ornaments__sphere--right" data-winter-physics="sphere"><span class="winter-physics__body"><img src="/hero-assets/neon-lab-sphere-right.webp" alt="" width="384" height="384"></span></span>
    <span class="winter-ornaments__molecule" data-winter-physics="molecule"><span class="winter-physics__body"><img src="/hero-assets/neon-lab-molecule-mid.webp" alt="" width="512" height="512"></span></span>
    <span v-for="n in 5" :key="`crystal-${n}`" class="winter-ornaments__crystal" :class="`winter-ornaments__crystal--${n}`" data-winter-physics="snowflake"><span class="winter-physics__body"><img :src="`/season/winter/snowflake-ice-0${n}-compact.webp`" :width="crystalSizes[n - 1][0]" :height="crystalSizes[n - 1][1]" alt=""></span></span>
    <img v-for="n in 9" :key="`glint-${n}`" class="winter-ornaments__glint" :style="{ '--n': n, left: `${48 + (n * 17) % 49}%`, top: `${10 + (n * 23) % 72}%` }" src="/season/winter/star-glint.svg" alt="" width="512" height="512">
    <span class="winter-ornaments__side winter-ornaments__side--left"><img src="/season/winter/fir-top-right-compact.webp" alt="" width="449" height="249"></span>
    <span class="winter-ornaments__side winter-ornaments__side--right"><img src="/season/winter/fir-top-left-compact.webp" alt="" width="509" height="273"></span>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useWinterEntrance } from '../composables/useWinterEntrance'
const crystalSizes = [[275, 283], [205, 223], [122, 132], [349, 332], [329, 327]]
const entranceRoot = ref(null)
useWinterEntrance(entranceRoot, '[data-winter-physics], .winter-ornaments__side')
</script>
