import { describe, it, expect, vi } from 'vitest';
import { asegurarClaims } from '../src/lib/sesion.js';

const userCon = (first, second) => ({
  getIdTokenResult: vi.fn().mockResolvedValueOnce({ claims: first }).mockResolvedValueOnce({ claims: second }),
});

describe('asegurarClaims', () => {
  it('con orgId no llama a sincronizar', async () => {
    const user = userCon({ orgId: 'o1' });
    const sync = vi.fn();
    expect(await asegurarClaims(user, sync)).toEqual({ orgId: 'o1' });
    expect(sync).not.toHaveBeenCalled();
  });
  it('con superAdmin no llama a sincronizar', async () => {
    const user = userCon({ superAdmin: true });
    const sync = vi.fn();
    await asegurarClaims(user, sync);
    expect(sync).not.toHaveBeenCalled();
  });
  it('sin claims sincroniza y refresca el token', async () => {
    const user = userCon({}, { orgId: 'o2', rol: 'dueno' });
    const sync = vi.fn().mockResolvedValue({});
    expect(await asegurarClaims(user, sync)).toEqual({ orgId: 'o2', rol: 'dueno' });
    expect(sync).toHaveBeenCalledOnce();
    expect(user.getIdTokenResult).toHaveBeenLastCalledWith(true);
  });
  it('propaga failed-precondition', async () => {
    const user = userCon({});
    const err = Object.assign(new Error('Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.'), { code: 'failed-precondition' });
    await expect(asegurarClaims(user, vi.fn().mockRejectedValue(err))).rejects.toBe(err);
  });
});
