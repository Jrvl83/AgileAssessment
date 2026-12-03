'use strict';
// Lógica pura (sin I/O) de "Publicar al equipo".
const { estadoEfectivo, esEscribible } = require('./suscripcion');

function getLevel(pct) {
  if (pct <= 40) return 'Inicial';
  if (pct <= 65) return 'En desarrollo';
  if (pct <= 82) return 'Maduro';
  return 'Avanzado';
}

function orderCycles(cycles) {
  const sinFecha = cycles
    .filter((c) => c.creadoEn == null)
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  const conFecha = cycles.filter((c) => c.creadoEn != null).sort((a, b) => a.creadoEn - b.creadoEn);
  return [...sinFecha, ...conFecha];
}

function responsesForCycle(responses, cycle) {
  return responses.filter(
    (r) => r.cicloId === cycle.id || (!r.cicloId && !!r.ciclo && r.ciclo === cycle.nombre)
  );
}

function aggregateResponses(responses, dims) {
  if (!responses.length) return null;
  const n = responses.length;
  const sums = {};
  dims.forEach((d) => {
    sums[d.key] = 0;
  });
  let total = 0;
  responses.forEach((r) => {
    dims.forEach((d) => {
      sums[d.key] += r[d.storeKey] || 0;
    });
    total += r.scoreTotalPct || 0;
  });
  const avgTotal = Math.round(total / n);
  const avgDims = {};
  dims.forEach((d) => {
    const avg = sums[d.key] / n;
    avgDims[d.key] = { score: +avg.toFixed(1), pct: Math.round((avg / d.max) * 100) };
  });
  return {
    participantes: n,
    avgTotal,
    level: getLevel(avgTotal),
    avgDims,
    dims: dims.map((d) => ({ key: d.key, label: d.label, max: d.max })),
    radarValues: dims.map((d) => avgDims[d.key].pct),
    radarLabels: dims.map((d) => d.label),
  };
}

// El resultado publicado se congela al publicar: cada entrada de `publicaciones` guarda su
// `snapshot` (el agregado de aggregateResponses). Solo las entradas sin snapshot se calculan
// con las respuestas actuales.
function buildPublication({ cycles, responses, publicaciones, dims }) {
  const useDims = dims || require('../assessment-config').DIMS;
  const pubs = publicaciones || {};
  const rows = [];
  orderCycles(cycles).forEach((c) => {
    const entry = pubs[c.id];
    if (!entry) return;
    const agg = entry.snapshot || aggregateResponses(responsesForCycle(responses, c), useDims);
    if (!agg) return;
    rows.push({ cycle: c, agg });
  });
  const evolucion = rows.map(({ cycle, agg }) => ({
    cicloId: cycle.id,
    cicloNombre: cycle.nombre,
    avgTotal: agg.avgTotal,
    count: agg.participantes,
  }));
  const last = rows[rows.length - 1];
  const publicado = last
    ? {
        ...last.agg,
        cicloId: last.cycle.id,
        cicloNombre: last.cycle.nombre,
        publicadoAt: pubs[last.cycle.id].publicadoAt,
      }
    : null;
  return { publicado, evolucion };
}

// Agregado de un ciclo para congelarlo en publicaciones[cicloId].snapshot (null si no hay respuestas).
function snapshotForCycle(cycles, responses, cicloId, dims) {
  const useDims = dims || require('../assessment-config').DIMS;
  const cycle = cycles.find((c) => c.id === cicloId);
  if (!cycle) return null;
  return aggregateResponses(responsesForCycle(responses, cycle), useDims);
}

// Congela las entradas publicadas que aún no tienen snapshot (publicadas antes de existir el campo).
function withSnapshots(publicaciones, cycles, responses, dims) {
  const out = { ...(publicaciones || {}) };
  Object.keys(out).forEach((id) => {
    if (!out[id] || out[id].snapshot) return;
    const snap = snapshotForCycle(cycles, responses, id, dims);
    if (snap) out[id] = { ...out[id], snapshot: snap };
  });
  return out;
}

