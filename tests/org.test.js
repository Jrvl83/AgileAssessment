import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { claimsPara, crearOrganizacion, contextoOrg, assertTeamInOrg, sincronizarAccesoMiembros } = require('../functions/lib/org.js');

// db falso: store = { 'col/id': data }
function fakeDb(store = {}) {
  const writes = [];
  const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    get: async () => ({ exists: path in store, data: () => store[path] }),
    collection: (c) => ({
      doc: (i) => ref(`${path}/${c}/${i}`),
      get: async () => ({
        docs: Object.keys(store)
          .filter((k) => k.startsWith(`${path}/${c}/`) && !k.slice(path.length + c.length + 2).includes('/'))
          .map((k) => ({ id: k.split('/').pop(), data: () => store[k] })),
      }),
    }),
  });
  return {
    writes,
    store,
    collection: (c) => ({ doc: (i) => ref(`${c}/${i}`) }),
    batch: () => {
      const ops = [];
      return {
        set: (r, d, o) => { ops.push([r.path, d, o]); },
        commit: async () => { ops.forEach(([p, d, o]) => { store[p] = o && o.merge ? { ...(store[p] || {}), ...d } : d; }); writes.push(...ops); },
      };
    },
  };
}
const ctx = (token = {}) => ({ auth: { uid: 'u1', token: { email_verified: true, ...token } } });
const susc = (estado, venceEn = null) => ({ suscripcion: { estado, venceEn } });
const code = async (p) => { try { await p; } catch (e) { return e.code || e.message; } return 'ok'; };

describe('claimsPara', () => {
  it('miembro dueño', async () => {
    const db = fakeDb({ 'usuarios/u1': { role: 'admin', orgId: 'o1' }, 'organizaciones/o1/miembros/u1': { uid: 'u1', rol: 'dueno' } });
    expect(await claimsPara(db, 'u1')).toEqual({ orgId: 'o1', rol: 'dueno' });
  });
  it('super_admin sin org', async () => {
    expect(await claimsPara(fakeDb({ 'usuarios/r': { role: 'super_admin' } }), 'r')).toEqual({ superAdmin: true });
  });
  it('super_admin con org', async () => {
    const db = fakeDb({ 'usuarios/r': { role: 'super_admin', orgId: 'o1' }, 'organizaciones/o1/miembros/r': { rol: 'dueno' } });
    expect(await claimsPara(db, 'r')).toEqual({ orgId: 'o1', rol: 'dueno', superAdmin: true });
  });
  it('sin membresía lanza', async () => {
    await expect(claimsPara(fakeDb({}), 'u')).rejects.toThrow('sin-organizacion');
  });
  it('puntero sin miembro doc no se confía', async () => {
    await expect(claimsPara(fakeDb({ 'usuarios/u': { orgId: 'o9' } }), 'u')).rejects.toThrow('sin-organizacion');
  });
  it('no confía en un rol distinto de dueno', async () => {
    const db = fakeDb({ 'usuarios/u1': { orgId: 'o1' }, 'organizaciones/o1/miembros/u1': { rol: 'root' } });
    await expect(claimsPara(db, 'u1')).rejects.toThrow('sin-organizacion');
  });
});

describe('crearOrganizacion', () => {
  it('crea org, miembro y puntero en un batch', async () => {
    const db = fakeDb({});
    const id = await crearOrganizacion(db, { orgId: 'o1', nombre: 'N', uid: 'u1', email: 'a@b.c', por: 'adm' });
    expect(id).toBe('o1');
    expect(db.store['organizaciones/o1'].suscripcion).toMatchObject({ estado: 'activa', venceEn: null, origen: 'manual', por: 'adm' });
    expect(db.store['organizaciones/o1/miembros/u1']).toMatchObject({ uid: 'u1', rol: 'dueno', email: 'a@b.c', nombre: 'N' });
    expect(db.store['usuarios/u1']).toEqual({ orgId: 'o1' });
  });
});

