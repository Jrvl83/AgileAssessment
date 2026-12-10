import { describe, it, expect } from 'vitest';
import golden from './fixtures/resultados-golden.json';
import {
  SECTIONS,
  agregarParaPublicar,
  brechasEntreRoles,
  calcDispersion,
  comentariosPorSeccion,
  estaPolarizada,
  estadisticasEquipo,
  preguntasPolarizadas,
  rolMayoritario,
  type RespuestaEquipo,
} from '../src/index';

type Disp = { sd: number; min: number; max: number; alineacion: string } | null;
interface Caso {
  nombre: string;
  respuestas: RespuestaEquipo[];
  estadisticas: {
    count: number;
    avgTotal: number;
    avgDims: unknown;
    nivel: string;
    dispersion: Record<string, Disp>;
  } | null;
  brechas: unknown[];
  comentarios: unknown[];
  rolMayoritario: string | null;
  agregado: unknown;
}
const G = golden as unknown as { casos: Caso[]; conteos: { counts: [number, number, number, number]; out: boolean }[] };

describe('golden del cálculo anterior', () => {
  it('tiene casos suficientes', () => {
    expect(G.casos.length).toBeGreaterThanOrEqual(40);
  });
  describe.each(G.casos.map((c) => [c.nombre, c] as const))('%s', (_n, c) => {
    it('estadisticasEquipo', () => {
      const e = estadisticasEquipo(c.respuestas);
      if (!c.estadisticas) return expect(e).toBeNull();
      expect(e).not.toBeNull();
      expect(e!.count).toBe(c.estadisticas.count);
      expect(e!.avgTotal).toBe(c.estadisticas.avgTotal);
      expect(e!.avgDims).toEqual(c.estadisticas.avgDims);
      expect(e!.level.label).toBe(c.estadisticas.nivel);
      expect(e!.dispersion).toEqual(c.estadisticas.dispersion);
    });
    it('brechasEntreRoles', () => {
      expect(brechasEntreRoles(c.respuestas)).toEqual(c.brechas);
    });
    it('comentariosPorSeccion', () => {
      expect(comentariosPorSeccion(c.respuestas)).toEqual(c.comentarios);
    });
    it('rolMayoritario', () => {
      expect(rolMayoritario(c.respuestas)).toEqual(c.rolMayoritario);
    });
    it('agregarParaPublicar', () => {
      expect(agregarParaPublicar(c.respuestas)).toEqual(c.agregado);
    });
  });
  it.each(G.conteos.map((x) => [x.counts.join(','), x] as const))('estaPolarizada [%s]', (_n, x) => {
    expect(estaPolarizada(x.counts)).toBe(x.out);
  });
});

describe('unitarias', () => {
  it('estaPolarizada', () => {
    expect(estaPolarizada([2, 0, 0, 2])).toBe(true);
    expect(estaPolarizada([1, 0, 0, 0])).toBe(false);
    expect(estaPolarizada([1, 3, 3, 1])).toBe(false);
  });
  it('calcDispersion', () => {
    expect(calcDispersion([50])).toBeNull();
    expect(calcDispersion([50, 51, 49, 50])?.alineacion).toBe('Alta');
    expect(calcDispersion([20, 40, 60, 80])?.alineacion).toBe('Media');
    expect(calcDispersion([0, 50, 100])?.alineacion).toBe('Baja');
  });
  it('preguntasPolarizadas', () => {
    const rs = [0, 0, 3, 3].map((v) => ({ answers: { eventos_0: v } }));
    expect(preguntasPolarizadas(rs)).toEqual([
      { clave: 'eventos_0', secId: 'eventos', indice: 0, texto: SECTIONS[0]!.questions[0]!.text },
    ]);
    expect(preguntasPolarizadas([])).toEqual([]);
  });
  it('porRol cuenta por rol y rolMayoritario sale en las estadísticas', () => {
    const rs: RespuestaEquipo[] = [
      { rol: 'Developer', scoreTotalPct: 50 },
      { rol: 'Developer', scoreTotalPct: 60 },
      { rol: 'Otro', scoreTotalPct: 70 },
    ];
    const e = estadisticasEquipo(rs)!;
    expect(e.porRol).toEqual({ Developer: 2, Otro: 1 });
    expect(e.rolMayoritario).toBe('Developer');
    expect(e.dispersion.overall).not.toBeNull();
  });
});
