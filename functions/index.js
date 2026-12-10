const functions = require('firebase-functions/v1');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
// FieldValue/Timestamp desde el submódulo: en el emulador de Functions admin.firestore.FieldValue es undefined.
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { postWebhook } = require('./lib/safe-webhook');

admin.initializeApp();

const db = admin.firestore();
const auth = admin.auth();

// ── writeAudit ────────────────────────────────────────────────────
// Registra una acción administrativa en la colección auditLog.
// Escribe con admin SDK — las reglas bloquean escritura desde cliente.
// Nunca rompe la CF si falla: solo loguea.
async function writeAudit({ accion, realizadoPor, detalles, severity }) {
  try {
    await db.collection('auditLog').add({
      accion,
      realizadoPor: realizadoPor || null,
      detalles: detalles || {},
      severity: severity || 'info',
      timestamp: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    logger.error('auditLog.write.failed', { accion, error: e.message });
  }
}

const { DIMS: DIMS_CFG, SECTIONS: SECTIONS_CFG, getLevel, perteneceAlCiclo, claveAnalisisIA } = require('./domain');
const { claimsPara, crearOrganizacion, contextoOrg, assertTeamInOrg, sincronizarAccesoMiembros } = require('./lib/org'); // eslint-disable-line no-unused-vars
const { nuevaSuscripcion, estadoEfectivo } = require('./lib/suscripcion');
const ia = require('./lib/ia');
const eliminacionLib = require('./lib/eliminacion');
const purga = require('./lib/purga');
const { orgEnEliminacion } = purga;
const { VERSION_CONSENTIMIENTO_IA } = require('./domain');

// ── Guard: verifica que el llamador sea super_admin ───────────────
async function assertSuperAdmin(context) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'No autenticado.');
  }
  const doc = await db.collection('usuarios').doc(context.auth.uid).get();
  if (!doc.exists || doc.data().role !== 'super_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Solo el super admin puede realizar esta acción.');
  }
}

// ── createWorkspaceAdmin ──────────────────────────────────────────
// Crea la cuenta de Firebase Auth + documento en Firestore.
// El correo de invitación lo envía el cliente con sendPasswordResetEmail.
exports.createWorkspaceAdmin = functions.https.onCall(async (data, context) => {
  await assertSuperAdmin(context);
  const callerUid = context.auth.uid;

  const nombre = (data.nombre || '').trim();
  const email = (data.email || '').trim();

  logger.info('createWorkspaceAdmin.start', { callerUid, email });

  if (!nombre || !email) {
    throw new functions.https.HttpsError('invalid-argument', 'Nombre y email son requeridos.');
  }

  // Crear cuenta en Firebase Auth
  let userRecord;
  try {
    userRecord = await auth.createUser({ email });
  } catch (e) {
    if (e.code === 'auth/email-already-exists') {
      logger.warn('createWorkspaceAdmin.emailExists', { callerUid, email });
      throw new functions.https.HttpsError('already-exists', 'Ese email ya tiene una cuenta registrada.');
    }
    logger.error('createWorkspaceAdmin.authCreateFailed', { callerUid, email, error: e.message });
    throw new functions.https.HttpsError('internal', 'Error al crear la cuenta: ' + e.message);
  }

  // Guardar documento en Firestore
  await db.collection('usuarios').doc(userRecord.uid).set({
    nombre,
    email,
    role: 'admin',
    activo: true,
    registro: 'admin',
    creadoEn: FieldValue.serverTimestamp(),
  });

  // Organización propia (id aleatorio) + miembro dueño + puntero usuarios.orgId
  const orgId = db.collection('organizaciones').doc().id;
  await crearOrganizacion(db, { orgId, nombre, uid: userRecord.uid, email, por: callerUid });
  await auth.setCustomUserClaims(userRecord.uid, { orgId, rol: 'dueno' });

  await writeAudit({
    accion: 'workspace_admin.created',
    realizadoPor: callerUid,
    detalles: { uid: userRecord.uid, email, nombre, orgId },
  });

  return { uid: userRecord.uid, email, orgId };
});

// ── deleteWorkspaceAdmin ──────────────────────────────────────────
// Elimina la cuenta de Firebase Auth + el documento en Firestore.
exports.deleteWorkspaceAdmin = functions.https.onCall(async (data, context) => {
  await assertSuperAdmin(context);
  const callerUid = context.auth.uid;

  const uid = (data.uid || '').trim();
  if (!uid) {
    throw new functions.https.HttpsError('invalid-argument', 'UID requerido.');
  }

  logger.info('deleteWorkspaceAdmin.start', { callerUid, targetUid: uid });

  // Cuenta con eliminación programada: no se borra desde aquí (antes de tocar Auth).
  const uPrev = await db.collection('usuarios').doc(uid).get();
  const orgPrev = uPrev.exists ? uPrev.data().orgId : null;
  if (typeof orgPrev === 'string' && orgPrev) {
    const oPrev = await db.collection('organizaciones').doc(orgPrev).get();
    if (oPrev.exists && eliminacionLib.eliminacionPendiente(oPrev.data())) {
      throw new functions.https.HttpsError('failed-precondition', 'La cuenta ya está programada para borrado.');
    }
  }

  // Eliminar de Firebase Auth
  try {
    await auth.deleteUser(uid);
  } catch (e) {
    // Si la cuenta ya no existe en Auth, continuamos igual para limpiar Firestore
    if (e.code !== 'auth/user-not-found') {
      logger.error('deleteWorkspaceAdmin.authDeleteFailed', { callerUid, targetUid: uid, error: e.message });
      throw new functions.https.HttpsError('internal', 'Error al eliminar la cuenta: ' + e.message);
    }
    logger.warn('deleteWorkspaceAdmin.authUserNotFound', { callerUid, targetUid: uid });
  }

  // Membresía y organización (los datos de clientes NO se borran aquí).
  const uDoc = await db.collection('usuarios').doc(uid).get();
  const orgId = uDoc.exists ? uDoc.data().orgId : null;
  if (typeof orgId === 'string' && orgId) {
    const miembros = db.collection('organizaciones').doc(orgId).collection('miembros');
    await miembros.doc(uid).delete();
    const resto = await miembros.limit(1).get();
    if (resto.empty) await db.collection('organizaciones').doc(orgId).delete();
  }

  // Eliminar documento de Firestore
  await db.collection('usuarios').doc(uid).delete();

  await writeAudit({
    accion: 'workspace_admin.deleted',
    realizadoPor: callerUid,
    detalles: { uid },
    severity: 'warn',
  });

  return { uid };
});

// ── sincronizarSesion ─────────────────────────────────────────────
// Pone los custom claims del llamador, derivados solo de datos del servidor.
exports.sincronizarSesion = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'No autenticado.');
  }
  const uid = context.auth.uid;
  let claims;
  try {
    claims = await claimsPara(db, uid);
  } catch (e) {
    if (e && e.message === 'sin-organizacion') {
      throw new functions.https.HttpsError('failed-precondition', 'Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.');
    }
    logger.error('sincronizarSesion.failed', { uid, error: e && e.message });
    throw new functions.https.HttpsError('internal', 'Error interno.');
  }
  await auth.setCustomUserClaims(uid, claims);
  return claims;
});

