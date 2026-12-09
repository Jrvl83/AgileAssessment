// Variables de color claras para documentos que se abren fuera de la app (impresión, exports HTML).
import { color, levels, series, font } from '@agilelabs/tokens';

const kebab = (s) => s.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase();

export function printRootCss() {
  const vars = [
    ...Object.entries(color.light).map(([k, v]) => `--al-${kebab(k)}:${v}`),
    ...levels.light.map((v, i) => `--al-level-${i + 1}:${v}`),
    ...series.light.map((v, i) => `--al-series-${i + 1}:${v}`),
    `--al-font-body:${font.body}`,
    `--al-font-display:${font.display}`,
  ];
  return `:root{${vars.join(';')}}`;
}
