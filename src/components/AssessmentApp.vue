<template>
  <div class="shell">
    <div class="header">
      <div class="header-eyebrow" style="display:flex;align-items:center;gap:8px;">
        <span v-if="!branding.marca && !branding.logoUrl" v-html="logo" style="display:inline-flex;"></span>
        {{ branding.marca || BRAND_NAME }}
      </div>
      <h1>
        <img v-if="branding.logoUrl" :src="branding.logoUrl" :alt="branding.marca || ''"
          style="max-height:48px;max-width:200px;object-fit:contain;display:block;" />
        <template v-else-if="branding.marca">{{ branding.marca }}</template>
        <template v-else>Assessment de<br />Madurez Agile</template>
      </h1>
      <p>Evaluación del nivel de adopción de Scrum para Product Owners y Dev Teams. 20 preguntas · ~12 minutos.</p>
    </div>

    <!-- Loading -->
    <div v-if="screen === 'loading'" style="text-align:center;padding:80px 20px;color:var(--al-ink-3);font-size:15px;">
      Cargando…
    </div>

    <!-- Link inválido (token inexistente/regenerado, equipo borrado o link sin datos) -->
    <div v-else-if="screen === 'invalid'" class="state-msg">
      <div style="font-size:40px;margin-bottom:20px;">🔗</div>
      <p>Este link ya no es válido. Pide el link actualizado a tu coach.</p>
    </div>

    <!-- Error de carga -->
    <div v-else-if="screen === 'error'" class="state-msg">
      <p>No se pudo cargar la página del equipo. Revisa tu conexión e inténtalo de nuevo.</p>
    </div>

    <!-- Equipo inactivo -->
    <div v-else-if="screen === 'inactive'" class="state-msg">
      <h2>{{ teamName || 'Equipo' }}</h2>
      <p>Este equipo no está activo en este momento. Si crees que es un error, avísale a tu coach.</p>
    </div>

    <!-- Sin ciclo abierto ni resultado publicado -->
    <div v-else-if="screen === 'none'" class="state-msg">
      <h2>{{ teamName || 'Equipo' }}</h2>
      <p>No hay evaluación abierta en este momento. Tu coach te avisará cuando empiece el próximo ciclo.</p>
    </div>

    <!-- Ya respondió este ciclo -->
    <div v-else-if="screen === 'thanks'">
      <div class="state-msg" style="padding-bottom:40px;">
        <div style="width:72px;height:72px;border-radius:50%;background:var(--al-data-soft);display:flex;align-items:center;justify-content:center;margin:0 auto 28px;font-size:32px;color:var(--al-data-strong);">✓</div>
        <h2 style="font-size:clamp(24px,4vw,32px);line-height:1.15;">¡Gracias por responder!</h2>
        <p>Ya respondiste el ciclo <strong>{{ cicloAbierto?.nombre }}</strong> desde este dispositivo. Verán los resultados juntos en la Retro.</p>
        <p v-if="submitStatus === 'ok'" style="font-size:13px;color:var(--al-data-strong);margin-top:12px;">✓ Respuesta guardada correctamente.</p>
      </div>
      <template v-if="portal?.publicado">
        <div class="results-heading">Último resultado publicado</div>
        <TeamResults :publicado="portal.publicado" :evolucion="portal.evolucion || []" :plans="portal.plans || []" />
      </template>
    </div>

    <!-- Resultado publicado -->
    <div v-else-if="screen === 'results'">
      <div class="results-heading">{{ teamName }} · Resultado publicado</div>
      <TeamResults :publicado="portal.publicado" :evolucion="portal.evolucion || []" :plans="portal.plans || []" />
    </div>

    <!-- Link viejo sin equipo: selector -->
    <div v-else-if="screen === 'picker'" class="intro">
      <div class="field-group">
        <label>¿A qué equipo perteneces?</label>
        <div v-if="!teamsLoaded" class="teams-loading">Cargando equipos…</div>
        <div v-else-if="teams.length === 0" class="teams-loading">No hay equipos disponibles. Pide el link de tu equipo a tu coach.</div>
        <select v-else class="field-input" :value="teamId" @change="onTeamChange">
          <option value="">— Selecciona tu equipo —</option>
          <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </div>
      <div class="nav" style="border-top:none;padding-top:0;margin-top:28px;">
        <button class="btn primary" @click="pickTeam" :disabled="!teamId || resolving">Comenzar assessment →</button>
      </div>
      <p v-if="pickError" style="margin-top:12px;font-size:13px;color:var(--al-on-action-soft);">{{ pickError }}</p>
    </div>

    <!-- Briefing -->
    <div v-else-if="screen === 'briefing'" style="padding:8px 0;">
      <div style="font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:var(--al-ink);margin-bottom:16px;">
        Antes de comenzar
      </div>
      <div style="font-size:16px;line-height:1.75;color:var(--al-ink-2);white-space:pre-wrap;">{{ briefingTexto }}</div>
      <div class="nav" style="border-top:none;padding-top:0;margin-top:32px;">
        <button class="btn primary" @click="stage = 'intro'">Entendido, comenzar →</button>
      </div>
    </div>

    <!-- Intro -->
    <div v-else-if="screen === 'intro'" class="intro">
      <div class="intro-cards">
        <div class="intro-card">
          <div class="intro-card-icon">📋</div>
          <div class="intro-card-title">20 preguntas</div>
          <div class="intro-card-desc">6 dimensiones de madurez Scrum</div>
        </div>
        <div class="intro-card">
          <div class="intro-card-icon">⏱</div>
          <div class="intro-card-title">~12 minutos</div>
          <div class="intro-card-desc">Sin necesidad de cuenta ni login</div>
        </div>
        <div class="intro-card">
          <div class="intro-card-icon">📊</div>
          <div class="intro-card-title">Resultados en la Retro</div>
          <div class="intro-card-desc">Tu coach los comparte con el equipo después de revisarlos juntos.</div>
        </div>
        <div class="intro-card">
          <div class="intro-card-icon">☁️</div>
          <div class="intro-card-title">Resultados guardados</div>
          <div class="intro-card-desc">Análisis organizacional disponible</div>
        </div>
      </div>

      <div class="field-group">
        <label>¿A qué equipo perteneces?</label>
        <div v-if="teams.length === 0" class="teams-loading">Cargando equipos…</div>
        <div v-else-if="teamLocked"
          style="padding:10px 14px;background:var(--al-track);border:1.5px solid var(--al-line);border-radius:var(--al-radius-control);font-size:15px;color:var(--al-ink);font-weight:500;">
          {{ teamName }}
        </div>
        <select v-else class="field-input" :value="teamId" @change="onTeamChange">
          <option value="">— Selecciona tu equipo —</option>
          <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </div>

      <div v-if="anonymityMode !== 'full'" class="field-group">
        <label>
          {{ anonymityMode === 'nominal' ? 'Tu nombre' : 'Identificador de rol' }}
          <span v-if="anonymityMode !== 'nominal'" style="color:var(--al-ink-3);font-weight:400">(opcional)</span>
        </label>
        <input class="field-input" type="text"
          :placeholder="anonymityMode === 'nominal' ? 'Ej. María García' : 'Ej. Dev1, Dev2'"
          v-model="participantName" autocomplete="off" maxlength="200" />
      </div>

      <div class="role-select">
        <label>¿Cuál es tu rol en el equipo?</label>
        <div class="role-opts">
          <button v-for="r in ['Product Owner', 'Dev Team', 'Scrum Master', 'Otro']" :key="r"
            class="role-btn" :class="{ selected: role === r }" @click="role = r">{{ r }}</button>
        </div>
        <p v-if="role === 'Scrum Master'" style="margin-top:12px;font-size:13px;color:var(--al-on-action-soft);background:var(--al-action-soft);border-radius:var(--al-radius-control);padding:10px 14px;">
          Como Scrum Master, responde desde la perspectiva del equipo completo. Las preguntas evalúan las prácticas del equipo, no solo las tuyas.
        </p>
      </div>

      <div style="background:var(--al-track);border-left:3px solid var(--al-ink);border-radius:0 var(--al-radius-control) var(--al-radius-control) 0;padding:10px 14px;margin-top:16px;font-size:13px;color:var(--al-ink-2);line-height:1.6;">
        <template v-if="guidanceText">{{ guidanceText }}</template>
        <template v-else>
          Este assessment está diseñado para completarse de forma <strong>individual</strong>, sin coordinarlo con tus compañeros.
          {{ anonMsgFull }} No hay respuestas correctas o incorrectas.
        </template>
      </div>

      <div class="nav" style="border-top:none;padding-top:0;margin-top:28px;">
        <button class="btn primary" @click="startAssessment" :disabled="!canStart">Comenzar assessment →</button>
      </div>

      <div v-if="portal?.publicado" style="margin-top:36px;padding-top:20px;border-top:1px solid var(--al-line);">
        <button class="btn" type="button" @click="showLastResult = !showLastResult" :aria-expanded="showLastResult">
          {{ showLastResult ? 'Ocultar último resultado' : 'Ver último resultado' }}
        </button>
        <div v-if="showLastResult" style="margin-top:20px;">
          <TeamResults :publicado="portal.publicado" :evolucion="portal.evolucion || []" :plans="portal.plans || []" />
        </div>
      </div>
    </div>

    <!-- Contexto del equipo -->
    <div v-else-if="screen === 'context'" class="intro">
      <div style="font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:var(--al-ink);margin-bottom:12px;">Contexto del equipo</div>
      <p style="font-size:15px;color:var(--al-ink-2);margin-bottom:28px;line-height:1.65;">
        Estas preguntas ayudan a personalizar el assessment. La primera adapta la sección Excelencia Técnica a tu tipo de equipo.
      </p>

      <div class="field-group">
        <label>¿El equipo trabaja en desarrollo de software?
          <span style="background:var(--al-track);color:var(--al-ink);font-size:10px;font-weight:600;padding:1px 8px;border-radius:99px;margin-left:6px;">Adapta las preguntas técnicas</span>
        </label>
        <div class="role-opts" style="flex-wrap:wrap;margin-top:6px;">
          <button v-for="o in ['Sí', 'No']" :key="o" class="role-btn" :class="{ selected: teamType === o }" @click="teamType = o">{{ o }}</button>
        </div>
      </div>

      <div v-for="{ label, opts, model } in contextFields" :key="label" class="field-group">
        <label>{{ label }} <span style="color:var(--al-ink-3);font-weight:400">(opcional)</span></label>
        <div class="role-opts" style="flex-wrap:wrap;margin-top:6px;">
          <button v-for="o in opts" :key="o" class="role-btn" :class="{ selected: contextValues[model] === o }"
            @click="contextValues[model] = o">{{ o }}</button>
        </div>
      </div>

      <div class="nav" style="border-top:none;padding-top:0;margin-top:8px;">
        <button class="btn" @click="stage = 'intro'">← Volver</button>
        <button class="btn primary" @click="startContext">Comenzar assessment →</button>
      </div>
    </div>

    <!-- Sección de preguntas -->
    <div v-else-if="screen === 'section'">
      <div class="progress-wrap">
        <div class="progress-meta">
          <span class="progress-label">{{ sec.tag }}</span>
          <span class="progress-count">{{ answeredCount }}/{{ totalQ }} respondidas</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: progressPct + '%' }"></div>
        </div>
      </div>

      <div class="section-chip">{{ sec.tag }}<span class="role-tag">{{ sec.role }}</span></div>
      <div class="section-title">
        {{ sec.title }}
        <span v-if="sec.id === 'tecnico' && teamType === 'No'"
          style="display:inline-block;background:var(--al-track);color:var(--al-ink);font-size:11px;font-weight:600;padding:1px 8px;border-radius:99px;margin-left:8px;vertical-align:middle;">
          Equipo no-software
        </span>
      </div>
      <div class="section-desc">{{ secDesc }}</div>

      <p v-if="sectionNote" style="margin:0 0 20px;font-size:13px;color:var(--al-ink);background:var(--al-track);border-radius:var(--al-radius-control);padding:10px 14px;">
        <strong>Nota:</strong> {{ sectionNote }}
      </p>

      <div v-for="({ q, qi }, idx) in activeQs" :key="`${sec.id}_${qi}`" class="question">
        <div class="question-text">
          <span class="question-num">P{{ idx + 1 }}</span>{{ qText(sec.id, qi, q.text) }}
        </div>
        <div class="options" role="radiogroup" :aria-label="qText(sec.id, qi, q.text)">
          <button v-for="(opt, oi) in q.opts" :key="oi"
            class="option" :class="{ selected: answers[`${sec.id}_${qi}`] === oi }"
            role="radio" :aria-checked="answers[`${sec.id}_${qi}`] === oi"
            @click="pick(`${sec.id}_${qi}`, oi)">
            <span class="option-score">{{ oi + 1 }}</span>
            <span class="option-label">{{ opt }}</span>
          </button>
        </div>
      </div>

      <!-- Preguntas personalizadas -->
      <div v-for="(cq, cidx) in customQs" :key="cq.id"
        class="question" style="border-top:2px dashed var(--al-line);padding-top:20px;margin-top:4px;">
        <div style="font-size:10px;font-weight:600;color:var(--al-ink);letter-spacing:0.08em;text-transform:uppercase;margin-bottom:6px;">Pregunta adicional</div>
        <div class="question-text">
          <span class="question-num">P{{ activeQs.length + cidx + 1 }}</span>{{ cq.texto }}
        </div>
        <div class="options" role="radiogroup">
          <button v-for="(opt, oi) in cq.opts.filter(Boolean)" :key="oi"
            class="option" :class="{ selected: customAnswers[cq.id] === oi }"
            role="radio" :aria-checked="customAnswers[cq.id] === oi"
            @click="pickCustom(cq.id, oi)">
            <span class="option-score">{{ oi + 1 }}</span>
            <span class="option-label">{{ opt }}</span>
          </button>
        </div>
      </div>

      <div class="open-question">
        <label style="font-size:14px;display:block;margin-bottom:8px;">
          <strong style="font-weight:500;color:var(--al-ink);">Comentario abierto</strong>
          <span style="color:var(--al-ink-3);font-weight:400;"> — ¿Qué está bloqueando más a tu equipo en esta área? (opcional)</span>
        </label>
        <textarea class="field-input" placeholder="Escribe tu observación aquí…" maxlength="2000"
          :value="openTexts[sec.id] || ''"
          @input="openTexts[sec.id] = $event.target.value"></textarea>
      </div>

      <div class="nav">
        <button v-if="currentSection > 0" class="btn" @click="prev">← Anterior</button>
        <button class="btn primary" :disabled="!secDone" @click="onNext">
          {{ nextLabel }}
        </button>
      </div>
    </div>

    <!-- Salud del equipo -->
    <div v-else-if="screen === 'health'">
      <div class="progress-wrap">
        <div class="progress-meta">
          <span class="progress-label" style="color:var(--al-data-strong);">Salud del equipo</span>
          <span class="progress-count">{{ Object.keys(healthAnswers).length }}/{{ HEALTH_QUESTIONS.length }} respondidas</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:100%;background:var(--al-data-strong);"></div>
        </div>
      </div>

      <div class="section-chip" style="background:var(--al-data-soft);color:var(--al-data-strong);">
        Sección adicional<span class="role-tag" style="background:var(--al-data-strong);color:var(--al-card);">Todo el equipo</span>
      </div>
      <div class="section-title">Seguridad psicológica del equipo</div>
      <div class="section-desc">Estas 3 preguntas son opcionales. Evalúan el clima de confianza del equipo. Los resultados son independientes del score de madurez Scrum.</div>

      <div v-for="(hq, qi) in HEALTH_QUESTIONS" :key="hq.id" class="question">
        <div class="question-text"><span class="question-num">P{{ qi + 1 }}</span>{{ hq.text }}</div>
        <div class="options" role="radiogroup">
          <button v-for="(opt, oi) in hq.opts" :key="oi"
            class="option" :class="{ selected: healthAnswers[hq.id] === oi }"
            role="radio" :aria-checked="healthAnswers[hq.id] === oi"
            @click="healthAnswers[hq.id] = oi">
            <span class="option-score">{{ oi + 1 }}</span>
            <span class="option-label">{{ opt }}</span>
          </button>
        </div>
      </div>

      <div class="nav">
        <button class="btn" @click="backFromHealth">← Volver</button>
        <button class="btn primary" :disabled="!healthDone" @click="submitSurvey">Enviar</button>
      </div>
    </div>

    <!-- Envío de la respuesta -->
    <div v-else-if="screen === 'submit'" class="state-msg">
      <p v-if="submitStatus === 'sending'">Enviando tu respuesta…</p>
      <p v-else-if="submitStatus === 'denied' && cycleClosed" style="color:var(--al-on-action-soft);">
        El ciclo se cerró antes de que enviaras tu respuesta. Avísale a tu coach.
      </p>
      <p v-else-if="submitStatus === 'error' || submitStatus === 'denied'" style="color:var(--al-on-action-soft);">
        Error al guardar.
        <button class="btn" @click="submitResults" style="padding:3px 10px;font-size:12px;margin-left:6px;">Reintentar</button>
      </p>
      <div v-if="submitStatus === 'denied' || submitStatus === 'error'" style="margin-top:24px;">
        <button class="btn" @click="backToStart">← Volver</button>
      </div>
    </div>

    <!-- Footer de anonimato (fixed) -->
    <div v-if="showAnonFooter" class="anon-footer">
      <span style="margin-right:6px;">🔒</span>{{ anonMsg }}
      <span v-if="aiEnabled" style="color:var(--al-ink-3);"> · Los comentarios pueden analizarse de forma agregada por IA para generar recomendaciones. Nunca se identifican autores.</span>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import { applyAccent, BRAND_NAME, logoSvg } from '../../shared/brand.js';

