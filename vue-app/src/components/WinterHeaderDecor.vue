<template>
  <div ref="entranceRoot" class="winter-header-decor" aria-hidden="true">
    <div class="winter-header-decor__branches winter-header-decor__branches--left">
      <img src="/season/winter/fir-top-left-compact.webp" alt="" width="509" height="273">
      <img class="winter-header-decor__depth" src="/season/winter/fir-top-right-compact.webp" alt="" width="449" height="249">
    </div>
    <div class="winter-header-decor__branches winter-header-decor__branches--right">
      <img src="/season/winter/fir-top-right-compact.webp" alt="" width="449" height="249">
      <img class="winter-header-decor__depth" src="/season/winter/fir-top-left-compact.webp" alt="" width="509" height="273">
    </div>
    <span class="winter-header-decor__toy winter-header-decor__toy--one" data-winter-physics="pendulum"><span class="winter-physics__body"><span class="winter-pendulum-idle"><img src="/season/winter/bauble-snowflake-compact.webp" alt="" width="175" height="246"></span></span></span>
    <span class="winter-header-decor__toy winter-header-decor__toy--two" data-winter-physics="pendulum"><span class="winter-physics__body"><span class="winter-pendulum-idle"><img src="/season/winter/bauble-vial-compact.webp" alt="" width="171" height="248"></span></span></span>
    <span class="winter-header-decor__toy winter-header-decor__toy--three" data-winter-physics="pendulum"><span class="winter-physics__body"><span class="winter-pendulum-idle"><img src="/season/winter/bauble-snow-compact.webp" alt="" width="160" height="239"></span></span></span>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useWinterEntrance } from '../composables/useWinterEntrance'
const entranceRoot = ref(null)
useWinterEntrance(entranceRoot, '.winter-header-decor__branches, .winter-header-decor__toy')
</script>
