import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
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
  await seed(env, 'workspaces_privado/coachA', { webhookUrl: 'https://hooks.example.com/a' });
});

describe('workspaces_privado', () => {
  it('el dueño guarda un webhook https', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(setDoc(doc(db, 'workspaces_privado/coachA'), { webhookUrl: 'https://hooks.example.com/x' }));
  });
  it('el dueño puede vaciar el webhook', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(setDoc(doc(db, 'workspaces_privado/coachA'), { webhookUrl: '' }));
  });
  it('rechaza webhook http', async () => {
    const db = asUser(env, 'coachA');
    await assertFails(setDoc(doc(db, 'workspaces_privado/coachA'), { webhookUrl: 'http://hooks.example.com/x' }));
  });
  it('el dueño lee su documento', async () => {
    await assertSucceeds(getDoc(doc(asUser(env, 'coachA'), 'workspaces_privado/coachA')));
  });
  it('otro coach no lee el documento', async () => {
    await assertFails(getDoc(doc(asUser(env, 'coachB'), 'workspaces_privado/coachA')));
  });
  it('anónimo no lee el documento', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'workspaces_privado/coachA')));
  });
  it('otro coach no escribe el documento', async () => {
    const db = asUser(env, 'coachB');
    await assertFails(setDoc(doc(db, 'workspaces_privado/coachA'), { webhookUrl: 'https://evil.example.com' }));
  });
});
