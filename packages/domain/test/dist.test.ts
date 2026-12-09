import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import golden from './fixtures/golden.json';

// Prueba el artefacto que se copia a functions/domain (dist/index.cjs). El script "test" compila antes.
const ruta = fileURLToPath(new URL('../dist/index.cjs', import.meta.url));
const requerido = process.env.CI === 'true';

type Caso = { args: unknown[]; out: unknown };
const G = golden as unknown as { constants: Record<string, unknown> } & Record<string, Caso[]>;

describe.skipIf(!existsSync(ruta) && !requerido)('dist/index.cjs (lo que se publica en functions)', () => {
  const cjs = createRequire(import.meta.url)(ruta) as Record<string, unknown>;
  it('existe', () => expect(existsSync(ruta)).toBe(true));
  it.each(['SECTIONS', 'LEVELS', 'DIMS', 'RECS', 'RECS_ROLE', 'CROSS_PATTERNS', 'DIM_COLORS', 'COACHING_QUESTIONS', 'HEALTH_QUESTIONS', 'FAST_COMPLETION_SECONDS'])(
    'constante %s', (n) => expect(cjs[n]).toStrictEqual(G.constants[n]));
  it.each(['calcResults', 'buildResponseDoc', 'detectPatterns', 'getLevel', 'getRec', 'getContextNote', 'legalesVigentes'])(
    'casos dorados de %s', (nombre) => {
      const casos = G[nombre] as Caso[];
      expect(casos.length).toBeGreaterThan(0);
      casos.forEach((c, i) => {
        expect((cjs[nombre] as (...a: unknown[]) => unknown)(...c.args), `${nombre}#${i}`).toStrictEqual(c.out);
      });
    });
});
