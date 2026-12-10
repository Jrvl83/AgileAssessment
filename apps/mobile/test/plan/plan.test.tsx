import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import { Plan } from '../../src/features/plan/Plan';
import { TemaProvider } from '../../src/ui';
import { confirmar } from '../../src/ui/confirmar';
import { dobleDatos } from '../data/dobles-datos';

jest.mock('../../src/ui/confirmar', () => ({ confirmar: jest.fn() }));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));
const confirmarMock = confirmar as jest.MockedFunction<typeof confirmar>;

const equipo = { id: 'e1', nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' };
const accion = (id: string, estado: string, extra: Record<string, unknown> = {}): DocLeido => ({
  id,
  datos: {
    equipoId: 'e1',
    iniciativa: `Acción ${id}`,
    responsable: 'Ana',
    fechaObjetivo: '2026-12-31',
    estado,
    ciclo: 'Ciclo 2',
    dimension: 'eventos',
    fechaCreacion: 100,
    ...extra,
  },
});

async function montar(planes: DocLeido[], token: string | null = null) {
  const p = dobleDatos({ planes });
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p)}>
          <Plan equipo={equipo} cicloPorDefecto="Ciclo 2" portalToken={token} />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>,
  );
  return p;
}

describe('Plan', () => {
  beforeEach(() => confirmarMock.mockReset());

  it('agrupa las acciones por estado', async () => {
    await montar([accion('a', 'pendiente'), accion('b', 'en-curso'), accion('c', 'completado')]);
    for (const g of ['Pendiente', 'En curso', 'Completado']) {
      expect(await screen.findByRole('header', { name: g })).toBeTruthy();
    }
    expect(screen.getByText('Acción a')).toBeTruthy();
    expect(screen.getByText('Acción b')).toBeTruthy();
    expect(screen.getByText('Acción c')).toBeTruthy();
  });

  it('marca las acciones actualizadas por el equipo', async () => {
    await montar([accion('a', 'en-curso', { updatedByTeam: true }), accion('b', 'pendiente')]);
    expect(await screen.findAllByText('Actualizado por el equipo')).toHaveLength(1);
  });

  it('tocar el estado lo avanza y escribe updatedByTeam:false', async () => {
    const p = await montar([accion('a', 'pendiente')]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Estado: Pendiente. Avanzar a En curso' }));
    await waitFor(() =>
      expect(p.escrituras).toContainEqual({
        op: 'actualizar',
        col: 'planes',
        id: 'a',
        datos: { estado: 'en-curso', updatedByTeam: false },
      }),
    );
  });

  it('completado vuelve a pendiente', async () => {
    const p = await montar([accion('a', 'completado')]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Estado: Completado. Avanzar a Pendiente' }));
    await waitFor(() =>
      expect(p.escrituras[0]?.datos).toEqual({ estado: 'pendiente', updatedByTeam: false }),
    );
  });

  it('si falla el cambio de estado, muestra el mensaje y deja el estado anterior', async () => {
    const p = await montar([accion('a', 'pendiente')]);
    p.actualizar = async () => {
      throw Object.assign(new Error('x'), { code: 'unavailable' });
    };
    await fireEvent.press(await screen.findByRole('button', { name: 'Estado: Pendiente. Avanzar a En curso' }));
    expect(await screen.findByText(/Sin conexión|No hay conexión/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Estado: Pendiente. Avanzar a En curso' })).toBeTruthy();
  });

  it('borrar pide confirmación', async () => {
    confirmarMock.mockResolvedValue(true);
    const p = await montar([accion('a', 'pendiente')]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Eliminar Acción a' }));
    expect(confirmarMock).toHaveBeenCalledWith('¿Eliminar esta acción?', expect.any(String), { destructivo: true });
    await waitFor(() => expect(p.escrituras).toContainEqual({ op: 'borrar', col: 'planes', id: 'a' }));
  });

  it('borrar cancelado no escribe', async () => {
    confirmarMock.mockResolvedValue(false);
    const p = await montar([accion('a', 'pendiente')]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Eliminar Acción a' }));
    await waitFor(() => expect(confirmarMock).toHaveBeenCalled());
    expect(p.escrituras).toEqual([]);
  });

  it('"Agregar" está deshabilitado con la iniciativa vacía y crea con el ciclo por defecto', async () => {
    const p = await montar([], 'tok1');
    await fireEvent.press(await screen.findByRole('button', { name: '+ Acción' }));
    const agregar = screen.getByRole('button', { name: 'Agregar' });
    expect(agregar.props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Iniciativa'), 'Retro mensual');
    await fireEvent.changeText(screen.getByLabelText('Responsable'), 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(p.escrituras).toHaveLength(1));
    expect(p.escrituras[0]).toMatchObject({
      op: 'crear',
      col: 'planes',
      datos: { iniciativa: 'Retro mensual', responsable: 'Ana', ciclo: 'Ciclo 2', portalToken: 'tok1', estado: 'pendiente' },
    });
  });

  it('rechaza una fecha con formato inválido', async () => {
    const p = await montar([]);
    await fireEvent.press(await screen.findByRole('button', { name: '+ Acción' }));
    await fireEvent.changeText(screen.getByLabelText('Iniciativa'), 'X');
    await fireEvent.changeText(screen.getByLabelText('Fecha objetivo'), '31/12/2026');
    await fireEvent.press(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Usa el formato AAAA-MM-DD.')).toBeTruthy();
    expect(p.escrituras).toEqual([]);
  });
});
