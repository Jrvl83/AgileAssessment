// Marca AgileLabs y color de acción del coach (branding por workspace).
import { color } from './tokens.js';
import { contrast, isHex, mix } from './color.js';
import { currentTheme, onThemeChange } from './theme.js';

export const BRAND_NAME = 'AgileLabs';
export const MADE_WITH = `Hecho con ${BRAND_NAME}`;

// Azules por defecto del sistema anterior: guardados así cuentan como "sin configurar".
const LEGACY_DEFAULTS = ['#1a4fd6', '#1a56db'];

/** Logo provisional: 4 barras (niveles), la última en coral. */
export function logoSvg({ size = 32, inverted = false, themed = false } = {}) {
  // themed: colores por variables CSS, se invierte solo en modo oscuro (para usar dentro de la web).
  const bg = themed ? 'var(--al-ink)' : inverted ? color.light.paper : color.light.ink;
  const bar = themed ? 'var(--al-paper)' : inverted ? color.light.ink : color.light.paper;
  const last = themed ? 'var(--al-action)' : inverted ? color.light.action : '#E8693F';
  const bars = [
    [9.5, 27, 8, bar],
    [17.5, 22, 13, bar],
    [25.5, 17, 18, bar],
    [33.5, 11, 24, last],
  ]
    .map(([x, y, h, f]) => `<rect x="${x}" y="${y}" width="5" height="${h}" rx="1.5" fill="${f}"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">` +
    `<rect width="48" height="48" rx="12" fill="${bg}"/>${bars}</svg>`
  );
}

export function resolveAccent(colorAcento) {
  if (!isHex(colorAcento)) return null;
  return LEGACY_DEFAULTS.includes(colorAcento.toLowerCase()) ? null : colorAcento;
}

function textOn(bg) {
  return contrast(bg, '#FFFFFF') >= contrast(bg, color.light.ink) ? '#FFFFFF' : color.light.ink;
}

export function accentFor(theme, colorAcento) {
  const acc = resolveAccent(colorAcento);
  if (!acc) return { action: color[theme].action, onAction: color[theme].onAction };
  let action = acc;
  if (theme === 'dark') {
    for (let t = 0.05; contrast(action, color.dark.card) < 3 && t <= 1; t += 0.05) {
      action = mix(acc, '#FFFFFF', t);
    }
  }
  return { action, onAction: textOn(action) };
}

/** Aplica el color del coach a la página y lo reaplica al cambiar de tema. Devuelve la desuscripción. */
export function applyAccent(colorAcento) {
  const root = document.documentElement;
  const set = (theme) => {
    if (!resolveAccent(colorAcento)) {
      root.style.removeProperty('--al-action');
      root.style.removeProperty('--al-on-action');
      return;
    }
    const { action, onAction } = accentFor(theme, colorAcento);
    root.style.setProperty('--al-action', action);
    root.style.setProperty('--al-on-action', onAction);
  };
  set(currentTheme());
  const off = onThemeChange(set);
  // Al imprimir se usa el acento claro (la hoja de impresión fuerza la paleta clara).
  const before = () => set('light');
  const after = () => set(currentTheme());
  window.addEventListener('beforeprint', before);
  window.addEventListener('afterprint', after);
  return () => {
    off();
    window.removeEventListener('beforeprint', before);
    window.removeEventListener('afterprint', after);
  };
}
