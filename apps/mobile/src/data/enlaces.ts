// Enlace de la encuesta de un equipo: el token vive en `portales` (el id del documento) y, si aún
// no existe, lo crea el callable resolverEnlaceEquipo.
import type { PuertoDatos } from './datos';
import { aErrorApp, ErrorApp, traducirDatos } from './errores';

/** Primera emisión de `portales` para el equipo (lectura puntual sobre el puerto de escucha). */
function tokenExistente(p: PuertoDatos, orgId: string, equipoId: string): Promise<string | null> {
  return new Promise((resolver, rechazar) => {
    let cancelar: (() => void) | null = null;
    let terminado = false;
    const fin = () => {
      terminado = true;
      cancelar?.();
    };
    cancelar = p.escuchar(
      'portales',
      [
        ['orgId', '==', orgId],
        ['teamId', '==', equipoId],
      ],
      (docs) => {
        if (terminado) return;
        fin();
        resolver(docs[0]?.id ?? null);
      },
      (e) => {
        if (terminado) return;
        fin();
        rechazar(aErrorApp(e, 'datos'));
      },
    );
    if (terminado) cancelar();
  });
}

export function crearEnlaces(p: PuertoDatos, urlBase: string) {
  return {
    enlaceEquipo: (orgId: string, equipoId: string): Promise<string> =>
      traducirDatos(async () => {
        let token = await tokenExistente(p, orgId, equipoId);
        if (!token) {
          const r = (await p.llamar('resolverEnlaceEquipo', { workspaceId: orgId, equipoId })) as { token?: unknown } | null;
          if (typeof r?.token !== 'string' || !r.token) throw new ErrorApp('desconocido', 'No se pudo obtener el link.');
          token = r.token;
        }
        return `${urlBase}/e/${token}`;
      }),
  };
}
