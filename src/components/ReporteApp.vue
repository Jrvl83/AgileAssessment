<template>
  <div class="shell">
    <div class="header">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
        <div>
          <div class="header-eyebrow" style="display:flex;align-items:center;gap:8px;">
            <span v-if="!branding.marca && !branding.logoUrl" v-html="logo" style="display:inline-flex;"></span>
            {{ branding.marca || `${BRAND_NAME} · Reporte de madurez` }}
          </div>
          <h1>
            <template v-if="branding.logoUrl">
              <img :src="branding.logoUrl" :alt="branding.marca || ''" style="max-height:40px;max-width:180px;object-fit:contain;display:block;margin-bottom:4px;" />
            </template>
            <template v-if="status === 'loading'">Cargando…</template>
            <template v-else-if="status === 'error'">Reporte no disponible</template>
            <template v-else>{{ report?.equipoNombre }}</template>
          </h1>
          <p v-if="status === 'ready'">Ciclo: {{ cicloLabel }}</p>
        </div>
        <button
          v-if="status === 'ready'"
          class="al-btn al-btn--secondary no-print"
          style="flex-shrink:0;margin-top:48px;"
          @click="printPage()"
        >↓ Descargar PDF</button>
      </div>
    </div>

    <div v-if="status === 'loading'" class="loading-state">Cargando reporte…</div>
    <div v-else-if="status === 'error'" class="error-state">{{ errorMsg }}</div>

    <template v-else>
      <!-- Score + Radar -->
      <div class="section-card">
        <div class="score-hero">
          <div style="flex:1;min-width:160px;">
            <div class="score-big al-num" style="color:var(--al-ink);font-family:var(--al-font-display);">{{ d.avgTotal }}%</div>
            <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <LevelMeter :step="level.step" size="md" /> <LevelChip :level="level" />
              <span v-if="alignBadge" class="al-chip">Alineación {{ alignBadge.label }}</span>
            </div>
            <div style="margin-top:10px;font-size:12px;color:var(--al-ink-3);">{{ d.count }} respuesta{{ d.count !== 1 ? 's' : '' }}</div>
            <div v-if="d.level?.desc" style="margin-top:12px;font-size:13px;color:var(--al-ink-2);line-height:1.5;">{{ d.level.desc }}</div>
          </div>
          <div style="flex:0 0 auto;width:220px;">
            <canvas ref="radarCanvasRef" style="display:block;width:100%;max-height:220px;"></canvas>
          </div>
        </div>
      </div>

      <!-- Dimensiones -->
      <div class="section-card">
        <div class="section-title">Resultados por dimensión</div>
        <div v-for="dim in d.dims" :key="dim.key" class="dim-row">
          <div class="dim-row-header">
            <span class="dim-label">{{ dim.label }}</span>
            <span class="dim-pct">{{ dimPct(dim.key) }}%</span>
          </div>
          <div class="dim-bar-wrap">
            <div class="dim-bar" :style="{ width: dimPct(dim.key) + '%', background: 'var(--al-data-line)' }"></div>
          </div>
          <div v-if="dispersion(dim.key)" style="font-size:10px;color:var(--al-ink-3);margin-top:2px;">
            Rango: {{ dispersion(dim.key).min }}%–{{ dispersion(dim.key).max }}% · dispersión ±{{ dispersion(dim.key).sd }}%
          </div>
        </div>
      </div>

      <!-- Madurez por rol -->
      <div v-if="d.roleStats?.length > 1" class="section-card">
        <div class="section-title">Madurez por rol</div>
        <div v-for="rs in d.roleStats" :key="rs.role" class="role-row">
          <div style="width:140px;font-size:13px;font-weight:500;flex-shrink:0;">{{ rs.role }}</div>
          <div class="org-bar-wrap">
            <div class="org-bar" :style="{ width: rs.avg + '%', background: 'var(--al-data-line)' }"></div>
          </div>
          <div style="font-size:13px;font-weight:600;width:42px;text-align:right;flex-shrink:0;">{{ rs.avg }}%</div>
          <LevelChip :level="getLevel(rs.avg)" style="flex-shrink:0;" />
          <span style="font-size:11px;color:var(--al-ink-3);flex-shrink:0;">{{ rs.count }} resp.</span>
        </div>
      </div>

      <!-- Recomendaciones -->
      <div v-if="d.recommendations?.length" class="section-card">
        <div class="section-title">Recomendaciones prioritarias</div>
        <div v-for="rec in d.recommendations" :key="rec.dimLabel" class="rec-item">
          <div class="rec-dot" style="background:var(--al-data-line);margin-top:5px;"></div>
          <div>
            <div style="font-size:13px;font-weight:600;margin-bottom:4px;color:var(--al-ink);">{{ rec.dimLabel }} · {{ rec.pct }}%</div>
            <div style="font-size:13px;color:var(--al-ink-2);line-height:1.5;">{{ rec.text }}</div>
          </div>
        </div>
      </div>
    </template>

    <div class="footer" v-if="status !== 'loading'">
      <template v-if="genDate">Generado el {{ genDate }} · Válido hasta el {{ expDate }}<br /></template>
      Este reporte es de solo lectura · {{ MADE_WITH }}
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { applyAccent, BRAND_NAME, MADE_WITH, logoSvg } from '../../shared/brand.js';
import { getLevel } from '../../assessment-config.js';
import LevelMeter from './ui/LevelMeter.vue';
import LevelChip from './ui/LevelChip.vue';

