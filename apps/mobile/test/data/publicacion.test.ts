import { crearPublicacion } from '../../src/data/publicacion';
import { ErrorApp } from '../../src/data/errores';
import { dobleDatos } from './dobles-datos';

describe('publicacion', () => {
  it('publicar, despublicar y regenerar llaman a los callables con sus argumentos', async () => {
    const p = dobleDatos();
    const pub = crearPublicacion(p);
    await pub.publicar('t1', 'c1');
    await pub.despublicar('t1', 'c1');
    await pub.regenerarEnlace('t1');
    expect(p.escrituras).toEqual([
      { op: 'llamar', col: 'publicarEquipo', datos: { teamId: 't1', cicloId: 'c1' } },
      { op: 'llamar', col: 'despublicarEquipo', datos: { teamId: 't1', cicloId: 'c1' } },
      { op: 'llamar', col: 'regenerarEnlaceEquipo', datos: { teamId: 't1' } },
    ]);
  });

  it('sin respuestas se traduce a ErrorApp sin-respuestas', async () => {
    const p = dobleDatos();
    p.llamar = async () => {
      throw { code: 'functions/failed-precondition', message: 'Este equipo no tiene respuestas en ese ciclo' };
    };
    const e = await crearPublicacion(p).publicar('t1', 'c1').catch((x) => x);
    expect(e).toBeInstanceOf(ErrorApp);
    expect(e.codigo).toBe('sin-respuestas');
    expect(e.mensaje).toBe('Este ciclo aún no tiene respuestas para publicar.');
  });

  it('otros errores usan la traducción de cuenta', async () => {
    const p = dobleDatos();
    p.llamar = async () => {
      throw { code: 'functions/unavailable', message: 'x' };
    };
    const e = await crearPublicacion(p).regenerarEnlace('t1').catch((x) => x);
    expect(e.codigo).toBe('sin-red');
  });

  it('escucharPortal entrega token y publicaciones, o null', () => {
    const p = dobleDatos({
      portales: [{ id: 'tok', datos: { teamId: 't1', orgId: 'o1', publicaciones: { c1: { publicadoAt: 1 } } } }],
    });
    const cb = jest.fn();
    crearPublicacion(p).escucharPortal('o1', 't1', cb, jest.fn());
    expect(cb).toHaveBeenCalledWith({ token: 'tok', publicaciones: { c1: { publicadoAt: 1 } } });
    const p2 = dobleDatos({});
    const cb2 = jest.fn();
    crearPublicacion(p2).escucharPortal('o1', 't1', cb2, jest.fn());
    expect(cb2).toHaveBeenCalledWith(null);
  });
});
