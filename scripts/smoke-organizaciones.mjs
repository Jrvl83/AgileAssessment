// Smoke test de organizaciones + estado de suscripción contra los emuladores (Firestore + Functions + Auth).
//   npm run smoke:organizaciones
// Igual que smoke-publicar.mjs: firebase-tools 15, functions/assessment-config.js
// (node scripts/copy-assessment-config.js) y functions/.secret.local con ANTHROPIC_API_KEY=<cualquier valor>.
//
// Las lecturas/escrituras "como coach" o anónimas van por la API REST del emulador de Firestore con el
// ID token del usuario (o sin él), así que las REGLAS se aplican. La siembra y las comprobaciones
// internas usan el Admin SDK (que se salta las reglas).
//
// App Check: enviarRespuesta tiene enforceAppCheck. El emulador de Functions activa la depuración
// "skipTokenVerification": el token App Check se decodifica sin verificar la firma, así que se manda un
// JWT sin firmar (sub = app id). Sin cabecera, la llamada se rechaza (se comprueba en el paso 4).
import { createRequire } from 'module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');

const PROJECT = process.env.GCLOUD_PROJECT || 'demo-assessment';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FN_BASE = `http://${process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001'}/${PROJECT}/us-central1`;
const HUB = `http://${process.env.FIREBASE_EMULATOR_HUB || '127.0.0.1:4400'}`;
const FS_DOCS = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
process.env.FIRESTORE_EMULATOR_HOST = FS_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();

const T = 'teamT'; // equipo de coachA
const TB = 'teamB'; // equipo de coachB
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

async function hub(path, method = 'PUT') {
  const r = await fetch(HUB + path, { method });
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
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

// Inicia sesión (devuelve un ID token nuevo, con los claims vigentes) o { error } si la cuenta está deshabilitada.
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
function claimsOf(idToken) {
  return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString());
}

// Token App Check sin firmar: el emulador (skipTokenVerification) solo lo decodifica.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const APP_CHECK = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1:000:web:smoke', aud: [`projects/${PROJECT}`] })}.x`;

