import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import { aErrorApp } from '../../src/data/errores';
import DetalleEquipo from '../../src/features/resultados/DetalleEquipo';
import { TemaProvider } from '../../src/ui';
import { confirmar } from '../../src/ui/confirmar';
import { dobleDatos, type DobleDatos } from '../data/dobles-datos';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 't1' }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));
jest.mock('../../src/ui/confirmar', () => ({ confirmar: jest.fn() }));
const confirmarMock = confirmar as jest.MockedFunction<typeof confirmar>;

const resp = (id: string): DocLeido => ({
  id,
  datos: { orgId: 'o1', equipoId: 't1', cicloId: 'c1', scoreTotalPct: 70, rol: 'Developer' },
});
const llamadas = (p: DobleDatos) => p.escrituras.filter((e) => e.op === 'llamar');

async function montar(n: number, publicado = false, antes?: (p: DobleDatos) => void): Promise<DobleDatos> {
  const p = dobleDatos({
    equipos: [{ id: 't1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
    ciclos: [{ id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } }],
    respuestas: Array.from({ length: n }, (_, i) => resp(`r${i}`)),
    portales: [
      {
        id: 'tok',
        datos: { teamId: 't1', orgId: 'o1', publicaciones: publicado ? { c1: { publicadoAt: 1 } } : {} },
      },
    ],
  });
  antes?.(p);
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
          <DetalleEquipo />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>,
  );
  return p;
}

