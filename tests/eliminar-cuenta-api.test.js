import { vi, test, expect } from 'vitest';

const h = vi.hoisted(() => {
  const orden = [];
  const user = {
    email: 'ana@x.com',
    reauthenticateWithCredential: vi.fn(async () => { orden.push('reauth'); }),
    getIdToken: vi.fn(async () => { orden.push('token'); }),
  };
  return {
    orden, user,
    llamada: vi.fn(async () => { orden.push('callable'); return { data: { borrarEn: Date.UTC(2027, 0, 5, 12) } }; }),
    signOut: vi.fn(async () => { orden.push('signOut'); }),
  };
});
vi.mock('../src/firebase-compat.js', () => ({
  db: {},
  auth: { get currentUser() { return h.user; }, signOut: h.signOut },
  fns: { httpsCallable: vi.fn(() => h.llamada) },
  firebase: { auth: { EmailAuthProvider: { credential: (e, p) => ({ e, p }) } } },
}));

test('reautentica, refresca el token, llama a la callable, cierra sesión y deja el mensaje', async () => {
  const { solicitarEliminacionCuenta } = await import('../assets/admin-api.js');
  const { state } = await import('../assets/admin-state.js');
  await solicitarEliminacionCuenta('secreto');
  expect(h.user.reauthenticateWithCredential).toHaveBeenCalledWith({ e: 'ana@x.com', p: 'secreto' });
  expect(h.orden).toEqual(['reauth', 'token', 'callable', 'signOut']);
  expect(state.loginMessage).toBe('Tu cuenta se eliminará el 05/01/2027. Si cambias de opinión, escríbenos a soporte@pendiente.invalid antes de esa fecha.');
});
