<template>
  <div v-if="!state.emailVerificado" data-test="banner-verificacion" role="status"
    style="background:var(--al-action-soft);border-bottom:1px solid var(--al-on-action-soft);padding:11px 20px;font-size:13px;color:var(--al-on-action-soft);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
    <span>Verifica tu email para empezar. Te enviamos un enlace a {{ email }}.</span>
    <span v-if="aviso" data-test="aviso">{{ aviso }}</span>
    <span style="margin-left:auto;display:flex;gap:8px;">
      <button class="btn sm" data-test="reenviar" :disabled="enfriando" @click="reenviar">Reenviar correo</button>
      <button class="btn sm primary" data-test="verificado" :disabled="comprobando" @click="yaVerifique">Ya lo verifiqué</button>
    </span>
  </div>
</template>

<script setup>
import { computed, ref, onUnmounted } from 'vue';
import { state } from '../../assets/admin-state.js';
import { cargarSesion } from '../../assets/admin-auth.js';
import { asegurarVerificacion } from '../lib/verificacion.js';

const email = computed(() => (state.currentUser && state.currentUser.email) || '');
const enfriando = ref(false);
const comprobando = ref(false);
const aviso = ref('');
let timer = null;

async function reenviar() {
  aviso.value = '';
  try {
    await state.currentUser.sendEmailVerification();
  } catch (e) {
    aviso.value = 'No se pudo reenviar el correo. Inténtalo más tarde.';
  }
  enfriando.value = true;
  timer = setTimeout(() => { enfriando.value = false; }, 60000);
}

async function yaVerifique() {
  aviso.value = '';
  comprobando.value = true;
  try {
    const ok = await asegurarVerificacion(state.currentUser);
    if (ok) {
      state.emailVerificado = true;
      await cargarSesion(state.currentUser); // recalcula soloLectura y recarga datos
    } else {
      aviso.value = 'Aún no aparece verificado. Abre el enlace del correo y vuelve a intentarlo.';
    }
  } catch (e) {
    aviso.value = 'No se pudo comprobar. Inténtalo de nuevo.';
  } finally {
    comprobando.value = false;
  }
}

onUnmounted(() => clearTimeout(timer));
</script>
