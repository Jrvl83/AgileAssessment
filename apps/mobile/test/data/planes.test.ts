import { HORA_SERVIDOR } from '../../src/data/datos';
import { crearPlanes } from '../../src/data/planes';
import { dobleDatos } from './dobles-datos';

const equipo = { id: 'e1', nombre: 'Orión', activo: true, ownerId: 'u9', orgId: 'o1' };
const ctx = { orgId: 'o1', uid: 'u1' };

describe('planes', () => {
  it('crear escribe los campos de la web sin token', async () => {
    const p = dobleDatos();
    const id = await crearPlanes(p).crear(
      ctx,
      equipo,
      { iniciativa: '  Retro mensual ', responsable: ' Ana ', fechaObjetivo: '2026-12-31', dimension: 'eventos', ciclo: 'Ciclo 2' },
      null,
    );
    expect(id).toBe('nuevo1');
    expect(p.escrituras).toEqual([
      {
        op: 'crear',
        col: 'planes',
        id: 'nuevo1',
        datos: {
          equipoId: 'e1',
          equipoNombre: 'Orión',
          ownerId: 'u9',
          orgId: 'o1',
          iniciativa: 'Retro mensual',
          responsable: 'Ana',
          fechaObjetivo: '2026-12-31',
          estado: 'pendiente',
          ciclo: 'Ciclo 2',
          dimension: 'eventos',
          fechaCreacion: HORA_SERVIDOR,
        },
      },
    ]);
  });

  it('crear incluye portalToken solo si existe', async () => {
    const p = dobleDatos();
    await crearPlanes(p).crear(ctx, equipo, { iniciativa: 'X', ciclo: 'Ciclo 2' }, 'tok1');
    const datos = p.escrituras[0]?.datos as Record<string, unknown>;
    expect(datos.portalToken).toBe('tok1');
    expect(datos.responsable).toBe('');
    expect(datos.fechaObjetivo).toBe('');
    expect(datos.dimension).toBe('');
  });

  it('cambiarEstado escribe estado y updatedByTeam:false', async () => {
    const p = dobleDatos();
    await crearPlanes(p).cambiarEstado('a1', 'en-curso');
    expect(p.escrituras).toEqual([
      { op: 'actualizar', col: 'planes', id: 'a1', datos: { estado: 'en-curso', updatedByTeam: false } },
    ]);
  });

  it('borrar elimina el documento', async () => {
    const p = dobleDatos();
    await crearPlanes(p).borrar('a1');
    expect(p.escrituras).toEqual([{ op: 'borrar', col: 'planes', id: 'a1' }]);
  });

  it('escucharEquipo ordena por fechaCreacion descendente', () => {
    const p = dobleDatos({
      planes: [
        { id: 'a', datos: { iniciativa: 'A', fechaCreacion: 100, estado: 'pendiente' } },
        { id: 'b', datos: { iniciativa: 'B', fechaCreacion: 300, estado: 'en-curso', updatedByTeam: true } },
        { id: 'c', datos: { iniciativa: 'C', fechaCreacion: 200, estado: 'raro' } },
      ],
    });
    const cb = jest.fn();
    crearPlanes(p).escucharEquipo('o1', 'e1', cb, jest.fn());
    const acciones = cb.mock.calls[0][0];
    expect(acciones.map((a: { id: string }) => a.id)).toEqual(['b', 'c', 'a']);
    expect(acciones[0].updatedByTeam).toBe(true);
    expect(acciones[1].estado).toBe('pendiente');
  });

  it('traduce los errores de escritura', async () => {
    const p = dobleDatos();
    p.actualizar = async () => {
      throw Object.assign(new Error('x'), { code: 'unavailable' });
    };
    await expect(crearPlanes(p).cambiarEstado('a1', 'completado')).rejects.toMatchObject({ codigo: 'sin-red' });
  });
});
