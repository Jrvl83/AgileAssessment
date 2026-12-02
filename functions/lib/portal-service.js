'use strict';
// I/O de "Publicar al equipo": mantiene la ficha pública portales/{token} de cada equipo.
// Solo la escriben Cloud Functions (Admin SDK).
const crypto = require('crypto');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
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

const plainGet = (q) => q.get();

async function loadCycles(db, ownerId, get = plainGet) {
  const snap = await get(db.collection('ciclos').where('ownerId', '==', ownerId));
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, nombre: x.nombre, activo: !!x.activo, creadoEn: toMillis(x.creadoEn) };
  });
}

async function loadResponses(db, teamId, get = plainGet) {
  const snap = await get(db.collection('respuestas').where('equipoId', '==', teamId));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// markMigrated=false solo lo usa migrateAll, que aplica la migración él mismo.
async function createFicha(db, team, { markMigrated = true } = {}) {
  const ref = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
  const data = {
    teamId: team.id,
    ownerId: team.ownerId,
    teamName: team.nombre,
    createdAt: FieldValue.serverTimestamp(),
  };
  if (markMigrated) data.migradoEn = FieldValue.serverTimestamp();
  await ref.set(data);
  return ref;
}

// Reconstruye la ficha dentro de una transacción: si la ficha ya no existe (p. ej. regenerada)
// no escribe nada. `mutate` permite cambiar publicaciones de forma atómica con la reconstrucción.
async function rebuildRef(db, ref, team, mutate) {
  await db.runTransaction(async (tx) => {
    const get = (q) => tx.get(q);
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const ficha = snap.data() || {};
    const ownerId = team.ownerId || ficha.ownerId;
    const [cycles, wsSnap, responses, plansSnap] = await Promise.all([
      loadCycles(db, ownerId, get),
      tx.get(db.collection('workspaces').doc(ownerId)),
      loadResponses(db, team.id, get),
      tx.get(db.collection('planes').where('equipoId', '==', team.id)),
    ]);
    const ws = wsSnap.exists ? wsSnap.data() : {};
    const base = { ...(ficha.publicaciones || {}) };
    const publicaciones = mutate ? mutate(base) : base;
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
    tx.set(ref, next); // sin merge: descarta campos heredados (p. ej. data)
  });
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
  const entry = { publicadoAt: Timestamp.now(), publicadoPor: uid };
  await rebuildRef(db, ref, team, (pubs) => ({ ...pubs, [cicloId]: entry }));
  return { participantes };
}

async function unpublish(db, { teamId, cicloId }) {
  const team = await loadTeam(db, teamId);
  const existing = await findFicha(db, teamId);
  if (!existing) return;
  await rebuildRef(db, existing.ref, team, (pubs) => {
    delete pubs[cicloId];
    return pubs;
  });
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
    // Solo se migra si no había ficha, o la ficha es legada (sin migradoEn ni publicaciones).
    const needsMigration = !prevData || (!prevData.migradoEn && !prevData.publicaciones);
    if (prevData && prevData.data !== undefined) out.limpiadas += 1;

    let ref;
    if (prev) {
      ref = prev.ref;
    } else {
      ref = await createFicha(db, team, { markMigrated: false });
      out.fichas += 1;
    }
    if (needsMigration) {
      const [cycles, responses] = await Promise.all([loadCycles(db, team.ownerId), loadResponses(db, team.id)]);
      const publicaciones = migrationPublicaciones(cycles, responses);
      const now = Timestamp.now();
      Object.keys(publicaciones).forEach((id) => {
        publicaciones[id] = { ...publicaciones[id], publicadoAt: now };
      });
      await ref.update({ publicaciones, migradoEn: FieldValue.serverTimestamp() });
      out.publicados += Object.keys(publicaciones).length;
    }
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
  _rebuildRef: rebuildRef, // solo para tests
};
