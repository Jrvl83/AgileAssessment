<template>
  <div class="login-page">
    <div class="login-card fade-in" role="dialog" aria-modal="true" aria-labelledby="alTitulo">
      <div class="login-logo" v-html="logo" style="background:none;"></div>
      <div class="login-eyebrow">Condiciones actualizadas</div>
      <h1 id="alTitulo" class="login-title">{{ BRAND_NAME }}</h1>
      <div class="login-divider"></div>
      <p style="font-size:13px;">Para continuar, acepta las condiciones vigentes.</p>
      <label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:13px;">
        <input id="alTerminos" type="checkbox" v-model="acepta" />
        <span>
          Acepto los
          <a href="/terminos" target="_blank" rel="noopener">Términos de uso</a>
          y la
          <a href="/privacidad" target="_blank" rel="noopener">Política de privacidad</a>.
        </span>
      </label>
      <div class="login-error">{{ error }}</div>
      <div style="margin-top:20px;">
        <button id="alBtn" class="btn primary btn-block" :disabled="!acepta || loading" @click="enviar">
          {{ loading ? 'Guardando…' : 'Aceptar y continuar' }}
        </button>
      </div>
      <div style="margin-top:16px;font-size:13px;text-align:center;">
        <a href="#" @click.prevent="logout">Cerrar sesión</a>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { BRAND_NAME, logoSvg } from '../../shared/brand.js';
import { aceptarLegalesPendientes, logout } from '../../assets/admin-auth.js';

const logo = logoSvg({ size: 48, themed: true });
const acepta = ref(false);
const error = ref('');
const loading = ref(false);

async function enviar() {
  error.value = '';
  loading.value = true;
  try {
    await aceptarLegalesPendientes();
  } catch (e) {
    error.value = e && e.code && String(e.code).endsWith('failed-precondition') && e.message
      ? e.message : 'No se pudo guardar. Inténtalo de nuevo.';
  } finally {
    loading.value = false;
  }
}
</script>
