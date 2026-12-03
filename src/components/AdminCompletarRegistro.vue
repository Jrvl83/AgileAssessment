<template>
  <div class="login-page">
    <div class="login-card fade-in">
      <div class="login-logo" v-html="logo" style="background:none;"></div>
      <div class="login-eyebrow">Completar registro</div>
      <h1 class="login-title">{{ BRAND_NAME }}</h1>
      <div class="login-divider"></div>
      <p style="font-size:13px;">Tu cuenta se creó pero falta terminar el registro.</p>
      <div class="field-group">
        <label for="crNombre">Nombre</label>
        <input id="crNombre" class="field-input" type="text" v-model="nombre" maxlength="80" />
      </div>
      <label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:13px;">
        <input id="crTerminos" type="checkbox" v-model="acepta" />
        <span>
          Acepto los
          <a href="/terminos" target="_blank" rel="noopener">Términos de uso</a>
          y la
          <a href="/privacidad" target="_blank" rel="noopener">Política de privacidad</a>.
        </span>
      </label>
      <div class="login-error">{{ error }}</div>
      <div v-if="state.loginMessage" class="login-message">{{ state.loginMessage }}</div>
      <div style="margin-top:20px;">
        <button id="crBtn" class="btn primary btn-block" :disabled="!puedeEnviar" @click="enviar">
          {{ loading ? 'Guardando…' : 'Completar registro' }}
        </button>
      </div>
      <div style="margin-top:16px;font-size:13px;text-align:center;">
        <a href="#" @click.prevent="logout">Cerrar sesión</a>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { BRAND_NAME, logoSvg } from '../../shared/brand.js';
import { state } from '../../assets/admin-state.js';
import { completarRegistroManual, logout, nombreSugerido } from '../../assets/admin-auth.js';

const logo = logoSvg({ size: 48, themed: true });
const nombre = ref(nombreSugerido());
const acepta = ref(false);
const error = ref('');
const loading = ref(false);

const puedeEnviar = computed(() => acepta.value && !loading.value && nombre.value.trim() !== '');

async function enviar() {
  if (!puedeEnviar.value) return;
  error.value = '';
  state.loginMessage = '';
  loading.value = true;
  try {
    await completarRegistroManual({ nombre: nombre.value.trim() });
  } catch (e) {
    error.value = e && e.code && String(e.code).endsWith('failed-precondition') && e.message
      ? e.message : 'No se pudo completar el registro. Inténtalo de nuevo.';
  } finally {
    loading.value = false;
  }
}
</script>
