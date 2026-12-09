import { describe, it, expect } from 'vitest';
import golden from './fixtures/golden.json';
import * as dom from '../src/index';
import * as legal from '../src/legal';

type Caso = { args: unknown[]; out: unknown };
type Fn = (...a: unknown[]) => unknown;
const G = golden as unknown as {
  constants: Record<string, unknown> & { legal: Record<string, unknown> };
  legalExports: string[];
} & Record<string, Caso[]>;
const d = dom as unknown as Record<string, unknown>;

describe('constantes idénticas al código original', () => {
  const nombres = [
    'SECTIONS', 'LEVELS', 'DIMS', 'RECS', 'RECS_ROLE', 'CROSS_PATTERNS', 'DIM_COLORS',
    'COACHING_QUESTIONS', 'HEALTH_QUESTIONS', 'FAST_COMPLETION_SECONDS',
  ];
  it.each(nombres)('%s', (n) => {
    expect(d[n]).toStrictEqual(G.constants[n]);
  });
  it('constantes legales', () => {
    for (const [k, v] of Object.entries(G.constants.legal)) {
      expect((legal as Record<string, unknown>)[k], k).toStrictEqual(v);
    }
  });
  it('exporta los mismos nombres legales que legal-config.cjs', () => {
    for (const k of G.legalExports) expect(typeof (legal as Record<string, unknown>)[k], k).not.toBe('undefined');
  });
});

describe.each([
  'calcResults', 'buildResponseDoc', 'detectPatterns', 'getLevel', 'getRec', 'getContextNote', 'legalesVigentes',
])('%s coincide con el fixture dorado', (nombre) => {
  const casos = G[nombre] as Caso[];
  it(`${casos.length} casos`, () => {
    expect(casos.length).toBeGreaterThan(0);
    casos.forEach((c, i) => {
      expect((d[nombre] as Fn)(...c.args), `${nombre}#${i}`).toStrictEqual(c.out);
    });
  });
});