// ── completarRegistro / aceptarLegales ────────────────────────────
// Registro propio: crea org en prueba para el llamador (uid/email salen de context.auth).
const { registrarCuenta, aceptarLegales: aceptarLegalesDb } = require('./lib/registro');
const MSG_TERMINOS_CAMBIADOS = 'Los términos se actualizaron. Recarga la página y vuelve a intentarlo.';

function mapRegistroError(e, accion, uid) {
  if (e && e.message === 'nombre-invalido') return new functions.https.HttpsError('invalid-argument', 'Nombre inválido.');
  if (e && e.message === 'version-legal') return new functions.https.HttpsError('failed-precondition', MSG_TERMINOS_CAMBIADOS);
  if (e && e.message === 'cuenta-existente') return new functions.https.HttpsError('failed-precondition', 'Esta cuenta no puede completar el registro.');
  if (e && e.message === 'sin-organizacion') return new functions.https.HttpsError('failed-precondition', 'Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.');
  if (e && e.message === 'email-requerido') return new functions.https.HttpsError('failed-precondition', 'Tu cuenta no tiene email.');
  logger.error(`${accion}.failed`, { uid, error: e && e.message });
  return new functions.https.HttpsError('internal', 'Error interno.');
}

exports.completarRegistro = functions.runWith({ enforceAppCheck: true }).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'No autenticado.');
  const uid = context.auth.uid;
  const d = data || {};
  let res;
  try {
    res = await registrarCuenta(db, {
      uid,
      email: context.auth.token && context.auth.token.email,
      nombre: d.nombre,
      versionTerminos: d.versionTerminos,
      versionPrivacidad: d.versionPrivacidad,
      ahoraMs: Date.now(),
    });
  } catch (e) {
    throw mapRegistroError(e, 'completarRegistro', uid);
  }
  if (res.creada) await writeAudit({ accion: 'cuenta.registrada', realizadoPor: uid, detalles: { uid, orgId: res.orgId } });
  try {
    const claims = await claimsPara(db, uid);
    await auth.setCustomUserClaims(uid, claims);
    return claims;
  } catch (e) {
    throw mapRegistroError(e, 'completarRegistro', uid);
  }
});

exports.aceptarLegales = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'No autenticado.');
  const uid = context.auth.uid;
  const d = data || {};
  try {
    await aceptarLegalesDb(db, { uid, versionTerminos: d.versionTerminos, versionPrivacidad: d.versionPrivacidad });
  } catch (e) {
    throw mapRegistroError(e, 'aceptarLegales', uid);
  }
  return { ok: true };
});

// ── cambiarEstadoSuscripcion ──────────────────────────────────────
// Solo super_admin. Suspender deshabilita y revoca a todos los miembros.
exports.cambiarEstadoSuscripcion = functions.https.onCall(async (data, context) => {
  await assertSuperAdmin(context);
  const callerUid = context.auth.uid;
  const { orgId, estado, venceEn = null } = data || {};
  if (typeof orgId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(orgId)) {
    throw new functions.https.HttpsError('invalid-argument', 'Organización inválida.');
  }
  if (venceEn !== null && !(typeof venceEn === 'number' && Number.isFinite(venceEn))) {
    throw new functions.https.HttpsError('invalid-argument', 'Fecha de vencimiento inválida.');
  }
  const orgRef = db.collection('organizaciones').doc(orgId);
  const snap = await orgRef.get();
  if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Organización no encontrada.');
  if (eliminacionLib.eliminacionPendiente(snap.data())) {
    throw new functions.https.HttpsError('failed-precondition', 'La cuenta tiene una eliminación programada: usa Restaurar.');
  }

  let nueva;
  try {
    nueva = nuevaSuscripcion({
      estado,
      venceEn: venceEn === null ? null : Timestamp.fromMillis(venceEn),
      origen: 'manual',
      por: callerUid,
    });
  } catch (e) {
    if (e.message === 'estado-invalido' || e.message === 'vence-requerido') {
      throw new functions.https.HttpsError('invalid-argument', e.message === 'estado-invalido' ? 'Estado inválido.' : 'La prueba requiere fecha de vencimiento.');
    }
    throw e;
  }

  const antes = snap.data().suscripcion || null;
  await orgRef.update({ suscripcion: nueva });

  const ahoraSuspendida = estado === 'suspendida';
  const { fallidos } = await sincronizarAccesoMiembros(db, auth, orgId, ahoraSuspendida);

  const plano = (s) => (s ? { estado: s.estado, venceEn: s.venceEn && s.venceEn.toMillis ? s.venceEn.toMillis() : (s.venceEn ?? null), origen: s.origen || null } : null);
  await writeAudit({
    accion: 'suscripcion.changed',
    realizadoPor: callerUid,
    detalles: { orgId, antes: plano(antes), despues: { estado, venceEn, origen: 'manual' }, ...(fallidos.length ? { fallidos } : {}) },
    severity: ahoraSuspendida || fallidos.length ? 'warn' : 'info',
  });

  if (fallidos.length) {
    logger.error('cambiarEstadoSuscripcion.authFailed', { orgId, fallidos });
    throw new functions.https.HttpsError('internal', 'El estado se guardó, pero no se pudo actualizar el acceso de algunas cuentas. Vuelve a aplicar el cambio.');
  }

  return { orgId, estado, venceEn };
});

// ── solicitarEliminacion / restaurarCuenta ───────────────────────
// El dueño pide borrar su cuenta (gracia de 30 días, org suspendida); solo super_admin la restaura.
exports.solicitarEliminacion = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'No autenticado.');
  const uid = context.auth.uid;
  let res;
  try {
    res = await eliminacionLib.solicitarEliminacion(db, { uid, token: context.auth.token, ahoraMs: Date.now() });
  } catch (e) {
    const m = e && e.message;
    if (m === 'sin-permiso') throw new functions.https.HttpsError('permission-denied', 'Solo el dueño de la cuenta puede eliminarla.');
    if (m === 'super-admin') throw new functions.https.HttpsError('permission-denied', 'Una cuenta de super admin no se puede eliminar.');
    if (m === 'reauth') throw new functions.https.HttpsError('failed-precondition', 'Confirma tu contraseña para continuar.', { motivo: 'reauth' });
    if (m === 'suspendida') throw new functions.https.HttpsError('failed-precondition', 'La cuenta está suspendida.');
    if (m === 'ya-solicitada') throw new functions.https.HttpsError('failed-precondition', 'La cuenta ya está programada para borrado.');
    logger.error('solicitarEliminacion.failed', { uid, error: m });
    throw new functions.https.HttpsError('internal', 'Error interno.');
  }
  // La eliminación ya está guardada: un fallo al deshabilitar accesos se registra pero no
  // se devuelve como error (la org ya está suspendida y las reglas/funciones la bloquean).
  let fallidos = [];
  let errorSync = null;
  try {
    ({ fallidos } = await sincronizarAccesoMiembros(db, auth, res.orgId, true));
  } catch (e) {
    errorSync = (e && e.message) || 'error';
    logger.error('solicitarEliminacion.syncFailed', { orgId: res.orgId, error: errorSync });
  }
  await writeAudit({
    accion: 'cuenta.eliminacion_solicitada',
    realizadoPor: uid,
    detalles: {
      orgId: res.orgId,
      borrarEn: res.borrarEn,
      ...(fallidos.length ? { fallidos } : {}),
      ...(errorSync ? { errorSincronizacion: errorSync } : {}),
    },
    severity: 'warn',
  });
  if (fallidos.length) logger.error('solicitarEliminacion.authFailed', { orgId: res.orgId, fallidos });
  return { borrarEn: res.borrarEn };
});

