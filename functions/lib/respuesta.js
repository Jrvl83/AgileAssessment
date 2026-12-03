'use strict';
// Validación y construcción server-side del documento de `respuestas` (usado por enviarRespuesta).
// El puntaje, el nivel, teamHealthScore y flaggedFast se calculan siempre aquí.
const { SECTIONS, HEALTH_QUESTIONS, getLevel } = require('../assessment-config');
const { calcResults, buildResponseDoc } = require('../assessment-scoring.cjs');

const ROLES = ['Product Owner', 'Dev Team', 'Scrum Master', 'Otro'];
const MAX_STR = 200;
const MAX_COMMENT = 2000;
const MAX_SECONDS = 86400 * 30;

class RespuestaInvalida extends Error {
  constructor(campo, mensaje) {
    super(mensaje || `Campo inválido: ${campo}`);
    this.name = 'RespuestaInvalida';
    this.campo = campo;
  }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isScore = (v) => Number.isInteger(v) && v >= 0 && v <= 3;

function str(campo, v, { max = MAX_STR, vacio = true } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' || v.length > max || (!vacio && v === '')) throw new RespuestaInvalida(campo);
  return v;
}

function mapa(campo, v) {
  if (v === undefined || v === null) return {};
  if (!isObj(v) || Object.keys(v).length > 100) throw new RespuestaInvalida(campo);
  return v;
}

/** Ids de preguntas personalizadas de la org: customQuestions = { [secId]: [{ id, texto, opts }] }. */
function customIds(customQuestions) {
  const ids = new Set();
  Object.values(customQuestions || {}).forEach((lista) => {
    if (Array.isArray(lista)) lista.forEach((cq) => cq && cq.id && ids.add(cq.id));
  });
  return ids;
}

function validarYConstruir(input, ctx) {
  if (!isObj(input)) throw new RespuestaInvalida('input');

  const rol = input.rol;
  if (!ROLES.includes(rol)) throw new RespuestaInvalida('rol');
  const participante = str('participante', input.participante).trim();
  if (participante.length > MAX_STR) throw new RespuestaInvalida('participante');
  const teamAge = str('teamAge', input.teamAge);
  const teamSize = str('teamSize', input.teamSize);
  const dedicatedPO = str('dedicatedPO', input.dedicatedPO);
  const workMode = str('workMode', input.workMode);

  const teamTypeAnswer = input.teamTypeAnswer === undefined || input.teamTypeAnswer === null ? '' : input.teamTypeAnswer;
  if (!['Sí', 'No', ''].includes(teamTypeAnswer)) throw new RespuestaInvalida('teamTypeAnswer');
  const nonSoftware = teamTypeAnswer === 'No';

  // answers: solo claves `${secId}_${qi}` de las preguntas vigentes, valores enteros 0–3.
  const validas = new Set();
  SECTIONS.forEach((s) => {
    const qs = s.id === 'tecnico' && nonSoftware && s.altQuestions ? s.altQuestions : s.questions;
    qs.forEach((_, qi) => validas.add(`${s.id}_${qi}`));
  });
  const answers = mapa('answers', input.answers);
  Object.entries(answers).forEach(([k, v]) => {
    if (!validas.has(k) || !isScore(v)) throw new RespuestaInvalida(`answers.${k}`);
  });

  // comments: claves = ids de sección, strings ≤ 2000.
  const comments = mapa('comments', input.comments);
  const secIds = SECTIONS.map((s) => s.id);
  Object.entries(comments).forEach(([k, v]) => {
    if (!secIds.includes(k) || typeof v !== 'string' || v.length > MAX_COMMENT) {
      throw new RespuestaInvalida(`comments.${k}`);
    }
  });

  const permitidas = customIds(ctx.customQuestions);
  const customAnswers = mapa('customAnswers', input.customAnswers);
  Object.entries(customAnswers).forEach(([k, v]) => {
    if (!permitidas.has(k) || !isScore(v)) throw new RespuestaInvalida(`customAnswers.${k}`);
  });

  // healthAnswers: se ignora si el workspace no lo activa; claves = HEALTH_QUESTIONS[].id.
  let healthAnswers = null;
  if (ctx.healthEnabled) {
    const h = mapa('healthAnswers', input.healthAnswers);
    const ids = HEALTH_QUESTIONS.map((q) => q.id);
    Object.entries(h).forEach(([k, v]) => {
      if (!ids.includes(k) || !isScore(v)) throw new RespuestaInvalida(`healthAnswers.${k}`);
    });
    healthAnswers = h;
  }

  let completionSeconds = input.completionSeconds;
  if (completionSeconds === undefined || completionSeconds === null) {
    completionSeconds = null;
  } else if (!Number.isInteger(completionSeconds) || completionSeconds < 0 || completionSeconds > MAX_SECONDS) {
    throw new RespuestaInvalida('completionSeconds');
  }

  const overrides = ctx.overrides || {};
  const results = calcResults(answers, { overrides, nonSoftware });
  const doc = buildResponseDoc({
    wsId: ctx.ownerId,
    teamId: ctx.teamId,
    teamName: ctx.teamName,
    participant: participante,
    role: rol,
    ciclo: ctx.ciclo.nombre,
    cicloId: ctx.ciclo.id,
    teamAge,
    teamSize,
    dedicatedPO,
    workMode,
    teamTypeAnswer,
    answers,
    openTexts: comments,
    customAnswers,
    healthAnswers,
    completionSeconds,
    results,
    levelLabel: getLevel(results.pct).label,
  });
  delete doc.fecha; // la pone la callable (serverTimestamp)
  doc.orgId = ctx.orgId;
  return { doc };
}

module.exports = { validarYConstruir, RespuestaInvalida, ROLES };
