import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import DetalleEquipo from '../../src/features/resultados/DetalleEquipo';
import { TemaProvider } from '../../src/ui';
import { dobleDatos, type DobleDatos } from '../data/dobles-datos';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));

const ciclo = (id: string, nombre: string, activo: boolean, creadoEn: number): DocLeido => ({
  id,
  datos: { nombre, activo, ownerId: 'u1', orgId: 'o1', creadoEn },
});
const CICLOS = [ciclo('c0', 'Ciclo 1', false, 100), ciclo('c1', 'Ciclo 2', true, 200)];

// Puntajes por dimensión: Ceremonias 9/12 = 75 %, Backlog 5/9 = 56 %, Dev Team 8/12 = 67 %,
// Transparencia 10/12 = 83 %, Exc. Técnica 4/9 = 44 %, Cliente 6/9 = 67 %.
const DIMS_BASE = {
  scoreEventos: 9,
  scoreBacklog: 5,
  scoreDevTeam: 8,
  scoreTransparencia: 10,
  scoreTecnico: 4,
  scoreCliente: 6,
};
const respuesta = (id: string, cicloId: string, pct: number, extra: Record<string, unknown> = {}): DocLeido => ({
  id,
  datos: { orgId: 'o1', equipoId: 'e1', cicloId, scoreTotalPct: pct, rol: 'Developer', ...DIMS_BASE, ...extra },
});
const TRES = [respuesta('r1', 'c1', 60), respuesta('r2', 'c1', 70), respuesta('r3', 'c1', 80)];

