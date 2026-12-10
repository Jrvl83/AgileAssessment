import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import TusEquipos from '../../src/features/equipos/TusEquipos';
import { confirmar } from '../../src/ui/confirmar';
import { TemaProvider } from '../../src/ui';
import { dobleDatos } from '../data/dobles-datos';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));
jest.mock('../../src/ui/confirmar', () => ({ confirmar: jest.fn() }));

const confirmarMock = confirmar as jest.MockedFunction<typeof confirmar>;

const PERMISO = 'No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa.';
const fb = (code: string) => Object.assign(new Error('x'), { code });

const equipo = (id: string, nombre: string, activo = true): DocLeido => ({
  id,
  datos: { nombre, activo, ownerId: 'u1', orgId: 'o1' },
});
const ciclo = (id: string, nombre: string, activo: boolean, creadoEn: number): DocLeido => ({
  id,
  datos: { nombre, activo, ownerId: 'u1', orgId: 'o1', creadoEn },
});
const respuesta = (id: string, equipoId: string, cicloId: string, scoreTotalPct: number): DocLeido => ({
  id,
  datos: { equipoId, cicloId, scoreTotalPct, orgId: 'o1' },
});

const DOS_EQUIPOS = {
  equipos: [equipo('e1', 'Orión'), equipo('e2', 'Atlas')],
  ciclos: [ciclo('c0', 'Ciclo 1', false, 100), ciclo('c1', 'Ciclo 2', true, 200)],
  respuestas: [
    respuesta('r1', 'e1', 'c1', 60),
    respuesta('r2', 'e1', 'c1', 76),
    // De otro ciclo: no cuenta para el ciclo actual.
    respuesta('r3', 'e2', 'c0', 90),
  ],
};

async function montar(iniciales: Record<string, DocLeido[]> = { equipos: [], ciclos: [], respuestas: [] }) {
  const p = dobleDatos(iniciales);
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p)}>
          <TusEquipos />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>,
  );
  return p;
}

async function abrirMenu(nombre: string) {
  await fireEvent.press(screen.getByRole('button', { name: `Opciones de ${nombre}` }));
}

beforeEach(() => {
  mockPush.mockClear();
  confirmarMock.mockReset();
});

