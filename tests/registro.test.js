import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { registrarCuenta, aceptarLegales, legalesVigentes } = require('../functions/lib/registro.js');

let seq = 0;
function fakeDb(store = {}) {
  const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (d, o) => { store[path] = o && o.merge ? { ...(store[path] || {}), ...d } : d; },
    update: async (d) => {
      if (!(path in store)) throw new Error('not-found');
      store[path] = { ...store[path], ...d };
    },
    collection: (c) => ({ doc: (i) => ref(`${path}/${c}/${i}`) }),
  });
  const apply = (ops) => ops.forEach(([p, d, o]) => { store[p] = o && o.merge ? { ...(store[p] || {}), ...d } : d; });
  return {
    store,
    collection: (c) => ({ doc: (i = `auto${++seq}`) => ref(`${c}/${i}`) }),
    batch: () => {
      const ops = [];
      return { set: (r, d, o) => { ops.push([r.path, d, o]); }, commit: async () => apply(ops) };
    },
    runTransaction: async (fn) => {
      const ops = [];
      const tx = {
        get: async (r) => r.get(),
        set: (r, d, o) => { ops.push([r.path, d, o]); return tx; },
        update: (r, d) => {
          if (!(r.path in store)) throw new Error('not-found');
          ops.push([r.path, d, { merge: true }]);
          return tx;
        },
      };
      const res = await fn(tx);
      apply(ops);
      return res;
    },
  };
}
const AHORA = 1_700_000_000_000;
const base = { uid: 'u1', email: 'a@b.c', nombre: 'Ana', versionTerminos: '2026-12-03', versionPrivacidad: '2026-12-03', ahoraMs: AHORA };
const err = async (p) => { try { await p; } catch (e) { return e.message; } return 'ok'; };

describe('registrarCuenta', () => {
  it('crea usuario, org en prueba con venceEn = ahora + 14 días y miembro dueno', async () => {
    const db = fakeDb();
    const { orgId, creada } = await registrarCuenta(db, base);
    expect(creada).toBe(true);
    expect(db.store['usuarios/u1']).toMatchObject({ role: 'admin', activo: true, registro: 'propio', orgId, email: 'a@b.c' });
    expect(db.store['usuarios/u1'].aceptaciones.terminos.version).toBe('2026-12-03');
    expect(db.store['usuarios/u1'].aceptaciones.privacidad.version).toBe('2026-12-03');
    const s = db.store[`organizaciones/${orgId}`].suscripcion;
    expect(s.estado).toBe('prueba');
    expect(s.venceEn).toBe(AHORA + 14 * 864e5);
    expect(db.store[`organizaciones/${orgId}/miembros/u1`]).toMatchObject({ rol: 'dueno', email: 'a@b.c' });
  });
  it('es idempotente', async () => {
    const db = fakeDb();
    const a = await registrarCuenta(db, base);
    const b = await registrarCuenta(db, base);
    expect(b).toEqual({ orgId: a.orgId, creada: false });
    expect(Object.keys(db.store).filter((k) => /^organizaciones\/[^/]+$/.test(k))).toHaveLength(1);
  });
  it('rechaza nombre vacío, largo o con caracteres de control', async () => {
    for (const nombre of ['', '   ', 'x'.repeat(81), 'a\nb', 'a\u0000b', undefined, 5]) {
      expect(await err(registrarCuenta(fakeDb(), { ...base, nombre }))).toBe('nombre-invalido');
    }
  });
  it('rechaza versión legal distinta a la vigente', async () => {
    expect(await err(registrarCuenta(fakeDb(), { ...base, versionTerminos: '2020-01-01' }))).toBe('version-legal');
    expect(await err(registrarCuenta(fakeDb(), { ...base, versionPrivacidad: 'x' }))).toBe('version-legal');
  });
  it('exige email', async () => {
    expect(await err(registrarCuenta(fakeDb(), { ...base, email: '' }))).toBe('email-requerido');
  });
  it('no toca un usuario existente con orgId creado por admin', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', orgId: 'oX' } });
    const r = await registrarCuenta(db, base);
    expect(r).toEqual({ orgId: 'oX', creada: false });
    expect(db.store['usuarios/u1']).toEqual({ role: 'admin', orgId: 'oX' });
    expect(Object.keys(db.store)).toEqual(['usuarios/u1']);
  });
});

