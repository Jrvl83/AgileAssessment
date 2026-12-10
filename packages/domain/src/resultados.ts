// Estadísticas de resultados de un equipo: una sola fuente para app, web y servidor.
// Funciones puras sobre listas de respuestas ya filtradas (por equipo, ciclo, rol…).
import { DIMS, SECTIONS, getLevel } from './cuestionario';
import type { Dimension, Nivel } from './tipos';
import type { RespuestaCiclo } from './ciclos';

export interface RespuestaEquipo extends RespuestaCiclo {
  id?: string;
  equipoId?: string;
  rol?: string;
  scoreTotalPct?: number;
  answers?: Record<string, number>;
  comments?: Record<string, string>;
  [k: string]: unknown;
}

export type Alineacion = 'Alta' | 'Media' | 'Baja';

export interface Dispersion {
  sd: number;
  min: number;
  max: number;
  alineacion: Alineacion;
}

/** Desviación estándar de porcentajes; alineación Alta (<15), Media (<25) o Baja. */
export function calcDispersion(pcts: number[]): Dispersion | null {
  if (pcts.length < 2) return null;
  const media = pcts.reduce((a, b) => a + b, 0) / pcts.length;
  const sd = Math.round(Math.sqrt(pcts.reduce((a, b) => a + Math.pow(b - media, 2), 0) / pcts.length));
  const alineacion: Alineacion = sd < 15 ? 'Alta' : sd < 25 ? 'Media' : 'Baja';
  return { sd, min: Math.min(...pcts), max: Math.max(...pcts), alineacion };
}

function num(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

export interface EstadisticasEquipo {
  count: number;
  avgTotal: number;
  avgDims: Record<string, { score: number; pct: number }>;
  level: Nivel;
  dispersion: Record<string, Dispersion | null>;
  porRol: Record<string, number>;
  rolMayoritario: string | null;
}

/** Rol con más respuestas (sin contar "Otro"); null si no hay o hay empate en el primer lugar. */
export function rolMayoritario(rs: RespuestaEquipo[]): string | null {
  const conteo: Record<string, number> = {};
  rs.forEach((r) => {
    if (r.rol && r.rol !== 'Otro') conteo[r.rol] = (conteo[r.rol] || 0) + 1;
  });
  const entradas = Object.entries(conteo).sort((a, b) => b[1] - a[1]);
  const [primero, segundo] = entradas;
  if (!primero || (segundo && primero[1] === segundo[1])) return null;
  return primero[0];
}

export function estadisticasEquipo(rs: RespuestaEquipo[], dims: Dimension[] = DIMS): EstadisticasEquipo | null {
  if (!rs.length) return null;
  const n = rs.length;
  const avgTotal = Math.round(rs.reduce((a, r) => a + (r.scoreTotalPct || 0), 0) / n);
  const avgDims: EstadisticasEquipo['avgDims'] = {};
  const dispersion: EstadisticasEquipo['dispersion'] = {};
  dims.forEach((d) => {
    const avg = rs.reduce((a, r) => a + num(r[d.storeKey]), 0) / n;
    avgDims[d.key] = { score: +avg.toFixed(1), pct: Math.round((avg / d.max) * 100) };
    dispersion[d.key] = calcDispersion(rs.map((r) => Math.round((num(r[d.storeKey]) / d.max) * 100)));
  });
  dispersion.overall = calcDispersion(rs.map((r) => r.scoreTotalPct || 0));
  const porRol: Record<string, number> = {};
  rs.forEach((r) => {
    if (r.rol) porRol[r.rol] = (porRol[r.rol] || 0) + 1;
  });
  return { count: n, avgTotal, avgDims, level: getLevel(avgTotal), dispersion, porRol, rolMayoritario: rolMayoritario(rs) };
}

export interface Brecha {
  dimKey: string;
  dimLabel: string;
  roleHigh: string;
  pctHigh: number;
  roleLow: string;
  pctLow: number;
  diff: number;
}

/** Brechas de percepción entre roles por dimensión, de mayor a menor diferencia. */
export function brechasEntreRoles(
  rs: RespuestaEquipo[],
  opts: { umbral?: number; minPorRol?: number } = {},
): Brecha[] {
  const umbral = opts.umbral ?? 25;
  const minPorRol = opts.minPorRol ?? 3;
  const grupos: Record<string, RespuestaEquipo[]> = {};
  rs.forEach((r) => {
    if (!r.rol) return;
    (grupos[r.rol] ||= []).push(r);
  });
  const validos = Object.entries(grupos).filter(([, g]) => g.length >= minPorRol);
  if (validos.length < 2) return [];
  const brechas: Brecha[] = [];
  DIMS.forEach((d) => {
    const porRol = validos.map(([rol, g]) => ({
      rol,
      pct: Math.round((g.reduce((a, r) => a + num(r[d.storeKey]), 0) / g.length / d.max) * 100),
    }));
    const maxPct = Math.max(...porRol.map((x) => x.pct));
    const minPct = Math.min(...porRol.map((x) => x.pct));
    const diff = maxPct - minPct;
    if (diff >= umbral) {
      brechas.push({
        dimKey: d.key,
        dimLabel: d.label,
        roleHigh: porRol.find((x) => x.pct === maxPct)!.rol,
        pctHigh: maxPct,
        roleLow: porRol.find((x) => x.pct === minPct)!.rol,
        pctLow: minPct,
        diff,
      });
    }
  });
  return brechas.sort((a, b) => b.diff - a.diff);
}

/** Respuestas concentradas en ambos extremos (0 y 3); cada extremo ≥20% y juntos ≥50%. */
export function estaPolarizada(counts: [number, number, number, number]): boolean {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total < 3) return false;
  return counts[0] / total >= 0.2 && counts[3] / total >= 0.2 && (counts[0] + counts[3]) / total >= 0.5;
}

