'use strict';
// Orquestación de enviarRespuesta: valida enlace/estado, recalcula en servidor, limita y escribe.
const { FieldValue } = require('firebase-admin/firestore');
const { estadoEfectivo, esEscribible } = require('./suscripcion');
const { validarYConstruir, RespuestaInvalida } = require('./respuesta');
const limites = require('./limites');

class ErrorEnvio extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'ErrorEnvio';
    this.code = code;
    this.details = details;
  }
}

const noEncontrado = () => new ErrorEnvio('not-found', 'Enlace no válido.');
const noDisponible = (motivo) =>
  new ErrorEnvio('failed-precondition', 'La encuesta no está disponible en este momento.', { motivo });

const tokenValido = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(t);

async function leer(db, col, id) {
  const s = await db.collection(col).doc(id).get();
  return s.exists ? s.data() : null;
}

async function procesarEnvio(db, { token, respuesta, ip, nowMs, consumir = limites.consumir }) {
  if (!tokenValido(token)) throw noEncontrado();
  const ficha = await leer(db, 'portales', token);
  if (!ficha || !ficha.teamId || !ficha.orgId) throw noEncontrado();

  const team = await leer(db, 'equipos', ficha.teamId);
  if (!team || team.orgId !== ficha.orgId) throw noEncontrado();

  const org = await leer(db, 'organizaciones', ficha.orgId);
  const estado = estadoEfectivo(org, nowMs == null ? Date.now() : nowMs);
  if (estado === 'suspendida') throw noEncontrado();
  if (!esEscribible(estado)) throw noDisponible('org-no-activa');
  if (!team.activo) throw noDisponible('equipo-inactivo');

  const abierto = ficha.encuesta && ficha.encuesta.cicloAbierto;
  if (!abierto || !abierto.id) throw noDisponible('sin-ciclo');
  const ciclo = await leer(db, 'ciclos', abierto.id);
  if (!ciclo || !ciclo.activo || ciclo.orgId !== ficha.orgId) throw noDisponible('sin-ciclo');

  // Config fresca de la org: no se confía en la copia de la ficha.
  const ws = (await leer(db, 'workspaces', ficha.orgId)) || {};
  const cfg = (await leer(db, 'configuraciones', ficha.orgId)) || {};

  let doc;
  try {
    ({ doc } = validarYConstruir(respuesta, {
      teamId: ficha.teamId,
      teamName: team.nombre || ficha.teamName || '',
      orgId: ficha.orgId,
      ownerId: team.ownerId || ficha.ownerId,
      ciclo: { id: abierto.id, nombre: ciclo.nombre || abierto.nombre },
      overrides: cfg.questionOverrides || {},
      customQuestions: cfg.customQuestions || {},
      healthEnabled: !!ws.teamHealthEnabled,
    }));
  } catch (e) {
    if (e instanceof RespuestaInvalida) throw new ErrorEnvio('invalid-argument', 'Respuesta inválida.');
    throw e;
  }

  const exceso = () => new ErrorEnvio('resource-exhausted', 'Demasiados envíos. Inténtalo más tarde.');
  if (!(await consumir(db, limites.claveIp(ip || 'sin-ip', token), limites.LIMITE_IP_HORA, limites.HORA_MS))) throw exceso();
  if (!(await consumir(db, limites.claveFicha(token, abierto.id), limites.LIMITE_FICHA_CICLO, null))) throw exceso();

  const ref = await db.collection('respuestas').add({ ...doc, fecha: FieldValue.serverTimestamp() });
  return { id: ref.id };
}

module.exports = { procesarEnvio, ErrorEnvio };