exports.restaurarCuenta = functions.https.onCall(async (data, context) => {
  await assertSuperAdmin(context);
  const callerUid = context.auth.uid;
  const orgId = data && data.orgId;
  if (typeof orgId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(orgId)) {
    throw new functions.https.HttpsError('invalid-argument', 'Organización inválida.');
  }
  try {
    await eliminacionLib.restaurarCuenta(db, { orgId, por: callerUid, ahoraMs: Date.now() });
  } catch (e) {
    if (e && e.message === 'purga-iniciada') throw new functions.https.HttpsError('failed-precondition', 'La purga de esta cuenta ya comenzó; no se puede restaurar.');
    if (e && e.message === 'sin-eliminacion') {
      // Reintento tras un fallo al reactivar miembros: si la org ya está restaurada, solo se re-sincroniza el acceso.
      const oSnap = await db.collection('organizaciones').doc(orgId).get();
      const o = oSnap.exists ? oSnap.data() : null;
      if (!o || estadoEfectivo(o, Date.now()) === 'suspendida') {
        throw new functions.https.HttpsError('failed-precondition', 'La cuenta no tiene una eliminación programada.');
      }
    } else {
      logger.error('restaurarCuenta.failed', { orgId, error: e && e.message });
      throw new functions.https.HttpsError('internal', 'Error interno.');
    }
  }
  const { fallidos } = await sincronizarAccesoMiembros(db, auth, orgId, false);
  await writeAudit({
    accion: 'cuenta.restaurada',
    realizadoPor: callerUid,
    detalles: { orgId, ...(fallidos.length ? { fallidos } : {}) },
    severity: fallidos.length ? 'warn' : 'info',
  });
  if (fallidos.length) {
    logger.error('restaurarCuenta.authFailed', { orgId, fallidos });
    throw new functions.https.HttpsError('internal', 'La cuenta se restauró, pero no se pudo reactivar el acceso de algunas cuentas. Vuelve a intentarlo.');
  }
  return { orgId };
});

// ── purgarCuentasEliminadas ──────────────────────────────────────
// Cada día borra las cuentas cuya gracia venció. Cada org va aparte: si una falla se registra y se
// sigue; como la org se borra al final, la siguiente ejecución la retoma.
exports.purgarCuentasEliminadas = functions
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .pubsub.schedule('every day 03:00')
  .timeZone('America/Lima')
  .onRun(async () => {
    const ids = await purga.orgsAPurgar(db, Date.now());
    for (const orgId of ids) {
      try {
        const { docs } = await purga.purgarOrg(db, auth, orgId, { log: (m, d) => logger.info(m, d) });
        await writeAudit({ accion: 'cuenta.eliminada', realizadoPor: 'sistema', detalles: { orgId, docs }, severity: 'warn' });
      } catch (e) {
        logger.error('purgarCuentasEliminadas.failed', { orgId, error: e && e.message });
      }
    }
    return null;
  });

// ── getWebhookUrl ───────────────────────────────────────────────
// La URL vive solo en workspaces_privado/{orgId} (migrada el 2026-12-02).
async function getWebhookUrl(orgId) {
  const priv = await db.collection('workspaces_privado').doc(orgId).get();
  return priv.exists ? priv.data().webhookUrl || null : null;
}

// ── dispatchWebhook ───────────────────────────────────────────────
// Lee webhookUrl del workspace del llamador y hace POST con el payload.
exports.dispatchWebhook = functions.https.onCall(async (data, context) => {
  const { orgId } = await contextoOrg(db, context, { escribir: false });
  // super_admin sin organización propia: no hay workspace del que enviar.
  if (!orgId) return { skipped: true };
  const webhookUrl = await getWebhookUrl(orgId);
  if (!webhookUrl) return { skipped: true };

  const payload = {
    event: data.event,
    timestamp: new Date().toISOString(),
    workspaceId: orgId,
    data: data.payload || {},
  };

  try {
    return await postWebhook(webhookUrl, payload);
  } catch (e) {
    logger.error('dispatchWebhook.fetchFailed', { workspaceId: orgId, event: data.event, error: e.message });
    throw new functions.https.HttpsError('internal', 'Error al enviar webhook: ' + e.message);
  }
});

// ── onPlanUpdatedByTeam ───────────────────────────────────────────
// Firestore trigger: dispara el webhook cuando el equipo actualiza un plan.
exports.onPlanUpdatedByTeam = functions.firestore.document('planes/{planId}').onUpdate(async (change, context) => {
  const before = change.before.data();
  const after = change.after.data();
  if (!after.updatedByTeam || before.updatedByTeam === after.updatedByTeam) return null;

  let orgId = after.orgId;
  if (!validId(orgId) && validId(after.equipoId)) {
    const t = await db.collection('equipos').doc(after.equipoId).get();
    orgId = t.exists ? t.data().orgId : null;
  }
  if (!validId(orgId)) return null;

  const webhookUrl = await getWebhookUrl(orgId);
  if (!webhookUrl) return null;

  const payload = {
    event: 'plan.actualizado',
    timestamp: new Date().toISOString(),
    workspaceId: orgId,
    data: {
      planId: context.params.planId,
      equipoId: after.equipoId || '',
      iniciativa: after.iniciativa || '',
      estado: after.estado || '',
      dimension: after.dimension || '',
      ciclo: after.ciclo || '',
    },
  };

  try {
    await postWebhook(webhookUrl, payload);
  } catch (e) {
    logger.error('onPlanUpdatedByTeam.webhookFailed', {
      planId: context.params.planId,
      orgId,
      error: e.message,
    });
  }
  return null;
});