const logo = logoSvg({ size: 22, themed: true });
import { collection, query, where, getDocs, getDoc, doc, addDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, fns } from '../firebase.js';
import { SECTIONS, HEALTH_QUESTIONS, getLevel } from '../../assessment-config.js';
import { calcResults as calcScores, buildResponseDoc } from '../lib/assessment-scoring.js';
import { teamPageView } from '../lib/team-page-state.js';
import TeamResults from './TeamResults.vue';

// mode: cómo se abrió la página. 'team' = /e/<token>; 'picker' = link viejo sin equipo.
const mode = ref('loading'); // 'loading' | 'team' | 'picker' | 'invalid' | 'error'
const portal = ref(null);
const portalLoaded = ref(false);
const wsReady = ref(false);
// Paso de la encuesta dentro de la vista 'survey' (o en curso aunque la ficha cambie).
const stage = ref('intro'); // 'briefing' | 'intro' | 'context' | 'section' | 'health' | 'submit'
const showLastResult = ref(false);
const resolving = ref(false);
const pickError = ref('');
const teamsLoaded = ref(false);
const submitCiclo = ref(null); // ciclo con el que se respondió: {id, nombre}
const answeredTick = ref(0);
const answeredLocal = new Set();
const currentSection = ref(0);
const answers = reactive({});
const customAnswers = reactive({});
const role = ref('');
const teams = ref([]);
const teamId = ref('');
const teamName = ref('');
const teamLocked = ref(false);
const participantName = ref('');
const submitStatus = ref('');
const teamSize = ref('');
const teamAge = ref('');
const dedicatedPO = ref('');
const workMode = ref('');
const teamType = ref('');
const openTexts = reactive({});
const startedAt = ref(null);
const briefingTexto = ref('');
const anonymityMode = ref('nominal');
const aiEnabled = ref(false);
const healthEnabled = ref(false);
const healthAnswers = reactive({});
const guidanceText = ref('');
const wsConfig = reactive({ questionOverrides: {}, customQuestions: {} });
const branding = reactive({ marca: '', logoUrl: '', colorAcento: '' });

