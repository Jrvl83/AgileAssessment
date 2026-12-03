import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { migrarVerificacion } = require('../functions/lib/migrar-verificacion.js');

function fakes(usuarios, authUsers) {
  const updates = [];
  const sets = [];
  const db = {
    collection: () => ({
      get: async () => ({ docs: Object.entries(usuarios).map(([id, d]) => ({
        id,
        data: () => d,
        ref: { set: async (v, o) => { sets.push([id, v, o]); usuarios[id] = { ...usuarios[id], ...v }; } },
      })) }),
    }),
  };
  const auth = {
    getUser: async (uid) => {
      if (!authUsers[uid]) { const e = new Error('nf'); e.code = 'auth/user-not-found'; throw e; }
      return authUsers[uid];
    },
    updateUser: async (uid, p) => { updates.push([uid, p]); authUsers[uid].emailVerified = p.emailVerified; },
  };
  return { db, auth, updates, sets };
}
const au = (emailVerified, lastSignInTime) => ({ emailVerified, metadata: { lastSignInTime } });

describe('migrarVerificacion', () => {
  it('con login: verifica y marca admin', async () => {
    const f = fakes({ a: { role: 'admin' } }, { a: au(false, 'x') });
    const r = await migrarVerificacion(f.db, f.auth);
    expect(f.updates).toEqual([['a', { emailVerified: true }]]);
    expect(f.sets).toEqual([['a', { registro: 'admin' }, { merge: true }]]);
    expect(r).toEqual({ marcadosRegistro: 1, verificados: 1, sinLogin: 0 });
  });
  it('sin login: solo marca admin', async () => {
    const f = fakes({ a: { role: 'admin' } }, { a: au(false, undefined) });
    const r = await migrarVerificacion(f.db, f.auth);
    expect(f.updates).toEqual([]);
    expect(r).toEqual({ marcadosRegistro: 1, verificados: 0, sinLogin: 1 });
  });
  it('ya verificado: no llama updateUser', async () => {
    const f = fakes({ a: { role: 'admin' } }, { a: au(true, 'x') });
    const r = await migrarVerificacion(f.db, f.auth);
    expect(f.updates).toEqual([]);
    expect(r).toEqual({ marcadosRegistro: 1, verificados: 0, sinLogin: 0 });
  });
  it('registro propio y super_admin no se tocan', async () => {
    const f = fakes({ a: { registro: 'propio' }, s: { role: 'super_admin' } }, { a: au(false, 'x'), s: au(false, 'x') });
    const r = await migrarVerificacion(f.db, f.auth);
    expect(f.updates).toEqual([]);
    expect(f.sets).toEqual([]);
    expect(r).toEqual({ marcadosRegistro: 0, verificados: 0, sinLogin: 0 });
  });
  it('usuario inexistente en Auth: se salta sin contar', async () => {
    const f = fakes({ a: { role: 'admin' } }, {});
    const r = await migrarVerificacion(f.db, f.auth);
    expect(f.sets).toEqual([]);
    expect(r).toEqual({ marcadosRegistro: 0, verificados: 0, sinLogin: 0 });
  });
  it('segunda ejecución: todo en 0', async () => {
    const f = fakes({ a: { role: 'admin' }, b: { role: 'admin' } }, { a: au(false, 'x'), b: au(false, undefined) });
    await migrarVerificacion(f.db, f.auth);
    const r = await migrarVerificacion(f.db, f.auth);
    expect(r).toEqual({ marcadosRegistro: 0, verificados: 0, sinLogin: 0 });
  });
});
