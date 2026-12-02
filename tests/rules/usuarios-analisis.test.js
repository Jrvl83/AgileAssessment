import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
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
  await seed(env, 'analisis_ia/teamA_Q1', { ownerId: 'coachA', teamId: 'teamA', narrativa: 'x' });
});

describe('usuarios', () => {
  it('coach lee su propio documento', async () => {
    await assertSucceeds(getDoc(doc(asUser(env, 'coachA'), 'usuarios/coachA')));
  });
  it('coach no lee el documento de otro coach', async () => {
    await assertFails(getDoc(doc(asUser(env, 'coachA'), 'usuarios/coachB')));
  });
  it('coach no lista usuarios', async () => {
    await assertFails(getDocs(collection(asUser(env, 'coachA'), 'usuarios')));
  });
  it('super_admin lista usuarios', async () => {
    await assertSucceeds(getDocs(collection(asUser(env, 'root'), 'usuarios')));
  });
});

describe('analisis_ia', () => {
  it('el dueño lee su análisis', async () => {
    await assertSucceeds(getDoc(doc(asUser(env, 'coachA'), 'analisis_ia/teamA_Q1')));
  });
  it('otro coach no lee el análisis', async () => {
    await assertFails(getDoc(doc(asUser(env, 'coachB'), 'analisis_ia/teamA_Q1')));
  });
  it('anónimo no lee el análisis', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'analisis_ia/teamA_Q1')));
  });
  it('super_admin lee el análisis', async () => {
    await assertSucceeds(getDoc(doc(asUser(env, 'root'), 'analisis_ia/teamA_Q1')));
  });
});
