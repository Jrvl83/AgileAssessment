import { BRAND_NAME, MADE_WITH, logoSvg, resolveAccent, accentFor } from '../shared/brand.js';
import { contrast } from '../shared/color.js';

describe('marca', () => {
  test('nombre y pie', () => {
    expect(BRAND_NAME).toBe('AgileLabs');
    expect(MADE_WITH).toBe('Hecho con AgileLabs');
  });

  test('logo: fondo + 4 barras, la última coral', () => {
    const svg = logoSvg();
    expect(svg.match(/<rect/g)).toHaveLength(5);
    expect(svg).toContain('#E8693F');
    expect(logoSvg({ inverted: true })).toContain('#C2441E');
  });
});

describe('resolveAccent', () => {
  test.each(['azul', '#12', null, undefined, 42, '#1A4FD6', '#1a56db', ''])('%s → null', (v) => {
    expect(resolveAccent(v)).toBeNull();
  });
  test('color válido se conserva', () => {
    expect(resolveAccent('#0a7cff')).toBe('#0a7cff');
  });
});

describe('accentFor', () => {
  test('sin acento: tokens de marca', () => {
    expect(accentFor('light', null)).toEqual({ action: '#C2441E', onAction: '#FFFFFF' });
    expect(accentFor('dark', 'azul')).toEqual({ action: '#F08A63', onAction: '#15171F' });
  });
  test('acento muy claro lleva texto oscuro', () => {
    expect(accentFor('light', '#FFFF00').onAction).toBe('#15171F');
  });
  test('acento oscuro en modo oscuro se aclara hasta 3:1 contra la tarjeta', () => {
    const { action, onAction } = accentFor('dark', '#1a1a6e');
    expect(contrast(action, '#1E2029')).toBeGreaterThanOrEqual(3);
    expect(contrast(action, onAction)).toBeGreaterThanOrEqual(4.5);
  });
});

test('public/favicon.svg coincide con el logo', async () => {
  const { readFileSync } = await import('fs');
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8').trim();
  expect(svg).toBe(logoSvg({ size: 48 }));
});

test('logo con tema usa variables y se invierte en oscuro', () => {
  const svg = logoSvg({ themed: true });
  expect(svg).toContain('fill="var(--al-ink)"');
  expect(svg).toContain('fill="var(--al-paper)"');
  expect(svg).toContain('fill="var(--al-action)"');
});
