// Estado del análisis con IA de un equipo en un ciclo. Al montar solo escucha el análisis guardado:
// el callable (que gasta cupo) se llama únicamente cuando el coach pulsa generar.
import { respuestasNuevasDesde, type CicloRef, type RespuestaCiclo } from '@agilelabs/domain';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDatos } from '../../data/DatosProvider';
import { aErrorApp, type ErrorApp } from '../../data/errores';
import type { AnalisisIA } from '../../data/ia';
import { useEnVivo } from '../../data/vivo';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

/** Mínimo de respuestas del ciclo para poder generar (igual que la Cloud Function). */
export const MINIMO_RESPUESTAS_IA = 3;

export interface EstadoAnalisisIA {
  guardado: AnalisisIA | null;
  /** true mientras llega el análisis guardado. */
  cargandoGuardado: boolean;
  nuevas: number;
  /** Respuestas que faltan para poder generar (0 si ya se puede). */
  faltan: number;
  puedeGenerar: boolean;
  generar(contexto?: string): Promise<void>;
  generando: boolean;
  uso: { usados: number; tope: number | null } | null;
  error: ErrorApp | null;
  pedirConsentimiento: boolean;
  aceptarYReintentar(): Promise<void>;
  cancelarConsentimiento(): void;
}

/**
 * @param respuestasCiclo respuestas del equipo en el ciclo.
 * @param cargandoRespuestas mientras sea true no se puede generar (aún no se sabe cuántas hay).
 */
export function useAnalisisIA(
  teamId: string,
  ciclo: CicloRef | null,
  respuestasCiclo: RespuestaCiclo[],
  cargandoRespuestas = false,
): EstadoAnalisisIA {
  const { ia } = useDatos();
  const orgId = useContextoOrgSiLista()?.orgId ?? null;
  const nombre = ciclo?.nombre ?? null;
  const cicloId = ciclo?.id ?? null;

  const vivo = useEnVivo<AnalisisIA | null>(
    orgId && teamId && nombre
      ? (cb, err) => ia.escucharGuardado(orgId, teamId, nombre, cb, (e) => err(aErrorApp(e)))
      : null,
    [ia, orgId, teamId, nombre],
  );

  // Lo que devolvió el último generar, hasta que la suscripción vuelva a emitir.
  const clave = `${teamId}|${cicloId ?? ''}`;
  const [local, setLocal] = useState<{ clave: string; data: AnalisisIA } | null>(null);
  useEffect(() => setLocal(null), [vivo.datos]);
  // Últimos valores, para descartar resultados que llegan tarde (otra emisión u otro ciclo).
  const vivoActual = useRef(vivo.datos);
  vivoActual.current = vivo.datos;
  const claveActual = useRef(clave);
  claveActual.current = clave;

  const [generando, setGenerando] = useState(false);
  const [uso, setUso] = useState<EstadoAnalisisIA['uso']>(null);
  const [errorGen, setErrorGen] = useState<ErrorApp | null>(null);
  const [pedirConsentimiento, setPedirConsentimiento] = useState(false);
  const pendiente = useRef<string | undefined>(undefined);
  const enCurso = useRef(false);
  const montado = useRef(true);
  useEffect(
    () => () => {
      montado.current = false;
    },
    [],
  );

  // Cambiar de equipo o de ciclo descarta el estado de la generación anterior.
  useEffect(() => {
    setUso(null);
    setErrorGen(null);
    setPedirConsentimiento(false);
  }, [clave]);

  const guardado = (local && local.clave === clave ? local.data : null) ?? vivo.datos ?? null;
  const generadoEn = guardado?.generadoEn;
  const nuevas = useMemo(
    () => (generadoEn ? respuestasNuevasDesde(respuestasCiclo, generadoEn) : 0),
    [respuestasCiclo, generadoEn],
  );
  const faltan = Math.max(0, MINIMO_RESPUESTAS_IA - respuestasCiclo.length);
  const puedeGenerar = !!teamId && !!ciclo && !cargandoRespuestas && faltan === 0;

  const generar = useCallback(
    async (contexto?: string) => {
      if (!puedeGenerar || !ciclo || enCurso.current) return;
      enCurso.current = true;
      const contextoCoach = contexto?.trim() || undefined;
      const paraClave = clave;
      const alInicio = vivoActual.current;
      setGenerando(true);
      setErrorGen(null);
      try {
        const r = await ia.generar({ teamId, ciclo: ciclo.nombre, cicloId: ciclo.id, contextoCoach });
        if (!montado.current || claveActual.current !== paraClave) return;
        // Si la suscripción ya emitió durante la llamada (o es la caché de lo ya guardado), manda ella.
        const yaEmitio = vivoActual.current !== alInicio;
        if (!yaEmitio && !(r.fromCache && alInicio)) setLocal({ clave: paraClave, data: r.data });
        setUso(r.uso);
      } catch (e) {
        if (!montado.current || claveActual.current !== paraClave) return;
        const err = aErrorApp(e);
        if (err.codigo === 'consentimiento-ia') {
          pendiente.current = contextoCoach;
          setPedirConsentimiento(true);
        } else {
          setErrorGen(err);
        }
      } finally {
        enCurso.current = false;
        if (montado.current) setGenerando(false);
      }
    },
    [puedeGenerar, ciclo, clave, ia, teamId],
  );

  const aceptando = useRef(false);
  const aceptarYReintentar = useCallback(async () => {
    // Doble toque: un solo activarIA en vuelo.
    if (aceptando.current) return;
    aceptando.current = true;
    const paraClave = clave;
    setPedirConsentimiento(false);
    try {
      await ia.aceptarConsentimiento();
    } catch (e) {
      if (montado.current && claveActual.current === paraClave) setErrorGen(aErrorApp(e));
      return;
    } finally {
      aceptando.current = false;
    }
    // Si el coach cambió de equipo o ciclo mientras tanto, no gastar cupo en el anterior.
    if (!montado.current || claveActual.current !== paraClave) return;
    await generar(pendiente.current);
  }, [ia, generar, clave]);

  const cancelarConsentimiento = useCallback(() => setPedirConsentimiento(false), []);

  return {
    guardado,
    cargandoGuardado: vivo.cargando,
    nuevas,
    faltan,
    puedeGenerar,
    generar,
    generando,
    uso,
    error: errorGen ?? vivo.error,
    pedirConsentimiento,
    aceptarYReintentar,
    cancelarConsentimiento,
  };
}
