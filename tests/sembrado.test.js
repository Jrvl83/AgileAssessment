import { describe, it, expect } from 'vitest';
import { crearRng, generarRespuesta, ROLES } from '../scripts/lib/sembrado.mjs';

const equipo = { id: 'e1', nombre: 'Alfa', orgId: 'o1', ownerId: 'u1' };
const ciclo = { id: 'c1', nombre: 'Q1' };

describe('generarRespuesta', () => {
  it('es determinista con la misma semilla', () => {
    const a = generarRespuesta(crearRng(42), { equipo, ciclo, i: 0 });
    const b = generarRespuesta(crearRng(42), { equipo, ciclo, i: 0 });
    expect(a).toEqual(b);
  });
  it('incluye los campos de pertenencia', () => {
    const d = generarRespuesta(crearRng(1), { equipo, ciclo, i: 0 });
    expect(d).toMatchObject({ orgId: 'o1', equipoId: 'e1', ciclo: 'Q1', cicloId: 'c1', ownerId: 'u1' });
  });
  it('puntaje en 0..100 y rol permitido', () => {
    const rng = crearRng(7);
    for (let i = 0; i < 20; i++) {
      const d = generarRespuesta(rng, { equipo, ciclo, i });
      expect(d.scoreTotalPct).toBeGreaterThanOrEqual(0);
      expect(d.scoreTotalPct).toBeLessThanOrEqual(100);
      expect(ROLES).toContain(d.rol);
    }
  });
});
