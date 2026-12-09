import { EMAIL_SOPORTE } from '@agilelabs/domain';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { fb, montarApp, puertoDoble, conSesionLista, usuarioDoble } from './dobles';

async function enLogin() {
  const p = puertoDoble();
  const r = await montarApp(p, '/login');
  await act(async () => p.emitir(null));
  await waitFor(() => expect(r.getPathname()).toBe('/login'));
  return { p, r };
}

async function ingresar(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText('Email'), email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('Login', () => {
  it('credenciales malas → "Email o contraseña incorrectos"', async () => {
    const { p } = await enLogin();
    p.iniciarSesion.mockRejectedValue(fb('auth/invalid-credential'));
    await ingresar('ana@example.com', 'mala');
    expect(await screen.findByText('Email o contraseña incorrectos')).toBeTruthy();
    expect(p.iniciarSesion).toHaveBeenCalledWith('ana@example.com', 'mala');
  });

  it('cuenta desactivada → mensaje global con el email de soporte', async () => {
    const { p } = await enLogin();
    p.iniciarSesion.mockRejectedValue(fb('auth/user-disabled'));
    await ingresar('ana@example.com', 'una-clave-larga');
    expect(await screen.findByText(new RegExp(EMAIL_SOPORTE.replace(/\./g, '\\.')))).toBeTruthy();
    expect(screen.queryByText('Email o contraseña incorrectos')).toBeNull();
  });

  it('muestra el botón en estado cargando mientras espera', async () => {
    const { p } = await enLogin();
    p.iniciarSesion.mockReturnValue(new Promise(() => {}));
    await ingresar('ana@example.com', 'una-clave-larga');
    expect(screen.getByTestId('boton-cargando')).toBeTruthy();
  });

  it('login correcto con sesión lista → entra al inicio', async () => {
    const { p, r } = await enLogin();
    conSesionLista(p);
    p.iniciarSesion.mockImplementation(async () => p.emitir(usuarioDoble()));
    await ingresar('ana@example.com', 'una-clave-larga');
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(screen.getByText('Inicio de prueba')).toBeTruthy();
  });

  it('sin sesión, una ruta protegida redirige a login', async () => {
    const p = puertoDoble();
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(null));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
  });
});
