<template>
  <div v-if="state.loading" class="empty-state">Cargando…</div>
  <div v-else>
    <!-- Anonimato y privacidad -->
    <div class="section-card">
      <div class="section-title">Anonimato y privacidad</div>
      <p style="font-size:13px;color:var(--al-ink-2);line-height:1.6;margin-bottom:16px;">
        Define qué información del participante se recolecta y cómo se comunica en el formulario.
        El modo aplica a todas las respuestas nuevas de este workspace.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
        <label v-for="m in ANON_MODES" :key="m.key"
          :style="`display:flex;align-items:flex-start;gap:10px;padding:10px 14px;border:1.5px solid ${state.anonymityMode === m.key ? 'var(--al-ink)' : 'var(--al-line)'};border-radius:var(--al-radius-control);background:${state.anonymityMode === m.key ? 'var(--al-track)' : 'var(--al-card)'};cursor:pointer;`">
          <input type="radio" name="anonymityMode" :disabled="state.soloLectura" :value="m.key"
            :checked="state.anonymityMode === m.key"
            @change="saveAnonymityMode(m.key)"
            style="margin-top:2px;accent-color:var(--al-ink);flex-shrink:0;" />
          <div>
            <div :style="`font-size:13px;font-weight:600;color:${state.anonymityMode === m.key ? 'var(--al-ink)' : 'var(--al-ink)'};`">
              {{ m.label }}
              <span v-if="m.key === 'nominal'" style="font-size:10px;font-weight:500;background:var(--al-line);color:var(--al-ink-3);padding:1px 6px;border-radius:99px;">Por defecto</span>
            </div>
            <div style="font-size:12px;color:var(--al-ink-2);margin-top:2px;">{{ m.desc }}</div>
          </div>
        </label>
      </div>

      <div style="padding-top:14px;border-top:1px solid var(--al-line);">
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;">
          <input type="checkbox" :disabled="state.soloLectura" :checked="state.aiEnabled" @change="onAiChange($event)"
            style="margin-top:3px;accent-color:var(--al-ink);flex-shrink:0;" />
          <div>
            <div style="font-size:13px;font-weight:600;color:var(--al-ink);">
              Análisis con IA
              <span style="font-size:10px;font-weight:500;background:var(--al-data-soft);color:var(--al-data-strong);padding:1px 6px;border-radius:99px;margin-left:4px;">Próximamente</span>
            </div>
            <div style="font-size:12px;color:var(--al-ink-2);margin-top:2px;">Si está activo, el formulario avisa a los participantes que sus comentarios pueden analizarse de forma agregada por IA para generar recomendaciones. Nunca se identifican autores individuales.</div>
          </div>
        </label>
      </div>

      <div style="padding-top:14px;border-top:1px solid var(--al-line);margin-top:14px;">
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;">
          <input type="checkbox" :disabled="state.soloLectura" :checked="state.teamHealthEnabled" @change="saveTeamHealthEnabled($event.target.checked)"
            style="margin-top:3px;accent-color:var(--al-data-strong);flex-shrink:0;" />
          <div>
            <div style="font-size:13px;font-weight:600;color:var(--al-ink);">Preguntas de salud del equipo</div>
            <div style="font-size:12px;color:var(--al-ink-2);margin-top:2px;">Añade 3 preguntas opcionales de seguridad psicológica al final del formulario. El resultado se guarda como <code style="background:var(--al-track);padding:1px 4px;border-radius:3px;">teamHealthScore</code> independiente del score de madurez Scrum.</div>
          </div>
        </label>
      </div>

      <div style="padding-top:14px;border-top:1px solid var(--al-line);margin-top:14px;">
        <div style="font-size:13px;font-weight:600;color:var(--al-ink);margin-bottom:6px;">Mensaje de llenado individual</div>
        <div style="font-size:12px;color:var(--al-ink-2);margin-bottom:8px;">Texto que aparece en la pantalla de inicio del formulario. Deja en blanco para usar el mensaje por defecto.</div>
        <textarea class="field-input" rows="2"
          placeholder="Este assessment está diseñado para completarse de forma individual…"
          style="font-size:13px;resize:vertical;"
          :disabled="state.soloLectura" :value="state.guidanceText || ''"
          @input="saveGuidanceText($event.target.value)"></textarea>
      </div>
    </div>

    <!-- Cadencia de ciclos -->
    <div class="section-card">
      <div class="section-title">Cadencia de ciclos</div>
      <p style="font-size:13px;color:var(--al-ink-2);line-height:1.6;margin-bottom:14px;">
        Recibe un recordatorio en el panel cuando ha pasado más tiempo del esperado sin nuevas respuestas.
      </p>
      <div style="display:flex;align-items:center;gap:12px;">
        <label style="font-size:13px;color:var(--al-ink);font-weight:500;white-space:nowrap;">Recordar cada</label>
        <select class="field-input" :disabled="state.soloLectura" style="width:auto;font-size:13px;padding:6px 10px;"
          :value="state.assessmentCadenceWeeks" @change="saveCadenceWeeks($event.target.value)">
          <option :value="0">Desactivado</option>
          <option :value="1">1 semana</option>
          <option :value="2">2 semanas</option>
          <option :value="3">3 semanas</option>
          <option :value="4">4 semanas</option>
          <option :value="6">6 semanas</option>
          <option :value="8">8 semanas</option>
        </select>
      </div>
    </div>

    <!-- Webhook -->
    <div class="section-card">
      <div class="section-title">Webhook</div>
      <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:14px;line-height:1.5;">
        Recibe un HTTP POST en tu URL cuando ocurren eventos clave. Útil para integraciones con Slack, Zapier, n8n, etc.
      </p>
      <div style="display:flex;gap:8px;align-items:center;">
        <input class="field-input" type="url" placeholder="https://tu-endpoint.com/webhook"
          style="flex:1;font-size:13px;" :disabled="state.soloLectura"
          :value="state.webhookUrl || ''"
          @input="saveWebhookUrl($event.target.value)" />
        <button class="btn sm" @click="testWebhook">Probar</button>
      </div>
      <p style="font-size:11px;color:var(--al-ink-3);margin-top:10px;line-height:1.6;">
        Eventos:
        <code style="background:var(--al-track);padding:1px 5px;border-radius:3px;">ciclo.abierto</code>
        <code style="background:var(--al-track);padding:1px 5px;border-radius:3px;">ciclo.cerrado</code>
        <code style="background:var(--al-track);padding:1px 5px;border-radius:3px;">reporte.generado</code>
        <code style="background:var(--al-track);padding:1px 5px;border-radius:3px;">plan.actualizado</code>
      </p>
    </div>

    <!-- Configuración de preguntas (cabecera) -->
    <div class="section-card">
      <div class="section-title">Configuración de preguntas</div>
      <p style="font-size:13px;color:var(--al-ink-2);line-height:1.6;">
        Personaliza el formulario para este workspace. Los cambios aplican a partir del próximo assessment.
        <strong>Las preguntas personalizadas no afectan el score total</strong> — sus respuestas se guardan por separado.
      </p>
    </div>

    <!-- Editor de preguntas por sección -->
    <div v-for="sec in SECTIONS" :key="sec.id" class="section-card">
      <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:6px;">
        <div class="section-title" style="margin-bottom:0;">{{ sec.title }}</div>
        <span style="font-size:11px;color:var(--al-ink-3);">{{ activeCount(sec) }}/{{ sec.questions.length }} activas</span>
      </div>
      <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:12px;line-height:1.5;">
        Activa/desactiva preguntas o edita su texto. Guardado automático.
      </p>

      <!-- Preguntas estándar -->
      <div v-for="(q, qi) in sec.questions" :key="qi"
        :style="`padding:14px 0;border-bottom:1px solid var(--al-line);${isDisabled(sec.id, qi) ? 'opacity:0.5;' : ''}`">
        <div style="display:flex;align-items:flex-start;gap:10px;">
          <button :disabled="state.soloLectura" @click="toggleQuestionDisabled(qKey(sec.id, qi))"
            :title="isDisabled(sec.id, qi) ? 'Activar' : 'Desactivar'"
            :style="`flex-shrink:0;margin-top:3px;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:600;cursor:pointer;border:1.5px solid ${isDisabled(sec.id, qi) ? 'var(--al-line)' : 'var(--al-ink)'};background:${isDisabled(sec.id, qi) ? 'var(--al-card)' : 'var(--al-track)'};color:${isDisabled(sec.id, qi) ? 'var(--al-ink-3)' : 'var(--al-ink)'};`">
            {{ isDisabled(sec.id, qi) ? 'Desactivada' : 'Activa' }}
          </button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:10px;font-weight:600;color:var(--al-ink-3);letter-spacing:0.06em;text-transform:uppercase;margin-bottom:4px;">P{{ qi + 1 }}</div>
            <textarea class="field-input" rows="2"
              style="font-size:13px;resize:vertical;min-height:52px;"
              :disabled="isDisabled(sec.id, qi) || state.soloLectura"
              :value="displayText(sec.id, qi, q.text)"
              @input="saveQuestionText(qKey(sec.id, qi), $event.target.value)"></textarea>
            <button v-if="hasCustomText(sec.id, qi, q.text)" :disabled="state.soloLectura"
              @click="restoreQuestionText(qKey(sec.id, qi))"
              style="font-size:11px;color:var(--al-ink-3);background:none;border:none;cursor:pointer;text-decoration:underline;padding:0;margin-top:2px;">
              Restaurar texto original
            </button>
          </div>
        </div>
      </div>

      <!-- Preguntas personalizadas -->
      <div v-for="(cq, cqi) in customQuestions(sec.id)" :key="cqi"
        style="background:var(--al-track);border:1.5px solid var(--al-line);border-radius:var(--al-radius-control);padding:14px;margin-top:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span style="font-size:11px;font-weight:600;color:var(--al-ink);text-transform:uppercase;letter-spacing:0.06em;">Pregunta personalizada {{ cqi + 1 }}</span>
          <button :disabled="state.soloLectura" @click="removeCustomQuestion(sec.id, cqi)"
            style="background:none;border:none;font-size:18px;cursor:pointer;color:var(--al-ink-3);padding:0;line-height:1;">✕</button>
        </div>
        <textarea class="field-input" rows="2" placeholder="Texto de la pregunta…"
          style="font-size:13px;resize:vertical;margin-bottom:10px;" :disabled="state.soloLectura"
          :value="cq.texto"
          @input="saveCustomQuestionField(sec.id, cqi, 'texto', $event.target.value)"></textarea>
        <div style="font-size:11px;color:var(--al-ink-3);margin-bottom:6px;font-weight:500;">4 opciones de respuesta (de menor a mayor):</div>
        <input v-for="(opt, oi) in cq.opts" :key="oi"
          class="field-input" type="text" :placeholder="`Opción ${oi + 1}`"
          style="font-size:12px;padding:6px 10px;margin-bottom:6px;" :disabled="state.soloLectura"
          :value="opt"
          @input="saveCustomQuestionField(sec.id, cqi, `opt${oi}`, $event.target.value)" />
      </div>

      <!-- Agregar pregunta personalizada -->
      <button v-if="canAddCustom(sec.id)" class="btn sm" style="margin-top:14px;" :disabled="state.soloLectura"
        @click="addCustomQuestion(sec.id)">+ Agregar pregunta personalizada</button>
      <p v-else style="font-size:12px;color:var(--al-ink-3);margin-top:10px;">
        Máximo 3 preguntas personalizadas por sección.
      </p>
    </div>

    <!-- Eliminar cuenta: disponible también en solo lectura y sin verificar; el super_admin no puede borrarse. -->
    <div v-if="!state.superAdmin" style="margin-top:24px;">
      <EliminarCuentaView v-if="mostrarEliminar" />
      <button v-else type="button" data-test="abrir-eliminar" @click="mostrarEliminar = true"
        style="background:none;border:none;padding:0;cursor:pointer;font-size:12px;color:var(--al-ink-3);text-decoration:underline;">
        Eliminar mi cuenta
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import EliminarCuentaView from './EliminarCuentaView.vue';
const mostrarEliminar = ref(false);
import { state } from '../../assets/admin-state.js';

