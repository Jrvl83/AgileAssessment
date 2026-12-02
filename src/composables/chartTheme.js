// Colores y estilos de Chart.js según el tema activo (tokens de shared/tokens.js).
import { onUnmounted } from 'vue';
import { color, series, font } from '../../shared/tokens.js';
import { currentTheme, onThemeChange } from '../../shared/theme.js';

export const MAX_SERIES = 6;
export const SERIES_POINT_STYLES = ['circle', 'rect', 'triangle', 'rectRot', 'star', 'crossRot'];

// Al imprimir, los gráficos se redibujan en claro aunque la página esté en oscuro.
let printing = false;
/** Animación de los gráficos: desactivada al imprimir (Chrome captura antes de que termine). */
export const chartAnimation = () => (printing ? false : { duration: 350 });
const activeTheme = () => (printing ? 'light' : currentTheme());

const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export function chartColors(theme = activeTheme()) {
  const c = color[theme];
  return {
    ink2: c.ink2,
    ink3: c.ink3,
    grid: c.line,
    card: c.card,
    dataLine: c.dataLine,
    dataFill: alpha(c.dataLine, 0.16),
    prev: c.prev,
    series: series[theme],
  };
}

export function seriesStyle(i, theme = activeTheme()) {
  const col = series[theme][i % MAX_SERIES];
  return {
    borderColor: col,
    backgroundColor: alpha(col, 0.1),
    pointStyle: SERIES_POINT_STYLES[i % MAX_SERIES],
    pointBackgroundColor: col,
    pointBorderColor: col,
  };
}

const SHORT_LABELS = { 'Product Backlog': 'Backlog', 'Exc. Técnica': 'Técnica', 'Orient. Cliente': 'Cliente' };
/** Nombre corto de una dimensión para radares pequeños (evita etiquetas cortadas). */
export const shortDimLabel = (label) => SHORT_LABELS[label] ?? label;

export const chartFont = (size = 11) => ({ size, family: font.body });

/** Escala radial 0–100 con colores del tema. */
export function radarScale(c = chartColors(), labelSize = 11) {
  return {
    min: 0,
    max: 100,
    ticks: { stepSize: 25, display: false, backdropColor: 'transparent' },
    grid: { color: c.grid },
    angleLines: { color: c.grid },
    pointLabels: { font: chartFont(labelSize), color: c.ink2, padding: 4 },
  };
}

/** Ejes cartesianos (y en %) con colores del tema. */
export function lineScales(c = chartColors()) {
  return {
    y: {
      min: 0,
      max: 100,
      ticks: { stepSize: 25, callback: (v) => v + '%', font: chartFont(11), color: c.ink3 },
      grid: { color: c.grid },
    },
    x: { ticks: { font: chartFont(11), color: c.ink3 }, grid: { display: false } },
  };
}

/** Vuelve a construir el gráfico cuando cambia el tema; se desuscribe al desmontar. */
export function useThemedChart(build) {
  const off = onThemeChange(() => build());
  const before = () => {
    printing = true;
    build();
  };
  const after = () => {
    printing = false;
    build();
  };
  window.addEventListener('beforeprint', before);
  window.addEventListener('afterprint', after);
  onUnmounted(() => {
    off();
    window.removeEventListener('beforeprint', before);
    window.removeEventListener('afterprint', after);
  });
}
