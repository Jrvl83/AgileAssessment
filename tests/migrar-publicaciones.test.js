// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';

const counts = { fichas: 1, publicados: 2, limpiadas: 1, planes: 3, huerfanas: 0, duplicadas: 0, errores: 0 };
const callable = vi.fn(async () => ({ data: counts }));
const httpsCallable = vi.fn(() => callable);

vi.mock('../src/firebase-compat.js', () => ({
  db: {},
  auth: {},
  fns: { httpsCallable },
  firebase: { firestore: { FieldValue: {} } },
}));

describe('migrarPublicaciones (cliente)', () => {
  it('llama a la CF con timeout de 540 s, devuelve los contadores y queda en window', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { migrarPublicaciones } = await import('../assets/admin-api.js');
    const res = await migrarPublicaciones();
    expect(httpsCallable).toHaveBeenCalledWith('migrarPublicaciones', { timeout: 540000 });
    expect(callable).toHaveBeenCalledTimes(1);
    expect(res).toEqual(counts);
    expect(window.migrarPublicaciones).toBe(migrarPublicaciones);
  });
});
