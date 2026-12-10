import { Alert, Platform } from 'react-native';
import { confirmar } from '../../src/ui/confirmar';

type Botones = { text?: string; style?: string; onPress?: () => void }[];

describe('confirmar', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
    jest.restoreAllMocks();
  });

  it('en nativo usa Alert con Cancelar y el botón destructivo; resuelve true al aceptar', async () => {
    const alerta = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_t, _m, botones) => (botones as Botones)[1]?.onPress?.());
    await expect(confirmar('¿Eliminar?', 'Se borra.', { destructivo: true })).resolves.toBe(true);
    const botones = alerta.mock.calls[0]?.[2] as Botones;
    expect(alerta.mock.calls[0]?.slice(0, 2)).toEqual(['¿Eliminar?', 'Se borra.']);
    expect(botones.map((b) => [b.text, b.style])).toEqual([
      ['Cancelar', 'cancel'],
      ['Eliminar', 'destructive'],
    ]);
  });

  it('en nativo resuelve false al cancelar', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => (botones as Botones)[0]?.onPress?.());
    await expect(confirmar('¿Seguro?', 'x')).resolves.toBe(false);
  });

  it('en web usa window.confirm', async () => {
    Platform.OS = 'web';
    const confirm = jest.fn(() => true);
    (globalThis as { window?: unknown }).window = { confirm };
    await expect(confirmar('¿Archivar?', 'Detalle')).resolves.toBe(true);
    expect(confirm).toHaveBeenCalledWith('¿Archivar?\n\nDetalle');
  });
});
