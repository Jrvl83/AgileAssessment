// Constantes legales y de plazos compartidas entre el front, las apps y las Cloud Functions.
import type { UsuarioDoc } from './tipos';

export const VERSION_TERMINOS = '2026-12-03';
export const VERSION_PRIVACIDAD = '2026-12-03';
export const VERSION_CONSENTIMIENTO_IA = '2026-12-03';

// Marcador: rellenar con el email real antes de publicar.
export const EMAIL_SOPORTE = 'soporte@pendiente.invalid';

export const DIAS_PRUEBA = 14;
export const DIAS_GRACIA = 30;
export const REAUTH_MAX_SEG = 300;

export const IA_MENSUAL_DEFECTO: Record<string, number> = { prueba: 10, activa: 100 };

export function diasEnMs(d: number): number {
  return d * 24 * 60 * 60 * 1000;
}

export function topeIAPorDefecto(estado: string): number {
  return IA_MENSUAL_DEFECTO[estado] ?? 0;
}

// ¿Aceptó el usuario las versiones vigentes de términos y privacidad?
export function legalesVigentes(usuario?: UsuarioDoc | null): boolean {
  const a = usuario && usuario.aceptaciones;
  return (
    !!a &&
    !!a.terminos &&
    !!a.privacidad &&
    a.terminos.version === VERSION_TERMINOS &&
    a.privacidad.version === VERSION_PRIVACIDAD
  );
}
