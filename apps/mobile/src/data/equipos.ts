// Datos de equipos: mismas escrituras que la web (admin-api.js), sobre el puerto de datos.
import { BORRAR_CAMPO, type DocLeido, type PuertoDatos } from './datos';
import { traducirDatos } from './errores';

export type Categoria = 'Software' | 'Conocimiento' | 'Operaciones' | 'Otro';

export interface Equipo {
  id: string;
  nombre: string;
  activo: boolean;
  ownerId: string;
  orgId: string;
  category?: Categoria;
}

function aEquipo(d: DocLeido): Equipo {
  const x = d.datos;
  const e: Equipo = {
    id: d.id,
    nombre: String(x.nombre ?? ''),
    activo: x.activo !== false,
    ownerId: String(x.ownerId ?? ''),
    orgId: String(x.orgId ?? ''),
  };
  if (typeof x.category === 'string' && x.category) e.category = x.category as Categoria;
  return e;
}

export function crearEquipos(p: PuertoDatos) {
  return {
    escuchar(orgId: string, cb: (e: Equipo[]) => void, err: (e: unknown) => void): () => void {
      return p.escuchar(
        'equipos',
        [['orgId', '==', orgId]],
        (docs) => cb(docs.map(aEquipo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))),
        err,
      );
    },
    crear(ctx: { orgId: string; uid: string }, d: { nombre: string; category?: Categoria }): Promise<string> {
      const datos: Record<string, unknown> = { nombre: d.nombre, activo: true, ownerId: ctx.uid, orgId: ctx.orgId };
      if (d.category) datos.category = d.category;
      return traducirDatos(() => p.crear('equipos', datos));
    },
    cambiarActivo: (id: string, activo: boolean): Promise<void> =>
      traducirDatos(() => p.actualizar('equipos', id, { activo })),
    cambiarCategoria: (id: string, c: Categoria | null): Promise<void> =>
      traducirDatos(() => p.actualizar('equipos', id, { category: c ?? BORRAR_CAMPO })),
    borrar: (id: string): Promise<void> => traducirDatos(() => p.borrar('equipos', id)),
  };
}