let wsId = '';

// ── Context fields config ──────────────────────────────────────────────
const contextFields = [
  { label: '¿Cuánto tiempo lleva el equipo trabajando con Scrum?', opts: ['< 3 meses', '3–12 meses', '1–2 años', '> 2 años'], model: 'teamAge' },
  { label: '¿Cuántas personas hay en el equipo?', opts: ['3–5', '6–8', '9+'], model: 'teamSize' },
  { label: '¿El Product Owner tiene dedicación exclusiva a este equipo?', opts: ['Sí', 'No', 'Compartido'], model: 'dedicatedPO' },
  { label: '¿Cómo trabaja el equipo?', opts: ['Presencial', 'Híbrido', 'Totalmente remoto'], model: 'workMode' },
];

// Proxy so v-for can read/write context pill values by model name
const contextValues = new Proxy({}, {
  get(_, key) {
    if (key === 'teamAge') return teamAge.value;
    if (key === 'teamSize') return teamSize.value;
    if (key === 'dedicatedPO') return dedicatedPO.value;
    if (key === 'workMode') return workMode.value;
    return undefined;
  },
  set(_, key, val) {
    if (key === 'teamAge') teamAge.value = val;
    else if (key === 'teamSize') teamSize.value = val;
    else if (key === 'dedicatedPO') dedicatedPO.value = val;
    else if (key === 'workMode') workMode.value = val;
    return true;
  },
});

