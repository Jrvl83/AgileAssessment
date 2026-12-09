import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { DOC_ORG, DOC_USUARIO, fb, montarApp, puertoDoble, vaciarPromesas, conSesionLista, usuarioDoble } from './dobles';

describe('Registro interrumpido', () => {
  it('usuario sin orgId → Completar registro con la parte local del email como nombre', async () => {
    const p = puertoDoble();
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble({ email: 'maria.p@example.com' })));
    await waitFor(() => expect(r.getPathname()).toBe('/completar-registro'));
    expect(screen.getByLabelText('Nombre').props.value).toBe('maria.p');
  });

  it('usa displayName si existe', async () => {
    const p = puertoDoble();
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble({ displayName: 'María Pérez' })));
    await waitFor(() => expect(r.getPathname()).toBe('/completar-registro'));
    expect(screen.getByLabelText('Nombre').props.value).toBe('María Pérez');
  });

  it('completar llama completarRegistro con el nombre y entra al refrescar', async () => {
    const p = puertoDoble();
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble()));
    await waitFor(() => expect(r.getPathname()).toBe('/completar-registro'));
    p.llamar.mockImplementation(async (nombre) => {
      if (nombre === 'completarRegistro') conSesionLista(p);
      return {};
    });
    await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Ana María');
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Completar registro' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(p.llamar).toHaveBeenCalledWith('completarRegistro', expect.objectContaining({ nombre: 'Ana María' }));
  });
});

describe('Legales pendientes', () => {
  it('versión vieja → Aceptar; aceptar llama aceptarLegales y luego refresca', async () => {
    const p = puertoDoble();
    p.docs['usuarios/u1'] = {
      ...DOC_USUARIO,
      aceptaciones: { terminos: { version: '2020-01-01' }, privacidad: { version: '2020-01-01' } },
    };
    p.docs['organizaciones/o1'] = { ...DOC_ORG };
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble()));
    await waitFor(() => expect(r.getPathname()).toBe('/legales'));
    p.llamar.mockImplementation(async (nombre) => {
      if (nombre === 'aceptarLegales') p.docs['usuarios/u1'] = { ...DOC_USUARIO };
      return {};
    });
    const lecturasAntes = p.leerDoc.mock.calls.length;
    const boton = screen.getByRole('button', { name: 'Aceptar y continuar' });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Aceptar y continuar' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(p.llamar).toHaveBeenCalledWith('aceptarLegales', expect.anything());
    expect(p.leerDoc.mock.calls.length).toBeGreaterThan(lecturasAntes);
  });
});

describe('Errores al cargar la sesión', () => {
  it('error de red en leerSesion → pantalla de error con "Reintentar" que vuelve a llamar', async () => {
    const p = puertoDoble();
    conSesionLista(p);
    p.leerDoc.mockRejectedValueOnce(fb('unavailable'));
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble()));
    expect(await screen.findByText('No hay conexión. Revisa tu internet e inténtalo de nuevo.')).toBeTruthy();
    const llamadas = p.leerDoc.mock.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(p.leerDoc.mock.calls.length).toBeGreaterThan(llamadas);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(p.cerrarSesion).not.toHaveBeenCalled();
  });

  it('falla sincronizarSesion → cierra sesión y muestra el mensaje en login (como la web)', async () => {
    const p = puertoDoble();
    conSesionLista(p);
    p.llamar.mockRejectedValue(fb('functions/failed-precondition', 'Tu usuario no tiene organización.'));
    const u = usuarioDoble({ getIdTokenResult: jest.fn(async () => ({ claims: {} })) });
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(u));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(p.llamar).toHaveBeenCalledWith('sincronizarSesion', undefined);
    expect(p.cerrarSesion).toHaveBeenCalled();
    expect(screen.getByText('Tu usuario no tiene organización.')).toBeTruthy();
  });

  it('organización suspendida → cierra sesión y muestra el mensaje en login', async () => {
    const p = puertoDoble();
    conSesionLista(p);
    p.docs['organizaciones/o1'] = { suscripcion: { estado: 'suspendida' } };
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble()));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(p.cerrarSesion).toHaveBeenCalled();
    expect(screen.getByText('Cuenta suspendida. Contacta al administrador.')).toBeTruthy();
  });

  it('una lectura vieja que termina tarde no pisa el estado actual', async () => {
    const p = puertoDoble();
    let soltar: () => void = () => {};
    p.leerDoc.mockImplementationOnce(
      () =>
        new Promise((ok) => {
          soltar = () => ok(null);
        }),
    );
    const r = await montarApp(p, '/');
    await act(async () => p.emitir(usuarioDoble()));
    await act(async () => p.emitir(null));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    await act(async () => soltar());
    await vaciarPromesas();
    expect(r.getPathname()).toBe('/login');
  });
});
