import { respuestasDelCiclo, type CicloRef, type RespuestaCiclo } from './ciclos';

export interface ResumenCierre {
  respuestas: number;
  equiposConRespuestas: number;
  /** Nombres de equipos activos sin respuestas en el ciclo, ordenados. */
  equiposSinRespuestas: string[];
}

export function resumenCierre(
  equipos: { id: string; nombre: string; activo: boolean }[],
  respuestas: (RespuestaCiclo & { equipoId?: string })[],
  ciclo: CicloRef,
): ResumenCierre {
  const delCiclo = respuestasDelCiclo(respuestas, ciclo);
  const conRespuestas = new Set(delCiclo.map((r) => r.equipoId).filter((id): id is string => !!id));
  return {
    respuestas: delCiclo.length,
    equiposConRespuestas: conRespuestas.size,
    equiposSinRespuestas: equipos
      .filter((e) => e.activo && !conRespuestas.has(e.id))
      .map((e) => e.nombre)
      .sort((a, b) => a.localeCompare(b, 'es')),
  };
}
