import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { fb, montarApp, puertoDoble } from './dobles';

describe('Recuperar contraseña', () => {
  it('muestra el mensaje neutro aunque el email no exista', async () => {
    const p = puertoDoble();
    p.enviarRecuperacion.mockRejectedValue(fb('auth/user-not-found'));
    const r = await montarApp(p, '/recuperar');
    await act(async () => p.emitir(null));
    await waitFor(() => expect(r.getPathname()).toBe('/recuperar'));
    await fireEvent.changeText(screen.getByLabelText('Email'), 'nadie@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByText('Si existe una cuenta con ese email, te enviamos un enlace.')).toBeTruthy();
    expect(p.enviarRecuperacion).toHaveBeenCalledWith('nadie@example.com');
  });
});
