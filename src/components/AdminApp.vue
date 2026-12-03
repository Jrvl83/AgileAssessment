<template>
  <AdminCompletarRegistro v-if="state.completarRegistro" />
  <AdminAceptarLegales v-else-if="state.aceptarLegales" />
  <template v-else-if="!state.currentUser">
    <AdminRegistro v-if="state.vistaAuth === 'registro'" />
    <AdminLogin v-else />
  </template>
  <AdminShell v-else />
</template>

<script setup>
import { onMounted } from 'vue';
import { state } from '../../assets/admin-state.js';
import { initAuth } from '../../assets/admin-auth.js';
import AdminLogin from './AdminLogin.vue';
import AdminRegistro from './AdminRegistro.vue';
import AdminCompletarRegistro from './AdminCompletarRegistro.vue';
import AdminAceptarLegales from './AdminAceptarLegales.vue';
import AdminShell from './AdminShell.vue';

onMounted(() => {
  initAuth();
});
</script>
