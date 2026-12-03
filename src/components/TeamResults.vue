<template>
  <div class="team-results">
    <!-- Score + Radar -->
    <div class="section-card">
      <div class="score-hero">
        <div style="flex:1;min-width:160px;">
          <div class="score-big al-num" style="color:var(--al-ink);font-family:var(--al-font-display);">{{ publicado.avgTotal }}%</div>
          <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <LevelMeter :step="level.step" size="md" /> <LevelChip :level="level" />
          </div>
          <div style="margin-top:10px;font-size:12px;color:var(--al-ink-3);">
            {{ participantes }} participante{{ participantes !== 1 ? 's' : '' }}
          </div>
          <div v-if="publicado.cicloNombre" style="margin-top:4px;font-size:12px;color:var(--al-ink-3);">
            Ciclo: {{ publicado.cicloNombre }}<template v-if="publicadoStr"> · publicado el {{ publicadoStr }}</template>
          </div>
          <div v-if="level.desc" style="margin-top:12px;font-size:13px;color:var(--al-ink-2);line-height:1.5;">{{ level.desc }}</div>
        </div>
        <div style="flex:0 0 auto;width:220px;">
          <canvas ref="radarCanvasRef" style="display:block;width:100%;max-height:220px;"></canvas>
        </div>
      </div>
    </div>

    <!-- Dimensiones -->
    <div v-if="dims.length" class="section-card">
      <div class="section-title">Resultados por dimensión</div>
      <div v-for="dim in dims" :key="dim.key" class="dim-row">
        <div class="dim-row-header">
          <span class="dim-label">{{ dim.label }}</span>
          <span class="dim-pct al-num">{{ dimPct(dim.key) }}%</span>
        </div>
        <div class="dim-bar-wrap">
          <div class="dim-bar" :style="{ width: dimPct(dim.key) + '%', background: 'var(--al-data-line)' }"></div>
        </div>
      </div>
    </div>

    <!-- Evolución (solo ciclos publicados) -->
    <div v-if="evol.length >= 2" class="section-card">
      <div class="section-title">Evolución histórica</div>
      <div v-for="(ev, i) in evol" :key="ev.cicloId || ev.cicloNombre" class="evol-row">
        <div style="width:110px;font-size:13px;font-weight:500;flex-shrink:0;">{{ ev.cicloNombre }}</div>
        <div style="flex:1;min-width:80px;background:var(--al-track);border-radius:99px;height:8px;overflow:hidden;">
          <div :style="{ width: ev.avgTotal + '%', height: '100%', background: 'var(--al-data-line)', borderRadius: '99px' }"></div>
        </div>
        <div style="font-size:13px;font-weight:600;width:44px;text-align:right;flex-shrink:0;color:var(--al-ink);">{{ ev.avgTotal }}%</div>
        <div style="width:64px;flex-shrink:0;text-align:right;">
          <span v-if="i > 0" style="font-size:11px;font-weight:600;" :style="{ color: delta(ev, evol[i-1]) >= 0 ? 'var(--al-data-strong)' : 'var(--al-on-action-soft)' }">
            {{ delta(ev, evol[i-1]) >= 0 ? '▲ +' : '▼ ' }}{{ delta(ev, evol[i-1]) }}%
          </span>
        </div>
        <div style="font-size:11px;color:var(--al-ink-3);flex-shrink:0;">{{ ev.count }} resp.</div>
      </div>
    </div>

    <!-- Plan de acción -->
    <div v-if="planList.length" class="section-card">
      <div class="section-title">Plan de acción</div>
      <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:14px;">Puedes actualizar el estado de las acciones que te corresponden.</p>
      <div v-for="p in planList" :key="p.id" class="plan-item">
        <div style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;flex-shrink:0;">
          <span class="plan-status" :style="{ background: planSt(p).bg, color: planSt(p).color }">{{ planSt(p).label }}</span>
          <span v-if="planStates[p.id]?.saving" style="font-size:10px;color:var(--al-ink-3);">Guardando…</span>
          <span v-else-if="planStates[p.id]?.saved" style="font-size:10px;color:var(--al-data-strong);">Guardado</span>
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:500;line-height:1.4;">
            {{ p.iniciativa }}
            <span v-if="p.dimension" style="font-size:10px;color:var(--al-ink-3);margin-left:6px;">{{ p.dimension }}</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;align-items:center;">
            <span v-if="p.responsable" style="font-size:11px;color:var(--al-ink-2);">{{ p.responsable }}</span>
            <span v-if="p.fechaObjetivo" style="font-size:11px;color:var(--al-ink-3);">Fecha: {{ p.fechaObjetivo }}</span>
            <span v-if="p.ciclo" style="font-size:10px;color:var(--al-ink-3);">{{ p.ciclo }}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
            <button
              v-for="[k, v] in otherStates(p)"
              :key="k"
              :style="{ fontSize: '11px', padding: '3px 10px', borderRadius: '99px', border: `1.5px solid ${v.color}`, background: v.bg, color: v.color, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }"
              @click="changePlanStatus(p.id, k)"
            >{{ v.label }}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase.js';
