import { vi, test, expect } from 'vitest';
import { asegurarVerificacion } from '../src/lib/verificacion.js';

function mkUser({ verificado, tokenVerificado }) {
  const u = {
    emailVerified: false,
    reload: vi.fn().mockImplementation(async () => { u.emailVerified = verificado; }),
    getIdTokenResult: vi.fn().mockResolvedValue({ claims: { email_verified: tokenVerificado } }),
    getIdToken: vi.fn().mockResolvedValue('t'),
  };
  return u;
}

test('verificado con token viejo: refresca el token una vez y devuelve true', async () => {
  const u = mkUser({ verificado: true, tokenVerificado: false });
  expect(await asegurarVerificacion(u)).toBe(true);
  expect(u.reload).toHaveBeenCalledTimes(1);
  expect(u.getIdToken).toHaveBeenCalledTimes(1);
  expect(u.getIdToken).toHaveBeenCalledWith(true);
});

test('verificado con token al día: no refresca', async () => {
  const u = mkUser({ verificado: true, tokenVerificado: true });
  expect(await asegurarVerificacion(u)).toBe(true);
  expect(u.getIdToken).not.toHaveBeenCalled();
});

test('sin verificar: no refresca y devuelve false', async () => {
  const u = mkUser({ verificado: false, tokenVerificado: false });
  expect(await asegurarVerificacion(u)).toBe(false);
  expect(u.getIdToken).not.toHaveBeenCalled();
});
