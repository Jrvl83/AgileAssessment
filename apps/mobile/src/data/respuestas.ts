// Respuestas de encuesta (colección `respuestas`, solo lectura para el coach).
import type { RespuestaEquipo } from '@agilelabs/domain';
import type { DocLeido, PuertoDatos } from './datos';

export type Respuesta = RespuestaEquipo & { id: string };

export function crearRespuestas(p: PuertoDatos) {
  const aRespuestas = (docs: DocLeido[]): Respuesta[] => docs.map((d) => ({ ...d.datos, id: d.id }) as Respuesta);
  return {
    /** Todas las respuestas de la org, en vivo. */
    escucharOrg(orgId: string, cb: (rs: Respuesta[]) => void, err: (e: unknown) => void): () => void {
      return p.escuchar(
        'respuestas',
        [['orgId', '==', orgId]],
        (docs) => cb(aRespuestas(docs)),
        err,
      );
    },
    /** Respuestas de un equipo, en vivo. */
    escucharEquipo(
      orgId: string,
      equipoId: string,
      cb: (rs: Respuesta[]) => void,
      err: (e: unknown) => void,
    ): () => void {
      return p.escuchar(
        'respuestas',
        [
          ['orgId', '==', orgId],
          ['equipoId', '==', equipoId],
        ],
        (docs) => cb(aRespuestas(docs)),
        err,
      );
    },
  };
}
