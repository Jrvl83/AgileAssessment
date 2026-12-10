// Datos del plan de acción: mismas escrituras que la web (admin-api.js addPlan / updatePlanStatus / deletePlan).
import { HORA_SERVIDOR, type DocLeido, type PuertoDatos } from './datos';
import type { Equipo } from './equipos';
import { traducirDatos } from './errores';

export type EstadoPlan = 'pendiente' | 'en-curso' | 'completado';

export interface Accion {
  id: string;
  equipoId: string;
  iniciativa: string;
  responsable: string;
  fechaObjetivo: string;
  estado: EstadoPlan;
  ciclo: string;
  dimension: string;
  updatedByTeam?: boolean;
  updatedByTeamAt?: number;
  fechaCreacion?: number;
}

const ESTADOS: EstadoPlan[] = ['pendiente', 'en-curso', 'completado'];

function aAccion(d: DocLeido): Accion {
  const x = d.datos;
  const a: Accion = {
    id: d.id,
    equipoId: String(x.equipoId ?? ''),
    iniciativa: String(x.iniciativa ?? ''),
    responsable: String(x.responsable ?? ''),
    fechaObjetivo: String(x.fechaObjetivo ?? ''),
    estado: ESTADOS.includes(x.estado as EstadoPlan) ? (x.estado as EstadoPlan) : 'pendiente',
    ciclo: String(x.ciclo ?? ''),
    dimension: String(x.dimension ?? ''),
  };
  if (typeof x.updatedByTeam === 'boolean') a.updatedByTeam = x.updatedByTeam;
  if (typeof x.updatedByTeamAt === 'number') a.updatedByTeamAt = x.updatedByTeamAt;
  if (typeof x.fechaCreacion === 'number') a.fechaCreacion = x.fechaCreacion;
  return a;
}

// Una acción recién creada aún no tiene hora del servidor: va primero.
const clave = (a: Accion) => a.fechaCreacion ?? Number.POSITIVE_INFINITY;

export function crearPlanes(p: PuertoDatos) {
  return {
    escucharEquipo(
      orgId: string,
      equipoId: string,
      cb: (a: Accion[]) => void,
      err: (e: unknown) => void,
    ): () => void {
      return p.escuchar(
        'planes',
        [
          ['orgId', '==', orgId],
          ['equipoId', '==', equipoId],
        ],
        (docs) => cb(docs.map(aAccion).sort((a, b) => clave(b) - clave(a))),
        err,
      );
    },
    crear(
      _ctx: { orgId: string; uid: string },
      equipo: Equipo,
      d: { iniciativa: string; responsable?: string; fechaObjetivo?: string; dimension?: string; ciclo: string },
      portalToken: string | null,
    ): Promise<string> {
      const datos: Record<string, unknown> = {
        equipoId: equipo.id,
        equipoNombre: equipo.nombre,
        ownerId: equipo.ownerId,
        orgId: equipo.orgId,
        iniciativa: d.iniciativa.trim(),
        responsable: (d.responsable ?? '').trim(),
        fechaObjetivo: d.fechaObjetivo ?? '',
        estado: 'pendiente',
        ciclo: d.ciclo,
        dimension: d.dimension ?? '',
        fechaCreacion: HORA_SERVIDOR,
      };
      if (portalToken) datos.portalToken = portalToken;
      return traducirDatos(() => p.crear('planes', datos));
    },
    cambiarEstado: (id: string, estado: EstadoPlan): Promise<void> =>
      traducirDatos(() => p.actualizar('planes', id, { estado, updatedByTeam: false })),
    borrar: (id: string): Promise<void> => traducirDatos(() => p.borrar('planes', id)),
  };
}
