<template>
  <div class="al-segmented" role="group" aria-label="Tema">
    <button v-for="o in options" :key="o.key" type="button" :aria-pressed="pref === o.key ? 'true' : 'false'" @click="pick(o.key)">
      {{ o.label }}
    </button>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { getThemePreference, setThemePreference } from '../../../shared/theme.js';

const options = [
  { key: 'light', label: 'Claro' },
  { key: 'dark', label: 'Oscuro' },
  { key: 'system', label: 'Sistema' },
];
const pref = ref(getThemePreference());
function pick(k) {
  setThemePreference(k);
  pref.value = getThemePreference();
}
</script>
