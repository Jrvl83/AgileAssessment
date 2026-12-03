'use strict';
// Borrado real de las cuentas cuya gracia de eliminación venció (lo llama purgarCuentasEliminadas).
// Idempotente y reanudable: la org se borra al final, así que si algo falla la siguiente ejecución
// la vuelve a encontrar y continúa. Los documentos sin orgId (huérfanos antiguos) no se tocan.
const { FieldPath } = require('firebase-admin/firestore');
const { eliminacionPendiente } = require('./eliminacion');

const LOTE = 400;
const IN_MAX = 10;
const COLS_POR_ORG = ['ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes'];
const ANONIMO = '[eliminado]';

const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trozos = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

/** true si la org no existe o tiene una eliminación pendiente: los triggers de fichas no deben actuar. */
async function orgEnEliminacion(db, orgId) {
  const snap = await db.collection('organizaciones').doc(orgId).get();
  return !snap.exists || eliminacionPendiente(snap.data());
}

/** Ids de las orgs cuya fecha de borrado (ms) ya pasó. */
async function orgsAPurgar(db, ahoraMs) {
  const snap = await db.collection('organizaciones').where('eliminacion.borrarEn', '<=', ahoraMs).get();
  return snap.docs.map((d) => d.id);
}

// Borra refs únicos (por ruta) en lotes de LOTE. Devuelve cuántos borró.
async function borrar(db, refs) {
  const unicos = [...new Map(refs.map((r) => [r.path, r])).values()];
  for (const parte of trozos(unicos, LOTE)) {
    const batch = db.batch();
    parte.forEach((r) => batch.delete(r));
    await batch.commit();
  }
  return unicos.length;
}

async function docsDe(query) {
  return (await query.get()).docs;
}

async function existentes(refs) {
  const snaps = await Promise.all(refs.map((r) => r.get()));
  return snaps.filter((s) => s.exists);
}

// Consulta `field in values` en trozos; devuelve los docs sin repetir.
async function docsIn(col, field, values) {
  const out = new Map();
  for (const parte of trozos([...values], IN_MAX)) {
    (await docsDe(col.where(field, 'in', parte))).forEach((d) => out.set(d.ref.path, d));
  }
  return [...out.values()];
}

async function porPrefijo(db, col, prefijo) {
  const id = FieldPath.documentId();
  return docsDe(db.collection(col).where(id, '>=', prefijo).where(id, '<', prefijo + ''));
}

/**
 * Borra todo lo de la org en orden fijo; la org, al final. Lanza si la org existe sin eliminación
 * pendiente o con borrarEn futuro (p. ej. se restauró entre la consulta y la purga).
 * Devuelve { docs }: documentos borrados en esta llamada (las anonimizaciones de auditLog no cuentan).
 */
