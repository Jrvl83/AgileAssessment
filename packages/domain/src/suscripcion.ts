// Réplica de functions/lib/suscripcion.js (CommonJS, usa firebase-admin) sin dependencias de navegador.
export type EstadoSuscripcion = 'activa' | 'prueba' | 'vencida' | 'suspendida';

const ESTADOS: readonly string[] = ['activa', 'prueba', 'vencida', 'suspendida'];

interface OrgConSuscripcion {
  suscripcion?: { estado?: string; venceEn?: unknown } | null;
}

function aMillis(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  const t = v as { toMillis?: () => number };
  if (typeof t.toMillis === 'function') return t.toMillis();
  return null;
}

export function estadoEfectivo(org: OrgConSuscripcion | null | undefined, nowMs: number): EstadoSuscripcion {
  const s = org && org.suscripcion;
  if (!s) return 'suspendida';
  if (s.estado === 'suspendida') return 'suspendida';
  const vence = aMillis(s.venceEn);
  if (vence != null && vence <= nowMs) return 'vencida';
  return s.estado !== undefined && ESTADOS.includes(s.estado) ? (s.estado as EstadoSuscripcion) : 'suspendida';
}

export const esEscribible = (estado: string): boolean => estado === 'activa' || estado === 'prueba';
export const esLegible = (estado: string): boolean => estado !== 'suspendida';
