import { describe, it, expect } from 'vitest';
import { SECTIONS, HEALTH_QUESTIONS } from '../assessment-config.js';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { validarYConstruir, RespuestaInvalida } = require('../functions/lib/respuesta.js');

const all = (v) => {
  const a = {};
  SECTIONS.forEach((s) => s.questions.forEach((_, qi) => (a[`${s.id}_${qi}`] = v)));
  return a;
};
const base = {
  participante: 'Ana',
  rol: 'Dev Team',
  teamAge: '',
  teamSize: '',
  dedicatedPO: '',
  workMode: '',
  teamTypeAnswer: 'Sí',
  answers: all(2),
  comments: {},
  customAnswers: {},
  completionSeconds: 400,
};
const ctx = {
  teamId: 't1',
  teamName: 'Fénix',
  orgId: 'org1',
  ownerId: 'u1',
  ciclo: { id: 'c1', nombre: 'Q1' },
  overrides: {},
  customQuestions: {},
  healthEnabled: false,
};
const cq = { tecnico: [{ id: 'cq_tecnico_1', texto: 'x', opts: ['a', 'b'] }] };

describe('validarYConstruir', () => {
  it('ignora puntaje enviado por el cliente y lo recalcula', () => {
    const { doc } = validarYConstruir({ ...base, answers: all(3), scoreTotalPct: 1, nivel: 'zzz' }, ctx);
    expect(doc.scoreTotalPct).toBe(100);
    expect(doc.nivel).toBe('Avanzado');
    expect(doc.orgId).toBe('org1');
    expect(doc.ownerId).toBe('u1');
    expect(doc.cicloId).toBe('c1');
    expect(doc).not.toHaveProperty('fecha');
  });
  it('rechaza valor fuera de 0–3', () => {
    expect(() => validarYConstruir({ ...base, answers: { eventos_0: 4 } }, ctx)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, answers: { eventos_0: 1.5 } }, ctx)).toThrow(RespuestaInvalida);
  });
  it('rechaza clave desconocida', () => {
    expect(() => validarYConstruir({ ...base, answers: { eventos_99: 1 } }, ctx)).toThrow(RespuestaInvalida);
  });
  it('rechaza rol inválido, string largo y comentario con sección desconocida', () => {
    expect(() => validarYConstruir({ ...base, rol: 'X' }, ctx)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, participante: 'a'.repeat(201) }, ctx)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, comments: { otra: 'x' } }, ctx)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, comments: { eventos: 'a'.repeat(2001) } }, ctx)).toThrow(RespuestaInvalida);
    expect(validarYConstruir({ ...base, comments: { eventos: 'ok' } }, ctx).doc.comments).toEqual({ eventos: 'ok' });
  });
  it('acepta custom de la org y rechaza custom ajena', () => {
    const c = { ...ctx, customQuestions: cq };
    expect(validarYConstruir({ ...base, customAnswers: { cq_tecnico_1: 1 } }, c).doc.customAnswers).toEqual({ cq_tecnico_1: 1 });
    expect(() => validarYConstruir({ ...base, customAnswers: { zz: 2 } }, c)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, customAnswers: { cq_tecnico_1: 9 } }, c)).toThrow(RespuestaInvalida);
  });
  it('pregunta deshabilitada por override no suma', () => {
    const o = { eventos_0: { disabled: true } };
    const a = validarYConstruir({ ...base, answers: { ...all(3), eventos_0: 0 } }, { ...ctx, overrides: o }).doc;
    expect(a.scoreEventos).toBe(12);
  });
  it('health ignorado si el workspace no lo activa', () => {
    const h = { [HEALTH_QUESTIONS[0].id]: 3 };
    expect(validarYConstruir({ ...base, healthAnswers: h }, ctx).doc.teamHealthScore).toBeUndefined();
  });
  it('health activo se valida y puntúa', () => {
    const c = { ...ctx, healthEnabled: true };
    const h = {};
    HEALTH_QUESTIONS.forEach((q) => (h[q.id] = 3));
    expect(validarYConstruir({ ...base, healthAnswers: h }, c).doc.teamHealthScore).toBe(100);
    expect(() => validarYConstruir({ ...base, healthAnswers: { h_0: 3 } }, c)).toThrow(RespuestaInvalida);
    expect(() => validarYConstruir({ ...base, healthAnswers: { [HEALTH_QUESTIONS[0].id]: 5 } }, c)).toThrow(RespuestaInvalida);
  });
  it('flaggedFast lo calcula el servidor', () => {
    expect(validarYConstruir({ ...base, completionSeconds: 30 }, ctx).doc.flaggedFast).toBe(true);
    expect(() => validarYConstruir({ ...base, completionSeconds: -1 }, ctx)).toThrow(RespuestaInvalida);
    expect(validarYConstruir({ ...base, completionSeconds: undefined }, ctx).doc).not.toHaveProperty('completionSeconds');
  });
  it('tecnico usa altQuestions si teamTypeAnswer es No', () => {
    const tec = SECTIONS.find((s) => s.id === 'tecnico');
    const n = tec.altQuestions.length;
    const input = { ...base, teamTypeAnswer: 'No', answers: { [`tecnico_${n - 1}`]: 1 } };
    expect(validarYConstruir(input, ctx).doc.teamType).toBe('knowledge');
    expect(() => validarYConstruir({ ...input, answers: { [`tecnico_${n}`]: 1 } }, ctx)).toThrow(RespuestaInvalida);
  });
});
