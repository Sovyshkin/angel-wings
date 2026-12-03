<template>
  <div class="checkout-wizard" :class="{ 'checkout-wizard--switching':switching }">
    <header class="wizard-heading"><span class="wizard-eyebrow">ANGEL WINGS · CHECKOUT</span><h1>Оформление заказа</h1><p>Четыре простых шага — от корзины до подтверждения заказа.</p></header>
    <CheckoutStepper :step="step" :completed="completed" :allowed="allowed" :progress="progress" :busy="busy || switching" @navigate="$emit('navigate',$event)"/>
    <div class="wizard-columns">
      <div ref="stageHost" class="wizard-stage-host">
        <Transition :name="direction < 0 ? 'wizard-back' : 'wizard-forward'" mode="out-in" @before-leave="beforeLeave" @enter="enter" @after-enter="afterEnter" @enter-cancelled="afterEnter">
          <section :key="step" ref="stage" class="wizard-stage checkout-glass" tabindex="-1" :aria-labelledby="'wizard-step-title-'+step">
            <header class="wizard-stage-heading"><span>{{ String(step).padStart(2,'0') }} / 04</span><h2 :id="'wizard-step-title-'+step">{{ titles[step-1] }}</h2></header>
            <div v-if="errors.length" class="wizard-errors" role="alert"><strong>Проверьте данные</strong><ul><li v-for="error in errors" :key="error">{{ error }}</li></ul></div>
            <slot :name="'step-'+step"/>
          </section>
        </Transition>
      </div>
      <CheckoutOrderSummary :count="count" :step="step"><slot name="summary"/></CheckoutOrderSummary>
    </div>
    <nav class="wizard-navigation" aria-label="Переход между этапами">
      <span class="wizard-navigation-total">К оплате <strong>{{ total.toLocaleString('ru-RU') }} ₽</strong></span>
      <button type="button" class="wizard-back-button" :disabled="step===1 || busy || switching" @click="$emit('navigate',step-1)"><span aria-hidden="true">←</span> Назад</button>
      <button v-if="step<4" type="button" class="btn btn-primary wizard-next-button" :disabled="busy || switching || !canContinue" @click="$emit('continue')"><span v-if="busy" class="spinner"></span>{{ busy ? 'Проверяем…' : 'Продолжить' }} <span aria-hidden="true">→</span></button>
      <button v-else type="button" class="btn btn-primary wizard-next-button" :disabled="busy || switching || preview" @click="$emit('submit')"><span v-if="busy" class="spinner"></span>{{ busy ? 'Оформляем…' : 'Оформить заказ' }} <span aria-hidden="true">→</span></button>
    </nav>
  </div>
</template>
<script setup>
import { ref,watch,onBeforeUnmount } from 'vue'
import CheckoutStepper from './CheckoutStepper.vue'
import CheckoutOrderSummary from './CheckoutOrderSummary.vue'
const props=defineProps({step:Number,completed:Array,allowed:Array,progress:Number,count:Number,total:Number,busy:Boolean,switching:Boolean,errors:{type:Array,default:()=>[]},preview:Boolean,canContinue:Boolean})
const emit=defineEmits(['navigate','continue','submit','transition-end'])
const stageHost=ref(null),stage=ref(null),direction=ref(1)
const titles=['Товары в заказе','Способ получения','Данные из профиля','Подтверждение заказа']
let height=0,heightAnimation
watch(()=>props.step,(next,previous)=>{direction.value=next<previous?-1:1})
function beforeLeave(el){height=el.getBoundingClientRect().height;el.inert=true;if(stageHost.value)stageHost.value.style.height=`${height}px`}
function enter(el){if(!stageHost.value)return;const next=el.getBoundingClientRect().height;heightAnimation?.cancel();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)heightAnimation=stageHost.value.animate([{height:`${height}px`},{height:`${next}px`}],{duration:320,easing:'cubic-bezier(.22,1,.36,1)'});stageHost.value.style.height=`${next}px`}
function afterEnter(){if(stageHost.value)stageHost.value.style.height='';heightAnimation?.cancel();stage.value?.focus({preventScroll:true});emit('transition-end')}
onBeforeUnmount(()=>heightAnimation?.cancel())
</script>
<style src="./checkoutWizard.css"></style>
<style src="./checkoutGlass.css"></style>
