// Constantes legales y de plazos compartidas entre el front, las apps y las Cloud Functions.
import type { UsuarioDoc } from './tipos';

export const VERSION_TERMINOS = '2026-12-03';
export const VERSION_PRIVACIDAD = '2026-12-03';
export const VERSION_CONSENTIMIENTO_IA = '2026-12-03';

/**
 * Texto del consentimiento de IA que se acepta con VERSION_CONSENTIMIENTO_IA. La web y la app lo
 * muestran desde aquí: cambiar el texto exige subir la versión.
 */
export const CONSENTIMIENTO_IA = {
  titulo: 'Antes de activar la IA',
  puntos: [
    {
      etiqueta: 'Qué se envía',
      texto: 'las respuestas agregadas de cada equipo, sus comentarios y el contexto que escribas como coach.',
    },
    {
      etiqueta: 'A quién',
      texto: 'a Anthropic, proveedor del modelo Claude, que procesa el texto para generar el análisis.',
    },
    {
      etiqueta: 'Para qué',
      texto: 'únicamente para generar recomendaciones y el análisis del equipo que pides.',
    },
    {
      etiqueta: 'Entrenamiento',
      texto:
        'se indica en la política de privacidad que estos datos no se usan para entrenar modelos (pendiente de confirmar en dicha política).',
    },
  ],
  cierre: 'Al continuar aceptas este uso, versión {version}. Puedes desactivar la IA cuando quieras.',
} as const;

/** Frase de cierre del consentimiento con la versión vigente. */
export function cierreConsentimientoIA(): string {
  return CONSENTIMIENTO_IA.cierre.replace('{version}', VERSION_CONSENTIMIENTO_IA);
}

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
