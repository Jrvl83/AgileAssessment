// El puerto real pasa opciones por callable: el análisis con IA necesita más que los 70 s por defecto.
const mockHttpsCallable = jest.fn<() => Promise<{ data: string }>, [unknown, string, unknown]>(() => async () => ({ data: 'ok' }));
jest.mock('firebase/functions', () => ({
  httpsCallable: (fns: unknown, nombre: string, opciones?: unknown) => mockHttpsCallable(fns, nombre, opciones),
}));
jest.mock('../../src/config/firebase', () => ({ obtenerFirebase: () => ({ fns: 'fns', db: 'db' }) }));

import { puertoDatos } from '../../src/data/puertoDatos';

describe('puertoDatos.llamar', () => {
  it('analyzeTeamWithClaude usa un timeout de 300 s', async () => {
    await expect(puertoDatos.llamar('analyzeTeamWithClaude', { teamId: 't1' })).resolves.toBe('ok');
    expect(mockHttpsCallable).toHaveBeenLastCalledWith('fns', 'analyzeTeamWithClaude', { timeout: 300000 });
  });

  it('los demás callables usan las opciones por defecto', async () => {
    await puertoDatos.llamar('activarIA', { activar: true });
    expect(mockHttpsCallable).toHaveBeenLastCalledWith('fns', 'activarIA', undefined);
  });
});
