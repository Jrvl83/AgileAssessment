// Resultados de un equipo en un ciclo, en vivo. Sin UI: lo reutilizan Resultados, el análisis IA
// y la preparación de sesión.
import {
  brechasEntreRoles,
  comentariosPorSeccion,
  estadisticasEquipo,
  preguntasPolarizadas,
  respuestasDelCiclo,
  type Brecha,
  type CicloRef,
  type EstadisticasEquipo,
  type GrupoComentarios,
  type PreguntaPolarizada,
} from '@agilelabs/domain';
import { useMemo } from 'react';
import { useDatos } from '../../data/DatosProvider';
import { aErrorApp, type ErrorApp } from '../../data/errores';
import type { Respuesta } from '../../data/respuestas';
import { useEnVivo } from '../../data/vivo';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

export interface ResultadosEquipo {
  /** null sin respuestas en el ciclo. */
  stats: EstadisticasEquipo | null;
  brechas: Brecha[];
  polarizadas: PreguntaPolarizada[];
  comentarios: GrupoComentarios[];
  /** Todas las respuestas del equipo en el ciclo. */
  respuestas: Respuesta[];
  cargando: boolean;
  error: ErrorApp | null;
}

export function useResultadosEquipo(equipoId: string, ciclo: CicloRef | null): ResultadosEquipo {
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();

  // Una sola suscripción por equipo: cambiar de ciclo solo vuelve a filtrar.
  const vivo = useEnVivo<Respuesta[]>(
    orgId && equipoId
      ? (cb, err) => datos.respuestas.escucharEquipo(orgId, equipoId, cb, (e) => err(aErrorApp(e)))
      : null,
    [orgId, equipoId, datos],
  );

  const respuestas = useMemo(
    () => (ciclo && vivo.datos ? respuestasDelCiclo(vivo.datos, ciclo) : []),
    [vivo.datos, ciclo],
  );
  const calculado = useMemo(
    () => ({
      stats: estadisticasEquipo(respuestas),
      brechas: brechasEntreRoles(respuestas),
      polarizadas: preguntasPolarizadas(respuestas),
      comentarios: comentariosPorSeccion(respuestas),
    }),
    [respuestas],
  );

  // Sin orgId (sesión aún no lista) o sin equipo no hay suscripción: es carga, no un ciclo vacío.
  const sinFuente = !orgId || !equipoId;
  return { ...calculado, respuestas, cargando: sinFuente || vivo.cargando, error: vivo.error };
}
