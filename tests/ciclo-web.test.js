import { describe, it, expect } from 'vitest';
import { enCicloPorNombre, respuestaEnCiclo } from '../src/lib/ciclo-web.js';

const ciclos = [
  { id: 'c1', name: 'Q1' },
  { id: 'c2', name: 'Q1' }, // otra org, mismo nombre
  { id: 'c3', name: 'Q2' },
];

describe('enCicloPorNombre', () => {
  it('super_admin: dos orgs con el mismo nombre conservan sus respuestas', () => {
    expect(enCicloPorNombre({ ciclo: 'Q1', cicloId: 'c1' }, 'Q1', ciclos)).toBe(true);
    expect(enCicloPorNombre({ ciclo: 'Q1', cicloId: 'c2' }, 'Q1', ciclos)).toBe(true);
  });
  it('cicloId desconocido (ciclo borrado) cae al nombre', () => {
    expect(enCicloPorNombre({ ciclo: 'Q9', cicloId: 'zz' }, 'Q9', ciclos)).toBe(true);
    expect(enCicloPorNombre({ ciclo: 'Q9', cicloId: 'zz' }, 'Q1', ciclos)).toBe(false);
  });
  it('sin cicloId usa el nombre; nombre vacío nunca coincide', () => {
    expect(enCicloPorNombre({ ciclo: 'Q1' }, 'Q1', ciclos)).toBe(true);
    expect(enCicloPorNombre({ ciclo: '' }, 'Q1', ciclos)).toBe(false);
  });
  it('cicloId de un ciclo conocido con otro nombre se excluye', () => {
    expect(enCicloPorNombre({ ciclo: 'Q1', cicloId: 'c3' }, 'Q1', ciclos)).toBe(false);
  });
  it('Todos y lista vacía', () => {
    expect(enCicloPorNombre({ ciclo: 'x', cicloId: 'c3' }, 'Todos', ciclos)).toBe(true);
    expect(enCicloPorNombre({ ciclo: 'Q1', cicloId: 'c1' }, 'Q1', [])).toBe(true);
  });
  it('forma heredada', () => {
    expect(respuestaEnCiclo({ fields: { Ciclo: 'Q1', CicloId: 'c2' } }, 'Q1', ciclos)).toBe(true);
  });
});
