import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, deleteDoc, getDocs, query, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
import { setupEnv, seed, seedBase, asAnon, asCoach, asRoot } from './helpers.js';

let env;
beforeAll(async () => {
  env = await setupEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seedBase(env);
  await seed(env, 'reportes/r1', { ownerId: 'coachA', orgId: 'orgA', equipoId: 'teamA', equipoNombre: 'Team A' });
  await seed(env, 'reportes/r2', { ownerId: 'coachB', orgId: 'orgB', equipoId: 'teamB', equipoNombre: 'Team B' });
  await seed(env, 'portales/tok', { ownerId: 'coachA', orgId: 'orgA', teamId: 'teamA', teamName: 'Team A', token: 'tok' });
  await seed(env, 'portales/tok2', { ownerId: 'coachB', orgId: 'orgB', teamId: 'teamB', teamName: 'Team B', token: 'tok2' });
  await seed(env, 'planes/p1', {
    equipoId: 'teamA',
    ownerId: 'coachA',
    orgId: 'orgA',
    iniciativa: 'x',
    estado: 'pendiente',
    portalToken: 'tok',
  });
});

const coachA = () => asCoach(env, 'coachA', 'orgA');

describe('reportes', () => {
  it('anónimo abre un reporte por token', async () => {
    await assertSucceeds(getDoc(doc(asAnon(env), 'reportes/r1')));
  });
  it('anónimo no puede listar reportes', async () => {
    await assertFails(getDocs(collection(asAnon(env), 'reportes')));
  });
  it('coach lista los reportes de su org filtrando por orgId', async () => {
    await assertSucceeds(getDocs(query(collection(coachA(), 'reportes'), where('orgId', '==', 'orgA'))));
  });
  it('coach no puede listar reportes sin filtro', async () => {
    await assertFails(getDocs(collection(coachA(), 'reportes')));
  });
  it('coach no lista reportes de otra org', async () => {
    await assertFails(getDocs(query(collection(coachA(), 'reportes'), where('orgId', '==', 'orgB'))));
  });
  it('super_admin lista todos los reportes', async () => {
    await assertSucceeds(getDocs(collection(asRoot(env), 'reportes')));
  });
  it('coach no crea reporte en otra org', async () => {
    await assertFails(setDoc(doc(coachA(), 'reportes/x'), { ownerId: 'coachA', orgId: 'orgB' }));
  });
  it('coach crea reporte en su org', async () => {
    await assertSucceeds(setDoc(doc(coachA(), 'reportes/x'), { ownerId: 'coachA', orgId: 'orgA' }));
  });
  it('org vencida no crea reportes', async () => {
    await assertFails(setDoc(doc(asCoach(env, 'coachV', 'orgV'), 'reportes/x'), { ownerId: 'coachV', orgId: 'orgV' }));
  });
  it('coach borra (revoca) un reporte de su org, no de otra', async () => {
    await assertFails(deleteDoc(doc(coachA(), 'reportes/r2')));
    await assertSucceeds(deleteDoc(doc(coachA(), 'reportes/r1')));
  });
  it('nadie actualiza reportes', async () => {
    await assertFails(updateDoc(doc(coachA(), 'reportes/r1'), { equipoNombre: 'X' }));
  });
});

describe('portales', () => {
  it('anónimo abre un portal por token', async () => {
    await assertSucceeds(getDoc(doc(asAnon(env), 'portales/tok')));
  });
  it('anónimo no puede listar portales', async () => {
    await assertFails(getDocs(collection(asAnon(env), 'portales')));
  });
  it('coach lista los portales de su org filtrando por orgId', async () => {
    await assertSucceeds(getDocs(query(collection(coachA(), 'portales'), where('orgId', '==', 'orgA'))));
  });
  it('coach no lista portales de otra org', async () => {
    await assertFails(getDocs(query(collection(coachA(), 'portales'), where('orgId', '==', 'orgB'))));
  });
  it('coach no puede listar portales sin filtro', async () => {
    await assertFails(getDocs(collection(coachA(), 'portales')));
  });
  it('el dueño no puede crear un portal (solo servidor)', async () => {
    await assertFails(setDoc(doc(coachA(), 'portales/nuevo'), { ownerId: 'coachA', orgId: 'orgA', teamId: 'teamA' }));
  });
  it('el dueño no puede actualizar un portal', async () => {
    await assertFails(updateDoc(doc(coachA(), 'portales/tok'), { teamName: 'X' }));
  });
  it('el dueño no puede eliminar un portal', async () => {
    await assertFails(deleteDoc(doc(coachA(), 'portales/tok')));
  });
});

describe('planes desde el portal (regresión)', () => {
  it('anónimo con token válido actualiza solo el estado', async () => {
    await assertSucceeds(
      updateDoc(doc(asAnon(env), 'planes/p1'), {
        estado: 'en-curso',
        updatedByTeam: true,
        updatedByTeamAt: serverTimestamp(),
      }),
    );
  });
  it('anónimo con token válido no cambia otros campos', async () => {
    await assertFails(updateDoc(doc(asAnon(env), 'planes/p1'), { estado: 'en-curso', iniciativa: 'hack' }));
  });
  it('anónimo con token de otro equipo no actualiza', async () => {
    await seed(env, 'planes/p1', { equipoId: 'teamA', orgId: 'orgA', estado: 'pendiente', portalToken: 'tok2' });
    await assertFails(updateDoc(doc(asAnon(env), 'planes/p1'), { estado: 'en-curso' }));
  });
});

describe('portalIndex', () => {
  it('nadie lee ni escribe el índice desde el cliente', async () => {
    await seed(env, 'portalIndex/teamA', { token: 'tok' });
    await assertFails(getDoc(doc(asAnon(env), 'portalIndex/teamA')));
    await assertFails(getDoc(doc(coachA(), 'portalIndex/teamA')));
    await assertFails(setDoc(doc(coachA(), 'portalIndex/teamA'), { token: 'x' }));
  });
});
