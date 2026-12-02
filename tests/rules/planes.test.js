import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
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
  await seed(env, 'planes/p1', { equipoId: 'teamA', ownerId: 'coachA', iniciativa: 'x', estado: 'pendiente' });
});

const plan = (over = {}) => ({ equipoId: 'teamA', ownerId: 'coachA', iniciativa: 'y', estado: 'pendiente', ...over });

describe('planes', () => {
  it('coach lista sus planes filtrando por ownerId', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(getDocs(query(collection(db, 'planes'), where('ownerId', '==', 'coachA'))));
  });
  it('coach no lista planes sin filtro', async () => {
    await assertFails(getDocs(collection(asUser(env, 'coachA'), 'planes')));
  });
  it('otro coach no lista planes ajenos', async () => {
    const db = asUser(env, 'coachB');
    await assertFails(getDocs(query(collection(db, 'planes'), where('ownerId', '==', 'coachA'))));
  });
  it('super_admin lista todos', async () => {
    await assertSucceeds(getDocs(collection(asUser(env, 'root'), 'planes')));
  });
  it('coach crea plan propio en su equipo', async () => {
    await assertSucceeds(addDoc(collection(asUser(env, 'coachA'), 'planes'), plan()));
  });
  it('coach no crea plan sin ownerId', async () => {
    const { ownerId, ...noOwner } = plan();
    await assertFails(addDoc(collection(asUser(env, 'coachA'), 'planes'), noOwner));
  });
  it('coach no crea plan en equipo ajeno', async () => {
    await assertFails(addDoc(collection(asUser(env, 'coachB'), 'planes'), plan({ ownerId: 'coachB' })));
  });
  it('el dueño actualiza su plan', async () => {
    await assertSucceeds(updateDoc(doc(asUser(env, 'coachA'), 'planes/p1'), { estado: 'completado' }));
  });
  it('el dueño no puede cambiar el ownerId', async () => {
    await assertFails(updateDoc(doc(asUser(env, 'coachA'), 'planes/p1'), { ownerId: 'coachB' }));
  });
  it('anónimo sin token no actualiza', async () => {
    await assertFails(updateDoc(doc(asAnon(env), 'planes/p1'), { estado: 'completado' }));
  });
});
