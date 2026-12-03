<template>
  <div role="dialog" aria-modal="true" aria-labelledby="consent-ia-titulo"
    style="display:flex;position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:100;align-items:center;justify-content:center;">
    <div style="background:var(--al-card);border-radius:14px;padding:32px;max-width:480px;width:90%;max-height:90vh;overflow:auto;box-shadow:0 24px 80px rgba(0,0,0,.22);">
      <div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--al-on-action-soft);margin-bottom:8px;">Análisis con IA</div>
      <h3 id="consent-ia-titulo" style="font-family:var(--al-font-display);font-size:20px;color:var(--al-ink);margin-bottom:12px;">Antes de activar la IA</h3>
      <ul style="font-size:13px;color:var(--al-ink-2);line-height:1.6;margin:0 0 14px;padding-left:18px;">
        <li><strong>Qué se envía:</strong> las respuestas agregadas de cada equipo, sus comentarios y el contexto que escribas como coach.</li>
        <li><strong>A quién:</strong> a Anthropic, proveedor del modelo Claude, que procesa el texto para generar el análisis.</li>
        <li><strong>Para qué:</strong> únicamente para generar recomendaciones y el análisis del equipo que pides.</li>
        <li><strong>Entrenamiento:</strong> se indica en la política de privacidad que estos datos no se usan para entrenar modelos (pendiente de confirmar en dicha política).</li>
      </ul>
      <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:6px;">
        Al continuar aceptas este uso, versión {{ version }}. Puedes desactivar la IA cuando quieras.
      </p>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:22px;">
        <button class="btn sm secondary" @click="emit('cancelar')">Cancelar</button>
        <button class="btn sm primary" :disabled="enviando" @click="aceptar">Acepto y activar</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import legal from '../../legal-config.cjs';

const emit = defineEmits(['aceptar', 'cancelar']);
const version = legal.VERSION_CONSENTIMIENTO_IA;
const enviando = ref(false);

function aceptar() {
  enviando.value = true;
  emit('aceptar', version);
}

function handleEsc(e) { if (e.key === 'Escape') emit('cancelar'); }
onMounted(() => document.addEventListener('keydown', handleEsc));
onUnmounted(() => document.removeEventListener('keydown', handleEsc));
</script>
