// Genera packages/domain/test/fixtures/resultados-golden.json desde el código ANTERIOR
// (assets/admin-api.js y la implementación propia de functions/lib/publicacion.js).
// El golden se generó en el commit 9e3a8a4 con la implementación vieja y NO debe regenerarse:
// publicacion.js ya delega en el dominio y regenerar compararía el dominio consigo mismo.
// Solo corre con GENERAR_GOLDEN=1.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'vitest';
import { SECTIONS, DIMS } from '@agilelabs/domain';
import { state } from '../assets/admin-state.js';
import {
  isPolarized,
  detectRoleGaps,
  groupCommentsBySection,
  getMajorityRole,
  getTeamFilteredStats,
} from '../assets/admin-api.js';

const require = createRequire(import.meta.url);
const { aggregateResponses } = require('../functions/lib/publicacion.js');

// PRNG determinista (mulberry32)
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEXTOS = ['Funciona bien', 'Casi nadie lo usa', '  con espacios  ', 'Ok', 'Falta tiempo'];

// estilo: 'normal' | 'sinAnswers' | 'comentariosRaros' | 'extremos' | 'sesgoRol'
function generarRespuestas(rand, { n, roles, estilo = 'normal', ciclo = 'Q1' }) {
  const rs = [];
  for (let i = 0; i < n; i++) {
    const rol = roles.length ? roles[i % roles.length] : undefined;
    const doc = { id: `r${i}`, equipoId: 't1', ciclo };
    if (rol !== undefined) doc.rol = rol;
    const answers = {};
    SECTIONS.forEach((s) => {
      s.questions.forEach((_, qi) => {
        let v = Math.floor(rand() * 4);
        if (estilo === 'extremos') v = rand() < 0.5 ? 0 : 3;
        if (estilo === 'sesgoRol') v = rol === 'Scrum Master' ? 3 : rol === 'Developer' ? 0 : v;
        answers[`${s.id}_${qi}`] = v;
      });
    });
    let total = 0;
    DIMS.forEach((d) => {
      const base = Math.floor(rand() * (d.max + 1));
      let sc = base;
      if (estilo === 'sesgoRol') sc = rol === 'Scrum Master' ? d.max : rol === 'Developer' ? 0 : base;
      if (estilo === 'extremos') sc = rand() < 0.5 ? 0 : d.max;
      doc[d.storeKey] = sc;
      total += sc;
    });
    doc.scoreTotalPct = Math.round((total / 60) * 100);
    if (estilo !== 'sinAnswers') doc.answers = answers;
    const comments = {};
    SECTIONS.forEach((s) => {
      if (estilo === 'comentariosRaros') comments[s.id] = rand() < 0.5 ? '' : '   ';
      else if (rand() < 0.3) comments[s.id] = TEXTOS[Math.floor(rand() * TEXTOS.length)];
    });
    doc.comments = comments;
    rs.push(doc);
  }
  return rs;
}

// Mismo mapeo que assets/admin-api.js (carga de respuestas), añadiendo Ciclo.
function aLegacy(doc) {
  return {
    id: doc.id,
    fields: {
      Equipo: [doc.equipoId],
      Rol: doc.rol,
      Ciclo: doc.ciclo || '',
      ...Object.fromEntries(DIMS.map((d) => [d.field, doc[d.storeKey] || 0])),
      'Score Total %': doc.scoreTotalPct || 0,
      Answers: doc.answers || {},
      Comments: doc.comments || {},
    },
  };
}

function sinColor(disp) {
  if (!disp) return null;
  return { sd: disp.sd, min: disp.min, max: disp.max, alineacion: disp.align.label };
}

function salidaVieja(docs) {
  state.responses = docs.map(aLegacy);
  const st = getTeamFilteredStats('t1', 'Todos', 'Todos', false);
  const estadisticas = st && {
    count: st.count,
    avgTotal: st.avgTotal,
    avgDims: st.avgDims,
    nivel: st.level.label,
    dispersion: Object.fromEntries(Object.entries(st.dispersion).map(([k, v]) => [k, sinColor(v)])),
  };
  const brechas = detectRoleGaps('t1', 'Todos').map(({ dimColor, ...resto }) => resto); // eslint-disable-line no-unused-vars
  const comentarios = groupCommentsBySection(state.responses).map((g) => ({
    secId: g.secId,
    secTitle: g.secTitle,
    comentarios: g.comments.map((c) => ({ texto: c.text, rol: c.rol })),
  }));
  const rolMayoritario = getMajorityRole(state.responses);
  const agregado = aggregateResponses(docs, DIMS);
  return { estadisticas, brechas, comentarios, rolMayoritario, agregado };
}

const R3 = ['Scrum Master', 'Developer', 'Product Owner'];

describe.skipIf(!process.env.GENERAR_GOLDEN)('generar golden de resultados', () => {
  test('escribe resultados-golden.json', () => {
    const rand = prng(20261209);
    const escenarios = [
      { nombre: 'sin respuestas', n: 0, roles: [] },
      { nombre: 'una respuesta', n: 1, roles: ['Developer'] },
      { nombre: 'dos respuestas', n: 2, roles: ['Developer', 'Scrum Master'] },
      { nombre: 'un solo rol', n: 6, roles: ['Developer'] },
      { nombre: 'rol Otro', n: 5, roles: ['Otro'] },
      { nombre: 'Otro y un rol', n: 6, roles: ['Otro', 'Developer'] },
      { nombre: 'sin answers', n: 6, roles: R3, estilo: 'sinAnswers' },
      { nombre: 'comentarios vacíos/espacios', n: 6, roles: R3, estilo: 'comentariosRaros' },
      { nombre: 'ciclo con espacios', n: 6, roles: R3, ciclo: ' Q1 2026 ' },
      { nombre: 'tres roles con sesgo', n: 9, roles: R3, estilo: 'sesgoRol' },
      { nombre: 'tres roles con sesgo grande', n: 15, roles: R3, estilo: 'sesgoRol' },
      { nombre: 'extremos', n: 8, roles: R3, estilo: 'extremos' },
      { nombre: 'empate de roles', n: 6, roles: ['Developer', 'Scrum Master'] },
      { nombre: 'sin rol', n: 4, roles: [] },
    ];
    for (let i = 0; i < 26; i++) {
      const n = 3 + Math.floor(rand() * 20);
      const k = 1 + Math.floor(rand() * 4);
      const roles = ['Scrum Master', 'Developer', 'Product Owner', 'Otro'].slice(0, k);
      escenarios.push({ nombre: `aleatorio ${i + 1}`, n, roles });
    }
    const casos = escenarios.map((e) => {
      const rs = generarRespuestas(rand, e);
      return { nombre: e.nombre, respuestas: rs, ...salidaVieja(rs) };
    });
    const conteos = [
      [2, 0, 0, 2], [1, 0, 0, 0], [1, 3, 3, 1], [0, 0, 0, 0], [1, 1, 1, 0], [2, 0, 0, 1],
      [5, 0, 0, 1], [1, 4, 4, 1], [3, 0, 0, 3], [2, 2, 0, 2], [0, 0, 0, 3],
    ].map((c) => ({ counts: c, out: isPolarized(c) }));
    const dir = new URL('../packages/domain/test/fixtures/', import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL('resultados-golden.json', dir), JSON.stringify({ casos, conteos }, null, 1) + '\n');
  });
});
