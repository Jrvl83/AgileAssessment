import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { migrarOrganizaciones } = require('../functions/lib/migrar-organizaciones.js');

// Firestore falso mínimo: colecciones anidadas, batch set/update, centinela delete().
function fakeDb(seed) {
  const store = new Map(Object.entries(seed)); // 'col/id' o 'col/id/sub/id' -> data
  const isDel = (v) => v && typeof v === 'object' && v.constructor && v.constructor.name === 'DeleteTransform';
  const apply = (path, data, merge, update) => {
    const cur = store.get(path);
    if (update && !cur) throw new Error('no existe ' + path);
    const base = merge || update ? { ...(cur || {}) } : {};
    for (const [k, v] of Object.entries(data)) {
      if (isDel(v)) delete base[k];
      else base[k] = v;
    }
    store.set(path, base);
  };
  const docRef = (path) => ({
    id: path.split('/').pop(),
    path,
    get: async () => ({ exists: store.has(path), id: path.split('/').pop(), data: () => store.get(path), ref: docRef(path) }),
    set: async (d, o) => apply(path, d, o && o.merge, false),
    update: async (d) => apply(path, d, false, true),
    collection: (n) => colRef(`${path}/${n}`),
  });
  const colRef = (path) => ({
    doc: (id) => docRef(`${path}/${id}`),
    get: async () => {
      const depth = path.split('/').length + 1;
      const docs = [...store.keys()]
        .filter((k) => k.startsWith(path + '/') && k.split('/').length === depth)
        .map((k) => ({ id: k.split('/').pop(), data: () => store.get(k), ref: docRef(k) }));
      return { docs };
    },
  });
  return {
    store,
    collection: colRef,
    batch: () => {
      const ops = [];
      return {
        set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        update: (ref, d) => ops.push(() => ref.update(d)),
        commit: async () => { for (const op of ops) await op(); },
      };
    },
  };
}

const seed = () => ({
  'usuarios/c1': { role: 'admin', nombre: 'Ana', email: 'a@x.com', activo: true },
  'usuarios/c2': { role: 'admin', email: 'b@x.com', activo: false },
  'usuarios/sa': { role: 'super_admin', email: 's@x.com' },
  'equipos/t1': { ownerId: 'c1', nombre: 'T1' },
  'equipos/t2': { ownerId: 'c2' },
  'ciclos/k1': { ownerId: 'c1', equipoId: 't1' },
  'respuestas/r1': { equipoId: 't1' },
  'respuestas/r2': { equipoId: 'nada' },
  'planes/p1': { ownerId: 'c2', equipoId: 't2' },
  'analisis_ia/a1': { teamId: 't1' },
  'reportes/e1': { ownerId: 'c1' },
  'portales/tok': { teamId: 't2' },
  'workspaces/c1': { aiEnabled: true, webhookUrl: 'https://hook.example/x', extra: 1 },
  'workspaces/c2': { aiEnabled: false },
});

function mkAuth() {
  const claims = {};
  return { claims, setCustomUserClaims: async (uid, c) => { claims[uid] = c; } };
}
const portalService = { migrateAll: async () => ({ fichas: 0, errores: 0 }) };

