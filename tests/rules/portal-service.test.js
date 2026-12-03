import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createRequire } from 'node:module';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const req = createRequire(new URL('../../functions/package.json', import.meta.url));
const admin = req('firebase-admin');
const { FieldValue, Timestamp } = req('firebase-admin/firestore');
const svc = req('./lib/portal-service.js');

let db;
beforeAll(() => {
  if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-assessment' });
  db = admin.firestore();
});
afterAll(async () => {
  await clear();
  await Promise.all(admin.apps.map((a) => a.delete()));
});

async function clear() {
  for (const c of ['equipos', 'ciclos', 'workspaces', 'configuraciones', 'organizaciones', 'respuestas', 'planes', 'portales', 'portalIndex']) {
    const snap = await db.collection(c).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
}

const resp = (ciclo, cicloId, pct) => ({
  equipoId: 'teamA',
  ownerId: 'coachA',
  ciclo,
  cicloId,
  scoreTotalPct: pct,
  scoreEventos: 3,
  scoreEquipo: 3,
  scoreArtefactos: 3,
  scoreMejora: 3,
  scoreRoles: 3,
});

beforeEach(async () => {
  await clear();
  await db.doc('equipos/teamA').set({ nombre: 'Team A', activo: true, ownerId: 'coachA', orgId: 'orgA' });
  await db.doc('ciclos/c1').set({ nombre: 'Q1', activo: false, ownerId: 'coachA', orgId: 'orgA', creadoEn: Timestamp.fromMillis(1000) });
  await db.doc('ciclos/c2').set({ nombre: 'Q2', activo: true, ownerId: 'coachA', orgId: 'orgA', creadoEn: Timestamp.fromMillis(2000) });
  await db.doc('workspaces/orgA').set({ anonymityMode: 'anonimo', marca: 'M', briefingTexto: 'brief', webhookUrl: 'https://secreto' });
  await db.doc('configuraciones/orgA').set({ customQuestions: { custom_1: { texto: 'x' } }, questionOverrides: {} });
  await db.doc('organizaciones/orgA').set({ suscripcion: { estado: 'activa', venceEn: null } });
  await db.doc('respuestas/r1').set(resp('Q1', 'c1', 50));
  await db.doc('respuestas/r2').set(resp('Q1', 'c1', 70));
  await db.doc('respuestas/r3').set(resp('Q2', 'c2', 80));
  await db.doc('planes/p1').set({ equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'i', ciclo: 'Q1' });
  await db.doc('portales/tok').set({ teamId: 'teamA', ownerId: 'coachA', orgId: 'orgA', data: { avgTotal: 99 } });
});

const get = async (p) => (await db.doc(p).get()).data();

describe('portal-service', () => {
  it('migrateAll limpia data, publica ciclos cerrados y es idempotente', async () => {
    const r = await svc.migrateAll(db);
    expect(r).toEqual({ fichas: 0, publicados: 1, limpiadas: 1, planes: 1, huerfanas: 0, duplicadas: 0, errores: 0 });
    const f = await get('portales/tok');
    expect(f.data).toBeUndefined();
    expect(Object.keys(f.publicaciones)).toEqual(['c1']);
    expect(f.publicado.cicloId).toBe('c1');
    expect(f.publicado.participantes).toBe(2);
    expect(f.encuesta.cicloAbierto.id).toBe('c2');
    expect(f.encuesta.anonymityMode).toBe('anonimo');
    expect(f.branding.marca).toBe('M');
    expect(f.orgId).toBe('orgA');
    expect(f.encuesta).toMatchObject({ briefingTexto: 'brief', disponible: true, motivo: null, venceEn: null });
    expect(f.encuesta.customQuestions).toEqual({ custom_1: { texto: 'x' } });
    expect(JSON.stringify(f)).not.toContain('secreto');
    expect(f.plans).toHaveLength(1);
    expect(f.createdAt).toBeUndefined();
    const r2 = await svc.migrateAll(db);
    expect(r2).toEqual({ fichas: 0, publicados: 0, limpiadas: 0, planes: 0, huerfanas: 0, duplicadas: 0, errores: 0 });
    const g = await get('portales/tok');
    expect(Object.keys(g.publicaciones)).toEqual(['c1']);
    expect(g.publicaciones.c1.publicadoPor).toBe('migracion');
  });

  it('migrateAll crea ficha para equipos sin ella', async () => {
    await db.doc('portales/tok').delete();
    const r = await svc.migrateAll(db);
    expect(r.fichas).toBe(1);
    expect(r.limpiadas).toBe(0);
    const snap = await db.collection('portales').where('teamId', '==', 'teamA').get();
    expect(snap.size).toBe(1);
  });

  it('publish y unpublish alternan el resultado visible', async () => {
    await svc.migrateAll(db);
    const r = await svc.publish(db, { teamId: 'teamA', cicloId: 'c2', uid: 'coachA' });
    expect(r.participantes).toBe(1);
    let f = await get('portales/tok');
    expect(f.publicado.cicloId).toBe('c2');
    expect(f.evolucion).toHaveLength(2);
    expect(typeof f.publicado.publicadoAt.toDate).toBe('function');
    await svc.unpublish(db, { teamId: 'teamA', cicloId: 'c2' });
    f = await get('portales/tok');
    expect(f.publicado.cicloId).toBe('c1');
  });

  it('despublicar todo deja publicado null y evolucion vacia', async () => {
    await svc.migrateAll(db);
    await svc.publish(db, { teamId: 'teamA', cicloId: 'c2', uid: 'coachA' });
    await svc.unpublish(db, { teamId: 'teamA', cicloId: 'c1' });
    await svc.unpublish(db, { teamId: 'teamA', cicloId: 'c2' });
    const f = await get('portales/tok');
    expect(f.publicado).toBeNull();
    expect(f.evolucion).toEqual([]);
  });

  it('publish sin respuestas rechaza con sin-respuestas', async () => {
    await db.doc('ciclos/c3').set({ nombre: 'Q3', activo: false, ownerId: 'coachA', orgId: 'orgA' });
    await expect(svc.publish(db, { teamId: 'teamA', cicloId: 'c3', uid: 'coachA' })).rejects.toMatchObject({
      code: 'sin-respuestas',
    });
  });

  it('regenerate cambia el token y conserva publicaciones', async () => {
    await svc.migrateAll(db);
    const nuevo = await svc.regenerate(db, 'teamA');
    expect(nuevo).not.toBe('tok');
    expect((await db.doc('portales/tok').get()).exists).toBe(false);
    expect((await get('planes/p1')).portalToken).toBe(nuevo);
    const f = await get(`portales/${nuevo}`);
    expect(Object.keys(f.publicaciones)).toEqual(['c1']);
    expect(f.publicado.cicloId).toBe('c1');
    expect(f.createdAt).toBeDefined();
  });

  it('regenerate de un equipo sin orgId rechaza con equipo-sin-org y no toca la ficha', async () => {
    await db.doc('equipos/teamSin').set({ nombre: 'Sin', activo: true, ownerId: 'coachA' });
    await expect(svc.regenerate(db, 'teamSin')).rejects.toMatchObject({ code: 'equipo-sin-org' });
    expect((await db.doc('portales/tok').get()).exists).toBe(true);
  });

  it('ensurePortal dos veces devuelve el mismo token', async () => {
    const a = await svc.ensurePortal(db, 'teamA');
    const b = await svc.ensurePortal(db, 'teamA');
    expect(a).toBe('tok');
    expect(b).toBe(a);
  });

  it('syncPlanToken solo escribe si difiere', async () => {
    await svc.ensurePortal(db, 'teamA');
    await svc.syncPlanToken(db, 'p1', { equipoId: 'teamA', portalToken: 'otro' });
    expect((await get('planes/p1')).portalToken).toBe('tok');
    const before = (await db.doc('planes/p1').get()).updateTime.toMillis();
    await svc.syncPlanToken(db, 'p1', { equipoId: 'teamA', portalToken: 'tok' });
    expect((await db.doc('planes/p1').get()).updateTime.toMillis()).toBe(before);
  });

  it('migrateAll no re-publica ciclos de equipos con ficha creada despues de migrar', async () => {
    await svc.migrateAll(db);
    await db.doc('equipos/teamB').set({ nombre: 'Team B', activo: true, ownerId: 'coachA', orgId: 'orgA' });
    const token = await svc.ensurePortal(db, 'teamB');
    await db.doc('respuestas/rb').set({ ...resp('Q1', 'c1', 60), equipoId: 'teamB' });
    await svc.rebuildPortal(db, 'teamB');
    await svc.migrateAll(db);
    expect((await get(`portales/${token}`)).publicaciones).toEqual({});
    expect((await get(`portales/${token}`)).publicado).toBeNull();
  });

  it('migrateAll no migra una ficha con publicaciones aunque falte migradoEn', async () => {
    await db.doc('portales/tok').set({ teamId: 'teamA', ownerId: 'coachA', orgId: 'orgA', publicaciones: {} });
    await svc.migrateAll(db);
    expect((await get('portales/tok')).publicaciones).toEqual({});
  });

  it('rebuild sobre una ficha eliminada no la recrea', async () => {
    await svc.migrateAll(db);
    const nuevo = await svc.regenerate(db, 'teamA');
    const team = { id: 'teamA', ...(await get('equipos/teamA')) };
    await svc._rebuildRef(db, db.doc('portales/tok'), team);
    expect((await db.doc('portales/tok').get()).exists).toBe(false);
    expect((await db.doc(`portales/${nuevo}`).get()).exists).toBe(true);
  });

  it('plans excluye planes de ciclos no publicados', async () => {
    await db.doc('planes/p2').set({ equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'j', ciclo: 'Q2' });
    await svc.migrateAll(db);
    const ids = (await get('portales/tok')).plans.map((p) => p.id);
    expect(ids).toContain('p1');
    expect(ids).not.toContain('p2');
  });

  it('publicado no expone campos a nivel de respuesta', async () => {
    await db.doc('respuestas/r1').set({ ...resp('Q1', 'c1', 50), participante: 'Ana', comentarios: 'secreto', respuestas: { a: 1 } });
    await svc.migrateAll(db);
    const f = await get('portales/tok');
    const pub = f.publicado;
    expect(JSON.stringify(pub)).not.toMatch(/Ana|secreto/);
    expect(JSON.stringify(f.publicaciones)).not.toMatch(/Ana|secreto|"participante"|comentarios/);
    ['participante', 'comentarios', 'respuestas'].forEach((k) => expect(pub[k]).toBeUndefined());
  });

  it('ficha legada reconstruida por rebuildPortal (trigger) se migra de forma perezosa', async () => {
    await svc.rebuildPortal(db, 'teamA');
    const f = await get('portales/tok');
    expect(f.data).toBeUndefined();
    expect(Object.keys(f.publicaciones)).toEqual(['c1']);
    expect(f.publicaciones.c1.publicadoPor).toBe('migracion');
    expect(f.migradoEn).toBeDefined();
    expect(f.encuesta.cicloAbierto.id).toBe('c2');
    const r = await svc.migrateAll(db);
    expect(r.publicados).toBe(0);
    expect(Object.keys((await get('portales/tok')).publicaciones)).toEqual(['c1']);
  });

  it('ensurePortal de un equipo sin ficha publica sus ciclos cerrados con respuestas', async () => {
    await db.doc('portales/tok').delete();
    const token = await svc.ensurePortal(db, 'teamA');
    const f = await get(`portales/${token}`);
    expect(Object.keys(f.publicaciones)).toEqual(['c1']);
    expect(f.migradoEn).toBeDefined();
    expect(f.publicado.cicloId).toBe('c1');
  });

  it('dos ensurePortal en paralelo sin ficha crean una sola ficha', async () => {
    await db.doc('portales/tok').delete();
    const [a, b] = await Promise.all([svc.ensurePortal(db, 'teamA'), svc.ensurePortal(db, 'teamA')]);
    expect(a).toBe(b);
    const snap = await db.collection('portales').where('teamId', '==', 'teamA').get();
    expect(snap.size).toBe(1);
    expect((await get('portalIndex/teamA')).token).toBe(a);
  });

  it('equipo legado con dos fichas queda con una sola tras ensurePortal', async () => {
    await db.doc('portales/zzz').set({ teamId: 'teamA', ownerId: 'coachA', orgId: 'orgA', data: { x: 1 } });
    const token = await svc.ensurePortal(db, 'teamA');
    const snap = await db.collection('portales').where('teamId', '==', 'teamA').get();
    expect(snap.size).toBe(1);
    expect(snap.docs[0].id).toBe(token);
    expect((await get('portalIndex/teamA')).token).toBe(token);
  });

  it('regenerate actualiza portalIndex', async () => {
    await svc.ensurePortal(db, 'teamA');
    const nuevo = await svc.regenerate(db, 'teamA');
    expect((await get('portalIndex/teamA')).token).toBe(nuevo);
    expect(await svc.ensurePortal(db, 'teamA')).toBe(nuevo);
  });

  // C1: lo publicado queda congelado hasta republicar.
  it('una respuesta tardía no cambia lo publicado hasta republicar', async () => {
    await svc.migrateAll(db);
    await svc.publish(db, { teamId: 'teamA', cicloId: 'c2', uid: 'coachA' });
    const antes = await get('portales/tok');
    expect(antes.publicaciones.c2.snapshot.participantes).toBe(1);
    await db.doc('respuestas/r4').set(resp('Q2', 'c2', 20));
    await db.doc('respuestas/r5').set(resp('Q1', 'c1', 10));
    await svc.ensurePortal(db, 'teamA');
    await svc.rebuildPortal(db, 'teamA');
    let f = await get('portales/tok');
    expect(f.publicado.participantes).toBe(1);
    expect(f.publicado.avgTotal).toBe(80);
    expect(f.evolucion).toEqual(antes.evolucion);
    expect(f.evolucion.map((e) => e.count)).toEqual([2, 1]);
    const r = await svc.publish(db, { teamId: 'teamA', cicloId: 'c2', uid: 'coachA' });
    expect(r.participantes).toBe(2);
    f = await get('portales/tok');
    expect(f.publicado.participantes).toBe(2);
    expect(f.publicado.avgTotal).toBe(50);
    expect(f.evolucion.map((e) => e.count)).toEqual([2, 2]);
  });

  it('una entrada publicada sin snapshot se congela en la siguiente reconstrucción', async () => {
    await db.doc('portales/tok').set({ teamId: 'teamA', ownerId: 'coachA', orgId: 'orgA', publicaciones: { c1: { publicadoPor: 'u' } } });
    await svc.rebuildPortal(db, 'teamA');
    expect((await get('portales/tok')).publicaciones.c1.snapshot.participantes).toBe(2);
    await db.doc('respuestas/r5').set(resp('Q1', 'c1', 10));
    await svc.rebuildPortal(db, 'teamA');
    expect((await get('portales/tok')).publicado.participantes).toBe(2);
  });

  // I1: planes previos al lanzamiento reciben portalToken.
  it('migrateAll pone portalToken a los planes del equipo', async () => {
    await db.doc('planes/p3').set({ equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'k', ciclo: 'Q2', portalToken: 'viejo' });
    const r = await svc.migrateAll(db);
    expect(r.planes).toBe(2);
    expect((await get('planes/p1')).portalToken).toBe('tok');
    expect((await get('planes/p3')).portalToken).toBe('tok');
  });

  it('ensurePortal que crea la ficha pone portalToken a los planes existentes', async () => {
    await db.doc('portales/tok').delete();
    const token = await svc.ensurePortal(db, 'teamA');
    expect((await get('planes/p1')).portalToken).toBe(token);
  });

  it('ensurePortal que indexa una ficha legada pone portalToken a los planes', async () => {
    await svc.ensurePortal(db, 'teamA');
    expect((await get('planes/p1')).portalToken).toBe('tok');
  });

  // I2: limpieza de todas las fichas.
  it('migrateAll borra fichas huérfanas y duplicadas no indexadas', async () => {
    await db.doc('portales/ghost').set({ teamId: 'borrado', ownerId: 'coachA', orgId: 'orgA', data: { x: 1 } });
    await db.doc('portales/sinteam').set({ ownerId: 'coachA', orgId: 'orgA' });
    await svc.ensurePortal(db, 'teamA');
    await db.doc('portales/dup').set({ teamId: 'teamA', ownerId: 'coachA', orgId: 'orgA', data: { x: 1 } });
    const r = await svc.migrateAll(db);
    expect(r.huerfanas).toBe(2);
    expect(r.duplicadas).toBe(1);
    expect(r.errores).toBe(0);
    expect((await db.doc('portales/ghost').get()).exists).toBe(false);
    expect((await db.doc('portales/sinteam').get()).exists).toBe(false);
    expect((await db.doc('portales/dup').get()).exists).toBe(false);
    expect((await db.doc('portales/tok').get()).exists).toBe(true);
  });

  it('migrateAll sigue con los demás equipos si uno falla y no borra sus fichas', async () => {
    await db.doc('equipos/teamBad').set({ nombre: 'Bad', activo: true, ownerId: 5, orgId: 'a/b' });
    await db.doc('portales/bad1').set({ teamId: 'teamBad', ownerId: 5, orgId: 'a/b', data: { avgTotal: 1 } });
    await db.doc('portales/bad2').set({ teamId: 'teamBad', ownerId: 5, orgId: 'a/b', data: { avgTotal: 2 } });
    const r = await svc.migrateAll(db);
    expect(r.errores).toBe(1);
    expect(r.publicados).toBe(1);
    expect((await get('portales/tok')).data).toBeUndefined();
    const bad = await db.collection('portales').where('teamId', '==', 'teamBad').get();
    expect(bad.size).toBeGreaterThanOrEqual(1);
    bad.docs.forEach((d) => expect(d.data().data).toBeUndefined());
  });

  it('migrateAll conserva la ficha de un equipo sin orgId pero le quita data', async () => {
    await db.doc('equipos/teamSinOrg').set({ nombre: 'X', activo: true });
    await db.doc('portales/so').set({ teamId: 'teamSinOrg', data: { avgTotal: 3 } });
    const r = await svc.migrateAll(db);
    expect(r.errores).toBe(0);
    expect(r.limpiadas).toBe(2);
    const f = await db.doc('portales/so').get();
    expect(f.exists).toBe(true);
    expect(f.data().data).toBeUndefined();
    expect(f.data().teamId).toBe('teamSinOrg');
  });

  // I3: cerrar el ciclo no lo auto-publica en una ficha legada.
  it('ensurePortal con excludeFromMigration no publica el ciclo recién cerrado', async () => {
    await db.doc('ciclos/c2').update({ activo: false });
    await svc.ensurePortal(db, 'teamA', { excludeFromMigration: ['c2'] });
    const f = await get('portales/tok');
    expect(Object.keys(f.publicaciones)).toEqual(['c1']);
    expect(f.migradoEn).toBeDefined();
    await svc.migrateAll(db);
    expect(Object.keys((await get('portales/tok')).publicaciones)).toEqual(['c1']);
  });

  it('ficha nueva lleva orgId y la ficha refleja org vencida', async () => {
    await db.doc('portales/tok').delete();
    await db.doc('organizaciones/orgA').set({ suscripcion: { estado: 'prueba', venceEn: Timestamp.fromMillis(Date.now() - 1000) } });
    const token = await svc.ensurePortal(db, 'teamA');
    const f = await get(`portales/${token}`);
    expect(f.orgId).toBe('orgA');
    expect(f.ownerId).toBe('coachA');
    expect(f.encuesta).toMatchObject({ disponible: false, motivo: 'org-no-activa' });
    expect(typeof f.encuesta.venceEn).toBe('number');
  });

  it('equipo sin orgId no genera ficha (se omite)', async () => {
    await db.doc('equipos/teamSinOrg2').set({ nombre: 'S', activo: true, ownerId: 'coachA' });
    expect(await svc.ensurePortal(db, 'teamSinOrg2')).toBeNull();
    const snap = await db.collection('portales').where('teamId', '==', 'teamSinOrg2').get();
    expect(snap.empty).toBe(true);
  });
});

