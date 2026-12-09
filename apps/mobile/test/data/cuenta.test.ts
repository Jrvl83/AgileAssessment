import { VERSION_PRIVACIDAD, VERSION_TERMINOS } from '@agilelabs/domain';
import { crearCuenta, type PuertoFirebase, type UsuarioAuth } from '../../src/data/cuenta';
import { ErrorApp } from '../../src/data/errores';

const MENSAJE_NEUTRO = 'Si existe una cuenta con ese email, te enviamos un enlace.';
const fb = (code: string, message = 'x') => Object.assign(new Error(message), { code });

function usuarioDoble(
  extra: Partial<UsuarioAuth> = {},
  claims: Record<string, unknown> = { orgId: 'o1' }
): UsuarioAuth {
  return {
    uid: 'u1',
    email: 'ana@example.com',
    emailVerified: true,
    getIdTokenResult: jest.fn(async () => ({ claims })),
    getIdToken: jest.fn(async () => 'token'),
    reload: jest.fn(async () => {}),
    ...extra,
  };
}

function puertoDoble(usuario: UsuarioAuth | null = usuarioDoble()): jest.Mocked<PuertoFirebase> {
  return {
    iniciarSesion: jest.fn<Promise<void>, [string, string]>(async () => {}),
    crearUsuario: jest.fn<Promise<void>, [string, string]>(async () => {}),
    enviarVerificacion: jest.fn(async () => {}),
    enviarRecuperacion: jest.fn<Promise<void>, [string]>(async () => {}),
    reautenticar: jest.fn<Promise<void>, [string]>(async () => {}),
    cerrarSesion: jest.fn(async () => {}),
    usuarioActual: jest.fn(() => usuario),
    observarUsuario: jest.fn<() => void, [(u: UsuarioAuth | null) => void]>(() => () => {}),
    llamar: jest.fn<Promise<unknown>, [string, unknown?]>(async () => ({})),
    leerDoc: jest.fn<Promise<Record<string, unknown> | null>, [string, string]>(async () => null),
  };
}

describe('cuenta.registrar', () => {
  it('si sendEmailVerification falla, igual llama a completarRegistro y refresca el token', async () => {
    const u = usuarioDoble();
    const p = puertoDoble(u);
    p.enviarVerificacion.mockRejectedValue(fb('auth/too-many-requests'));
    await crearCuenta(p).registrar({ nombre: 'Ana', email: 'ana@example.com', password: 'una-clave-larga' });
    expect(p.crearUsuario).toHaveBeenCalledWith('ana@example.com', 'una-clave-larga');
    expect(p.llamar).toHaveBeenCalledWith('completarRegistro', {
      nombre: 'Ana',
      versionTerminos: VERSION_TERMINOS,
      versionPrivacidad: VERSION_PRIVACIDAD,
    });
    expect(u.getIdToken).toHaveBeenCalledWith(true);
  });

  it('email en uso → ErrorApp email-en-uso y no llama a completarRegistro', async () => {
    const p = puertoDoble();
    p.crearUsuario.mockRejectedValue(fb('auth/email-already-in-use'));
    await expect(crearCuenta(p).registrar({ nombre: 'Ana', email: 'a@x.com', password: 'p' })).rejects.toMatchObject({
      codigo: 'email-en-uso',
    });
    expect(p.llamar).not.toHaveBeenCalled();
  });

  it('completarRegistro rechazado por App Check → ErrorApp app-check', async () => {
    const p = puertoDoble();
    p.llamar.mockRejectedValue(fb('functions/unauthenticated', 'Unauthenticated'));
    await expect(crearCuenta(p).registrar({ nombre: 'Ana', email: 'a@x.com', password: 'p' })).rejects.toMatchObject({
      codigo: 'app-check',
    });
  });
});

describe('cuenta.recuperarContrasena', () => {
  it('devuelve el mensaje neutro cuando Firebase lanza auth/user-not-found', async () => {
    const p = puertoDoble();
    p.enviarRecuperacion.mockRejectedValue(fb('auth/user-not-found'));
    await expect(crearCuenta(p).recuperarContrasena('nadie@example.com')).resolves.toBe(MENSAJE_NEUTRO);
  });
  it('devuelve el mensaje neutro cuando el envío funciona (email recortado)', async () => {
    const p = puertoDoble();
    await expect(crearCuenta(p).recuperarContrasena('  ana@example.com ')).resolves.toBe(MENSAJE_NEUTRO);
    expect(p.enviarRecuperacion).toHaveBeenCalledWith('ana@example.com');
  });
});

describe('cuenta.login', () => {
  it('traduce el error a ErrorApp', async () => {
    const p = puertoDoble();
    p.iniciarSesion.mockRejectedValue(fb('auth/invalid-credential'));
    const r = crearCuenta(p).login('a@x.com', 'mala');
    await expect(r).rejects.toBeInstanceOf(ErrorApp);
    await expect(r).rejects.toMatchObject({ codigo: 'credenciales', mensaje: 'Email o contraseña incorrectos' });
  });
});

describe('cuenta.aceptarLegales', () => {
  it('llama al callable con las versiones vigentes', async () => {
    const p = puertoDoble();
    await crearCuenta(p).aceptarLegales();
    expect(p.llamar).toHaveBeenCalledWith('aceptarLegales', {
      versionTerminos: VERSION_TERMINOS,
      versionPrivacidad: VERSION_PRIVACIDAD,
    });
  });
});

