'use strict';
// Consentimiento de IA y cupo mensual de análisis por organización.
const { FieldValue } = require('firebase-admin/firestore');
const { VERSION_CONSENTIMIENTO_IA, topeIAPorDefecto } = require('../legal-config.cjs');
const { claveIA } = require('./limites');

// null = sin tope (solo super_admin: el llamador pasa estado = null).
function topeIA(org, estado) {
  const v = org && org.limites && org.limites.iaMensual;
  if (typeof v === 'number' && v >= 0) return v;
  if (estado == null) return null;
  return topeIAPorDefecto(estado);
}

function consentimientoVigente(org) {
  return !!(org && org.iaConsentimiento && org.iaConsentimiento.version === VERSION_CONSENTIMIENTO_IA);
}

const refCupo = (db, orgId, ahoraMs) => db.collection('limites').doc(claveIA(orgId, new Date(ahoraMs)));

async function consumirCupoIA(db, orgId, tope, ahoraMs) {
  const ref = refCupo(db, orgId, ahoraMs);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const n = snap.exists ? snap.data().n || 0 : 0;
    if (n >= tope) return { ok: false, usados: n };
    tx.set(ref, { n: n + 1, desde: ahoraMs });
    return { ok: true, usados: n + 1 };
  });
}

async function devolverCupoIA(db, orgId, ahoraMs) {
  const ref = refCupo(db, orgId, ahoraMs);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const n = snap.exists ? snap.data().n || 0 : 0;
    if (n > 0) tx.set(ref, { n: n - 1, desde: snap.data().desde || ahoraMs });
  });
}

async function usoIA(db, orgId, ahoraMs) {
  const snap = await refCupo(db, orgId, ahoraMs).get();
  return snap.exists ? snap.data().n || 0 : 0;
}

async function activarIA(db, { orgId, uid, activar, version }) {
  const batch = db.batch();
  if (activar) {
    if (version !== VERSION_CONSENTIMIENTO_IA) throw new Error('version-consentimiento');
    batch.set(
      db.collection('organizaciones').doc(orgId),
      { iaConsentimiento: { version, aceptadoEn: FieldValue.serverTimestamp(), uid } },
      { merge: true }
    );
  }
  batch.set(db.collection('workspaces').doc(orgId), { aiEnabled: !!activar }, { merge: true });
  await batch.commit();
}

module.exports = { topeIA, consentimientoVigente, consumirCupoIA, devolverCupoIA, usoIA, activarIA };
