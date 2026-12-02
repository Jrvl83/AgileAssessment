import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../functions/lib/publicacion.js');
const { DIMS } = require('../assessment-config.js');

const resp = (extra) => ({ scoreTotalPct: 60, scoreEventos: 6, ...extra });

describe('orderCycles', () => {
  it('sin creadoEn primero por nombre, luego por creadoEn', () => {
    const out = P.orderCycles([
      { id: 'b', nombre: 'Q2' },
      { id: 'n', nombre: 'Q9', creadoEn: 200 },
      { id: 'a', nombre: 'Q1' },
      { id: 'm', nombre: 'Q3', creadoEn: 100 },
    ]);
    expect(out.map((c) => c.id)).toEqual(['a', 'b', 'm', 'n']);
  });
});

describe('responsesForCycle', () => {
  const cycle = { id: 'c1', nombre: 'Q1' };
  it('entra por cicloId aunque el nombre difiera', () => {
    expect(P.responsesForCycle([{ cicloId: 'c1', ciclo: 'otro' }], cycle)).toHaveLength(1);
  });
  it('sin cicloId entra por nombre', () => {
    expect(P.responsesForCycle([{ ciclo: 'Q1' }], cycle)).toHaveLength(1);
  });
  it('ciclo vacío nunca entra', () => {
    expect(P.responsesForCycle([{ ciclo: '' }, {}], { id: 'c1', nombre: '' })).toHaveLength(0);
  });
});

describe('aggregateResponses', () => {
  it('promedia como getTeamFilteredStats', () => {
    const a = P.aggregateResponses(
      [resp({ scoreTotalPct: 60, scoreEventos: 6 }), resp({ scoreTotalPct: 81, scoreEventos: 9 })],
      DIMS
    );
    expect(a.avgTotal).toBe(71);
    expect(a.avgDims.eventos).toEqual({ score: 7.5, pct: 63 });
    expect(a.participantes).toBe(2);
    expect(a.level).toBe('Maduro');
    expect(a.radarValues).toHaveLength(DIMS.length);
  });
  it('vacío devuelve null', () => {
    expect(P.aggregateResponses([], DIMS)).toBeNull();
  });
});

describe('buildPublication', () => {
  const cycles = [
    { id: 'c1', nombre: 'Q1', activo: false },
    { id: 'c2', nombre: 'Q2', activo: true },
  ];
  const responses = [resp({ cicloId: 'c1' }), resp({ cicloId: 'c2' })];
  it('solo incluye ciclos publicados', () => {
    const out = P.buildPublication({
      cycles,
      responses,
      publicaciones: { c1: { publicadoAt: 5, publicadoPor: 'u' } },
      dims: DIMS,
    });
    expect(out.publicado.cicloId).toBe('c1');
    expect(out.publicado.publicadoAt).toBe(5);
    expect(out.evolucion.map((e) => e.cicloId)).toEqual(['c1']);
  });
  it('sin publicaciones', () => {
    expect(P.buildPublication({ cycles, responses, publicaciones: {}, dims: DIMS })).toEqual({
      publicado: null,
      evolucion: [],
    });
  });
});

describe('selectPortalPlans', () => {
  it('excluye planes de ciclos no publicados', () => {
    const out = P.selectPortalPlans(
      [
        { id: '1', iniciativa: 'a', ciclo: 'Q1' },
        { id: '2', iniciativa: 'b', ciclo: 'Q2' },
        { id: '3', iniciativa: 'c', ciclo: '' },
      ],
      ['Q1']
    );
    expect(out.map((p) => p.id)).toEqual(['1', '3']);
    expect(out[0].estado).toBe('pendiente');
  });
});

describe('buildEncuesta', () => {
  it('defaults', () => {
    expect(P.buildEncuesta({ cycles: [{ id: 'c', nombre: 'Q', activo: false }], workspace: {}, teamActive: true })).toEqual({
      cicloAbierto: null,
      anonymityMode: 'nominal',
      equipoActivo: true,
    });
  });
  it('ciclo abierto', () => {
    expect(
      P.buildEncuesta({ cycles: [{ id: 'c', nombre: 'Q', activo: true }], workspace: { anonymityMode: 'anonimo' }, teamActive: false })
    ).toEqual({ cicloAbierto: { id: 'c', nombre: 'Q' }, anonymityMode: 'anonimo', equipoActivo: false });
  });
});

describe('migrationPublicaciones', () => {
  const cycles = [
    { id: 'c1', nombre: 'Q1', activo: false },
    { id: 'c2', nombre: 'Q2', activo: true },
    { id: 'c3', nombre: 'Q3', activo: false },
  ];
  const out = P.migrationPublicaciones(cycles, [
    resp({ cicloId: 'c1' }),
    resp({ cicloId: 'c2' }),
    resp({ cicloId: 'borrado' }),
  ]);
  it('publica inactivo con respuestas', () => expect(out.c1).toEqual({ publicadoPor: 'migracion' }));
  it('no publica activo', () => expect(out.c2).toBeUndefined());
  it('no publica inactivo sin respuestas', () => expect(out.c3).toBeUndefined());
  it('ignora ciclo borrado', () => expect(Object.keys(out)).toEqual(['c1']));
});