async function purgarOrg(db, auth, orgId, { log = () => {}, ahoraMs = Date.now() } = {}) {
  if (!validId(orgId)) throw new Error('org-invalida');
  const orgRef = db.collection('organizaciones').doc(orgId);
  const oSnap = await orgRef.get();
  if (!oSnap.exists) return { docs: 0 };
  const org = oSnap.data();
  if (!eliminacionPendiente(org)) throw new Error('sin-eliminacion');
  const borrarEn = org.eliminacion.borrarEn;
  if (!(typeof borrarEn === 'number' && borrarEn <= ahoraMs)) throw new Error('no-vencida');

  let docs = 0;
  const paso = (n, borrados) => {
    docs += borrados;
    log('purga.paso', { orgId, paso: n, borrados });
  };

  // 0. Antes de borrar equipos se apuntan sus ids, los tokens de sus fichas y los ciclos: el trigger
  //    de equipos quita las fichas en paralelo y sin tokens no se encontrarían los límites ficha_*.
  //    Se guardan en la org para que una ejecución reanudada no los pierda.
  const prev = org.eliminacion.purga || {};
  const equipos = await docsDe(db.collection('equipos').where('orgId', '==', orgId));
  const fichasOrg = await docsDe(db.collection('portales').where('orgId', '==', orgId));
  const ciclosOrg = await docsDe(db.collection('ciclos').where('orgId', '==', orgId));
  const teamIds = new Set([
    ...(prev.teamIds || []),
    ...equipos.map((d) => d.id),
    ...fichasOrg.map((d) => d.data().teamId).filter(validId),
  ]);
  const tokens = new Set([...(prev.tokens || []), ...fichasOrg.map((d) => d.id)]);
  const cicloIds = new Set([...(prev.cicloIds || []), ...ciclosOrg.map((d) => d.id)]);
  for (const idx of await existentes([...teamIds].map((t) => db.collection('portalIndex').doc(t)))) {
    if (validId(idx.data().token)) tokens.add(idx.data().token);
  }
  const purga = { teamIds: [...teamIds].sort(), tokens: [...tokens].sort(), cicloIds: [...cicloIds].sort() };
  const igual = (a, b) => JSON.stringify(a || []) === JSON.stringify(b);
  if (!igual(prev.teamIds, purga.teamIds) || !igual(prev.tokens, purga.tokens) || !igual(prev.cicloIds, purga.cicloIds)) {
    await orgRef.update({ 'eliminacion.purga': purga });
  }

  // 1. Equipos (su trigger quita fichas e índice).
  paso(1, await borrar(db, equipos.map((d) => d.ref)));

  // 2. Datos de la org por orgId.
  for (const col of COLS_POR_ORG) {
    paso(`2.${col}`, await borrar(db, (await docsDe(db.collection(col).where('orgId', '==', orgId))).map((d) => d.ref)));
  }

  // 3. Barrido de fichas: por orgId, por equipo de la org y por token apuntado; e índices de esos equipos.
  const portales = db.collection('portales');
  const candidatas = [
    ...(await docsDe(portales.where('orgId', '==', orgId))),
    ...(await docsIn(portales, 'teamId', teamIds)),
    ...(await existentes([...tokens].map((t) => portales.doc(t)))),
  ];
  const deLaOrg = (f) => f.orgId === orgId || (!f.orgId && teamIds.has(f.teamId));
  const fichas = candidatas.filter((d) => deLaOrg(d.data() || {}));
  const indices = await existentes([...teamIds].map((t) => db.collection('portalIndex').doc(t)));
  paso(3, await borrar(db, [...fichas.map((d) => d.ref), ...indices.map((d) => d.ref)]));

  // 4. Documentos con id = orgId.
  const porId = ['workspaces', 'workspaces_privado', 'configuraciones'].map((c) => db.collection(c).doc(orgId));
  paso(4, await borrar(db, (await existentes(porId)).map((d) => d.ref)));

  // 5. Contadores: ia_{orgId}_{YYYYMM} y ficha_{token}_{cicloId}. Se comprueba el resto del id para no
  //    tocar claves de otra org cuyo id empiece igual (p. ej. org "o1_x" o un token "tok_otro").
  const iaRe = new RegExp(`^ia_${escapeRe(orgId)}_\\d{6}$`);
  const limites = (await porPrefijo(db, 'limites', `ia_${orgId}_`)).filter((d) => iaRe.test(d.id));
  for (const t of tokens) {
    const prefijo = `ficha_${t}_`;
    const propias = (await porPrefijo(db, 'limites', prefijo)).filter((d) => {
      const resto = d.id.slice(prefijo.length);
      return resto.length > 0 && (!resto.includes('_') || cicloIds.has(resto));
    });
    limites.push(...propias);
  }
  paso(5, await borrar(db, limites.map((d) => d.ref)));

  // 6. Cuentas de los miembros: Auth y usuarios/{uid}. Nunca un super_admin ni alguien de otra org.
  const miembros = await docsDe(orgRef.collection('miembros'));
  const borrables = [];
  for (const m of miembros) {
    const uRef = db.collection('usuarios').doc(m.id);
    const uSnap = await uRef.get();
    const u = uSnap.exists ? uSnap.data() || {} : null;
    if (u && u.role === 'super_admin') {
      log('purga.omitido', { orgId, uid: m.id, motivo: 'super_admin' });
      continue;
    }
    if (u && validId(u.orgId) && u.orgId !== orgId) {
      log('purga.omitido', { orgId, uid: m.id, motivo: 'otra-org' });
      continue;
    }
    try {
      await auth.deleteUser(m.id);
    } catch (e) {
      if (!e || e.code !== 'auth/user-not-found') throw e;
    }
    borrables.push(m.id);
    if (uSnap.exists) paso('6.usuario', await borrar(db, [uRef]));
  }

  // 7. auditLog: se conserva, pero sin el email de la org ni de sus miembros borrados.
  const audit = db.collection('auditLog');
  const entradas = new Map();
  (await docsDe(audit.where('detalles.orgId', '==', orgId))).forEach((d) => entradas.set(d.ref.path, d));
  (await docsIn(audit, 'detalles.uid', borrables)).forEach((d) => entradas.set(d.ref.path, d));
  const campos = (d) => ['email', 'nombre'].filter((k) => {
    const v = ((d.data() || {}).detalles || {})[k];
    return typeof v === 'string' && v !== ANONIMO;
  });
  const conEmail = [...entradas.values()].filter((d) => campos(d).length > 0);
  for (const parte of trozos(conEmail, LOTE)) {
    const batch = db.batch();
    parte.forEach((d) => batch.update(d.ref, Object.fromEntries(campos(d).map((k) => [`detalles.${k}`, ANONIMO]))));
    await batch.commit();
  }
  log('purga.paso', { orgId, paso: 7, anonimizados: conEmail.length });

  // 8. Membresías. 9. La org, al final.
  paso(8, await borrar(db, miembros.map((d) => d.ref)));
  await orgRef.delete();
  paso(9, 1);
  return { docs };
}

module.exports = { orgEnEliminacion, orgsAPurgar, purgarOrg };
