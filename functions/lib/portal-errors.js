'use strict';
// Traduce errores del servicio de fichas a HttpsError para los callables.
const functions = require('firebase-functions/v1');
const logger = require('firebase-functions/logger');

function mapPortalError(e, ctx) {
  if (e instanceof functions.https.HttpsError) return e;
  if (e && e.code === 'sin-respuestas') {
    return new functions.https.HttpsError('failed-precondition', 'Este equipo no tiene respuestas en ese ciclo');
  }
  if (e && e.code === 'equipo-sin-org') {
    return new functions.https.HttpsError('failed-precondition', 'El equipo no tiene organización asignada.');
  }
  if (e && (e.code === 'ciclo-no-existe' || e.code === 'equipo-no-existe')) {
    return new functions.https.HttpsError('not-found', 'No encontrado.');
  }
  logger.error('portal.unexpected', { ...ctx, error: e && e.message });
  return new functions.https.HttpsError('internal', 'Error interno.');
}

module.exports = { mapPortalError };
