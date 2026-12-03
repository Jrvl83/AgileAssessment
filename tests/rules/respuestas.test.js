import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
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
  await seed(env, 'ciclos/c1', { nombre: 'Q1', activo: true, ownerId: 'coachA', orgId: 'orgA' });
  await seed(env, 'respuestas/old1', { equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', rol: 'Dev Team' });
  await seed(env, 'respuestas/v1', { equipoId: 'teamV', ownerId: 'coachV', orgId: 'orgV', rol: 'Dev Team' });
});

const coachA = () => asCoach(env, 'coachA', 'orgA');
const coachB = () => asCoach(env, 'coachB', 'orgB');

// Antes la creación anónima validaba forma y referencias en las reglas.
// Ahora solo el servidor (enviarRespuesta, Admin SDK) escribe respuestas.
function validResp(over = {}) {
  return {
    equipoId: 'teamA',
    equipoNombre: 'Team A',
    ownerId: 'coachA',
    orgId: 'orgA',
    participante: 'Anónimo',
    rol: 'Dev Team',
    cicloId: 'c1',
    ciclo: 'Q1',
    scoreTotalPct: 70,
    answers: { eventos_0: 2, eventos_1: 3 },
    fecha: serverTimestamp(),
    ...over,
  };
}

describe('respuestas — creación desde el cliente', () => {
  it('anónimo no crea una respuesta, aunque sea válida', async () => {
    await assertFails(addDoc(collection(asAnon(env), 'respuestas'), validResp()));
  });
  it('el coach de la org no crea respuestas', async () => {
    await assertFails(addDoc(collection(coachA(), 'respuestas'), validResp()));
  });
  it('super_admin no crea respuestas', async () => {
    await assertFails(setDoc(doc(asRoot(env), 'respuestas/nueva'), validResp()));
  });
});

describe('respuestas — lectura', () => {
  it('coach lista las respuestas de su org filtrando por orgId', async () => {
    await assertSucceeds(getDocs(query(collection(coachA(), 'respuestas'), where('orgId', '==', 'orgA'))));
  });
  it('coach lista respuestas de su equipo filtrando por orgId y equipoId', async () => {
    await assertSucceeds(
      getDocs(query(collection(coachA(), 'respuestas'), where('orgId', '==', 'orgA'), where('equipoId', '==', 'teamA'))),
    );
  });
  it('coach no lista respuestas sin filtro', async () => {
    await assertFails(getDocs(collection(coachA(), 'respuestas')));
  });
  it('filtrar solo por ownerId ya no basta', async () => {
    await assertFails(getDocs(query(collection(coachA(), 'respuestas'), where('ownerId', '==', 'coachA'))));
  });
  it('otro coach no lista ni lee respuestas de otra org', async () => {
    await assertFails(getDocs(query(collection(coachB(), 'respuestas'), where('orgId', '==', 'orgA'))));
    await assertFails(getDoc(doc(coachB(), 'respuestas/old1')));
  });
  it('super_admin lista todas', async () => {
    await assertSucceeds(getDocs(collection(asRoot(env), 'respuestas')));
  });
  it('anónimo no lee respuestas', async () => {
    await assertFails(getDocs(query(collection(asAnon(env), 'respuestas'), where('orgId', '==', 'orgA'))));
    await assertFails(getDoc(doc(asAnon(env), 'respuestas/old1')));
  });
  it('org vencida lee sus respuestas', async () => {
    await assertSucceeds(getDoc(doc(asCoach(env, 'coachV', 'orgV'), 'respuestas/v1')));
  });
});

describe('respuestas — actualización y borrado', () => {
  it('nadie de la org actualiza respuestas', async () => {
    await assertFails(updateDoc(doc(coachA(), 'respuestas/old1'), { rol: 'Otro' }));
  });
  it('el coach de la org borra una respuesta', async () => {
    await assertSucceeds(deleteDoc(doc(coachA(), 'respuestas/old1')));
  });
  it('otro coach no borra respuestas ajenas', async () => {
    await assertFails(deleteDoc(doc(coachB(), 'respuestas/old1')));
  });
  it('org vencida no borra respuestas', async () => {
    await assertFails(deleteDoc(doc(asCoach(env, 'coachV', 'orgV'), 'respuestas/v1')));
  });
  it('super_admin borra en cualquier org', async () => {
    await assertSucceeds(deleteDoc(doc(asRoot(env), 'respuestas/v1')));
  });
});
