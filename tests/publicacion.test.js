import { describe, it, expect, vi } from 'vitest';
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
  it('ordena nombres con reglas del español (Ñ después de N)', () => {
    const out = P.orderCycles([
      { id: 'enie', nombre: 'Ña' },
      { id: 'ene', nombre: 'Nz' },
    ]);
    expect(out.map((c) => c.id)).toEqual(['ene', 'enie']);
  });
  it('compara con locale es (no depende del locale del servidor)', () => {
    const spy = vi.spyOn(String.prototype, 'localeCompare');
    P.orderCycles([{ id: 'a', nombre: 'B' }, { id: 'b', nombre: 'A' }]);
    expect(spy.mock.calls.some((c) => c[1] === 'es')).toBe(true);
    spy.mockRestore();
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
  it('usa el snapshot congelado aunque lleguen respuestas nuevas', () => {
    const snapshot = P.aggregateResponses([resp({ cicloId: 'c1', scoreTotalPct: 40 })], DIMS);
    const out = P.buildPublication({
      cycles,
      responses: [resp({ cicloId: 'c1', scoreTotalPct: 40 }), resp({ cicloId: 'c1', scoreTotalPct: 90 })],
      publicaciones: { c1: { publicadoAt: 5, snapshot } },
      dims: DIMS,
    });
    expect(out.publicado.participantes).toBe(1);
    expect(out.publicado.avgTotal).toBe(40);
    expect(out.evolucion).toEqual([{ cicloId: 'c1', cicloNombre: 'Q1', avgTotal: 40, count: 1 }]);
  });
  it('el snapshot se usa aunque ya no haya respuestas', () => {
    const snapshot = P.aggregateResponses([resp({ cicloId: 'c1' })], DIMS);
    const out = P.buildPublication({ cycles, responses: [], publicaciones: { c1: { snapshot } }, dims: DIMS });
    expect(out.publicado.cicloId).toBe('c1');
    expect(out.evolucion).toHaveLength(1);
  });
  it('sin snapshot calcula con las respuestas actuales', () => {
    const out = P.buildPublication({ cycles, responses, publicaciones: { c2: { publicadoAt: 1 } }, dims: DIMS });
    expect(out.publicado.participantes).toBe(1);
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
  const NOW = 1_700_000_000_000;
  const org = (estado, venceEn = null) => ({ suscripcion: { estado, venceEn } });
  const activa = org('activa');
  const open = { id: 'c', nombre: 'Q', activo: true };
  const closed = { id: 'c', nombre: 'Q', activo: false };

  it('defaults', () => {
    expect(P.buildEncuesta({ cycles: [closed], workspace: {}, config: {}, teamActive: true, org: activa, nowMs: NOW })).toEqual({
      cicloAbierto: null,
      anonymityMode: 'nominal',
      equipoActivo: true,
      briefingTexto: null,
      aiEnabled: false,
      teamHealthEnabled: false,
      guidanceText: null,
      questionOverrides: {},
      customQuestions: {},
      disponible: false,
      motivo: 'sin-ciclo',
      venceEn: null,
    });
  });
  it('ciclo abierto y disponible', () => {
    const e = P.buildEncuesta({ cycles: [open], workspace: { anonymityMode: 'anonimo' }, teamActive: true, org: activa, nowMs: NOW });
    expect(e).toMatchObject({ cicloAbierto: { id: 'c', nombre: 'Q' }, anonymityMode: 'anonimo', disponible: true, motivo: null });
  });
  it('org vencida → no disponible con motivo org-no-activa', () => {
    const e = P.buildEncuesta({ cycles: [open], workspace: {}, config: {}, teamActive: true, org: org('prueba', NOW - 1), nowMs: NOW });
    expect(e).toMatchObject({ disponible: false, motivo: 'org-no-activa' });
  });
  it('sin org → org-no-activa', () => {
    const e = P.buildEncuesta({ cycles: [open], workspace: {}, teamActive: true, nowMs: NOW });
    expect(e).toMatchObject({ disponible: false, motivo: 'org-no-activa' });
  });
  it('equipo inactivo gana a sin-ciclo; org-no-activa gana a equipo-inactivo', () => {
    expect(P.buildEncuesta({ cycles: [closed], workspace: {}, teamActive: false, org: activa, nowMs: NOW }).motivo).toBe('equipo-inactivo');
    expect(P.buildEncuesta({ cycles: [closed], workspace: {}, teamActive: false, org: org('suspendida'), nowMs: NOW }).motivo).toBe('org-no-activa');
  });
  it('copia briefing y preguntas, nunca webhookUrl', () => {
    const e = P.buildEncuesta({
      cycles: [open],
      workspace: { briefingTexto: 'b', guidanceText: 'g', aiEnabled: true, teamHealthEnabled: true, webhookUrl: 'https://x', email: 'a@b.c' },
      config: { customQuestions: { c1: {} }, questionOverrides: { q1: { disabled: true } } },
      teamActive: true,
      org: activa,
      nowMs: NOW,
    });
    expect(e).toMatchObject({ briefingTexto: 'b', guidanceText: 'g', aiEnabled: true, teamHealthEnabled: true });
    expect(e.customQuestions).toEqual({ c1: {} });
    expect(e.questionOverrides).toEqual({ q1: { disabled: true } });
    expect(JSON.stringify(e)).not.toContain('webhook');
    expect(JSON.stringify(e)).not.toContain('a@b.c');
  });
  it('venceEn se expone en ms', () => {
    const e = P.buildEncuesta({ cycles: [open], workspace: {}, teamActive: true, org: org('prueba', NOW + 5000), nowMs: NOW });
    expect(e.venceEn).toBe(NOW + 5000);
    expect(e.disponible).toBe(true);
    const t = P.buildEncuesta({ cycles: [open], workspace: {}, teamActive: true, org: org('prueba', { toMillis: () => NOW + 7 }), nowMs: NOW });
    expect(t.venceEn).toBe(NOW + 7);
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
  it('publica inactivo con respuestas y congela su snapshot', () => {
    expect(out.c1.publicadoPor).toBe('migracion');
    expect(out.c1.snapshot).toEqual(P.aggregateResponses([resp({ cicloId: 'c1' })], DIMS));
  });
  it('exclude deja fuera el ciclo recién cerrado', () => {
    const r = P.migrationPublicaciones(cycles, [resp({ cicloId: 'c1' })], { exclude: ['c1'] });
    expect(r).toEqual({});
  });
  it('no publica activo', () => expect(out.c2).toBeUndefined());
  it('no publica inactivo sin respuestas', () => expect(out.c3).toBeUndefined());
  it('ignora ciclo borrado', () => expect(Object.keys(out)).toEqual(['c1']));
});

describe('withSnapshots', () => {
  const cycles = [{ id: 'c1', nombre: 'Q1', activo: false }];
  it('congela entradas sin snapshot y respeta las que ya lo tienen', () => {
    const frozen = { participantes: 9, avgTotal: 11 };
    const out = P.withSnapshots(
      { c1: { publicadoAt: 1 }, cX: { publicadoAt: 2, snapshot: frozen } },
      cycles,
      [resp({ cicloId: 'c1' })],
      DIMS
    );
    expect(out.c1.snapshot.participantes).toBe(1);
    expect(out.c1.publicadoAt).toBe(1);
    expect(out.cX.snapshot).toBe(frozen);
  });
});

describe('closedCycleExclusions', () => {
  it('activo true → false excluye el ciclo', () => {
    expect(P.closedCycleExclusions('c1', { activo: true }, { activo: false })).toEqual(['c1']);
  });
  it('otros cambios no excluyen nada', () => {
    expect(P.closedCycleExclusions('c1', null, { activo: false })).toEqual([]);
    expect(P.closedCycleExclusions('c1', { activo: false }, { activo: false })).toEqual([]);
    expect(P.closedCycleExclusions('c1', { activo: false }, { activo: true })).toEqual([]);
    expect(P.closedCycleExclusions('c1', { activo: true }, null)).toEqual([]);
  });
});

describe('planChangeAffectsFicha', () => {
  const ts = (ms) => ({ ms, isEqual: (o) => !!o && o.ms === ms });
  const base = { equipoId: 't', estado: 'pendiente', updatedAt: ts(1), meta: { a: 1 } };
  it('solo portalToken/updatedAt → no reconstruye', () => {
    expect(P.planChangeAffectsFicha(base, { ...base, portalToken: 'tok', updatedAt: ts(2) })).toBe(false);
  });
  it('Timestamps iguales por valor (otra instancia) no cuentan como cambio', () => {
    expect(P.planChangeAffectsFicha(base, { ...base, updatedAt: ts(1), meta: { a: 1 } })).toBe(false);
    expect(P.changedKeys(base, { ...base, updatedAt: ts(1) })).toEqual([]);
  });
  it('cambio de estado → reconstruye', () => {
    expect(P.planChangeAffectsFicha(base, { ...base, estado: 'completado', portalToken: 'tok' })).toBe(true);
  });
  it('creación y borrado → reconstruye', () => {
    expect(P.planChangeAffectsFicha(null, base)).toBe(true);
    expect(P.planChangeAffectsFicha(base, null)).toBe(true);
  });
});
