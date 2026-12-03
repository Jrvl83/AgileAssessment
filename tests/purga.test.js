import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { orgEnEliminacion, orgsAPurgar, purgarOrg } = require('../functions/lib/purga.js');

const AHORA = 1_700_000_000_000;
const DOC_ID = '__name__';

// Firestore falso: rutas planas, consultas where (==, <=, >=, <, in, campos anidados y documentId),
// lotes con tope de 400 operaciones, update con rutas con punto y ganchos para simular triggers/fallos.
function fakeDb(seed, { onDelete, failCommit } = {}) {
  const store = new Map(Object.entries(seed));
  const commits = [];
  const getField = (data, field) => field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);
  const setField = (obj, field, v) => {
    const ks = field.split('.');
    let o = obj;
    ks.slice(0, -1).forEach((k) => {
      o[k] = o[k] && typeof o[k] === 'object' ? { ...o[k] } : {};
      o = o[k];
    });
    o[ks[ks.length - 1]] = v;
  };
  const del = (path) => {
    store.delete(path);
    if (onDelete) onDelete(path, store);
  };
  const update = (path, d) => {
    if (!store.has(path)) throw new Error('no existe ' + path);
    const cur = structuredClone(store.get(path));
    Object.entries(d).forEach(([k, v]) => setField(cur, k, v));
    store.set(path, cur);
  };
  const snapOf = (path) => ({
    id: path.split('/').pop(),
    exists: store.has(path),
    data: () => store.get(path),
    ref: docRef(path),
  });
  const docRef = (path) => ({
    id: path.split('/').pop(),
    path,
    get: async () => snapOf(path),
    delete: async () => del(path),
    update: async (d) => update(path, d),
    collection: (n) => colRef(`${path}/${n}`),
  });
  const match = (op, a, b) => {
    if (op === 'in') return b.includes(a);
    if (a === undefined) return false;
    if (op === '==') return a === b;
    if (typeof a !== typeof b) return false;
    if (op === '<=') return a <= b;
    if (op === '>=') return a >= b;
    if (op === '<') return a < b;
    throw new Error('op no soportado ' + op);
  };
  const query = (path, filters) => ({
    where: (field, op, v) => {
      if (op === 'in' && v.length > 30) throw new Error('in > 30');
      const f = typeof field === 'string' ? field : DOC_ID;
      return query(path, [...filters, [f, op, v]]);
    },
    get: async () => {
      const depth = path.split('/').length + 1;
      const docs = [...store.keys()]
        .filter((k) => k.startsWith(path + '/') && k.split('/').length === depth)
        .filter((k) =>
          filters.every(([f, op, v]) => match(op, f === DOC_ID ? k.split('/').pop() : getField(store.get(k), f), v))
        )
        .map(snapOf);
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  });
  const colRef = (path) => ({ ...query(path, []), doc: (id) => docRef(`${path}/${id}`) });
  return {
    store,
    commits,
    collection: colRef,
    batch: () => {
      const ops = [];
      return {
        delete: (ref) => ops.push(['delete', ref.path]),
        update: (ref, d) => ops.push(['update', ref.path, d]),
        commit: async () => {
          if (ops.length > 400) throw new Error('lote > 400');
          if (failCommit && failCommit(ops)) throw new Error('commit falló');
          commits.push(ops.length);
          ops.forEach(([t, p, d]) => (t === 'delete' ? del(p) : update(p, d)));
        },
      };
    },
  };
}

function fakeAuth({ fallaPrimera = false } = {}) {
  const borrados = [];
  let fallo = fallaPrimera;
  return {
    borrados,
    deleteUser: async (uid) => {
      if (fallo) {
        fallo = false;
        throw Object.assign(new Error('auth caído'), { code: 'auth/internal-error' });
      }
      if (uid === 'uGone') throw Object.assign(new Error('no existe'), { code: 'auth/user-not-found' });
      borrados.push(uid);
    },
  };
}

const COLS = ['equipos', 'ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes', 'portales'];

