<template>
  <div class="shell">
    <div class="header">
      <div class="header-eyebrow" style="display:flex;align-items:center;gap:8px;">
        <span v-if="!branding.marca && !branding.logoUrl" v-html="logo" style="display:inline-flex;"></span>
        {{ branding.marca || `${BRAND_NAME} · Portal del equipo` }}
      </div>
      <h1>
        <template v-if="branding.logoUrl">
          <img :src="branding.logoUrl" :alt="branding.marca || ''" style="max-height:40px;max-width:180px;object-fit:contain;display:block;margin-bottom:4px;" />
        </template>
        <template v-if="status === 'loading'">Cargando…</template>
        <template v-else-if="status === 'error'">Portal no disponible</template>
        <template v-else>{{ portal?.teamName || 'Equipo' }}</template>
      </h1>
      <p v-if="status === 'ready'">Resultados y plan de acción del equipo</p>
    </div>

    <div v-if="status === 'loading'" class="loading-state">Cargando datos del equipo…</div>
    <div v-else-if="status === 'error'" class="error-state">{{ errorMsg }}</div>

    <template v-else>
      <!-- Score + Radar -->
      <div class="section-card">
        <div v-if="hasData" class="score-hero">
          <div style="flex:1;min-width:160px;">
            <div class="score-big al-num" style="color:var(--al-ink);font-family:var(--al-font-display);">{{ d.avgTotal }}%</div>
            <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <LevelMeter :step="level.step" size="md" /> <LevelChip :level="level" />
            </div>
            <div style="margin-top:10px;font-size:12px;color:var(--al-ink-3);">{{ d.count }} respuesta{{ d.count !== 1 ? 's' : '' }}</div>
            <div v-if="d.activeCycle" style="margin-top:4px;font-size:12px;color:var(--al-ink-3);">Ciclo activo: {{ d.activeCycle }}</div>
            <div v-if="d.level?.desc" style="margin-top:12px;font-size:13px;color:var(--al-ink-2);line-height:1.5;">{{ d.level.desc }}</div>
          </div>
          <div style="flex:0 0 auto;width:220px;">
            <canvas ref="radarCanvasRef" style="display:block;width:100%;max-height:220px;"></canvas>
          </div>
        </div>
        <div v-else style="text-align:center;padding:24px 0;">
          <div style="font-size:32px;margin-bottom:12px;">📊</div>
          <div style="font-size:14px;color:var(--al-ink-2);">No hay respuestas registradas todavía.<br />Completa el assessment para ver los resultados.</div>
          <div v-if="d.activeCycle" style="margin-top:12px;font-size:13px;font-weight:500;color:var(--al-ink);">Ciclo activo: {{ d.activeCycle }}</div>
        </div>
      </div>

      <!-- Dimensiones -->
      <div v-if="hasData && dims.length" class="section-card">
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

      <!-- Evolución -->
      <div v-if="evol.length >= 2" class="section-card">
        <div class="section-title">Evolución histórica</div>
        <div v-for="(ev, i) in evol" :key="ev.cycleName" class="evol-row">
          <div style="width:110px;font-size:13px;font-weight:500;flex-shrink:0;">{{ ev.cycleName }}</div>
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
      <div v-if="plans.length" class="section-card">
        <div class="section-title">Plan de acción</div>
        <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:14px;">Puedes actualizar el estado de las acciones que te corresponden.</p>
        <div v-for="p in plans" :key="p.id" class="plan-item">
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
    </template>

    <div class="footer" v-if="status !== 'loading'">
      <template v-if="updatedAtStr">Datos actualizados el {{ updatedAtStr }}<br /></template>
      Vista de solo lectura · {{ MADE_WITH }}
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase.js';
import { useRadarChart } from '../composables/useRadarChart.js';
import { applyAccent, BRAND_NAME, MADE_WITH, logoSvg } from '../../shared/brand.js';
import { getLevel } from '../../assessment-config.js';
import LevelMeter from './ui/LevelMeter.vue';
import LevelChip from './ui/LevelChip.vue';

const logo = logoSvg({ size: 22, themed: true });

const PLAN_STATE = {
  pendiente:  { label: 'Pendiente',  color: 'var(--al-on-action-soft)', bg: 'var(--al-action-soft)' },
  'en-curso': { label: 'En curso',   color: 'var(--al-ink)', bg: 'var(--al-track)' },
  completado: { label: 'Completado', color: 'var(--al-data-strong)', bg: 'var(--al-data-soft)' },
};