// ── Computed ──────────────────────────────────────────────────────────
const sec = computed(() => SECTIONS[currentSection.value] ?? SECTIONS[0]);

const activeQs = computed(() => {
  const ov = wsConfig.questionOverrides;
  const secId = sec.value.id;
  const qs = secId === 'tecnico' && teamType.value === 'No' && sec.value.altQuestions
    ? sec.value.altQuestions
    : sec.value.questions;
  return qs.map((q, qi) => ({ q, qi })).filter(({ qi }) => !(ov[`${secId}_${qi}`] || {}).disabled);
});

const customQs = computed(() => {
  return ((wsConfig.customQuestions || {})[sec.value.id] || [])
    .filter(cq => cq.texto && cq.opts.filter(Boolean).length >= 2);
});

const totalQ = computed(() => {
  const ov = wsConfig.questionOverrides || {};
  return SECTIONS.reduce((a, s) => {
    const qs = s.id === 'tecnico' && teamType.value === 'No' && s.altQuestions ? s.altQuestions : s.questions;
    return a + qs.filter((_, qi) => !(ov[`${s.id}_${qi}`] || {}).disabled).length;
  }, 0);
});

const answeredCount = computed(() => Object.keys(answers).length);
const progressPct = computed(() => totalQ.value > 0 ? Math.round((answeredCount.value / totalQ.value) * 100) : 0);

