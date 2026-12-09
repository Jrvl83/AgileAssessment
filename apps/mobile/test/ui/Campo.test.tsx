import { fireEvent, render, screen } from '@testing-library/react-native';
import { Campo, TemaProvider } from '../../src/ui';

describe('Campo', () => {
  it('etiqueta accesible y notifica cambios', async () => {
    const onCambio = jest.fn();
    await render(
      <TemaProvider>
        <Campo etiqueta="Correo" valor="" onCambio={onCambio} tipo="email" />
      </TemaProvider>,
    );
    const input = screen.getByLabelText('Correo');
    await fireEvent.changeText(input, 'a@b.co');
    expect(onCambio).toHaveBeenCalledWith('a@b.co');
  });

  it('muestra el error como alerta', async () => {
    await render(
      <TemaProvider>
        <Campo etiqueta="Correo" valor="x" onCambio={() => {}} error="Correo inválido" />
      </TemaProvider>,
    );
    expect(screen.getByText('Correo inválido')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
