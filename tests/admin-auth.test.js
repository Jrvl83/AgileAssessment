import { vi, test, expect, beforeEach, beforeAll, describe } from 'vitest';
import * as legal from '@agilelabs/domain';

let authCb;
const auth = {
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signOut: vi.fn().mockResolvedValue(),
  onAuthStateChanged: vi.fn((cb) => { authCb = cb; }),
};
let usuarioDoc;
let orgDoc = { exists: true, data: () => ({ suscripcion: { estado: 'prueba', venceEn: Date.now() + 1e9 } }) };
const db = {
  collection: (c) => ({
    doc: () => ({ get: async () => (c === 'usuarios' ? usuarioDoc : orgDoc) }),
  }),
};
const callables = {};
const fns = { httpsCallable: (n) => callables[n] || (callables[n] = vi.fn().mockResolvedValue({ data: {} })) };
vi.mock('../src/firebase-compat.js', () => ({ auth, db, fns, firebase: {} }));
vi.mock('../assets/admin-api.js', () => ({ fetchAllData: vi.fn().mockResolvedValue(), fetchUsers: vi.fn().mockResolvedValue() }));

let state;
let authMod;
beforeAll(async () => {
  vi.stubGlobal('document', { getElementById: () => null });
  ({ state } = await import('../assets/admin-state.js'));
  authMod = await import('../assets/admin-auth.js');
});

function fbUser(claims = { orgId: 'o1', rol: 'dueno' }) {
  return {
    uid: 'u1', email: 'a@x.com', displayName: 'Ana',
    getIdTokenResult: vi.fn().mockResolvedValue({ claims }),
    getIdToken: vi.fn().mockResolvedValue('t'),
    sendEmailVerification: vi.fn().mockResolvedValue(),
    emailVerified: true,
    reload: vi.fn().mockResolvedValue(),
  };
}
const vigentes = { terminos: { version: legal.VERSION_TERMINOS }, privacidad: { version: legal.VERSION_PRIVACIDAD } };

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(callables)) delete callables[k];
  orgDoc = { exists: true, data: () => ({ suscripcion: { estado: 'prueba', venceEn: Date.now() + 1e9 } }) };
  Object.assign(state, { vistaAuth: 'login', currentUser: null, completarRegistro: false, aceptarLegales: false, loginMessage: '' });
  authMod.initAuth();
});

describe('login', () => {
  test('cuenta desactivada muestra el mensaje con EMAIL_SOPORTE', async () => {
    auth.signInWithEmailAndPassword.mockRejectedValue({ code: 'auth/user-disabled' });
    await authMod.login('a@x.com', 'pw');
    expect(state.loginMessage).toBe(
      `Esta cuenta está desactivada. Escríbenos a ${legal.EMAIL_SOPORTE} si crees que es un error o quieres recuperarla.`);
  });
});

