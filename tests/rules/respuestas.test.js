import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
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
  await seed(env, 'respuestas/old1', { equipoId: 'teamA', ownerId: 'coachA', rol: 'Dev Team' });
});

function validResp(over = {}) {
  return {
    equipoId: 'teamA',
    equipoNombre: 'Team A',
    ownerId: 'coachA',
    participante: 'Anónimo',
    rol: 'Dev Team',
    ciclo: 'Q1',
    tamanoEquipo: '',
    tiempoScrum: '',
    teamAge: '1-2',
    teamSize: '5-9',
    dedicatedPO: 'Sí',
    workMode: 'Remoto',
    teamType: 'software',
    scoreTotalPct: 70,
    nivel: 'Maduro',
    answers: { eventos_0: 2, eventos_1: 3 },
    comments: { eventos: 'todo bien' },
    customAnswers: {},
    fecha: serverTimestamp(),
    scoreEventos: 10,
    scoreBacklog: 6,
    scoreDevTeam: 8,
    scoreTransparencia: 9,
    scoreTecnico: 5,
    scoreCliente: 7,
    completionSeconds: 400,
    ...over,
  };
}

const send = (data) => addDoc(collection(asAnon(env), 'respuestas'), data);

describe('respuestas — creación anónima', () => {
  it('acepta una respuesta válida', async () => {
    await assertSucceeds(send(validResp()));
  });
  it('acepta salud del equipo opcional', async () => {
    await assertSucceeds(send(validResp({ teamHealthScore: 67, healthAnswers: { health_0: 2 }, flaggedFast: true })));
  });
  it('rechaza ownerId que no es el dueño del equipo', async () => {
    await assertFails(send(validResp({ ownerId: 'coachB' })));
  });
  it('rechaza equipo inactivo', async () => {
    await assertFails(send(validResp({ equipoId: 'teamOff' })));
  });
  it('rechaza equipo inexistente', async () => {
    await assertFails(send(validResp({ equipoId: 'nope' })));
  });
  it('rechaza campos no permitidos', async () => {
    await assertFails(send(validResp({ hack: 1 })));
  });
  it('rechaza rol desconocido', async () => {
    await assertFails(send(validResp({ rol: 'CEO' })));
  });
  it('rechaza scoreTotalPct fuera de rango', async () => {
    await assertFails(send(validResp({ scoreTotalPct: 150 })));
  });
  it('rechaza puntaje de dimensión fuera de rango', async () => {
    await assertFails(send(validResp({ scoreEventos: 13 })));
  });
  it('rechaza participante de más de 200 caracteres', async () => {
    await assertFails(send(validResp({ participante: 'x'.repeat(201) })));
  });
  it('rechaza fecha puesta por el cliente', async () => {
    await assertFails(send(validResp({ fecha: new Date(0) })));
  });
  it('rechaza answers con más de 100 claves', async () => {
    const answers = {};
    for (let i = 0; i < 101; i++) answers[`k_${i}`] = 1;
    await assertFails(send(validResp({ answers })));
  });
});

describe('respuestas — lectura', () => {
  it('coach lista sus respuestas filtrando por ownerId', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(getDocs(query(collection(db, 'respuestas'), where('ownerId', '==', 'coachA'))));
  });
  it('coach lista respuestas de su equipo filtrando por ownerId y equipoId', async () => {
    const db = asUser(env, 'coachA');
    await assertSucceeds(
      getDocs(query(collection(db, 'respuestas'), where('ownerId', '==', 'coachA'), where('equipoId', '==', 'teamA'))),
    );
  });
  it('coach no lista respuestas sin filtro', async () => {
    await assertFails(getDocs(collection(asUser(env, 'coachA'), 'respuestas')));
  });
  it('otro coach no lista respuestas ajenas', async () => {
    const db = asUser(env, 'coachB');
    await assertFails(getDocs(query(collection(db, 'respuestas'), where('ownerId', '==', 'coachA'))));
  });
  it('super_admin lista todas', async () => {
    await assertSucceeds(getDocs(collection(asUser(env, 'root'), 'respuestas')));
  });
  it('anónimo no lee respuestas', async () => {
    await assertFails(getDocs(query(collection(asAnon(env), 'respuestas'), where('ownerId', '==', 'coachA'))));
  });
});
