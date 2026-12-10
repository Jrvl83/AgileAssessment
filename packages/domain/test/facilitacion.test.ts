import { describe, it, expect } from 'vitest';
import { preguntasCoaching, pasosFacilitacion } from '../src/facilitacion';
import { COACHING_QUESTIONS, DIMS } from '../src/cuestionario';

describe('pasosFacilitacion', () => {
  it('sin IA: portada, 6 dimensiones y cierre', () => {
    const p = pasosFacilitacion(null);
    expect(p).toHaveLength(8);
    expect(p[0]).toEqual({ tipo: 'portada' });
    expect(p[7]).toEqual({ tipo: 'cierre' });
    expect(p.slice(1, 7)).toEqual(DIMS.map((d) => ({ tipo: 'dimension', dimKey: d.key })));
  });
  it('con narrativa y foco: 10 pasos en orden', () => {
    const p = pasosFacilitacion({ narrativa: 'x', focusSesion: [{ dimension: 'eventos', razon: 'r', prioridad: 1 }] });
    expect(p).toHaveLength(10);
    expect(p[1]).toEqual({ tipo: 'ia-narrativa' });
    expect(p[8]).toEqual({ tipo: 'ia-foco' });
    expect(p[9]).toEqual({ tipo: 'cierre' });
  });
  it('IA sin campos no agrega pasos', () => {
    expect(pasosFacilitacion({})).toHaveLength(8);
  });
  it('foco vacío o que no es lista y narrativa vacía no agregan pasos', () => {
    expect(pasosFacilitacion({ focusSesion: [] })).toHaveLength(8);
    expect(pasosFacilitacion({ focusSesion: { a: 1 } })).toHaveLength(8);
    expect(pasosFacilitacion({ narrativa: '' })).toHaveLength(8);
    expect(pasosFacilitacion({ narrativa: '   ' })).toHaveLength(8);
    expect(pasosFacilitacion({ narrativa: { texto: 'x' } })).toHaveLength(8);
  });
});

describe('preguntasCoaching', () => {
  const g = COACHING_QUESTIONS.eventos!;
  it('umbrales 33 / 66', () => {
    expect(preguntasCoaching('eventos', 33)).toEqual(g[0]);
    expect(preguntasCoaching('eventos', 34)).toEqual(g[1]);
    expect(preguntasCoaching('eventos', 66)).toEqual(g[1]);
    expect(preguntasCoaching('eventos', 67)).toEqual(g[2]);
  });
  it('clave desconocida: vacío', () => {
    expect(preguntasCoaching('nope', 50)).toEqual([]);
  });
  it('toda dimensión tiene preguntas', () => {
    for (const d of DIMS) expect(preguntasCoaching(d.key, 50).length).toBeGreaterThan(0);
  });
});
