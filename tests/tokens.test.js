import { readFileSync } from 'fs';
import { resolve } from 'path';
import { contrast, isHex, mix } from '../shared/color.js';
import * as tokens from '../shared/tokens.js';
import { renderCss } from '../scripts/build-tokens.mjs';

const { color, levels, series } = tokens;

describe('color helpers', () => {
  test('contrast blanco/coral ≈ 5.07', () => {
    expect(contrast('#FFFFFF', '#C2441E')).toBeCloseTo(5.07, 2);
  });
  test('isHex solo acepta #RRGGBB', () => {
    expect(isHex('#12')).toBe(false);
    expect(isHex('azul')).toBe(false);
    expect(isHex(null)).toBe(false);
    expect(isHex('#1a4fd6')).toBe(true);
  });
  test('mix hacia blanco aclara', () => {
    expect(mix('#000000', '#FFFFFF', 1).toUpperCase()).toBe('#FFFFFF');
    expect(mix('#000000', '#FFFFFF', 0).toUpperCase()).toBe('#000000');
  });
});

describe.each(['light', 'dark'])('contrastes en modo %s', (mode) => {
  const c = color[mode];
  test.each([
    ['ink', 'paper'], ['ink', 'card'], ['ink2', 'card'], ['ink3', 'card'], ['ink3', 'paper'],
    ['onAction', 'action'], ['onActionSoft', 'actionSoft'], ['dataStrong', 'dataSoft'],
  ])('%s sobre %s ≥ 4.5', (fg, bg) => {
    expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
  });
  test('dataLine sobre card ≥ 3', () => {
    expect(contrast(c.dataLine, c.card)).toBeGreaterThanOrEqual(3);
  });
});

describe('escalas', () => {
  test('niveles exactos del spec', () => {
    expect(levels.light).toEqual(['#D3EDE8', '#8CCFC2', '#2F9C8B', '#0E5E54']);
    expect(levels.dark).toEqual(['#1F4D47', '#2E8576', '#4FB9A6', '#9FE3D6']);
  });
  test('paleta categórica de 6 sin coral', () => {
    expect(series.light).toEqual(['#00B894', '#6A4CE2', '#F2A600', '#257DE0', '#EE7FAC', '#008A17']);
    expect(series.dark).toEqual(['#00A888', '#9887EF', '#D28E05', '#338CED', '#E24D8B', '#0AAC23']);
    for (const m of ['light', 'dark']) {
      expect(series[m]).not.toContain(color.light.action);
      expect(series[m]).not.toContain(color.dark.action);
    }
  });
});

test('shared/tokens.css está sincronizado (si falla: npm run tokens)', () => {
  const css = readFileSync(resolve(__dirname, '../shared/tokens.css'), 'utf8');
  expect(css).toBe(renderCss(tokens));
});

test('printRootCss expone las variables claras', async () => {
  const { printRootCss } = await import('../shared/printCss.js');
  const css = printRootCss();
  expect(css.startsWith(':root{')).toBe(true);
  expect(css).toContain('--al-ink:#15171F');
  expect(css).toContain('--al-on-action-soft:#9A3417');
  expect(css).toContain('--al-level-4:#0E5E54');
});

test('al imprimir se conservan fondos (barras, medidores, chips)', () => {
  const css = readFileSync(resolve(__dirname, '../shared/base.css'), 'utf8');
  expect(css).toMatch(/@media print\s*\{[^}]*\*\s*\{[^}]*print-color-adjust:\s*exact/);
});
