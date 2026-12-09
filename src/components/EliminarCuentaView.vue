<template>
  <div class="section-card" data-test="eliminar-cuenta" style="border-color:var(--al-on-action-soft);">
    <div class="section-title">Eliminar mi cuenta</div>
    <p style="font-size:13px;color:var(--al-ink-2);line-height:1.6;margin-bottom:10px;">
      Se borrará todo lo siguiente:
    </p>
    <ul style="font-size:13px;color:var(--al-ink-2);line-height:1.7;margin:0 0 12px 18px;">
      <li>tu cuenta y tu organización</li>
      <li>tus equipos y sus ciclos</li>
      <li>las respuestas y comentarios</li>
      <li>los planes de acción</li>
      <li>los análisis de IA</li>
      <li>las fichas públicas y los reportes compartidos</li>
      <li>tu configuración</li>
    </ul>
    <p style="font-size:13px;color:var(--al-ink-2);line-height:1.6;margin-bottom:14px;">
      Los links de equipo dejan de funcionar al instante. Tienes 30 días para recuperar la cuenta escribiendo a
      <strong>{{ EMAIL_SOPORTE }}</strong>; pasado ese plazo se borra todo de forma definitiva.
    </p>

    <div class="field-group">
      <label for="eliminar-password">Contraseña</label>
      <input id="eliminar-password" class="field-input" type="password" autocomplete="current-password"
        data-test="password" v-model="password" />
    </div>
    <div class="field-group">
      <label for="eliminar-texto">Escribe ELIMINAR para confirmar</label>
      <input id="eliminar-texto" class="field-input" type="text" autocomplete="off"
        data-test="texto" v-model="texto" />
    </div>

    <div v-if="error" role="alert" data-test="error" style="font-size:13px;color:var(--al-on-action-soft);margin-bottom:10px;">{{ error }}</div>

    <button class="btn danger" data-test="confirmar" :disabled="!puede" @click="confirmar">
      {{ enviando ? 'Eliminando…' : 'Eliminar mi cuenta' }}
    </button>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { solicitarEliminacionCuenta } from '../../assets/admin-api.js';
import * as legal from '@agilelabs/domain';

const EMAIL_SOPORTE = legal.EMAIL_SOPORTE;
const password = ref('');
const texto = ref('');
const error = ref('');
const enviando = ref(false);

const puede = computed(() => password.value.length > 0 && texto.value === 'ELIMINAR' && !enviando.value);

async function confirmar() {
  if (!puede.value) return;
  error.value = '';
  enviando.value = true;
  try {
    await solicitarEliminacionCuenta(password.value);
  } catch (e) {
    const code = (e && e.code) || '';
    if (e && e.details && e.details.motivo === 'reauth') {
      password.value = '';
      error.value = 'Vuelve a escribir tu contraseña para confirmar.';
    } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
      error.value = 'Contraseña incorrecta';
    } else if (code === 'auth/too-many-requests') {
      error.value = 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    } else {
      error.value = (e && e.message) || 'No se pudo eliminar la cuenta. Inténtalo de nuevo.';
    }
  } finally {
    enviando.value = false;
  }
}
</script>
