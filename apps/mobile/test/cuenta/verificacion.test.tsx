import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { conSesionLista, montarApp, puertoDoble, usuarioDoble, type UsuarioDoble } from './dobles';

async function enVerificacion() {
  const p = puertoDoble();
  conSesionLista(p);
  const u: UsuarioDoble = usuarioDoble({
    emailVerified: false,
    getIdTokenResult: jest.fn(async () => ({ claims: { orgId: 'o1', email_verified: false } })),
  });
  const r = await montarApp(p, '/');
  await act(async () => p.emitir(u));
  await waitFor(() => expect(r.getPathname()).toBe('/verificacion'));
  return { p, r, u };
}

describe('Verificación de email', () => {
  it('muestra el email al que se envió el enlace', async () => {
    await enVerificacion();
    expect(screen.getByText(/ana@example\.com/)).toBeTruthy();
  });

  it('"Ya verifiqué" con el email verificado (p. ej. en otro dispositivo) refresca el token y entra', async () => {
    const { r, u } = await enVerificacion();
    (u.reload as jest.Mock).mockImplementation(async () => {
      u.emailVerified = true;
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Ya verifiqué' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(u.getIdToken).toHaveBeenCalledWith(true);
    expect(screen.getByText('Inicio de prueba')).toBeTruthy();
  });

  it('"Ya verifiqué" sin verificar → aviso y se queda', async () => {
    const { r } = await enVerificacion();
    await fireEvent.press(screen.getByRole('button', { name: 'Ya verifiqué' }));
    expect(await screen.findByText(/Aún no aparece verificado/)).toBeTruthy();
    expect(r.getPathname()).toBe('/verificacion');
  });

  it('"Reenviar correo" llama reenviarVerificacion y muestra confirmación', async () => {
    const { p } = await enVerificacion();
    await fireEvent.press(screen.getByRole('button', { name: 'Reenviar correo' }));
    expect(await screen.findByText(/Te enviamos otro correo/)).toBeTruthy();
    expect(p.enviarVerificacion).toHaveBeenCalledTimes(1);
  });

  it('"Cerrar sesión" vuelve al login', async () => {
    const { p, r } = await enVerificacion();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(p.cerrarSesion).toHaveBeenCalled();
  });
});