// Llama a una callable como lo haría el SDK cliente. Devuelve { result } o { error }.
async function call(name, data, token, { appCheck = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (appCheck) headers['X-Firebase-AppCheck'] = APP_CHECK;
  const r = await fetch(`${FN_BASE}/${name}`, { method: 'POST', headers, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return j.error ? { error: j.error } : { result: j.result };
}

// Firestore REST con reglas: token = ID token del usuario, o null para anónimo.
async function restGet(path, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const r = await fetch(`${FS_DOCS}/${path}`, { headers });
  return r.status;
}
async function restCreate(col, id, fields, token) {
  const f = {};
  for (const [k, v] of Object.entries(fields)) {
    f[k] = typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
  }
  const r = await fetch(`${FS_DOCS}/${col}?documentId=${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: f }),
  });
  return r.status;
}

const get = async (path) => (await db.doc(path).get()).data();
async function ficha(teamId = T) {
  const idx = await get(`portalIndex/${teamId}`);
  if (!idx) return null;
  const f = await db.collection('portales').doc(idx.token).get();
  return f.exists ? { token: f.id, ...f.data() } : null;
}
async function respuestasDe(teamId) {
  return (await db.collection('respuestas').where('equipoId', '==', teamId).get()).docs.map((d) => d.data());
}

const RESPUESTA = { rol: 'Dev Team', participante: 'Ana', answers: { eventos_0: 2, eventos_1: 3 } };

async function seedLegacy() {
  await db.doc('usuarios/root').set({ role: 'super_admin', email: emailOf('root') });
  await db.doc('usuarios/coachA').set({ role: 'admin', email: emailOf('coachA'), nombre: 'Coach A', activo: true });
  await db.doc('usuarios/coachB').set({ role: 'admin', email: emailOf('coachB'), nombre: 'Coach B', activo: true });
  // workspace legado con campos que las reglas nuevas no admiten (webhookUrl http:// se descarta)
  await db
    .doc('workspaces/coachA')
    .set({ nombre: 'Coach A', anonymityMode: 'nominal', marca: 'Smoke Co', webhookUrl: 'http://inseguro.test/h' });
  await db.doc(`equipos/${T}`).set({ nombre: 'Equipo Smoke', ownerId: 'coachA', activo: true });
  await db.doc(`equipos/${TB}`).set({ nombre: 'Equipo B', ownerId: 'coachB', activo: true });
  await db
    .doc('ciclos/C1')
    .set({ nombre: 'Q4 2026', ownerId: 'coachA', activo: true, creadoEn: admin.firestore.Timestamp.now() });
  // ficha legada sin orgId
  await db.doc('portales/legacyTok').set({ teamId: T, ownerId: 'coachA', data: { avgTotal: 50 } });
}

async function main() {
  await clearFirestore();
  await clearAuth();

  // 1. Datos "viejos" (sin orgId) y cuentas de Auth.
  await hub('/functions/disableBackgroundTriggers');
  try {
    await seedLegacy();
  } finally {
    await hub('/functions/enableBackgroundTriggers');
  }
  for (const uid of ['root', 'coachA', 'coachB']) await createAuthUser(uid);
  {
    const eq = await get(`equipos/${T}`);
    const f = await get('portales/legacyTok');
    const org = await get('organizaciones/coachA');
    check(
      '1-semilla',
      !eq.orgId && !f.orgId && !org,
      `equipo.orgId=${eq.orgId}, ficha.orgId=${f.orgId}, organizaciones/coachA=${!!org}`
    );
  }

  // 2. migrarOrganizaciones dos veces; la segunda no cambia nada.
  {
    const tokRoot = await tokenOf('root');
    const tokA0 = await tokenOf('coachA');
    const denied = await call('migrarOrganizaciones', {}, tokA0);
    const first = await call('migrarOrganizaciones', {}, tokRoot);
    const c = first.result || {};
    const eq = await get(`equipos/${T}`);
    const ws = await get('workspaces/coachA');
    const priv = await get('workspaces_privado/coachA');
    const f = await ficha();
    const ok1 =
      denied.error?.status === 'PERMISSION_DENIED' &&
      !first.error &&
      c.organizaciones === 2 &&
      c.equipos === 2 &&
      c.ciclos === 1 &&
      c.portales === 1 &&
      c.workspacesLimpiados === 1 &&
      c.claims === 3 &&
      c.claimsFallidos.length === 0 &&
      c.sinOwner.length === 0 &&
      eq.orgId === 'coachA' &&
      ws.webhookUrl === undefined &&
      ws.nombre === undefined &&
      !priv &&
      f?.token === 'legacyTok' &&
      f.orgId === 'coachA' &&
      f.data === undefined;
    check(
      '2-migracion',
      ok1,
      `coachA->${denied.error?.status}; counts=${JSON.stringify(first.result || first.error)}; equipo.orgId=${eq.orgId}; ` +
        `workspace=${JSON.stringify(ws)}; privado=${JSON.stringify(priv)}; ficha=${f?.token} orgId=${f?.orgId}`
    );

    const second = await call('migrarOrganizaciones', {}, tokRoot);
    const s = second.result || {};
    // claims se reescriben siempre (idempotente, mismos valores) y fichas.publicados cuenta reconstrucciones:
    // no son cambios de migración. El resto de contadores debe ser 0.
    const ceros = [
      'organizaciones',
      'equipos',
      'ciclos',
      'respuestas',
      'planes',
      'analisis_ia',
      'reportes',
      'portales',
      'workspacesLimpiados',
    ];
    const fCeros = ['fichas', 'limpiadas', 'planes', 'huerfanas', 'duplicadas', 'errores'];
    const ok2 =
      !second.error &&
      ceros.every((k) => s[k] === 0) &&
      fCeros.every((k) => s.fichas && s.fichas[k] === 0) &&
      s.claimsFallidos.length === 0 &&
      s.sinOwner.length === 0;
    check('2-idempotente', ok2, `rerun counts=${JSON.stringify(second.result || second.error)}`);
  }

  // 3. El coach (tras sincronizarSesion) lee su equipo; un coach de otra org no.
  let tokA;
  let tokB;
  {
    const sA = await call('sincronizarSesion', {}, await tokenOf('coachA'));
    const sB = await call('sincronizarSesion', {}, await tokenOf('coachB'));
    tokA = await tokenOf('coachA'); // token nuevo, con los claims
    tokB = await tokenOf('coachB');
    const cA = claimsOf(tokA);
    const own = await restGet(`equipos/${T}`, tokA);
    const ajeno = await restGet(`equipos/${T}`, tokB);
    const anon = await restGet(`equipos/${T}`, null);
    const ok =
      sA.result?.orgId === 'coachA' &&
      sA.result?.rol === 'dueno' &&
      !sA.result?.superAdmin &&
      sB.result?.orgId === 'coachB' &&
      cA.orgId === 'coachA' &&
      own === 200 &&
      ajeno === 403 &&
      anon === 403;
    check(
      '3-aislamiento',
      ok,
      `sincronizarSesion A=${JSON.stringify(sA.result || sA.error)} B=${JSON.stringify(sB.result || sB.error)}; ` +
        `GET equipo propio=${own}, coachB=${ajeno}, anónimo=${anon}`
    );
  }

  const tokenFicha = (await ficha()).token;
  const respuestaOk = () =>
    call('enviarRespuesta', { token: tokenFicha, respuesta: RESPUESTA }, null, { appCheck: true });

  // 4. enviarRespuesta: OK con el token; valor fuera de rango -> invalid-argument; sin App Check -> rechazada.
  {
    const f = await poll(async () => {
      const x = await ficha();
      return { ok: x?.encuesta?.disponible === true && x.encuesta.cicloAbierto?.id === 'C1', x };
    });
    const sinAppCheck = await call('enviarRespuesta', { token: tokenFicha, respuesta: RESPUESTA });
    const ok1 = await respuestaOk();
    const bad = await call(
      'enviarRespuesta',
      { token: tokenFicha, respuesta: { ...RESPUESTA, answers: { eventos_0: 7 } } },
      null,
      { appCheck: true }
    );
    const rs = await respuestasDe(T);
    const ok =
      f.ok &&
      sinAppCheck.error?.status === 'UNAUTHENTICATED' &&
      ok1.result?.ok === true &&
      bad.error?.status === 'INVALID_ARGUMENT' &&
      rs.length === 1 &&
      rs[0].orgId === 'coachA' &&
      rs[0].cicloId === 'C1';
    check(
      '4-enviarRespuesta',
      ok,
      `ficha.encuesta=${JSON.stringify(f.x?.encuesta && { disponible: f.x.encuesta.disponible, motivo: f.x.encuesta.motivo })}; ` +
        `sin AppCheck->${sinAppCheck.error?.status}; ok->${JSON.stringify(ok1.result || ok1.error)}; eventos_0=7->${bad.error?.status}; ` +
        `respuestas=${rs.length} orgId=${rs[0]?.orgId}`
    );
  }

  const tokRoot = await tokenOf('root');
  const cambiar = (estado, venceEn = null) =>
    call('cambiarEstadoSuscripcion', { orgId: 'coachA', estado, venceEn }, tokRoot);

  // 5. vencida: ficha no disponible, enviarRespuesta failed-precondition, el coach lee pero no crea.
  {
    const denied = await call('cambiarEstadoSuscripcion', { orgId: 'coachA', estado: 'vencida', venceEn: null }, tokA);
    const r = await cambiar('vencida');
    const f = await poll(async () => {
      const x = await ficha();
      return { ok: x?.encuesta?.disponible === false, x };
    });
    const env = await respuestaOk();
    const lee = await restGet(`equipos/${T}`, tokA);
    const crea = await restCreate(
      'equipos',
      'nuevoVencida',
      { nombre: 'N', orgId: 'coachA', ownerId: 'coachA', activo: true },
      tokA
    );
    const ok =
      denied.error?.status === 'PERMISSION_DENIED' &&
      !r.error &&
      f.ok &&
      env.error?.status === 'FAILED_PRECONDITION' &&
      env.error?.details?.motivo === 'org-no-activa' &&
      lee === 200 &&
      crea === 403;
    check(
      '5-vencida',
      ok,
      `coachA cambiar->${denied.error?.status}; root->${JSON.stringify(r.result || r.error)}; ` +
        `ficha.encuesta=${JSON.stringify({ disponible: f.x?.encuesta?.disponible, motivo: f.x?.encuesta?.motivo })}; ` +
        `enviarRespuesta->${env.error?.status} ${JSON.stringify(env.error?.details)}; coach GET=${lee}, crear equipo=${crea}`
    );
  }

  // 5b. prueba con venceEn pasado = vencida (sin job programado: la ficha guarda venceEn).
  {
    const venceEn = Date.now() - 60_000;
    const r = await cambiar('prueba', venceEn);
    const f = await poll(async () => {
      const x = await ficha();
      return { ok: x?.encuesta?.venceEn === venceEn, x };
    });
    const env = await respuestaOk();
    const crea = await restCreate(
      'equipos',
      'nuevoPrueba',
      { nombre: 'N', orgId: 'coachA', ownerId: 'coachA', activo: true },
      tokA
    );
    const lee = await restGet(`equipos/${T}`, tokA);
    const ok = !r.error && f.ok && env.error?.status === 'FAILED_PRECONDITION' && crea === 403 && lee === 200;
    check(
      '5b-prueba-vencida',
      ok,
      `ficha.encuesta=${JSON.stringify({ disponible: f.x?.encuesta?.disponible, motivo: f.x?.encuesta?.motivo, venceEn: f.x?.encuesta?.venceEn })}; ` +
        `enviarRespuesta->${env.error?.status}; coach GET=${lee}, crear=${crea}`
    );
  }

  // 6. suspendida: get anónimo de la ficha denegado; la cuenta de Auth queda deshabilitada.
  {
    const r = await cambiar('suspendida');
    const anon = await restGet(`portales/${tokenFicha}`, null);
    const user = await admin.auth().getUser('coachA');
    const login = await signIn('coachA');
    const lee = await restGet(`equipos/${T}`, tokA); // token emitido antes: las reglas leen el estado de la org
    const env = await respuestaOk();
    const ok =
      !r.error &&
      anon === 403 &&
      user.disabled === true &&
      !!login.error &&
      lee === 403 &&
      env.error?.status === 'NOT_FOUND';
    check(
      '6-suspendida',
      ok,
      `root->${JSON.stringify(r.result || r.error)}; GET anónimo ficha=${anon}; auth.disabled=${user.disabled}; ` +
        `login->${login.error || 'ok'}; coach GET (token previo)=${lee}; enviarRespuesta->${env.error?.status}`
    );
  }

  // 7. Reactivar: todo vuelve.
  {
    const r = await cambiar('activa');
    const user = await admin.auth().getUser('coachA');
    const f = await poll(async () => {
      const x = await ficha();
      return { ok: x?.encuesta?.disponible === true, x };
    });
    const anon = await restGet(`portales/${tokenFicha}`, null);
    const env = await respuestaOk();
    const login = await signIn('coachA');
    const tok = login.token;
    const lee = tok ? await restGet(`equipos/${T}`, tok) : null;
    const crea = tok
      ? await restCreate(
          'equipos',
          'nuevoActiva',
          { nombre: 'N', orgId: 'coachA', ownerId: 'coachA', activo: true },
          tok
        )
      : null;
    const rs = await respuestasDe(T);
    const ok =
      !r.error &&
      user.disabled === false &&
      f.ok &&
      anon === 200 &&
      env.result?.ok === true &&
      !!tok &&
      lee === 200 &&
      crea === 200 &&
      rs.length === 2;
    check(
      '7-reactivar',
      ok,
      `root->${JSON.stringify(r.result || r.error)}; auth.disabled=${user.disabled}; ficha.disponible=${f.x?.encuesta?.disponible}; ` +
        `GET anónimo ficha=${anon}; enviarRespuesta->${JSON.stringify(env.result || env.error)}; login=${login.error || 'ok'}; ` +
        `coach GET=${lee}, crear equipo=${crea}; respuestas=${rs.length}`
    );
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
