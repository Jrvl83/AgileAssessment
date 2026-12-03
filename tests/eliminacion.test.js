import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { solicitarEliminacion, restaurarCuenta, eliminacionPendiente } = require('../functions/lib/eliminacion.js');
const { FieldValue } = createRequire(new URL('../functions/package.json', import.meta.url))('firebase-admin/firestore');

const esBorrado = (v) => v && typeof v.isEqual === 'function' && v.isEqual(FieldValue.delete());

function fakeDb(store = {}) {
  const ref = (path) => ({
    path,
    get: async () => ({ exists: path in store, data: () => store[path] }),
    collection: (c) => ({ doc: (i) => ref(`${path}/${c}/${i}`) }),
  });
  const update = (p, d) => {
    const cur = { ...(store[p] || {}) };
    for (const [k, v] of Object.entries(d)) { if (esBorrado(v)) delete cur[k]; else cur[k] = v; }
    store[p] = cur;
  };
  return {
    store,
    collection: (c) => ({ doc: (i) => ref(`${c}/${i}`) }),
    runTransaction: async (fn) => {
      const ops = [];
      const tx = {
        get: async (r) => r.get(),
        update: (r, d) => { ops.push([r.path, d]); return tx; },
      };
      const res = await fn(tx);
      ops.forEach(([p, d]) => update(p, d));
      return res;
    },
  };
}
const AHORA = 1_700_000_000_000;
const err = async (p) => { try { await p; } catch (e) { return e.message; } return 'ok'; };
const token = (o = {}) => ({ orgId: 'o1', rol: 'dueno', email_verified: false, auth_time: AHORA / 1000 - 10, ...o });
function escenario(suscripcion = { estado: 'prueba', venceEn: AHORA + 1000, origen: 'manual', por: 'sistema' }, rol = 'dueno') {
  return fakeDb({
    'organizaciones/o1': { nombre: 'X', suscripcion },
    'organizaciones/o1/miembros/u1': { rol },
  });
}
const pedir = (db, t = token()) => solicitarEliminacion(db, { uid: 'u1', token: t, ahoraMs: AHORA });

describe('solicitarEliminacion', () => {
  it.each([
    ['prueba', { estado: 'prueba', venceEn: AHORA + 5000 }],
    ['vencida', { estado: 'prueba', venceEn: AHORA - 5000 }],
    ['activa', { estado: 'activa', venceEn: null }],
  ])('permite con org %s y email sin verificar', async (_n, s) => {
    const db = escenario(s);
    const res = await pedir(db);
    expect(res).toEqual({ orgId: 'o1', borrarEn: AHORA + 30 * 864e5 });
    const o = db.store['organizaciones/o1'];
    expect(o.suscripcion.estado).toBe('suspendida');
    expect(o.suscripcion.actualizadoPor).toBe('u1');
    expect(o.eliminacion).toEqual({ solicitadaEn: AHORA, borrarEn: AHORA + 30 * 864e5, solicitadaPor: 'u1', estadoPrevio: s });
  });
  it('sin orgId o no dueño → sin-permiso', async () => {
    expect(await err(pedir(escenario(), token({ orgId: undefined })))).toBe('sin-permiso');
    expect(await err(pedir(escenario(undefined, 'coach')))).toBe('sin-permiso');
    expect(await err(pedir(fakeDb({ 'organizaciones/o1': { suscripcion: { estado: 'prueba' } } })))).toBe('sin-permiso');
  });
  it('superAdmin → super-admin', async () => {
    expect(await err(pedir(escenario(), token({ superAdmin: true })))).toBe('super-admin');
  });
  it('auth_time de hace 301 s → reauth; 300 s pasa', async () => {
    expect(await err(pedir(escenario(), token({ auth_time: AHORA / 1000 - 301 })))).toBe('reauth');
    expect(await err(pedir(escenario(), token({ auth_time: AHORA / 1000 - 300 })))).toBe('ok');
    expect(await err(pedir(escenario(), token({ auth_time: undefined })))).toBe('reauth');
  });
  it('org suspendida → suspendida', async () => {
    expect(await err(pedir(escenario({ estado: 'suspendida', venceEn: null })))).toBe('suspendida');
  });
  it('segunda solicitud → ya-solicitada (antes que suspendida)', async () => {
    const db = escenario();
    await pedir(db);
    expect(await err(pedir(db))).toBe('ya-solicitada');
  });
});

describe('restaurarCuenta', () => {
  it('repone exactamente la suscripción previa y borra eliminacion', async () => {
    const previa = { estado: 'prueba', venceEn: AHORA + 1000, origen: 'manual', por: 'sistema' };
    const db = escenario(previa);
    await pedir(db);
    await restaurarCuenta(db, { orgId: 'o1', por: 'admin1', ahoraMs: AHORA });
    const o = db.store['organizaciones/o1'];
    expect(o.eliminacion).toBeUndefined();
    expect(o.suscripcion).toMatchObject(previa);
    expect(o.suscripcion.actualizadoPor).toBe('admin1');
    expect(o.suscripcion.actualizadoEn).toBeDefined();
  });
  it('sin eliminacion → sin-eliminacion', async () => {
    expect(await err(restaurarCuenta(escenario(), { orgId: 'o1', por: 'a' }))).toBe('sin-eliminacion');
    expect(await err(restaurarCuenta(fakeDb(), { orgId: 'o1', por: 'a' }))).toBe('sin-eliminacion');
  });
  it('purga-iniciada si borrarEn ya pasó o la purga comenzó', async () => {
    const db = escenario();
    await pedir(db);
    const borrarEn = db.store['organizaciones/o1'].eliminacion.borrarEn;
    expect(await err(restaurarCuenta(db, { orgId: 'o1', por: 'a', ahoraMs: borrarEn }))).toBe('purga-iniciada');
    expect(await err(restaurarCuenta(db, { orgId: 'o1', por: 'a', ahoraMs: borrarEn + 1 }))).toBe('purga-iniciada');
    expect(db.store['organizaciones/o1'].eliminacion).toBeDefined();
    db.store['organizaciones/o1'].eliminacion.purga = { iniciadaEn: AHORA };
    expect(await err(restaurarCuenta(db, { orgId: 'o1', por: 'a', ahoraMs: AHORA }))).toBe('purga-iniciada');
    expect(db.store['organizaciones/o1'].eliminacion).toBeDefined();
  });
  it('dentro de la gracia restaura con ahoraMs', async () => {
    const db = escenario();
    await pedir(db);
    await restaurarCuenta(db, { orgId: 'o1', por: 'a', ahoraMs: AHORA + 1000 });
    expect(db.store['organizaciones/o1'].eliminacion).toBeUndefined();
  });
});

describe('eliminacionPendiente', () => {
  it('detecta la presencia de eliminacion', () => {
    expect(eliminacionPendiente({ eliminacion: { borrarEn: 1 } })).toBe(true);
    expect(eliminacionPendiente({ suscripcion: {} })).toBe(false);
    expect(eliminacionPendiente(null)).toBe(false);
  });
});
