import { dobleDatos } from './dobles-datos';
import { crearRespuestas } from '../../src/data/respuestas';

describe('respuestas', () => {
  it('escucharOrg filtra por orgId y entrega id + datos', () => {
    const p = dobleDatos();
    const escuchar = jest.spyOn(p, 'escuchar');
    const cb = jest.fn();
    const baja = crearRespuestas(p).escucharOrg('o1', cb, jest.fn());
    expect(escuchar).toHaveBeenCalledWith('respuestas', [['orgId', '==', 'o1']], expect.any(Function), expect.any(Function));
    p.emitir('respuestas', [{ id: 'r1', datos: { equipoId: 'e1', cicloId: 'c1', scoreTotalPct: 60, orgId: 'o1' } }]);
    expect(cb).toHaveBeenCalledWith([{ id: 'r1', equipoId: 'e1', cicloId: 'c1', scoreTotalPct: 60, orgId: 'o1' }]);
    baja();
    expect(p.activas()).toBe(0);
  });

  it('escucharEquipo filtra por orgId y equipoId', () => {
    const p = dobleDatos();
    const escuchar = jest.spyOn(p, 'escuchar');
    const cb = jest.fn();
    const baja = crearRespuestas(p).escucharEquipo('o1', 'e1', cb, jest.fn());
    expect(escuchar).toHaveBeenCalledWith(
      'respuestas',
      [['orgId', '==', 'o1'], ['equipoId', '==', 'e1']],
      expect.any(Function),
      expect.any(Function),
    );
    p.emitir('respuestas', [{ id: 'r1', datos: { equipoId: 'e1', orgId: 'o1' } }]);
    expect(cb).toHaveBeenCalledWith([{ equipoId: 'e1', orgId: 'o1', id: 'r1' }]);
    baja();
    expect(p.activas()).toBe(0);
  });
});
