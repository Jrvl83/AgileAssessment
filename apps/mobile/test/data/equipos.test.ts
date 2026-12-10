import { dobleDatos } from './dobles-datos';
import { BORRAR_CAMPO } from '../../src/data/datos';
import { crearEquipos } from '../../src/data/equipos';

const ctx = { orgId: 'o1', uid: 'u1' };

describe('equipos', () => {
  it('crea con los campos exactos de la web, sin category si no se da', async () => {
    const p = dobleDatos();
    const id = await crearEquipos(p).crear(ctx, { nombre: 'Orión' });
    expect(id).toBe('nuevo1');
    expect(p.escrituras).toEqual([
      { op: 'crear', col: 'equipos', id: 'nuevo1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } },
    ]);
  });

  it('incluye category cuando se da', async () => {
    const p = dobleDatos();
    await crearEquipos(p).crear(ctx, { nombre: 'A', category: 'Software' });
    expect(p.escrituras[0]?.datos).toEqual({ nombre: 'A', activo: true, ownerId: 'u1', orgId: 'o1', category: 'Software' });
  });

  it('cambia activo, categoría (null borra el campo) y borra', async () => {
    const p = dobleDatos();
    const e = crearEquipos(p);
    await e.cambiarActivo('e1', false);
    await e.cambiarCategoria('e1', 'Otro');
    await e.cambiarCategoria('e1', null);
    await e.borrar('e1');
    expect(p.escrituras).toEqual([
      { op: 'actualizar', col: 'equipos', id: 'e1', datos: { activo: false } },
      { op: 'actualizar', col: 'equipos', id: 'e1', datos: { category: 'Otro' } },
      { op: 'actualizar', col: 'equipos', id: 'e1', datos: { category: BORRAR_CAMPO } },
      { op: 'borrar', col: 'equipos', id: 'e1' },
    ]);
  });

  it('escucha filtrando por orgId y ordena por nombre', () => {
    const p = dobleDatos();
    const cb = jest.fn();
    const baja = crearEquipos(p).escuchar('o1', cb, jest.fn());
    p.emitir('equipos', [
      { id: 'b', datos: { nombre: 'Zeta', activo: true, ownerId: 'u', orgId: 'o1' } },
      { id: 'a', datos: { nombre: 'Álamo', activo: false, ownerId: 'u', orgId: 'o1', category: 'Otro' } },
    ]);
    expect(cb).toHaveBeenCalledWith([
      { id: 'a', nombre: 'Álamo', activo: false, ownerId: 'u', orgId: 'o1', category: 'Otro' },
      { id: 'b', nombre: 'Zeta', activo: true, ownerId: 'u', orgId: 'o1' },
    ]);
    baja();
    expect(p.activas()).toBe(0);
  });
});

describe('equipos: errores de escritura en español', () => {
  const PERMISO = 'No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa.';
  const denegado = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });

  function fallando() {
    const p = dobleDatos();
    p.crear = jest.fn().mockRejectedValue(denegado());
    p.actualizar = jest.fn().mockRejectedValue(denegado());
    p.borrar = jest.fn().mockRejectedValue(denegado());
    return crearEquipos(p);
  }

  it('crear traduce el rechazo', async () => {
    await expect(fallando().crear(ctx, { nombre: 'A' })).rejects.toMatchObject({ name: 'ErrorApp', codigo: 'permiso', mensaje: PERMISO });
  });

  it('cambiarActivo traduce el rechazo', async () => {
    await expect(fallando().cambiarActivo('e1', false)).rejects.toMatchObject({ codigo: 'permiso', mensaje: PERMISO });
  });

  it('cambiarCategoria traduce el rechazo', async () => {
    await expect(fallando().cambiarCategoria('e1', 'Otro')).rejects.toMatchObject({ codigo: 'permiso', mensaje: PERMISO });
  });

  it('borrar traduce el rechazo', async () => {
    await expect(fallando().borrar('e1')).rejects.toMatchObject({ codigo: 'permiso', mensaje: PERMISO });
  });
});
