'use strict';
// I/O de "Publicar al equipo": mantiene la ficha pública portales/{token} de cada equipo.
// Solo la escriben Cloud Functions (Admin SDK).
const crypto = require('crypto');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');
const {
  buildPublication,
  snapshotForCycle,
  withSnapshots,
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

// Transacciones concurrentes sobre la misma ficha pueden abortarse entre sí. Solo se reintenta
// ABORTED (10) y el INVALID_ARGUMENT (3) de una transacción cerrada o expirada; el resto se propaga.
const TX_MAX_ATTEMPTS = 8;
function isRetryableTxError(e) {
  if (!e) return false;
  if (e.code === 10) return true;
  return e.code === 3 && /invalid or closed|has expired/i.test(e.message || '');
}

async function withTxRetry(fn) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (e) {
      if (!isRetryableTxError(e) || attempt >= TX_MAX_ATTEMPTS) throw e;
      // espera con jitter para que los competidores dejen de chocar
      await new Promise((r) => setTimeout(r, Math.random() * 300 * attempt));
    }
  }
}

// La org de un equipo es solo team.orgId; sin ella no se construye ficha (la migración la rellena).
const hasOrg = (team) => typeof team.orgId === 'string' && team.orgId.length > 0;
function skipSinOrg(team) {
  logger.warn('portal.equipoSinOrgId', { teamId: team.id });
  return 0;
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

async function loadCycles(db, orgId, get = plainGet) {
  const snap = await get(db.collection('ciclos').where('orgId', '==', orgId));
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
// migración perezosa dentro de su propia transacción. Devuelve { ref, created, indexed, data };
// `indexed` indica que en esta llamada se escribió portalIndex (ficha nueva o legada recién indexada).
async function resolveFicha(db, team, { create = true } = {}) {
  const idxRef = db.collection('portalIndex').doc(team.id);
  return withTxRetry(() =>
    db.runTransaction(async (tx) => {
      const idxSnap = await tx.get(idxRef);
      if (idxSnap.exists && idxSnap.data().token) {
        const fRef = db.collection('portales').doc(idxSnap.data().token);
        const f = await tx.get(fRef);
        if (f.exists) return { ref: fRef, created: false, indexed: false, data: f.data() };
      }
      const q = await tx.get(db.collection('portales').where('teamId', '==', team.id));
      if (!q.empty) {
        const keep = pickFicha(q.docs);
        q.docs.forEach((d) => {
          if (d.id !== keep.id) tx.delete(d.ref);
        });
        tx.set(idxRef, { token: keep.id });
        return { ref: keep.ref, created: false, indexed: true, data: keep.data() };
      }
      if (!create) return null;
      const ref = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
      tx.set(ref, {
        teamId: team.id,
        ownerId: team.ownerId,
        orgId: team.orgId,
        teamName: team.nombre,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.set(idxRef, { token: ref.id });
      return { ref, created: true, indexed: true, data: null };
    })
  );
}

// Pone portalToken = token a los planes del equipo que no lo tienen (las reglas lo exigen para
// que el equipo cambie el estado). Devuelve cuántos planes actualizó.
async function syncTeamPlanTokens(db, teamId, token) {
  const snap = await db.collection('planes').where('equipoId', '==', teamId).get();
  const stale = snap.docs.filter((d) => d.data().portalToken !== token);
  for (let i = 0; i < stale.length; i += BATCH_LIMIT) {
    const b = db.batch();
    stale.slice(i, i + BATCH_LIMIT).forEach((d) => b.update(d.ref, { portalToken: token }));
    await b.commit();
  }
  return stale.length;
}

// resolveFicha + portalToken en los planes cuando la ficha se acaba de crear o indexar.
async function resolveAndSync(db, team) {
  const res = await resolveFicha(db, team);
  if (res.indexed) await syncTeamPlanTokens(db, team.id, res.ref.id);
  return res;
}

// Reconstruye la ficha dentro de una transacción: si la ficha ya no existe (p. ej. regenerada)
// no escribe nada. `mutate` permite cambiar publicaciones de forma atómica con la reconstrucción.
// Devuelve cuántos ciclos marcó la migración perezosa en esta llamada.
// Opciones: `mutate(publicaciones, { snapshotFor })` cambia publicaciones dentro de la transacción;
// `excludeFromMigration` lista ciclos que la migración perezosa no debe publicar.
async function rebuildRef(db, ref, team, opts = {}) {
  return withTxRetry(() => rebuildRefOnce(db, ref, team, opts));
}

async function rebuildRefOnce(db, ref, team, { mutate, excludeFromMigration = [] } = {}) {
  if (!hasOrg(team)) return skipSinOrg(team);
  const migrated = await db.runTransaction(async (tx) => {
    const get = (q) => tx.get(q);
    const snap = await tx.get(ref);
    if (!snap.exists) return 0;
    const ficha = snap.data() || {};
    const ownerId = team.ownerId || ficha.ownerId;
    const orgId = team.orgId;
    // Lecturas en serie: con transacciones concurrentes, un abort a mitad de un Promise.all
    // dejaba lecturas huérfanas sobre una transacción ya cerrada.
    const cycles = await loadCycles(db, orgId, get);
    const wsSnap = await tx.get(db.collection('workspaces').doc(orgId));
    const cfgSnap = await tx.get(db.collection('configuraciones').doc(orgId));
    const orgSnap = await tx.get(db.collection('organizaciones').doc(orgId));
    const responses = await loadResponses(db, team.id, get);
    const plansSnap = await tx.get(db.collection('planes').where('equipoId', '==', team.id));
    const ws = wsSnap.exists ? wsSnap.data() : {};
    const cfg = cfgSnap.exists ? cfgSnap.data() : {};
    const org = orgSnap.exists ? orgSnap.data() : null;
    const base = { ...(ficha.publicaciones || {}) };
    // Ficha legada o recién creada: migración perezosa, una sola vez (marca migradoEn).
    const needsMigration = !ficha.migradoEn && !ficha.publicaciones;
    let migrated = 0;
    if (needsMigration) {
      const now = Timestamp.now();
      const mig = migrationPublicaciones(cycles, responses, { exclude: excludeFromMigration });
      Object.keys(mig).forEach((id) => {
        base[id] = { ...mig[id], publicadoAt: now };
        migrated += 1;
      });
    }
    const snapshotFor = (cicloId) => snapshotForCycle(cycles, responses, cicloId);
    // Lo publicado se congela: las entradas sin snapshot (anteriores a este campo) se congelan ahora.
    const publicaciones = withSnapshots(mutate ? mutate(base, { snapshotFor }) : base, cycles, responses);
    const { publicado, evolucion } = buildPublication({ cycles, responses, publicaciones });
    const pubCycleNames = cycles.filter((c) => publicaciones[c.id]).map((c) => c.nombre);
    const plans = selectPortalPlans(
      plansSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      pubCycleNames
    ).map(clean);

    const next = {
      teamId: ficha.teamId || team.id,
      ownerId,
      orgId,
      teamName: team.nombre,
      branding: {
        marca: ws.marca || null,
        logoUrl: ws.logoUrl || null,
        colorAcento: ws.colorAcento || null,
      },
      encuesta: buildEncuesta({ cycles, workspace: ws, config: cfg, teamActive: team.activo, org, nowMs: Date.now() }),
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

async function ensurePortal(db, teamId, { excludeFromMigration = [] } = {}) {
  const team = await loadTeam(db, teamId);
  if (!hasOrg(team)) {
    skipSinOrg(team);
    return null;
  }
  const { ref } = await resolveAndSync(db, team);
  await rebuildRef(db, ref, team, { excludeFromMigration });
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
  if (!hasOrg(team)) throw Object.assign(new Error('Equipo sin organización'), { code: 'equipo-sin-org' });
  const cycles = await loadCycles(db, team.orgId);
  const cycle = cycles.find((c) => c.id === cicloId);
  if (!cycle) throw Object.assign(new Error('Ciclo no encontrado'), { code: 'ciclo-no-existe' });
  const responses = await loadResponses(db, teamId);
  const participantes = responsesForCycle(responses, cycle).length;
  if (!participantes) {
    throw Object.assign(new Error('El equipo no tiene respuestas en este ciclo'), { code: 'sin-respuestas' });
  }
  const { ref } = await resolveAndSync(db, team);
  const entry = { publicadoAt: Timestamp.now(), publicadoPor: uid };
  let publicados = participantes;
  await rebuildRef(db, ref, team, {
    // El agregado se calcula con las respuestas leídas en la transacción y se congela en la entrada;
    // republicar lo sobrescribe.
    mutate: (pubs, { snapshotFor }) => {
      const snapshot = snapshotFor(cicloId);
      if (!snapshot) {
        throw Object.assign(new Error('El equipo no tiene respuestas en este ciclo'), { code: 'sin-respuestas' });
      }
      publicados = snapshot.participantes;
      return { ...pubs, [cicloId]: { ...entry, snapshot } };
    },
  });
  return { participantes: publicados };
}

async function unpublish(db, { teamId, cicloId }) {
  const team = await loadTeam(db, teamId);
  const existing = await findFicha(db, teamId);
  if (!existing) return;
  await rebuildRef(db, existing.ref, team, {
    mutate: (pubs) => {
      delete pubs[cicloId];
      return pubs;
    },
  });
}

async function regenerate(db, teamId) {
  const team = await loadTeam(db, teamId);
  if (!hasOrg(team)) throw Object.assign(new Error('Equipo sin organización'), { code: 'equipo-sin-org' });
  const idxRef = db.collection('portalIndex').doc(teamId);
  const newRef = db.collection('portales').doc(crypto.randomBytes(16).toString('hex'));
  await withTxRetry(() =>
    db.runTransaction(async (tx) => {
      const q = await tx.get(db.collection('portales').where('teamId', '==', teamId));
      const old = q.empty ? null : pickFicha(q.docs);
      const oldData = old ? old.data() : {};
      tx.set(
        newRef,
        clean({
          teamId,
          ownerId: oldData.ownerId || team.ownerId,
          orgId: team.orgId,
          teamName: team.nombre,
          createdAt: oldData.createdAt || FieldValue.serverTimestamp(),
          // sin publicaciones/migradoEn la ficha sigue sin migrar y rebuildRef la migrará
          publicaciones: oldData.publicaciones,
          migradoEn: oldData.migradoEn,
        })
      );
      q.docs.forEach((d) => tx.delete(d.ref));
      tx.set(idxRef, { token: newRef.id });
    })
  );

  await syncTeamPlanTokens(db, teamId, newRef.id);
  await rebuildRef(db, newRef, team);
  return newRef.id;
}

async function syncPlanToken(db, planId, plan) {
  const ficha = plan && plan.equipoId ? await findFicha(db, plan.equipoId) : null;
  if (!ficha) return;
  if (plan.portalToken === ficha.id) return;
  await db.collection('planes').doc(planId).update({ portalToken: ficha.id });
}

// Borra una ficha que no es la indexada de su equipo. Relee el índice justo antes: si otra
// operación (p. ej. regenerar) lo cambió, la ficha nueva no se toca.
async function deleteIfNotIndexed(db, doc, teamId) {
  const idx = await db.collection('portalIndex').doc(teamId).get();
  const token = idx.exists ? idx.data().token : null;
  if (!token || token === doc.id) return false;
  await doc.ref.delete();
  return true;
}

async function migrateAll(db) {
  const teams = await db.collection('equipos').get();
  const out = { fichas: 0, publicados: 0, limpiadas: 0, planes: 0, huerfanas: 0, duplicadas: 0, errores: 0 };
  const resueltos = new Set(); // equipos procesados sin error en esta ejecución
  for (const t of teams.docs) {
    const team = { id: t.id, ...t.data() };
    if (!hasOrg(team)) {
      skipSinOrg(team);
      continue;
    }
    try {
      const { ref, created, data: prevData } = await resolveFicha(db, team);
      if (prevData && prevData.data !== undefined) out.limpiadas += 1;
      if (created) out.fichas += 1;
      out.publicados += await rebuildRef(db, ref, team);
      out.planes += await syncTeamPlanTokens(db, team.id, ref.id);
      resueltos.add(team.id);
    } catch (e) {
      out.errores += 1;
      logger.error('migrateAll.teamFailed', { teamId: team.id, error: e && e.message });
    }
  }

  // Barrido de todas las fichas: huérfanas (sin equipo) y duplicadas que no son la indexada.
  // Solo se borran duplicadas de equipos resueltos en esta ejecución; las de equipos con error o
  // sin orgId se dejan (sus tokens pueden ser links en uso).
  const fichas = await db.collection('portales').get();
  for (const doc of fichas.docs) {
    const teamId = doc.data().teamId;
    try {
      if (!teamId) {
        await doc.ref.delete();
        out.huerfanas += 1;
        continue;
      }
      if (resueltos.has(teamId) && (await deleteIfNotIndexed(db, doc, teamId))) {
        out.duplicadas += 1;
        continue;
      }
      if (!resueltos.has(teamId)) {
        const eq = await db.collection('equipos').doc(teamId).get();
        if (!eq.exists) {
          await doc.ref.delete();
          out.huerfanas += 1;
          continue;
        }
      }
      // Ficha que se conserva (p. ej. equipo con error o sin orgId): sin los datos legados públicos.
      if (doc.data().data !== undefined) {
        await doc.ref.update({ data: FieldValue.delete() });
        out.limpiadas += 1;
      }
    } catch (e) {
      out.errores += 1;
      logger.error('migrateAll.sweepFailed', { token: doc.id, error: e && e.message });
    }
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
  syncTeamPlanTokens,
  migrateAll,
  withTxRetry,
  _rebuildRef: rebuildRef, // solo para tests
};