describe('cuenta.solicitarEliminacion', () => {
  it('reautentica, refresca el token, llama al callable y cierra sesión, en ese orden', async () => {
    const orden: string[] = [];
    const u = usuarioDoble({ getIdToken: jest.fn(async () => (orden.push('token'), 't')) });
    const p = puertoDoble(u);
    p.reautenticar.mockImplementation(async () => void orden.push('reauth'));
    p.llamar.mockImplementation(async (n: string) => (orden.push(n), {}));
    p.cerrarSesion.mockImplementation(async () => void orden.push('salir'));
    await crearCuenta(p).solicitarEliminacion('clave');
    expect(p.reautenticar).toHaveBeenCalledWith('clave');
    expect(orden).toEqual(['reauth', 'token', 'solicitarEliminacion', 'salir']);
  });
  it('contraseña mala → credenciales y no llama a solicitarEliminacion', async () => {
    const p = puertoDoble();
    p.reautenticar.mockRejectedValue(fb('auth/wrong-password'));
    await expect(crearCuenta(p).solicitarEliminacion('mala')).rejects.toMatchObject({ codigo: 'credenciales' });
    expect(p.llamar).not.toHaveBeenCalled();
    expect(p.cerrarSesion).not.toHaveBeenCalled();
  });
  it('sin usuario → ErrorApp', async () => {
    const p = puertoDoble(null);
    await expect(crearCuenta(p).solicitarEliminacion('x')).rejects.toBeInstanceOf(ErrorApp);
  });
});

describe('cuenta.leerSesion', () => {
  const docUsuario = { orgId: 'o1', role: 'dueno', nombre: 'Ana' };
  const org = { suscripcion: { estado: 'activa' } };

  it('sin documento: devuelve datos de registro incompleto sin sincronizar claims', async () => {
    const u = usuarioDoble();
    const p = puertoDoble(u);
    const d = await crearCuenta(p).leerSesion(u);
    expect(d).toEqual({ usuarioDoc: null, claims: {}, org: null, emailVerificado: true, email: 'ana@example.com' });
    expect(p.llamar).not.toHaveBeenCalled();
  });

  it('con claims faltantes llama a sincronizarSesion, lee la organización y el email de Auth', async () => {
    let llamadas = 0;
    const u = usuarioDoble({
      getIdTokenResult: jest.fn(async () => ({ claims: llamadas++ === 0 ? {} : { orgId: 'o1' } })),
    });
    const p = puertoDoble(u);
    p.leerDoc.mockImplementation(async (col: string) => (col === 'usuarios' ? docUsuario : org));
    const d = await crearCuenta(p).leerSesion(u);
    expect(p.llamar).toHaveBeenCalledWith('sincronizarSesion', undefined);
    expect(p.leerDoc).toHaveBeenCalledWith('usuarios', 'u1');
    expect(p.leerDoc).toHaveBeenCalledWith('organizaciones', 'o1');
    expect(d).toEqual({
      usuarioDoc: docUsuario,
      claims: { orgId: 'o1' },
      org,
      emailVerificado: true,
      email: 'ana@example.com',
    });
  });

  it('super_admin: no lee organización ni exige verificación', async () => {
    const u = usuarioDoble({ emailVerified: false }, { superAdmin: true });
    const p = puertoDoble(u);
    p.leerDoc.mockResolvedValue({ role: 'super_admin' });
    const d = await crearCuenta(p).leerSesion(u);
    expect(p.leerDoc).toHaveBeenCalledTimes(1);
    expect(d).toMatchObject({ claims: { superAdmin: true }, org: null, emailVerificado: true });
  });

  it('si refrescar la verificación falla, usa emailVerified del usuario', async () => {
    const u = usuarioDoble({
      emailVerified: false,
      reload: jest.fn(async () => Promise.reject(fb('auth/network-request-failed'))),
    });
    const p = puertoDoble(u);
    p.leerDoc.mockImplementation(async (col: string) => (col === 'usuarios' ? docUsuario : org));
    const d = await crearCuenta(p).leerSesion(u);
    expect(d.emailVerificado).toBe(false);
  });

  it('sincronizarSesion con failed-precondition → ErrorApp precondicion', async () => {
    const u = usuarioDoble({}, {});
    const p = puertoDoble(u);
    p.leerDoc.mockResolvedValue(docUsuario);
    p.llamar.mockRejectedValue(fb('functions/failed-precondition', 'Tu cuenta se está actualizando.'));
    await expect(crearCuenta(p).leerSesion(u)).rejects.toMatchObject({
      codigo: 'precondicion',
      mensaje: 'Tu cuenta se está actualizando.',
    });
  });
});

describe('errores de configuración', () => {
  it('no se traducen a ErrorApp: se propagan tal cual para fallar de forma visible', async () => {
    const p = puertoDoble();
    const errorConfig = Object.assign(new Error('APP_ENV=production en nativo aún no está soportado'), {
      name: 'ErrorConfiguracion',
    });
    p.iniciarSesion.mockRejectedValue(errorConfig);
    await expect(crearCuenta(p).login('a@x.com', 'p')).rejects.toBe(errorConfig);
  });
});
