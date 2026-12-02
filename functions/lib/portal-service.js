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

// Lectura sin transacción: primero el índice determinista, si no la consulta (fichas legadas).
async function findFicha(db, teamId) {
  const idx = await db.collection('portalIndex').doc(teamId).get();
  if (idx.exists && idx.data().token) {
    const f = await db.collection('portales').doc(idx.data().token).get();
    if (f.exists) return f;
  }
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

// Elige entre fichas duplicadas: prefiere la ya migrada, luego el id menor.
function pickFicha(docs) {
  const score = (d) => (d.data().migradoEn || d.data().publicaciones ? 0 : 1);
  return [...docs].sort((a, b) => score(a) - score(b) || (a.id < b.id ? -1 : 1))[0];
}

// Resuelve (y si hace falta crea) la única ficha del equipo en UNA transacción, apoyada en
// portalIndex/{teamId}. La ficha nace sin migradoEn/publicaciones: rebuildRef aplica la
// migración perezosa dentro de su propia transacción. Devuelve { ref, created, data }.
async function resolveFicha(db, team, { create = true } = {}) {
  const idxRef = db.collection('portalIndex').doc(team.id);
  return db.runTransaction(async (tx) => {
    const idxSnap = await tx.get(idxRef);
    if (idxSnap.exists && idxSnap.data().token) {
      const fRef = db.collection('portales').doc(idxSnap.data().token);
      const f = await tx.get(fRef);
      if (f.exists) return { ref: fRef, created: false, data: f.data() };
    }
    const q = await tx.get(db.collection('portales').where('teamId', '==', team.id));
    if (!q.empty) {
      const keep = pickFicha(q.docs);
      q.docs.forEach((d) => {
        if (d.id !== keep.id) tx.delete(d.ref);
      });
      tx.set(idxRef, { token: keep.id });
      return { ref: keep.ref, created: false, data: keep.data() };
    }
    if (!create) return null;
    const ref = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
    tx.set(ref, {
      teamId: team.id,
      ownerId: team.ownerId,
      teamName: team.nombre,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.set(idxRef, { token: ref.id });
    return { ref, created: true, data: null };
  });
}

// Reconstruye la ficha dentro de una transacción: si la ficha ya no existe (p. ej. regenerada)
// no escribe nada. `mutate` permite cambiar publicaciones de forma atómica con la reconstrucción.
// Devuelve cuántos ciclos marcó la migración perezosa en esta llamada.
async function rebuildRef(db, ref, team, mutate) {
  // Reconstrucciones concurrentes de la misma ficha pueden abortarse entre sí; se reintenta.
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await rebuildRefOnce(db, ref, team, mutate);
    } catch (e) {
      const retryable = e && (e.code === 10 || e.code === 3 || /Transaction is invalid|ABORTED/.test(e.message || ''));
      if (!retryable || attempt >= 8) throw e;
      // espera con jitter para que los competidores dejen de chocar
      await new Promise((r) => setTimeout(r, Math.random() * 300 * attempt));
    }
  }
}

async function rebuildRefOnce(db, ref, team, mutate) {
  const migrated = await db.runTransaction(async (tx) => {
    const get = (q) => tx.get(q);
    const snap = await tx.get(ref);
    if (!snap.exists) return 0;
    const ficha = snap.data() || {};
    const ownerId = team.ownerId || ficha.ownerId;
    // Lecturas en serie: con transacciones concurrentes, un abort a mitad de un Promise.all
    // dejaba lecturas huérfanas sobre una transacción ya cerrada.
    const cycles = await loadCycles(db, ownerId, get);
    const wsSnap = await tx.get(db.collection('workspaces').doc(ownerId));
    const responses = await loadResponses(db, team.id, get);
    const plansSnap = await tx.get(db.collection('planes').where('equipoId', '==', team.id));
    const ws = wsSnap.exists ? wsSnap.data() : {};
    const base = { ...(ficha.publicaciones || {}) };
    // Ficha legada o recién creada: migración perezosa, una sola vez (marca migradoEn).
    const needsMigration = !ficha.migradoEn && !ficha.publicaciones;
    let migrated = 0;
    if (needsMigration) {
      const now = Timestamp.now();
      const mig = migrationPublicaciones(cycles, responses);
      Object.keys(mig).forEach((id) => {
        base[id] = { ...mig[id], publicadoAt: now };
        migrated += 1;
      });
    }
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
    if (needsMigration) next.migradoEn = FieldValue.serverTimestamp();
    else if (ficha.migradoEn) next.migradoEn = ficha.migradoEn;
    tx.set(ref, next); // sin merge: descarta campos heredados (p. ej. data)
    return migrated;
  });
  return migrated || 0;
}

async function ensurePortal(db, teamId) {
  const team = await loadTeam(db, teamId);
  const { ref } = await resolveFicha(db, team);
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
  const { ref } = await resolveFicha(db, team);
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
  const idxRef = db.collection('portalIndex').doc(teamId);
  const newRef = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
  await db.runTransaction(async (tx) => {
    const q = await tx.get(db.collection('portales').where('teamId', '==', teamId));
    const old = q.empty ? null : pickFicha(q.docs);
    const oldData = old ? old.data() : {};
    tx.set(
      newRef,
      clean({
        teamId,
        ownerId: oldData.ownerId || team.ownerId,
        teamName: team.nombre,
        createdAt: oldData.createdAt || FieldValue.serverTimestamp(),
        // sin publicaciones/migradoEn la ficha sigue sin migrar y rebuildRef la migrará
        publicaciones: oldData.publicaciones,
        migradoEn: oldData.migradoEn,
      })
    );
    q.docs.forEach((d) => tx.delete(d.ref));
    tx.set(idxRef, { token: newRef.id });
  });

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
    const { ref, created, data: prevData } = await resolveFicha(db, team);
    if (prevData && prevData.data !== undefined) out.limpiadas += 1;
    if (created) out.fichas += 1;
    out.publicados += await rebuildRef(db, ref, team);
  }
  return out;
}

module.exports = {
  ensurePortal,
  findFicha,
  rebuildPortal,
  publish,
  unpublish,
  regenerate,
  syncPlanToken,
  migrateAll,
  _rebuildRef: rebuildRef, // solo para tests
};
