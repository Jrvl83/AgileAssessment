'use strict';
// Cálculo de puntajes y construcción del documento de respuesta del assessment.
// Funciones puras: sin Firebase ni Vue. CommonJS para compartirlas entre el front (Vite) y
// las Cloud Functions (scripts/copy-assessment-config.js lo copia a functions/).
const { SECTIONS, DIMS, HEALTH_QUESTIONS, getLevel } = require('./assessment-config');

const FAST_COMPLETION_SECONDS = 180;

/**
 * Calcula puntajes por dimensión. Los pesos (fundacionales 1.5x) se normalizan de vuelta
 * a DIMS[].max para mantener comparabilidad con datos históricos.
 * @param {Record<string, number>} answers  claves `${secId}_${qi}` → 0..3
 * @param {{ overrides?: object, nonSoftware?: boolean }} [opts]
 */
function calcResults(answers, { overrides = {}, nonSoftware = false } = {}) {
  let total = 0;
  let max = 0;
  const dims = {};
  SECTIONS.forEach((s) => {
    let wSum = 0;
    let wMax = 0;
    const qs = s.id === 'tecnico' && nonSoftware && s.altQuestions ? s.altQuestions : s.questions;
    qs.forEach((q, qi) => {
      if ((overrides[`${s.id}_${qi}`] || {}).disabled) return;
      const w = q.weight || 1;
      wMax += 3 * w;
      wSum += (answers[`${s.id}_${qi}`] || 0) * w;
    });
    const dimEntry = DIMS.find((d) => d.key === s.id);
    const dimMax = dimEntry ? dimEntry.max : wMax > 0 ? wMax : qs.length * 3;
    const score = wMax > 0 ? Math.round((wSum / wMax) * dimMax) : 0;
    dims[s.id] = { score, max: dimMax, pct: Math.round((score / dimMax) * 100), name: s.title };
    total += score;
    max += dimMax;
  });
  return { total, max, pct: Math.round((total / max) * 100), dims };
}

/** Construye el documento que se guarda en `respuestas`. */
function buildResponseDoc(input) {
  const { results } = input;
  const doc = {
    equipoId: input.teamId,
    equipoNombre: input.teamName,
    ownerId: input.wsId,
    participante: (input.participant || '').trim() || 'Anónimo',
    rol: input.role,
    ciclo: input.ciclo,
    tamanoEquipo: '',
    tiempoScrum: '',
    teamAge: input.teamAge || '',
    teamSize: input.teamSize || '',
    dedicatedPO: input.dedicatedPO || '',
    workMode: input.workMode || '',
    teamType: input.teamTypeAnswer === 'No' ? 'knowledge' : 'software',
    scoreTotalPct: results.pct,
    nivel: input.levelLabel,
    answers: { ...input.answers },
    comments: { ...input.openTexts },
    customAnswers: { ...input.customAnswers },
    fecha: input.fecha,
  };
  // La regla de `respuestas` exige un cicloId de un ciclo activo del mismo dueño.
  if (input.cicloId) doc.cicloId = input.cicloId;

  DIMS.forEach((d) => {
    doc[d.storeKey] = results.dims[d.key] ? results.dims[d.key].score : 0;
  });

  if (input.completionSeconds !== null && input.completionSeconds !== undefined) {
    doc.completionSeconds = input.completionSeconds;
    if (input.completionSeconds < FAST_COMPLETION_SECONDS) doc.flaggedFast = true;
  }

  const health = input.healthAnswers;
  if (health && Object.keys(health).length > 0) {
    const hSum = Object.values(health).reduce((a, b) => a + b, 0);
    doc.teamHealthScore = Math.round((hSum / (HEALTH_QUESTIONS.length * 3)) * 100);
    doc.healthAnswers = { ...health };
  }
  return doc;
}

module.exports = { calcResults, buildResponseDoc, getLevel, FAST_COMPLETION_SECONDS };
