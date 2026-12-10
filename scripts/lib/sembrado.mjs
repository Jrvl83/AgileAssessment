// Parte pura del sembrado de respuestas de prueba (sin Firebase). Ver sembrar-respuestas-dev.mjs.
import { createRequire } from 'module';
import { existsSync } from 'fs';

// Bajo Node plano `@agilelabs/domain` resuelve a las fuentes TS: se carga el dominio compilado.
const dist = new URL('../../packages/domain/dist/index.cjs', import.meta.url);
if (!existsSync(dist)) {
  throw new Error('Falta packages/domain/dist. Ejecuta: npm run build -w @agilelabs/domain');
}
const { SECTIONS, calcResults, buildResponseDoc, getLevel } = createRequire(import.meta.url)(
  '../../packages/domain/dist/index.cjs',
);

// Mismos valores que valida functions/lib/respuesta.js.
export const ROLES = ['Product Owner', 'Dev Team', 'Scrum Master', 'Otro'];

const COMENTARIOS = [
  'Nos falta cadencia en la retrospectiva.',
  'Buen avance, pero el backlog sigue desordenado.',
  'Las dependencias externas nos frenan.',
  'Hay buena colaboración dentro del equipo.',
  'Necesitamos más claridad en la visión del producto.',
];

/** PRNG determinista (mulberry32). */
export function crearRng(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const entero = (rng, n) => Math.floor(rng() * n);
const elegir = (rng, lista) => lista[entero(rng, lista.length)];

/**
 * Genera un documento de `respuestas` realista (sin `fecha`; la pone quien escribe).
 * `i` es el índice de la respuesta, para variar el rol y el participante.
 */
export function generarRespuesta(rng, { equipo, ciclo, i = 0 }) {
  const sesgo = 1 + rng() * 2; // cada participante tiende a puntuar más alto o más bajo
  const answers = {};
  const openTexts = {};
  SECTIONS.forEach((s) => {
    s.questions.forEach((_, qi) => {
      answers[`${s.id}_${qi}`] = Math.min(3, Math.max(0, Math.round(sesgo - 1 + rng() * 2 - 0.5 + rng())));
    });
    if (rng() < 0.4) openTexts[s.id] = elegir(rng, COMENTARIOS);
  });
  const results = calcResults(answers, {});
  const doc = buildResponseDoc({
    wsId: equipo.ownerId,
    teamId: equipo.id,
    teamName: equipo.nombre || '',
    participant: `Participante de prueba ${i + 1}`,
    role: ROLES[i % ROLES.length],
    ciclo: ciclo.nombre,
    cicloId: ciclo.id,
    teamAge: '',
    teamSize: '',
    dedicatedPO: '',
    workMode: '',
    teamTypeAnswer: 'Sí',
    answers,
    openTexts,
    customAnswers: {},
    healthAnswers: null,
    completionSeconds: 300 + entero(rng, 600),
    results,
    levelLabel: getLevel(results.pct).label,
  });
  doc.orgId = equipo.orgId;
  return doc;
}
