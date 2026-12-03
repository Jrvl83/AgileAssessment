import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { estadoEfectivo, esEscribible, esLegible, nuevaSuscripcion } = require('../functions/lib/suscripcion.js');

const NOW = 1_700_000_000_000;
const org = (estado, venceEn) => ({ suscripcion: { estado, venceEn } });

describe('suscripcion', () => {
  it('null org → suspendida', () => expect(estadoEfectivo(null, NOW)).toBe('suspendida'));
  it('suspendida gana aunque no venza', () => expect(estadoEfectivo(org('suspendida', null), NOW)).toBe('suspendida'));
  it('prueba vencida → vencida', () => expect(estadoEfectivo(org('prueba', NOW - 1), NOW)).toBe('vencida'));
  it('activa con venceEn futuro → activa', () => expect(estadoEfectivo(org('activa', NOW + 1000), NOW)).toBe('activa'));
  it('venceEn Timestamp-like', () => expect(estadoEfectivo(org('activa', { toMillis: () => NOW - 5 }), NOW)).toBe('vencida'));
  it('esEscribible/esLegible', () => {
    expect(['activa', 'prueba'].every(esEscribible)).toBe(true);
    expect(esEscribible('vencida')).toBe(false);
    expect(esLegible('vencida')).toBe(true);
    expect(esLegible('suspendida')).toBe(false);
  });
  it('nuevaSuscripcion valida', () => {
    expect(() => nuevaSuscripcion({ estado: 'x', por: 'u' })).toThrow('estado-invalido');
    expect(() => nuevaSuscripcion({ estado: 'prueba', por: 'u' })).toThrow('vence-requerido');
  });
  it('nuevaSuscripcion devuelve campos', () => {
    const s = nuevaSuscripcion({ estado: 'activa', por: 'u' });
    expect(s).toMatchObject({ estado: 'activa', venceEn: null, origen: 'manual', por: 'u' });
    expect(s.actualizadoEn).toBeDefined();
  });
  it('nuevaSuscripcion exige origen valido y por', () => {
    expect(() => nuevaSuscripcion({ estado: 'activa', origen: 'x', por: 'u' })).toThrow('origen-invalido');
    expect(() => nuevaSuscripcion({ estado: 'activa' })).toThrow('por-requerido');
    expect(() => nuevaSuscripcion({ estado: 'activa', por: '' })).toThrow('por-requerido');
  });
});
