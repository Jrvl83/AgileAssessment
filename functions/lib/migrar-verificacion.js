'use strict';
// Migración única e idempotente: los coaches creados por el admin antes de 2b pasan a
// `registro: 'admin'` y, si ya iniciaron sesión alguna vez, se les verifica el email.
// Solo cuenta como coach previo: role 'admin', orgId válido, sin `aceptaciones` y sin
// `registro`. Cualquier otro documento (registro propio, super_admin, a medio crear) se salta.
// Primero se verifica y al final se marca `registro`, para que un fallo parcial se reintente.
const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;

function esCoachPrevio(u) {
  return u.role === 'admin' && validId(u.orgId) && u.aceptaciones === undefined && !u.registro;
}

async function migrarVerificacion(db, auth) {
  const counts = { marcadosRegistro: 0, verificados: 0, sinLogin: 0 };
  const snap = await db.collection('usuarios').get();
  for (const doc of snap.docs) {
    const u = doc.data() || {};
    if (!esCoachPrevio(u)) continue;
    let rec;
    try {
      rec = await auth.getUser(doc.id);
    } catch (e) {
      if (e && e.code === 'auth/user-not-found') continue;
      throw e;
    }
    const logueo = !!(rec.metadata && rec.metadata.lastSignInTime);
    if (!logueo) counts.sinLogin++;
    else if (!rec.emailVerified) {
      await auth.updateUser(doc.id, { emailVerified: true });
      counts.verificados++;
    }
    await doc.ref.set({ registro: 'admin' }, { merge: true });
    counts.marcadosRegistro++;
  }
  return counts;
}

module.exports = { migrarVerificacion };
