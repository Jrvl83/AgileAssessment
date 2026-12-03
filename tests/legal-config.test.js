import { test, expect } from 'vitest';
import legal from '../legal-config.cjs';

test('las versiones legales tienen formato AAAA-MM-DD', () => {
  for (const v of [legal.VERSION_TERMINOS, legal.VERSION_PRIVACIDAD, legal.VERSION_CONSENTIMIENTO_IA]) {
    expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
});

test('plazos', () => {
  expect(legal.DIAS_PRUEBA).toBe(14);
  expect(legal.DIAS_GRACIA).toBe(30);
  expect(legal.REAUTH_MAX_SEG).toBe(300);
  expect(legal.diasEnMs(2)).toBe(2 * 24 * 60 * 60 * 1000);
});

test('topeIAPorDefecto según estado', () => {
  expect(legal.topeIAPorDefecto('prueba')).toBe(10);
  expect(legal.topeIAPorDefecto('activa')).toBe(100);
  expect(legal.topeIAPorDefecto('vencida')).toBe(0);
});
