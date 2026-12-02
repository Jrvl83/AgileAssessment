// Configuración de Firebase App Check (reCAPTCHA Enterprise, puntuación invisible).
// La clave de sitio es pública por diseño; la restricción real son los dominios de la clave.
export const RECAPTCHA_SITE_KEY = '6LfFuD0uAAAAAJRs88Xh2Mf70O6t1xKG9jsm3b9x';

const DEBUG_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** En hosts locales reCAPTCHA no es válido: se usa el token de depuración de App Check. */
export function isDebugHost(hostname) {
  return DEBUG_HOSTS.has(hostname);
}