// Al activar se abre el consentimiento: la casilla solo queda marcada si ya está activa.
function onAiChange(ev) {
  saveAiEnabled(ev.target.checked);
  ev.target.checked = state.aiEnabled;
}
import {
  saveAnonymityMode, saveAiEnabled, saveTeamHealthEnabled, saveGuidanceText,
  saveCadenceWeeks, saveWebhookUrl, testWebhook,
  toggleQuestionDisabled, saveQuestionText, restoreQuestionText,
  addCustomQuestion, removeCustomQuestion, saveCustomQuestionField,
} from '../../assets/admin-api.js';
import { SECTIONS } from '../../assessment-config.js';

const ANON_MODES = [
  { key: 'full',    label: 'Anónimo total',  desc: 'Solo se guarda el rol. El campo nombre no aparece en el formulario.' },
  { key: 'semi',    label: 'Semi-anónimo',   desc: 'El participante puede escribir un identificador (Dev1, Dev2). El coach lo ve.' },
  { key: 'nominal', label: 'Nominal',        desc: 'El participante escribe su nombre. Recomendado solo para autoevaluaciones individuales.' },
];

function qKey(secId, qi) { return `${secId}_${qi}`; }

function overrideOf(secId, qi) { return (state.configOverrides || {})[qKey(secId, qi)] || {}; }

function isDisabled(secId, qi)            { return !!overrideOf(secId, qi).disabled; }
function displayText(secId, qi, orig)     { return overrideOf(secId, qi).texto || orig; }
function hasCustomText(secId, qi, orig)   { const ov = overrideOf(secId, qi); return ov.texto && ov.texto !== orig; }
function activeCount(sec)                 { return sec.questions.filter((_, qi) => !isDisabled(sec.id, qi)).length; }
function customQuestions(secId)           { return (state.configCustom || {})[secId] || []; }
function canAddCustom(secId)              { return customQuestions(secId).length < 3; }
</script>