describe('contextoOrg', () => {
  it('sin auth: unauthenticated', async () => {
    expect(await code(contextoOrg(fakeDb(), {}, { escribir: false }))).toBe('unauthenticated');
  });
  it('vencida: escribir bloqueado, leer ok', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('vencida') });
    expect(await code(contextoOrg(db, ctx({ orgId: 'o1' }), { escribir: true }))).toBe('permission-denied');
    const r = await contextoOrg(db, ctx({ orgId: 'o1' }), { escribir: false });
    expect(r).toMatchObject({ orgId: 'o1', uid: 'u1', superAdmin: false, estado: 'vencida' });
  });
  it('prueba con venceEn pasado = vencida', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('prueba', 1) });
    expect(await code(contextoOrg(db, ctx({ orgId: 'o1' }), { escribir: true }))).toBe('permission-denied');
  });
  it('suspendida bloquea todo', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('suspendida') });
    expect(await code(contextoOrg(db, ctx({ orgId: 'o1' }), { escribir: false }))).toBe('permission-denied');
  });
  it('activa escribe; sin orgId en token deniega; org inexistente deniega', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('activa') });
    expect((await contextoOrg(db, ctx({ orgId: 'o1' }), { escribir: true })).estado).toBe('activa');
    expect(await code(contextoOrg(db, ctx({}), { escribir: false }))).toBe('permission-denied');
    expect(await code(contextoOrg(db, ctx({ orgId: 'zz' }), { escribir: false }))).toBe('permission-denied');
  });
  it('super_admin pasa sin org', async () => {
    const r = await contextoOrg(fakeDb(), ctx({ superAdmin: true }), { escribir: true });
    expect(r).toMatchObject({ superAdmin: true, uid: 'u1' });
  });
  it('email sin verificar: escribir falla con failed-precondition', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('activa') });
    const c = ctx({ orgId: 'o1', email_verified: false });
    expect(await code(contextoOrg(db, c, { escribir: true }))).toBe('failed-precondition');
    await expect(contextoOrg(db, c, { escribir: true })).rejects.toThrow('Verifica tu email para continuar.');
  });
  it('email sin verificar: leer ok', async () => {
    const db = fakeDb({ 'organizaciones/o1': susc('activa') });
    const r = await contextoOrg(db, ctx({ orgId: 'o1', email_verified: false }), { escribir: false });
    expect(r.orgId).toBe('o1');
  });
  it('super_admin sin verificar: ok', async () => {
    const r = await contextoOrg(fakeDb(), ctx({ superAdmin: true, email_verified: false }), { escribir: true });
    expect(r.superAdmin).toBe(true);
  });
});

describe('assertTeamInOrg', () => {
  const base = { 'organizaciones/o1': susc('activa'), 'equipos/t1': { orgId: 'o1', nombre: 'T' }, 'equipos/t2': { orgId: 'o2' } };
  it('equipo de mi org', async () => {
    expect(await assertTeamInOrg(fakeDb(base), ctx({ orgId: 'o1' }), 't1')).toEqual({ orgId: 'o1', nombre: 'T' });
  });
  it('equipo ajeno o inexistente: mismo error', async () => {
    const db = fakeDb(base);
    expect(await code(assertTeamInOrg(db, ctx({ orgId: 'o1' }), 't2'))).toBe('permission-denied');
    expect(await code(assertTeamInOrg(db, ctx({ orgId: 'o1' }), 'nope'))).toBe('permission-denied');
  });
  it('id inválido', async () => {
    expect(await code(assertTeamInOrg(fakeDb(base), ctx({ orgId: 'o1' }), ''))).toBe('invalid-argument');
  });
  it('super_admin: ajeno ok, inexistente not-found', async () => {
    const db = fakeDb(base);
    expect((await assertTeamInOrg(db, ctx({ superAdmin: true }), 't2')).orgId).toBe('o2');
    expect(await code(assertTeamInOrg(db, ctx({ superAdmin: true }), 'nope'))).toBe('not-found');
  });
  it('vencida: escribir bloqueado, leer ok', async () => {
    const db = fakeDb({ ...base, 'organizaciones/o1': susc('vencida') });
    expect(await code(assertTeamInOrg(db, ctx({ orgId: 'o1' }), 't1'))).toBe('permission-denied');
    expect((await assertTeamInOrg(db, ctx({ orgId: 'o1' }), 't1', { escribir: false })).orgId).toBe('o1');
  });
});

