<template>
  <div ref="entranceRoot" class="winter-platform-decor" aria-hidden="true">
    <!-- One complete rim. Coordinates include the transparent PNG margins. -->
    <img class="winter-platform-decor__rim" src="/season/winter/platform-snow-rim-compact.webp" alt="" width="2000" height="720" decoding="async">
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useWinterEntrance } from '../composables/useWinterEntrance'
const entranceRoot = ref(null)
useWinterEntrance(entranceRoot, '.winter-platform-decor__rim')
</script>