const secDone = computed(() =>
  activeQs.value.every(({ qi }) => answers[`${sec.value.id}_${qi}`] !== undefined)
);

const isLastSection = computed(() => currentSection.value === SECTIONS.length - 1);

const nextLabel = computed(() => {
  if (!isLastSection.value) return 'Siguiente →';
  return healthEnabled.value ? 'Siguiente: Salud del equipo →' : 'Enviar';
});

const canStart = computed(() => !!(
  role.value && teamId.value &&
  (anonymityMode.value !== 'nominal' || participantName.value.trim())
));

const cicloAbierto = computed(() => portal.value?.encuesta?.cicloAbierto || null);

function answerKey(cicloId, tId) {
  return `assessment_${cicloId}_${tId}`;
}

// "Ya respondió" se detecta por dispositivo. Si localStorage falla (modo privado) cuenta como no respondido,
// salvo que haya respondido en esta misma sesión.
const answered = computed(() => {
  answeredTick.value; // localStorage no es reactivo
  const c = cicloAbierto.value;
  if (!c || !teamId.value) return false;
  const key = answerKey(c.id, teamId.value);
  if (answeredLocal.has(key)) return true;
  // Antes la clave usaba el nombre del ciclo: quien respondió con la versión anterior sigue contando.
  const legacyKey = answerKey(c.nombre, teamId.value);
  try { return !!localStorage.getItem(key) || (!!c.nombre && !!localStorage.getItem(legacyKey)); } catch { return false; }
});

const pageView = computed(() => teamPageView({ portal: portal.value, answered: answered.value }));

// Pasos ya empezados de la encuesta: no se interrumpen aunque la ficha cambie (p. ej. se cierra el ciclo).
const IN_PROGRESS = ['context', 'section', 'health', 'submit'];

const screen = computed(() => {
  if (mode.value !== 'team') return mode.value;
  if (!portalLoaded.value) return 'loading';
  if (IN_PROGRESS.includes(stage.value)) return stage.value;
  if (!portal.value) return 'invalid';
  if (!wsReady.value) return 'loading';
  const v = pageView.value;
  return v === 'survey' ? stage.value : v;
});

// El envío fue rechazado porque el ciclo con el que se respondió ya no es el abierto.
const cycleClosed = computed(() => {
  const c = cicloAbierto.value;
  return !c || c.id !== submitCiclo.value?.id;
});

const healthDone = computed(() => HEALTH_QUESTIONS.every(q => healthAnswers[q.id] !== undefined));

const showAnonFooter = computed(() => ['intro', 'context', 'section', 'health'].includes(screen.value));

const anonMsg = computed(() => {
  const msgs = {
    full: 'Tus respuestas son completamente anónimas. Solo se registra tu rol.',
    semi: 'Tus respuestas se guardan con un identificador de rol. El coach no ve tu nombre.',
    nominal: 'Tus respuestas están vinculadas a tu nombre.',
  };
  return msgs[anonymityMode.value] || msgs.full;
});

const anonMsgFull = computed(() => {
  if (anonymityMode.value === 'full') return 'Tus respuestas son completamente anónimas.';
  if (anonymityMode.value === 'semi') return 'Tus respuestas se guardan con un identificador de rol.';
  return 'Tus respuestas están vinculadas a tu nombre.';
});

const sectionNote = computed(() => {
  if (!sec.value) return '';
  const notes = {
    'Product Owner': {
      'Dev Team': 'Responde desde lo que has observado sobre cómo se gestiona el backlog y la relación con el PO.',
      'Scrum Master': 'Responde desde tu perspectiva como facilitador de la relación entre el PO y el equipo.',
      'Otro': 'Responde desde lo que has podido observar en el equipo.',
    },
    'Dev Team': {
      'Product Owner': 'Responde desde lo que has podido observar sobre las prácticas del equipo de desarrollo.',
      'Scrum Master': 'Responde desde tu perspectiva como facilitador del equipo.',
      'Otro': 'Responde desde lo que has podido observar en el equipo.',
    },
    'PO + Dev Team': {
      'Scrum Master': 'Responde desde tu perspectiva como facilitador: observas estas prácticas de cerca y tu percepción es valiosa.',
      'Otro': 'Responde desde lo que has podido observar en el equipo.',
    },
  };
  return notes[sec.value.role]?.[role.value] || '';
});

