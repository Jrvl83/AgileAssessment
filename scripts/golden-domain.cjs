'use strict';
// Genera packages/domain/test/fixtures/golden.json con el código ORIGINAL (assessment-config.js,
// assessment-scoring.cjs, legal-config.cjs). Es la prueba de equivalencia del port a TypeScript.
// Uso: node scripts/golden-domain.cjs
const fs = require('fs');
const path = require('path');
const cfg = require('../assessment-config');
const scoring = require('../assessment-scoring.cjs');
const legal = require('../legal-config.cjs');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261209);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const keysFor = (s, alt) => (alt && s.altQuestions ? s.altQuestions : s.questions).map((_, qi) => `${s.id}_${qi}`);
const allKeys = [];
cfg.SECTIONS.forEach((s) => {
  const set = new Set([...keysFor(s, false), ...keysFor(s, true)]);
  set.forEach((k) => allKeys.push([s.id, k]));
});

const roles = Object.keys(cfg.RECS_ROLE);
const calcCases = [];
const buildCases = [];
const patternCases = [];
for (let i = 0; i < 300; i++) {
  const answers = {};
  const missingRate = pick([0, 0, 0.2, 0.6]);
  for (const [, k] of allKeys) {
    if (rnd() < missingRate) continue;
    answers[k] = Math.floor(rnd() * 4);
  }
  const nonSoftware = rnd() < 0.5;
  const overrides = {};
  if (rnd() < 0.4) {
    const [, k] = pick(allKeys);
    overrides[k] = { disabled: true };
  }
  const opts = i % 7 === 0 ? undefined : { overrides, nonSoftware };
  const results = scoring.calcResults(answers, opts);
  calcCases.push({ args: [answers, ...(opts ? [opts] : [])], out: results });

  const healthAnswers = rnd() < 0.5 ? { health_0: Math.floor(rnd() * 4), health_1: Math.floor(rnd() * 4), health_2: Math.floor(rnd() * 4) } : (rnd() < 0.5 ? {} : undefined);
  const input = {
    teamId: 'team' + i,
    teamName: 'Equipo ' + i,
    wsId: 'ws' + (i % 5),
    participant: pick(['', '  ', ' Ana ', 'Luis']),
    role: pick(roles),
    ciclo: pick(['C1', 'C2']),
    teamAge: pick(['', '3–12 meses', '> 2 años']),
    teamSize: pick(['', '3–5', '9+']),
    dedicatedPO: pick(['', 'Sí', 'No']),
    workMode: pick(['', 'Remoto']),
    teamTypeAnswer: pick(['Sí', 'No', undefined]),
    results,
    levelLabel: cfg.getLevel(results.pct).label,
    answers,
    openTexts: { eventos: 'texto ' + i },
    customAnswers: pick([{}, { extra_0: 2 }]),
    fecha: '2026-12-09T00:00:00.000Z',
    cicloId: pick(['', 'cid1', undefined]),
    completionSeconds: pick([null, undefined, 10, 179, 180, 600]),
    healthAnswers,
  };
  buildCases.push({ args: [input], out: scoring.buildResponseDoc(input) });
  patternCases.push({ args: [results.dims], out: cfg.detectPatterns(results.dims) });
}

const getLevelCases = [];
for (let p = 0; p <= 100; p++) getLevelCases.push({ args: [p], out: cfg.getLevel(p) });

const getRecCases = [];
for (const d of cfg.DIMS) for (const p of [0, 25, 50, 75, 100]) for (const r of [null, ...roles]) {
  getRecCases.push({ args: [d.key, p, r], out: cfg.getRec(d.key, p, r) });
}

const ctxCases = [];
const tamanos = [undefined, '', '1–5', '3–5', '10+', '9+', '6–9'];
const tiempos = [undefined, '', '<6 meses', '< 3 meses', '3–12 meses', '6–18 meses', '1–2 años', '>18 meses', '> 2 años'];
for (const d of cfg.DIMS) for (const p of [10, 50, 90]) for (const t of tamanos) for (const ts of tiempos) {
  ctxCases.push({ args: [d.key, p, t, ts], out: cfg.getContextNote(d.key, p, t, ts) });
}

const legalCases = [
  undefined, null, {}, { aceptaciones: {} },
  { aceptaciones: { terminos: { version: legal.VERSION_TERMINOS } } },
  { aceptaciones: { terminos: { version: '2020-01-01' }, privacidad: { version: legal.VERSION_PRIVACIDAD } } },
  { aceptaciones: { terminos: { version: legal.VERSION_TERMINOS }, privacidad: { version: '2020-01-01' } } },
  { aceptaciones: { terminos: { version: legal.VERSION_TERMINOS }, privacidad: { version: legal.VERSION_PRIVACIDAD } } },
].map((u) => ({ args: [u], out: legal.legalesVigentes(u) }));

const legalConst = {};
for (const [k, v] of Object.entries(legal)) if (typeof v !== 'function') legalConst[k] = v;

const golden = {
  constants: {
    SECTIONS: cfg.SECTIONS, LEVELS: cfg.LEVELS, DIMS: cfg.DIMS, RECS: cfg.RECS, RECS_ROLE: cfg.RECS_ROLE,
    CROSS_PATTERNS: cfg.CROSS_PATTERNS, DIM_COLORS: cfg.DIM_COLORS, COACHING_QUESTIONS: cfg.COACHING_QUESTIONS,
    HEALTH_QUESTIONS: cfg.HEALTH_QUESTIONS, FAST_COMPLETION_SECONDS: scoring.FAST_COMPLETION_SECONDS,
    legal: legalConst,
  },
  legalExports: Object.keys(legal).sort(),
  calcResults: calcCases, buildResponseDoc: buildCases, detectPatterns: patternCases,
  getLevel: getLevelCases, getRec: getRecCases, getContextNote: ctxCases, legalesVigentes: legalCases,
};
const out = path.join(__dirname, '..', 'packages', 'domain', 'test', 'fixtures', 'golden.json');
fs.writeFileSync(out, JSON.stringify(golden, null, 1) + '\n');
console.log('golden escrito:', Object.fromEntries(Object.entries(golden).filter(([, v]) => Array.isArray(v) && typeof v[0] === 'object').map(([k, v]) => [k, v.length])));
