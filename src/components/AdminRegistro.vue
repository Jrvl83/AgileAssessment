<template>
  <div class="login-page">
    <div class="login-card fade-in">
      <div class="login-logo" v-html="logo" style="background:none;"></div>
      <div class="login-eyebrow">Crear cuenta</div>
      <h1 class="login-title">{{ BRAND_NAME }}</h1>
      <div class="login-divider"></div>
      <div class="field-group">
        <label for="regNombre">Nombre</label>
        <input id="regNombre" class="field-input" type="text" v-model="nombre" autocomplete="name" maxlength="80" />
      </div>
      <div class="field-group">
        <label for="regEmail">Email</label>
        <input id="regEmail" class="field-input" type="email" placeholder="tu@email.com" v-model="email" autocomplete="email" />
      </div>
      <div class="field-group">
        <label for="regPassword">Contraseña</label>
        <input id="regPassword" class="field-input" type="password" v-model="password" autocomplete="new-password" />
        <div v-if="passwordCorta" class="login-error">Mínimo 8 caracteres</div>
      </div>
      <label class="login-terminos" style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:13px;">
        <input id="regTerminos" type="checkbox" v-model="acepta" />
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
        <button id="regBtn" class="btn primary btn-block" :disabled="!puedeEnviar" @click="enviar">
          {{ loading ? 'Creando…' : 'Crear cuenta' }}
        </button>
      </div>
      <div style="margin-top:16px;font-size:13px;text-align:center;">
        ¿Ya tienes cuenta?
        <a href="#" id="regVolver" @click.prevent="state.vistaAuth = 'login'">Inicia sesión</a>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { BRAND_NAME, logoSvg } from '../../shared/brand.js';
import { state } from '../../assets/admin-state.js';
import { registrar } from '../../assets/admin-auth.js';

const logo = logoSvg({ size: 48, themed: true });

const nombre = ref('');
const email = ref('');
const password = ref('');
const acepta = ref(false);
const error = ref('');
const loading = ref(false);

const passwordCorta = computed(() => password.value.length > 0 && password.value.length < 8);
const puedeEnviar = computed(() =>
  acepta.value && !loading.value && nombre.value.trim() !== '' && email.value.trim() !== '' && password.value.length >= 8);

const ERRORES = {
  'auth/email-already-in-use': 'Ya existe una cuenta con ese email. Inicia sesión o recupera tu contraseña.',
  'auth/invalid-email': 'El email no es válido.',
  'auth/weak-password': 'Mínimo 8 caracteres',
};

async function enviar() {
  if (!puedeEnviar.value) return;
  error.value = '';
  loading.value = true;
  try {
    await registrar({ nombre: nombre.value.trim(), email: email.value.trim(), password: password.value });
  } catch (e) {
    error.value = ERRORES[e && e.code] || 'No se pudo crear la cuenta. Inténtalo de nuevo.';
  } finally {
    loading.value = false;
  }
}
</script>