function semilla() {
  const s = {
    'organizaciones/o1': {
      nombre: 'Org Uno',
      suscripcion: { estado: 'suspendida' },
      eliminacion: { solicitadaEn: AHORA - 10, borrarEn: AHORA - 1, solicitadaPor: 'u1', estadoPrevio: {} },
    },
    'organizaciones/o1/miembros/u1': { rol: 'dueno', email: 'u1@x.com' },
    'organizaciones/o1/miembros/u2': { rol: 'coach' },
    'organizaciones/o1/miembros/uGone': { rol: 'coach' },
    'organizaciones/o1/miembros/sa': { rol: 'coach' },
    'organizaciones/o1/miembros/ux': { rol: 'coach' },
    'usuarios/u1': { role: 'admin', orgId: 'o1', email: 'u1@x.com' },
    'usuarios/u2': { role: 'admin', orgId: 'o1' },
    'usuarios/uGone': { orgId: 'o1' },
    'usuarios/sa': { role: 'super_admin', email: 'sa@x.com' },
    'usuarios/ux': { role: 'admin', orgId: 'o2' },
    'organizaciones/o2': { nombre: 'Org Dos', suscripcion: { estado: 'activa' } },
    'organizaciones/o2/miembros/u9': { rol: 'dueno' },
    'usuarios/u9': { role: 'admin', orgId: 'o2' },
    'organizaciones/o1_x': { nombre: 'Org prefijo', suscripcion: { estado: 'activa' } },
    'equipos/t1': { orgId: 'o1', nombre: 'T1' },
    'equipos/t2': { orgId: 'o2', nombre: 'T2' },
    'equipos/tHuerf': { nombre: 'Sin org' },
    'ciclos/c1': { orgId: 'o1' },
    'ciclos/c2': { orgId: 'o2' },
    'ciclos/cHuerf': { ownerId: 'u1' },
    'respuestas/rHuerf': { equipoId: 't1' },
    'planes/p1': { orgId: 'o1', equipoId: 't1' },
    'planes/p2': { orgId: 'o2', equipoId: 't2' },
    'analisis_ia/a1': { orgId: 'o1' },
    'analisis_ia/a2': { orgId: 'o2' },
    'reportes/rep1': { orgId: 'o1' },
    'reportes/rep2': { orgId: 'o2' },
    'portales/tok1': { orgId: 'o1', teamId: 't1' },
    'portales/tok2': { orgId: 'o2', teamId: 't2' },
    'portales/legacy': { teamId: 'tHuerf' },
    'portales/legacyT1': { teamId: 't1' }, // ficha legada sin orgId de un equipo de la org
    'portalIndex/t1': { token: 'tok1' },
    'portalIndex/t2': { token: 'tok2' },
    'portalIndex/tHuerf': { token: 'legacy' },
    'workspaces/o1': { marca: 'X' },
    'workspaces/o2': { marca: 'Y' },
    'workspaces_privado/o1': { webhookUrl: 'https://h.test' },
    'workspaces_privado/o2': { webhookUrl: 'https://h2.test' },
    'configuraciones/o1': { customQuestions: {} },
    'configuraciones/o2': { customQuestions: {} },
    'limites/ia_o1_202611': { n: 3 },
    'limites/ia_o1_202612': { n: 1 },
    'limites/ia_o1_x_202612': { n: 7 },
    'limites/ia_o2_202612': { n: 2 },
    'limites/ficha_tok1_c1': { n: 5 },
    'limites/ficha_tok2_c2': { n: 4 },
    'limites/ficha_legacy_cHuerf': { n: 1 },
    'limites/ip_abcdef': { n: 1 },
    'auditLog/l1': { accion: 'workspace_admin.created', realizadoPor: 'sa', detalles: { uid: 'u1', email: 'u1@x.com', nombre: 'U1', orgId: 'o1' } },
    'auditLog/l2': { accion: 'workspace_admin.created', realizadoPor: 'sa', detalles: { uid: 'u2', email: 'u2@x.com', nombre: 'U2' } },
    'auditLog/l3': { accion: 'cuenta.eliminacion_solicitada', realizadoPor: 'u1', detalles: { orgId: 'o1', borrarEn: 5 } },
    'auditLog/l4': { accion: 'workspace_admin.created', realizadoPor: 'sa', detalles: { uid: 'u9', email: 'u9@x.com', orgId: 'o2' } },
  };
  // Más de 400 respuestas: obliga a partir en lotes.
  for (let i = 0; i < 450; i++) s[`respuestas/r1_${i}`] = { orgId: 'o1', equipoId: 't1' };
  s['respuestas/r2'] = { orgId: 'o2', equipoId: 't2' };
  return s;
}

