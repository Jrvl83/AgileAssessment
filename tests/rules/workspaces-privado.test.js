import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { setupEnv, seed, seedBase, asAnon, asCoach } from './helpers.js';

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
  await seed(env, 'workspaces_privado/orgA', { webhookUrl: 'https://hooks.example.com/a' });
});

const coachA = () => asCoach(env, 'coachA', 'orgA');
const coachB = () => asCoach(env, 'coachB', 'orgB');

describe('workspaces_privado', () => {
  it('el dueño guarda un webhook https', async () => {
    await assertSucceeds(setDoc(doc(coachA(), 'workspaces_privado/orgA'), { webhookUrl: 'https://hooks.example.com/x' }));
  });
  it('el dueño puede vaciar el webhook', async () => {
    await assertSucceeds(setDoc(doc(coachA(), 'workspaces_privado/orgA'), { webhookUrl: '' }));
  });
  it('rechaza webhook http', async () => {
    await assertFails(setDoc(doc(coachA(), 'workspaces_privado/orgA'), { webhookUrl: 'http://hooks.example.com/x' }));
  });
  it('rechaza campos distintos de webhookUrl', async () => {
    await assertFails(setDoc(doc(coachA(), 'workspaces_privado/orgA'), { webhookUrl: '', otro: 1 }));
  });
  it('el dueño lee su documento', async () => {
    await assertSucceeds(getDoc(doc(coachA(), 'workspaces_privado/orgA')));
  });
  it('otro coach no lee el documento', async () => {
    await assertFails(getDoc(doc(coachB(), 'workspaces_privado/orgA')));
  });
  it('anónimo no lee el documento', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'workspaces_privado/orgA')));
  });
  it('otro coach no escribe el documento', async () => {
    await assertFails(setDoc(doc(coachB(), 'workspaces_privado/orgA'), { webhookUrl: 'https://evil.example.com' }));
  });
  it('org vencida no escribe el webhook', async () => {
    await assertFails(setDoc(doc(asCoach(env, 'coachV', 'orgV'), 'workspaces_privado/orgV'), { webhookUrl: '' }));
  });
});
