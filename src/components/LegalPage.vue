<script setup>
import { computed } from 'vue';
import { BRAND_NAME, logoSvg } from '../../shared/brand.js';
import legal from '../../legal-config.cjs';

const props = defineProps({
  tipo: { type: String, required: true, validator: (v) => ['terminos', 'privacidad'].includes(v) },
});

const logo = logoSvg({ size: 32, themed: true });
const email = legal.EMAIL_SOPORTE;
const { DIAS_PRUEBA, DIAS_GRACIA } = legal;
const esTerminos = computed(() => props.tipo === 'terminos');
const titulo = computed(() => (esTerminos.value ? 'Términos de uso' : 'Política de privacidad'));
const version = computed(() => (esTerminos.value ? legal.VERSION_TERMINOS : legal.VERSION_PRIVACIDAD));
</script>

<template>
  <main class="legal">
    <header class="legal-head">
      <span v-html="logo" />
      <strong>{{ BRAND_NAME }}</strong>
    </header>

    <p class="legal-borrador" role="note">BORRADOR — pendiente de texto legal</p>

    <h1>{{ titulo }}</h1>
    <p class="legal-version">Versión {{ version }}</p>

    <template v-if="esTerminos">
      <h2>Responsable</h2>
      <p>{{ BRAND_NAME }} es el servicio responsable de esta plataforma de assessments de madurez ágil. Contacto: {{ email }}.</p>
      <h2>Uso del servicio</h2>
      <p>Al crear una cuenta aceptas usar el servicio de forma lícita y conforme a estos términos. La prueba gratuita dura {{ DIAS_PRUEBA }} días.</p>
      <h2>Cuenta y eliminación</h2>
      <p>Puedes eliminar tu cuenta en cualquier momento. Tus datos se conservan {{ DIAS_GRACIA }} días por si quieres recuperarla y luego se borran de forma definitiva.</p>
      <h2>Contacto</h2>
      <p>Para dudas escríbenos a {{ email }}.</p>
    </template>

    <template v-else>
      <h2>Responsable</h2>
      <p>{{ BRAND_NAME }} es responsable del tratamiento de tus datos. Contacto: {{ email }}.</p>
      <h2>Datos que tratamos</h2>
      <p>Nombre, email, datos de tu organización y las respuestas de los assessments que tu equipo completa.</p>
      <h2>Proveedores</h2>
      <p>Usamos Firebase (Google) para autenticación, base de datos y alojamiento. Si usas el análisis con IA, el contenido necesario se envía a Anthropic para generar el resultado.</p>
      <h2>Plazo de borrado</h2>
      <p>Al eliminar tu cuenta conservamos los datos 30 días (periodo de recuperación) y después se borran de forma definitiva.</p>
      <h2>Contacto</h2>
      <p>Para ejercer tus derechos o resolver dudas escríbenos a {{ email }}.</p>
    </template>
  </main>
</template>

<style scoped>
.legal { max-width: 720px; margin: 0 auto; padding: 24px 20px 64px; color: var(--ink); line-height: 1.6; }
.legal-head { display: flex; align-items: center; gap: 10px; margin-bottom: 24px; }
.legal-borrador { padding: 12px 16px; border: 2px solid var(--al-action); border-radius: 8px; font-weight: 700; }
.legal-version { color: var(--ink-muted); }
h2 { margin-top: 28px; }
</style>
