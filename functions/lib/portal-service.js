'use strict';
// I/O de "Publicar al equipo": mantiene la ficha pública portales/{token} de cada equipo.
// Solo la escriben Cloud Functions (Admin SDK).
const crypto = require('crypto');
const { FieldValue, FieldPath, Timestamp } = require('firebase-admin/firestore');
const {
  buildPublication,
  selectPortalPlans,
  buildEncuesta,
  migrationPublicaciones,
  responsesForCycle,
} = require('./publicacion');

const BATCH_LIMIT = 400;

function clean(obj) {
  const out = {};
  Object.keys(obj).forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

function toMillis(v) {
  if (v && typeof v.toMillis === 'function') return v.toMillis();
  return typeof v === 'number' ? v : null;
}

async function findFicha(db, teamId) {
  const snap = await db.collection('portales').where('teamId', '==', teamId).limit(1).get();
  return snap.empty ? null : snap.docs[0];
}

async function loadTeam(db, teamId) {
  const snap = await db.collection('equipos').doc(teamId).get();
  if (!snap.exists) throw Object.assign(new Error('Equipo no encontrado'), { code: 'equipo-no-existe' });
  return { id: snap.id, ...snap.data() };
}

async function loadCycles(db, ownerId) {
  const snap = await db.collection('ciclos').where('ownerId', '==', ownerId).get();
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, nombre: x.nombre, activo: !!x.activo, creadoEn: toMillis(x.creadoEn) };
  });
}

