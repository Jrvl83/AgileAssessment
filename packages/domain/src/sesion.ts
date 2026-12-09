// Lógica de sesión compartida entre la web y las apps. Sin dependencias de Firebase SDK.
import type { UsuarioDoc } from './tipos';
import { legalesVigentes } from './legal';
import { estadoEfectivo, esEscribible, type EstadoSuscripcion } from './suscripcion';

export interface ClaimsSesion {
  orgId?: string;
  superAdmin?: boolean;
  email_verified?: boolean;
  [k: string]: unknown;
}

export interface UsuarioConToken {
  emailVerified: boolean;
  getIdTokenResult(forzar?: boolean): Promise<{ claims: ClaimsSesion }>;
  getIdToken(forzar?: boolean): Promise<string>;
  reload(): Promise<void>;
}

// Garantiza que el token del usuario lleve los claims de organización.
// Si faltan (coach existente recién migrado), llama a sincronizarSesion y refresca el token.
// Los errores (p. ej. failed-precondition) se propagan para que el llamador muestre el mensaje.
export async function asegurarClaims(
  user: Pick<UsuarioConToken, 'getIdTokenResult'>,
  callSincronizar: () => Promise<unknown>,
): Promise<ClaimsSesion> {
  const r = await user.getIdTokenResult();
  if (r.claims.orgId || r.claims.superAdmin) return r.claims;
  await callSincronizar();
  const r2 = await user.getIdTokenResult(true);
  return r2.claims;
}

// Sincroniza la verificación de email con el token: tras verificar, el ID token conserva
// email_verified=false hasta refrescarlo, y las reglas/funciones leen el token.
export async function asegurarVerificacion(
  user: Pick<UsuarioConToken, 'reload' | 'emailVerified' | 'getIdTokenResult' | 'getIdToken'>,
): Promise<boolean> {
  await user.reload();
  if (user.emailVerified) {
    const r = await user.getIdTokenResult();
    if (r.claims.email_verified !== true) await user.getIdToken(true);
  }
  return !!user.emailVerified;
}

export interface DatosSesion {
  usuarioDoc: UsuarioDoc | null;
  claims: { orgId?: string; superAdmin?: boolean };
  org: { suscripcion?: { estado?: string; venceEn?: unknown } | null } | null;
  emailVerificado: boolean;
  // Email del usuario de Auth: respaldo del nombre antes que el del documento (como la web).
  email?: string;
}

export type EstadoSesion =
  | { tipo: 'registroIncompleto' }
  | { tipo: 'suspendida'; mensaje: 'Cuenta suspendida. Contacta al administrador.' }
  | { tipo: 'legalesPendientes' }
  | { tipo: 'sinVerificar' }
  | { tipo: 'lista'; nombre: string; esSuperAdmin: boolean; suscripcion: EstadoSuscripcion | null; soloLectura: boolean };

// Mismo orden de decisión que cargarSesion de la web.
export function derivarSesion(d: DatosSesion, ahoraMs: number): EstadoSesion {
  const doc = d.usuarioDoc;
  if (!doc || (!doc.orgId && doc.role !== 'super_admin')) return { tipo: 'registroIncompleto' };
  const esSuperAdmin = !!d.claims.superAdmin;
  let suscripcion: EstadoSuscripcion | null = null;
  if (!esSuperAdmin) {
    suscripcion = estadoEfectivo(d.org, ahoraMs);
    if (suscripcion === 'suspendida') {
      return { tipo: 'suspendida', mensaje: 'Cuenta suspendida. Contacta al administrador.' };
    }
    if (!legalesVigentes(doc)) return { tipo: 'legalesPendientes' };
    if (!d.emailVerificado) return { tipo: 'sinVerificar' };
  }
  const nombre =
    (typeof doc.nombre === 'string' && doc.nombre) || d.email || (typeof doc.email === 'string' ? doc.email : '');
  return {
    tipo: 'lista',
    nombre,
    esSuperAdmin,
    suscripcion,
    soloLectura: suscripcion !== null && !esEscribible(suscripcion),
  };
}
