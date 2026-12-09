import { describe, it, expect } from 'vitest';
import * as ui from '../src/suscripcion';

const NOW = 1_700_000_000_000;
const org = (estado: string, venceEn: unknown) => ({ suscripcion: { estado, venceEn } });
const ts = (ms: number) => ({ toMillis: () => ms });

const casos: [string, Parameters<typeof ui.estadoEfectivo>[0], string][] = [
  ['null org', null, 'suspendida'],
  ['org sin suscripcion', {}, 'suspendida'],
  ['suspendida sin vencer', org('suspendida', null), 'suspendida'],
  ['suspendida con vencimiento pasado', org('suspendida', NOW - 1), 'suspendida'],
  ['prueba vencida', org('prueba', NOW - 1), 'vencida'],
  ['prueba vence justo ahora', org('prueba', NOW), 'vencida'],
  ['prueba futura', org('prueba', NOW + 1), 'prueba'],
  ['activa sin vencimiento', org('activa', null), 'activa'],
  ['activa futura', org('activa', NOW + 1000), 'activa'],
  ['activa vencimiento Timestamp pasado', org('activa', ts(NOW - 5)), 'vencida'],
  ['activa vencimiento Timestamp futuro', org('activa', ts(NOW + 5)), 'activa'],
  ['vencida guardada', org('vencida', null), 'vencida'],
  ['estado desconocido', org('rara', null), 'suspendida'],
  ['venceEn no interpretable', org('activa', 'x'), 'activa'],
];

describe('estadoEfectivo', () => {
  it.each(casos)('%s', (_t, o, esperado) => {
    expect(ui.estadoEfectivo(o, NOW)).toBe(esperado);
  });
  it('esEscribible / esLegible', () => {
    for (const e of ['activa', 'prueba', 'vencida', 'suspendida', 'x']) {
      expect(ui.esEscribible(e)).toBe(e === 'activa' || e === 'prueba');
      expect(ui.esLegible(e)).toBe(e !== 'suspendida');
    }
  });
});