describe('registrarCuenta con usuario preexistente sin org', () => {
  it('no degrada a un super_admin ni escribe', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'super_admin' } });
    expect(await err(registrarCuenta(db, base))).toBe('cuenta-existente');
    expect(db.store).toEqual({ 'usuarios/u1': { role: 'super_admin' } });
  });
  it('conserva activo/nombre/role existentes, añade orgId, aceptaciones y registro propio', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', activo: false, nombre: 'Viejo' } });
    const { orgId, creada } = await registrarCuenta(db, base);
    expect(creada).toBe(true);
    const u = db.store['usuarios/u1'];
    expect(u).toMatchObject({ role: 'admin', activo: false, nombre: 'Viejo', orgId, email: 'a@b.c', registro: 'propio' });
    expect(u.aceptaciones.terminos.version).toBe('2026-12-03');
  });
  it('doc solo con aceptaciones (sin role/activo/registro): queda como coach de registro propio', async () => {
    const db = fakeDb({ 'usuarios/u1': { aceptaciones: { terminos: { version: '2026-12-03' } } } });
    const { orgId, creada } = await registrarCuenta(db, base);
    expect(creada).toBe(true);
    expect(db.store['usuarios/u1']).toMatchObject({ role: 'admin', activo: true, registro: 'propio', orgId, nombre: 'Ana', email: 'a@b.c' });
  });
  it('no pisa un registro existente', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', activo: true, registro: 'admin' } });
    await registrarCuenta(db, base);
    expect(db.store['usuarios/u1'].registro).toBe('admin');
  });
});

describe('aceptarLegales / legalesVigentes', () => {
  it('guarda versión vigente con fecha', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', orgId: 'o' } });
    await aceptarLegales(db, { uid: 'u1', versionTerminos: '2026-12-03', versionPrivacidad: '2026-12-03' });
    const u = db.store['usuarios/u1'];
    expect(u.orgId).toBe('o');
    expect(u.aceptaciones.terminos.version).toBe('2026-12-03');
    expect(u.aceptaciones.terminos.en).toBeDefined();
    expect(legalesVigentes(u)).toBe(true);
  });
  it('super_admin sin org puede aceptar', async () => {
    const db = fakeDb({ 'usuarios/r': { role: 'super_admin' } });
    await aceptarLegales(db, { uid: 'r', versionTerminos: '2026-12-03', versionPrivacidad: '2026-12-03' });
    expect(db.store['usuarios/r'].aceptaciones.privacidad.version).toBe('2026-12-03');
  });
  it('sin doc de usuario: sin-organizacion y no crea nada', async () => {
    const db = fakeDb();
    expect(await err(aceptarLegales(db, { uid: 'u1', versionTerminos: '2026-12-03', versionPrivacidad: '2026-12-03' }))).toBe('sin-organizacion');
    expect(db.store).toEqual({});
  });
  it('usuario sin orgId (no super_admin): sin-organizacion y no escribe', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', activo: true } });
    expect(await err(aceptarLegales(db, { uid: 'u1', versionTerminos: '2026-12-03', versionPrivacidad: '2026-12-03' }))).toBe('sin-organizacion');
    expect(db.store).toEqual({ 'usuarios/u1': { role: 'admin', activo: true } });
  });
  it('versión vieja lanza version-legal', async () => {
    const db = fakeDb({ 'usuarios/u1': {} });
    expect(await err(aceptarLegales(db, { uid: 'u1', versionTerminos: 'old', versionPrivacidad: '2026-12-03' }))).toBe('version-legal');
  });
  it('legalesVigentes false sin aceptaciones o con versión vieja', () => {
    expect(legalesVigentes({})).toBe(false);
    expect(legalesVigentes(undefined)).toBe(false);
    expect(legalesVigentes({ aceptaciones: { terminos: { version: 'old' }, privacidad: { version: '2026-12-03' } } })).toBe(false);
  });
});