export interface PreguntaPolarizada {
  clave: string;
  secId: string;
  indice: number;
  texto: string;
}

export function preguntasPolarizadas(rs: RespuestaEquipo[]): PreguntaPolarizada[] {
  const salida: PreguntaPolarizada[] = [];
  SECTIONS.forEach((sec) => {
    sec.questions.forEach((q, indice) => {
      const clave = `${sec.id}_${indice}`;
      const counts: [number, number, number, number] = [0, 0, 0, 0];
      rs.forEach((r) => {
        const v = r.answers?.[clave];
        if (v === 0 || v === 1 || v === 2 || v === 3) counts[v]++;
      });
      if (estaPolarizada(counts)) salida.push({ clave, secId: sec.id, indice, texto: q.text });
    });
  });
  return salida;
}

export interface GrupoComentarios {
  secId: string;
  secTitle: string;
  comentarios: { texto: string; rol: string }[];
}

export function comentariosPorSeccion(rs: RespuestaEquipo[]): GrupoComentarios[] {
  return SECTIONS.map((sec) => ({
    secId: sec.id,
    secTitle: sec.title,
    comentarios: rs
      .map((r) => ({ texto: (r.comments?.[sec.id] || '').trim(), rol: r.rol || '' }))
      .filter((c) => c.texto.length > 0),
  })).filter((g) => g.comentarios.length > 0);
}

export interface Agregado {
  participantes: number;
  avgTotal: number;
  level: string;
  avgDims: Record<string, { score: number; pct: number }>;
  dims: { key: string; label: string; max: number }[];
  radarValues: number[];
  radarLabels: string[];
}

/** Agregado que se publica al equipo (mismo resultado que el servidor). */
export function agregarParaPublicar(rs: RespuestaEquipo[], dims: Dimension[] = DIMS): Agregado | null {
  const e = estadisticasEquipo(rs, dims);
  if (!e) return null;
  return {
    participantes: e.count,
    avgTotal: e.avgTotal,
    level: e.level.label,
    avgDims: e.avgDims,
    dims: dims.map((d) => ({ key: d.key, label: d.label, max: d.max })),
    radarValues: dims.map((d) => e.avgDims[d.key]!.pct),
    radarLabels: dims.map((d) => d.label),
  };
}