const ajenas = (store) =>
  [...store.entries()].filter(
    ([k, v]) => !(v && v.orgId === 'o1') && !k.startsWith('organizaciones/o1/') && k !== 'organizaciones/o1'
  );
const deOtros = (seed) =>
  Object.fromEntries(
    Object.entries(seed).filter(
      ([k, v]) =>
        (v && (v.orgId === 'o2' || v.orgId === undefined)) &&
        !k.startsWith('organizaciones/o1') &&
        !k.endsWith('/o1') &&
        !/^limites\/(ia_o1_2|ficha_tok1_)/.test(k) &&
        !['usuarios/u1', 'usuarios/u2', 'usuarios/uGone', 'portalIndex/t1', 'portales/legacyT1'].includes(k) &&
        !k.startsWith('auditLog/')
    )
  );

describe('orgEnEliminacion', () => {
  it('true con eliminacion o con la org inexistente; false sin ella', async () => {
    const db = fakeDb(semilla());
    expect(await orgEnEliminacion(db, 'o1')).toBe(true);
    expect(await orgEnEliminacion(db, 'noExiste')).toBe(true);
    expect(await orgEnEliminacion(db, 'o2')).toBe(false);
  });
});

describe('orgsAPurgar', () => {
  it('devuelve solo las orgs con borrarEn vencido', async () => {
    const s = semilla();
    s['organizaciones/o3'] = { eliminacion: { borrarEn: AHORA + 1000 } };
    s['organizaciones/o4'] = { eliminacion: { borrarEn: AHORA } };
    const db = fakeDb(s);
    expect((await orgsAPurgar(db, AHORA)).sort()).toEqual(['o1', 'o4']);
  });
});