const secDesc = computed(() => {
  const s = sec.value;
  return s.id === 'tecnico' && teamType.value === 'No' && s.altDesc ? s.altDesc : s.desc;
});

// ── Helpers ────────────────────────────────────────────────────────────
function qText(secId, qi, defaultText) {
  return wsConfig.questionOverrides[`${secId}_${qi}`]?.texto || defaultText;
}

// ── Actions ────────────────────────────────────────────────────────────
function onTeamChange(e) {
  const id = e.target.value;
  const t = teams.value.find(t => t.id === id);
  teamId.value = id;
  teamName.value = t ? t.name : '';
}

function pick(key, val) {
  answers[key] = val;
}

function pickCustom(cqId, val) {
  customAnswers[cqId] = val;
}

function startAssessment() {
  if (!canStart.value) return;
  stage.value = 'context';
}

function startContext() {
  const c = cicloAbierto.value;
  submitCiclo.value = c ? { id: c.id, nombre: c.nombre || '' } : null;
  stage.value = 'section';
  currentSection.value = 0;
  startedAt.value = Date.now();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function next() {
  currentSection.value++;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function prev() {
  currentSection.value--;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function onNext() {
  if (isLastSection.value) {
    healthEnabled.value ? goToHealth() : submitSurvey();
  } else {
    next();
  }
}

function goToHealth() {
  stage.value = 'health';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function backFromHealth() {
  stage.value = 'section';
  currentSection.value = SECTIONS.length - 1;
}

function submitSurvey() {
  stage.value = 'submit';
  submitStatus.value = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  submitResults();
}

function clearSurvey() {
  currentSection.value = 0;
  Object.keys(answers).forEach(k => delete answers[k]);
  Object.keys(customAnswers).forEach(k => delete customAnswers[k]);
  Object.keys(openTexts).forEach(k => delete openTexts[k]);
  Object.keys(healthAnswers).forEach(k => delete healthAnswers[k]);
  role.value = '';
  participantName.value = '';
  teamSize.value = '';
  teamAge.value = '';
  dedicatedPO.value = '';
  workMode.value = '';
  teamType.value = '';
  startedAt.value = null;
}

function calcResults() {
  return calcScores(answers, { overrides: wsConfig.questionOverrides || {}, nonSoftware: teamType.value === 'No' });
}

async function submitResults() {
  if (submitStatus.value === 'ok' || submitStatus.value === 'sending') return;
  submitStatus.value = 'sending';

  const ciclo = submitCiclo.value;
  if (!ciclo) { submitStatus.value = 'denied'; return; }

  const { pct, dims } = calcResults();
  const level = getLevel(pct);

  try {
    const completionSeconds = startedAt.value ? Math.round((Date.now() - startedAt.value) / 1000) : null;
    const respDoc = buildResponseDoc({
      wsId,
      teamId: teamId.value,
      teamName: teamName.value,
      participant: participantName.value,
      role: role.value,
      ciclo: ciclo.nombre,
      cicloId: ciclo.id,
      teamAge: teamAge.value,
      teamSize: teamSize.value,
      dedicatedPO: dedicatedPO.value,
      workMode: workMode.value,
      teamTypeAnswer: teamType.value,
      answers,
      openTexts,
      customAnswers,
      healthAnswers: healthEnabled.value ? healthAnswers : null,
      completionSeconds,
      results: { pct, dims },
      levelLabel: level.label,
      fecha: serverTimestamp(),
    });

    await addDoc(collection(db, 'respuestas'), respDoc);
  } catch (e) {
    // La regla rechaza (permission-denied) si el ciclo ya no está activo.
    submitStatus.value = e?.code === 'permission-denied' ? 'denied' : 'error';
    return;
  }

  const key = answerKey(ciclo.id, teamId.value);
  answeredLocal.add(key);
  try { localStorage.setItem(key, '1'); } catch { /* modo privado: queda en memoria */ }
  answeredTick.value++;
  submitStatus.value = 'ok';
  clearSurvey();
  stage.value = 'intro';
}

// Sale de la pantalla de envío fallido: limpia la encuesta y deja que la ficha decida la vista.
function backToStart() {
  clearSurvey();
  submitStatus.value = '';
  submitCiclo.value = null;
  stage.value = 'intro';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Links ──────────────────────────────────────────────────────────────
function tokenFromPath() {
  const m = (window.location.pathname || '').match(/^\/e\/([^/]+)\/?$/);
  if (!m) return '';
  try { return decodeURIComponent(m[1]); } catch { return ''; }
}

async function resolveAndRedirect(workspaceId, equipoId) {
  const resolver = httpsCallable(fns, 'resolverEnlaceEquipo');
  const { data } = await resolver({ workspaceId, equipoId });
  if (!data?.token) throw new Error('sin token');
  window.location.replace('/e/' + encodeURIComponent(data.token));
}

// Solo "not-found" significa que el link ya no sirve; red, App Check o error interno no.
function isNotFound(e) {
  return e?.code === 'functions/not-found' || e?.code === 'not-found';
}

async function pickTeam() {
  if (!teamId.value || resolving.value) return;
  resolving.value = true;
  pickError.value = '';
  try {
    await resolveAndRedirect(wsId, teamId.value);
  } catch (e) {
    resolving.value = false;
    if (isNotFound(e)) mode.value = 'invalid';
    else pickError.value = 'No se pudo abrir el assessment. Revisa tu conexión e inténtalo de nuevo.';
  }
}

// ── Workspace (briefing, IA, salud, guía y preguntas configuradas) ─────
async function loadWorkspace(id, { withBranding = false } = {}) {
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', id));
    const d = wsSnap.exists() ? wsSnap.data() : {};
    briefingTexto.value = d.briefingTexto || '';
    aiEnabled.value = d.aiEnabled || false;
    healthEnabled.value = d.teamHealthEnabled || false;
    guidanceText.value = d.guidanceText || '';
    if (withBranding) {
      if (d.colorAcento) branding.colorAcento = d.colorAcento;
      if (d.marca) branding.marca = d.marca;
      if (d.logoUrl) branding.logoUrl = d.logoUrl;
    }
  } catch { briefingTexto.value = ''; }

  try {
    const cfgSnap = await getDoc(doc(db, 'configuraciones', id));
    if (cfgSnap.exists()) {
      wsConfig.questionOverrides = cfgSnap.data().questionOverrides || {};
      wsConfig.customQuestions = cfgSnap.data().customQuestions || {};
    }
  } catch {
    wsConfig.questionOverrides = {};
    wsConfig.customQuestions = {};
  }
}

function applyPortal(p) {
  portal.value = p;
  teamId.value = p.teamId || '';
  teamName.value = p.teamName || '';
  teams.value = teamId.value ? [{ id: teamId.value, name: teamName.value }] : [];
  teamLocked.value = true;
  anonymityMode.value = p.encuesta?.anonymityMode || 'nominal';
  const b = p.branding || {};
  branding.marca = b.marca || '';
  branding.logoUrl = b.logoUrl || '';
  branding.colorAcento = b.colorAcento || '';
  if (p.teamName) document.title = p.teamName + ' — Assessment';
}

function watchPortal(token) {
  mode.value = 'team';
  let wsLoading = false;
  unsubscribe = onSnapshot(
    doc(db, 'portales', token),
    (snap) => {
      portalLoaded.value = true;
      if (!snap.exists()) { portal.value = null; return; }
      const p = snap.data();
      applyPortal(p);
      if (!wsLoading && p.ownerId) {
        wsLoading = true;
        wsId = p.ownerId;
        loadWorkspace(wsId).then(() => {
          if (!IN_PROGRESS.includes(stage.value)) stage.value = briefingTexto.value.trim() ? 'briefing' : 'intro';
          wsReady.value = true;
        });
      } else if (!p.ownerId) {
        wsReady.value = true;
      }
    },
    () => {
      // Error al escuchar: no se muestran datos viejos, pero tampoco se interrumpe una encuesta en curso.
      if (!IN_PROGRESS.includes(stage.value)) mode.value = 'error';
    },
  );
}

// ── Init ───────────────────────────────────────────────────────────────
let offAccent = null;
let unsubscribe = null;
watch(() => branding.colorAcento, (c) => {
  if (offAccent) offAccent();
  offAccent = applyAccent(c);
}, { immediate: true });
onUnmounted(() => {
  if (offAccent) offAccent();
  if (unsubscribe) unsubscribe();
});

onMounted(async () => {
  const token = tokenFromPath();
  if (token) {
    watchPortal(token);
    return;
  }

  const params = new URLSearchParams(window.location.search);
  wsId = params.get('workspaceId') || '';
  if (!wsId) {
    mode.value = 'invalid';
    return;
  }

  // Link viejo con equipo: se resuelve su token y se redirige al link único.
  const presetId = params.get('equipoId') || params.get('teamId');
  if (presetId) {
    try {
      await resolveAndRedirect(wsId, presetId);
    } catch (e) {
      mode.value = isNotFound(e) ? 'invalid' : 'error';
    }
    return;
  }

  // Link viejo sin equipo: selector; al elegir se resuelve y redirige.
  try {
    const tSnap = await getDocs(query(collection(db, 'equipos'), where('ownerId', '==', wsId)));
    teams.value = tSnap.docs
      .filter(d => d.data().activo === true)
      .map(d => ({ id: d.id, name: d.data().nombre }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch { teams.value = []; }
  teamsLoaded.value = true;
  await loadWorkspace(wsId, { withBranding: true });
  mode.value = 'picker';
});
</script>

<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: var(--al-font-body); background: var(--al-paper); color: var(--al-ink); min-height: 100vh; font-size: 16px; line-height: 1.6; }
.shell { max-width: 720px; margin: 0 auto; padding: 0 20px 100px; }
.header { padding: 48px 0 40px; border-bottom: 1px solid var(--al-line); margin-bottom: 40px; }
.header-eyebrow { font-size: 12px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--al-ink-2); margin-bottom: 12px; }
.header h1 { font-family: var(--al-font-display); font-size: clamp(28px, 5vw, 44px); line-height: 1.1; color: var(--al-ink); margin-bottom: 14px; }
.header p { font-size: 16px; color: var(--al-ink-2); max-width: 520px; line-height: 1.65; }
.progress-wrap { margin-bottom: 36px; }
.progress-meta { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
.progress-label { font-size: 13px; font-weight: 500; color: var(--al-ink-2); }
.progress-count { font-size: 13px; color: var(--al-ink-3); }
.progress-track { height: 3px; background: var(--al-line); border-radius: 99px; overflow: hidden; }
.progress-fill { height: 100%; background: var(--al-action); border-radius: 99px; transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1); }
.section-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--al-ink); background: var(--al-track); padding: 4px 10px; border-radius: 99px; margin-bottom: 10px; }
.section-title { font-family: var(--al-font-display); font-size: 22px; color: var(--al-ink); margin-bottom: 6px; }
.section-desc { font-size: 14px; color: var(--al-ink-2); margin-bottom: 28px; }
.role-tag { font-size: 11px; font-weight: 500; color: var(--al-ink-3); background: var(--al-track); border: 1px solid var(--al-line); padding: 2px 8px; border-radius: 99px; margin-left: 8px; }
.question { margin-bottom: 24px; }
.question-text { font-size: 15px; font-weight: 500; color: var(--al-ink); margin-bottom: 12px; line-height: 1.5; }
.question-num { font-size: 11px; font-weight: 600; color: var(--al-ink); margin-right: 6px; }
.options { display: flex; flex-direction: column; gap: 8px; }
.option { display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; background: var(--al-card); border: 1.5px solid var(--al-line); border-radius: var(--al-radius-control); cursor: pointer; transition: border-color 0.15s, background 0.15s, transform 0.1s; text-align: left; width: 100%; font-family: var(--al-font-body); }
.option:hover { border-color: var(--al-ink); background: var(--al-track); transform: translateX(2px); }
.option.selected { border-color: var(--al-ink); background: var(--al-track); }
.option-score { width: 22px; height: 22px; border-radius: 50%; background: var(--al-track); border: 1px solid var(--al-line); display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; color: var(--al-ink-3); flex-shrink: 0; margin-top: 1px; transition: background 0.15s, color 0.15s, border-color 0.15s; }
.option.selected .option-score { background: var(--al-ink); color: var(--al-card); border-color: var(--al-ink); }
.option-label { font-size: 14px; color: var(--al-ink); line-height: 1.5; }
.nav { display: flex; gap: 10px; margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--al-line); }
.btn { padding: 11px 22px; border-radius: var(--al-radius-control); font-size: 14px; font-weight: 500; cursor: pointer; border: 1.5px solid var(--al-line); background: var(--al-card); color: var(--al-ink); font-family: var(--al-font-body); transition: all 0.15s; }
.btn:hover { background: var(--al-track); border-color: var(--al-ink-3); }
.btn.primary { background: var(--al-action); border-color: var(--al-action); color: var(--al-on-action); margin-left: auto; }
.btn.primary:hover { filter: brightness(0.92); }
.btn:disabled { opacity: 0.35; cursor: not-allowed; }
.btn:disabled:hover { background: var(--al-card); border-color: var(--al-line); }
.intro { padding: 8px 0; }
.intro-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 28px 0; }
@media (max-width: 500px) { .intro-cards { grid-template-columns: 1fr; } }
.intro-card { background: var(--al-card); border: 1.5px solid var(--al-line); border-radius: var(--al-radius-control); padding: 16px 18px; }
.intro-card-icon { font-size: 20px; margin-bottom: 8px; }
.intro-card-title { font-size: 13px; font-weight: 600; color: var(--al-ink); margin-bottom: 4px; }
.intro-card-desc { font-size: 13px; color: var(--al-ink-2); }
.role-select { margin-bottom: 0; }
.role-select label { font-size: 15px; font-weight: 500; color: var(--al-ink); display: block; margin-bottom: 10px; }
.role-opts { display: flex; gap: 10px; flex-wrap: wrap; }
.role-btn { padding: 9px 18px; border: 1.5px solid var(--al-line); border-radius: 99px; background: var(--al-card); font-size: 13px; font-weight: 500; cursor: pointer; color: var(--al-ink); font-family: var(--al-font-body); transition: all 0.15s; }
.role-btn:hover { border-color: var(--al-ink); }
.role-btn.selected { background: var(--al-ink); border-color: var(--al-ink); color: var(--al-card); }
.field-group { margin-bottom: 20px; }
.field-group > label { font-size: 15px; font-weight: 500; color: var(--al-ink); display: block; margin-bottom: 10px; }
.field-input { width: 100%; padding: 10px 12px; border: 1.5px solid var(--al-line); border-radius: var(--al-radius-control); font-size: 14px; font-family: var(--al-font-body); background: var(--al-card); color: var(--al-ink); outline: none; transition: border-color 0.15s; appearance: none; -webkit-appearance: none; }
.field-input:focus { border-color: var(--al-ink); }
select.field-input { cursor: pointer; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%239198aa' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; padding-right: 32px; }
.teams-loading { font-size: 13px; color: var(--al-ink-3); padding: 10px 0; }
textarea.field-input { resize: vertical; min-height: 72px; line-height: 1.5; }
.open-question { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--al-line); }
.state-msg { text-align: center; padding: 64px 20px; }
.state-msg h2 { font-family: var(--al-font-display); font-size: 22px; margin-bottom: 12px; }
.state-msg p { font-size: 15px; color: var(--al-ink-2); max-width: 420px; margin: 0 auto; line-height: 1.7; }
.results-heading { font-size: 12px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--al-ink-2); margin-bottom: 16px; }
.anon-footer { position: fixed; bottom: 0; left: 0; right: 0; background: rgba(250,250,248,0.96); border-top: 1px solid var(--al-line); padding: 10px 20px; font-size: 12px; color: var(--al-ink-2); text-align: center; backdrop-filter: blur(4px); z-index: 100; line-height: 1.5; }
</style>
