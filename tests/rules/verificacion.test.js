import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { setupEnv, seed, seedBase, asCoach, asCoachSinVerificar, asUser, asRoot } from './helpers.js';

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
  await seed(env, 'organizaciones/orgP', { nombre: 'Org P', suscripcion: { estado: 'prueba', venceEn: Date.now() + 7 * 24 * 3600 * 1000, origen: 'registro' } });
  await seed(env, 'usuarios/coachP', { nombre: 'P', email: 'p@x.test', role: 'admin', activo: true });
  await seed(env, 'equipos/teamP', { nombre: 'Team P', activo: true, ownerId: 'coachP', orgId: 'orgP' });
  await seed(env, 'reportes/tokP', { orgId: 'orgP', ownerId: 'coachP' });
});

const sinVer = () => asCoachSinVerificar(env, 'coachP', 'orgP');
const verif = () => asCoach(env, 'coachP', 'orgP');

describe('coach sin verificar en org de prueba', () => {
  it('no crea equipos', async () => {
    await assertFails(addDoc(collection(sinVer(), 'equipos'), { nombre: 'N', orgId: 'orgP', ownerId: 'coachP' }));
  });
  it('no crea ciclos', async () => {
    await assertFails(addDoc(collection(sinVer(), 'ciclos'), { orgId: 'orgP', equipoId: 'teamP' }));
  });
  it('no crea planes', async () => {
    await assertFails(addDoc(collection(sinVer(), 'planes'), { equipoId: 'teamP', ownerId: 'coachP', orgId: 'orgP', iniciativa: 'y', estado: 'pendiente' }));
  });
  it('no crea reportes', async () => {
    await assertFails(setDoc(doc(sinVer(), 'reportes/tokN'), { orgId: 'orgP', ownerId: 'coachP' }));
  });
  it('no borra reportes', async () => {
    await assertFails(deleteDoc(doc(sinVer(), 'reportes/tokP')));
  });
  it('no escribe workspaces', async () => {
    await assertFails(setDoc(doc(sinVer(), 'workspaces/orgP'), { teamHealthEnabled: true }));
  });
  it('no escribe workspaces_privado', async () => {
    await assertFails(setDoc(doc(sinVer(), 'workspaces_privado/orgP'), { webhookUrl: 'https://x.test/h' }));
  });
  it('no escribe configuraciones', async () => {
    await assertFails(setDoc(doc(sinVer(), 'configuraciones/orgP'), { preguntas: [] }));
  });
  it('si lee equipos de su org', async () => {
    await assertSucceeds(getDocs(query(collection(sinVer(), 'equipos'), where('orgId', '==', 'orgP'))));
  });
  it('si lee su usuarios/{uid}', async () => {
    await assertSucceeds(getDoc(doc(sinVer(), 'usuarios/coachP')));
  });
});

describe('verificado y super_admin', () => {
  it('coach verificado escribe como antes', async () => {
    await assertSucceeds(addDoc(collection(verif(), 'equipos'), { nombre: 'N', orgId: 'orgP', ownerId: 'coachP' }));
    await assertSucceeds(setDoc(doc(verif(), 'workspaces/orgP'), { teamHealthEnabled: true }));
    await assertSucceeds(setDoc(doc(verif(), 'configuraciones/orgP'), { preguntas: [] }));
    await assertSucceeds(deleteDoc(doc(verif(), 'reportes/tokP')));
  });
  it('super_admin con email_verified false sigue escribiendo', async () => {
    const root = asUser(env, 'root', { superAdmin: true, email_verified: false });
    await assertSucceeds(updateDoc(doc(root, 'equipos/teamP'), { nombre: 'Renombrado' }));
    await assertSucceeds(deleteDoc(doc(root, 'reportes/tokP')));
  });
});
