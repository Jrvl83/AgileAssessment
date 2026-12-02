import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, deleteDoc, getDocs, query, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
import { setupEnv, seed, seedBase, asAnon, asUser } from './helpers.js';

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
  await seed(env, 'reportes/r1', { ownerId: 'coachA', equipoId: 'teamA', equipoNombre: 'Team A' });
  await seed(env, 'reportes/r2', { ownerId: 'coachB', equipoId: 'teamB', equipoNombre: 'Team B' });
  await seed(env, 'portales/tok', { ownerId: 'coachA', teamId: 'teamA', teamName: 'Team A', token: 'tok' });
  await seed(env, 'portales/tok2', { ownerId: 'coachB', teamId: 'teamB', teamName: 'Team B', token: 'tok2' });
  await seed(env, 'planes/p1', {
    equipoId: 'teamA',
    ownerId: 'coachA',
    iniciativa: 'x',
    estado: 'pendiente',
    portalToken: 'tok',
  });
});

describe('reportes', () => {
  it('anónimo abre un reporte por token', async () => {
    await assertSucceeds(getDoc(doc(asAnon(env), 'reportes/r1')));
  });
  it('anónimo no puede listar reportes', async () => {
    await assertFails(getDocs(collection(asAnon(env), 'reportes')));
  });
  it('coach lista sus reportes filtrando por ownerId', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(getDocs(query(collection(db, 'reportes'), where('ownerId', '==', 'coachA'))));
  });
  it('coach no puede listar reportes sin filtro', async () => {
    await assertFails(getDocs(collection(asUser(env, 'coachA'), 'reportes')));
  });
  it('coach no lista reportes de otro coach', async () => {
    const db = asUser(env, 'coachA');
    await assertFails(getDocs(query(collection(db, 'reportes'), where('ownerId', '==', 'coachB'))));
  });
  it('super_admin lista todos los reportes', async () => {
    await assertSucceeds(getDocs(collection(asUser(env, 'root'), 'reportes')));
  });
  it('coach no crea reporte a nombre de otro', async () => {
    await assertFails(setDoc(doc(asUser(env, 'coachA'), 'reportes/x'), { ownerId: 'coachB' }));
  });
  it('coach crea reporte propio', async () => {
    await assertSucceeds(setDoc(doc(asUser(env, 'coachA'), 'reportes/x'), { ownerId: 'coachA' }));
  });
});

describe('portales', () => {
  it('anónimo abre un portal por token', async () => {
    await assertSucceeds(getDoc(doc(asAnon(env), 'portales/tok')));
  });
  it('anónimo no puede listar portales', async () => {
    await assertFails(getDocs(collection(asAnon(env), 'portales')));
  });
  it('coach lista sus portales filtrando por ownerId', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(getDocs(query(collection(db, 'portales'), where('ownerId', '==', 'coachA'))));
  });
  it('coach no puede listar portales sin filtro', async () => {
    await assertFails(getDocs(collection(asUser(env, 'coachA'), 'portales')));
  });
  it('el dueño no puede crear un portal (solo servidor)', async () => {
    await assertFails(setDoc(doc(asUser(env, 'coachA'), 'portales/nuevo'), { ownerId: 'coachA', teamId: 'teamA' }));
  });
  it('el dueño no puede actualizar un portal', async () => {
    await assertFails(updateDoc(doc(asUser(env, 'coachA'), 'portales/tok'), { teamName: 'X' }));
  });
  it('el dueño no puede eliminar un portal', async () => {
    await assertFails(deleteDoc(doc(asUser(env, 'coachA'), 'portales/tok')));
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
});

describe('portalIndex', () => {
  it('nadie lee ni escribe el índice desde el cliente', async () => {
    await seed(env, 'portalIndex/teamA', { token: 'tok' });
    await assertFails(getDoc(doc(asAnon(env), 'portalIndex/teamA')));
    await assertFails(getDoc(doc(asUser(env, 'coachA'), 'portalIndex/teamA')));
    await assertFails(setDoc(doc(asUser(env, 'coachA'), 'portalIndex/teamA'), { token: 'x' }));
  });
});
