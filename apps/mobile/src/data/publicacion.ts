// Publicación de resultados al equipo: callables publicarEquipo, despublicarEquipo y
// regenerarEnlaceEquipo, y lectura en vivo del portal (`portales`) para saber qué ciclos están publicados.
import type { PuertoDatos } from './datos';
import { aErrorApp, ErrorApp } from './errores';

export interface Portal {
  token: string;
  /** cicloId → datos de la publicación (publicadoAt, publicadoPor, snapshot). */
  publicaciones: Record<string, unknown>;
}

function traducir(e: unknown): ErrorApp {
  if (e instanceof ErrorApp) return e;
  const o = (e && typeof e === 'object' ? e : {}) as { code?: unknown; message?: unknown };
  const code = typeof o.code === 'string' ? o.code.replace(/^functions\//, '') : '';
  const msg = typeof o.message === 'string' ? o.message : '';
  if (code === 'failed-precondition' && /no tiene respuestas/i.test(msg)) {
    return new ErrorApp('sin-respuestas', 'Este ciclo aún no tiene respuestas para publicar.');
  }
  return aErrorApp(e, 'cuenta');
}

export function crearPublicacion(p: PuertoDatos) {
  const llamar = async (nombre: string, datos: object): Promise<void> => {
    try {
      await p.llamar(nombre, datos);
    } catch (e) {
      throw traducir(e);
    }
  };
  return {
    /** Portal del equipo en vivo (null si aún no existe). */
    escucharPortal(
      orgId: string,
      equipoId: string,
      cb: (portal: Portal | null) => void,
      err: (e: unknown) => void,
    ): () => void {
      return p.escuchar(
        'portales',
        [
          ['orgId', '==', orgId],
          ['teamId', '==', equipoId],
        ],
        (docs) => {
          const d = docs[0];
          const pubs = d?.datos.publicaciones;
          cb(d ? { token: d.id, publicaciones: pubs && typeof pubs === 'object' ? (pubs as Record<string, unknown>) : {} } : null);
        },
        err,
      );
    },
    publicar: (teamId: string, cicloId: string) => llamar('publicarEquipo', { teamId, cicloId }),
    despublicar: (teamId: string, cicloId: string) => llamar('despublicarEquipo', { teamId, cicloId }),
    regenerarEnlace: (teamId: string) => llamar('regenerarEnlaceEquipo', { teamId }),
  };
}
