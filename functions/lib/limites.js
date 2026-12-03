'use strict';
// Límites de envío (anti-abuso) sobre limites/{clave}. Solo el Admin SDK escribe ahí.
const crypto = require('crypto');

const LIMITE_IP_HORA = 20;
const LIMITE_FICHA_CICLO = 300;
const HORA_MS = 3600 * 1000;

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const claveIp = (ip, token) => `ip_${sha(`${ip}:${token}`).slice(0, 32)}`;
const claveFicha = (token, cicloId) => `ficha_${token}_${cicloId}`;
// Cupo mensual de IA por organización (mes UTC).
const claveIA = (orgId, fecha) => {
  const f = fecha instanceof Date ? fecha : new Date(fecha);
  return `ia_${orgId}_${f.getUTCFullYear()}${String(f.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Cuenta un uso. Devuelve false si se excede `maximo` (ventanaMs null = sin ventana). */
async function consumir(db, clave, maximo, ventanaMs) {
  const ref = db.collection('limites').doc(clave);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const ahora = Date.now();
    let { n, desde } = snap.exists ? snap.data() : { n: 0, desde: ahora };
    if (ventanaMs != null && ahora - desde >= ventanaMs) {
      n = 0;
      desde = ahora;
    }
    if (n >= maximo) return false;
    tx.set(ref, { n: n + 1, desde });
    return true;
  });
}

module.exports = { LIMITE_IP_HORA, LIMITE_FICHA_CICLO, HORA_MS, claveIp, claveFicha, claveIA, consumir };
