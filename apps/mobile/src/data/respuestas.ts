// Respuestas de encuesta (colección `respuestas`, solo lectura para el coach).
import type { RespuestaEquipo } from '@agilelabs/domain';
import type { PuertoDatos } from './datos';

export type Respuesta = RespuestaEquipo & { id: string };

export function crearRespuestas(p: PuertoDatos) {
  return {
    /** Todas las respuestas de la org, en vivo. */
    escucharOrg(orgId: string, cb: (rs: Respuesta[]) => void, err: (e: unknown) => void): () => void {
      return p.escuchar(
        'respuestas',
        [['orgId', '==', orgId]],
        (docs) => cb(docs.map((d) => ({ ...d.datos, id: d.id }))),
        err,
      );
    },
  };
}
