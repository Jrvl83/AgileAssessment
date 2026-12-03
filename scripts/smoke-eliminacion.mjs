// Smoke test de eliminación de cuenta + purga contra los emuladores (Firestore + Functions + Auth).
//   npm run smoke:eliminacion
// Igual que smoke-organizaciones.mjs: firebase-tools 15, functions/assessment-config.js
// (node scripts/copy-assessment-config.js) y functions/.secret.local con ANTHROPIC_API_KEY=<cualquier valor>.
//
// purgarCuentasEliminadas es una función programada (pubsub) y el emulador no la dispara: el smoke
// llama a la misma lógica (functions/lib/purga.js) con el Admin SDK apuntando a los emuladores.
// Los triggers de Firestore (onEquipoWrite, onCicloWrite, onPlanWrite...) sí corren en el emulador:
// así se comprueba que la purga no deja fichas recreadas.
import { createRequire } from 'module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');

const PROJECT = process.env.GCLOUD_PROJECT || 'demo-assessment';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FN_BASE = `http://${process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001'}/${PROJECT}/us-central1`;
const FS_DOCS = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
process.env.FIRESTORE_EMULATOR_HOST = FS_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();
const { crearOrganizacion } = require('./lib/org');
const { orgsAPurgar, purgarOrg } = require('./lib/purga');

const E = 'orgE'; // org que se elimina (dueño coachE)
const B = 'orgB'; // otra org que debe quedar intacta (dueño coachB)
const TE = 'teamE';
const TB = 'teamB';
const COLS = ['equipos', 'ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes', 'portales'];