describe('Publicar al equipo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    confirmarMock.mockResolvedValue(true);
  });

  it('ofrece "Publicar al equipo" y con 3 respuestas publica y navega', async () => {
    const p = await montar(3);
    await fireEvent.press(await screen.findByRole('button', { name: 'Publicar al equipo' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/equipo/t1/publicado'));
    expect(confirmarMock).not.toHaveBeenCalled();
    expect(llamadas(p)).toEqual([{ op: 'llamar', col: 'publicarEquipo', datos: { teamId: 't1', cicloId: 'c1' } }]);
  });

  it('dice "Republicar" si el ciclo ya está publicado', async () => {
    await montar(3, true);
    expect(await screen.findByRole('button', { name: 'Republicar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publicar al equipo' })).toBeNull();
  });

  it('con 2 respuestas pide confirmación y cancelar no llama al callable', async () => {
    confirmarMock.mockResolvedValue(false);
    const p = await montar(2);
    await fireEvent.press(await screen.findByRole('button', { name: 'Publicar al equipo' }));
    await waitFor(() => expect(confirmarMock).toHaveBeenCalled());
    expect(confirmarMock.mock.calls[0]?.[1]).toBe(
      'Solo hay 2 respuestas. Con pocas respuestas el resultado puede identificar a alguien. ¿Publicar igual?',
    );
    expect(llamadas(p)).toEqual([]);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('sin-respuestas muestra el mensaje y no navega', async () => {
    const p = await montar(3);
    p.llamar = async () => {
      throw { code: 'functions/failed-precondition', message: 'Este equipo no tiene respuestas en ese ciclo' };
    };
    await fireEvent.press(await screen.findByRole('button', { name: 'Publicar al equipo' }));
    expect(await screen.findByText('Este ciclo aún no tiene respuestas para publicar.')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('Regenerar link pide confirmación destructiva y llama al callable', async () => {
    const p = await montar(3);
    await fireEvent.press(await screen.findByRole('button', { name: 'Más acciones' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Regenerar link' }));
    await waitFor(() => expect(llamadas(p)).toEqual([{ op: 'llamar', col: 'regenerarEnlaceEquipo', datos: { teamId: 't1' } }]));
    expect(confirmarMock).toHaveBeenCalledWith(
      'Regenerar link',
      'El QR y el link actuales dejarán de funcionar. Tendrás que compartir el nuevo.',
      { destructivo: true, aceptar: 'Regenerar' },
    );
  });

  it('Despublicar pide confirmación y llama al callable', async () => {
    const p = await montar(3, true);
    await fireEvent.press(await screen.findByRole('button', { name: 'Más acciones' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Despublicar' }));
    await waitFor(() =>
      expect(llamadas(p)).toEqual([{ op: 'llamar', col: 'despublicarEquipo', datos: { teamId: 't1', cicloId: 'c1' } }]),
    );
    expect(confirmarMock).toHaveBeenCalled();
  });
});

describe('Publicar · guardas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    confirmarMock.mockResolvedValue(true);
  });

  it('con 0 respuestas avisa y no pide confirmación ni llama al callable', async () => {
    const p = await montar(0);
    await fireEvent.press(await screen.findByRole('button', { name: 'Publicar al equipo' }));
    expect(await screen.findByText('Aún no hay respuestas en este ciclo.')).toBeTruthy();
    expect(confirmarMock).not.toHaveBeenCalled();
    expect(llamadas(p)).toEqual([]);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('si falla leer el portal muestra el error y no ofrece publicar', async () => {
    const fallo = { code: 'permission-denied', message: 'Missing or insufficient permissions.' };
    const p = await montar(3, false, (d) => {
      const escuchar = d.escuchar.bind(d);
      d.escuchar = (col, filtros, cb, error) => {
        if (col !== 'portales') return escuchar(col, filtros, cb, error);
        error(fallo);
        return () => undefined;
      };
    });
    expect(await screen.findByText(aErrorApp(fallo).mensaje)).toBeTruthy();
    const boton = screen.getByRole('button', { name: 'Publicar al equipo' });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(boton);
    expect(llamadas(p)).toEqual([]);
  });

  it('con 1 respuesta usa el singular', async () => {
    confirmarMock.mockResolvedValue(false);
    await montar(1);
    await fireEvent.press(await screen.findByRole('button', { name: 'Publicar al equipo' }));
    await waitFor(() => expect(confirmarMock).toHaveBeenCalled());
    expect(confirmarMock.mock.calls[0]?.[1]).toBe(
      'Solo hay 1 respuesta. Con pocas respuestas el resultado puede identificar a alguien. ¿Publicar igual?',
    );
  });

  it('dos toques rápidos con confirmación llaman una sola vez al callable', async () => {
    let aceptar: (v: boolean) => void = () => undefined;
    confirmarMock.mockReturnValue(new Promise<boolean>((r) => (aceptar = r)));
    const p = await montar(2);
    const boton = await screen.findByRole('button', { name: 'Publicar al equipo' });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    expect(confirmarMock).toHaveBeenCalledTimes(1);
    aceptar(true);
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(llamadas(p)).toHaveLength(1);
  });

  it('deshabilita el botón mientras cargan las respuestas', async () => {
    const p = dobleDatos({
      equipos: [{ id: 't1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
      ciclos: [{ id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } }],
      portales: [{ id: 'tok', datos: { teamId: 't1', orgId: 'o1' } }],
    });
    const original = p.escuchar.bind(p);
    p.escuchar = (col, f, cb, err) => (col === 'respuestas' ? () => undefined : original(col, f, cb, err));
    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        <TemaProvider>
          <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
            <DetalleEquipo />
          </DatosProvider>
        </TemaProvider>
      </SafeAreaProvider>,
    );
    const boton = await screen.findByRole('button', { name: 'Publicar al equipo' });
    expect(boton.props.accessibilityState?.disabled ?? boton.props['aria-disabled']).toBeTruthy();
    await fireEvent.press(boton);
    expect(confirmarMock).not.toHaveBeenCalled();
  });
});

describe('Pantalla Publicado', () => {
  it('muestra el link del equipo y lo comparte', async () => {
    const Publicado = jest.requireActual('../../src/features/publicar/Publicado').default;
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const p = dobleDatos({
      equipos: [{ id: 't1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
      ciclos: [{ id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } }],
      portales: [{ id: 'tok', datos: { teamId: 't1', orgId: 'o1' } }],
    });
    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        <TemaProvider>
          <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
            <Publicado />
          </DatosProvider>
        </TemaProvider>
      </SafeAreaProvider>,
    );
    expect(await screen.findByText('https://x.web.app/e/tok')).toBeTruthy();
    expect(screen.getByText('Publicado')).toBeTruthy();
    expect(screen.getByText('Orión · Ciclo 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Compartir' }));
    expect(share).toHaveBeenCalledWith({ message: 'Mira los resultados de Orión: https://x.web.app/e/tok' });
  });
});