describe('sincronizarAccesoMiembros', () => {
  const miembros = { 'organizaciones/o1/miembros/a': { uid: 'a' }, 'organizaciones/o1/miembros/b': { uid: 'b' }, 'organizaciones/o1/miembros/c': { uid: 'c' } };
  const fakeAuth = (fallaEn = []) => {
    const calls = { upd: [], rev: [] };
    return {
      calls,
      updateUser: async (uid, p) => { if (fallaEn.includes(uid)) throw new Error('boom'); calls.upd.push([uid, p]); },
      revokeRefreshTokens: async (uid) => { calls.rev.push(uid); },
    };
  };
  it('suspender: deshabilita y revoca a todos', async () => {
    const a = fakeAuth();
    const r = await sincronizarAccesoMiembros(fakeDb(miembros), a, 'o1', true);
    expect(r).toEqual({ fallidos: [] });
    expect(a.calls.upd.map((x) => x[0]).sort()).toEqual(['a', 'b', 'c']);
    expect(a.calls.upd.every((x) => x[1].disabled === true)).toBe(true);
    expect(a.calls.rev.sort()).toEqual(['a', 'b', 'c']);
  });
  it('suspender: no deshabilita ni revoca a un super_admin', async () => {
    const a = fakeAuth();
    const st = { ...miembros, 'usuarios/b': { role: 'super_admin' }, 'usuarios/a': { role: 'admin' } };
    const r = await sincronizarAccesoMiembros(fakeDb(st), a, 'o1', true);
    expect(r).toEqual({ fallidos: [] });
    expect(a.calls.upd.map((x) => x[0]).sort()).toEqual(['a', 'c']);
    expect(a.calls.rev.sort()).toEqual(['a', 'c']);
  });
  it('un fallo no detiene a los demás y se lista', async () => {
    const a = fakeAuth(['b']);
    const r = await sincronizarAccesoMiembros(fakeDb(miembros), a, 'o1', true);
    expect(r).toEqual({ fallidos: ['b'] });
    expect(a.calls.upd.map((x) => x[0]).sort()).toEqual(['a', 'c']);
    expect(a.calls.rev.sort()).toEqual(['a', 'c']);
  });
  it('reactivar siempre pone disabled:false en todos (convergencia al reintentar)', async () => {
    const a = fakeAuth();
    await sincronizarAccesoMiembros(fakeDb(miembros), a, 'o1', false);
    expect(a.calls.upd.map((x) => x[1].disabled)).toEqual([false, false, false]);
    expect(a.calls.rev).toEqual([]);
  });
  it('usuario inexistente en Auth no cuenta como fallo', async () => {
    const a = fakeAuth();
    a.updateUser = async (uid) => { if (uid === 'a') { const e = new Error('x'); e.code = 'auth/user-not-found'; throw e; } };
    expect(await sincronizarAccesoMiembros(fakeDb(miembros), a, 'o1', true)).toEqual({ fallidos: [] });
  });
});

describe('crearOrganizacion con batch externo', () => {
  it('añade las operaciones al batch recibido y no hace commit', async () => {
    const db = fakeDb({});
    const ops = [];
    const batch = { set: (r, d, o) => { ops.push([r.path, d, o]); } };
    await crearOrganizacion(db, { orgId: 'o1', nombre: 'N', uid: 'u1', email: 'a@b.c', por: 'sistema', estado: 'prueba', venceEn: 5 }, { batch });
    expect(ops.map((o) => o[0]).sort()).toEqual(['organizaciones/o1', 'organizaciones/o1/miembros/u1', 'usuarios/u1']);
    expect(db.store).toEqual({});
  });
});
