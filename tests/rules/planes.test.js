import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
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
  await seed(env, 'planes/p1', { equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'x', estado: 'pendiente' });
});

const plan = (over = {}) => ({ equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'y', estado: 'pendiente', ...over });
const coachA = () => asCoach(env, 'coachA', 'orgA');
const coachB = () => asCoach(env, 'coachB', 'orgB');

describe('planes', () => {
  it('coach lista los planes de su org filtrando por orgId', async () => {
    await assertSucceeds(getDocs(query(collection(coachA(), 'planes'), where('orgId', '==', 'orgA'))));
  });
  it('coach no lista planes sin filtro', async () => {
    await assertFails(getDocs(collection(coachA(), 'planes')));
  });
  it('otro coach no lista planes de otra org', async () => {
    await assertFails(getDocs(query(collection(coachB(), 'planes'), where('orgId', '==', 'orgA'))));
  });
  it('otro coach no lee un plan de otra org', async () => {
    await assertFails(getDoc(doc(coachB(), 'planes/p1')));
  });
  it('super_admin lista todos', async () => {
    await assertSucceeds(getDocs(collection(asRoot(env), 'planes')));
  });
  it('coach crea plan en un equipo de su org', async () => {
    await assertSucceeds(addDoc(collection(coachA(), 'planes'), plan()));
  });
  it('coach no crea plan sin orgId', async () => {
    const { orgId, ...noOrg } = plan();
    await assertFails(addDoc(collection(coachA(), 'planes'), noOrg));
  });
  it('coach no crea plan en equipo de otra org', async () => {
    await assertFails(addDoc(collection(coachB(), 'planes'), plan({ ownerId: 'coachB', orgId: 'orgB' })));
  });
  it('coach no crea plan con orgId ajeno', async () => {
    await assertFails(addDoc(collection(coachB(), 'planes'), plan({ ownerId: 'coachB' })));
  });
  it('el dueño actualiza su plan', async () => {
    await assertSucceeds(updateDoc(doc(coachA(), 'planes/p1'), { estado: 'completado' }));
  });
  it('el dueño no puede cambiar el orgId', async () => {
    await assertFails(updateDoc(doc(coachA(), 'planes/p1'), { orgId: 'orgB' }));
  });
  it('el dueño no puede mover el plan a un equipo de otra org', async () => {
    await assertFails(updateDoc(doc(coachA(), 'planes/p1'), { equipoId: 'teamB' }));
  });
  it('otro coach no actualiza ni borra el plan', async () => {
    await assertFails(updateDoc(doc(coachB(), 'planes/p1'), { estado: 'completado' }));
    await assertFails(deleteDoc(doc(coachB(), 'planes/p1')));
  });
  it('el dueño borra su plan', async () => {
    await assertSucceeds(deleteDoc(doc(coachA(), 'planes/p1')));
  });
  it('anónimo sin token no actualiza', async () => {
    await assertFails(updateDoc(doc(asAnon(env), 'planes/p1'), { estado: 'completado' }));
  });
});
