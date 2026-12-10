<template>
  <fieldset class="point-validity">
    <legend>Срок сгорания баллов</legend>
    <label>Когда сгорают
      <select class="input" :value="modelValue == null ? 'never' : 'days'" @change="$emit('update:modelValue', $event.target.value === 'never' ? null : 30)">
        <option value="never">Без срока сгорания</option><option value="days">Через указанное число дней</option>
      </select>
    </label>
    <label v-if="modelValue != null">Дней после начисления
      <input class="input" type="number" min="1" max="365" step="1" required :value="modelValue" @input="$emit('update:modelValue', $event.target.value === '' ? '' : Number($event.target.value))">
    </label>
    <small>Баллы сразу попадут на баланс. {{ modelValue == null ? 'Автоматического сгорания не будет.' : 'Сгорит только неиспользованный остаток этого начисления. Другие баллы сохранятся.' }}</small>
  </fieldset>
</template>
<script setup>
defineProps({ modelValue: { default: null } })
defineEmits(['update:modelValue'])
</script>
<style scoped>
.point-validity { display:grid; gap:10px; min-width:0; margin:14px 0; padding:16px; border:1px solid var(--border); border-radius:12px; background:var(--bg-secondary); }
.point-validity legend { color:var(--text-primary); font-size:13px; font-weight:600; padding:0 6px; }
.point-validity label { display:grid; gap:6px; color:var(--text-secondary); font-size:12px; }
.point-validity :is(input,select) { width:100%; min-width:0; }
.point-validity small { color:var(--text-secondary); font-size:12px; line-height:1.55; }
</style>
