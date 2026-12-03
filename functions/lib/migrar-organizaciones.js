'use strict';
// Migración única e idempotente a organizaciones (2026-12). Solo la invoca el super_admin.
// 1) organizacion por coach (admin, y super_admin si es dueño de datos)  2) orgId en colecciones
// 3) limpia workspaces/{orgId}  4) custom claims  5) reconstruye fichas.
const { FieldValue } = require('firebase-admin/firestore');
const { crearOrganizacion, claimsPara } = require('./org');
const { orgPatch, orgParaUsuario, workspaceCleanPatch } = require('./migration');

const COLECCIONES = ['equipos', 'ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes', 'portales'];
const MAX_SIN_OWNER = 100;
const CHUNK = 450;

async function migrarOrganizaciones(db, auth, { portalService, logger } = {}) {
  const counts = {
    organizaciones: 0, equipos: 0, ciclos: 0, respuestas: 0, planes: 0, analisis_ia: 0,
    reportes: 0, portales: 0, workspacesLimpiados: 0, claims: 0, claimsFallidos: [], sinOwner: [], fichas: null,
  };

  let batch = db.batch();
  let pending = 0;
  async function queue(fn) {
    fn(batch);
    if (++pending >= CHUNK) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  async function flush() {
    if (pending) await batch.commit();
    batch = db.batch();
    pending = 0;
  }

  const usuarios = (await db.collection('usuarios').get()).docs;
  const snaps = {};
  const ownerIds = new Set();
  for (const c of COLECCIONES) {
    snaps[c] = (await db.collection(c).get()).docs;
    snaps[c].forEach((d) => d.data().ownerId && ownerIds.add(d.data().ownerId));
  }

  // 1) Organizaciones. Solo coaches (admin) y el super_admin si es dueño de algún dato.
  const ownerToOrg = {};
  for (const u of usuarios) {
    const data = u.data();
    const migra = data.role === 'admin' || (data.role === 'super_admin' && ownerIds.has(u.id));
    if (!migra) continue;
    // Si el coach ya pertenece a una org real (p. ej. creado por createWorkspaceAdmin), se respeta.
    let existente = null;
    if (typeof data.orgId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(data.orgId)) {
      const m = await db.collection('organizaciones').doc(data.orgId).collection('miembros').doc(u.id).get();
      if (m.exists) existente = data.orgId;
    }
    if (existente) {
      ownerToOrg[u.id] = existente;
      continue;
    }
    ownerToOrg[u.id] = u.id;
    const { orgId, estado } = orgParaUsuario(u.id, data);
    const nombre = data.nombre || data.email || u.id;
    const orgRef = db.collection('organizaciones').doc(orgId);
    if (!(await orgRef.get()).exists) {
      await crearOrganizacion(db, { orgId, nombre, uid: u.id, email: data.email || null, por: 'migracion', estado });
      counts.organizaciones++;
      continue;
    }
    // La org ya existe: no se toca su suscripción; solo se completan las piezas que falten.
    let reparada = false;
    const mRef = orgRef.collection('miembros').doc(u.id);
    if (!(await mRef.get()).exists) {
      await queue((b) => b.set(mRef, {
        uid: u.id, rol: 'dueno', email: data.email || null, nombre, creadoEn: FieldValue.serverTimestamp(),
      }));
      reparada = true;
    }
    if (data.orgId !== orgId) {
      await queue((b) => b.set(db.collection('usuarios').doc(u.id), { orgId }, { merge: true }));
      reparada = true;
    }
    if (reparada) counts.organizaciones++;
  }
  await flush();

  // 2) orgId en las colecciones. Equipos primero: los demás pueden resolver por su equipo.
  const teamOrg = {};
  for (const col of COLECCIONES) {
    for (const d of snaps[col]) {
      const data = d.data();
      if (data.orgId) {
        if (col === 'equipos') teamOrg[d.id] = data.orgId;
        continue;
      }
      let patch = orgPatch(data, ownerToOrg);
      if (!patch) {
        const org = teamOrg[data.equipoId] || teamOrg[data.teamId];
        if (org) patch = { set: { orgId: org } };
      }
      if (!patch) {
        if (counts.sinOwner.length < MAX_SIN_OWNER) counts.sinOwner.push(`${col}/${d.id}`);
        continue;
      }
      if (col === 'equipos') teamOrg[d.id] = patch.set.orgId;
      await queue((b) => b.update(d.ref, patch.set));
      counts[col]++;
    }
    await flush(); // equipos deben quedar escritos antes de seguir
  }

  // 3) workspaces/{orgId}: quita campos que las reglas no admiten (webhookUrl pasa a workspaces_privado).
  const workspaces = (await db.collection('workspaces').get()).docs;
  for (const d of workspaces) {
    const ws = d.data();
    const patch = workspaceCleanPatch(ws);
    if (!patch) continue;
    const update = {};
    patch.remove.forEach((k) => (update[k] = FieldValue.delete()));
    if (typeof ws.webhookUrl === 'string' && ws.webhookUrl.startsWith('https://')) {
      const privRef = db.collection('workspaces_privado').doc(d.id);
      const priv = await privRef.get();
      if (!priv.exists || !priv.data().webhookUrl) {
        await queue((b) => b.set(privRef, { webhookUrl: ws.webhookUrl }, { merge: true }));
      }
    }
    await queue((b) => b.update(d.ref, update));
    counts.workspacesLimpiados++;
  }
  await flush();

  // 4) Claims de sesión para cada usuario migrado y para el super_admin.
  for (const u of usuarios) {
    const role = u.data().role;
    if (role !== 'admin' && role !== 'super_admin') continue;
    try {
      const claims = await claimsPara(db, u.id);
      await auth.setCustomUserClaims(u.id, claims);
      counts.claims++;
    } catch (e) {
      if (logger) logger.error('migrarOrganizaciones.claimFailed', { uid: u.id, error: e && e.message });
      counts.claimsFallidos.push(u.id);
    }
  }

  // 5) Fichas públicas (ya con orgId).
  if (portalService) counts.fichas = await portalService.migrateAll(db);
  return counts;
}

module.exports = { migrarOrganizaciones };
