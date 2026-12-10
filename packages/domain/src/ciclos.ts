/** Marca de tiempo en cualquiera de las formas que circulan (Firestore Timestamp, Date, ms, ISO). */
export type Marca = number | { toMillis(): number } | Date | string | null | undefined;

/** Convierte una marca a milisegundos; null si no es válida o falta. */
export function msDe(v: Marca): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v instanceof Date) {
    const t = v.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  if (typeof v.toMillis === 'function') {
    const t = v.toMillis();
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

export interface CicloRef {
  id: string;
  nombre: string;
}

export interface CicloDoc extends CicloRef {
  activo: boolean;
  creadoEn?: Marca;
  ownerId?: string;
}

export interface RespuestaCiclo {
  ciclo?: string;
  cicloId?: string;
  fecha?: Marca;
}

/** Una respuesta pertenece al ciclo por cicloId; si no lo tiene, por nombre. */
export function perteneceAlCiclo(r: RespuestaCiclo, c: CicloRef): boolean {
  if (r.cicloId) return r.cicloId === c.id;
  return !!r.ciclo && r.ciclo === c.nombre; // un nombre vacío nunca coincide
}

export function respuestasDelCiclo<T extends RespuestaCiclo>(rs: T[], c: CicloRef): T[] {
  return rs.filter((r) => perteneceAlCiclo(r, c));
}

/** Sin fecha primero (por nombre); luego por fecha de creación ascendente. */
export function ordenarCiclos<T extends { nombre: string; creadoEn?: Marca }>(cs: T[]): T[] {
  return [...cs].sort((a, b) => {
    const ma = msDe(a.creadoEn);
    const mb = msDe(b.creadoEn);
    if (ma === null && mb === null) return String(a.nombre).localeCompare(String(b.nombre), 'es');
    if (ma === null) return -1;
    if (mb === null) return 1;
    return ma - mb;
  });
}

/** El primer ciclo abierto (en el orden recibido); si no hay, el último según el orden. */
export function cicloObjetivo<T extends { nombre: string; activo: boolean; creadoEn?: Marca }>(cs: T[]): T | null {
  const abierto = cs.find((c) => c.activo);
  if (abierto) return abierto;
  const ordenados = ordenarCiclos(cs);
  return ordenados[ordenados.length - 1] ?? null;
}

/** Clave del documento de análisis IA (misma regla que las Cloud Functions). */
export function claveAnalisisIA(teamId: string, ciclo: string | null): string {
  return `${teamId}_${(ciclo || 'Todos').replace(/[^a-zA-Z0-9-]/g, '_')}`;
}

/** Cuántas respuestas son posteriores a la generación del análisis. */
export function respuestasNuevasDesde(rs: RespuestaCiclo[], generadoEn: Marca): number {
  const base = msDe(generadoEn);
  if (base === null) return 0;
  return rs.filter((r) => {
    const m = msDe(r.fecha);
    return m !== null && m > base;
  }).length;
}
