// Smoke test del registro propio (completarRegistro) contra los emuladores (Auth + Firestore + Functions).
//   npm run smoke:registro
// Requisitos como smoke-organizaciones.mjs: firebase-tools 15 y functions/legal-config.cjs
// (node scripts/copy-assessment-config.js).
//
// App Check: completarRegistro tiene enforceAppCheck. El emulador de Functions decodifica el token sin
// verificar la firma, así que se manda un JWT sin firmar (ver smoke-organizaciones.mjs).
import { createRequire } from 'module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');
const legal = require('../legal-config.cjs');

const PROJECT = process.env.GCLOUD_PROJECT || 'demo-assessment';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FN_BASE = `http://${process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001'}/${PROJECT}/us-central1`;
process.env.FIRESTORE_EMULATOR_HOST = FS_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();

const results = [];
function check(id, ok, evidence) {
  results.push({ id, ok, evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${evidence}`);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const APP_CHECK = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1:000:web:smoke', aud: [`projects/${PROJECT}`] })}.x`;

async function call(name, data, token, { appCheck = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (appCheck) headers['X-Firebase-AppCheck'] = APP_CHECK;
  const r = await fetch(`${FN_BASE}/${name}`, { method: 'POST', headers, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return j.error ? { error: j.error } : { result: j.result };
}

async function authPost(endpoint, body) {
  const r = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/${endpoint}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json();
}
const claimsOf = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v);

async function main() {
  const email = 'nuevo@smoke.test';
  const su = await authPost('accounts:signUp', { email, password: 'smoke-pass-123', returnSecureToken: true });
  const uid = su.localId;
  const tok = su.idToken;
  const datos = { nombre: 'Nueva Coach', versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD };

  // 1. Registro correcto.
  const t0 = Date.now();
  const r1 = await call('completarRegistro', datos, tok);
  const orgId = r1.result && r1.result.orgId;
  const org = orgId ? (await db.doc(`organizaciones/${orgId}`).get()).data() : null;
  const u = (await db.doc(`usuarios/${uid}`).get()).data();
  const venceEn = org && ms(org.suscripcion.venceEn);
  const esperado = t0 + legal.DIAS_PRUEBA * 86400000;
  check(
    '1-registro',
    !!orgId && r1.result.rol === 'dueno' && org.suscripcion.estado === 'prueba' &&
      Math.abs(venceEn - esperado) < 5 * 60000 && u.registro === 'propio' &&
      u.aceptaciones?.terminos?.version === legal.VERSION_TERMINOS &&
      u.aceptaciones?.privacidad?.version === legal.VERSION_PRIVACIDAD && u.orgId === orgId,
    `result=${JSON.stringify(r1.result || r1.error)}; estado=${org?.suscripcion.estado}; venceEn-esperado=${venceEn - esperado}ms; ` +
      `registro=${u?.registro}; aceptaciones=${JSON.stringify(u?.aceptaciones && Object.keys(u.aceptaciones))}`
  );

  // 2. El token refrescado trae el claim orgId.
  const si = await authPost('accounts:signInWithPassword', { email, password: 'smoke-pass-123', returnSecureToken: true });
  const c = claimsOf(si.idToken);
  check('2-claims', c.orgId === orgId && c.rol === 'dueno', `claims orgId=${c.orgId} rol=${c.rol}`);

  // 3. Idempotencia: misma org, una sola membresía.
  const r2 = await call('completarRegistro', datos, si.idToken);
  const miembros = (await db.collectionGroup('miembros').where('uid', '==', uid).get()).docs;
  check(
    '3-idempotente',
    r2.result?.orgId === orgId && miembros.length === 1,
    `segunda llamada orgId=${r2.result?.orgId}; membresías=${miembros.length}`
  );

  // 4. Versión legal vieja -> failed-precondition.
  const su2 = await authPost('accounts:signUp', { email: 'otro@smoke.test', password: 'smoke-pass-123', returnSecureToken: true });
  const r3 = await call('completarRegistro', { ...datos, versionTerminos: '1999-01-01' }, su2.idToken);
  const org2 = (await db.collection('organizaciones').get()).size;
  check('4-version-vieja', r3.error?.status === 'FAILED_PRECONDITION' && org2 === 1, `status=${r3.error?.status}; organizaciones=${org2}`);

  // 5. Sin App Check -> rechazada.
  const r4 = await call('completarRegistro', datos, su2.idToken, { appCheck: false });
  check('5-sin-appcheck', !!r4.error && !r4.result, `status=${r4.error?.status}`);
}

main()
  .catch((e) => {
    console.error(e);
    results.push({ id: 'script', ok: false, evidence: e.message });
  })
  .finally(async () => {
    const failed = results.filter((r) => !r.ok);
    console.log(failed.length ? `\nSMOKE FAILED (${failed.map((r) => r.id)})` : `\nSMOKE OK (${results.length} checks)`);
    await admin.app().delete();
    process.exit(failed.length ? 1 : 0);
  });
