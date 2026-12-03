'use strict';
// Eliminación de cuenta con gracia de 30 días: reutiliza el estado 'suspendida'.
const { FieldValue } = require('firebase-admin/firestore');
const { estadoEfectivo } = require('./suscripcion');
const { DIAS_GRACIA, REAUTH_MAX_SEG, diasEnMs } = require('../legal-config.cjs');

const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;

const eliminacionPendiente = (org) => !!(org && org.eliminacion);

// No usa contextoOrg({escribir:true}): debe poder borrarse una cuenta vencida o con email sin verificar.
async function solicitarEliminacion(db, { uid, token, ahoraMs }) {
  const t = token || {};
  if (t.superAdmin) throw new Error('super-admin');
  if (!validId(uid) || !validId(t.orgId)) throw new Error('sin-permiso');
  const orgId = t.orgId;
  if (!(typeof t.auth_time === 'number') || ahoraMs / 1000 - t.auth_time > REAUTH_MAX_SEG) throw new Error('reauth');

  return db.runTransaction(async (tx) => {
    const orgRef = db.collection('organizaciones').doc(orgId);
    const mSnap = await tx.get(orgRef.collection('miembros').doc(uid));
    if (!mSnap.exists || mSnap.data().rol !== 'dueno') throw new Error('sin-permiso');
    const oSnap = await tx.get(orgRef);
    if (!oSnap.exists) throw new Error('sin-permiso');
    const org = oSnap.data();
    if (eliminacionPendiente(org)) throw new Error('ya-solicitada');
    if (estadoEfectivo(org, ahoraMs) === 'suspendida') throw new Error('suspendida');

    const borrarEn = ahoraMs + diasEnMs(DIAS_GRACIA);
    tx.update(orgRef, {
      eliminacion: { solicitadaEn: ahoraMs, borrarEn, solicitadaPor: uid, estadoPrevio: { ...org.suscripcion } },
      suscripcion: { ...org.suscripcion, estado: 'suspendida', actualizadoPor: uid },
    });
    return { orgId, borrarEn };
  });
}

async function restaurarCuenta(db, { orgId, por, ahoraMs = Date.now() }) {
  if (!validId(orgId)) throw new Error('sin-eliminacion');
  await db.runTransaction(async (tx) => {
    const orgRef = db.collection('organizaciones').doc(orgId);
    const snap = await tx.get(orgRef);
    const org = snap.exists ? snap.data() : null;
    if (!eliminacionPendiente(org)) throw new Error('sin-eliminacion');
    if (org.eliminacion.purga || org.eliminacion.borrarEn <= ahoraMs) throw new Error('purga-iniciada');
    tx.update(orgRef, {
      suscripcion: { ...org.eliminacion.estadoPrevio, actualizadoEn: FieldValue.serverTimestamp(), actualizadoPor: por },
      eliminacion: FieldValue.delete(),
    });
  });
}

module.exports = { solicitarEliminacion, restaurarCuenta, eliminacionPendiente };
