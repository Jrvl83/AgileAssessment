import { expiracionJwtMs } from '../../src/config/jwt';

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('expiracionJwtMs', () => {
  it('lee exp (segundos) del payload y lo devuelve en ms', () => {
    const token = `h.${b64url({ exp: 1_900_000_000, sub: 'app' })}.firma`;
    expect(expiracionJwtMs(token, 0)).toBe(1_900_000_000_000);
  });
  it('token ilegible → ahora + margen por defecto', () => {
    expect(expiracionJwtMs('basura', 1000)).toBe(1000 + 5 * 60 * 1000);
    expect(expiracionJwtMs('a.%%%.c', 1000)).toBe(1000 + 5 * 60 * 1000);
  });
});
