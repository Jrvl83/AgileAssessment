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

const esTexto = (v: unknown): v is string => typeof v === 'string';

/**
 * Valida el JSON del análisis (lo genera un modelo y lo guarda el servidor): conserva solo los campos
 * con la forma esperada, para que un documento malformado no rompa Resultados ni Facilitar.
 */
export function aAnalisis(datos: unknown): AnalisisIA {
  const o = (datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {}) as Record<string, unknown>;
  const r: AnalisisIA = {};
  for (const k of ['narrativa', 'agendaSesion', 'resumenEjecutivo', 'generadoEn', 'contextoCoach'] as const) {
    const v = o[k];
    if (esTexto(v)) r[k] = v;
  }
  if (esTexto(o.alertas)) r.alertas = [o.alertas];
  else if (Array.isArray(o.alertas)) r.alertas = o.alertas.filter(esTexto);
  if (Array.isArray(o.focusSesion)) {
    r.focusSesion = o.focusSesion.filter(
      (f): f is FocoSesion =>
        !!f &&
        typeof f === 'object' &&
        esTexto((f as FocoSesion).dimension) &&
        esTexto((f as FocoSesion).razon) &&
        typeof (f as FocoSesion).prioridad === 'number' &&
        Number.isFinite((f as FocoSesion).prioridad),
    ).map((f) => ({ dimension: f.dimension, razon: f.razon, prioridad: f.prioridad }));
  }
  const sc = o.sintesisComentarios;
  if (sc && typeof sc === 'object' && !Array.isArray(sc)) {
    const m: Record<string, string> = {};
    for (const [k, v] of Object.entries(sc)) if (esTexto(v)) m[k] = v;
    r.sintesisComentarios = m;
  }
  return r;
}

export function crearIA(p: PuertoDatos) {
  /**
   * Análisis guardados de un equipo, por id de documento (claveAnalisisIA). No llama al callable.
   * Es una consulta de lista (orgId + teamId): las reglas niegan leer o escuchar un documento que
   * no existe. Una sola suscripción sirve a todos los ciclos del equipo.
   */
  function escucharEquipo(
    orgId: string,
    teamId: string,
    cb: (porClave: Record<string, AnalisisIA>) => void,
    err: (e: unknown) => void,
  ): () => void {
    return p.escuchar(
      'analisis_ia',
      [
        ['orgId', '==', orgId],
        ['teamId', '==', teamId],
      ],
      (docs) => {
        const r: Record<string, AnalisisIA> = {};
        for (const d of docs) r[d.id] = aAnalisis(d.datos);
        cb(r);
      },
      err,
    );
  }

  return {
    escucharEquipo,
    /** Análisis guardado del equipo y ciclo (null si no existe). No llama al callable. */
    escucharGuardado(
      orgId: string,
      teamId: string,
      ciclo: string,
      cb: (a: AnalisisIA | null) => void,
      err: (e: unknown) => void,
    ): () => void {
      const clave = claveAnalisisIA(teamId, ciclo);
      return escucharEquipo(orgId, teamId, (porClave) => cb(porClave[clave] ?? null), err);
    },
    async generar(d: { teamId: string; ciclo: string; cicloId: string; contextoCoach?: string }): Promise<ResultadoIA> {
      try {
        const r = (await p.llamar('analyzeTeamWithClaude', {
          teamId: d.teamId,
          ciclo: d.ciclo,
          cicloId: d.cicloId,
          contextoCoach: d.contextoCoach,
        })) as Partial<ResultadoIA> | null;
        return {
          data: aAnalisis(r?.data),
          fromCache: r?.fromCache === true,
          uso: r?.uso ?? { usados: 0, tope: null },
        };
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
