'use strict';
// Organizaciones, claims de sesión y guardas por organización.
const functions = require('firebase-functions/v1');
const { FieldValue } = require('firebase-admin/firestore');
const { estadoEfectivo, esEscribible, esLegible, nuevaSuscripcion } = require('./suscripcion');

const { HttpsError } = functions.https;

const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;

// Claims de sesión de un usuario. Solo se derivan de datos escritos por el servidor:
// usuarios/{uid}.orgId (puntero) confirmado por organizaciones/{orgId}/miembros/{uid}.
async function claimsPara(db, uid) {
  const uSnap = await db.collection('usuarios').doc(uid).get();
  const u = uSnap.exists ? uSnap.data() : {};
  const claims = {};
  if (validId(u.orgId)) {
    const m = await db.collection('organizaciones').doc(u.orgId).collection('miembros').doc(uid).get();
    if (m.exists && m.data().rol === 'dueno') {
      claims.orgId = u.orgId;
      claims.rol = 'dueno';
    }
  }
  if (u.role === 'super_admin') claims.superAdmin = true;
  if (!claims.orgId && !claims.superAdmin) throw new Error('sin-organizacion');
  return claims;
}

// Con `batch` externo (cualquier objeto con .set(ref, data, opts), p. ej. una transacción)
// solo añade las operaciones y NO hace commit: lo hace el llamador.
async function crearOrganizacion(db, { orgId, nombre, uid, email, por, estado = 'activa', venceEn = null }, { batch: externo } = {}) {
  const batch = externo || db.batch();
  batch.set(db.collection('organizaciones').doc(orgId), {
    nombre,
    creadoEn: FieldValue.serverTimestamp(),
    suscripcion: nuevaSuscripcion({ estado, venceEn, origen: 'manual', por }),
  });
  batch.set(db.collection('organizaciones').doc(orgId).collection('miembros').doc(uid), {
    uid, rol: 'dueno', email, nombre, creadoEn: FieldValue.serverTimestamp(),
  });
  batch.set(db.collection('usuarios').doc(uid), { orgId }, { merge: true });
  if (!externo) await batch.commit();
  return orgId;
}

async function contextoOrg(db, context, { escribir }) {
  if (!context || !context.auth) throw new HttpsError('unauthenticated', 'No autenticado.');
  const uid = context.auth.uid;
  const token = context.auth.token || {};
  if (token.superAdmin === true) {
    return { orgId: token.orgId || null, uid, superAdmin: true, estado: null };
  }
  const denegado = () => new HttpsError('permission-denied', 'Tu suscripción no está activa.');
  if (!validId(token.orgId)) throw new HttpsError('permission-denied', 'No tienes permiso.');
  const snap = await db.collection('organizaciones').doc(token.orgId).get();
  const estado = estadoEfectivo(snap.exists ? snap.data() : null, Date.now());
  if (!esLegible(estado) || (escribir && !esEscribible(estado))) throw denegado();
  if (escribir && token.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'Verifica tu email para continuar.');
  }
  return { orgId: token.orgId, uid, superAdmin: false, estado };
}

// Devuelve el equipo si es de la org del llamador (o es super_admin).
async function assertTeamInOrg(db, context, teamId, { escribir = true } = {}) {
  const ctx = await contextoOrg(db, context, { escribir });
  if (!validId(teamId)) throw new HttpsError('invalid-argument', 'Equipo inválido.');
  const snap = await db.collection('equipos').doc(teamId).get();
  const team = snap.exists ? snap.data() : null;
  if (!ctx.superAdmin && (!team || team.orgId !== ctx.orgId)) {
    // Mismo error si el equipo no existe o es ajeno: no revela existencia.
    throw new HttpsError('permission-denied', 'No tienes permiso sobre este equipo.');
  }
  if (!team) throw new HttpsError('not-found', 'Equipo no encontrado.');
  return team;
}

// Idempotente: siempre fija el acceso de cada miembro según `suspendida`, sin depender
// de la transición, para que un reintento converja tras un fallo parcial.
async function sincronizarAccesoMiembros(db, auth, orgId, suspendida) {
  const miembros = await db.collection('organizaciones').doc(orgId).collection('miembros').get();
  const fallidos = [];
  for (const m of miembros.docs) {
    // Nunca se deshabilita ni revoca a un super_admin (evita auto-bloqueo de la plataforma).
    if (suspendida) {
      const u = await db.collection('usuarios').doc(m.id).get();
      if (u.exists && u.data().role === 'super_admin') continue;
    }
    try {
      await auth.updateUser(m.id, { disabled: suspendida });
      if (suspendida) await auth.revokeRefreshTokens(m.id);
    } catch (e) {
      if (!e || e.code !== 'auth/user-not-found') fallidos.push(m.id);
    }
  }
  return { fallidos };
}

module.exports = { claimsPara, crearOrganizacion, contextoOrg, assertTeamInOrg, sincronizarAccesoMiembros };