describe('purgarOrg', () => {
  it('purga completa: no queda nada de la org y lo ajeno queda intacto', async () => {
    const seed = semilla();
    const otros = deOtros(seed);
    const db = fakeDb(structuredClone(seed));
    const auth = fakeAuth();
    const antes = db.store.size;

    const res = await purgarOrg(db, auth, 'o1', { ahoraMs: AHORA });

    for (const c of COLS) {
      const quedan = [...db.store.entries()].filter(([k, v]) => k.startsWith(c + '/') && v.orgId === 'o1');
      expect(quedan, c).toEqual([]);
    }
    for (const p of [
      'workspaces/o1',
      'workspaces_privado/o1',
      'configuraciones/o1',
      'portalIndex/t1',
      'usuarios/u1',
      'usuarios/u2',
      'usuarios/uGone',
      'organizaciones/o1',
      'limites/ia_o1_202611',
      'limites/ia_o1_202612',
      'limites/ficha_tok1_c1',
    ]) {
      expect(db.store.has(p), p).toBe(false);
    }
    expect([...db.store.keys()].filter((k) => k.startsWith('organizaciones/o1/'))).toEqual([]);
    expect(auth.borrados.sort()).toEqual(['u1', 'u2']);

    // Otra org, huérfanos sin orgId, ip_*, prefijo parecido y super_admin/otro org: intactos.
    for (const [k, v] of Object.entries(otros)) expect(db.store.get(k), k).toEqual(v);
    expect(db.store.get('usuarios/sa')).toEqual(seed['usuarios/sa']);
    expect(db.store.get('usuarios/ux')).toEqual(seed['usuarios/ux']);
    expect(db.store.get('limites/ia_o1_x_202612')).toEqual({ n: 7 });
    expect(db.store.get('organizaciones/o1_x')).toEqual(seed['organizaciones/o1_x']);
    expect(db.store.get('portales/legacy')).toEqual(seed['portales/legacy']);
    // Ficha sin orgId pero de un equipo de la org: se borra (como hace onEquipoWrite).
    expect(db.store.has('portales/legacyT1')).toBe(false);
    expect(db.store.get('portalIndex/tHuerf')).toEqual(seed['portalIndex/tHuerf']);
    expect(db.store.get('limites/ficha_legacy_cHuerf')).toEqual({ n: 1 });

    // auditLog: se conserva, email sustituido solo en los de la org.
    expect(db.store.get('auditLog/l1').detalles).toEqual({ uid: 'u1', email: '[eliminado]', nombre: '[eliminado]', orgId: 'o1' });
    expect(db.store.get('auditLog/l2').detalles).toEqual({ uid: 'u2', email: '[eliminado]', nombre: '[eliminado]' });
    expect(db.store.get('auditLog/l3').detalles).toEqual({ orgId: 'o1', borrarEn: 5 });
    expect(db.store.get('auditLog/l4').detalles.email).toBe('u9@x.com');

    expect(res).toEqual({ docs: antes - db.store.size });
    expect(Math.max(...db.commits)).toBeLessThanOrEqual(400);
    expect(ajenas(db.store).length).toBe(db.store.size);
  });

  it('la org se borra al final', async () => {
    const orden = [];
    const db = fakeDb(semilla(), { onDelete: (p) => orden.push(p) });
    await purgarOrg(db, fakeAuth(), 'o1', { ahoraMs: AHORA });
    expect(orden[orden.length - 1]).toBe('organizaciones/o1');
    expect(orden.indexOf('equipos/t1')).toBe(0);
  });

  it('borra los límites de las fichas aunque el trigger de equipos ya haya quitado la ficha', async () => {
    // Simula onEquipoWrite: al borrar el equipo desaparecen su ficha y su índice.
    const db = fakeDb(semilla(), {
      onDelete: (p, store) => {
        if (p === 'equipos/t1') {
          store.delete('portales/tok1');
          store.delete('portalIndex/t1');
        }
      },
    });
    await purgarOrg(db, fakeAuth(), 'o1', { ahoraMs: AHORA });
    expect(db.store.has('limites/ficha_tok1_c1')).toBe(false);
    expect(db.store.get('limites/ficha_tok2_c2')).toEqual({ n: 4 });
  });

  it('reanudable: si deleteUser falla, la org sigue y una segunda llamada completa la purga', async () => {
    const db = fakeDb(semilla());
    const auth = fakeAuth({ fallaPrimera: true });
    await expect(purgarOrg(db, auth, 'o1', { ahoraMs: AHORA })).rejects.toThrow('auth caído');
    expect(db.store.has('organizaciones/o1')).toBe(true);
    expect(db.store.has('organizaciones/o1/miembros/u1')).toBe(true);

    await purgarOrg(db, auth, 'o1', { ahoraMs: AHORA });
    expect(db.store.has('organizaciones/o1')).toBe(false);
    expect([...db.store.keys()].filter((k) => k.startsWith('organizaciones/o1/'))).toEqual([]);
    expect(db.store.has('usuarios/u1')).toBe(false);
    expect(auth.borrados.sort()).toEqual(['u1', 'u2']);
  });

  it('reanudable: un corte tras borrar las fichas no pierde sus límites', async () => {
    let cortar = true;
    const db = fakeDb(semilla(), {
      failCommit: (ops) => {
        if (cortar && ops.some(([, p]) => p.startsWith('limites/'))) {
          cortar = false;
          return true;
        }
        return false;
      },
    });
    await expect(purgarOrg(db, fakeAuth(), 'o1', { ahoraMs: AHORA })).rejects.toThrow('commit falló');
    expect(db.store.has('portales/tok1')).toBe(false);
    expect(db.store.has('limites/ficha_tok1_c1')).toBe(true);

    await purgarOrg(db, fakeAuth(), 'o1', { ahoraMs: AHORA });
    expect(db.store.has('limites/ficha_tok1_c1')).toBe(false);
    expect(db.store.has('organizaciones/o1')).toBe(false);
  });

  it('no toca una org sin eliminación ni con borrarEn futuro', async () => {
    const s = semilla();
    s['organizaciones/o3'] = { eliminacion: { borrarEn: AHORA + 1000 } };
    s['equipos/t3'] = { orgId: 'o3' };
    const db = fakeDb(s);
    const auth = fakeAuth();
    await expect(purgarOrg(db, auth, 'o2', { ahoraMs: AHORA })).rejects.toThrow('sin-eliminacion');
    await expect(purgarOrg(db, auth, 'o3', { ahoraMs: AHORA })).rejects.toThrow('no-vencida');
    expect(db.store.size).toBe(Object.keys(s).length);
    expect(auth.borrados).toEqual([]);
  });

  it('org inexistente (ya purgada): no hace nada', async () => {
    const s = semilla();
    const db = fakeDb(s);
    expect(await purgarOrg(db, fakeAuth(), 'noExiste', { ahoraMs: AHORA })).toEqual({ docs: 0 });
    expect(db.store.size).toBe(Object.keys(s).length);
  });
});
