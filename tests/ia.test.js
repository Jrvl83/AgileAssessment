import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { topeIA, consentimientoVigente, consumirCupoIA, devolverCupoIA, usoIA, activarIA, ejecutarConCupo, decidirCache } = require('../functions/lib/ia.js');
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

describe('ejecutarConCupo', () => {
  const opts = { orgId: 'o1', tope: 2, ahoraMs: ENERO };
  const capturar = async (p) => { try { await p; } catch (e) { return e; } return null; };

  it('acierto de caché: no llama a Claude ni consume cupo', async () => {
    const db = fakeDb();
    await consumirCupoIA(db, 'o1', 10, ENERO);
    let llamadas = 0;
    const r = await ejecutarConCupo(db, opts, {
      desdeCache: async () => ({ resumen: 'cache' }),
      llamar: async () => { llamadas++; return 'x'; },
    });
    expect(r).toEqual({ resultado: { resumen: 'cache' }, fromCache: true, usados: 1 });
    expect(llamadas).toBe(0);
    expect(await usoIA(db, 'o1', ENERO)).toBe(1);
  });
  it('respuesta válida: consume una unidad y devuelve lo procesado', async () => {
    const db = fakeDb();
    const r = await ejecutarConCupo(db, opts, {
      desdeCache: async () => null,
      llamar: async () => '{"a":1}',
      procesar: (t) => JSON.parse(t),
    });
    expect(r).toEqual({ resultado: { a: 1 }, fromCache: false, usados: 1 });
    expect(await usoIA(db, 'o1', ENERO)).toBe(1);
  });
  it('si la llamada a la API falla (sin respuesta) devuelve el cupo', async () => {
    const db = fakeDb();
    const e = await capturar(ejecutarConCupo(db, opts, { llamar: async () => { throw new Error('api caída'); } }));
    expect(e.message).toBe('api caída');
    expect(await usoIA(db, 'o1', ENERO)).toBe(0);
  });
  it('si Claude respondió pero no se puede leer, el cupo NO se devuelve', async () => {
    const db = fakeDb();
    const e = await capturar(ejecutarConCupo(db, opts, {
      llamar: async () => 'esto no es JSON',
      procesar: (t) => JSON.parse(t),
    }));
    expect(e).toBeInstanceOf(SyntaxError);
    expect(await usoIA(db, 'o1', ENERO)).toBe(1);
  });
  it('respuestas ilegibles repetidas agotan el tope (no hay gasto ilimitado)', async () => {
    const db = fakeDb();
    const hooks = { llamar: async () => 'basura', procesar: (t) => JSON.parse(t) };
    await capturar(ejecutarConCupo(db, opts, hooks));
    await capturar(ejecutarConCupo(db, opts, hooks));
    let llamadas = 0;
    const e = await capturar(ejecutarConCupo(db, opts, { llamar: async () => { llamadas++; return '{}'; } }));
    expect(e.code).toBe('resource-exhausted');
    expect(llamadas).toBe(0);
  });
  it('tope agotado: resource-exhausted con el mensaje exacto y sin llamar', async () => {
    const db = fakeDb();
    await consumirCupoIA(db, 'o1', 2, ENERO);
    await consumirCupoIA(db, 'o1', 2, ENERO);
    let llamadas = 0;
    const e = await capturar(ejecutarConCupo(db, opts, { llamar: async () => { llamadas++; return '{}'; } }));
    expect(e.code).toBe('resource-exhausted');
    expect(e.message).toBe('Alcanzaste el límite de 2 análisis este mes.');
    expect(e.details).toEqual({ tope: 2 });
    expect(llamadas).toBe(0);
    expect(await usoIA(db, 'o1', ENERO)).toBe(2);
  });
  it('sin tope (super_admin): no consume y reporta el uso actual', async () => {
    const db = fakeDb();
    await consumirCupoIA(db, 'o1', 10, ENERO);
    const r = await ejecutarConCupo(db, { ...opts, tope: null }, { llamar: async () => 'ok' });
    expect(r).toEqual({ resultado: 'ok', fromCache: false, usados: 1 });
    expect(await usoIA(db, 'o1', ENERO)).toBe(1);
  });
});

describe('decidirCache', () => {
  const T = Date.parse('2026-06-10T12:00:00.000Z');
  const resp = (ms) => ({ fecha: { toDate: () => new Date(ms), toMillis: () => ms } });
  const cached = { generadoEn: new Date(T).toISOString(), contextoCoach: 'viejo' };

  it('sin caché: no usa y no hay nuevas', () => {
    expect(decidirCache(null, [resp(T - 1000)], null)).toEqual({ usar: false, nuevas: 0 });
  });
  it('respuestas anteriores a la generación: usa la caché', () => {
    expect(decidirCache(cached, [resp(T - 1000)], null)).toEqual({ usar: true, nuevas: 0 });
  });
  it('una respuesta posterior: regenera y cuenta 1', () => {
    expect(decidirCache(cached, [resp(T - 1000), resp(T + 1000)], null)).toEqual({ usar: false, nuevas: 1 });
  });
  it('contexto distinto al guardado: regenera', () => {
    expect(decidirCache(cached, [resp(T - 1000)], 'nuevo').usar).toBe(false);
  });
  it('contexto igual al guardado: usa la caché', () => {
    expect(decidirCache(cached, [resp(T - 1000)], 'viejo').usar).toBe(true);
  });
  it('sin contexto con guardado: usa la caché', () => {
    expect(decidirCache(cached, [resp(T - 1000)], null).usar).toBe(true);
  });
});

describe('R5: etiqueta de nivel del servidor = dominio', () => {
  const { getLevel } = require('../functions/domain');
  // Mapeo que tenía el servidor antes de usar el dominio.
  const viejo = (pct) => (pct <= 40 ? 'Inicial' : pct <= 65 ? 'En desarrollo' : pct <= 82 ? 'Maduro' : 'Avanzado');
  it('coincide para todo entero 0..100', () => {
    for (let pct = 0; pct <= 100; pct++) expect(getLevel(pct).label).toBe(viejo(pct));
  });
});
