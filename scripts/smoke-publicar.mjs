// Smoke test de "Publicar al equipo" contra los emuladores (Firestore + Functions + Auth).
// Ejecuta las Cloud Functions reales (callables y triggers) sobre un escenario legado:
//   npm run smoke:publicar
// Usa firebase-tools 15: el emulador de la v13 (devDependency) llama a functions.config(), que
// lanza con firebase-functions v7 y no carga las funciones.
// (equivale a: firebase emulators:exec --only firestore,functions,auth --project demo-assessment
//  "node scripts/smoke-publicar.mjs"). Requiere functions/assessment-config.js
// (node scripts/copy-assessment-config.js) y, para cargar analyzeTeamWithClaude, un
// functions/.secret.local con ANTHROPIC_API_KEY=<cualquier valor> (ignorado en functions/.gitignore).
// Con SMOKE_STOP_AFTER=b deja sembrado el estado tras la migración (para ver la página).
// Desde el modelo de organizaciones (2026-12) la migración de fichas va dentro de migrarOrganizaciones
// (que también pone orgId y claims); los coaches refrescan su sesión con sincronizarSesion.
import { createRequire } from 'module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');

const PROJECT = process.env.GCLOUD_PROJECT || 'demo-assessment';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FN_BASE = `http://${process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001'}/${PROJECT}/us-central1`;
const HUB = `http://${process.env.FIREBASE_EMULATOR_HUB || '127.0.0.1:4400'}`;
process.env.FIRESTORE_EMULATOR_HOST = FS_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;
const STOP_AFTER = process.env.SMOKE_STOP_AFTER || '';

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();
const { Timestamp } = admin.firestore;

const T = 'teamT';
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
  const r = await fetch(`http://${FS_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
    method: 'DELETE',
  });
  if (!r.ok) throw new Error('clear firestore ' + r.status);
}

async function userToken(uid) {
  const email = `${uid.toLowerCase()}@smoke.test`;
  try {
    await admin.auth().createUser({ uid, email, password: 'smoke-pass-123', emailVerified: true });
  } catch (e) {
    if (e.code !== 'auth/uid-already-exists') throw e;
  }
  const r = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'smoke-pass-123', returnSecureToken: true }),
    }
  );
  const j = await r.json();
  if (!j.idToken) throw new Error('sign-in ' + JSON.stringify(j));
  return j.idToken;
}

// Llama a una callable como lo haría el SDK cliente. Devuelve { result } o { error }.
async function call(name, data, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${FN_BASE}/${name}`, { method: 'POST', headers, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return j.error ? { error: j.error } : { result: j.result };
}

const get = async (path) => (await db.doc(path).get()).data();
async function ficha() {
  const idx = await get(`portalIndex/${T}`);
  if (!idx) return null;
  const f = await db.collection('portales').doc(idx.token).get();
  return f.exists ? { token: f.id, ...f.data() } : null;
}

function resp(score, extra) {
  return {
    equipoId: T,
    ownerId: 'coachA',
    scoreEventos: score.e,
    scoreBacklog: score.b,
    scoreDevTeam: score.d,
    scoreTransparencia: score.t,
    scoreTecnico: score.k,
    scoreCliente: score.c,
    scoreTotalPct: score.pct,
    ...extra,
  };
}

// Datos ya con organización (como tras migrarOrganizaciones) pero con la ficha legada sin migrar:
// así se prueba la migración perezosa de fichas desde los triggers (que exigen orgId).
async function seedOrgs() {
  const { crearOrganizacion } = require('./lib/org');
  for (const uid of ['coachA', 'coachB']) {
    await crearOrganizacion(db, { orgId: uid, nombre: uid, uid, email: `${uid.toLowerCase()}@smoke.test`, por: 'smoke' });
  }
  for (const col of ['equipos', 'ciclos', 'respuestas', 'planes', 'portales']) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.update({ orgId: d.data().ownerId })));
  }
}

async function seedLegacy() {
  const ts = (d) => Timestamp.fromDate(new Date(d));
  await db.doc('usuarios/coachA').set({ role: 'admin', email: 'coacha@smoke.test' });
  await db.doc('usuarios/coachB').set({ role: 'admin', email: 'coachb@smoke.test' });
  await db.doc('usuarios/root').set({ role: 'super_admin', email: 'root@smoke.test' });
  await db.doc('workspaces/coachA').set({ nombre: 'Coach A', anonymityMode: 'nominal', marca: 'Smoke Co' });
  await db.doc(`equipos/${T}`).set({ nombre: 'Equipo Smoke', ownerId: 'coachA', activo: true });
  await db.doc('ciclos/C1').set({ nombre: 'Q1 2026', ownerId: 'coachA', activo: false, creadoEn: ts('2026-01-10') });
  await db.doc('ciclos/C2').set({ nombre: 'Q2 2026', ownerId: 'coachA', activo: true, creadoEn: ts('2026-04-10') });
  await db.doc('respuestas/r1').set(resp({ e: 6, b: 5, d: 6, t: 6, k: 4, c: 5, pct: 50 }, { ciclo: 'Q1 2026' }));
  await db.doc('respuestas/r2').set(resp({ e: 8, b: 6, d: 8, t: 8, k: 6, c: 6, pct: 70 }, { ciclo: 'Q1 2026' }));
  await db.doc('respuestas/r3').set(resp({ e: 10, b: 8, d: 10, t: 10, k: 8, c: 8, pct: 88 }, { cicloId: 'C2', ciclo: 'Q2 2026' }));
  await db.doc('planes/P1').set({
    equipoId: T,
    ownerId: 'coachA',
    iniciativa: 'Retro mensual',
    responsable: 'Ana',
    fechaObjetivo: '2026-06-30',
    estado: 'pendiente',
    ciclo: 'Q1 2026',
  });
  await db.doc('portales/old').set({ teamId: T, ownerId: 'coachA', data: { avgTotal: 99 } });
}

