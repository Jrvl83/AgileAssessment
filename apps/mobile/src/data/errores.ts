// Traduce errores de Firebase (Auth y callables) a errores de la app con mensajes en español.
// Puro: solo mira `code` y `message`, sin importar el SDK.
import { EMAIL_SOPORTE } from '@agilelabs/domain';

export type CodigoError =
  | 'credenciales'
  | 'cuenta-desactivada'
  | 'email-en-uso'
  | 'password-debil'
  | 'sin-red'
  | 'app-check'
  | 'precondicion'
  | 'permiso'
  | 'no-encontrado'
  | 'validacion'
  | 'consentimiento-ia'
  | 'cupo-ia'
  | 'sin-respuestas'
  | 'desconocido';

export class ErrorApp extends Error {
  readonly codigo: CodigoError;
  readonly mensaje: string;

  constructor(codigo: CodigoError, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorApp';
    this.codigo = codigo;
    this.mensaje = mensaje;
  }
}

export const MENSAJES = {
  credenciales: 'Email o contraseña incorrectos',
  cuentaDesactivada: `Esta cuenta está desactivada. Escríbenos a ${EMAIL_SOPORTE} si crees que es un error o quieres recuperarla.`,
  emailEnUso: 'Ya existe una cuenta con ese email. Inicia sesión o recupera tu contraseña.',
  passwordDebil: 'La contraseña es demasiado débil. Usa al menos 12 caracteres.',
  sinConexion: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
  permiso: 'No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa.',
  noEncontrado: 'No encontramos lo que buscas. Puede que ya no exista.',
  precondicionFirestore: 'No se pudo completar la operación. Actualiza e inténtalo de nuevo.',
  demasiadasPeticiones: 'Hay demasiadas peticiones. Espera un momento e inténtalo de nuevo.',
  sinRed: 'No hay conexión. Revisa tu internet e inténtalo de nuevo.',
  appCheck: 'No pudimos verificar tu sesión o la app. Cierra sesión y vuelve a intentarlo; si sigue, actualiza la app.',
  demasiadosIntentos: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  emailInvalido: 'El email no es válido.',
  sesionVencida: 'Tu sesión venció. Vuelve a iniciar sesión.',
  desconocido: 'Algo salió mal. Inténtalo de nuevo.',
} as const;

// Mensaje con que el framework firebase-functions rechaza un callable ANTES del handler: ID token
// de Auth inválido, token de App Check inválido o ausente (con enforceAppCheck). Las tres causas dan
// el mismo HttpsError (lib/common/providers/https.js), así que no se distinguen en el cliente: se
// reporta como 'app-check' con un mensaje que cubre ambas. Los handlers propios usan 'No autenticado.'.
const MENSAJE_APP_CHECK_SERVIDOR = 'Unauthenticated';

const CREDENCIALES = new Set([
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-login-credentials',
]);

function leer(e: unknown): { code: string; message: string } {
  if (e && typeof e === 'object') {
    const o = e as { code?: unknown; message?: unknown };
    return {
      code: typeof o.code === 'string' ? o.code : '',
      message: typeof o.message === 'string' ? o.message : '',
    };
  }
  return { code: '', message: '' };
}

// Códigos de callables: el SDK JS los prefija con 'functions/'; se aceptan también sin prefijo.
function codigoCallable(code: string): string {
  return code.startsWith('functions/') ? code.slice('functions/'.length) : code;
}

// `origen` 'cuenta' (Auth, callables y lecturas de sesión) conserva el texto histórico de sin red;
// 'datos' (por defecto: Firestore en vivo) usa el mensaje de sin conexión.
export function aErrorApp(e: unknown, origen: 'datos' | 'cuenta' = 'datos'): ErrorApp {
  if (e instanceof ErrorApp) return e;
  const { code, message } = leer(e);

  if (code === 'auth/user-disabled') return new ErrorApp('cuenta-desactivada', MENSAJES.cuentaDesactivada);
  if (CREDENCIALES.has(code)) return new ErrorApp('credenciales', MENSAJES.credenciales);
  if (code === 'auth/email-already-in-use') return new ErrorApp('email-en-uso', MENSAJES.emailEnUso);
  if (code === 'auth/weak-password') return new ErrorApp('password-debil', MENSAJES.passwordDebil);
  if (code === 'auth/network-request-failed') return new ErrorApp('sin-red', MENSAJES.sinRed);
  if (code === 'auth/too-many-requests') return new ErrorApp('desconocido', MENSAJES.demasiadosIntentos);
  if (code === 'auth/invalid-email') return new ErrorApp('desconocido', MENSAJES.emailInvalido);

  if (!code.startsWith('auth/')) {
    const c = codigoCallable(code);
    // Códigos de Firestore (sin prefijo).
    if (code === 'unavailable' && origen === 'datos') return new ErrorApp('sin-red', MENSAJES.sinConexion);
    if (code === 'permission-denied') return new ErrorApp('permiso', MENSAJES.permiso);
    if (code === 'not-found') return new ErrorApp('no-encontrado', MENSAJES.noEncontrado);
    if (code === 'resource-exhausted') return new ErrorApp('desconocido', MENSAJES.demasiadasPeticiones);
    if (code === 'failed-precondition' && (origen === 'datos' || !message)) return new ErrorApp('precondicion', MENSAJES.precondicionFirestore);
    if (c === 'unavailable' || c === 'deadline-exceeded') return new ErrorApp('sin-red', MENSAJES.sinRed);
    // Sin red el SDK JS de Functions no recibe respuesta (status 0) y lanza internal/'internal';
    // los errores internos del servidor traen su propio mensaje ('Error interno.').
    if (c === 'internal' && message === 'internal') return new ErrorApp('sin-red', MENSAJES.sinRed);
    if (c === 'failed-precondition' && message) return new ErrorApp('precondicion', message);
    if (c === 'unauthenticated') {
      return message === MENSAJE_APP_CHECK_SERVIDOR
        ? new ErrorApp('app-check', MENSAJES.appCheck)
        : new ErrorApp('desconocido', MENSAJES.sesionVencida);
    }
  }
  return new ErrorApp('desconocido', MENSAJES.desconocido);
}

/** Ejecuta una escritura de datos y rechaza con un ErrorApp en español (un ErrorApp pasa tal cual). */
export async function traducirDatos<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    throw aErrorApp(e, 'datos');
  }
}
