// Análisis con IA: lectura del análisis guardado (analisis_ia, lo escribe la Cloud Function),
// generación bajo demanda (callable) y consentimiento. Abrir una pantalla nunca llama al callable.
import { claveAnalisisIA, VERSION_CONSENTIMIENTO_IA } from '@agilelabs/domain';
import type { PuertoDatos } from './datos';
import { aErrorApp, ErrorApp } from './errores';

/** Un foco de la sesión: `dimension` es una de eventos|backlog|devteam|transparencia|tecnico|cliente. */
export interface FocoSesion {
  dimension: string;
  razon: string;
  prioridad: number;
}

/** JSON que pide buildTeamPrompt (functions/index.js) más lo que añade el servidor. */
export interface AnalisisIA {
  narrativa?: string;
  focusSesion?: FocoSesion[];
  agendaSesion?: string;
  /** id de sección → síntesis de los comentarios. */
  sintesisComentarios?: Record<string, string>;
  resumenEjecutivo?: string;
  alertas?: string[];
  /** ISO. */
  generadoEn?: string;
  contextoCoach?: string;
}

export interface ResultadoIA {
  data: AnalisisIA;
  fromCache: boolean;
  uso: { usados: number; tope: number | null };
}

function traducirGenerar(e: unknown): ErrorApp {
  if (e instanceof ErrorApp) return e;
  const o = (e && typeof e === 'object' ? e : {}) as { code?: unknown; message?: unknown; details?: unknown };
  const details = o.details as { motivo?: unknown } | undefined;
  const code = typeof o.code === 'string' ? o.code.replace(/^functions\//, '') : '';
  if (details?.motivo === 'consentimiento-ia') {
    const msg = typeof o.message === 'string' && o.message ? o.message : 'Debes aceptar el uso de IA para generar análisis.';
    return new ErrorApp('consentimiento-ia', msg);
  }
  // El servidor revisa workspaces.aiEnabled antes del consentimiento; activarIA activa ambos.
  if (code === 'failed-precondition' && typeof o.message === 'string' && /no está activada/i.test(o.message)) {
    return new ErrorApp('consentimiento-ia', o.message);
  }
  if (code === 'resource-exhausted') return new ErrorApp('cupo-ia', 'Usaste todos los análisis de IA de este mes.');
  return aErrorApp(e, 'cuenta');
}

export function crearIA(p: PuertoDatos) {
  return {
    /**
     * Análisis guardado del equipo y ciclo (null si no existe). No llama al callable. Es una consulta
     * de lista (orgId + teamId): las reglas niegan leer o escuchar un documento que no existe.
     */
    escucharGuardado(
      orgId: string,
      teamId: string,
      ciclo: string,
      cb: (a: AnalisisIA | null) => void,
      err: (e: unknown) => void,
    ): () => void {
      const clave = claveAnalisisIA(teamId, ciclo);
      return p.escuchar(
        'analisis_ia',
        [
          ['orgId', '==', orgId],
          ['teamId', '==', teamId],
        ],
        (docs) => {
          const d = docs.find((x) => x.id === clave);
          cb(d ? (d.datos as AnalisisIA) : null);
        },
        err,
      );
    },
    async generar(d: { teamId: string; ciclo: string; cicloId: string; contextoCoach?: string }): Promise<ResultadoIA> {
      try {
        const r = (await p.llamar('analyzeTeamWithClaude', {
          teamId: d.teamId,
          ciclo: d.ciclo,
          cicloId: d.cicloId,
          contextoCoach: d.contextoCoach,
        })) as ResultadoIA;
        return { data: r.data, fromCache: r.fromCache, uso: r.uso };
      } catch (e) {
        throw traducirGenerar(e);
      }
    },
    async aceptarConsentimiento(): Promise<void> {
      try {
        await p.llamar('activarIA', { activar: true, versionConsentimiento: VERSION_CONSENTIMIENTO_IA });
      } catch (e) {
        throw aErrorApp(e, 'cuenta');
      }
    },
  };
}
