'use strict';
// Registro propio de coaches: crea usuario, organización en prueba y membresía.
const { FieldValue } = require('firebase-admin/firestore');
const { crearOrganizacion } = require('./org');
const {
  VERSION_TERMINOS, VERSION_PRIVACIDAD, DIAS_PRUEBA, diasEnMs, legalesVigentes,
} = require('../legal-config.cjs');

const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;

function nombreLimpio(nombre) {
  if (typeof nombre !== 'string') throw new Error('nombre-invalido');
  const n = nombre.trim();
  if (n.length < 1 || n.length > 80 || /[\u0000-\u001F\u007F]/.test(n)) throw new Error('nombre-invalido');
  return n;
}

function verificarVersiones(versionTerminos, versionPrivacidad) {
  if (versionTerminos !== VERSION_TERMINOS || versionPrivacidad !== VERSION_PRIVACIDAD) throw new Error('version-legal');
}

function aceptaciones() {
  const en = FieldValue.serverTimestamp();
  return {
    terminos: { version: VERSION_TERMINOS, en },
    privacidad: { version: VERSION_PRIVACIDAD, en },
  };
}

// Idempotente y seguro ante llamadas concurrentes: existencia y escrituras en una transacción.
async function registrarCuenta(db, { uid, email, nombre, versionTerminos, versionPrivacidad, ahoraMs }) {
  const n = nombreLimpio(nombre);
  verificarVersiones(versionTerminos, versionPrivacidad);
  if (typeof email !== 'string' || !email) throw new Error('email-requerido');
  if (!validId(uid)) throw new Error('uid-invalido');

  return db.runTransaction(async (tx) => {
    const uRef = db.collection('usuarios').doc(uid);
    const uSnap = await tx.get(uRef);
    const u = uSnap.exists ? uSnap.data() : null;
    if (u && u.role === 'super_admin') throw new Error('cuenta-existente');
    if (u && validId(u.orgId)) return { orgId: u.orgId, creada: false };

    const orgId = db.collection('organizaciones').doc().id;
    await crearOrganizacion(db, {
      orgId, nombre: n, uid, email, por: 'sistema',
      estado: 'prueba', venceEn: ahoraMs + diasEnMs(DIAS_PRUEBA),
    }, { batch: tx });
    const datos = { orgId, aceptaciones: aceptaciones() };
    if (!u) {
      Object.assign(datos, {
        email, nombre: n, role: 'admin', activo: true, registro: 'propio', creadoEn: FieldValue.serverTimestamp(),
      });
    } else {
      // Usuario preexistente sin org: conserva role/activo/creadoEn; completa lo que falte.
      // Queda como registro propio para que la migración de verificación no lo trate como legado.
      if (!u.email) datos.email = email;
      if (!u.nombre) datos.nombre = n;
      if (!u.role) datos.role = 'admin';
      if (typeof u.activo !== 'boolean') datos.activo = true;
      if (!u.registro) datos.registro = 'propio';
    }
    tx.set(uRef, datos, { merge: true });
    return { orgId, creada: true };
  });
}

// Solo actualiza un usuario que ya existe con organización (o super_admin); nunca crea el
// documento: un usuario sin org debe pasar por registrarCuenta.
async function aceptarLegales(db, { uid, versionTerminos, versionPrivacidad }) {
  verificarVersiones(versionTerminos, versionPrivacidad);
  if (!validId(uid)) throw new Error('uid-invalido');
  const uRef = db.collection('usuarios').doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(uRef);
    const u = snap.exists ? snap.data() : null;
    if (!u || (u.role !== 'super_admin' && !validId(u.orgId))) throw new Error('sin-organizacion');
    tx.update(uRef, { aceptaciones: aceptaciones() });
  });
}

module.exports = { registrarCuenta, aceptarLegales, legalesVigentes };