async function montar(respuestas: DocLeido[], ciclos: DocLeido[] = CICLOS): Promise<DobleDatos> {
  const p = dobleDatos({
    equipos: [{ id: 'e1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
    ciclos,
    respuestas,
  });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
          <DetalleEquipo />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>
  );
  return p;
}

describe('Detalle del equipo · Resultados', () => {
  beforeEach(() => jest.clearAllMocks());

  it('con 3 respuestas muestra %, nivel y el radar con los 6 valores', async () => {
    await montar(TRES);
    expect(await screen.findByText('Ciclo 2 · 3 respuestas')).toBeTruthy();
    expect(screen.getByText('Orión')).toBeTruthy();
    expect(screen.getByText('70 %')).toBeTruthy();
    expect(screen.getByText('Maduro')).toBeTruthy();
    expect(screen.getByLabelText('Nivel Maduro, 3 de 4')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Radar de seis dimensiones: Ceremonias 75 %, Product Backlog 56 %, Dev Team 67 %, Transparencia 83 %, Exc. Técnica 44 %, Orient. Cliente 67 %'
      )
    ).toBeTruthy();
    expect(screen.getByText('75 % · Maduro')).toBeTruthy();
    expect(screen.getByText('Respuestas por rol')).toBeTruthy();
    expect(screen.getByLabelText('Developer: 3')).toBeTruthy();
  });

  it('"Facilitar sesión" abre la pantalla de facilitación', async () => {
    await montar(TRES);
    await fireEvent.press(await screen.findByRole('button', { name: 'Facilitar sesión' }));
    expect(mockPush).toHaveBeenCalledWith('/equipo/e1/facilitar');
  });

  it('actualiza en vivo', async () => {
    const p = await montar(TRES);
    expect(await screen.findByText('Ciclo 2 · 3 respuestas')).toBeTruthy();
    const suscripciones = p.activas();
    await act(async () => p.emitir('respuestas', [...TRES, respuesta('r4', 'c1', 90)]));
    expect(screen.getByText('Ciclo 2 · 4 respuestas')).toBeTruthy();
    expect(screen.queryByText('Ciclo 2 · 3 respuestas')).toBeNull();
    expect(screen.getByText('75 %')).toBeTruthy();
    expect(p.activas()).toBe(suscripciones);
  });

  it('una sola respuesta usa singular', async () => {
    await montar([respuesta('r1', 'c1', 50)]);
    expect(await screen.findByText('Ciclo 2 · 1 respuesta')).toBeTruthy();
  });

  it('sin 2 roles con ≥3 respuestas no muestra brechas', async () => {
    const dos = (id: string, rol: string, eventos: number) => respuesta(id, 'c1', 60, { rol, scoreEventos: eventos });
    await montar([
      dos('a1', 'Developer', 12),
      dos('a2', 'Developer', 12),
      dos('b1', 'Scrum Master', 3),
      dos('b2', 'Scrum Master', 3),
    ]);
    await screen.findByText('Ciclo 2 · 4 respuestas');
    expect(screen.queryByText(/^Los Developer ven/)).toBeNull();
    expect(screen.queryByText('Alertas')).toBeNull();
  });

  it('con 2 roles de ≥3 respuestas muestra la brecha', async () => {
    const r = (id: string, rol: string, eventos: number) => respuesta(id, 'c1', 60, { rol, scoreEventos: eventos });
    await montar([
      r('a1', 'Developer', 12),
      r('a2', 'Developer', 12),
      r('a3', 'Developer', 12),
      r('b1', 'Scrum Master', 3),
      r('b2', 'Scrum Master', 3),
      r('b3', 'Scrum Master', 3),
    ]);
    expect(await screen.findByText('Los Developer ven Ceremonias en 100 % y los Scrum Master en 25 %')).toBeTruthy();
    expect(screen.getByText('Alertas')).toBeTruthy();
  });

  it('muestra preguntas polarizadas y comentarios con rol', async () => {
    await montar([
      respuesta('r1', 'c1', 60, { answers: { eventos_0: 0 }, comments: { eventos: 'Las dailies se alargan' } }),
      respuesta('r2', 'c1', 60, { answers: { eventos_0: 3 } }),
      respuesta('r3', 'c1', 60, { answers: { eventos_0: 3 }, rol: 'Scrum Master' }),
    ]);
    expect(await screen.findByText(/^Opiniones divididas: /)).toBeTruthy();
    expect(screen.getByText('Comentarios')).toBeTruthy();
    expect(screen.getByText('Ceremonias y ritmo del equipo')).toBeTruthy();
    expect(screen.getByText('“Las dailies se alargan”')).toBeTruthy();
    expect(screen.getByText('— Developer')).toBeTruthy();
  });

  it('cambiar el selector a un ciclo anterior muestra sus números', async () => {
    await montar([...TRES, respuesta('v1', 'c0', 40), respuesta('v2', 'c0', 50)]);
    expect(await screen.findByText('Ciclo 2 · 3 respuestas')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ciclo 1' }));
    expect(screen.getByText('Ciclo 1 · 2 respuestas')).toBeTruthy();
    expect(screen.getByText('45 %')).toBeTruthy();
    expect(screen.getByText('En desarrollo')).toBeTruthy();
  });

  it('con 0 respuestas muestra el estado vacío y Ver QR', async () => {
    await montar([]);
    expect(await screen.findByText('Aún no hay respuestas en este ciclo')).toBeTruthy();
    expect(screen.getByText('Ciclo 2 · 0 respuestas')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver QR' }));
    expect(mockPush).toHaveBeenCalledWith('/equipo/e1/qr');
  });

  it('la cabecera vuelve atrás y abre el QR', async () => {
    await montar(TRES);
    await screen.findByText('Ciclo 2 · 3 respuestas');
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(mockBack).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'QR de Orión' }));
    expect(mockPush).toHaveBeenCalledWith('/equipo/e1/qr');
  });

  it('la pestaña Plan muestra el plan del equipo', async () => {
    await montar(TRES);
    await screen.findByText('Ciclo 2 · 3 respuestas');
    await fireEvent.press(screen.getByRole('tab', { name: 'Plan' }));
    expect(await screen.findByRole('button', { name: '+ Acción' })).toBeTruthy();
    expect(screen.queryByText('Ciclo 2 · 3 respuestas')).toBeNull();
  });
});
