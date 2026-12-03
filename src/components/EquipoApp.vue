<template>
  <div style="max-width:720px;margin:0 auto;padding:80px 20px;text-align:center;font-size:15px;color:var(--al-ink-2);">
    <template v-if="invalid">Este link ya no es válido. Pide el link actualizado a tu coach.</template>
    <template v-else>Redirigiendo…</template>
  </div>
</template>

<script setup>
// El portal viejo (equipo.html?t=<token>) redirige a la página única del equipo (/e/<token>).
import { ref, onMounted } from 'vue';

const invalid = ref(false);

onMounted(() => {
  const token = new URLSearchParams(window.location.search).get('t');
  if (!token) {
    invalid.value = true;
    return;
  }
  window.location.replace('/e/' + encodeURIComponent(token));
});
</script>
