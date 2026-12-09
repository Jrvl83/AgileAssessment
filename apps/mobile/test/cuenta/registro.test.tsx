import * as Linking from 'expo-linking';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { URL_PRIVACIDAD, URL_TERMINOS } from '../../src/features/cuenta/legales';
import { DOC_ORG, DOC_USUARIO, fb, montarApp, puertoDoble, vaciarPromesas, usuarioDoble } from './dobles';

jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  openURL: jest.fn(async () => true),
}));

async function enRegistro() {
  const p = puertoDoble();
  const r = await montarApp(p, '/registro');
  await act(async () => p.emitir(null));
  await waitFor(() => expect(r.getPathname()).toBe('/registro'));
  return { p, r };
}

async function llenar(password = 'una-clave-larga', aceptar = true) {
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Ana');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ana@example.com');
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  if (aceptar) await fireEvent.press(screen.getByRole('checkbox'));
}

describe('Registro', () => {
  it('contraseña de 11 caracteres → error de validación sin llamar a registrar', async () => {
    const { p } = await enRegistro();
    await llenar('a'.repeat(11));
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText('Mínimo 12 caracteres')).toBeTruthy();
    expect(p.crearUsuario).not.toHaveBeenCalled();
  });

  it('sin marcar términos y privacidad no se puede enviar', async () => {
    const { p } = await enRegistro();
    await llenar('una-clave-larga', false);
    const boton = screen.getByRole('button', { name: 'Crear cuenta' });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(boton);
    expect(p.crearUsuario).not.toHaveBeenCalled();
  });

  it('muestra links a términos y privacidad que abren las páginas de la web', async () => {
    const abrir = jest.mocked(Linking.openURL);
    await enRegistro();
    await fireEvent.press(screen.getByRole('link', { name: 'Términos de uso' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Política de privacidad' }));
    expect(abrir).toHaveBeenCalledWith(URL_TERMINOS);
    expect(abrir).toHaveBeenCalledWith(URL_PRIVACIDAD);
  });

  it('carrera: mientras completarRegistro está en curso no muestra "Completar registro"; al terminar va a verificación', async () => {
    const { p, r } = await enRegistro();
    const u = usuarioDoble({ emailVerified: false });
    // Como Firebase: el observador se dispara al crear el usuario, antes de completarRegistro.
    p.crearUsuario.mockImplementation(async () => p.emitir(u));
    let terminar: () => void = () => {};
    p.llamar.mockImplementation((nombre) =>
      nombre === 'completarRegistro'
        ? new Promise((ok) => {
            terminar = () => {
              p.docs['usuarios/u1'] = { ...DOC_USUARIO };
              p.docs['organizaciones/o1'] = { ...DOC_ORG };
              ok({});
            };
          })
        : Promise.resolve({}),
    );
    await llenar();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    await waitFor(() => expect(p.llamar).toHaveBeenCalledWith('completarRegistro', expect.anything()));
    // Deja correr la lectura que haya disparado el observador.
    await vaciarPromesas();
    expect(r.getPathname()).toBe('/registro');
    expect(screen.queryByRole('button', { name: 'Completar registro' })).toBeNull();
    await act(async () => terminar());
    await waitFor(() => expect(r.getPathname()).toBe('/verificacion'));
  });

  it('usuario creado pero completarRegistro falla → Completar registro con el mensaje', async () => {
    const { p, r } = await enRegistro();
    p.crearUsuario.mockImplementation(async () => p.emitir(usuarioDoble({ emailVerified: false })));
    p.llamar.mockRejectedValue(fb('functions/failed-precondition', 'El nombre no es válido.'));
    await llenar();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    await waitFor(() => expect(r.getPathname()).toBe('/completar-registro'));
    expect(screen.getByText('El nombre no es válido.')).toBeTruthy();
  });

  it('email en uso → mensaje en la pantalla de registro', async () => {
    const { p, r } = await enRegistro();
    p.crearUsuario.mockRejectedValue(fb('auth/email-already-in-use'));
    await llenar();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText(/Ya existe una cuenta con ese email/)).toBeTruthy();
    expect(r.getPathname()).toBe('/registro');
  });
});
