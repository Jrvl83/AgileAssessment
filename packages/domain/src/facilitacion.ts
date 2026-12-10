import { COACHING_QUESTIONS, DIMS } from './cuestionario';

export type PasoFacilitacion =
  | { tipo: 'portada' }
  | { tipo: 'ia-narrativa' }
  | { tipo: 'dimension'; dimKey: string }
  | { tipo: 'ia-foco' }
  | { tipo: 'cierre' };

/** Preguntas de coaching según el nivel (≤33 / ≤66 / >66). */
export function preguntasCoaching(dimKey: string, pct: number): string[] {
  const nivel = pct <= 33 ? 0 : pct <= 66 ? 1 : 2;
  return COACHING_QUESTIONS[dimKey]?.[nivel] ?? [];
}

/** Pasos de la sesión de facilitación (misma secuencia que FacilitarApp.vue). */
export function pasosFacilitacion(
  ia: { narrativa?: unknown; focusSesion?: unknown } | null,
): PasoFacilitacion[] {
  const pasos: PasoFacilitacion[] = [{ tipo: 'portada' }];
  if (ia?.narrativa) pasos.push({ tipo: 'ia-narrativa' });
  for (const d of DIMS) pasos.push({ tipo: 'dimension', dimKey: d.key });
  if (ia?.focusSesion) pasos.push({ tipo: 'ia-foco' });
  pasos.push({ tipo: 'cierre' });
  return pasos;
}
