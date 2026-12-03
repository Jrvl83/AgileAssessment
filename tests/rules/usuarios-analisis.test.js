import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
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
  await seed(env, 'analisis_ia/teamA_Q1', { ownerId: 'coachA', orgId: 'orgA', teamId: 'teamA', narrativa: 'x' });
});

const coachA = () => asCoach(env, 'coachA', 'orgA');

describe('usuarios', () => {
  it('coach lee su propio documento', async () => {
    await assertSucceeds(getDoc(doc(coachA(), 'usuarios/coachA')));
  });
  it('coach no lee el documento de otro coach', async () => {
    await assertFails(getDoc(doc(coachA(), 'usuarios/coachB')));
  });
  it('coach no lista usuarios', async () => {
    await assertFails(getDocs(collection(coachA(), 'usuarios')));
  });
  it('coach no escribe usuarios (ni el suyo)', async () => {
    await assertFails(updateDoc(doc(coachA(), 'usuarios/coachA'), { role: 'super_admin' }));
  });
  it('super_admin lista y escribe usuarios', async () => {
    await assertSucceeds(getDocs(collection(asRoot(env), 'usuarios')));
    await assertSucceeds(setDoc(doc(asRoot(env), 'usuarios/coachB'), { activo: false }, { merge: true }));
  });
});

describe('analisis_ia', () => {
  it('el coach de la org lee su análisis', async () => {
    await assertSucceeds(getDoc(doc(coachA(), 'analisis_ia/teamA_Q1')));
    await assertSucceeds(getDocs(query(collection(coachA(), 'analisis_ia'), where('orgId', '==', 'orgA'))));
  });
  it('otro coach no lee el análisis', async () => {
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'analisis_ia/teamA_Q1')));
  });
  it('anónimo no lee el análisis', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'analisis_ia/teamA_Q1')));
  });
  it('super_admin lee el análisis', async () => {
    await assertSucceeds(getDoc(doc(asRoot(env), 'analisis_ia/teamA_Q1')));
  });
  it('nadie escribe análisis desde el cliente', async () => {
    await assertFails(setDoc(doc(coachA(), 'analisis_ia/teamA_Q2'), { orgId: 'orgA' }));
  });
});

describe('auditLog', () => {
  it('solo super_admin lee; nadie escribe', async () => {
    await seed(env, 'auditLog/a1', { accion: 'x' });
    await assertFails(getDoc(doc(coachA(), 'auditLog/a1')));
    await assertSucceeds(getDoc(doc(asRoot(env), 'auditLog/a1')));
    await assertFails(setDoc(doc(asRoot(env), 'auditLog/a2'), { accion: 'y' }));
  });
});
