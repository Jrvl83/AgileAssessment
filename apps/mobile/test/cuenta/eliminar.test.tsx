import { DIAS_GRACIA, EMAIL_SOPORTE } from '@agilelabs/domain';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { conSesionLista, fb, montarApp, puertoDoble, usuarioDoble } from './dobles';

async function enEliminar() {
  const p = puertoDoble();
  conSesionLista(p);
  const r = await montarApp(p, '/ajustes');
  await act(async () => p.emitir(usuarioDoble()));
  await waitFor(() => expect(screen.getByLabelText('Contraseña')).toBeTruthy());
  return { p, r };
}

const boton = () => screen.getByRole('button', { name: 'Eliminar mi cuenta' });

async function escribir(password: string, texto: string) {
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.changeText(screen.getByLabelText('Escribe ELIMINAR para confirmar'), texto);
}

describe('Eliminar cuenta', () => {
  it('lista lo que se borra (mismos ítems que la web) y el plazo de gracia', async () => {
    await enEliminar();
    for (const t of [
      'tu cuenta y tu organización',
      'tus equipos y sus ciclos',
      'las respuestas y comentarios',
      'los planes de acción',
      'los análisis de IA',
      'las fichas públicas y los reportes compartidos',
      'tu configuración',
    ]) {
      expect(screen.getByText(`• ${t}`)).toBeTruthy();
    }
    expect(screen.getByText(new RegExp(`${DIAS_GRACIA} días.*${EMAIL_SOPORTE.replace('.', '\.')}`))).toBeTruthy();
  });

  it('el botón está deshabilitado hasta escribir la contraseña y ELIMINAR', async () => {
    await enEliminar();
    expect(boton().props.accessibilityState?.disabled).toBe(true);
    await escribir('secreta', 'eliminar');
    expect(boton().props.accessibilityState?.disabled).toBe(true);
    await escribir('', 'ELIMINAR');
    expect(boton().props.accessibilityState?.disabled).toBe(true);
    await escribir('secreta', 'ELIMINAR');
    expect(boton().props.accessibilityState?.disabled).toBeFalsy();
  });

  it('contraseña incorrecta → "Contraseña incorrecta" y no se llama al servidor', async () => {
    const { p } = await enEliminar();
    p.reautenticar.mockRejectedValueOnce(fb('auth/wrong-password'));
    await escribir('mala', 'ELIMINAR');
    await fireEvent.press(boton());
    expect(await screen.findByText('Contraseña incorrecta')).toBeTruthy();
    expect(p.llamar).not.toHaveBeenCalledWith('solicitarEliminacion');
    expect(p.cerrarSesion).not.toHaveBeenCalled();
  });

  it('otro error muestra su mensaje', async () => {
    const { p } = await enEliminar();
    p.reautenticar.mockRejectedValueOnce(fb('auth/too-many-requests'));
    await escribir('x', 'ELIMINAR');
    await fireEvent.press(boton());
    expect(await screen.findByText(/Demasiados intentos/)).toBeTruthy();
  });

  it('éxito → sesión cerrada y el login muestra el aviso de 30 días', async () => {
    const { p, r } = await enEliminar();
    await escribir('buena', 'ELIMINAR');
    await fireEvent.press(boton());
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(p.reautenticar).toHaveBeenCalledWith('buena');
    expect(p.llamar).toHaveBeenCalledWith('solicitarEliminacion');
    expect(
      await screen.findByText(`Tu cuenta se borrará en ${DIAS_GRACIA} días. Para recuperarla escribe a ${EMAIL_SOPORTE}.`),
    ).toBeTruthy();
  });
});
