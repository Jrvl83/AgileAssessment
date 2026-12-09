// Lee `exp` (segundos) de un JWT y lo devuelve en milisegundos. El SDK JS de App Check necesita
// `expireTimeMillis` y el token nativo de @react-native-firebase solo trae el JWT.
export function expiracionJwtMs(token: string, ahoraMs: number, porDefectoMs = 5 * 60 * 1000): number {
  try {
    const parte = token.split('.')[1];
    if (!parte) return ahoraMs + porDefectoMs;
    const b64 = parte.replace(/-/g, '+').replace(/_/g, '/');
    const relleno = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(relleno)) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : ahoraMs + porDefectoMs;
  } catch {
    return ahoraMs + porDefectoMs;
  }
}
