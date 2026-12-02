'use strict';
// Lógica pura (sin I/O) de "Publicar al equipo".

function getLevel(pct) {
  if (pct <= 40) return 'Inicial';
  if (pct <= 65) return 'En desarrollo';
  if (pct <= 82) return 'Maduro';
  return 'Avanzado';
}

function orderCycles(cycles) {
  const sinFecha = cycles
    .filter((c) => c.creadoEn == null)
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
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

function buildPublication({ cycles, responses, publicaciones, dims }) {
  const useDims = dims || require('../assessment-config').DIMS;
  const pubs = publicaciones || {};
  const rows = [];
  orderCycles(cycles).forEach((c) => {
    if (!pubs[c.id]) return;
    const agg = aggregateResponses(responsesForCycle(responses, c), useDims);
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

function buildEncuesta({ cycles, workspace, teamActive }) {
  const open = cycles.find((c) => c.activo);
  return {
    cicloAbierto: open ? { id: open.id, nombre: open.nombre } : null,
    anonymityMode: (workspace && workspace.anonymityMode) || 'nominal',
    equipoActivo: !!teamActive,
  };
}

function migrationPublicaciones(cycles, responses) {
  const out = {};
  cycles.forEach((c) => {
    if (!c.activo && responsesForCycle(responses, c).length > 0) {
      out[c.id] = { publicadoPor: 'migracion' };
    }
  });
  return out;
}

module.exports = {
  getLevel,
  orderCycles,
  responsesForCycle,
  aggregateResponses,
  buildPublication,
  selectPortalPlans,
  buildEncuesta,
  migrationPublicaciones,
};
