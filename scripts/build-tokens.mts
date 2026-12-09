// Genera shared/tokens.css a partir de packages/tokens (@agilelabs/tokens).
// Uso: npm run tokens
import { writeFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { resolve, dirname } from 'path';
import * as tokens from '@agilelabs/tokens';

type Tokens = typeof tokens;
type Modo = 'light' | 'dark';

const kebab = (s: string) => s.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase();

function colorVars(t: Tokens, mode: Modo): string[] {
  const lines = Object.entries(t.color[mode]).map(([k, v]) => `  --al-${kebab(k)}: ${v};`);
  t.levels[mode].forEach((v, i) => lines.push(`  --al-level-${i + 1}: ${v};`));
  t.series[mode].forEach((v, i) => lines.push(`  --al-series-${i + 1}: ${v};`));
  return lines;
}

export function renderCss(t: Tokens): string {
  const root = [
    ...colorVars(t, 'light'),
    `  --al-font-display: ${t.font.display};`,
    `  --al-font-body: ${t.font.body};`,
    ...Object.entries(t.type).flatMap(([k, [size, lh]]) => [
      `  --al-type-${kebab(k)}-size: ${size}px;`,
      `  --al-type-${kebab(k)}-line: ${lh}px;`,
    ]),
    ...t.space.map((v, i) => `  --al-space-${i + 1}: ${v}px;`),
    ...Object.entries(t.radius).map(([k, v]) => `  --al-radius-${kebab(k)}: ${v}px;`),
  ];
  return [
    '/* Generado por scripts/build-tokens.mjs desde shared/tokens.js — no editar a mano. */',
    ':root {',
    ...root,
    '}',
    '',
    '[data-theme="dark"] {',
    ...colorVars(t, 'dark'),
    '}',
    '',
    '/* Impresión y exports: siempre en claro. */',
    '@media print {',
    '  [data-theme="dark"] {',
    ...colorVars(t, 'light').map((l) => '  ' + l),
    '  }',
    '}',
    '',
  ].join('\n');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const here = dirname(fileURLToPath(import.meta.url));
  writeFileSync(resolve(here, '../shared/tokens.css'), renderCss(tokens));
  console.log('shared/tokens.css actualizado');
}
