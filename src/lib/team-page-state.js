// Qué muestra la página del equipo (/e/<token>) según su ficha pública.
// Ver la tabla de Metas en docs/superpowers/specs/2026-12-02-publicar-al-equipo-design.md.

/**
 * @param {{ portal: object|null, answered: boolean }} args
 * @returns {'invalid'|'inactive'|'survey'|'thanks'|'results'|'none'}
 */
export function teamPageView({ portal, answered }) {
  if (!portal) return 'invalid';
  const encuesta = portal.encuesta || {};
  if (!encuesta.equipoActivo) return 'inactive';
  if (encuesta.cicloAbierto) {
    if (!answered) return 'survey';
    // Ya respondió y el coach publicó este mismo ciclo: se ve el resultado.
    return portal.publicado?.cicloId === encuesta.cicloAbierto.id ? 'results' : 'thanks';
  }
  if (portal.publicado) return 'results';
  return 'none';
}
