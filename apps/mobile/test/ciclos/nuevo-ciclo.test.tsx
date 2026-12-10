import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import NuevoCiclo from '../../src/features/ciclos/NuevoCiclo';
import { CerrarCiclo } from '../../src/features/ciclos/CerrarCiclo';
import { TemaProvider } from '../../src/ui';
import { dobleDatos } from '../data/dobles-datos';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn() }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));

const ciclo = (id: string, nombre: string, activo: boolean, creadoEn: number): DocLeido => ({
  id,
  datos: { nombre, activo, ownerId: 'u1', orgId: 'o1', creadoEn },
});
const equipo = (id: string, nombre: string, activo = true): DocLeido => ({
  id,
  datos: { nombre, activo, ownerId: 'u1', orgId: 'o1' },
});
const respuesta = (id: string, equipoId: string, cicloId: string): DocLeido => ({
  id,
  datos: { equipoId, cicloId, scoreTotalPct: 50, orgId: 'o1' },
});

const marco = (hijo: React.ReactElement, p: ReturnType<typeof dobleDatos>) => (
  <SafeAreaProvider
    initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
  >
    <TemaProvider>
      <DatosProvider datos={crearDatos(p)}>{hijo}</DatosProvider>
    </TemaProvider>
  </SafeAreaProvider>
);

beforeEach(() => mockBack.mockClear());

describe('Nuevo ciclo', () => {
  it('con un ciclo abierto avisa que se cerrará y sugiere el nombre', async () => {
    const p = dobleDatos({ ciclos: [ciclo('c1', 'Q1', true, 100)] });
    await render(marco(<NuevoCiclo />, p));
    expect(await screen.findByText('Se cerrará «Q1».')).toBeTruthy();
    expect(screen.getByLabelText('Nombre del ciclo').props.value).toBe('Ciclo 2');
  });

  it('un nombre repetido muestra el error bajo el campo y no navega', async () => {
    const p = dobleDatos({ ciclos: [ciclo('c1', 'Q1', true, 100)] });
    await render(marco(<NuevoCiclo />, p));
    await screen.findByText('Se cerrará «Q1».');
    await fireEvent.changeText(screen.getByLabelText('Nombre del ciclo'), 'Q1');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear y abrir' }));
    expect(await screen.findByText('Ya existe un ciclo llamado "Q1".')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('crea y vuelve atrás', async () => {
    const p = dobleDatos({ ciclos: [ciclo('c1', 'Q1', true, 100)] });
    await render(marco(<NuevoCiclo />, p));
    await screen.findByText('Se cerrará «Q1».');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear y abrir' }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });
});

describe('Cerrar ciclo', () => {
  it('muestra el resumen y cierra', async () => {
    const p = dobleDatos({
      equipos: [equipo('e1', 'Orión'), equipo('e2', 'Atlas')],
      ciclos: [ciclo('c1', 'Q1', true, 100)],
      respuestas: [respuesta('r1', 'e1', 'c1'), respuesta('r2', 'e1', 'c1')],
    });
    const onCerrado = jest.fn();
    await render(
      marco(
        <CerrarCiclo
          visible
          ciclo={{ id: 'c1', nombre: 'Q1' }}
          equipos={[
            { id: 'e1', nombre: 'Orión', activo: true },
            { id: 'e2', nombre: 'Atlas', activo: true },
          ]}
          respuestas={[
            { equipoId: 'e1', cicloId: 'c1' },
            { equipoId: 'e1', cicloId: 'c1' },
          ]}
          onCerrar={onCerrado}
        />,
        p,
      ),
    );
    expect(screen.getByText('2 respuestas de 1 equipo')).toBeTruthy();
    expect(screen.getByText(/Sin respuestas: Atlas/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar ciclo' }));
    await waitFor(() => expect(onCerrado).toHaveBeenCalled());
  });
});
