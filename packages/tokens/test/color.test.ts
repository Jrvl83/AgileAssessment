import { describe, expect, test } from 'vitest';
import { BRAND_NAME, MADE_WITH, color, contrast, isHex, mix } from '../src/index';

describe('API del paquete', () => {
  test('marca', () => {
    expect(BRAND_NAME).toBe('AgileLabs');
    expect(MADE_WITH).toBe('Hecho con AgileLabs');
  });
  test('light y dark tienen las mismas claves', () => {
    expect(Object.keys(color.dark)).toEqual(Object.keys(color.light));
  });
  test('isHex es un type guard', () => {
    const v: unknown = '#C2441E';
    if (isHex(v)) expect(v.length).toBe(7);
    else throw new Error('debía ser hex');
  });
  test('mix a medio camino entre negro y blanco', () => {
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });
  test('contraste negro/blanco = 21', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });
});