describe('Tus equipos', () => {
  it('vacío: invita a crear el primer equipo y a abrir un ciclo', async () => {
    await montar();
    expect(screen.getByText('Tus equipos')).toBeTruthy();
    expect(screen.getByText('Crea tu primer equipo')).toBeTruthy();
    expect(screen.getByText('Todavía no tienes ciclos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cerrar ciclo' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo ciclo' }));
    expect(mockPush).toHaveBeenCalledWith('/ciclo/nuevo');
  });

  it('con respuestas del ciclo abierto muestra %, medidor y nivel; "Sin respuestas" para el otro', async () => {
    await montar(DOS_EQUIPOS);
    const orion = within(screen.getByTestId('equipo-e1'));
    expect(orion.getByText('68 %')).toBeTruthy();
    expect(orion.getByText('Maduro')).toBeTruthy();
    expect(orion.getByLabelText('Nivel Maduro, 3 de 4')).toBeTruthy();
    const atlas = within(screen.getByTestId('equipo-e2'));
    expect(atlas.getByText('Sin respuestas')).toBeTruthy();
    expect(atlas.queryByText(/%/)).toBeNull();
  });

  it('el ciclo actual muestra nombre, estado y respuestas de toda la org', async () => {
    await montar(DOS_EQUIPOS);
    const bloque = within(screen.getByTestId('ciclo-actual'));
    expect(bloque.getByText('Ciclo 2')).toBeTruthy();
    expect(bloque.getByText('Abierto')).toBeTruthy();
    expect(bloque.getByText('2 respuestas en este ciclo')).toBeTruthy();
    expect(bloque.getByRole('button', { name: 'Cerrar ciclo' })).toBeTruthy();
  });

  it('sin ciclo abierto muestra el último como cerrado y no ofrece cerrarlo', async () => {
    await montar({ ...DOS_EQUIPOS, ciclos: [ciclo('c0', 'Ciclo 1', false, 100)] });
    const bloque = within(screen.getByTestId('ciclo-actual'));
    expect(bloque.getByText('Ciclo 1')).toBeTruthy();
    expect(bloque.getByText('Cerrado')).toBeTruthy();
    expect(bloque.getByText('No hay ciclo abierto.')).toBeTruthy();
    expect(bloque.queryByRole('button', { name: 'Cerrar ciclo' })).toBeNull();
    expect(bloque.getByRole('button', { name: 'Nuevo ciclo' })).toBeTruthy();
  });

  it('tocar un equipo abre su detalle y el botón QR abre su QR', async () => {
    await montar(DOS_EQUIPOS);
    await fireEvent.press(screen.getByRole('button', { name: /^Orión/ }));
    expect(mockPush).toHaveBeenLastCalledWith('/equipo/e1');
    await fireEvent.press(screen.getByRole('button', { name: 'QR de Orión' }));
    expect(mockPush).toHaveBeenLastCalledWith('/equipo/e1/qr');
  });

  it('crear equipo desde la hoja llama a crear con el nombre y cierra la hoja', async () => {
    const p = await montar();
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo equipo' }));
    await fireEvent.changeText(screen.getByLabelText('Nombre del equipo'), '  Nébula ');
    await fireEvent.press(screen.getByRole('button', { name: 'Software' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Crear' }));
    expect(p.escrituras).toEqual([
      {
        op: 'crear',
        col: 'equipos',
        id: 'nuevo1',
        datos: { nombre: 'Nébula', activo: true, ownerId: 'u1', orgId: 'o1', category: 'Software' },
      },
    ]);
    expect(screen.queryByLabelText('Nombre del equipo')).toBeNull();
  });

  it('con el nombre vacío "Crear" está deshabilitado', async () => {
    const p = await montar();
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo equipo' }));
    expect(screen.getByRole('button', { name: 'Crear' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Nombre del equipo'), '   ');
    expect(screen.getByRole('button', { name: 'Crear' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear' }));
    expect(p.escrituras).toEqual([]);
  });

  it('permission-denied al crear muestra el mensaje en español y deja la hoja abierta con el texto', async () => {
    const p = await montar();
    p.crear = jest.fn().mockRejectedValue(fb('permission-denied'));
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo equipo' }));
    await fireEvent.changeText(screen.getByLabelText('Nombre del equipo'), 'Nébula');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear' }));
    expect(await screen.findByText(PERMISO)).toBeTruthy();
    expect(screen.getByLabelText('Nombre del equipo')).toHaveDisplayValue('Nébula');
    expect(screen.getByRole('button', { name: 'Crear' })).toBeEnabled();
  });

  it('archivar mueve el equipo a "Archivados" (plegado)', async () => {
    const p = await montar(DOS_EQUIPOS);
    await abrirMenu('Orión');
    await fireEvent.press(screen.getByRole('button', { name: 'Archivar' }));
    expect(p.escrituras).toEqual([{ op: 'actualizar', col: 'equipos', id: 'e1', datos: { activo: false } }]);
    await act(async () => p.emitir('equipos', [equipo('e1', 'Orión', false), equipo('e2', 'Atlas')]));
    expect(screen.queryByTestId('equipo-e1')).toBeNull();
    const plegado = screen.getByRole('button', { name: 'Archivados (1)' });
    await fireEvent.press(plegado);
    expect(screen.getByTestId('equipo-e1')).toBeTruthy();
    await abrirMenu('Orión');
    expect(screen.getByRole('button', { name: 'Activar' })).toBeTruthy();
  });

  it('el toque largo también abre el menú del equipo', async () => {
    await montar(DOS_EQUIPOS);
    await fireEvent(screen.getByRole('button', { name: /^Atlas/ }), 'longPress');
    expect(screen.getByRole('button', { name: 'Archivar' })).toBeTruthy();
  });

  it('error al archivar se muestra en español', async () => {
    const p = await montar(DOS_EQUIPOS);
    p.actualizar = jest.fn().mockRejectedValue(fb('permission-denied'));
    await abrirMenu('Orión');
    await fireEvent.press(screen.getByRole('button', { name: 'Archivar' }));
    expect(await screen.findByText(PERMISO)).toBeTruthy();
  });

  it('eliminar pide confirmación destructiva y, al aceptar, llama a borrar', async () => {
    const p = await montar(DOS_EQUIPOS);
    confirmarMock.mockResolvedValue(true);
    await abrirMenu('Orión');
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar' }));
    expect(confirmarMock).toHaveBeenCalledWith(
      '¿Eliminar «Orión»?',
      'Se elimina el equipo y su página para el equipo. Las respuestas no se borran, pero dejarán de verse.',
      { destructivo: true },
    );
    expect(p.escrituras).toEqual([{ op: 'borrar', col: 'equipos', id: 'e1' }]);
  });

  it('eliminar sin aceptar no borra', async () => {
    const p = await montar(DOS_EQUIPOS);
    confirmarMock.mockResolvedValue(false);
    await abrirMenu('Orión');
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar' }));
    expect(confirmarMock).toHaveBeenCalled();
    expect(p.escrituras).toEqual([]);
  });

  it('cambiar la categoría desde el menú', async () => {
    const p = await montar(DOS_EQUIPOS);
    await abrirMenu('Atlas');
    await fireEvent.press(screen.getByRole('button', { name: 'Categoría' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Operaciones' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(p.escrituras).toEqual([{ op: 'actualizar', col: 'equipos', id: 'e2', datos: { category: 'Operaciones' } }]);
  });

  it('error de lectura en vivo se muestra en español', async () => {
    const p = await montar(DOS_EQUIPOS);
    await act(async () => p.fallar(fb('permission-denied')));
    expect(screen.getByText(PERMISO)).toBeTruthy();
    // Sin datos no se finge un estado vacío.
    expect(screen.queryByText('Crea tu primer equipo')).toBeNull();
    expect(screen.queryByText('Todavía no tienes ciclos')).toBeNull();
  });
});
