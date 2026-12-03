// Réplica para el navegador de functions/lib/suscripcion.js (CommonJS, usa firebase-admin).
// tests/suscripcion-ui.test.js ejecuta la misma tabla de casos contra ambas.
const ESTADOS = ['activa', 'prueba', 'vencida', 'suspendida'];

function aMillis(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  return null;
}

export function estadoEfectivo(org, nowMs) {
  const s = org && org.suscripcion;
  if (!s) return 'suspendida';
  if (s.estado === 'suspendida') return 'suspendida';
  const vence = aMillis(s.venceEn);
  if (vence != null && vence <= nowMs) return 'vencida';
  return ESTADOS.includes(s.estado) ? s.estado : 'suspendida';
}

export const esEscribible = (estado) => estado === 'activa' || estado === 'prueba';
export const esLegible = (estado) => estado !== 'suspendida';