describe('migrarOrganizaciones', () => {
  it('crea orgs, rellena orgId, limpia workspaces y pone claims', async () => {
    const db = fakeDb(seed());
    const auth = mkAuth();
    const r = await migrarOrganizaciones(db, auth, { portalService });
    expect(r.organizaciones).toBe(2);
    expect(db.store.get('organizaciones/c1').suscripcion.estado).toBe('activa');
    expect(db.store.get('organizaciones/c2').suscripcion.estado).toBe('suspendida');
    expect(db.store.get('organizaciones/c1/miembros/c1').rol).toBe('dueno');
    expect(db.store.get('usuarios/c1').orgId).toBe('c1');
    expect(db.store.has('organizaciones/sa')).toBe(false);
    expect(db.store.get('equipos/t1').orgId).toBe('c1');
    expect(db.store.get('respuestas/r1').orgId).toBe('c1');
    expect(db.store.get('analisis_ia/a1').orgId).toBe('c1');
    expect(db.store.get('portales/tok').orgId).toBe('c2');
    expect(db.store.get('respuestas/r2').orgId).toBeUndefined();
    expect(r.sinOwner).toEqual(['respuestas/r2']);
    expect(db.store.get('workspaces/c1')).toEqual({ aiEnabled: true });
    expect(db.store.get('workspaces_privado/c1').webhookUrl).toBe('https://hook.example/x');
    expect(r.workspacesLimpiados).toBe(1);
    expect(auth.claims.c1).toEqual({ orgId: 'c1', rol: 'dueno' });
    expect(auth.claims.sa).toEqual({ superAdmin: true });
    expect(r.claims).toBe(3);
  });

  it('segunda ejecución: todos los contadores de escritura en 0 y no pisa suscripcion', async () => {
    const db = fakeDb(seed());
    const auth = mkAuth();
    await migrarOrganizaciones(db, auth, { portalService });
    db.store.get('organizaciones/c1').suscripcion.estado = 'prueba-editada';
    const r = await migrarOrganizaciones(db, auth, { portalService });
    for (const k of ['organizaciones', 'equipos', 'ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes', 'portales', 'workspacesLimpiados']) {
      expect(r[k], k).toBe(0);
    }
    expect(db.store.get('organizaciones/c1').suscripcion.estado).toBe('prueba-editada');
  });

  it('reutiliza una org existente sin sobrescribir suscripcion y repara miembro/puntero', async () => {
    const s = seed();
    s['organizaciones/c1'] = { nombre: 'Vieja', suscripcion: { estado: 'activa', marca: 'keep' } };
    const db = fakeDb(s);
    const r = await migrarOrganizaciones(db, mkAuth(), { portalService });
    expect(db.store.get('organizaciones/c1').suscripcion.marca).toBe('keep');
    expect(db.store.get('organizaciones/c1/miembros/c1').rol).toBe('dueno');
    expect(db.store.get('usuarios/c1').orgId).toBe('c1');
    expect(r.organizaciones).toBe(2);
  });

  it('super_admin dueño de datos obtiene org y claims con orgId', async () => {
    const s = seed();
    s['equipos/t9'] = { ownerId: 'sa' };
    const db = fakeDb(s);
    const auth = mkAuth();
    await migrarOrganizaciones(db, auth, { portalService });
    expect(db.store.get('equipos/t9').orgId).toBe('sa');
    expect(auth.claims.sa).toEqual({ orgId: 'sa', rol: 'dueno', superAdmin: true });
  });

  it('respeta la org existente de un coach cuyo orgId no es su uid', async () => {
    const s = seed();
    s['usuarios/c3'] = { role: 'admin', email: 'c@x.com', orgId: 'org-xyz' };
    s['organizaciones/org-xyz'] = { nombre: 'Real', suscripcion: { estado: 'suspendida', marca: 'keep' } };
    s['organizaciones/org-xyz/miembros/c3'] = { uid: 'c3', rol: 'dueno' };
    s['equipos/t3'] = { ownerId: 'c3' };
    s['ciclos/k3'] = { ownerId: 'c3', equipoId: 't3' };
    const db = fakeDb(s);
    const auth = mkAuth();
    await migrarOrganizaciones(db, auth, { portalService });
    expect(db.store.get('usuarios/c3').orgId).toBe('org-xyz');
    expect(db.store.get('organizaciones/org-xyz')).toEqual({ nombre: 'Real', suscripcion: { estado: 'suspendida', marca: 'keep' } });
    expect(db.store.has('organizaciones/c3')).toBe(false);
    expect(db.store.get('equipos/t3').orgId).toBe('org-xyz');
    expect(db.store.get('ciclos/k3').orgId).toBe('org-xyz');
    expect(auth.claims.c3).toEqual({ orgId: 'org-xyz', rol: 'dueno' });
    const r = await migrarOrganizaciones(db, auth, { portalService });
    for (const k of ['organizaciones', 'equipos', 'ciclos', 'respuestas', 'planes', 'analisis_ia', 'reportes', 'portales', 'workspacesLimpiados']) {
      expect(r[k], k).toBe(0);
    }
    expect(db.store.has('organizaciones/c3')).toBe(false);
  });
});
