import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import QrEquipo from '../../src/features/equipos/QrEquipo';
import { TemaProvider } from '../../src/ui';
import { dobleDatos } from '../data/dobles-datos';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');

const URL = 'https://x.web.app/e/tok123';
const ini = (ciclos: DocLeido[]) => ({
  equipos: [{ id: 'e1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
  ciclos,
  portales: [{ id: 'tok123', datos: { teamId: 'e1', orgId: 'o1' } }],
});
const abierto: DocLeido = { id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, orgId: 'o1', creadoEn: 200 } };

async function montar(ciclos: DocLeido[]) {
  const p = dobleDatos(ini(ciclos));
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
          <QrEquipo />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>,
  );
}

describe('QR del equipo', () => {
  beforeEach(() => jest.clearAllMocks());

  it('muestra equipo, ciclo, QR y link', async () => {
    await montar([abierto]);
    expect(await screen.findByText(URL)).toBeTruthy();
    expect(screen.getByText('Orión')).toBeTruthy();
    expect(screen.getByText('Ciclo 2')).toBeTruthy();
    expect(screen.getByLabelText('Código QR de la encuesta de Orión')).toBeTruthy();
  });

  it('Copiar link copia y confirma', async () => {
    await montar([abierto]);
    await screen.findByText(URL);
    await fireEvent.press(screen.getByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(URL));
    expect(await screen.findByText('Link copiado')).toBeTruthy();
  });

  it('Compartir usa el mensaje exacto', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await montar([abierto]);
    await screen.findByText(URL);
    await fireEvent.press(screen.getByRole('button', { name: 'Compartir' }));
    expect(share).toHaveBeenCalledWith({ message: `Responde la encuesta de Orión: ${URL}` });
  });

  it('sin ciclo abierto avisa y ofrece Nuevo ciclo', async () => {
    await montar([{ id: 'c0', datos: { nombre: 'Ciclo 1', activo: false, orgId: 'o1', creadoEn: 100 } }]);
    expect(await screen.findByText('No hay ciclo abierto: la encuesta no recibe respuestas')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo ciclo' }));
    expect(mockPush).toHaveBeenCalledWith('/ciclo/nuevo');
  });
});