// ── buildTeamPrompt ───────────────────────────────────────────────
// Agrega los datos del equipo y construye el prompt para Claude.
// allResps: todos los documentos de la colección respuestas de este equipo.
// cicloResps (opcional): las respuestas ya filtradas por el llamador, para que prompt y conteo coincidan.
function buildTeamPrompt(teamId, ciclo, allResps, contextoCoach, documentoContexto, cicloResps, cicloId) {
  const isAllCycles = !ciclo || ciclo === 'Todos';
  const cycleResps = cicloResps || (isAllCycles ? allResps : allResps.filter((r) => r.ciclo === ciclo));
  if (!cycleResps.length) return null;

  // Perfil del equipo (moda por campo)
  const modeOf = (key) => {
    const counts = {};
    cycleResps.forEach((r) => {
      if (r[key]) counts[r[key]] = (counts[r[key]] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  };
  const profile = {
    teamAge: modeOf('teamAge') || 'No especificado',
    teamSize: modeOf('teamSize') || 'No especificado',
    dedicatedPO: modeOf('dedicatedPO') || 'No especificado',
    workMode: modeOf('workMode') || 'No especificado',
    count: cycleResps.length,
  };

  // Scores por dimensión
  const dimScores = {};
  DIMS_CFG.forEach((d) => {
    const avg = cycleResps.reduce((s, r) => s + (r[d.storeKey] || 0), 0) / cycleResps.length;
    dimScores[d.key] = Math.round((avg / d.max) * 100);
  });
  const totalPct = Math.round(cycleResps.reduce((s, r) => s + (r.scoreTotalPct || 0), 0) / cycleResps.length);
  const level = getLevel(totalPct).label;

  // Brechas de percepción entre roles (umbral ≥ 25pp, mín 3 resp por rol)
  const MIN_ROLE = 3;
  const roleGroups = {};
  cycleResps.forEach((r) => {
    if (r.rol) roleGroups[r.rol] = (roleGroups[r.rol] || []).concat(r);
  });
  const validRoles = Object.entries(roleGroups).filter(([, rs]) => rs.length >= MIN_ROLE);
  const roleGapsLines = [];
  if (validRoles.length >= 2) {
    const roleAvgs = {};
    validRoles.forEach(([role, rs]) => {
      roleAvgs[role] = {};
      DIMS_CFG.forEach((d) => {
        const sum = rs.reduce((a, r) => a + (r[d.storeKey] || 0), 0);
        roleAvgs[role][d.key] = Math.round((sum / rs.length / d.max) * 100);
      });
    });
    DIMS_CFG.forEach((d) => {
      const byRole = validRoles.map(([role]) => ({ role, pct: roleAvgs[role][d.key] }));
      const hi = byRole.reduce((a, b) => (b.pct > a.pct ? b : a));
      const lo = byRole.reduce((a, b) => (b.pct < a.pct ? b : a));
      if (hi.pct - lo.pct >= 25) {
        roleGapsLines.push(
          `${d.label}: ${hi.role} ${hi.pct}% vs ${lo.role} ${lo.pct}% (diferencia: ${hi.pct - lo.pct}pp)`
        );
      }
    });
  }

  // Momentum vs. ciclo anterior
  let momentumText = 'Sin datos de ciclos anteriores';
  if (!isAllCycles) {
    const prevResps = allResps.filter((r) =>
      cicloId ? r.ciclo && !perteneceAlCiclo(r, { id: cicloId, nombre: ciclo }) : r.ciclo && r.ciclo !== ciclo
    );
    if (prevResps.length) {
      const byCycle = {};
      prevResps.forEach((r) => {
        if (r.ciclo) byCycle[r.ciclo] = (byCycle[r.ciclo] || []).concat(r);
      });
      const prevCycles = Object.keys(byCycle);
      const lastPrev = prevCycles[prevCycles.length - 1];
      const prevCycleR = byCycle[lastPrev];
      const prevAvg = Math.round(prevCycleR.reduce((s, r) => s + (r.scoreTotalPct || 0), 0) / prevCycleR.length);
      const delta = totalPct - prevAvg;
      const dir = delta > 2 ? 'mejorando' : delta < -2 ? 'empeorando' : 'estable';
      const dimDeltas = DIMS_CFG.map((d) => {
        const prevDimAvg = prevCycleR.reduce((s, r) => s + (r[d.storeKey] || 0), 0) / prevCycleR.length;
        const prevPct = Math.round((prevDimAvg / d.max) * 100);
        const diff = dimScores[d.key] - prevPct;
        return Math.abs(diff) >= 8 ? `${d.label}: ${diff > 0 ? '+' : ''}${diff}pp` : null;
      }).filter(Boolean);
      momentumText = `${dir} (${delta >= 0 ? '+' : ''}${delta}pp vs ciclo ${lastPrev})`;
      if (dimDeltas.length) momentumText += `. Cambios notables: ${dimDeltas.join(', ')}`;
    }
  }

  // Comentarios por sección con etiqueta de rol
  const commentLines = [];
  SECTIONS_CFG.forEach((sec) => {
    const items = cycleResps
      .map((r) => ({ text: ((r.comments || {})[sec.id] || '').trim(), rol: r.rol || '' }))
      .filter((c) => c.text.length > 0);
    if (items.length) {
      commentLines.push(`### ${sec.title}`);
      items.forEach((c) => commentLines.push(`- [${c.rol}] "${c.text}"`));
    }
  });

  const dimScoresText = DIMS_CFG.map((d) => `- ${d.label}: ${dimScores[d.key]}%`).join('\n');

  const contextoSection =
    contextoCoach && contextoCoach.trim() ? `\n## Contexto adicional del coach\n${contextoCoach.trim()}\n` : '';

  const documentoSection =
    documentoContexto && documentoContexto.trim()
      ? `\n## Documento adjunto (extracto del coach, máx. ~5 páginas)\n${documentoContexto.trim()}\n`
      : '';

  const prompt = `Eres un coach agile experto. Analiza los datos de assessment de madurez Scrum del siguiente equipo y devuelve un JSON estructurado.
${contextoSection}${documentoSection}
## Perfil del equipo
- Antigüedad con Scrum: ${profile.teamAge}
- Tamaño: ${profile.teamSize}
- PO dedicado: ${profile.dedicatedPO}
- Modalidad: ${profile.workMode}
- Respuestas en este ciclo: ${profile.count}

## Scores por dimensión
${dimScoresText}
- Score total: ${totalPct}% — Nivel: ${level}

## Brechas de percepción entre roles (diferencia ≥ 25pp, mínimo 3 resp/rol)
${roleGapsLines.length ? roleGapsLines.join('\n') : 'Sin brechas significativas o datos insuficientes por rol'}

## Momentum
${momentumText}

## Comentarios del equipo por sección
${commentLines.length ? commentLines.join('\n') : 'Sin comentarios en este ciclo'}

---

Devuelve ÚNICAMENTE un JSON válido con esta estructura exacta (sin texto antes ni después, sin bloque markdown):
{
  "narrativa": "2-3 párrafos de análisis integrado. Considera el perfil del equipo, los scores, las brechas y el momentum. Explica qué está pasando en este equipo y por qué.",
  "focusSesion": [
    {"dimension": "key_dimension", "razon": "Por qué esta dimensión es la prioridad", "prioridad": 1}
  ],
  "agendaSesion": "Borrador de agenda de 90 minutos con timing y actividades concretas para la sesión de debrief",
  "sintesisComentarios": {
    "id_seccion": "Síntesis de los comentarios de esa sección (solo incluir secciones con comentarios)"
  },
  "resumenEjecutivo": "1-2 párrafos en lenguaje de negocio para stakeholders, sin jerga técnica de Scrum",
  "alertas": ["Alerta concisa sobre riesgo o regresión importante"],
  "generadoEn": "${new Date().toISOString()}"
}

El campo "dimension" en focusSesion debe ser uno de: eventos, backlog, devteam, transparencia, tecnico, cliente.
Solo con el JSON. Sin explicaciones adicionales.`;

  return { prompt, cycleResps };
}

// ── analyzeTeamWithClaude ─────────────────────────────────────────
// CF callable. Analiza un equipo con Claude y cachea el resultado.
// Input: { teamId, ciclo, cicloId? }   ciclo puede ser null/'Todos' o un nombre de ciclo;
// cicloId (opcional) filtra por id con respaldo por nombre (misma regla que el dominio).
// Output: { data, fromCache, newResponsesCount }
exports.analyzeTeamWithClaude = functions
  .runWith({ secrets: ['ANTHROPIC_API_KEY'], timeoutSeconds: 300, memory: '512MB' })
  .https.onCall(async (data, context) => {
    try {
      const ownerId = context.auth && context.auth.uid;
      const teamId = (data.teamId || '').trim();
      const ciclo = (data.ciclo || '').trim() || null;
      const cicloId = (typeof data.cicloId === 'string' ? data.cicloId : '').trim() || null;
      const contextoCoach = (data.contextoCoach || '').trim() || null;
      const documentoContexto = (data.documentoContexto || '').trim() || null;
      const images = Array.isArray(data.images) ? data.images : null;

      if (cicloId && !ciclo) {
        throw new functions.https.HttpsError('invalid-argument', 'ciclo es requerido cuando se envía cicloId.');
      }
      if (!teamId) {
        throw new functions.https.HttpsError('invalid-argument', 'teamId es requerido.');
      }

      // Verificar pertenencia del equipo a la organización (y suscripción activa)
      const team = await assertTeamInOrg(db, context, teamId, { escribir: true });
      // Se usa el orgId del equipo (un super_admin puede no tener organización propia)
      const orgId = team.orgId;
      if (!validId(orgId)) {
        throw new functions.https.HttpsError('failed-precondition', 'El equipo no tiene organización asignada.');
      }

      // Verificar que la IA está activada
      const wsDoc = await db.collection('workspaces').doc(orgId).get();
      if (!wsDoc.exists || !wsDoc.data().aiEnabled) {
        throw new functions.https.HttpsError('failed-precondition', 'La IA no está activada para este workspace.');
      }

      // Consentimiento vigente de la ORGANIZACIÓN (también si lo ejecuta un super_admin)
      const orgSnap = await db.collection('organizaciones').doc(orgId).get();
      const orgData = orgSnap.exists ? orgSnap.data() : {};
      if (!ia.consentimientoVigente(orgData)) {
        throw new functions.https.HttpsError(
          'failed-precondition',
          'Acepta el consentimiento de uso de IA para continuar.',
          { motivo: 'consentimiento-ia' }
        );
      }
      // Cupo mensual: el super_admin está exento (no consume, sin tope)
      const esSuperAdmin = !!(context.auth && context.auth.token && context.auth.token.superAdmin === true);
      const tope = esSuperAdmin ? null : ia.topeIA(orgData, estadoEfectivo(orgData, Date.now()));

      // Obtener todas las respuestas del equipo
      const respsSnap = await db.collection('respuestas').where('equipoId', '==', teamId).get();
      const allResps = respsSnap.docs.map((d) => d.data());
      const isAllCycles = !ciclo || ciclo === 'Todos';
      const cycleResps = cicloId
        ? allResps.filter((r) => perteneceAlCiclo(r, { id: cicloId, nombre: ciclo }))
        : isAllCycles
          ? allResps
          : allResps.filter((r) => r.ciclo === ciclo);

      if (cycleResps.length < 3) {
        throw new functions.https.HttpsError(
          'failed-precondition',
          'Se necesitan al menos 3 respuestas para el análisis.'
        );
      }

      // Clave de caché: teamId + ciclo (sanitizado para Firestore)
      const cacheKey = claveAnalisisIA(teamId, ciclo);

      // Verificar caché existente
      const cacheRef = db.collection('analisis_ia').doc(cacheKey);
      let nuevasRespuestas = 0;
      const desdeCache = async () => {
        const cacheDoc = await cacheRef.get();
        if (!cacheDoc.exists) return null;
        const cached = cacheDoc.data();
        // Regenera si hay respuestas nuevas o si el coach cambió el contexto
        const decision = ia.decidirCache(cached, cycleResps, contextoCoach);
        nuevasRespuestas = decision.nuevas;
        return decision.usar ? cached : null;
      };

      // Llamar a Claude (solo la llamada: si lanza, no hubo respuesta y el cupo se devuelve)
      const llamar = async () => {
        const built = buildTeamPrompt(teamId, ciclo, allResps, contextoCoach, documentoContexto, cycleResps, cicloId);
        if (!built) {
          throw new functions.https.HttpsError('not-found', 'Sin datos para analizar.');
        }
        const { Anthropic } = require('@anthropic-ai/sdk');
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
          throw new functions.https.HttpsError(
            'internal',
            'API key no configurada. Configura ANTHROPIC_API_KEY en Secret Manager.'
          );
        }
        const anthropic = new Anthropic({ apiKey });
        // Construir contenido del mensaje: texto + imágenes opcionales
        let msgContent;
        if (images && images.length) {
          msgContent = [];
          for (const img of images) {
            const mt = img.mediaType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
            msgContent.push({ type: 'image', source: { type: 'base64', media_type: mt, data: img.data } });
          }
          // Instrucción + prompt después de las imágenes
          msgContent.push({
            type: 'text',
            text: `Se adjuntan ${images.length} imagen${images.length !== 1 ? 'es' : ''} (capturas de gráficos o tablas del equipo). Analízalas e incorpóralas a tu análisis donde sean relevantes.\n\n${built.prompt}`,
          });
        } else {
          msgContent = built.prompt;
        }
        try {
          return await anthropic.messages.create({
            model: 'claude-sonnet-4-6',
            max_tokens: 4096,
            messages: [{ role: 'user', content: msgContent }],
          });
        } catch (e) {
          throw new functions.https.HttpsError('internal', 'Error al procesar la respuesta de IA: ' + e.message);
        }
      };

      // Leer la respuesta: si falla, Claude ya respondió y el cupo NO se devuelve
      const procesar = (message) => {
        try {
          const rawText = message.content[0]?.type === 'text' ? message.content[0].text.trim() : '';
          // Extraer JSON aunque el modelo añada backticks
          const jsonStr = rawText
            .replace(/^```(?:json)?\n?/i, '')
            .replace(/\n?```$/i, '')
            .trim();
          const p = JSON.parse(jsonStr);
          p.generadoEn = new Date().toISOString();
          return p;
        } catch (e) {
          throw new functions.https.HttpsError('internal', 'Error al procesar la respuesta de IA: ' + e.message);
        }
      };

      // Caché (no consume) → cupo (el super_admin no consume) → Claude → lectura
      const res = await ia.ejecutarConCupo(db, { orgId, tope, ahoraMs: Date.now() }, { desdeCache, llamar, procesar });
      const usados = res.usados;
      if (res.fromCache) {
        logger.info('analyzeTeamWithClaude.cacheHit', { ownerId, teamId, ciclo });
        await writeAudit({
          accion: 'ai.analyzed',
          realizadoPor: ownerId,
          detalles: { teamId, ciclo, fromCache: true, newResponsesCount: nuevasRespuestas },
        });
        return { data: res.resultado, fromCache: true, newResponsesCount: nuevasRespuestas, uso: { usados, tope } };
      }
      const parsed = res.resultado;

      // Guardar en caché (admin SDK — sin pasar por reglas)
      if (contextoCoach) parsed.contextoCoach = contextoCoach;
      // orgId/teamId: las reglas dejan leer el análisis a la organización
      parsed.ownerId = ownerId;
      parsed.orgId = orgId;
      parsed.teamId = teamId;
      await cacheRef.set(parsed);

      logger.info('analyzeTeamWithClaude.generated', {
        ownerId,
        orgId,
        teamId,
        ciclo,
        respCount: cycleResps.length,
        hasImages: !!(images && images.length),
        hasDocumento: !!documentoContexto,
      });
      await writeAudit({
        accion: 'ai.analyzed',
        realizadoPor: ownerId,
        detalles: { teamId, ciclo, fromCache: false, respCount: cycleResps.length },
      });

      return { data: parsed, fromCache: false, newResponsesCount: 0, uso: { usados, tope } };
    } catch (e) {
      if (e instanceof functions.https.HttpsError) {
        logger.warn('analyzeTeamWithClaude.httpsError', {
          uid: context.auth && context.auth.uid,
          code: e.code,
          msg: e.message,
        });
        throw e;
      }
      logger.error('analyzeTeamWithClaude.unexpected', {
        uid: context.auth && context.auth.uid,
        error: e.message,
      });
      throw new functions.https.HttpsError('internal', e.message || 'Error inesperado');
    }
  });

// ── activarIA / fijarLimiteIA ─────────────────────────────────────
// activarIA: registra el consentimiento de la org y activa/desactiva la IA (las reglas
// impiden que el cliente cambie aiEnabled). fijarLimiteIA: solo super_admin.
exports.activarIA = functions.https.onCall(async (data, context) => {
  const ctx = await contextoOrg(db, context, { escribir: true });
  const d = data || {};
  if (typeof d.activar !== 'boolean') throw new functions.https.HttpsError('invalid-argument', 'Indica si activar o desactivar.');
  if (!validId(ctx.orgId)) throw new functions.https.HttpsError('failed-precondition', 'No tienes organización.');
  try {
    await ia.activarIA(db, { orgId: ctx.orgId, uid: ctx.uid, activar: d.activar, version: d.versionConsentimiento });
  } catch (e) {
    if (e && e.message === 'version-consentimiento') {
      throw new functions.https.HttpsError('failed-precondition', 'El consentimiento se actualizó. Recarga la página y vuelve a intentarlo.');
    }
    logger.error('activarIA.failed', { uid: ctx.uid, error: e && e.message });
    throw new functions.https.HttpsError('internal', 'Error interno.');
  }
  await writeAudit({ accion: d.activar ? 'ai.activada' : 'ai.desactivada', realizadoPor: ctx.uid, detalles: { orgId: ctx.orgId, version: VERSION_CONSENTIMIENTO_IA } });
  return { ok: true, aiEnabled: d.activar };
});

exports.fijarLimiteIA = functions.https.onCall(async (data, context) => {
  await assertSuperAdmin(context);
  const d = data || {};
  const orgId = d.orgId;
  if (typeof orgId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(orgId)) {
    throw new functions.https.HttpsError('invalid-argument', 'orgId inválido.');
  }
  const orgRef = db.collection('organizaciones').doc(orgId);
  const snap = await orgRef.get();
  if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Organización no encontrada.');
  if (d.iaMensual !== undefined) {
    if (d.iaMensual === null) {
      await orgRef.update({ 'limites.iaMensual': FieldValue.delete() });
    } else if (Number.isInteger(d.iaMensual) && d.iaMensual >= 0 && d.iaMensual <= 10000) {
      await orgRef.set({ limites: { iaMensual: d.iaMensual } }, { merge: true });
    } else {
      throw new functions.https.HttpsError('invalid-argument', 'iaMensual debe ser un entero entre 0 y 10000.');
    }
    await writeAudit({ accion: 'ai.limite', realizadoPor: context.auth.uid, detalles: { orgId, iaMensual: d.iaMensual } });
  }
  const org = (await orgRef.get()).data() || {};
  const ahora = Date.now();
  return { usados: await ia.usoIA(db, orgId, ahora), tope: ia.topeIA(org, estadoEfectivo(org, ahora)) };
});

// ── runSecurityMigration ──────────────────────────────────────────
// Migración única e idempotente (2026-12, plan seguridad urgente). Solo super_admin.
// - respuestas: añade ownerId (del equipo) y corrige puntajes guardados como `eventos`… → `scoreEventos`…
// - planes: añade ownerId (del equipo)
// - analisis_ia: añade ownerId/teamId
// - workspaces.webhookUrl → workspaces_privado/{uid}.webhookUrl
// Ejecutar dos veces debe devolver todos los contadores en 0 la segunda vez.
exports.runSecurityMigration = functions
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .https.onCall(async (data, context) => {
    await assertSuperAdmin(context);
    const { responsePatch, analysisPatch, planPatch, webhookPatch } = require('./lib/migration');
    const counts = { respuestas: 0, planes: 0, analisis: 0, webhooks: 0, huerfanos: 0 };

    let batch = db.batch();
    let pending = 0;
    async function queue(fn) {
      fn(batch);
      pending++;
      if (pending >= 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }

    const teamsSnap = await db.collection('equipos').get();
    const teamOwners = new Map(teamsSnap.docs.map((d) => [d.id, d.data().ownerId]));

    const cfgSnap = await db.collection('configuraciones').get();
    const overridesByOwner = new Map(cfgSnap.docs.map((d) => [d.id, d.data().questionOverrides || {}]));

    const respSnap = await db.collection('respuestas').get();
    for (const d of respSnap.docs) {
      const resp = d.data();
      const owner = teamOwners.get(resp.equipoId);
      if (!resp.ownerId && !owner) counts.huerfanos++;
      const overrides = overridesByOwner.get(resp.ownerId || owner) || {};
      const patch = responsePatch(resp, owner, { sections: SECTIONS_CFG, dims: DIMS_CFG, overrides });
      if (!patch) continue;
      const update = { ...patch.set };
      patch.remove.forEach((k) => (update[k] = FieldValue.delete()));
      await queue((b) => b.update(d.ref, update));
      counts.respuestas++;
    }

    const planSnap = await db.collection('planes').get();
    for (const d of planSnap.docs) {
      const patch = planPatch(d.data(), teamOwners.get(d.data().equipoId));
      if (!patch) continue;
      await queue((b) => b.update(d.ref, patch.set));
      counts.planes++;
    }

    const aiSnap = await db.collection('analisis_ia').get();
    for (const d of aiSnap.docs) {
      const patch = analysisPatch(d.id, d.data(), teamOwners);
      if (!patch) continue;
      await queue((b) => b.update(d.ref, patch.set));
      counts.analisis++;
    }

    const wsSnap = await db.collection('workspaces').get();
    for (const d of wsSnap.docs) {
      const patch = webhookPatch(d.data());
      if (!patch) continue;
      if (patch.privateSet) {
        const privRef = db.collection('workspaces_privado').doc(d.id);
        await queue((b) => b.set(privRef, patch.privateSet, { merge: true }));
      }
      await queue((b) => b.update(d.ref, { webhookUrl: FieldValue.delete() }));
      counts.webhooks++;
    }

    if (pending) await batch.commit();

    logger.info('runSecurityMigration.done', counts);
    await writeAudit({ accion: 'migration.security', realizadoPor: context.auth.uid, detalles: counts });
    return counts;
  });

// ── Publicar al equipo ────────────────────────────────────────────
// La ficha pública portales/{token} solo la escriben las funciones (lib/portal-service).
const portalService = require('./lib/portal-service');
const { mapPortalError } = require('./lib/portal-errors');
const { closedCycleExclusions, planChangeAffectsFicha, changedKeys } = require('./lib/publicacion');

function validId(v) {
  return typeof v === 'string' && v.length > 0 && v.length <= 128;
}

// ── enviarRespuesta ───────────────────────────────────────────────
// Única vía para crear `respuestas` (las reglas lo prohíben a clientes). Anónima + App Check.
const { procesarEnvio, ErrorEnvio } = require('./lib/enviar-respuesta');

exports.enviarRespuesta = functions.runWith({ enforceAppCheck: true }).https.onCall(async (data, context) => {
  const { token, respuesta } = data || {};
  const ip = (context.rawRequest && context.rawRequest.ip) || 'sin-ip';
  try {
    await procesarEnvio(db, { token, respuesta, ip, nowMs: Date.now() });
    return { ok: true };
  } catch (e) {
    if (e instanceof ErrorEnvio) throw new functions.https.HttpsError(e.code, e.message, e.details);
    logger.error('enviarRespuesta.failed', { error: e && e.message });
    throw new functions.https.HttpsError('internal', 'Error interno.');
  }
});

exports.resolverEnlaceEquipo = functions.https.onCall(async (data) => {
  const { workspaceId, equipoId } = data || {};
  const notFound = () => new functions.https.HttpsError('not-found', 'Enlace no válido.');
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  if (!idOk(workspaceId) || !idOk(equipoId)) throw notFound();
  try {
    const snap = await db.collection('equipos').doc(equipoId).get();
    if (!snap.exists) throw notFound();
    const team = snap.data();
    // Enlaces viejos usaban el uid del coach (ownerId) como workspaceId.
    if (!team.activo || !validId(team.orgId) || (team.orgId !== workspaceId && team.ownerId !== workspaceId)) throw notFound();
    const orgSnap = await db.collection('organizaciones').doc(team.orgId).get();
    if (!orgSnap.exists || estadoEfectivo(orgSnap.data(), Date.now()) === 'suspendida') throw notFound();
    // Si la ficha ya existe se devuelve su token sin reconstruirla (endpoint anónimo).
    const existing = await portalService.findFicha(db, equipoId);
    const token = existing ? existing.id : await portalService.ensurePortal(db, equipoId);
    if (!token) throw notFound();
    return { token };
  } catch (e) {
    if (e instanceof functions.https.HttpsError) throw e;
    if (e && e.code === 'equipo-no-existe') throw notFound();
    logger.error('resolverEnlaceEquipo.failed', { equipoId, error: e && e.message });
    throw new functions.https.HttpsError('internal', 'Error interno.');
  }
});

exports.publicarEquipo = functions.https.onCall(async (data, context) => {
  const { teamId, cicloId } = data || {};
  await assertTeamInOrg(db, context, teamId, { escribir: true });
  if (!validId(cicloId)) throw new functions.https.HttpsError('invalid-argument', 'Ciclo inválido.');
  try {
    const { participantes } = await portalService.publish(db, { teamId, cicloId, uid: context.auth.uid });
    await writeAudit({
      accion: 'equipo.publicado',
      realizadoPor: context.auth.uid,
      detalles: { teamId, cicloId, participantes },
    });
    return { participantes };
  } catch (e) {
    throw mapPortalError(e, { fn: 'publicarEquipo', teamId, cicloId });
  }
});

exports.despublicarEquipo = functions.https.onCall(async (data, context) => {
  const { teamId, cicloId } = data || {};
  await assertTeamInOrg(db, context, teamId, { escribir: true });
  if (!validId(cicloId)) throw new functions.https.HttpsError('invalid-argument', 'Ciclo inválido.');
  try {
    await portalService.unpublish(db, { teamId, cicloId });
    await writeAudit({
      accion: 'equipo.despublicado',
      realizadoPor: context.auth.uid,
      detalles: { teamId, cicloId },
    });
    return { ok: true };
  } catch (e) {
    throw mapPortalError(e, { fn: 'despublicarEquipo', teamId, cicloId });
  }
});

exports.regenerarEnlaceEquipo = functions.https.onCall(async (data, context) => {
  const { teamId } = data || {};
  await assertTeamInOrg(db, context, teamId, { escribir: true });
  try {
    const token = await portalService.regenerate(db, teamId);
    await writeAudit({ accion: 'equipo.enlace_regenerado', realizadoPor: context.auth.uid, detalles: { teamId } });
    return { token };
  } catch (e) {
    throw mapPortalError(e, { fn: 'regenerarEnlaceEquipo', teamId });
  }
});

// Migración única e idempotente de fichas públicas. Solo super_admin.
exports.migrarPublicaciones = functions
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .https.onCall(async (data, context) => {
    await assertSuperAdmin(context);
    try {
      const counts = await portalService.migrateAll(db);
      logger.info('migrarPublicaciones.done', counts);
      await writeAudit({ accion: 'migration.publicaciones', realizadoPor: context.auth.uid, detalles: counts });
      return counts;
    } catch (e) {
      throw mapPortalError(e, { fn: 'migrarPublicaciones' });
    }
  });

// Migración única e idempotente a organizaciones + claims. Solo super_admin (por usuarios.role).
exports.migrarOrganizaciones = functions
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .https.onCall(async (data, context) => {
    await assertSuperAdmin(context);
    try {
      const { migrarOrganizaciones } = require('./lib/migrar-organizaciones');
      const counts = await migrarOrganizaciones(db, auth, { portalService, logger });
      logger.info('migrarOrganizaciones.done', counts);
      await writeAudit({ accion: 'migration.organizaciones', realizadoPor: context.auth.uid, detalles: counts });
      return counts;
    } catch (e) {
      throw mapPortalError(e, { fn: 'migrarOrganizaciones' });
    }
  });

// Migración única e idempotente: marca `registro: 'admin'` y verifica el email de coaches existentes.
exports.migrarVerificacion = functions
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .https.onCall(async (data, context) => {
    await assertSuperAdmin(context);
    try {
      const { migrarVerificacion } = require('./lib/migrar-verificacion');
      const counts = await migrarVerificacion(db, auth);
      logger.info('migrarVerificacion.done', counts);
      await writeAudit({ accion: 'migration.verificacion', realizadoPor: context.auth.uid, detalles: counts });
      return counts;
    } catch (e) {
      throw mapPortalError(e, { fn: 'migrarVerificacion' });
    }
  });

// Asegura y reconstruye la ficha de cada equipo; el fallo de uno no bloquea a los demás.
// Con opts.orgId no hace nada si la org está en eliminación o ya no existe (la purga no debe
// ver fichas recreadas por los triggers que dispara al borrar).
async function ensureTeams(teamIds, origen, opts = {}) {
  const { orgId, ...portalOpts } = opts;
  if (orgId && (await orgEnEliminacion(db, orgId))) return;
  const results = await Promise.allSettled(
    teamIds.map(async (id) => {
      try {
        await portalService.ensurePortal(db, id, portalOpts);
      } catch (e) {
        if (e && e.code === 'equipo-no-existe') return;
        throw e;
      }
    })
  );
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      logger.error(`${origen}.failed`, { teamId: teamIds[i], error: r.reason && r.reason.message });
    }
  });
}

