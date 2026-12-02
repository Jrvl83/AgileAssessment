import { describe, it, expect, vi } from 'vitest';

const callable = vi.fn(async () => ({ data: { respuestas: 3, planes: 1, analisis: 2, webhooks: 0, huerfanos: 0 } }));
const httpsCallable = vi.fn(() => callable);

vi.mock('../src/firebase-compat.js', () => ({
  db: {},
  auth: {},
  fns: { httpsCallable },
  firebase: { firestore: { FieldValue: {} } },
}));


describe('runSecurityMigration (cliente)', () => {
  it('llama a la CF con timeout de 540 s y devuelve los contadores', async () => {
    const { runSecurityMigration } = await import('../assets/admin-api.js');
    const res = await runSecurityMigration();
    expect(httpsCallable).toHaveBeenCalledWith('runSecurityMigration', { timeout: 540000 });
    expect(res).toEqual({ respuestas: 3, planes: 1, analisis: 2, webhooks: 0, huerfanos: 0 });
  });
});
