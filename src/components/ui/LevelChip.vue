<template>
  <span class="al-chip al-chip--data">{{ pct == null ? level.label : `${level.label} · ${pct} %` }}</span>
</template>

<script setup>
defineProps({
  level: { type: Object, required: true },
  pct: { type: Number, default: null },
});
</script>
