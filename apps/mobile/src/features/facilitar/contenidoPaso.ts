// Qué se muestra en cada paso de la sesión de facilitación. Puro: lo comparten la guía (teléfono)
// y la presentación (pantalla ancha).
import {
  DIMS,
  getLevel,
  preguntasCoaching,
  SECTIONS,
  type EstadisticasEquipo,
  type PasoFacilitacion,
} from '@agilelabs/domain';
import type { AnalisisIA } from '../../data/ia';

export interface NivelPaso {
  etiqueta: string;
  /** Paso del Medidor (1–4). */
  paso: 1 | 2 | 3 | 4;
}

export type ContenidoPaso =
  | {
      tipo: 'portada';
      equipo: string;
      ciclo: string;
      fecha: string;
      pct: number | null;
      nivel: NivelPaso | null;
      respuestas: string;
    }
  | { tipo: 'ia-narrativa'; texto: string }
  | {
      tipo: 'dimension';
      dimKey: string;
      titulo: string;
      descripcion: string;
      pct: number | null;
      nivel: NivelPaso | null;
      preguntas: string[];
      /** Lo que dice la IA de esta dimensión (para el coach). */
      foco: string[];
      alertas: string[];
      sintesis: string | null;
    }
  | { tipo: 'ia-foco'; items: { dimension: string; razon: string }[] }
  | { tipo: 'cierre'; pregunta: string };

export const PREGUNTA_CIERRE =
  '¿Cuál es la acción más importante que el equipo puede comprometerse a hacer antes del próximo Sprint?';

/** Sin puntaje se usan las preguntas del nivel intermedio, como FacilitarApp.vue. */
const PCT_SIN_PUNTAJE = 50;

export const conteoRespuestas = (n: number) => (n === 1 ? '1 respuesta' : `${n} respuestas`);

/** "9 de diciembre de 2026". */
export const fechaLarga = (d: Date) => d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });

export const etiquetaDimension = (key: string) => DIMS.find((d) => d.key === key)?.label ?? key;

function nivelDe(pct: number | null): NivelPaso | null {
  if (pct === null) return null;
  const n = getLevel(pct);
  return { etiqueta: n.label, paso: Math.min(4, Math.max(1, n.step)) as NivelPaso['paso'] };
}

/** Identidad estable de un paso: el índice cambia cuando llega el análisis, la clave no. */
export const clavePaso = (p: PasoFacilitacion) => (p.tipo === 'dimension' ? `dimension:${p.dimKey}` : p.tipo);

export function contenidoPaso(
  paso: PasoFacilitacion,
  d: { equipo: string; ciclo: string; fecha: string; stats: EstadisticasEquipo | null; ia: AnalisisIA | null }
): ContenidoPaso {
  switch (paso.tipo) {
    case 'portada': {
      const pct = d.stats ? d.stats.avgTotal : null;
      return {
        tipo: 'portada',
        equipo: d.equipo,
        ciclo: d.ciclo,
        fecha: d.fecha,
        pct,
        nivel: nivelDe(pct),
        respuestas: conteoRespuestas(d.stats?.count ?? 0),
      };
    }
    case 'ia-narrativa':
      return { tipo: 'ia-narrativa', texto: d.ia?.narrativa ?? '' };
    case 'dimension': {
      const key = paso.dimKey;
      const seccion = SECTIONS.find((s) => s.id === key);
      const pct = d.stats?.avgDims[key]?.pct ?? null;
      // Mismo cruce que FacilitarApp.vue: alertas que nombran la dimensión; más el foco de esa dimensión.
      const alertas = (d.ia?.alertas ?? []).filter(
        (a) => typeof a === 'string' && a.toLowerCase().includes(key.slice(0, 5))
      );
      const foco = [...(d.ia?.focusSesion ?? [])]
        .filter((f) => f.dimension === key)
        .sort((a, b) => a.prioridad - b.prioridad)
        .map((f) => f.razon);
      return {
        tipo: 'dimension',
        dimKey: key,
        titulo: seccion?.title ?? etiquetaDimension(key),
        descripcion: seccion?.desc ?? '',
        pct,
        nivel: nivelDe(pct),
        preguntas: preguntasCoaching(key, pct ?? PCT_SIN_PUNTAJE),
        foco,
        alertas,
        sintesis: d.ia?.sintesisComentarios?.[key] || null,
      };
    }
    case 'ia-foco':
      return {
        tipo: 'ia-foco',
        items: [...(d.ia?.focusSesion ?? [])]
          .sort((a, b) => a.prioridad - b.prioridad)
          .map((f) => ({ dimension: etiquetaDimension(f.dimension), razon: f.razon })),
      };
    case 'cierre':
      return { tipo: 'cierre', pregunta: PREGUNTA_CIERRE };
  }
}
