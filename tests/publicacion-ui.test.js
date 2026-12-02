import { describe, it, expect, vi } from 'vitest';
import { orderCycles, cyclesForTeam, targetCycle, publicationLabel, needsFewConfirm } from '../src/lib/publicacion-ui.js';

describe('orderCycles (espejo del servidor)', () => {
  it('sin creadoEn primero por nombre, luego por creadoEn', () => {
    const out = orderCycles([
      { id: 'b', nombre: 'Q2' },
      { id: 'n', nombre: 'Q9', creadoEn: 200 },
      { id: 'a', nombre: 'Q1' },
      { id: 'm', nombre: 'Q3', creadoEn: 100 },
    ]);
    expect(out.map((c) => c.id)).toEqual(['a', 'b', 'm', 'n']);
  });
  it('ordena nombres con reglas del español (Ñ después de N)', () => {
    const out = orderCycles([
      { id: 'enie', name: 'Ña' },
      { id: 'ene', name: 'Nz' },
    ]);
    expect(out.map((c) => c.id)).toEqual(['ene', 'enie']);
  });
  it('compara con locale es (no depende del locale del servidor)', () => {
    const spy = vi.spyOn(String.prototype, 'localeCompare');
    orderCycles([{ id: 'a', name: 'B' }, { id: 'b', name: 'A' }]);
    expect(spy.mock.calls.some((c) => c[1] === 'es')).toBe(true);
    spy.mockRestore();
  });
});

describe('targetCycle', () => {
  it('devuelve el abierto', () => {
    const cycles = [
      { id: 'a', nombre: 'Q1', creadoEn: 1 },
      { id: 'b', nombre: 'Q2', creadoEn: 2, active: true },
      { id: 'c', nombre: 'Q3', creadoEn: 3 },
    ];
    expect(targetCycle(cycles).id).toBe('b');
  });
  it('sin abierto devuelve el último cerrado en orden', () => {
    const cycles = [
      { id: 'n', nombre: 'Q9', creadoEn: 200 },
      { id: 'a', nombre: 'Q1' },
      { id: 'm', nombre: 'Q3', creadoEn: 100 },
    ];
    expect(targetCycle(cycles).id).toBe('n');
  });
  it('sin ciclos devuelve null', () => {
    expect(targetCycle([])).toBeNull();
  });
});

describe('publicationLabel', () => {
  it('sin publicar con plural', () => {
    expect(publicationLabel(undefined, 7)).toBe('Sin publicar · 7 respuestas');
  });
  it('sin publicar singular', () => {
    expect(publicationLabel(undefined, 1)).toBe('Sin publicar · 1 respuesta');
  });
  it('publicado muestra fecha', () => {
    const d = new Date(2026, 11, 3);
    const expected = 'Publicado ' + d.toLocaleDateString('es', { day: 'numeric', month: 'short' });
    expect(publicationLabel({ publicadoAt: { toDate: () => d } }, 7)).toBe(expected);
  });
});

describe('needsFewConfirm', () => {
  it('menos de 3 pide confirmación', () => {
    expect(needsFewConfirm(2)).toBe(true);
    expect(needsFewConfirm(3)).toBe(false);
  });
});

describe('cyclesForTeam', () => {
  const cycles = [
    { id: 'a', name: 'Q1', ownerId: 'u1', active: true },
    { id: 'b', name: 'Q2', ownerId: 'u2', active: true },
  ];
  it('solo los ciclos del dueño del equipo', () => {
    expect(cyclesForTeam(cycles, { id: 't', ownerId: 'u2' }).map((c) => c.id)).toEqual(['b']);
    expect(targetCycle(cyclesForTeam(cycles, { id: 't', ownerId: 'u2' })).id).toBe('b');
  });
  it('equipo sin ownerId conserva todos', () => {
    expect(cyclesForTeam(cycles, { id: 't' })).toHaveLength(2);
  });
});
