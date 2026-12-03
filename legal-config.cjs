// Constantes legales y de plazos compartidas entre el front y las Cloud Functions
// (fuente única; scripts/copy-assessment-config.js la copia a functions/).
const VERSION_TERMINOS = '2026-12-03';
const VERSION_PRIVACIDAD = '2026-12-03';
const VERSION_CONSENTIMIENTO_IA = '2026-12-03';

// Marcador: rellenar con el email real antes de publicar.
const EMAIL_SOPORTE = 'soporte@pendiente.invalid';

const DIAS_PRUEBA = 14;
const DIAS_GRACIA = 30;
const REAUTH_MAX_SEG = 300;

const IA_MENSUAL_DEFECTO = { prueba: 10, activa: 100 };

function diasEnMs(d) {
  return d * 24 * 60 * 60 * 1000;
}

function topeIAPorDefecto(estado) {
  return IA_MENSUAL_DEFECTO[estado] ?? 0;
}

// ¿Aceptó el usuario las versiones vigentes de términos y privacidad?
function legalesVigentes(usuario) {
  const a = usuario && usuario.aceptaciones;
  return !!a && !!a.terminos && !!a.privacidad
    && a.terminos.version === VERSION_TERMINOS && a.privacidad.version === VERSION_PRIVACIDAD;
}

module.exports = {
  VERSION_TERMINOS,
  VERSION_PRIVACIDAD,
  VERSION_CONSENTIMIENTO_IA,
  EMAIL_SOPORTE,
  DIAS_PRUEBA,
  DIAS_GRACIA,
  REAUTH_MAX_SEG,
  IA_MENSUAL_DEFECTO,
  diasEnMs,
  topeIAPorDefecto,
  legalesVigentes,
};
