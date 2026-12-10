import { describe, it, expect } from 'vitest';
import {
  perteneceAlCiclo,
  respuestasDelCiclo,
  ordenarCiclos,
  cicloObjetivo,
  claveAnalisisIA,
  respuestasNuevasDesde,
  msDe,
} from '../src/ciclos';

describe('msDe', () => {
  it('convierte distintas marcas', () => {
    expect(msDe(5)).toBe(5);
    expect(msDe({ toMillis: () => 7 })).toBe(7);
    expect(msDe(new Date(9))).toBe(9);
    expect(msDe('1970-01-01T00:00:00.007Z')).toBe(7);
    expect(msDe(null)).toBeNull();
    expect(msDe(undefined)).toBeNull();
    expect(msDe('no es fecha')).toBeNull();
  });
});

describe('perteneceAlCiclo', () => {
  const c = { id: 'c1', nombre: 'Q1' };
  it('prioriza cicloId', () => {
    expect(perteneceAlCiclo({ cicloId: 'c1', ciclo: 'otro' }, c)).toBe(true);
    expect(perteneceAlCiclo({ cicloId: 'c2', ciclo: 'Q1' }, c)).toBe(false);
  });
  it('sin cicloId compara por nombre', () => {
    expect(perteneceAlCiclo({ ciclo: 'Q1' }, c)).toBe(true);
    expect(perteneceAlCiclo({}, c)).toBe(false);
  });
  it('respuestasDelCiclo filtra', () => {
    const rs = [{ ciclo: 'Q1' }, { cicloId: 'c2' }, { cicloId: 'c1' }];
    expect(respuestasDelCiclo(rs, c)).toHaveLength(2);
  });
});

describe('ordenarCiclos', () => {
  it('sin fecha primero por nombre, luego por fecha', () => {
    const r = ordenarCiclos([
      { nombre: 'B' },
      { nombre: 'A' },
      { nombre: 'Z', creadoEn: 2 },
      { nombre: 'Y', creadoEn: 1 },
    ]);
    expect(r.map((x) => x.nombre)).toEqual(['A', 'B', 'Y', 'Z']);
  });
  it('acepta toMillis', () => {
    const r = ordenarCiclos([
      { nombre: 'Z', creadoEn: { toMillis: () => 5 } },
      { nombre: 'Y', creadoEn: 1 },
    ]);
    expect(r.map((x) => x.nombre)).toEqual(['Y', 'Z']);
  });
});

describe('ordenarCiclos sin nombre', () => {
  it('no lanza con un ciclo sin nombre', () => {
    const cs = [{ nombre: 'B' }, {}, { nombre: 'A' }] as { nombre: string }[];
    expect(() => ordenarCiclos(cs)).not.toThrow();
  });
});

describe('cicloObjetivo', () => {
  it('devuelve el abierto', () => {
    const cs = [
      { id: 'a', nombre: 'A', activo: false, creadoEn: 1 },
      { id: 'b', nombre: 'B', activo: true, creadoEn: 0 },
    ];
    expect(cicloObjetivo(cs)?.id).toBe('b');
  });
  it('con varios abiertos devuelve el primero en el orden recibido', () => {
    const cs = [
      { id: 'a', nombre: 'A', activo: true, creadoEn: 5 },
      { id: 'b', nombre: 'B', activo: true, creadoEn: 9 },
    ];
    expect(cicloObjetivo(cs)?.id).toBe('a');
  });
  it('sin abiertos devuelve el último ordenado', () => {
    const cs = [
      { id: 'b', nombre: 'B', activo: false, creadoEn: 2 },
      { id: 'a', nombre: 'A', activo: false, creadoEn: 1 },
    ];
    expect(cicloObjetivo(cs)?.id).toBe('b');
  });
  it('vacío es null', () => {
    expect(cicloObjetivo([])).toBeNull();
  });
});

describe('claveAnalisisIA', () => {
  it('normaliza el ciclo', () => {
    expect(claveAnalisisIA('t1', 'Q1 2026')).toBe('t1_Q1_2026');
    expect(claveAnalisisIA('t1', null)).toBe('t1_Todos');
    expect(claveAnalisisIA('t1', 'Sprint ñ-2')).toBe('t1_Sprint__-2');
  });
});

describe('respuestasNuevasDesde', () => {
  const rs = [{ fecha: { toMillis: () => 10 } }, { fecha: 5 }, {}];
  it('cuenta posteriores a generadoEn', () => {
    expect(respuestasNuevasDesde(rs, 7)).toBe(1);
    expect(respuestasNuevasDesde(rs, '1970-01-01T00:00:00.007Z')).toBe(1);
  });
  it('generadoEn nulo da 0', () => {
    expect(respuestasNuevasDesde(rs, null)).toBe(0);
  });
});
