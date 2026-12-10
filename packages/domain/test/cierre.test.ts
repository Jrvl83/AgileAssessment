import { describe, it, expect } from 'vitest';
import { resumenCierre } from '../src/cierre';

const equipos = [
  { id: 'a', nombre: 'Alfa', activo: true },
  { id: 'b', nombre: 'Beta', activo: true },
  { id: 'd', nombre: 'Delta', activo: true },
  { id: 'x', nombre: 'Archivado', activo: false },
];
const ciclo = { id: 'c1', nombre: 'Q1' };

describe('resumenCierre', () => {
  it('cuenta respuestas, equipos con respuestas y activos sin respuestas', () => {
    const rs = [
      { equipoId: 'a', cicloId: 'c1' },
      { equipoId: 'a', cicloId: 'c1' },
      { equipoId: 'a', cicloId: 'c1' },
      { equipoId: 'b', ciclo: 'Q1' },
      { equipoId: 'b', cicloId: 'c1' },
      { equipoId: 'd', cicloId: 'otro' },
    ];
    expect(resumenCierre(equipos, rs, ciclo)).toEqual({
      respuestas: 5,
      equiposConRespuestas: 2,
      equiposSinRespuestas: ['Delta'],
    });
  });

  it('ordena los nombres con localeCompare es', () => {
    const eq = [
      { id: '1', nombre: 'Zeta', activo: true },
      { id: '2', nombre: 'Árbol', activo: true },
      { id: '3', nombre: 'Beta', activo: true },
    ];
    expect(resumenCierre(eq, [], ciclo).equiposSinRespuestas).toEqual(['Árbol', 'Beta', 'Zeta']);
  });
});
