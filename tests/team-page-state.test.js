import { describe, it, expect } from 'vitest';
import { teamPageView } from '../src/lib/team-page-state.js';

const ciclo = { id: 'c2', nombre: 'Q2' };
const pub = { cicloId: 'c1', avgTotal: 60 };
function ficha({ cicloAbierto = null, equipoActivo = true, publicado = null } = {}) {
  return { teamId: 'teamA', encuesta: { cicloAbierto, anonymityMode: 'nominal', equipoActivo }, publicado };
}

describe('teamPageView', () => {
  it('sin ficha → invalid', () => {
    expect(teamPageView({ portal: null, answered: false })).toBe('invalid');
  });
  it('equipo inactivo → inactive', () => {
    expect(teamPageView({ portal: ficha({ cicloAbierto: ciclo, equipoActivo: false }), answered: false })).toBe('inactive');
  });
  it('ciclo abierto y no respondió → survey', () => {
    expect(teamPageView({ portal: ficha({ cicloAbierto: ciclo, publicado: pub }), answered: false })).toBe('survey');
  });
  it('ciclo abierto y ya respondió → thanks', () => {
    expect(teamPageView({ portal: ficha({ cicloAbierto: ciclo }), answered: true })).toBe('thanks');
  });
  it('ciclo abierto ya respondido y publicado ese mismo ciclo → results', () => {
    const pubC2 = { cicloId: 'c2', avgTotal: 70 };
    expect(teamPageView({ portal: ficha({ cicloAbierto: ciclo, publicado: pubC2 }), answered: true })).toBe('results');
  });
  it('ciclo abierto ya respondido con publicado de otro ciclo → thanks', () => {
    expect(teamPageView({ portal: ficha({ cicloAbierto: ciclo, publicado: pub }), answered: true })).toBe('thanks');
  });
  it('sin ciclo abierto y con publicado → results', () => {
    expect(teamPageView({ portal: ficha({ publicado: pub }), answered: false })).toBe('results');
  });
  it('sin ciclo abierto ni publicado → none', () => {
    expect(teamPageView({ portal: ficha(), answered: true })).toBe('none');
  });
  it('ficha sin encuesta → inactive (no rompe)', () => {
    expect(teamPageView({ portal: { teamId: 'x' }, answered: false })).toBe('inactive');
  });
});