async function main() {
  await clearFirestore();
  // Sin triggers mientras se siembra: si no, la migración perezosa correría antes que migrarPublicaciones.
  await hub('/functions/disableBackgroundTriggers');
  try {
    await seedLegacy();
  } finally {
    await hub('/functions/enableBackgroundTriggers');
  }
  const tokRoot = await userToken('root');
  let tokA = await userToken('coachA');
  let tokB = await userToken('coachB');

  // a. semilla legada intacta
  {
    const old = await get('portales/old');
    const idx = await get(`portalIndex/${T}`);
    const p1 = await get('planes/P1');
    const ok = !!old && old.data && old.data.avgTotal === 99 && !idx && !p1.portalToken && !old.migradoEn;
    check('a', ok, `portales/old.data=${JSON.stringify(old && old.data)}, portalIndex/T=${!!idx}, P1.portalToken=${p1.portalToken}`);
  }

  // b. migración
  {
    const denied = await call('migrarOrganizaciones', {}, tokA);
    const { result: orgCounts, error } = await call('migrarOrganizaciones', {}, tokRoot);
    const counts = orgCounts && orgCounts.fichas;
    const f = await ficha();
    const p1 = await get('planes/P1');
    const pubs = (f && f.publicaciones) || {};
    const ok =
      denied.error?.status === 'PERMISSION_DENIED' &&
      !error &&
      counts.publicados >= 1 &&
      counts.limpiadas >= 1 &&
      counts.planes >= 1 &&
      counts.errores === 0 &&
      f &&
      f.token === 'old' &&
      f.data === undefined &&
      !!pubs.C1?.snapshot &&
      pubs.C1.snapshot.participantes === 2 &&
      !pubs.C2 &&
      f.publicado?.cicloId === 'C1' &&
      f.encuesta?.cicloAbierto?.id === 'C2' &&
      p1.portalToken === f.token;
    check(
      'b',
      ok,
      `coachA->${denied.error?.status}; counts=${JSON.stringify(counts || error)}; ficha=${f && f.token}, data=${JSON.stringify(f && f.data)}, ` +
        `publicaciones=${Object.keys(pubs)}, C1.snapshot.participantes=${pubs.C1?.snapshot?.participantes}, ` +
        `publicado.cicloId=${f?.publicado?.cicloId}, cicloAbierto=${f?.encuesta?.cicloAbierto?.id}, P1.portalToken=${p1.portalToken}`
    );
    const again = await call('migrarPublicaciones', {}, tokRoot);
    console.log('   rerun counts', JSON.stringify(again.result || again.error));
    // El panel llama sincronizarSesion y refresca el token: los coaches ya traen orgId en los claims.
    await call('sincronizarSesion', {}, tokA);
    await call('sincronizarSesion', {}, tokB);
    tokA = await userToken('coachA');
    tokB = await userToken('coachB');
  }
  if (STOP_AFTER === 'b') return;

  // c. escritura del plan por el dueño -> el trigger reconstruye la ficha
  {
    await db.doc('planes/P1').update({ iniciativa: 'Retro quincenal' });
    const r = await poll(async () => {
      const f = await ficha();
      const p = (f?.plans || []).find((x) => x.id === 'P1');
      return { ok: p?.iniciativa === 'Retro quincenal', p };
    });
    check('c', r.ok, `ficha.plans[P1].iniciativa=${r.p?.iniciativa}`);
  }

  // d. cerrar C2 -> cicloAbierto null, C2 no se auto-publica
  {
    await db.doc('ciclos/C2').update({ activo: false });
    const r = await poll(async () => {
      const f = await ficha();
      return { ok: f && f.encuesta && f.encuesta.cicloAbierto === null, f };
    });
    await sleep(1500); // margen para otros triggers
    const f = await ficha();
    const ok = r.ok && !f.publicaciones?.C2 && f.publicado?.cicloId === 'C1';
    check('d', ok, `cicloAbierto=${JSON.stringify(f?.encuesta?.cicloAbierto)}, publicaciones=${Object.keys(f?.publicaciones || {})}, publicado=${f?.publicado?.cicloId}`);
  }

  // e. publicar / despublicar / regenerar
  {
    const ev = [];
    let ok = true;
    const b = await call('publicarEquipo', { teamId: T, cicloId: 'C2' }, tokB);
    ok = ok && b.error?.status === 'PERMISSION_DENIED';
    ev.push(`coachB publicar -> ${b.error?.status}`);
    const a = await call('publicarEquipo', { teamId: T, cicloId: 'C2' }, tokA);
    let f = await ficha();
    ok = ok && !a.error && a.result.participantes === 1 && f.publicado?.cicloId === 'C2' && !!f.publicaciones.C2?.snapshot;
    ev.push(`coachA publicar C2 -> ${JSON.stringify(a.result || a.error)}, publicado=${f.publicado?.cicloId}`);
    const u = await call('despublicarEquipo', { teamId: T, cicloId: 'C2' }, tokA);
    f = await ficha();
    ok = ok && !u.error && f.publicado?.cicloId === 'C1' && !f.publicaciones.C2;
    ev.push(`despublicar -> ${JSON.stringify(u.result || u.error)}, publicado=${f.publicado?.cicloId}`);
    const oldToken = f.token;
    const g = await call('regenerarEnlaceEquipo', { teamId: T }, tokA);
    const newToken = g.result?.token;
    const oldDoc = await db.collection('portales').doc(oldToken).get();
    f = await ficha();
    const p1 = await poll(async () => {
      const p = await get('planes/P1');
      return { ok: p.portalToken === newToken, p };
    });
    ok =
      ok &&
      !g.error &&
      newToken &&
      newToken !== oldToken &&
      !oldDoc.exists &&
      f.token === newToken &&
      f.publicado?.cicloId === 'C1' &&
      p1.ok;
    ev.push(`regenerar ${oldToken} -> ${newToken}, old exists=${oldDoc.exists}, ficha.publicado=${f.publicado?.cicloId}, P1.portalToken=${p1.p?.portalToken}`);
    check('e', ok, ev.join('; '));
  }

  // f. resolver sin autenticar
  {
    const f = await ficha();
    const r = await call('resolverEnlaceEquipo', { workspaceId: 'coachA', equipoId: T });
    const bad = await call('resolverEnlaceEquipo', { workspaceId: 'coachB', equipoId: T });
    const ok = r.result?.token === f.token && bad.error?.status === 'NOT_FOUND';
    check('f', ok, `token=${r.result?.token} (ficha ${f.token}); workspace ajeno -> ${bad.error?.status}`);
  }

  // g. lo publicado se congela hasta republicar
  {
    const a = await call('publicarEquipo', { teamId: T, cicloId: 'C2' }, tokA);
    const before = (await ficha()).publicado;
    await db.doc('respuestas/r4').set(resp({ e: 2, b: 2, d: 2, t: 2, k: 2, c: 2, pct: 20 }, { cicloId: 'C2', ciclo: 'Q2 2026', orgId: 'coachA' }));
    await db.doc('planes/P1').update({ iniciativa: 'Retro semanal' });
    const r = await poll(async () => {
      const f = await ficha();
      const p = (f?.plans || []).find((x) => x.id === 'P1');
      return { ok: p?.iniciativa === 'Retro semanal', f };
    });
    const after = r.f?.publicado;
    const frozen =
      r.ok &&
      after.cicloId === 'C2' &&
      after.participantes === before.participantes &&
      after.avgTotal === before.avgTotal;
    const re = await call('publicarEquipo', { teamId: T, cicloId: 'C2' }, tokA);
    const repub = (await ficha()).publicado;
    const ok = !a.error && frozen && re.result?.participantes === 2 && repub.participantes === 2 && repub.avgTotal !== before.avgTotal;
    check(
      'g',
      ok,
      `publicado tras publicar: n=${before.participantes} avg=${before.avgTotal}; tras respuesta+plan (plan visible=${r.ok}): n=${after?.participantes} avg=${after?.avgTotal}; ` +
        `republicar -> n=${repub.participantes} avg=${repub.avgTotal}`
    );
  }

  // d2. cerrar un ciclo con la ficha aún sin migrar (datos ya con orgId):
  // la migración perezosa de onCicloWrite publica C1 pero no el ciclo recién cerrado.
  {
    await clearFirestore();
    await hub('/functions/disableBackgroundTriggers');
    try {
      await seedLegacy();
      await seedOrgs();
    } finally {
      await hub('/functions/enableBackgroundTriggers');
    }
    await db.doc('ciclos/C2').update({ activo: false });
    const r = await poll(async () => {
      const f = await ficha();
      return { ok: !!f && !!f.migradoEn && f.encuesta?.cicloAbierto === null, f };
    });
    await sleep(1500);
    const f = await ficha();
    const ok = r.ok && f.token === 'old' && f.data === undefined && !!f.publicaciones?.C1 && !f.publicaciones?.C2 && f.publicado?.cicloId === 'C1';
    check('d2', ok, `ficha=${f?.token}, migrada=${!!f?.migradoEn}, data=${JSON.stringify(f?.data)}, publicaciones=${Object.keys(f?.publicaciones || {})}, publicado=${f?.publicado?.cicloId}`);
  }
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
