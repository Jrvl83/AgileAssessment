import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { conSesionLista, montarApp, puertoDoble, usuarioDoble } from './dobles';

async function enInicio() {
  const p = puertoDoble();
  conSesionLista(p);
  const r = await montarApp(p, '/');
  await act(async () => p.emitir(usuarioDoble()));
  await waitFor(() => expect(screen.getByText('Tus equipos')).toBeTruthy());
  return { p, r };
}

describe('Inicio', () => {
  it('muestra Tus equipos, el aviso de que pronto podrá crear equipos y el enlace a Ajustes', async () => {
    const { r } = await enInicio();
    expect(screen.getByText(/Pronto podrás crear equipos desde la app/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Ajustes' }));
    await waitFor(() => expect(r.getPathname()).toBe('/ajustes'));
  });
});

describe('Ajustes', () => {
  async function enAjustes() {
    const x = await enInicio();
    await fireEvent.press(screen.getByRole('link', { name: 'Ajustes' }));
    await waitFor(() => expect(x.r.getPathname()).toBe('/ajustes'));
    return x;
  }

  it('el selector de tema cambia el modo', async () => {
    await enAjustes();
    expect(screen.getByText('modo:system')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Oscuro' }));
    expect(screen.getByText('modo:dark')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Claro' }));
    expect(screen.getByText('modo:light')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Sistema' }));
    expect(screen.getByText('modo:system')).toBeTruthy();
  });

  it('"Cerrar sesión" cierra la sesión y vuelve al login', async () => {
    const { p, r } = await enAjustes();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(p.cerrarSesion).toHaveBeenCalled();
  });
});
