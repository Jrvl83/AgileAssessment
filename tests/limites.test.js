import { describe, it, expect } from 'vitest';
import { SECTIONS } from '../assessment-config.js';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { consumir, LIMITE_IP_HORA, LIMITE_FICHA_CICLO, claveIp, claveFicha } = require('../functions/lib/limites.js');
const { procesarEnvio } = require('../functions/lib/enviar-respuesta.js');

// db falso en memoria: collection/doc/get/set/add + runTransaction.
function fakeDb(seed = {}) {
  const store = new Map(Object.entries(seed));
  const ref = (path) => ({
    path,
    async get() {
      const v = store.get(path);
      return { exists: v !== undefined, data: () => v };
    },
    async set(d) {
      store.set(path, d);
    },
  });
  let auto = 0;
  return {
    store,
    collection: (c) => ({
      doc: (id) => ref(`${c}/${id}`),
      async add(d) {
        const id = `auto${++auto}`;
        store.set(`${c}/${id}`, d);
        return { id };
      },
    }),
    async runTransaction(fn) {
      return fn({ get: (r) => r.get(), set: (r, d) => store.set(r.path, d) });
    },
  };
}

describe('consumir', () => {
  it('permite hasta el máximo y luego false', async () => {
    const db = fakeDb();
    for (let i = 0; i < 3; i++) expect(await consumir(db, 'k', 3, 3600e3)).toBe(true);
    expect(await consumir(db, 'k', 3, 3600e3)).toBe(false);
  });
  it('ventana vencida reinicia el contador', async () => {
    const db = fakeDb({ 'limites/k': { n: 3, desde: Date.now() - 3600e3 - 1 } });
    expect(await consumir(db, 'k', 3, 3600e3)).toBe(true);
    expect(db.store.get('limites/k').n).toBe(1);
  });
  it('sin ventana (null) nunca reinicia', async () => {
    const db = fakeDb({ 'limites/k': { n: 2, desde: 1 } });
    expect(await consumir(db, 'k', 2, null)).toBe(false);
  });
  it('constantes y claves', () => {
    expect(LIMITE_IP_HORA).toBe(20);
    expect(LIMITE_FICHA_CICLO).toBe(300);
    expect(claveIp('1.2.3.4', 'tok')).toMatch(/^ip_[0-9a-f]{32}$/);
    expect(claveFicha('tok', 'c1')).toBe('ficha_tok_c1');
  });
});

const answers = {};
SECTIONS.forEach((s) => s.questions.forEach((_, qi) => (answers[`${s.id}_${qi}`] = 2)));
const resp = { participante: 'Ana', rol: 'Dev Team', teamTypeAnswer: 'Sí', answers, comments: {}, customAnswers: {}, completionSeconds: 400 };
const FUTURO = Date.now() + 86400e3 * 30;
const seedOk = (over = {}) => ({
  'portales/tok': { teamId: 't1', orgId: 'o1', ownerId: 'u1', encuesta: { cicloAbierto: { id: 'c1', nombre: 'Q1' } } },
  'equipos/t1': { orgId: 'o1', ownerId: 'u1', nombre: 'Fénix', activo: true },
  'organizaciones/o1': { suscripcion: { estado: 'activa', venceEn: null } },
  'ciclos/c1': { orgId: 'o1', activo: true, nombre: 'Q1' },
  'workspaces/o1': { teamHealthEnabled: false },
  'configuraciones/o1': { questionOverrides: {}, customQuestions: {} },
  ...over,
});
const run = (db, extra = {}) => procesarEnvio(db, { token: 'tok', respuesta: resp, ip: '1.1.1.1', nowMs: Date.now(), ...extra });
const falla = async (p, code, motivo) => {
  const e = await p.then(() => null, (x) => x);
  expect(e && e.code).toBe(code);
  if (motivo) expect(e.details).toEqual({ motivo });
};