async function teamIdsOfOrg(orgId) {
  const snap = await db.collection('equipos').where('orgId', '==', orgId).get();
  return snap.docs.map((d) => d.id);
}

exports.onEquipoWrite = functions.firestore.document('equipos/{id}').onWrite(async (change, context) => {
  const id = context.params.id;
  if (!change.after.exists) {
    try {
      const snap = await db.collection('portales').where('teamId', '==', id).get();
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
      await db.collection('portalIndex').doc(id).delete();
    } catch (e) {
      logger.error('onEquipoWrite.deleteFailed', { teamId: id, error: e.message });
    }
    return null;
  }
  const orgId = change.after.data().orgId;
  try {
    await ensureTeams([id], 'onEquipoWrite', validId(orgId) ? { orgId } : {});
  } catch (e) {
    logger.error('onEquipoWrite.failed', { teamId: id, error: e.message });
  }
  return null;
});

exports.onCicloWrite = functions.firestore.document('ciclos/{id}').onWrite(async (change, context) => {
  const after = change.after.exists ? change.after.data() : null;
  const before = change.before.exists ? change.before.data() : null;
  const orgId = (after && after.orgId) || (before && before.orgId);
  if (!orgId) return null;
  // Si este cambio cierra el ciclo, la migración perezosa de fichas legadas no debe publicarlo.
  const excludeFromMigration = closedCycleExclusions(context.params.id, before, after);
  try {
    if (await orgEnEliminacion(db, orgId)) return null;
    await ensureTeams(await teamIdsOfOrg(orgId), 'onCicloWrite', { excludeFromMigration, orgId });
  } catch (e) {
    logger.error('onCicloWrite.failed', { orgId, error: e.message });
  }
  return null;
});

