// Operaciones de cuenta (mismo comportamiento que assets/admin-auth.js de la web).
// No importa Firebase: recibe un puerto (`PuertoFirebase`) para poder probarse con dobles.
// Todas las funciones lanzan `ErrorApp`.
import {
  asegurarClaims,
  asegurarVerificacion,
  VERSION_PRIVACIDAD,
  VERSION_TERMINOS,
  type ClaimsSesion,
  type DatosSesion,
  type UsuarioDoc,
} from '@agilelabs/domain';
import { aErrorApp, ErrorApp, MENSAJES } from './errores';

export const MENSAJE_RECUPERACION = 'Si existe una cuenta con ese email, te enviamos un enlace.';

export interface UsuarioAuth {
  uid: string;
  email: string | null;
  // Nombre del perfil de Auth (si lo tiene): se sugiere en "Completar registro".
  displayName?: string | null;
  emailVerified: boolean;
  getIdTokenResult(forzar?: boolean): Promise<{ claims: ClaimsSesion }>;
  getIdToken(forzar?: boolean): Promise<string>;
  reload(): Promise<void>;
}

// Lo mínimo que la capa de cuenta necesita de Firebase. Las operaciones sin usuario explícito
// actúan sobre el usuario actual de Auth.
export interface PuertoFirebase {
  iniciarSesion(email: string, password: string): Promise<void>;
  crearUsuario(email: string, password: string): Promise<void>;
  enviarVerificacion(): Promise<void>;
  enviarRecuperacion(email: string): Promise<void>;
  reautenticar(password: string): Promise<void>;
  cerrarSesion(): Promise<void>;
  usuarioActual(): UsuarioAuth | null;
  observarUsuario(cb: (u: UsuarioAuth | null) => void): () => void;
  llamar(nombre: string, datos?: unknown): Promise<unknown>;
  leerDoc(coleccion: string, id: string): Promise<Record<string, unknown> | null>;
}

export interface Cuenta {
  login(email: string, password: string): Promise<void>;
  registrar(d: { nombre: string; email: string; password: string }): Promise<void>;
  completarRegistro(nombre: string): Promise<void>;
  recuperarContrasena(email: string): Promise<string>;
  reenviarVerificacion(): Promise<void>;
  aceptarLegales(): Promise<void>;
  cerrarSesion(): Promise<void>;
  solicitarEliminacion(password: string): Promise<void>;
  observarUsuario(cb: (u: UsuarioAuth | null) => void): () => void;
  leerSesion(u: UsuarioAuth): Promise<DatosSesion>;
}

async function traducir<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    // Un error de configuración (p. ej. entorno no soportado) debe verse tal cual, no como "Algo salió mal".
    if (e instanceof Error && e.name === 'ErrorConfiguracion') throw e;
    throw aErrorApp(e, 'cuenta');
  }
}

function sinSesion(): ErrorApp {
  return new ErrorApp('desconocido', MENSAJES.sesionVencida);
}

export function crearCuenta(p: PuertoFirebase): Cuenta {
  async function completar(nombre: string): Promise<void> {
    await p.llamar('completarRegistro', {
      nombre,
      versionTerminos: VERSION_TERMINOS,
      versionPrivacidad: VERSION_PRIVACIDAD,
    });
    // Los claims los pone el servidor: refrescar el token para recibirlos.
    const u = p.usuarioActual();
    if (u) await u.getIdToken(true);
  }

  return {
    login: (email, password) => traducir(() => p.iniciarSesion(email.trim(), password)),

    registrar: ({ nombre, email, password }) =>
      traducir(async () => {
        await p.crearUsuario(email.trim(), password);
        try {
          await p.enviarVerificacion();
        } catch {
          // El reenvío se ofrece luego en la pantalla de verificación.
        }
        await completar(nombre);
      }),

    completarRegistro: (nombre) => traducir(() => completar(nombre)),

    // Respuesta siempre neutra: no revela si el email existe.
    recuperarContrasena: async (email) => {
      const e = email.trim();
      if (e) {
        try {
          await p.enviarRecuperacion(e);
        } catch {
          // user-not-found y similares se ocultan a propósito.
        }
      }
      return MENSAJE_RECUPERACION;
    },

    reenviarVerificacion: () => traducir(() => p.enviarVerificacion()),

    aceptarLegales: () =>
      traducir(async () => {
        await p.llamar('aceptarLegales', { versionTerminos: VERSION_TERMINOS, versionPrivacidad: VERSION_PRIVACIDAD });
      }),

    cerrarSesion: () => traducir(() => p.cerrarSesion()),

    // Reautentica, pide la eliminación (gracia de 30 días) y cierra la sesión.
    solicitarEliminacion: (password) =>
      traducir(async () => {
        const u = p.usuarioActual();
        if (!u || !u.email) throw sinSesion();
        await p.reautenticar(password);
        await u.getIdToken(true); // auth_time fresco para la comprobación del servidor
        await p.llamar('solicitarEliminacion');
        await p.cerrarSesion();
      }),

    observarUsuario: (cb) => p.observarUsuario(cb),

    // Datos de entrada para derivarSesion. Mismo orden que cargarSesion de la web.
    leerSesion: (u) =>
      traducir(async () => {
        const email = u.email ?? undefined;
        const usuarioDoc = (await p.leerDoc('usuarios', u.uid)) as UsuarioDoc | null;
        // Registro a medias: se evalúa antes de asegurar claims.
        if (!usuarioDoc || (!usuarioDoc.orgId && usuarioDoc.role !== 'super_admin')) {
          return { usuarioDoc, claims: {}, org: null, emailVerificado: u.emailVerified, email };
        }
        const c = await asegurarClaims(u, () => p.llamar('sincronizarSesion', undefined));
        const claims: DatosSesion['claims'] = {};
        if (typeof c.orgId === 'string') claims.orgId = c.orgId;
        if (c.superAdmin) claims.superAdmin = true;
        if (claims.superAdmin) return { usuarioDoc, claims, org: null, emailVerificado: true, email };

        const org = claims.orgId ? ((await p.leerDoc('organizaciones', claims.orgId)) as DatosSesion['org']) : null;
        let emailVerificado: boolean;
        try {
          emailVerificado = await asegurarVerificacion(u);
        } catch {
          emailVerificado = u.emailVerified;
        }
        return { usuarioDoc, claims, org, emailVerificado, email };
      }),
  };
}