describe('procesarEnvio', () => {
  it('camino feliz: escribe orgId y puntaje del servidor', async () => {
    const db = fakeDb(seedOk());
    const { id } = await run(db);
    const doc = db.store.get(`respuestas/${id}`);
    expect(doc.orgId).toBe('o1');
    expect(doc.equipoId).toBe('t1');
    expect(doc.ownerId).toBe('u1');
    expect(doc.scoreTotalPct).toBeGreaterThan(0);
    expect(doc.cicloId).toBe('c1');
    expect(doc.fecha).toBeDefined();
  });
  it('token inexistente o inválido -> not-found', async () => {
    await falla(run(fakeDb(seedOk()), { token: 'x' }), 'not-found');
    await falla(run(fakeDb(seedOk()), { token: '' }), 'not-found');
    await falla(run(fakeDb(seedOk()), { token: 5 }), 'not-found');
  });
  it('token con caracteres de ruta -> not-found sin tocar Firestore', async () => {
    const db = { collection: () => { throw new Error('no debe consultar'); } };
    for (const t of ['a/b', '.', '..', 'a b', 'x'.repeat(129)]) await falla(run(db, { token: t }), 'not-found');
  });
  it('org suspendida -> not-found', async () => {
    const db = fakeDb(seedOk({ 'organizaciones/o1': { suscripcion: { estado: 'suspendida' } } }));
    await falla(run(db), 'not-found');
  });
  it('orgId del equipo distinto de la ficha -> not-found', async () => {
    const db = fakeDb(seedOk({ 'equipos/t1': { orgId: 'otra', activo: true } }));
    await falla(run(db), 'not-found');
  });
  it('org vencida -> failed-precondition org-no-activa', async () => {
    const db = fakeDb(seedOk({ 'organizaciones/o1': { suscripcion: { estado: 'prueba', venceEn: Date.now() - 1000 } } }));
    await falla(run(db), 'failed-precondition', 'org-no-activa');
  });
  it('equipo inactivo -> equipo-inactivo', async () => {
    const db = fakeDb(seedOk({ 'equipos/t1': { orgId: 'o1', ownerId: 'u1', activo: false } }));
    await falla(run(db), 'failed-precondition', 'equipo-inactivo');
  });
  it('ciclo cerrado, ausente o de otra org -> sin-ciclo', async () => {
    await falla(run(fakeDb(seedOk({ 'ciclos/c1': { orgId: 'o1', activo: false } }))), 'failed-precondition', 'sin-ciclo');
    const s = seedOk();
    delete s['ciclos/c1'];
    await falla(run(fakeDb(s)), 'failed-precondition', 'sin-ciclo');
    await falla(run(fakeDb(seedOk({ 'ciclos/c1': { orgId: 'z', activo: true } }))), 'failed-precondition', 'sin-ciclo');
  });
  it('ficha sin ciclo abierto -> sin-ciclo', async () => {
    const db = fakeDb(seedOk({ 'portales/tok': { teamId: 't1', orgId: 'o1', ownerId: 'u1', encuesta: { cicloAbierto: null } } }));
    await falla(run(db), 'failed-precondition', 'sin-ciclo');
  });
  it('respuesta inválida -> invalid-argument sin eco', async () => {
    const e = await run(fakeDb(seedOk()), { respuesta: { ...resp, rol: 'Hacker' } }).catch((x) => x);
    expect(e.code).toBe('invalid-argument');
    expect(e.message).toBe('Respuesta inválida.');
  });
  it('usa overrides/custom de configuraciones, no de la ficha', async () => {
    const db = fakeDb(seedOk({ 'configuraciones/o1': { customQuestions: { tecnico: [{ id: 'custom_1', texto: 'q', opts: [] }] } } }));
    await run(db, { respuesta: { ...resp, customAnswers: { custom_1: 2 } } });
    await falla(run(fakeDb(seedOk()), { respuesta: { ...resp, customAnswers: { custom_1: 2 } } }), 'invalid-argument');
  });
  it('límite excedido -> resource-exhausted', async () => {
    const db = fakeDb(seedOk());
    await falla(run(db, { consumir: async () => false }), 'resource-exhausted');
  });
  it('límite de IP real tras LIMITE_IP_HORA envíos', async () => {
    const db = fakeDb(seedOk());
    for (let i = 0; i < LIMITE_IP_HORA; i++) await run(db);
    await falla(run(db), 'resource-exhausted');
  });
  it('sin ip usa sin-ip', async () => {
    const db = fakeDb(seedOk());
    await run(db, { ip: undefined });
    expect([...db.store.keys()].some((k) => k.startsWith('limites/ip_'))).toBe(true);
  });
});