async function loadResponses(db, teamId) {
  const snap = await db.collection('respuestas').where('equipoId', '==', teamId).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function createFicha(db, team) {
  const ref = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
  await ref.set({
    teamId: team.id,
    ownerId: team.ownerId,
    teamName: team.nombre,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref;
}

async function rebuildRef(db, ref, team) {
  const ficha = (await ref.get()).data() || {};
  const ownerId = ficha.ownerId || team.ownerId;
  const [cycles, wsSnap, responses, plansSnap] = await Promise.all([
    loadCycles(db, ownerId),
    db.collection('workspaces').doc(ownerId).get(),
    loadResponses(db, team.id),
    db.collection('planes').where('equipoId', '==', team.id).get(),
  ]);
  const ws = wsSnap.exists ? wsSnap.data() : {};
  const publicaciones = ficha.publicaciones || {};
  const { publicado, evolucion } = buildPublication({ cycles, responses, publicaciones });
  const pubCycleNames = cycles.filter((c) => publicaciones[c.id]).map((c) => c.nombre);
  const plans = selectPortalPlans(
    plansSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    pubCycleNames
  ).map(clean);

  const next = {
    teamId: ficha.teamId || team.id,
    ownerId,
    teamName: team.nombre,
    branding: {
      marca: ws.marca || null,
      logoUrl: ws.logoUrl || null,
      colorAcento: ws.colorAcento || null,
    },
    encuesta: buildEncuesta({ cycles, workspace: ws, teamActive: team.activo }),
    publicado: publicado ? { ...publicado, publicadoAt: publicado.publicadoAt || null } : null,
    evolucion,
    publicaciones,
    plans,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (ficha.createdAt) next.createdAt = ficha.createdAt;
  if (ficha.migradoEn) next.migradoEn = ficha.migradoEn;
  await ref.set(next); // sin merge: descarta campos heredados (p. ej. data)
}

async function ensurePortal(db, teamId) {
  const team = await loadTeam(db, teamId);
  const existing = await findFicha(db, teamId);
  const ref = existing ? existing.ref : await createFicha(db, team);
  await rebuildRef(db, ref, team);
  return ref.id;
}

async function rebuildPortal(db, teamId) {
  const team = await loadTeam(db, teamId);
  const existing = await findFicha(db, teamId);
  if (!existing) throw Object.assign(new Error('Ficha no encontrada'), { code: 'ficha-no-existe' });
  await rebuildRef(db, existing.ref, team);
}

async function publish(db, { teamId, cicloId, uid }) {
  const team = await loadTeam(db, teamId);
  const cycles = await loadCycles(db, team.ownerId);
  const cycle = cycles.find((c) => c.id === cicloId);
  if (!cycle) throw Object.assign(new Error('Ciclo no encontrado'), { code: 'ciclo-no-existe' });
  const responses = await loadResponses(db, teamId);
  const participantes = responsesForCycle(responses, cycle).length;
  if (!participantes) {
    throw Object.assign(new Error('El equipo no tiene respuestas en este ciclo'), { code: 'sin-respuestas' });
  }
  const existing = await findFicha(db, teamId);
  const ref = existing ? existing.ref : await createFicha(db, team);
  await ref.set({ publicaciones: { [cicloId]: { publicadoAt: Timestamp.now(), publicadoPor: uid } } }, { merge: true });
  await rebuildRef(db, ref, team);
  return { participantes };
}

async function unpublish(db, { teamId, cicloId }) {
  const team = await loadTeam(db, teamId);
  const existing = await findFicha(db, teamId);
  if (!existing) return;
  await existing.ref.update(new FieldPath('publicaciones', cicloId), FieldValue.delete());
  await rebuildRef(db, existing.ref, team);
}

async function regenerate(db, teamId) {
  const team = await loadTeam(db, teamId);
  const old = await findFicha(db, teamId);
  const oldData = old ? old.data() : {};
  const newRef = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
  const seed = clean({
    teamId,
    ownerId: oldData.ownerId || team.ownerId,
    teamName: team.nombre,
    createdAt: oldData.createdAt || FieldValue.serverTimestamp(),
    publicaciones: oldData.publicaciones || {},
    migradoEn: oldData.migradoEn,
  });
  const batch = db.batch();
  batch.set(newRef, seed);
  if (old) batch.delete(old.ref);
  await batch.commit();

  const plans = await db.collection('planes').where('equipoId', '==', teamId).get();
  for (let i = 0; i < plans.docs.length; i += BATCH_LIMIT) {
    const b = db.batch();
    plans.docs.slice(i, i + BATCH_LIMIT).forEach((d) => b.update(d.ref, { portalToken: newRef.id }));
    await b.commit();
  }
  await rebuildRef(db, newRef, team);
  return newRef.id;
}

async function syncPlanToken(db, planId, plan) {
  const ficha = plan && plan.equipoId ? await findFicha(db, plan.equipoId) : null;
  if (!ficha) return;
  if (plan.portalToken === ficha.id) return;
  await db.collection('planes').doc(planId).update({ portalToken: ficha.id });
}

async function migrateAll(db) {
  const teams = await db.collection('equipos').get();
  const out = { fichas: 0, publicados: 0, limpiadas: 0 };
  for (const t of teams.docs) {
    const team = { id: t.id, ...t.data() };
    if (!team.ownerId) continue;
    const prev = await findFicha(db, team.id);
    const prevData = prev ? prev.data() : null;
    const needsMigration = !prevData || !prevData.migradoEn;
    if (!prev) out.fichas += 1;
    if (prevData && prevData.data !== undefined) out.limpiadas += 1;

    const token = await ensurePortal(db, team.id);
    if (!needsMigration) continue;

    const ref = db.collection('portales').doc(token);
    const [cycles, responses] = await Promise.all([loadCycles(db, team.ownerId), loadResponses(db, team.id)]);
    const publicaciones = migrationPublicaciones(cycles, responses);
    const now = Timestamp.now();
    Object.keys(publicaciones).forEach((id) => {
      publicaciones[id] = { ...publicaciones[id], publicadoAt: now };
    });
    await ref.update({ publicaciones, migradoEn: FieldValue.serverTimestamp() });
    out.publicados += Object.keys(publicaciones).length;
    await rebuildRef(db, ref, team);
  }
  return out;
}

module.exports = {
  ensurePortal,
  rebuildPortal,
  publish,
  unpublish,
  regenerate,
  syncPlanToken,
  migrateAll,
};
