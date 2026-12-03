'use strict';
// Migración única e idempotente: los coaches creados por el admin (sin `registro`) pasan a
// `registro: 'admin'` y, si ya iniciaron sesión alguna vez, se les verifica el email.
// Primero se verifica y al final se marca `registro`, para que un fallo parcial se reintente.
async function migrarVerificacion(db, auth) {
  const counts = { marcadosRegistro: 0, verificados: 0, sinLogin: 0 };
  const snap = await db.collection('usuarios').get();
  for (const doc of snap.docs) {
    const u = doc.data() || {};
    if (u.role === 'super_admin' || u.registro) continue;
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
