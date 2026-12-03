<template>
  <div class="checkout-progress checkout-glass" role="progressbar" aria-label="Готовность оформления" :aria-valuenow="value" aria-valuemin="0" aria-valuemax="100">
    <svg viewBox="0 0 96 96" aria-hidden="true"><defs><linearGradient :id="gradientId" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" class="progress-stop-start"/><stop offset="100%" class="progress-stop-end"/></linearGradient></defs><circle class="track" cx="48" cy="48" r="41"/><circle class="fill" :stroke="`url(#${gradientId})`" cx="48" cy="48" r="41" :style="{strokeDashoffset:258 * (1 - value / 100)}"/></svg>
    <strong>{{ displayed }}<small>%</small></strong><span>Готово</span>
  </div>
</template>
<script setup>
import { ref, watch, onBeforeUnmount, getCurrentInstance } from 'vue'
const props = defineProps({value:{type:Number,default:0}})
const gradientId=`checkout-progress-${getCurrentInstance().uid}`
const displayed=ref(0)
let frame=0
watch(()=>props.value, value=>{
  cancelAnimationFrame(frame)
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){displayed.value=value;return}
  const from=displayed.value,start=performance.now()
  function update(now){const t=Math.min(1,(now-start)/450);displayed.value=Math.round(from+(value-from)*(1-(1-t)**3));if(t<1)frame=requestAnimationFrame(update)}
  frame=requestAnimationFrame(update)
},{immediate:true})
onBeforeUnmount(()=>cancelAnimationFrame(frame))
</script>