describe('initAuth sin organización', () => {
  test('usuarios inexistente con pendiente: llama a completarRegistro y no cierra sesión', async () => {
    usuarioDoc = { exists: false, data: () => undefined };
    auth.createUserWithEmailAndPassword.mockResolvedValue({ user: fbUser() });
    await authMod.registrar({ nombre: 'Ana', email: 'a@x.com', password: 'abcdefgh' });
    const u = fbUser({});
    u.getIdTokenResult.mockResolvedValueOnce({ claims: {} }).mockResolvedValue({ claims: { orgId: 'o1', rol: 'dueno' } });
    // tras completar, el doc ya existe con org
    callables.completarRegistro = vi.fn().mockImplementation(async () => {
      usuarioDoc = { exists: true, data: () => ({ orgId: 'o1', role: 'admin', nombre: 'Ana', aceptaciones: vigentes }) };
      return { data: { orgId: 'o1', rol: 'dueno' } };
    });
    await authCb(u);
    expect(callables.completarRegistro).toHaveBeenCalledWith({
      nombre: 'Ana', versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD });
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(state.currentUser.uid).toBe('u1');
  });

  test('sin pendiente: state.completarRegistro = true y no cierra sesión', async () => {
    usuarioDoc = { exists: false, data: () => undefined };
    await authCb(fbUser({}));
    expect(state.completarRegistro).toBe(true);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  test('usuarios existente sin orgId se comporta igual', async () => {
    usuarioDoc = { exists: true, data: () => ({ role: 'admin', email: 'a@x.com' }) };
    await authCb(fbUser({}));
    expect(state.completarRegistro).toBe(true);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

describe('cierre de sesión', () => {
  test('vuelve a la vista de login aunque estuviera en registro', async () => {
    state.vistaAuth = 'registro';
    await authCb(null);
    expect(state.vistaAuth).toBe('login');
  });
});

describe('legales', () => {
  test('coach suspendido sin legales vigentes ve primero el aviso de suspensión', async () => {
    usuarioDoc = { exists: true, data: () => ({ orgId: 'o1', role: 'admin', nombre: 'Ana' }) };
    orgDoc = { exists: true, data: () => ({ suscripcion: { estado: 'suspendida', venceEn: null } }) };
    await authCb(fbUser());
    expect(state.loginMessage).toBe('Cuenta suspendida. Contacta al administrador.');
    expect(state.aceptarLegales).toBe(false);
    expect(auth.signOut).toHaveBeenCalled();
  });

  test('coach con org y legales no vigentes: pide aceptar y luego carga datos', async () => {
    usuarioDoc = { exists: true, data: () => ({ orgId: 'o1', role: 'admin', nombre: 'Ana' }) };
    const u = fbUser();
    await authCb(u);
    expect(state.aceptarLegales).toBe(true);
    expect(state.currentUser).toBeNull();
    const { fetchAllData } = await import('../assets/admin-api.js');
    callables.aceptarLegales = vi.fn().mockImplementation(async () => {
      usuarioDoc = { exists: true, data: () => ({ orgId: 'o1', role: 'admin', nombre: 'Ana', aceptaciones: vigentes }) };
      return { data: {} };
    });
    await authMod.aceptarLegalesPendientes();
    expect(callables.aceptarLegales).toHaveBeenCalledWith({
      versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD });
    expect(state.aceptarLegales).toBe(false);
    expect(state.currentUser.uid).toBe('u1');
    expect(fetchAllData).toHaveBeenCalled();
  });

  test('super_admin queda exento de aceptar legales', async () => {
    usuarioDoc = { exists: true, data: () => ({ role: 'super_admin', nombre: 'Root' }) };
    await authCb(fbUser({ superAdmin: true }));
    expect(state.aceptarLegales).toBe(false);
    expect(state.currentRole).toBe('super_admin');
  });
});

describe('recuperarContrasena', () => {
  test('email vacío no llama a Firebase', async () => {
    expect(await authMod.recuperarContrasena('')).toBe('Ingresa tu email');
    expect(auth.sendPasswordResetEmail).not.toHaveBeenCalled();
  });
  test('mensaje neutro al enviar', async () => {
    auth.sendPasswordResetEmail.mockResolvedValue();
    expect(await authMod.recuperarContrasena('a@x.com'))
      .toBe('Si existe una cuenta con ese email, te enviamos un enlace.');
  });
  test('mismo mensaje con auth/user-not-found', async () => {
    auth.sendPasswordResetEmail.mockRejectedValue({ code: 'auth/user-not-found' });
    expect(await authMod.recuperarContrasena('a@x.com'))
      .toBe('Si existe una cuenta con ese email, te enviamos un enlace.');
  });
});

describe('verificación de email', () => {
  const conOrg = () => { usuarioDoc = { exists: true, data: () => ({ orgId: 'o1', role: 'admin', nombre: 'Ana', aceptaciones: vigentes }) }; };

  test('sin verificar: soloLectura y emailVerificado=false, pero carga datos', async () => {
    conOrg();
    const u = fbUser(); u.emailVerified = false;
    await authCb(u);
    expect(state.emailVerificado).toBe(false);
    expect(state.soloLectura).toBe(true);
    expect(state.currentUser.uid).toBe('u1');
  });

  test('verificado: soloLectura sigue la suscripción', async () => {
    conOrg();
    await authCb(fbUser());
    expect(state.emailVerificado).toBe(true);
    expect(state.soloLectura).toBe(false);
  });

  test('super_admin sin verificar queda exento', async () => {
    usuarioDoc = { exists: true, data: () => ({ role: 'super_admin', nombre: 'Root' }) };
    const u = fbUser({ superAdmin: true }); u.emailVerified = false;
    await authCb(u);
    expect(state.emailVerificado).toBe(true);
    expect(state.soloLectura).toBe(false);
  });
});
