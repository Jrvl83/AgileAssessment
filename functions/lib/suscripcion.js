'use strict';

const { FieldValue } = require('firebase-admin/firestore');

const ESTADOS = ['activa', 'prueba', 'vencida', 'suspendida'];
const ORIGENES = ['manual', 'apple', 'google'];

function aMillis(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  return null;
}

function estadoEfectivo(org, nowMs) {
  const s = org && org.suscripcion;
  if (!s) return 'suspendida';
  if (s.estado === 'suspendida') return 'suspendida';
  const vence = aMillis(s.venceEn);
  if (vence != null && vence <= nowMs) return 'vencida';
  return ESTADOS.includes(s.estado) ? s.estado : 'suspendida';
}

const esEscribible = (estado) => estado === 'activa' || estado === 'prueba';
const esLegible = (estado) => estado !== 'suspendida';

function nuevaSuscripcion({ estado, venceEn = null, origen = 'manual', por }) {
  if (!ESTADOS.includes(estado)) throw new Error('estado-invalido');
  if (estado === 'prueba' && venceEn == null) throw new Error('vence-requerido');
  if (!ORIGENES.includes(origen)) throw new Error('origen-invalido');
  if (typeof por !== 'string' || !por) throw new Error('por-requerido');
  return { estado, venceEn, origen, por, actualizadoEn: FieldValue.serverTimestamp() };
}

module.exports = { ESTADOS, ORIGENES, estadoEfectivo, esEscribible, esLegible, nuevaSuscripcion };
