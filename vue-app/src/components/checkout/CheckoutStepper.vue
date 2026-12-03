<template>
  <div class="wizard-stepper">
    <nav ref="track" aria-label="Этапы оформления" class="wizard-stepper__track">
      <template v-for="(name,index) in names" :key="name">
        <button :data-step-layout="'step-'+index" type="button" :aria-label="`Этап ${index+1}: ${name}`" :aria-current="step === index+1 ? 'step' : undefined" :disabled="busy || !allowed[index]" :class="{current:step===index+1,done:completed[index]}" @click="$emit('navigate',index+1)">
          <span class="wizard-stepper__number"><Transition name="step-symbol" mode="out-in"><svg key="done" v-if="completed[index] && step!==index+1" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span v-else key="number">{{ index+1 }}</span></Transition></span>
          <span class="wizard-stepper__name">{{ name }}</span>
        </button>
        <span v-if="index<names.length-1" :data-step-layout="'line-'+index" class="wizard-stepper__connector" :class="{filled:completed[index]}" aria-hidden="true"><span/></span>
      </template>
    </nav>
    <span class="wizard-stepper__divider" aria-hidden="true"/>
    <CheckoutProgress :value="progress"/>
    <p class="wizard-stepper__mobile-label">Шаг {{ step }} из 4 · {{ names[step-1] }}</p>
  </div>
</template>
<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'
import CheckoutProgress from './CheckoutProgress.vue'
const props=defineProps({step:Number,completed:Array,allowed:Array,progress:Number,busy:Boolean})
defineEmits(['navigate'])
const names=['Товары','Получение','Данные','Подтверждение']
const track=ref(null)
const animations=new Set()
let layoutRevision=0
watch(()=>props.step,async()=>{
  const revision=++layoutRevision
  const elements=[...(track.value?.querySelectorAll('[data-step-layout]') || [])]
  const previous=new Map(elements.map(el=>[el.dataset.stepLayout,{rect:el.getBoundingClientRect(),circle:el.querySelector('.wizard-stepper__number')?.getBoundingClientRect().width}]))
  for(const animation of animations)animation.cancel()
  animations.clear()
  await nextTick()
  if(revision!==layoutRevision || !track.value || matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const options={duration:420,easing:'cubic-bezier(.22,1,.36,1)'}
  function animate(el,frames){const animation=el.animate(frames,options);animations.add(animation);animation.finished.catch(()=>{}).finally(()=>animations.delete(animation))}
  for(const el of elements){
    const before=previous.get(el.dataset.stepLayout)
    const after=el.getBoundingClientRect()
    if(!before || !after.width)continue
    const x=before.rect.left-after.left,y=before.rect.top-after.top
    // FLIP keeps text unscaled; only empty connector tracks stretch.
    const scale=el.classList.contains('wizard-stepper__connector') ? before.rect.width/after.width : 1
    if(Math.abs(x)>.5 || Math.abs(y)>.5 || Math.abs(scale-1)>.01)animate(el,[{transform:`translate(${x}px,${y}px) scaleX(${scale})`,transformOrigin:'left center'},{transform:'none',transformOrigin:'left center'}])
    const circle=el.querySelector('.wizard-stepper__number')
    const width=circle?.getBoundingClientRect().width
    if(width && before.circle && width!==before.circle)animate(circle,[{transform:`scale(${before.circle/width})`},{transform:'scale(1)'}])
  }
})
onBeforeUnmount(()=>{layoutRevision++;for(const animation of animations)animation.cancel();animations.clear()})
</script>
<style src="./checkoutStepper.css"></style>
