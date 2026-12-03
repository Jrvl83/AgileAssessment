import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import * as ui from '../src/lib/suscripcion-ui.js';

const require = createRequire(import.meta.url);
const srv = require('../functions/lib/suscripcion.js');

const NOW = 1_700_000_000_000;
const org = (estado, venceEn) => ({ suscripcion: { estado, venceEn } });
const ts = (ms) => ({ toMillis: () => ms });

const casos = [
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

describe.each([['ui', ui], ['servidor', srv]])('estadoEfectivo (%s)', (_n, impl) => {
  it.each(casos)('%s', (_t, o, esperado) => {
    expect(impl.estadoEfectivo(o, NOW)).toBe(esperado);
  });
  it('esEscribible / esLegible', () => {
    for (const e of ['activa', 'prueba', 'vencida', 'suspendida', 'x']) {
      expect(impl.esEscribible(e)).toBe(e === 'activa' || e === 'prueba');
      expect(impl.esLegible(e)).toBe(e !== 'suspendida');
    }
  });
});

it('ui y servidor coinciden en toda la tabla', () => {
  for (const [, o] of casos) expect(ui.estadoEfectivo(o, NOW)).toBe(srv.estadoEfectivo(o, NOW));
});
