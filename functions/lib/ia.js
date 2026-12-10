'use strict';
// Consentimiento de IA y cupo mensual de análisis por organización.
const functions = require('firebase-functions/v1');
const { FieldValue } = require('firebase-admin/firestore');
const { VERSION_CONSENTIMIENTO_IA, topeIAPorDefecto, respuestasNuevasDesde } = require('../domain');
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

// Decide si el análisis guardado sirve: no hay caché, hay respuestas posteriores a su
// generación, o el coach cambió el contexto (uno vacío no invalida).
function decidirCache(cached, respsCiclo, contextoCoach) {
  if (!cached || !cached.generadoEn) return { usar: false, nuevas: 0 };
  const nuevas = respuestasNuevasDesde(respsCiclo, cached.generadoEn);
  const contextoCambio = !!contextoCoach && contextoCoach !== cached.contextoCoach;
  return { usar: nuevas === 0 && !contextoCambio, nuevas };
}

// Orquesta caché, cupo y llamada a Claude:
// - un acierto de caché no consume cupo;
// - si la llamada falla sin respuesta (excepción de la API), el cupo se devuelve;
// - si Claude respondió (y cobró), el cupo queda consumido aunque la respuesta no se pueda
//   leer: si no, una respuesta ilegible forzada permitiría gasto ilimitado.
// tope null = sin tope (super_admin): no consume.
async function ejecutarConCupo(db, { orgId, tope, ahoraMs }, { desdeCache, llamar, procesar }) {
  const cache = desdeCache ? await desdeCache() : null;
  if (cache != null) return { resultado: cache, fromCache: true, usados: await usoIA(db, orgId, ahoraMs) };

  let usados;
  if (tope === null) {
    usados = await usoIA(db, orgId, ahoraMs);
  } else {
    const cupo = await consumirCupoIA(db, orgId, tope, ahoraMs);
    if (!cupo.ok) {
      throw new functions.https.HttpsError('resource-exhausted', `Alcanzaste el límite de ${tope} análisis este mes.`, { tope });
    }
    usados = cupo.usados;
  }

  let respuesta;
  try {
    respuesta = await llamar();
  } catch (e) {
    if (tope !== null) {
      try {
        await devolverCupoIA(db, orgId, ahoraMs);
      } catch (re) {
        functions.logger.error('ia.devolverCupo.failed', { orgId, error: re && re.message });
      }
    }
    throw e;
  }
  const resultado = procesar ? await procesar(respuesta) : respuesta;
  return { resultado, fromCache: false, usados };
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

module.exports = { topeIA, consentimientoVigente, consumirCupoIA, devolverCupoIA, usoIA, ejecutarConCupo, activarIA, decidirCache };