const WORKSPACE_PORTAL_FIELDS = [
  'briefingTexto',
  'aiEnabled',
  'teamHealthEnabled',
  'guidanceText',
  'anonymityMode',
  'assessmentCadenceWeeks',
  'marca',
  'logoUrl',
  'colorAcento',
];

exports.onWorkspaceWrite = functions.firestore.document('workspaces/{uid}').onWrite(async (change, context) => {
  const after = change.after.exists ? change.after.data() : {};
  const before = change.before.exists ? change.before.data() : {};
  const changed = WORKSPACE_PORTAL_FIELDS.some((k) => (before[k] ?? null) !== (after[k] ?? null));
  if (!changed) return null;
  const orgId = context.params.uid;
  try {
    if (await orgEnEliminacion(db, orgId)) return null;
    await ensureTeams(await teamIdsOfOrg(orgId), 'onWorkspaceWrite', { orgId });
  } catch (e) {
    logger.error('onWorkspaceWrite.failed', { orgId: context.params.uid, error: e.message });
  }
  return null;
});

// Preguntas personalizadas / overrides de la org: viajan en la ficha para la encuesta pública.
exports.onConfiguracionWrite = functions.firestore.document('configuraciones/{orgId}').onWrite(async (change, context) => {
  const after = change.after.exists ? change.after.data() : {};
  const before = change.before.exists ? change.before.data() : {};
  if (!changedKeys(before, after).some((k) => k === 'questionOverrides' || k === 'customQuestions')) return null;
  const orgId = context.params.orgId;
  try {
    if (await orgEnEliminacion(db, orgId)) return null;
    await ensureTeams(await teamIdsOfOrg(orgId), 'onConfiguracionWrite', { orgId });
  } catch (e) {
    logger.error('onConfiguracionWrite.failed', { orgId: context.params.orgId, error: e.message });
  }
  return null;
});

