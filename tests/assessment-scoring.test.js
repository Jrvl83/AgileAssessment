import { describe, it, expect } from 'vitest';
import { SECTIONS, DIMS } from '../assessment-config.js';
import { calcResults, buildResponseDoc } from '../src/lib/assessment-scoring.js';

function allAnswers(value) {
  const a = {};
  SECTIONS.forEach((s) => s.questions.forEach((_, qi) => (a[`${s.id}_${qi}`] = value)));
  return a;
}

describe('calcResults', () => {
  it('con todo en 3, cada dimensión llega exactamente a su máximo de DIMS', () => {
    const { dims, pct, total, max } = calcResults(allAnswers(3));
    DIMS.forEach((d) => {
      expect(dims[d.key].score).toBe(d.max);
      expect(dims[d.key].max).toBe(d.max);
    });
    expect(max).toBe(DIMS.reduce((s, d) => s + d.max, 0));
    expect(total).toBe(max);
    expect(pct).toBe(100);
  });

  it('ningún puntaje de dimensión supera el máximo de DIMS con pesos 1.5', () => {
    const answers = allAnswers(0);
    SECTIONS.forEach((s) => s.questions.forEach((q, qi) => q.weight && (answers[`${s.id}_${qi}`] = 3)));
    const { dims } = calcResults(answers);
    DIMS.forEach((d) => expect(dims[d.key].score).toBeLessThanOrEqual(d.max));
  });

  it('respeta preguntas desactivadas por override', () => {
    const answers = allAnswers(3);
    answers.eventos_0 = 0;
    const { dims } = calcResults(answers, { overrides: { eventos_0: { disabled: true } } });
    expect(dims.eventos.score).toBe(12);
  });
});

describe('buildResponseDoc', () => {
  const results = calcResults(allAnswers(2));
  const base = {
    wsId: 'ws1',
    teamId: 't1',
    teamName: 'Fénix',
    participant: '',
    role: 'Dev Team',
    ciclo: 'Q1',
    teamAge: '',
    teamSize: '',
    dedicatedPO: '',
    workMode: '',
    teamTypeAnswer: 'Sí',
    answers: allAnswers(2),
    openTexts: {},
    customAnswers: {},
    healthAnswers: null,
    completionSeconds: 400,
    results,
    levelLabel: 'Maduro',
    fecha: 'TS',
  };

  it('incluye ownerId igual al workspace', () => {
    expect(buildResponseDoc(base).ownerId).toBe('ws1');
  });

  it('guarda los puntajes con las claves storeKey de DIMS y no con el id de sección', () => {
    const d = buildResponseDoc(base);
    DIMS.forEach((dim) => expect(d[dim.storeKey]).toBe(results.dims[dim.key].score));
    ['eventos', 'backlog', 'devteam', 'transparencia', 'tecnico', 'cliente'].forEach((k) =>
      expect(d).not.toHaveProperty(k),
    );
  });

  it('participante vacío se guarda como Anónimo y marca respuestas rápidas', () => {
    const d = buildResponseDoc({ ...base, completionSeconds: 100 });
    expect(d.participante).toBe('Anónimo');
    expect(d.flaggedFast).toBe(true);
  });

  it('teamType knowledge cuando responde No', () => {
    expect(buildResponseDoc({ ...base, teamTypeAnswer: 'No' }).teamType).toBe('knowledge');
  });

  it('incluye cicloId cuando se pasa', () => {
    expect(buildResponseDoc({ ...base, cicloId: 'c2' }).cicloId).toBe('c2');
  });
});
