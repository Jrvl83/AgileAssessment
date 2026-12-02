<template>
  <span class="al-meter" :class="size === 'md' ? 'al-meter--md' : ''" role="img" :aria-label="`Nivel ${label}`">
    <span v-for="k in 4" :key="k" :style="`background: ${k <= step ? `var(--al-level-${k})` : 'var(--al-track)'}`"></span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { LEVELS } from '../../../assessment-config.js';

const props = defineProps({
  step: { type: Number, required: true },
  size: { type: String, default: 'sm' },
});
const label = computed(() => LEVELS.find((l) => l.step === props.step)?.label ?? '');
</script>