// La suscripción define la disponibilidad de la encuesta: se reconstruye solo si cambió estado o venceEn.
function suscripcionKey(org) {
  const s = (org && org.suscripcion) || {};
  const v = s.venceEn;
  const ms = v == null ? null : typeof v.toMillis === 'function' ? v.toMillis() : v;
  return `${s.estado || ''}|${ms}`;
}

exports.onOrganizacionWrite = functions.firestore.document('organizaciones/{orgId}').onWrite(async (change, context) => {
  const after = change.after.exists ? change.after.data() : null;
  const before = change.before.exists ? change.before.data() : null;
  if (suscripcionKey(before) === suscripcionKey(after)) return null;
  const orgId = context.params.orgId;
  try {
    // Al pedir la eliminación no se reconstruyen las fichas: las reglas y enviarRespuesta ya las
    // dan por no disponibles (org suspendida). Al borrar la org (fin de la purga) tampoco.
    if (await orgEnEliminacion(db, orgId)) return null;
    await ensureTeams(await teamIdsOfOrg(orgId), 'onOrganizacionWrite', { orgId });
  } catch (e) {
    logger.error('onOrganizacionWrite.failed', { orgId: context.params.orgId, error: e.message });
  }
  return null;
});

exports.onPlanWrite = functions.firestore.document('planes/{id}').onWrite(async (change, context) => {
  const planId = context.params.id;
  const after = change.after.exists ? change.after.data() : null;
  const before = change.before.exists ? change.before.data() : null;
  // Si el plan cambió de equipo, también se reconstruye el anterior.
  const ids = new Set();
  if (after && after.equipoId) ids.add(after.equipoId);
  if (before && before.equipoId) ids.add(before.equipoId);
  // orgId del plan; si falta (plan legado), el del equipo. Sin org conocida se sigue como antes.
  let orgId = (after && after.orgId) || (before && before.orgId) || null;
  try {
    if (!validId(orgId)) {
      const eqId = [...ids].find(validId);
      const t = eqId ? await db.collection('equipos').doc(eqId).get() : null;
      orgId = t && t.exists ? t.data().orgId : null;
    }
    if (validId(orgId) && (await orgEnEliminacion(db, orgId))) return null;
  } catch (e) {
    logger.error('onPlanWrite.orgFailed', { planId, error: e.message });
    return null;
  }
  // Primero se asegura la ficha (si faltaba) y luego se sincroniza el token del plan.
  // Si solo cambiaron portalToken/updatedAt (no forman parte de ficha.plans) no se reconstruye.
  if (planChangeAffectsFicha(before, after)) {
    await ensureTeams([...ids], 'onPlanWrite', validId(orgId) ? { orgId } : {});
  }
  if (after) {
    try {
      // Solo escribe en planes si el token difiere, así no entra en bucle.
      await portalService.syncPlanToken(db, planId, after);
    } catch (e) {
      logger.error('onPlanWrite.syncFailed', { planId, error: e.message });
    }
  }
  return null;
});