function selectPortalPlans(plans, publishedCycleNames) {
  const names = new Set(publishedCycleNames || []);
  return plans
    .filter((p) => !p.ciclo || names.has(p.ciclo))
    .map((p) => ({
      id: p.id,
      iniciativa: p.iniciativa,
      responsable: p.responsable,
      fechaObjetivo: p.fechaObjetivo,
      estado: p.estado || 'pendiente',
      ciclo: p.ciclo,
      dimension: p.dimension,
    }));
}

function venceEnMs(org) {
  const v = org && org.suscripcion && org.suscripcion.venceEn;
  if (v == null) return null;
  if (typeof v === 'number') return v;
  return typeof v.toMillis === 'function' ? v.toMillis() : null;
}

// Solo copia campos de la lista cerrada (nunca webhookUrl ni datos privados).
// Prioridad de motivo: org-no-activa > equipo-inactivo > sin-ciclo.
function buildEncuesta({ cycles, workspace, config, teamActive, org, nowMs }) {
  const ws = workspace || {};
  const cfg = config || {};
  const open = cycles.find((c) => c.activo);
  const estado = estadoEfectivo(org, nowMs == null ? Date.now() : nowMs);
  let motivo = null;
  if (!esEscribible(estado)) motivo = 'org-no-activa';
  else if (!teamActive) motivo = 'equipo-inactivo';
  else if (!open) motivo = 'sin-ciclo';
  return {
    cicloAbierto: open ? { id: open.id, nombre: open.nombre } : null,
    anonymityMode: ws.anonymityMode || 'nominal',
    equipoActivo: !!teamActive,
    briefingTexto: ws.briefingTexto || null,
    aiEnabled: !!ws.aiEnabled,
    teamHealthEnabled: !!ws.teamHealthEnabled,
    guidanceText: ws.guidanceText || null,
    questionOverrides: cfg.questionOverrides || {},
    customQuestions: cfg.customQuestions || {},
    disponible: motivo === null,
    motivo,
    venceEn: venceEnMs(org),
  };
}

// Ciclos cerrados con respuestas que la migración marca como publicados. `exclude` deja fuera
// ciclos que no deben auto-publicarse (p. ej. el que se acaba de cerrar).
function migrationPublicaciones(cycles, responses, { dims, exclude = [] } = {}) {
  const useDims = dims || require('../assessment-config').DIMS;
  const skip = new Set(exclude);
  const out = {};
  cycles.forEach((c) => {
    if (c.activo || skip.has(c.id)) return;
    const snapshot = aggregateResponses(responsesForCycle(responses, c), useDims);
    if (snapshot) out[c.id] = { publicadoPor: 'migracion', snapshot };
  });
  return out;
}

// Ciclo que una escritura en ciclos/{id} acaba de cerrar (activo true → false): la migración
// perezosa disparada por ese cierre no debe publicarlo.
function closedCycleExclusions(cicloId, before, after) {
  return before && before.activo === true && after && after.activo === false ? [cicloId] : [];
}

function sameValue(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a.isEqual === 'function') {
    try {
      return a.isEqual(b);
    } catch {
      return false;
    }
  }
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]));
}

// Claves cuyo valor cambió entre dos versiones de un documento (compara por valor).
function changedKeys(before, after) {
  const b = before || {};
  const a = after || {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  return [...keys].filter((k) => !sameValue(b[k], a[k]));
}

// portalToken y updatedAt no forman parte de ficha.plans: cambiarlos no exige reconstruir la ficha.
const PLAN_KEYS_SIN_FICHA = ['portalToken', 'updatedAt'];
function planChangeAffectsFicha(before, after) {
  if (!before || !after) return true;
  return changedKeys(before, after).some((k) => !PLAN_KEYS_SIN_FICHA.includes(k));
}

module.exports = {
  getLevel,
  orderCycles,
  responsesForCycle,
  aggregateResponses,
  buildPublication,
  snapshotForCycle,
  withSnapshots,
  selectPortalPlans,
  buildEncuesta,
  migrationPublicaciones,
  closedCycleExclusions,
  changedKeys,
  planChangeAffectsFicha,
};