import { useRadarChart } from '../composables/useRadarChart.js';
import { getLevel } from '../../assessment-config.js';
import LevelMeter from './ui/LevelMeter.vue';
import LevelChip from './ui/LevelChip.vue';

const props = defineProps({
  publicado: { type: Object, required: true },
  evolucion: { type: Array, default: () => [] },
  plans: { type: Array, default: () => [] },
});

const PLAN_STATE = {
  pendiente:  { label: 'Pendiente',  color: 'var(--al-on-action-soft)', bg: 'var(--al-action-soft)' },
  'en-curso': { label: 'En curso',   color: 'var(--al-ink)', bg: 'var(--al-track)' },
  completado: { label: 'Completado', color: 'var(--al-data-strong)', bg: 'var(--al-data-soft)' },
};

const planStates = reactive({});
const radarCanvasRef = ref(null);

// `publicado.level` es solo la etiqueta: el medidor y el chip se recalculan con getLevel.
const level = computed(() => getLevel(props.publicado.avgTotal ?? 0));
const participantes = computed(() => props.publicado.participantes ?? 0);
const dims = computed(() => props.publicado.dims ?? []);
const evol = computed(() => props.evolucion ?? []);
const planList = computed(() => (props.plans ?? []).filter((p) => p.iniciativa));
const publicadoStr = computed(() => {
  const at = props.publicado.publicadoAt;
  const d = at && at.toDate ? at.toDate() : at instanceof Date ? at : null;
  return d ? d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
});
const radarData = computed(() => props.publicado);

useRadarChart(radarCanvasRef, radarData);

function dimPct(key) {
  return (props.publicado.avgDims?.[key] ?? { pct: 0 }).pct;
}
function delta(ev, prev) {
  return ev.avgTotal - prev.avgTotal;
}
function planCurrentEstado(p) {
  return planStates[p.id]?.estado ?? p.estado ?? 'pendiente';
}
function planSt(p) {
  return PLAN_STATE[planCurrentEstado(p)] ?? PLAN_STATE.pendiente;
}
function otherStates(p) {
  return Object.entries(PLAN_STATE).filter(([k]) => k !== planCurrentEstado(p));
}

async function changePlanStatus(planId, newEstado) {
  planStates[planId] = { estado: newEstado, saving: true, saved: false };
  try {
    await updateDoc(doc(db, 'planes', planId), {
      estado: newEstado,
      updatedByTeam: true,
      updatedByTeamAt: serverTimestamp(),
    });
    planStates[planId] = { estado: newEstado, saving: false, saved: true };
    setTimeout(() => {
      if (planStates[planId]?.estado === newEstado) planStates[planId].saved = false;
    }, 2000);
  } catch {
    delete planStates[planId];
    alert('No se pudo guardar el cambio. Verifica tu conexión e inténtalo de nuevo.');
  }
}
</script>

<style>
.team-results .section-card { background: var(--al-card); border: 1.5px solid var(--al-line); border-radius: var(--al-radius-card); padding: 24px; margin-bottom: 20px; text-align: left; }
.team-results .section-title { font-family: var(--al-font-body); font-size: 15px; font-weight: 600; color: var(--al-ink); margin-bottom: 16px; }
.team-results .score-hero { display: flex; align-items: flex-start; gap: 24px; flex-wrap: wrap; }
.team-results .score-big { font-size: 52px; font-weight: 600; line-height: 1; }
.team-results .dim-row { margin-bottom: 12px; }
.team-results .dim-row-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.team-results .dim-label { font-size: 13px; font-weight: 500; }
.team-results .dim-pct { font-size: 13px; font-weight: 600; }
.team-results .dim-bar-wrap { height: 8px; background: var(--al-track); border-radius: 99px; overflow: hidden; }
.team-results .dim-bar { height: 100%; border-radius: 99px; transition: width 0.4s ease; }
.team-results .evol-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--al-track); flex-wrap: wrap; }
.team-results .evol-row:last-child { border-bottom: none; }
.team-results .plan-item { display: flex; align-items: flex-start; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--al-line); }
.team-results .plan-item:last-child { border-bottom: none; }
.team-results .plan-status { font-size: 11px; font-weight: 600; padding: 2px 10px; border-radius: 99px; white-space: nowrap; flex-shrink: 0; margin-top: 2px; }
</style>