const results = [];
function check(id, ok, evidence) {
  results.push({ id, ok, evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${evidence}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function poll(fn, { timeout = 20000, every = 300 } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last && last.ok) return last;
    await sleep(every);
  }
  return last || { ok: false };
}

async function clearFirestore() {
  const r = await fetch(`${FS_DOCS}`.replace('/v1/', '/emulator/v1/'), { method: 'DELETE' });
  if (!r.ok) throw new Error('clear firestore ' + r.status);
}
async function clearAuth() {
  const r = await fetch(`http://${AUTH_HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  if (!r.ok) throw new Error('clear auth ' + r.status);
}

const emailOf = (uid) => `${uid.toLowerCase()}@smoke.test`;
async function createAuthUser(uid) {
  await admin.auth().createUser({ uid, email: emailOf(uid), password: 'smoke-pass-123', emailVerified: true });
}
async function signIn(uid) {
  const r = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: emailOf(uid), password: 'smoke-pass-123', returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) return { error: j.error && j.error.message };
  return { token: j.idToken };
}
async function tokenOf(uid) {
  const s = await signIn(uid);
  if (!s.token) throw new Error(`sign-in ${uid}: ${s.error}`);
  return s.token;
}

// Token App Check sin firmar: el emulador (skipTokenVerification) solo lo decodifica.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const APP_CHECK = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1:000:web:smoke', aud: [`projects/${PROJECT}`] })}.x`;

async function call(name, data, token, { appCheck = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (appCheck) headers['X-Firebase-AppCheck'] = APP_CHECK;
  const r = await fetch(`${FN_BASE}/${name}`, { method: 'POST', headers, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return j.error ? { error: j.error } : { result: j.result };
}
async function restGet(path, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const r = await fetch(`${FS_DOCS}/${path}`, { headers });
  return r.status;
}

const get = async (path) => (await db.doc(path).get()).data();
async function ficha(teamId) {
  const idx = await get(`portalIndex/${teamId}`);
  if (!idx) return null;
  const f = await db.collection('portales').doc(idx.token).get();
  return f.exists ? { token: f.id, ...f.data() } : null;
}
const RESPUESTA = { rol: 'Dev Team', participante: 'Ana', answers: { eventos_0: 2, eventos_1: 3 } };
const enviar = (token) => call('enviarRespuesta', { token, respuesta: RESPUESTA }, null, { appCheck: true });

async function seedOrg(orgId, uid, teamId, cicloId) {
  await db.doc(`usuarios/${uid}`).set({ role: 'admin', email: emailOf(uid), nombre: uid, activo: true });
  await crearOrganizacion(db, { orgId, nombre: `Org ${uid}`, uid, email: emailOf(uid), por: 'smoke' });
  await db.doc(`workspaces/${orgId}`).set({ anonymityMode: 'nominal', marca: `Marca ${uid}` });
  await db.doc(`workspaces_privado/${orgId}`).set({ webhookUrl: 'https://hook.smoke.test/x' });
  await db.doc(`configuraciones/${orgId}`).set({ customQuestions: {} });
  await db.doc(`equipos/${teamId}`).set({ nombre: `Equipo ${uid}`, orgId, ownerId: uid, activo: true });
  await db
    .doc(`ciclos/${cicloId}`)
    .set({ nombre: 'Q4 2026', orgId, ownerId: uid, activo: true, creadoEn: admin.firestore.Timestamp.now() });
  await db.doc(`planes/P_${orgId}`).set({ orgId, equipoId: teamId, iniciativa: 'Mejorar', estado: 'pendiente', ciclo: 'Q4 2026' });
  await db.doc(`analisis_ia/A_${orgId}`).set({ orgId, equipoId: teamId });
  await db.doc(`reportes/R_${orgId}`).set({ orgId, equipoId: teamId });
  await db.doc(`limites/ia_${orgId}_202612`).set({ n: 1, desde: Date.now() });
  await db.collection('auditLog').add({
    accion: 'workspace_admin.created',
    realizadoPor: 'root',
    detalles: { uid, email: emailOf(uid), nombre: uid, orgId },
    severity: 'info',
    timestamp: admin.firestore.Timestamp.now(),
  });
}

async function restos(orgId) {
  const out = {};
  for (const c of COLS) {
    const n = (await db.collection(c).where('orgId', '==', orgId).get()).size;
    if (n) out[c] = n;
  }
  return out;
}

async function main() {
  await clearFirestore();
  await clearAuth();
  for (const uid of ['root', 'coachE', 'coachB']) await createAuthUser(uid);
  await db.doc('usuarios/root').set({ role: 'super_admin', email: emailOf('root') });
  await seedOrg(E, 'coachE', TE, 'CE');
  await seedOrg(B, 'coachB', TB, 'CB');
  for (const uid of ['coachE', 'coachB']) await call('sincronizarSesion', {}, await tokenOf(uid));

  // 1. Escenario: ficha con respuesta (vía enviarRespuesta, crea limites/ficha_*), ciclo publicado y plan.
  let tokE;
  let tokB;
  {
    const fE = await poll(async () => {
      const x = await ficha(TE);
      return { ok: x?.encuesta?.disponible === true, x };
    });
    const fB = await poll(async () => {
      const x = await ficha(TB);
      return { ok: x?.encuesta?.disponible === true, x };
    });
    tokE = fE.x?.token;
    tokB = fB.x?.token;
    const rE = await enviar(tokE);
    const rB = await enviar(tokB);
    const pub = await call('publicarEquipo', { teamId: TE, cicloId: 'CE' }, await tokenOf('coachE'));
    const fichaPub = await poll(async () => {
      const x = await ficha(TE);
      return { ok: !!x?.publicaciones?.CE && (x.plans || []).length > 0, x };
    });
    const limE = await get(`limites/ficha_${tokE}_CE`);
    const limB = await get(`limites/ficha_${tokB}_CB`);
    const ok =
      fE.ok && fB.ok && rE.result?.ok && rB.result?.ok && !pub.error && fichaPub.ok && !!limE && !!limB;
    check(
      '1-escenario',
      ok,
      `fichaE=${tokE} fichaB=${tokB}; enviar E=${JSON.stringify(rE.result || rE.error)} B=${JSON.stringify(rB.result || rB.error)}; ` +
        `publicar=${JSON.stringify(pub.result || pub.error)}; publicaciones=${Object.keys(fichaPub.x?.publicaciones || {})} ` +
        `plans=${(fichaPub.x?.plans || []).length}; limites ficha E=${!!limE} B=${!!limB}`
    );
  }

  // 2. solicitarEliminacion (sesión recién iniciada: auth_time fresco).
  {
    const r = await call('solicitarEliminacion', {}, await tokenOf('coachE'));
    const org = await get(`organizaciones/${E}`);
    const user = await admin.auth().getUser('coachE');
    const ok = !r.error && typeof r.result?.borrarEn === 'number' && !!org.eliminacion && org.suscripcion.estado === 'suspendida' && user.disabled;
    check(
      '2-solicitar',
      ok,
      `resp=${JSON.stringify(r.result || r.error)}; estado=${org.suscripcion.estado}; eliminacion.borrarEn=${org.eliminacion?.borrarEn}; auth.disabled=${user.disabled}`
    );
  }

  // 3. La ficha /e/<token> no está disponible: lectura anónima denegada y enviarRespuesta NOT_FOUND.
  {
    const anon = await restGet(`portales/${tokE}`, null);
    const env = await enviar(tokE);
    const anonB = await restGet(`portales/${tokB}`, null);
    const ok = anon === 403 && env.error?.status === 'NOT_FOUND' && anonB === 200;
    check('3-no-disponible', ok, `GET anónimo fichaE=${anon}; enviarRespuesta->${env.error?.status}; GET anónimo fichaB=${anonB}`);
  }

  // 3b. Con la eliminación pendiente, los triggers de fichas no reconstruyen la ficha de la org.
  //     Control positivo: el mismo cambio en la otra org sí reconstruye su ficha.
  {
    const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);
    await db.doc(`workspaces/${B}`).update({ marca: 'Marca B2' });
    const fB = await poll(async () => {
      const x = await ficha(TB);
      return { ok: x?.branding?.marca === 'Marca B2', x };
    });
    const antes = await ficha(TE);
    await db.doc(`workspaces/${E}`).update({ marca: 'Marca E2' });
    await db.doc(`configuraciones/${E}`).update({ customQuestions: { q1: { texto: 'Nueva' } } });
    await db.doc('ciclos/CE').update({ descripcion: 'cambio durante la gracia' });
    await db.doc(`planes/P_${E}`).update({ iniciativa: 'Cambiada' });
    await sleep(5000);
    const despues = await ficha(TE);
    const ok =
      fB.ok &&
      !!antes &&
      ms(despues?.updatedAt) === ms(antes.updatedAt) &&
      despues?.branding?.marca === antes.branding?.marca &&
      JSON.stringify(despues?.encuesta?.customQuestions) === JSON.stringify(antes.encuesta?.customQuestions);
    check(
      '3b-triggers-quietos',
      ok,
      `fichaB.marca=${fB.x?.branding?.marca}; fichaE.updatedAt ${ms(antes?.updatedAt)} -> ${ms(despues?.updatedAt)}; ` +
        `fichaE.marca ${antes?.branding?.marca} -> ${despues?.branding?.marca}`
    );
  }

  // 4. borrarEn al pasado -> orgsAPurgar la incluye (y no a la otra) -> purga directa.
  let purgadas;
  {
    await db.doc(`organizaciones/${E}`).update({ 'eliminacion.borrarEn': Date.now() - 1000 });
    purgadas = await orgsAPurgar(db, Date.now());
    const res = await purgarOrg(db, admin.auth(), E, { log: () => {} });
    const ok = purgadas.length === 1 && purgadas[0] === E && res.docs > 0;
    check('4-purga', ok, `orgsAPurgar=${JSON.stringify(purgadas)}; purgarOrg=${JSON.stringify(res)}`);
  }

  // 5. Tras 5 s (triggers ya corridos): no queda nada de la org ni fichas recreadas; la otra org intacta.
  await sleep(5000);
  {
    const quedan = await restos(E);
    const fichasTeam = (await db.collection('portales').where('teamId', '==', TE).get()).size;
    const idx = await get(`portalIndex/${TE}`);
    const porId = await Promise.all(
      ['workspaces', 'workspaces_privado', 'configuraciones', 'organizaciones'].map((c) => get(`${c}/${E}`))
    );
    const miembros = (await db.collection(`organizaciones/${E}/miembros`).get()).size;
    const usuario = await get('usuarios/coachE');
    const authUser = await admin.auth().getUser('coachE').then(
      () => 'existe',
      (e) => e.code
    );
    const limIa = await get(`limites/ia_${E}_202612`);
    const limFicha = await get(`limites/ficha_${tokE}_CE`);
    const audit = (await db.collection('auditLog').where('detalles.orgId', '==', E).get()).docs.map((d) => d.data());
    const conEmail = audit.filter((a) => a.detalles.email && a.detalles.email !== '[eliminado]');
    const anonimizado = audit.some((a) => a.detalles.email === '[eliminado]');
    const ok =
      Object.keys(quedan).length === 0 &&
      fichasTeam === 0 &&
      !idx &&
      porId.every((x) => !x) &&
      miembros === 0 &&
      !usuario &&
      authUser === 'auth/user-not-found' &&
      !limIa &&
      !limFicha &&
      conEmail.length === 0 &&
      anonimizado;
    check(
      '5-nada-de-la-org',
      ok,
      `restos=${JSON.stringify(quedan)}; portales teamE=${fichasTeam}; portalIndex=${!!idx}; ws/priv/cfg/org=${porId.map((x) => !!x)}; ` +
        `miembros=${miembros}; usuarios/coachE=${!!usuario}; auth=${authUser}; limites ia=${!!limIa} ficha=${!!limFicha}; ` +
        `audit con email=${conEmail.length} anonimizado=${anonimizado}`
    );
  }
  {
    const fB = await ficha(TB);
    const counts = {};
    for (const c of COLS) counts[c] = (await db.collection(c).where('orgId', '==', B).get()).size;
    const porId = await Promise.all(
      ['workspaces', 'workspaces_privado', 'configuraciones', 'organizaciones'].map((c) => get(`${c}/${B}`))
    );
    const usuario = await get('usuarios/coachB');
    const authUser = await admin.auth().getUser('coachB');
    const limIa = await get(`limites/ia_${B}_202612`);
    const limFicha = await get(`limites/ficha_${tokB}_CB`);
    const audit = (await db.collection('auditLog').where('detalles.orgId', '==', B).get()).docs
      .map((d) => d.data())
      .filter((a) => a.accion === 'workspace_admin.created');
    const ok =
      fB?.token === tokB &&
      fB.encuesta?.disponible === true &&
      COLS.every((c) => counts[c] === 1) &&
      porId.every((x) => !!x) &&
      !!usuario &&
      !authUser.disabled &&
      !!limIa &&
      !!limFicha &&
      audit.length === 1 &&
      audit[0].detalles.email === emailOf('coachB');
    check(
      '5-otra-org-intacta',
      ok,
      `fichaB=${fB?.token} disponible=${fB?.encuesta?.disponible}; counts=${JSON.stringify(counts)}; ws/priv/cfg/org=${porId.map((x) => !!x)}; ` +
        `usuarios/coachB=${!!usuario}; auth.disabled=${authUser.disabled}; limites ia=${!!limIa} ficha=${!!limFicha}; audit.email=${audit[0]?.detalles.email}`
    );
  }

  // 6. Idempotente: la org ya no existe -> purgarOrg no hace nada y orgsAPurgar no la devuelve.
  {
    const res = await purgarOrg(db, admin.auth(), E, { log: () => {} });
    const otra = await orgsAPurgar(db, Date.now());
    check('6-idempotente', res.docs === 0 && otra.length === 0, `purgarOrg=${JSON.stringify(res)}; orgsAPurgar=${JSON.stringify(otra)}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    results.push({ id: 'script', ok: false, evidence: e.message });
  })
  .finally(async () => {
    const failed = results.filter((r) => !r.ok);
    console.log(
      failed.length ? `\nSMOKE FAILED (${failed.map((r) => r.id)})` : `\nSMOKE OK (${results.length} checks)`
    );
    await admin.app().delete();
    process.exit(failed.length ? 1 : 0);
  });