const logo = logoSvg({ size: 22, themed: true });
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase.js';
import { useRadarChart } from '../composables/useRadarChart.js';

const status = ref('loading');
const errorMsg = ref('');
const report = ref(null);
const radarCanvasRef = ref(null);

const d = computed(() => report.value?.data ?? {});
const branding = computed(() => report.value?.branding ?? {});
const cicloLabel = computed(() => {
  const c = report.value?.ciclo;
  return c && c !== 'Todos' ? c : 'Todos los ciclos';
});
const alignBadge = computed(() => d.value.dispersion?.overall?.align ?? null);
const genDate = computed(() => {
  const ts = report.value?.generatedAt;
  return ts ? ts.toDate().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
});
const expDate = computed(() => {
  const ts = report.value?.expiresAt;
  return ts ? ts.toDate().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
});
// Se recalcula: los reportes guardados antes traen colores del sistema anterior.
const level = computed(() => getLevel(d.value.avgTotal ?? 0));
const radarData = computed(() => (status.value === 'ready' ? d.value : null));

useRadarChart(radarCanvasRef, radarData);

function printPage() { window.print(); }

function dimPct(key) {
  return (d.value.avgDims?.[key] ?? { pct: 0 }).pct;
}
function dispersion(key) {
  return d.value.dispersion?.[key] ?? null;
}

let offAccent = null;
watch(branding, (b) => {
  if (offAccent) offAccent();
  offAccent = applyAccent(b.colorAcento);
}, { immediate: true });
onUnmounted(() => offAccent?.());

onMounted(async () => {
  const token = new URLSearchParams(window.location.search).get('t');
  if (!token) {
    status.value = 'error';
    errorMsg.value = 'Link inválido. Solicita un nuevo link al coach.';
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'reportes', token));
    if (!snap.exists()) {
      status.value = 'error';
      errorMsg.value = 'Este reporte no existe o ha sido revocado.';
      return;
    }
    const r = snap.data();
    if (r.expiresAt && r.expiresAt.toDate() < new Date()) {
      status.value = 'error';
      errorMsg.value = 'Este reporte ha expirado. Solicita un nuevo link al coach.';
      return;
    }
    report.value = r;
    document.title = r.equipoNombre + ' — Reporte de Madurez';
    status.value = 'ready';
  } catch (e) {
    status.value = 'error';
    errorMsg.value = e?.code === 'permission-denied'
      ? 'Este link ya no es válido. Pide el link actualizado a tu coach.'
      : 'Error al cargar el reporte. Intenta nuevamente más tarde.';
  }
});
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
.dim-pct { font-size: 13px; font-weight: 600; color: var(--al-ink); }
.dim-bar-wrap { height: 8px; background: var(--al-track); border-radius: 99px; overflow: hidden; }
.dim-bar { height: 100%; border-radius: 99px; }
.role-row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--al-line); }
.role-row:last-child { border-bottom: none; }
.org-bar-wrap { flex: 1; height: 8px; background: var(--al-track); border-radius: 99px; overflow: hidden; }
.org-bar { height: 100%; border-radius: 99px; }
.rec-item { display: flex; align-items: flex-start; gap: 10px; padding: 12px 0; border-bottom: 1px solid var(--al-track); }
.rec-item:last-child { border-bottom: none; }
.rec-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.footer { text-align: center; font-size: 12px; color: var(--al-ink-3); padding: 24px 0; border-top: 1px solid var(--al-line); margin-top: 20px; line-height: 1.8; }
.error-state { text-align: center; padding: 80px 20px; font-size: 15px; color: var(--al-ink-2); }
.loading-state { text-align: center; padding: 60px 20px; color: var(--al-ink-3); font-size: 14px; }
.no-print {}
@media print {
  .no-print { display: none !important; }
  body { background: var(--al-card); }
  .shell { padding: 0 16px 32px; }
  .header { padding: 24px 0 20px; }
  .section-card { break-inside: avoid; border: 1px solid #ddd; }
}
</style>