const status = ref('loading');
const errorMsg = ref('');
const portal = ref(null);
const planStates = reactive({});
const radarCanvasRef = ref(null);

const d = computed(() => portal.value?.data ?? {});
const hasData = computed(() => typeof d.value.avgTotal === 'number');
const dims = computed(() => d.value.dims ?? []);
const evol = computed(() => d.value.evolutionData ?? []);
const plans = computed(() => (d.value.plans ?? []).filter((p) => p.iniciativa));
const branding = computed(() => portal.value?.branding ?? {});
const updatedAtStr = computed(() => {
  const ts = portal.value?.updatedAt;
  return ts ? ts.toDate().toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : null;
});
// El nivel se recalcula: los portales guardados antes traen colores del sistema anterior.
const level = computed(() => getLevel(d.value.avgTotal ?? 0));
const radarData = computed(() => (hasData.value ? d.value : null));

useRadarChart(radarCanvasRef, radarData);

function dimPct(key) {
  return (d.value.avgDims?.[key] ?? { pct: 0 }).pct;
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

let offAccent = null;
watch(branding, (b) => {
  if (offAccent) offAccent();
  offAccent = applyAccent(b.colorAcento);
}, { immediate: true });

let unsubscribe = null;
onMounted(() => {
  const token = new URLSearchParams(window.location.search).get('t');
  if (!token) {
    status.value = 'error';
    errorMsg.value = 'Link inválido. Solicita el link al coach.';
    return;
  }
  unsubscribe = onSnapshot(
    doc(db, 'portales', token),
    (snap) => {
      if (!snap.exists()) {
        status.value = 'error';
        errorMsg.value = 'Este portal no existe o ha sido revocado.';
        return;
      }
      portal.value = snap.data();
      document.title = (portal.value.teamName || 'Equipo') + ' — Portal del Equipo';
      status.value = 'ready';
    },
    () => {
      status.value = 'error';
      errorMsg.value = 'Error al cargar el portal. Intenta nuevamente más tarde.';
    }
  );
});
onUnmounted(() => { unsubscribe?.(); offAccent?.(); });
</script>

<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: var(--al-font-body); background: var(--al-paper); color: var(--al-ink); min-height: 100vh; font-size: 16px; line-height: 1.6; }
.shell { max-width: 720px; margin: 0 auto; padding: 0 20px 80px; }
.header { padding: 48px 0 32px; border-bottom: 1px solid var(--al-line); margin-bottom: 32px; }
.header-eyebrow { font-size: 12px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--al-ink-2); margin-bottom: 12px; }
.header h1 { font-family: var(--al-font-display); font-size: clamp(22px, 4vw, 32px); line-height: 1.1; margin-bottom: 6px; }
.header p { font-size: 14px; color: var(--al-ink-2); }
.section-card { background: var(--al-card); border: 1.5px solid var(--al-line); border-radius: var(--al-radius-card); padding: 24px; margin-bottom: 20px; }
.section-title { font-size: 15px; font-weight: 600; color: var(--al-ink); margin-bottom: 16px; }
.score-hero { display: flex; align-items: flex-start; gap: 24px; flex-wrap: wrap; }
.score-big { font-size: 52px; font-weight: 600; line-height: 1; }
.level-badge { font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 99px; display: inline-block; }
.dim-row { margin-bottom: 12px; }
.dim-row-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.dim-label { font-size: 13px; font-weight: 500; }
.dim-pct { font-size: 13px; font-weight: 600; }
.dim-bar-wrap { height: 8px; background: var(--al-track); border-radius: 99px; overflow: hidden; }
.dim-bar { height: 100%; border-radius: 99px; transition: width 0.4s ease; }
.evol-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--al-track); flex-wrap: wrap; }
.evol-row:last-child { border-bottom: none; }
.plan-item { display: flex; align-items: flex-start; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--al-line); }
.plan-item:last-child { border-bottom: none; }
.plan-status { font-size: 11px; font-weight: 600; padding: 2px 10px; border-radius: 99px; white-space: nowrap; flex-shrink: 0; margin-top: 2px; }
.footer { text-align: center; font-size: 12px; color: var(--al-ink-3); padding: 24px 0; border-top: 1px solid var(--al-line); margin-top: 20px; line-height: 1.8; }
.error-state { text-align: center; padding: 80px 20px; font-size: 15px; color: var(--al-ink-2); }
.loading-state { text-align: center; padding: 60px 20px; color: var(--al-ink-3); font-size: 14px; }
</style>
