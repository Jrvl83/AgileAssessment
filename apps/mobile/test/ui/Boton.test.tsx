import { fireEvent, render, screen } from '@testing-library/react-native';
import { Boton, TemaProvider } from '../../src/ui';

function renderizar(ui: React.ReactElement) {
  return render(<TemaProvider>{ui}</TemaProvider>);
}

describe('Boton', () => {
  it('llama onPress al pulsar', async () => {
    const onPress = jest.fn();
    await renderizar(<Boton titulo="Guardar" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('con cargando muestra indicador y no llama onPress', async () => {
    const onPress = jest.fn();
    await renderizar(<Boton titulo="Guardar" onPress={onPress} cargando />);
    expect(screen.getByTestId('boton-cargando')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('deshabilitado no llama onPress', async () => {
    const onPress = jest.fn();
    await renderizar(<Boton titulo="Guardar" onPress={onPress} deshabilitado />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
