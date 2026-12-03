import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { topeIA, consentimientoVigente, consumirCupoIA, devolverCupoIA, usoIA, activarIA } = require('../functions/lib/ia.js');
const { claveIA } = require('../functions/lib/limites.js');

function fakeDb(store = {}) {
  const ref = (path) => ({
    path,
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (d, o) => { store[path] = o && o.merge ? { ...(store[path] || {}), ...d } : d; },
  });
  const apply = (ops) => ops.forEach(([p, d, o]) => { store[p] = o && o.merge ? { ...(store[p] || {}), ...d } : d; });
  return {
    store,
    collection: (c) => ({ doc: (i) => ref(`${c}/${i}`) }),
    batch: () => {
      const ops = [];
      return { set: (r, d, o) => { ops.push([r.path, d, o]); }, commit: async () => apply(ops) };
    },
    runTransaction: async (fn) => {
      const ops = [];
      const tx = { get: async (r) => r.get(), set: (r, d, o) => { ops.push([r.path, d, o]); return tx; } };
      const res = await fn(tx);
      apply(ops);
      return res;
    },
  };
}
const ENERO = Date.UTC(2026, 0, 15);
const FEBRERO = Date.UTC(2026, 1, 2);
const err = async (p) => { try { await p; } catch (e) { return e.message; } return 'ok'; };

describe('topeIA', () => {
  it('usa el defecto por estado', () => {
    expect(topeIA({}, 'prueba')).toBe(10);
    expect(topeIA({}, 'activa')).toBe(100);
  });
  it('respeta limites.iaMensual', () => {
    expect(topeIA({ limites: { iaMensual: 3 } }, 'activa')).toBe(3);
    expect(topeIA({ limites: { iaMensual: 0 } }, 'activa')).toBe(0);
  });
  it('estado null (super_admin) sin límite propio = sin tope', () => {
    expect(topeIA({}, null)).toBe(null);
  });
});

describe('consentimientoVigente', () => {
  it('false sin campo o con otra versión', () => {
    expect(consentimientoVigente({})).toBe(false);
    expect(consentimientoVigente(null)).toBe(false);
    expect(consentimientoVigente({ iaConsentimiento: { version: '2020-01-01' } })).toBe(false);
  });
  it('true con la versión vigente', () => {
    expect(consentimientoVigente({ iaConsentimiento: { version: '2026-12-03' } })).toBe(true);
  });
});

describe('cupo de IA', () => {
  it('claveIA usa el mes UTC', () => {
    expect(claveIA('o1', new Date(ENERO))).toBe('ia_o1_202601');
  });
  it('permite hasta el tope y rechaza la siguiente', async () => {
    const db = fakeDb();
    for (let i = 0; i < 10; i++) expect((await consumirCupoIA(db, 'o1', 10, ENERO)).ok).toBe(true);
    expect(await consumirCupoIA(db, 'o1', 10, ENERO)).toEqual({ ok: false, usados: 10 });
  });
  it('reinicia al cambiar de mes UTC', async () => {
    const db = fakeDb();
    await consumirCupoIA(db, 'o1', 10, ENERO);
    expect(await usoIA(db, 'o1', FEBRERO)).toBe(0);
    expect(await usoIA(db, 'o1', ENERO)).toBe(1);
  });
  it('devolverCupoIA resta y nunca baja de 0', async () => {
    const db = fakeDb();
    await consumirCupoIA(db, 'o1', 10, ENERO);
    await devolverCupoIA(db, 'o1', ENERO);
    expect(await usoIA(db, 'o1', ENERO)).toBe(0);
    await devolverCupoIA(db, 'o1', ENERO);
    expect(await usoIA(db, 'o1', ENERO)).toBe(0);
  });
});

describe('activarIA', () => {
  it('versión vieja lanza version-consentimiento', async () => {
    const db = fakeDb();
    expect(await err(activarIA(db, { orgId: 'o1', uid: 'u1', activar: true, version: '2020-01-01' }))).toBe('version-consentimiento');
    expect(db.store['workspaces/o1']).toBeUndefined();
  });
  it('activar registra consentimiento y aiEnabled', async () => {
    const db = fakeDb();
    await activarIA(db, { orgId: 'o1', uid: 'u1', activar: true, version: '2026-12-03' });
    expect(db.store['organizaciones/o1'].iaConsentimiento.version).toBe('2026-12-03');
    expect(db.store['organizaciones/o1'].iaConsentimiento.uid).toBe('u1');
    expect(db.store['workspaces/o1'].aiEnabled).toBe(true);
  });
  it('desactivar solo pone aiEnabled false', async () => {
    const db = fakeDb();
    await activarIA(db, { orgId: 'o1', uid: 'u1', activar: false });
    expect(db.store['workspaces/o1']).toEqual({ aiEnabled: false });
    expect(db.store['organizaciones/o1']).toBeUndefined();
  });
});
