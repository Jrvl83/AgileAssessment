import { dobleDatos } from './dobles-datos';
import { HORA_SERVIDOR } from '../../src/data/datos';
import { crearCiclos, sugerirNombreCiclo } from '../../src/data/ciclos';
import { ErrorApp } from '../../src/data/errores';

const ctx = { orgId: 'o1', uid: 'u1' };
const c = (id: string, nombre: string, activo = false) => ({ id, nombre, activo });

describe('ciclos', () => {
  it('crearYAbrir: crea, cierra los abiertos en lote y activa el nuevo', async () => {
    const p = dobleDatos();
    const id = await crearCiclos(p).crearYAbrir(ctx, 'Ciclo 2', [c('c0', 'Ciclo 1', true), c('c9', 'Viejo')]);
    expect(id).toBe('nuevo1');
    expect(p.escrituras).toEqual([
      { op: 'crear', col: 'ciclos', id: 'nuevo1', datos: { nombre: 'Ciclo 2', activo: false, ownerId: 'u1', orgId: 'o1', creadoEn: HORA_SERVIDOR } },
      { op: 'lote-actualizar', col: 'ciclos', id: 'c0', datos: { activo: false } },
      { op: 'actualizar', col: 'ciclos', id: 'nuevo1', datos: { activo: true } },
    ]);
  });

  it('rechaza nombre repetido o vacío sin escribir', async () => {
    const p = dobleDatos();
    const ciclos = crearCiclos(p);
    await expect(ciclos.crearYAbrir(ctx, ' ciclo 1 ', [c('a', 'Ciclo 1')])).rejects.toMatchObject({
      codigo: 'validacion',
      mensaje: 'Ya existe un ciclo llamado "ciclo 1".',
    });
    await expect(ciclos.crearYAbrir(ctx, '  ', [])).rejects.toBeInstanceOf(ErrorApp);
    expect(p.escrituras).toEqual([]);
  });

  it('cerrar desactiva', async () => {
    const p = dobleDatos();
    await crearCiclos(p).cerrar('c1');
    expect(p.escrituras).toEqual([{ op: 'actualizar', col: 'ciclos', id: 'c1', datos: { activo: false } }]);
  });

  it('escuchar devuelve ciclos ordenados', () => {
    const p = dobleDatos();
    const cb = jest.fn();
    crearCiclos(p).escuchar('o1', cb, jest.fn());
    p.emitir('ciclos', [
      { id: 'b', datos: { nombre: 'B', activo: true, creadoEn: 200 } },
      { id: 'a', datos: { nombre: 'A', activo: false, creadoEn: 100 } },
    ]);
    expect(cb.mock.calls[0][0].map((x: { id: string }) => x.id)).toEqual(['a', 'b']);
  });

  it('sugerirNombreCiclo', () => {
    expect(sugerirNombreCiclo([])).toBe('Ciclo 1');
    expect(sugerirNombreCiclo([c('1', 'Ciclo 1'), c('2', 'Ciclo 2')])).toBe('Ciclo 3');
    expect(sugerirNombreCiclo([c('2', 'Ciclo 2')])).toBe('Ciclo 3');
  });
});

describe('ciclos: errores de escritura en español', () => {
  const denegado = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });

  it('crearYAbrir traduce el rechazo del puerto', async () => {
    const p = dobleDatos();
    p.crear = jest.fn().mockRejectedValue(Object.assign(new Error('offline'), { code: 'unavailable' }));
    await expect(crearCiclos(p).crearYAbrir(ctx, 'Ciclo 1', [])).rejects.toMatchObject({
      name: 'ErrorApp',
      codigo: 'sin-red',
      mensaje: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
    });
  });

  it('crearYAbrir deja pasar la validación sin cambios', async () => {
    const p = dobleDatos();
    await expect(crearCiclos(p).crearYAbrir(ctx, '', [])).rejects.toMatchObject({
      codigo: 'validacion',
      mensaje: 'Escribe un nombre para el ciclo.',
    });
  });

  it('cerrar traduce el rechazo', async () => {
    const p = dobleDatos();
    p.actualizar = jest.fn().mockRejectedValue(denegado());
    await expect(crearCiclos(p).cerrar('c1')).rejects.toMatchObject({ name: 'ErrorApp', codigo: 'permiso' });
  });
});
