import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { setupEnv, seed, seedBase, asCoach } from './helpers.js';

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
});

const coachA = () => asCoach(env, 'coachA', 'orgA');

describe('workspaces: aiEnabled solo lo cambia el servidor', () => {
  it('cambiar marca con aiEnabled true se permite', async () => {
    await seed(env, 'workspaces/orgA', { aiEnabled: true, marca: 'x' });
    await assertSucceeds(setDoc(doc(coachA(), 'workspaces/orgA'), { aiEnabled: true, marca: 'y' }));
  });
  it('poner aiEnabled true sobre false se deniega', async () => {
    await seed(env, 'workspaces/orgA', { aiEnabled: false });
    await assertFails(setDoc(doc(coachA(), 'workspaces/orgA'), { aiEnabled: true }));
  });
  it('crear sin aiEnabled se permite', async () => {
    await assertSucceeds(setDoc(doc(coachA(), 'workspaces/orgA'), { marca: 'y' }));
  });
  it('crear con aiEnabled true se deniega', async () => {
    await assertFails(setDoc(doc(coachA(), 'workspaces/orgA'), { aiEnabled: true }));
  });
});
